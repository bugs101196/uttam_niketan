"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { examSchema, examSubjectSchema, gradeScaleSchema } from "@/lib/validation/examinations";
import { fieldErrors } from "@/lib/validation/student";

export interface FormState {
  message?: string;
  success?: string;
  fieldErrors?: Record<string, string>;
}

type DbError = { code?: string; message?: string };

function log(action: string, error: DbError) {
  console.error(`examinations-settings.${action}`, { code: error.code, message: error.message });
}

function refresh() {
  revalidatePath("/settings/examinations");
}

const DUPLICATE: Record<string, string> = {
  exams_academic_year_id_name_key: "An exam with this name already exists in this year.",
  exam_subjects_exam_id_class_id_subject_key: "This class already has this subject in this exam.",
  grade_scales_school_id_grade_label_key: "A grade with this label already exists.",
};

function duplicateMessage(error: DbError): string | null {
  if (error.code !== "23505") return null;
  const key = Object.keys(DUPLICATE).find((k) => error.message?.includes(k));
  return key ? DUPLICATE[key] : "That already exists.";
}

// ---------------------------------------------------------------------------
// Exams
// ---------------------------------------------------------------------------

export async function createExam(yearId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = examSchema.safeParse({
    name: formData.get("name"),
    pass_percentage: formData.get("pass_percentage") || 33,
  });
  if (!parsed.success) return { message: "Please check the exam details.", fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from("exams").insert({
    school_id: admin.schoolId,
    academic_year_id: yearId,
    name: parsed.data.name,
    pass_percentage: parsed.data.pass_percentage,
  });
  if (error) {
    const dup = duplicateMessage(error);
    if (!dup) log("createExam", error);
    return dup ? { message: dup, fieldErrors: { name: dup } } : { message: "The exam could not be added." };
  }
  refresh();
  return { success: `${parsed.data.name} added. Now add its subjects per class.` };
}

export async function updateExam(examId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = examSchema.safeParse({
    name: formData.get("name"),
    pass_percentage: formData.get("pass_percentage"),
  });
  if (!parsed.success) return { message: "Please check the exam details.", fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exams")
    .update({ name: parsed.data.name, pass_percentage: parsed.data.pass_percentage })
    .eq("id", examId)
    .select("id");
  if (error || !data?.length) {
    if (error) log("updateExam", error);
    const dup = error ? duplicateMessage(error) : null;
    return dup ? { message: dup, fieldErrors: { name: dup } } : { message: "The exam could not be saved." };
  }
  refresh();
  return { success: "Saved." };
}

export async function deleteExam(examId: string): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("exams").delete().eq("id", examId).select("id");
  if (error) {
    log("deleteExam", error);
    return {
      message:
        error.code === "23503"
          ? "This exam still has subjects, marks or remarks. Remove its subjects first."
          : "The exam could not be deleted.",
    };
  }
  if (!data?.length) return { message: "The exam could not be found." };
  refresh();
  return { success: "Exam deleted." };
}

// ---------------------------------------------------------------------------
// Exam subjects (per class, within an exam)
// ---------------------------------------------------------------------------

export async function createExamSubject(
  examId: string,
  classId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = examSubjectSchema.safeParse({
    subject: formData.get("subject"),
    max_marks: formData.get("max_marks"),
    sort_order: formData.get("sort_order") || 0,
  });
  if (!parsed.success) return { message: "Please check the subject details.", fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  // Academic year comes from the class (RLS returns it only for this admin's school).
  const { data: cls } = await supabase.from("classes").select("id, academic_year_id").eq("id", classId).maybeSingle();
  if (!cls) return { message: "The class could not be found." };

  const { error } = await supabase.from("exam_subjects").insert({
    school_id: admin.schoolId,
    exam_id: examId,
    class_id: classId,
    academic_year_id: cls.academic_year_id,
    subject: parsed.data.subject,
    max_marks: parsed.data.max_marks,
    sort_order: parsed.data.sort_order,
  });
  if (error) {
    const dup = duplicateMessage(error);
    if (!dup) log("createExamSubject", error);
    return dup ? { message: dup, fieldErrors: { subject: dup } } : { message: "The subject could not be added." };
  }
  refresh();
  return { success: `${parsed.data.subject} added.` };
}

export async function updateExamSubject(subjectId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = examSubjectSchema.safeParse({
    subject: formData.get("subject"),
    max_marks: formData.get("max_marks"),
    sort_order: formData.get("sort_order") || 0,
  });
  if (!parsed.success) return { message: "Please check the subject details.", fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exam_subjects")
    .update({ subject: parsed.data.subject, max_marks: parsed.data.max_marks, sort_order: parsed.data.sort_order })
    .eq("id", subjectId)
    .select("id");
  if (error || !data?.length) {
    if (error) log("updateExamSubject", error);
    const dup = error ? duplicateMessage(error) : null;
    return dup ? { message: dup, fieldErrors: { subject: dup } } : { message: "The subject could not be saved." };
  }
  refresh();
  return { success: "Saved." };
}

export async function deleteExamSubject(subjectId: string): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("exam_subjects").delete().eq("id", subjectId).select("id");
  if (error) {
    log("deleteExamSubject", error);
    return {
      message:
        error.code === "23503"
          ? "This subject already has marks entered against it and cannot be deleted."
          : "The subject could not be deleted.",
    };
  }
  if (!data?.length) return { message: "The subject could not be found." };
  refresh();
  return { success: "Subject deleted." };
}

// ---------------------------------------------------------------------------
// Grading scale (school-wide, not per year)
// ---------------------------------------------------------------------------

export async function createGradeScale(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = gradeScaleSchema.safeParse({
    grade_label: formData.get("grade_label"),
    min_percentage: formData.get("min_percentage"),
    max_percentage: formData.get("max_percentage"),
    sort_order: formData.get("sort_order") || 0,
  });
  if (!parsed.success) return { message: "Please check the grade band.", fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  // Bands must not overlap -- nothing in the database enforces this (see the
  // 20261204000500 migration's own comment), so check it here before insert.
  const { data: existing, error: fetchError } = await supabase
    .from("grade_scales")
    .select("grade_label, min_percentage, max_percentage");
  if (fetchError) {
    log("createGradeScale.fetch", fetchError);
    return { message: "Could not check existing grade bands. Please try again." };
  }
  const overlap = existing.find(
    (g) => parsed.data.min_percentage <= g.max_percentage && parsed.data.max_percentage >= g.min_percentage,
  );
  if (overlap) {
    const msg = `Overlaps the existing band "${overlap.grade_label}" (${overlap.min_percentage}–${overlap.max_percentage}%).`;
    return { message: msg, fieldErrors: { max_percentage: msg } };
  }

  const { error } = await supabase.from("grade_scales").insert({
    school_id: admin.schoolId,
    grade_label: parsed.data.grade_label,
    min_percentage: parsed.data.min_percentage,
    max_percentage: parsed.data.max_percentage,
    sort_order: parsed.data.sort_order,
  });
  if (error) {
    const dup = duplicateMessage(error);
    if (!dup) log("createGradeScale", error);
    return dup ? { message: dup, fieldErrors: { grade_label: dup } } : { message: "The grade band could not be added." };
  }
  refresh();
  return { success: `${parsed.data.grade_label} added.` };
}

export async function deleteGradeScale(id: string): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("grade_scales").delete().eq("id", id).select("id");
  if (error) {
    log("deleteGradeScale", error);
    return { message: "The grade band could not be deleted." };
  }
  if (!data?.length) return { message: "The grade band could not be found." };
  refresh();
  return { success: "Grade band deleted." };
}
