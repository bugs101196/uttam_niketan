"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { attendanceRecordsSchema, correctionSchema, describeAttendanceError } from "@/lib/attendance";
import { requireAdmin, requireOfficeOrAdmin, requireStaff } from "@/lib/auth/staff";
import { describeDbError } from "@/lib/db-errors";
import { isIsoDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { coachingBatchSchema, enrollStudentSchema } from "@/lib/validation/coaching";
import {
  createCoachingBatch,
  deleteCoachingBatch,
  enrollStudent,
  unenrollStudent,
  updateCoachingBatch,
} from "@/services/coaching";
import { findStudentByAdmissionNo } from "@/services/guardians";

export interface CoachingBatchActionState {
  message?: string;
  success?: string;
  fieldErrors?: Record<string, string>;
  attempt?: number;
}

const next = (prev: { attempt?: number }) => (prev.attempt ?? 0) + 1;

function fieldErrors(error: ReturnType<typeof coachingBatchSchema.safeParse>["error"]) {
  const out: Record<string, string> = {};
  for (const issue of error?.issues ?? []) {
    const key = String(issue.path[0] ?? "");
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

export async function createCoachingBatchAction(
  prev: CoachingBatchActionState,
  formData: FormData,
): Promise<CoachingBatchActionState> {
  const staff = await requireOfficeOrAdmin();
  const parsed = coachingBatchSchema.safeParse({
    name: formData.get("name"),
    subject: formData.get("subject"),
    fee_head_id: formData.get("fee_head_id") ?? "",
  });
  if (!parsed.success) {
    return { message: "Please correct the highlighted fields.", fieldErrors: fieldErrors(parsed.error), attempt: next(prev) };
  }

  try {
    const result = await createCoachingBatch(
      staff,
      { name: parsed.data.name, subject: parsed.data.subject },
      staff.role === "admin" ? parsed.data.fee_head_id : null,
    );
    if (result.error === "no-active-year") {
      return { message: "Set an active academic year in Settings before creating a batch.", attempt: next(prev) };
    }
  } catch (error) {
    const described = describeDbError(error as { code?: string; message?: string });
    return { ...described, attempt: next(prev) };
  }

  revalidatePath("/coaching");
  return { success: "Batch created.", attempt: next(prev) };
}

export async function updateCoachingBatchAction(
  batchId: string,
  prev: CoachingBatchActionState,
  formData: FormData,
): Promise<CoachingBatchActionState> {
  const staff = await requireOfficeOrAdmin();
  const parsed = coachingBatchSchema.safeParse({
    name: formData.get("name"),
    subject: formData.get("subject"),
    fee_head_id: formData.get("fee_head_id") ?? "",
  });
  if (!parsed.success) {
    return { message: "Please correct the highlighted fields.", fieldErrors: fieldErrors(parsed.error), attempt: next(prev) };
  }

  try {
    await updateCoachingBatch(
      batchId,
      { name: parsed.data.name, subject: parsed.data.subject },
      staff.role === "admin" ? parsed.data.fee_head_id : undefined,
    );
  } catch (error) {
    const described = describeDbError(error as { code?: string; message?: string });
    return { ...described, attempt: next(prev) };
  }

  revalidatePath("/coaching");
  revalidatePath(`/coaching/${batchId}`);
  return { success: "Batch updated.", attempt: next(prev) };
}

export async function deleteCoachingBatchAction(batchId: string) {
  await requireOfficeOrAdmin();
  try {
    await deleteCoachingBatch(batchId);
  } catch {
    // Enrollments/attendance history are never hard-deleted, so a batch
    // that was ever used can't satisfy the FK and can't be removed.
    redirect("/coaching?error=batch-in-use");
  }
  revalidatePath("/coaching");
}

export interface EnrollActionState {
  message?: string;
  success?: string;
  attempt?: number;
}

export async function enrollStudentAction(
  batchId: string,
  prev: EnrollActionState,
  formData: FormData,
): Promise<EnrollActionState> {
  const staff = await requireOfficeOrAdmin();
  const parsed = enrollStudentSchema.safeParse({ admission_no: formData.get("admission_no") });
  if (!parsed.success) {
    return { message: "Enter the student's admission number.", attempt: next(prev) };
  }

  const student = await findStudentByAdmissionNo(parsed.data.admission_no);
  if (!student) {
    return { message: "No student found with that admission number.", attempt: next(prev) };
  }

  try {
    await enrollStudent(staff.schoolId, batchId, student.id);
  } catch (error) {
    const described = describeDbError(error as { code?: string; message?: string });
    return { ...described, attempt: next(prev) };
  }

  revalidatePath(`/coaching/${batchId}`);
  return { success: `Enrolled ${student.full_name}.`, attempt: next(prev) };
}

export async function unenrollStudentAction(batchId: string, enrollmentId: string) {
  await requireOfficeOrAdmin();
  await unenrollStudent(enrollmentId);
  revalidatePath(`/coaching/${batchId}`);
}

// ---------------------------------------------------------------------------
// Attendance -- same shape as (dashboard)/attendance/actions.ts. No WhatsApp
// queue here: coaching has no absence-notification pipeline (out of scope).
// ---------------------------------------------------------------------------

export interface CoachingAttendanceActionResult {
  ok: boolean;
  message?: string;
}

function logError(action: string, error: { code?: string; message?: string }) {
  console.error(`coaching.${action}`, { code: error.code, message: error.message });
}

/** The one coaching-specific error message; everything else is shared with school attendance. */
function describeCoachingAttendanceError(error: { code?: string; message?: string }): string {
  if (/not actively enrolled in this batch/i.test(error.message ?? "")) {
    return "The batch roster has changed since this was loaded. Reload the page and try again.";
  }
  return describeAttendanceError(error);
}

/** Opens (or reopens) today's/the chosen date's session for a batch, then goes to it. */
export async function startCoachingAttendance(formData: FormData) {
  await requireStaff();
  const batchId = String(formData.get("batch_id") ?? "");
  const date = String(formData.get("date") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(batchId) || !isIsoDate(date)) redirect(`/coaching/${batchId}?error=invalid`);

  const supabase = await createClient();
  const { error } = await supabase.rpc("open_coaching_attendance_session", { p_batch_id: batchId, p_date: date });
  if (error) {
    logError("start", error);
    const text = error.message ?? "";
    const key = /future date/i.test(text)
      ? "future"
      : /outside the academic year/i.test(text)
        ? "outside-year"
        : error.code === "42501"
          ? "forbidden"
          : "failed";
    redirect(`/coaching/${batchId}?date=${date}&error=${key}`);
  }
  redirect(`/coaching/${batchId}?date=${date}`);
}

export async function saveCoachingAttendanceDraft(
  sessionId: string,
  records: unknown,
): Promise<CoachingAttendanceActionResult> {
  await requireStaff();
  const parsed = attendanceRecordsSchema.safeParse(records);
  if (!parsed.success) return { ok: false, message: "Some marks are not valid. Reload the page and try again." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_coaching_attendance_draft", {
    p_session_id: sessionId,
    p_records: parsed.data,
  });
  if (error) {
    logError("saveDraft", error);
    return { ok: false, message: describeCoachingAttendanceError(error) };
  }
  return { ok: true };
}

export async function submitCoachingAttendance(
  sessionId: string,
  batchId: string,
  records: unknown,
): Promise<CoachingAttendanceActionResult> {
  await requireStaff();
  const parsed = attendanceRecordsSchema.safeParse(records);
  if (!parsed.success) return { ok: false, message: "Some marks are not valid. Reload the page and try again." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_coaching_attendance_session", {
    p_session_id: sessionId,
    p_records: parsed.data,
  });
  if (error) {
    logError("submit", error);
    return { ok: false, message: describeCoachingAttendanceError(error) };
  }
  revalidatePath(`/coaching/${batchId}`);
  return { ok: true };
}

export interface CoachingCorrectionState {
  message?: string;
  success?: string;
  fieldErrors?: Record<string, string>;
}

export async function correctCoachingAttendance(
  sessionId: string,
  batchId: string,
  _prev: CoachingCorrectionState,
  formData: FormData,
): Promise<CoachingCorrectionState> {
  await requireAdmin();
  const parsed = correctionSchema.safeParse({
    student_id: formData.get("student_id"),
    status: formData.get("status"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    const reason = parsed.error.issues.find((i) => i.path[0] === "reason");
    return { message: "Please check the correction.", fieldErrors: reason ? { reason: reason.message } : undefined };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("correct_coaching_attendance_record", {
    p_session_id: sessionId,
    p_student_id: parsed.data.student_id,
    p_status: parsed.data.status,
    p_reason: parsed.data.reason,
  });
  if (error) {
    logError("correct", error);
    return { message: describeCoachingAttendanceError(error) };
  }
  revalidatePath(`/coaching/${batchId}`);
  return { success: "Correction saved and recorded in the history." };
}

export async function lockCoachingAttendance(sessionId: string, batchId: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("lock_coaching_attendance_session", { p_session_id: sessionId });
  if (error) logError("lock", error);
  revalidatePath(`/coaching/${batchId}`);
}
