import "server-only";
import { createClient } from "@/lib/supabase/server";

// Everything here reads through the signed-in user's client, so RLS scopes
// every query to one school. Config tables (exams/exam_subjects/
// grade_scales) are admin-write, staff-read.

// ---------------------------------------------------------------------------
// Exams and exam subjects (config, per academic year)
// ---------------------------------------------------------------------------

export interface ExamSummary {
  id: string;
  name: string;
  passPercentage: number;
  sortOrder: number;
  academicYearId: string;
}

export async function listExams(yearId: string): Promise<ExamSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exams")
    .select("id, name, pass_percentage, sort_order, academic_year_id")
    .eq("academic_year_id", yearId)
    .order("sort_order")
    .order("name");
  if (error) throw error;
  return data.map((e) => ({
    id: e.id,
    name: e.name,
    passPercentage: e.pass_percentage,
    sortOrder: e.sort_order,
    academicYearId: e.academic_year_id,
  }));
}

export interface ExamSubjectEntry {
  id: string;
  examId: string;
  classId: string;
  subject: string;
  maxMarks: number;
  sortOrder: number;
}

/** Every subject configured for one exam, across all its classes. */
export async function listExamSubjects(examId: string): Promise<ExamSubjectEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exam_subjects")
    .select("id, exam_id, class_id, subject, max_marks, sort_order")
    .eq("exam_id", examId)
    .order("sort_order")
    .order("subject");
  if (error) throw error;
  return data.map((s) => ({
    id: s.id,
    examId: s.exam_id,
    classId: s.class_id,
    subject: s.subject,
    maxMarks: s.max_marks,
    sortOrder: s.sort_order,
  }));
}

// ---------------------------------------------------------------------------
// Grading scale (config, school-wide -- not per academic year)
// ---------------------------------------------------------------------------

export interface GradeScaleEntry {
  id: string;
  gradeLabel: string;
  minPercentage: number;
  maxPercentage: number;
  sortOrder: number;
}

/** Highest band first, since that is how a grading table is normally read. */
export async function listGradeScales(): Promise<GradeScaleEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("grade_scales")
    .select("id, grade_label, min_percentage, max_percentage, sort_order")
    .order("min_percentage", { ascending: false });
  if (error) throw error;
  return data.map((g) => ({
    id: g.id,
    gradeLabel: g.grade_label,
    minPercentage: g.min_percentage,
    maxPercentage: g.max_percentage,
    sortOrder: g.sort_order,
  }));
}
