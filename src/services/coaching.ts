import "server-only";
import type { AttendanceStatus } from "@/lib/attendance";
import type { Staff } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import type { CoachingBatchInput } from "@/lib/validation/coaching";

// Everything here reads through the signed-in user's client, so RLS limits
// a teacher to batches they are assigned to and a guardian to their own
// linked children's batches -- same shape as src/services/homework.ts.

export type CoachingSessionStatus = Database["public"]["Enums"]["attendance_session_status"];

function byRollThenName(a: { rollNo: number | null; name: string }, b: { rollNo: number | null; name: string }) {
  if (a.rollNo !== b.rollNo) return (a.rollNo ?? Number.MAX_SAFE_INTEGER) - (b.rollNo ?? Number.MAX_SAFE_INTEGER);
  return a.name.localeCompare(b.name);
}

// ---------------------------------------------------------------------------
// Batches
// ---------------------------------------------------------------------------

export interface CoachingBatchSummary {
  id: string;
  name: string;
  subject: string;
  feeHeadId: string | null;
  feeHeadName: string | null;
  enrolledCount: number;
}

export async function listCoachingBatches(): Promise<CoachingBatchSummary[]> {
  const supabase = await createClient();
  const [{ data: batches, error }, { data: enrollments, error: enrollError }] = await Promise.all([
    supabase.from("coaching_batches").select("id, name, subject, fee_head_id, fee_heads(name)").order("name"),
    supabase.from("coaching_enrollments").select("batch_id").eq("is_active", true),
  ]);
  if (error) throw error;
  if (enrollError) throw enrollError;

  const counts = new Map<string, number>();
  for (const e of enrollments ?? []) counts.set(e.batch_id, (counts.get(e.batch_id) ?? 0) + 1);

  return (batches ?? []).map((b) => ({
    id: b.id,
    name: b.name,
    subject: b.subject,
    feeHeadId: b.fee_head_id,
    feeHeadName: b.fee_heads?.name ?? null,
    enrolledCount: counts.get(b.id) ?? 0,
  }));
}

export interface CoachingBatchHeader {
  id: string;
  name: string;
  subject: string;
}

