"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  describeExamError,
  examCorrectionSchema,
  examMarkRecordsSchema,
  examRemarkSchema,
  openExamSessionSchema,
} from "@/lib/examinations";
import { requireAdmin, requireStaff } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";

// Every action re-checks the user, validates input with Zod, then calls a
// database function that checks permissions again, derives the acting user
// from the session and writes atomically. Mirrors (dashboard)/attendance/actions.ts.

export interface ExamActionResult {
  ok: boolean;
  message?: string;
}

function logError(action: string, error: { code?: string; message?: string }) {
  console.error(`examinations.${action}`, { code: error.code, message: error.message });
}

/** Opens (or reopens) the session for a subject and section, then goes to it. */
export async function openExamSession(examId: string, formData: FormData) {
  await requireStaff();
  const parsed = openExamSessionSchema.safeParse({
    exam_subject_id: formData.get("exam_subject_id"),
    section_id: formData.get("section_id"),
  });
  if (!parsed.success) redirect(`/examinations/${examId}?error=invalid`);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_exam_mark_session", {
    p_exam_subject_id: parsed.data.exam_subject_id,
    p_section_id: parsed.data.section_id,
  });
  if (error || !data) {
    if (error) logError("open", error);
    const key = error?.code === "42501" ? "forbidden" : error?.code === "P0002" ? "not-found" : "failed";
    redirect(`/examinations/${examId}?error=${key}`);
  }
  redirect(`/examinations/${examId}/sessions/${data.id}`);
}

export async function saveExamMarksDraft(sessionId: string, records: unknown): Promise<ExamActionResult> {
  await requireStaff();
  const parsed = examMarkRecordsSchema.safeParse(records);
  if (!parsed.success) return { ok: false, message: "Some marks are not valid. Reload the page and try again." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_exam_marks_draft", { p_session_id: sessionId, p_records: parsed.data });
  if (error) {
    logError("saveDraft", error);
    return { ok: false, message: describeExamError(error) };
  }
  return { ok: true };
}

export async function submitExamMarks(sessionId: string, examId: string, records: unknown): Promise<ExamActionResult> {
  await requireStaff();
  const parsed = examMarkRecordsSchema.safeParse(records);
  if (!parsed.success) return { ok: false, message: "Some marks are not valid. Reload the page and try again." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_exam_marks", { p_session_id: sessionId, p_records: parsed.data });
  if (error) {
    logError("submit", error);
    return { ok: false, message: describeExamError(error) };
  }
  revalidatePath(`/examinations/${examId}`);
  revalidatePath(`/examinations/${examId}/sessions/${sessionId}`);
  return { ok: true };
}

export interface ExamCorrectionState {
  message?: string;
  success?: string;
  fieldErrors?: Record<string, string>;
}

export async function correctExamMark(
  sessionId: string,
  examId: string,
  _prev: ExamCorrectionState,
  formData: FormData,
): Promise<ExamCorrectionState> {
  await requireAdmin();
  const parsed = examCorrectionSchema.safeParse({
    student_id: formData.get("student_id"),
    obtained_marks: formData.get("obtained_marks"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    const reason = parsed.error.issues.find((i) => i.path[0] === "reason");
    const marks = parsed.error.issues.find((i) => i.path[0] === "obtained_marks");
    return {
      message: "Please check the correction.",
      fieldErrors: {
        ...(reason ? { reason: reason.message } : {}),
        ...(marks ? { obtained_marks: marks.message } : {}),
      },
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("correct_exam_mark", {
    p_session_id: sessionId,
    p_student_id: parsed.data.student_id,
    p_obtained_marks: parsed.data.obtained_marks,
    p_reason: parsed.data.reason,
  });
  if (error) {
    logError("correct", error);
    return { message: describeExamError(error) };
  }
  revalidatePath(`/examinations/${examId}/sessions/${sessionId}`);
  return { success: "Correction saved and recorded in the history." };
}

export async function lockExamSession(sessionId: string, examId: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("lock_exam_mark_session", { p_session_id: sessionId });
  if (error) logError("lock", error);
  revalidatePath(`/examinations/${examId}/sessions/${sessionId}`);
  revalidatePath(`/examinations/${examId}`);
}

export interface ExamRemarkState {
  message?: string;
  success?: string;
  fieldErrors?: Record<string, string>;
}

export async function upsertExamRemark(
  examId: string,
  sectionId: string,
  studentId: string,
  _prev: ExamRemarkState,
  formData: FormData,
): Promise<ExamRemarkState> {
  await requireStaff();
  const parsed = examRemarkSchema.safeParse({ remark: formData.get("remark") });
  if (!parsed.success) {
    const remark = parsed.error.issues.find((i) => i.path[0] === "remark");
    return { message: "Please check the remark.", fieldErrors: remark ? { remark: remark.message } : undefined };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("upsert_exam_remark", {
    p_exam_id: examId,
    p_student_id: studentId,
    p_remark: parsed.data.remark,
  });
  if (error) {
    logError("upsertRemark", error);
    return { message: describeExamError(error) };
  }
  revalidatePath(`/examinations/${examId}/remarks/${sectionId}`);
  return { success: "Remark saved." };
}
