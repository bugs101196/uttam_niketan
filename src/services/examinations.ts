import "server-only";
import type { Staff } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

// Everything here reads through the signed-in user's client, so RLS scopes
// every query to one school (and, for exam_mark_sessions/exam_marks, to a
// teacher's assigned sections). Config tables (exams/exam_subjects/
// grade_scales) are admin-write, staff-read.

export type ExamSessionStatus = Database["public"]["Enums"]["attendance_session_status"];

function byRollThenName(a: { rollNo: number | null; name: string }, b: { rollNo: number | null; name: string }) {
  if (a.rollNo !== b.rollNo) return (a.rollNo ?? Number.MAX_SAFE_INTEGER) - (b.rollNo ?? Number.MAX_SAFE_INTEGER);
  return a.name.localeCompare(b.name);
}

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

export async function getExam(examId: string): Promise<ExamSummary | null> {
  if (!/^[0-9a-f-]{36}$/i.test(examId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exams")
    .select("id, name, pass_percentage, sort_order, academic_year_id")
    .eq("id", examId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    name: data.name,
    passPercentage: data.pass_percentage,
    sortOrder: data.sort_order,
    academicYearId: data.academic_year_id,
  };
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

// ---------------------------------------------------------------------------
// Marks entry: sections the viewer can enter marks for, and session status
// ---------------------------------------------------------------------------

export interface ExamSectionOption {
  id: string;
  classId: string;
  label: string; // e.g. "Class 1 – A"
}

/**
 * Sections in the active academic year that this staff member may enter
 * exam marks for. A separate query from services/students.ts's
 * listSectionOptions because that one does not expose class_id, which is
 * needed here to match a section to the exam_subjects configured for its
 * class.
 */
export async function listExamSectionOptions(staff: Staff): Promise<ExamSectionOption[]> {
  const supabase = await createClient();
  let query = supabase
    .from("sections")
    .select("id, class_id, name, classes!inner(name, sort_order, academic_years!inner(is_active))")
    .eq("classes.academic_years.is_active", true);

  if (staff.role === "teacher") {
    const { data: assignments } = await supabase
      .from("teacher_assignments")
      .select("section_id")
      .eq("teacher_id", staff.id);
    query = query.in(
      "id",
      (assignments ?? []).map((a) => a.section_id),
    );
  }

  const { data, error } = await query;
  if (error) throw error;
  return data
    .sort((a, b) => a.classes.sort_order - b.classes.sort_order || a.name.localeCompare(b.name))
    .map((s) => ({ id: s.id, classId: s.class_id, label: `${s.classes.name} – ${s.name}` }));
}

export interface SubjectSectionSession {
  sessionId: string;
  status: ExamSessionStatus;
}

/** Every session opened so far for one exam, keyed by "examSubjectId:sectionId". */
export async function listExamSessionStatuses(examId: string): Promise<Map<string, SubjectSectionSession>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exam_mark_sessions")
    .select("id, exam_subject_id, section_id, status, exam_subjects!inner(exam_id)")
    .eq("exam_subjects.exam_id", examId);
  if (error) throw error;
  return new Map(data.map((s) => [`${s.exam_subject_id}:${s.section_id}`, { sessionId: s.id, status: s.status }]));
}

export interface ExamRosterRow {
  studentId: string;
  name: string;
  rollNo: number | null;
  admissionNo: string | null;
  obtainedMarks: number | null;
}

export interface ExamSessionDetail {
  id: string;
  examId: string;
  examSubjectId: string;
  subject: string;
  maxMarks: number;
  sectionId: string;
  sectionLabel: string;
  status: ExamSessionStatus;
  submittedAt: string | null;
  lockedAt: string | null;
  roster: ExamRosterRow[];
}

export async function getExamSessionDetail(sessionId: string): Promise<ExamSessionDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return null;
  const supabase = await createClient();
  const { data: session, error } = await supabase
    .from("exam_mark_sessions")
    .select(
      "id, exam_subject_id, section_id, status, submitted_at, locked_at, exam_subjects!inner(exam_id, subject, max_marks), sections!inner(name, classes!inner(name)), exam_marks(student_id, obtained_marks)",
    )
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw error;
  if (!session) return null;

  const recorded = new Map(session.exam_marks.map((r) => [r.student_id, r.obtained_marks]));
  let roster: ExamRosterRow[];

  if (session.status === "draft") {
    const { data: students, error: studentsError } = await supabase
      .from("students")
      .select("id, full_name, roll_no, admission_no")
      .eq("section_id", session.section_id)
      .eq("enrollment_status", "active");
    if (studentsError) throw studentsError;
    roster = students.map((s) => ({
      studentId: s.id,
      name: s.full_name,
      rollNo: s.roll_no,
      admissionNo: s.admission_no,
      obtainedMarks: recorded.get(s.id) ?? null,
    }));
  } else {
    const ids = [...recorded.keys()];
    const { data: students, error: studentsError } = ids.length
      ? await supabase.from("students").select("id, full_name, roll_no, admission_no").in("id", ids)
      : { data: [], error: null };
    if (studentsError) throw studentsError;
    const info = new Map(students.map((s) => [s.id, s]));
    roster = ids.map((id) => {
      const s = info.get(id);
      return {
        studentId: id,
        name: s?.full_name ?? "Student no longer in your sections",
        rollNo: s?.roll_no ?? null,
        admissionNo: s?.admission_no ?? null,
        obtainedMarks: recorded.get(id) ?? null,
      };
    });
  }

  return {
    id: session.id,
    examId: session.exam_subjects.exam_id,
    examSubjectId: session.exam_subject_id,
    subject: session.exam_subjects.subject,
    maxMarks: session.exam_subjects.max_marks,
    sectionId: session.section_id,
    sectionLabel: `${session.sections.classes.name} – ${session.sections.name}`,
    status: session.status,
    submittedAt: session.submitted_at,
    lockedAt: session.locked_at,
    roster: roster.sort(byRollThenName),
  };
}

export interface ExamHistoryEntry {
  at: string;
  action: string;
  actor: string;
  details: Record<string, unknown>;
}

/** Submission, corrections and lock for a session. Admins only (RLS on audit_logs). */
export async function getExamSessionHistory(sessionId: string): Promise<ExamHistoryEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("created_at, action, details, actor_id, profiles(full_name)")
    .or(`entity_id.eq.${sessionId},details->>session_id.eq.${sessionId}`)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data.map((row) => ({
    at: row.created_at,
    action: row.action,
    actor: row.profiles?.full_name ?? "Staff member",
    details: (row.details ?? {}) as Record<string, unknown>,
  }));
}