export async function getCoachingBatchHeader(batchId: string): Promise<CoachingBatchHeader | null> {
  if (!/^[0-9a-f-]{36}$/i.test(batchId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("coaching_batches")
    .select("id, name, subject")
    .eq("id", batchId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Derives school_id/academic_year_id server-side, same reasoning as
 * createStudent(). `feeHeadId` is a separate parameter (not part of
 * CoachingBatchInput's write path here) because office can create a batch
 * but, per the confirmed "office gets zero fee visibility" rule already
 * enforced for the school-fee module, must never set or see a fee head --
 * the caller (the action) decides whether to pass one through at all.
 */
export async function createCoachingBatch(
  staff: Staff,
  input: Pick<CoachingBatchInput, "name" | "subject">,
  feeHeadId: string | null,
): Promise<{ error: "no-active-year" } | { error?: undefined }> {
  const supabase = await createClient();
  const { data: year, error: yearError } = await supabase
    .from("academic_years")
    .select("id")
    .eq("school_id", staff.schoolId)
    .eq("is_active", true)
    .maybeSingle();
  if (yearError) throw yearError;
  if (!year) return { error: "no-active-year" };

  const { error } = await supabase.from("coaching_batches").insert({
    school_id: staff.schoolId,
    academic_year_id: year.id,
    name: input.name,
    subject: input.subject,
    fee_head_id: feeHeadId,
  });
  if (error) throw error;
  return {};
}

/** `feeHeadId` omitted (not just null) leaves the batch's existing fee head untouched -- see createCoachingBatch's note. */
export async function updateCoachingBatch(
  batchId: string,
  input: Pick<CoachingBatchInput, "name" | "subject">,
  feeHeadId?: string | null,
) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("coaching_batches")
    .update({ name: input.name, subject: input.subject, ...(feeHeadId !== undefined ? { fee_head_id: feeHeadId } : {}) })
    .eq("id", batchId);
  if (error) throw error;
}

export async function deleteCoachingBatch(batchId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("coaching_batches").delete().eq("id", batchId);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Enrollments
// ---------------------------------------------------------------------------

export interface CoachingEnrollmentRow {
  id: string;
  studentId: string;
  studentName: string;
  admissionNo: string;
  sectionLabel: string;
}

export async function listCoachingEnrollments(batchId: string): Promise<CoachingEnrollmentRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("coaching_enrollments")
    .select(
      "id, student_id, students!inner(full_name, admission_no, sections!inner(name, classes!inner(name, sort_order)))",
    )
    .eq("batch_id", batchId)
    .eq("is_active", true);
  if (error) throw error;
  return (data ?? [])
    .map((e) => ({
      id: e.id,
      studentId: e.student_id,
      studentName: e.students.full_name,
      admissionNo: e.students.admission_no,
      sectionLabel: `${e.students.sections.classes.name} – ${e.students.sections.name}`,
      sortOrder: e.students.sections.classes.sort_order,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.studentName.localeCompare(b.studentName));
}

/**
 * Upsert, not insert -- a student withdrawn from a batch keeps their
 * (is_active = false) row forever rather than being deleted (see the
 * migration's own note on preserving attendance history), so re-enrolling
 * them must flip that row back to active rather than hitting the
 * (batch_id, student_id) unique constraint on a fresh insert.
 */
export async function enrollStudent(schoolId: string, batchId: string, studentId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("coaching_enrollments")
    .upsert(
      { school_id: schoolId, batch_id: batchId, student_id: studentId, is_active: true },
      { onConflict: "batch_id,student_id" },
    );
  if (error) throw error;
}

export async function unenrollStudent(enrollmentId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("coaching_enrollments").update({ is_active: false }).eq("id", enrollmentId);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Attendance -- same shape as src/services/attendance.ts, scoped to one batch.
// ---------------------------------------------------------------------------

export async function getCoachingSessionIdForDate(batchId: string, date: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("coaching_attendance_sessions")
    .select("id")
    .eq("batch_id", batchId)
    .eq("attendance_date", date)
    .maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}

export interface CoachingRosterRow {
  studentId: string;
  name: string;
  rollNo: number | null;
  status: AttendanceStatus | null;
}

export interface CoachingSessionDetail {
  id: string;
  batchId: string;
  batchLabel: string;
  date: string;
  status: CoachingSessionStatus;
  submittedAt: string | null;
  lockedAt: string | null;
  roster: CoachingRosterRow[];
}

export async function getCoachingSessionDetail(sessionId: string): Promise<CoachingSessionDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return null;
  const supabase = await createClient();
  const { data: session, error } = await supabase
    .from("coaching_attendance_sessions")
    .select(
      "id, batch_id, attendance_date, status, submitted_at, locked_at, coaching_batches!inner(name, subject), coaching_attendance_records(student_id, status)",
    )
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw error;
  if (!session) return null;

  const recorded = new Map(session.coaching_attendance_records.map((r) => [r.student_id, r.status]));
  let roster: CoachingRosterRow[];

  if (session.status === "draft") {
    // A draft covers the batch's current active enrollment.
    const { data: enrollments, error: enrollError } = await supabase
      .from("coaching_enrollments")
      .select("student_id, students!inner(full_name, roll_no)")
      .eq("batch_id", session.batch_id)
      .eq("is_active", true);
    if (enrollError) throw enrollError;
    roster = enrollments.map((e) => ({
      studentId: e.student_id,
      name: e.students.full_name,
      rollNo: e.students.roll_no,
      status: recorded.get(e.student_id) ?? null,
    }));
  } else {
    // A submitted day is exactly what was saved, even if a student has since been withdrawn.
    const ids = [...recorded.keys()];
    const { data: students, error: studentsError } = ids.length
      ? await supabase.from("students").select("id, full_name, roll_no").in("id", ids)
      : { data: [], error: null };
    if (studentsError) throw studentsError;
    const info = new Map(students.map((s) => [s.id, s]));
    roster = ids.map((id) => {
      const s = info.get(id);
      return {
        studentId: id,
        name: s?.full_name ?? "Student no longer enrolled",
        rollNo: s?.roll_no ?? null,
        status: recorded.get(id) ?? null,
      };
    });
  }

  return {
    id: session.id,
    batchId: session.batch_id,
    batchLabel: `${session.coaching_batches.name} (${session.coaching_batches.subject})`,
    date: session.attendance_date,
    status: session.status,
    submittedAt: session.submitted_at,
    lockedAt: session.locked_at,
    roster: roster.sort(byRollThenName),
  };
}

export interface CoachingHistoryEntry {
  at: string;
  action: string;
  actor: string;
  details: Record<string, unknown>;
}

/** Submission, corrections and lock for a session. Admins only (RLS on audit_logs). */
export async function getCoachingSessionHistory(sessionId: string): Promise<CoachingHistoryEntry[]> {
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
// Parent portal
// ---------------------------------------------------------------------------

export interface GuardianCoachingBatch {
  studentId: string;
  batchId: string;
  batchName: string;
  subject: string;
}

/**
 * For /parent/coaching. Deliberately does not embed `students` here --
 * unlike coaching_batches (which does have a guardian-read branch, added
 * above), `students` itself has no guardian-facing SELECT policy anywhere
 * in this schema, so an embedded `students!inner(...)` from a guardian's
 * session would filter out every row. Student names are taken instead from
 * services/guardians.ts's listOwnChildren(), which the caller already has;
 * pass its student ids in here and this only ever touches
 * coaching_enrollments (which the guardian can read for their own children
 * via is_guardian_of) and coaching_batches (same).
 */
export async function listCoachingBatchesForStudents(studentIds: string[]): Promise<GuardianCoachingBatch[]> {
  if (studentIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("coaching_enrollments")
    .select("student_id, batch_id, coaching_batches!inner(name, subject)")
    .in("student_id", studentIds)
    .eq("is_active", true);
  if (error) throw error;
  return (data ?? []).map((e) => ({
    studentId: e.student_id,
    batchId: e.batch_id,
    batchName: e.coaching_batches.name,
    subject: e.coaching_batches.subject,
  }));
}