// ---------------------------------------------------------------------------
// Remarks (one overall remark per student per exam, no session lifecycle)
// ---------------------------------------------------------------------------

export interface RemarkRosterRow {
  studentId: string;
  name: string;
  rollNo: number | null;
  remark: string | null;
}

export interface RemarkRoster {
  sectionLabel: string;
  rows: RemarkRosterRow[];
}

/**
 * A section's active roster together with any remark already recorded for
 * this exam. RLS on `students` returns nothing for a section outside the
 * viewer's own (teachers only see their assigned sections), so an
 * unauthorized section simply renders an empty roster -- the write RPC
 * checks permission again regardless.
 */
export async function getRemarkRoster(examId: string, sectionId: string): Promise<RemarkRoster | null> {
  const supabase = await createClient();
  const { data: section, error: sectionError } = await supabase
    .from("sections")
    .select("name, classes!inner(name)")
    .eq("id", sectionId)
    .maybeSingle();
  if (sectionError) throw sectionError;
  if (!section) return null;

  const { data: students, error: studentsError } = await supabase
    .from("students")
    .select("id, full_name, roll_no")
    .eq("section_id", sectionId)
    .eq("enrollment_status", "active");
  if (studentsError) throw studentsError;

  const ids = students.map((s) => s.id);
  const { data: remarks, error: remarksError } = ids.length
    ? await supabase.from("exam_student_remarks").select("student_id, remark").eq("exam_id", examId).in("student_id", ids)
    : { data: [], error: null };
  if (remarksError) throw remarksError;
  const byStudent = new Map(remarks.map((r) => [r.student_id, r.remark]));

  const rows = students
    .map((s) => ({ studentId: s.id, name: s.full_name, rollNo: s.roll_no, remark: byStudent.get(s.id) ?? null }))
    .sort(byRollThenName);

  return { sectionLabel: `${section.classes.name} – ${section.name}`, rows };
}

export interface SectionRosterRow {
  studentId: string;
  name: string;
  rollNo: number | null;
}

/** A section's active roster -- for picking which student's report card to open. */
export async function listSectionRoster(sectionId: string): Promise<SectionRosterRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .select("id, full_name, roll_no")
    .eq("section_id", sectionId)
    .eq("enrollment_status", "active");
  if (error) throw error;
  return data
    .map((s) => ({ studentId: s.id, name: s.full_name, rollNo: s.roll_no }))
    .sort(byRollThenName);
}

// ---------------------------------------------------------------------------
// Report cards
// ---------------------------------------------------------------------------

export interface ReportCardSubject {
  subject: string;
  maxMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade: string | null;
}

export interface ReportCard {
  studentId: string;
  studentName: string;
  admissionNo: string | null;
  examId: string;
  examName: string;
  passPercentage: number;
  subjects: ReportCardSubject[];
  totalObtained: number;
  totalMax: number;
  overallPercentage: number | null;
  overallGrade: string | null;
  isComplete: boolean;
  isPass: boolean | null;
  rank: number | null;
  sectionSize: number | null;
  attendancePercentage: number | null;
  remark: string | null;
}

interface ReportCardRpcShape {
  student_id: string;
  student_name: string;
  admission_no: string | null;
  exam_id: string;
  exam_name: string;
  pass_percentage: number;
  subjects: { subject: string; max_marks: number; obtained_marks: number; percentage: number; grade: string | null }[];
  total_obtained: number;
  total_max: number;
  overall_percentage: number | null;
  overall_grade: string | null;
  is_complete: boolean;
  is_pass: boolean | null;
  rank: number | null;
  section_size: number | null;
  attendance_percentage: number | null;
  remark: string | null;
}

/**
 * Wraps get_report_card(), which computes everything server-side (grade,
 * total, rank, attendance) and is its own authority on who may call it --
 * admin/office of the school, a guardian of the student, or a teacher
 * assigned to the student's section. Returns null on "not found" (P0002)
 * or "not allowed" (42501) alike, so an unauthorized direct link 404s the
 * same way a hidden-by-RLS row would.
 */
export async function getReportCard(examId: string, studentId: string): Promise<ReportCard | null> {
  if (!/^[0-9a-f-]{36}$/i.test(examId) || !/^[0-9a-f-]{36}$/i.test(studentId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_report_card", { p_exam_id: examId, p_student_id: studentId });
  if (error) {
    if (error.code === "P0002" || error.code === "42501") return null;
    throw error;
  }
  const d = data as unknown as ReportCardRpcShape;
  return {
    studentId: d.student_id,
    studentName: d.student_name,
    admissionNo: d.admission_no,
    examId: d.exam_id,
    examName: d.exam_name,
    passPercentage: d.pass_percentage,
    subjects: d.subjects.map((s) => ({
      subject: s.subject,
      maxMarks: s.max_marks,
      obtainedMarks: s.obtained_marks,
      percentage: s.percentage,
      grade: s.grade,
    })),
    totalObtained: d.total_obtained,
    totalMax: d.total_max,
    overallPercentage: d.overall_percentage,
    overallGrade: d.overall_grade,
    isComplete: d.is_complete,
    isPass: d.is_pass,
    rank: d.rank,
    sectionSize: d.section_size,
    attendancePercentage: d.attendance_percentage,
    remark: d.remark,
  };
}

// ---------------------------------------------------------------------------
// Guardian (parent portal)
// ---------------------------------------------------------------------------

export interface GuardianChildExamInfo {
  studentId: string;
  studentName: string;
  classId: string;
  academicYearId: string;
  sectionLabel: string;
}

/** The signed-in guardian's own linked children, with what's needed to find their exams. */
export async function listOwnChildrenForExams(guardianId: string): Promise<GuardianChildExamInfo[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("guardian_students")
    .select("students!inner(id, full_name, class_id, sections!inner(name, classes!inner(name, academic_year_id)))")
    .eq("guardian_id", guardianId);
  if (error) throw error;
  return (data ?? []).map((link) => ({
    studentId: link.students.id,
    studentName: link.students.full_name,
    classId: link.students.class_id,
    academicYearId: link.students.sections.classes.academic_year_id,
    sectionLabel: `${link.students.sections.classes.name} – ${link.students.sections.name}`,
  }));
}

/** Which exams (by id) have at least one subject configured for this class. */
export async function listExamIdsForClass(classId: string): Promise<Set<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("exam_subjects").select("exam_id").eq("class_id", classId);
  if (error) throw error;
  return new Set(data.map((r) => r.exam_id));
}
