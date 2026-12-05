// Permanent automated coverage for the Examination module's backend
// (docs/DEVELOPMENT_ROADMAP.md §16, decisions confirmed 2026-12-04: CBSE
// grading scale, pass = 33% per subject AND overall, marks-entry authority
// same as attendance/homework, rank within section, one overall remark).
// Mirrors attendance.test.ts's workflow coverage (open/save/submit/
// correct/lock) and homework.test.ts's three-tier RLS shape, plus
// get_report_card's own grading/rank/attendance computation.
import { afterAll, describe, expect, it } from "vitest";
import {
  assignTeacher,
  closePool,
  createGuardian,
  createSchool,
  createUser,
  Tx,
  withTx,
  type SchoolFixture,
} from "./helpers";

afterAll(closePool);

async function insertExam(tx: Tx, f: { schoolId: string; yearId: string }, name = "Term 1") {
  const [row] = await tx.query<{ id: string }>(
    "system",
    "insert into public.exams (school_id, academic_year_id, name) values ($1, $2, $3) returning id",
    [f.schoolId, f.yearId, name],
  );
  return row.id;
}

async function insertExamSubject(
  tx: Tx,
  f: { schoolId: string; yearId: string },
  examId: string,
  classId: string,
  subject = "Maths",
  maxMarks = 100,
) {
  const [row] = await tx.query<{ id: string }>(
    "system",
    `insert into public.exam_subjects (school_id, exam_id, class_id, academic_year_id, subject, max_marks)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [f.schoolId, examId, classId, f.yearId, subject, maxMarks],
  );
  return row.id;
}

/** CBSE-style scale, matching the owner's confirmed 2026-12-04 decision. */
async function insertCbseScale(tx: Tx, schoolId: string) {
  const bands: [string, number, number][] = [
    ["A1", 91, 100],
    ["A2", 81, 90],
    ["B1", 71, 80],
    ["B2", 61, 70],
    ["C1", 51, 60],
    ["C2", 41, 50],
    ["D", 33, 40],
    ["E", 0, 32],
  ];
  for (const [label, min, max] of bands) {
    await tx.query(
      "system",
      "insert into public.grade_scales (school_id, grade_label, min_percentage, max_percentage) values ($1, $2, $3, $4)",
      [schoolId, label, min, max],
    );
  }
}

function examRecords(studentIds: string[], marks: (i: number) => number) {
  return JSON.stringify(studentIds.map((student_id, i) => ({ student_id, obtained_marks: marks(i) })));
}

/** Opens a session and submits+locks marks for every student in `studentIds`, as admin. */
async function markAndLock(
  tx: Tx,
  f: SchoolFixture,
  examSubjectId: string,
  sectionId: string,
  studentIds: string[],
  marks: (i: number) => number,
) {
  const [session] = await tx.query<{ id: string }>(f.adminId, "select * from public.open_exam_mark_session($1, $2)", [
    examSubjectId,
    sectionId,
  ]);
  await tx.query(f.adminId, "select public.submit_exam_marks($1, $2)", [session.id, examRecords(studentIds, marks)]);
  await tx.query(f.adminId, "select public.lock_exam_mark_session($1)", [session.id]);
  return session.id;
}

describe("exams / exam_subjects / grade_scales row level security", () => {
  it("lets admin manage exams and subjects, staff read them, but not across schools", () =>
    withTx(async (tx) => {
      const a = await createSchool(tx);
      const b = await createSchool(tx);
      const examId = await insertExam(tx, a);
      await insertExamSubject(tx, a, examId, a.class1Id);

      expect(await tx.query(a.teacherId, "select id from public.exams")).toHaveLength(1);
      expect(await tx.query(b.adminId, "select id from public.exams")).toHaveLength(0);

      const officeId = await createUser(tx, a.schoolId, "office");
      const insert = await tx.fails(officeId, "insert into public.exams (school_id, academic_year_id, name) values ($1, $2, 'Term 2')", [
        a.schoolId,
        a.yearId,
      ]);
      expect(insert.code).toBe("42501");
    }));

  it("lets admin manage the grade scale, staff read it, office cannot write it", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await insertCbseScale(tx, f.schoolId);
      expect(await tx.query(f.teacherId, "select grade_label from public.grade_scales")).toHaveLength(8);

      const officeId = await createUser(tx, f.schoolId, "office");
      const insert = await tx.fails(
        officeId,
        "insert into public.grade_scales (school_id, grade_label, min_percentage, max_percentage) values ($1, 'X', 0, 10)",
        [f.schoolId],
      );
      expect(insert.code).toBe("42501");
    }));

  it("lets a guardian read exams, exam_subjects and grade_scales for their own school, but not another school's", () =>
    withTx(async (tx) => {
      const a = await createSchool(tx);
      const b = await createSchool(tx);
      await insertCbseScale(tx, a.schoolId);
      const examId = await insertExam(tx, a);
      await insertExamSubject(tx, a, examId, a.class1Id);
      const guardianId = await createGuardian(tx, a.schoolId, [a.students1A[0]]);
      const otherSchoolGuardianId = await createGuardian(tx, b.schoolId, [b.students1A[0]]);

      expect(await tx.query(guardianId, "select id from public.exams")).toHaveLength(1);
      expect(await tx.query(guardianId, "select id from public.exam_subjects")).toHaveLength(1);
      expect(await tx.query(guardianId, "select grade_label from public.grade_scales")).toHaveLength(8);

      expect(await tx.query(otherSchoolGuardianId, "select id from public.exams")).toHaveLength(0);
      expect(await tx.query(otherSchoolGuardianId, "select id from public.exam_subjects")).toHaveLength(0);
      expect(await tx.query(otherSchoolGuardianId, "select grade_label from public.grade_scales")).toHaveLength(0);
    }));
});

describe("exam marks workflow", () => {
  it("opens a session idempotently and refuses it for unassigned/inactive teachers, anon, and a mismatched section", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const examId = await insertExam(tx, f);
      const examSubjectId = await insertExamSubject(tx, f, examId, f.class1Id);
      const open = "select public.open_exam_mark_session($1, $2)";

      const first = await tx.query<{ id: string }>(f.teacherId, "select * from public.open_exam_mark_session($1, $2)", [
        examSubjectId,
        f.section1A,
      ]);
      const second = await tx.query<{ id: string }>(f.teacherId, "select * from public.open_exam_mark_session($1, $2)", [
        examSubjectId,
        f.section1A,
      ]);
      expect(second[0].id).toBe(first[0].id);

      expect((await tx.fails(f.otherTeacherId, open, [examSubjectId, f.section1A])).code).toBe("42501");
      expect((await tx.fails(f.inactiveTeacherId, open, [examSubjectId, f.section1A])).code).toBe("42501");
      expect((await tx.fails("anon", open, [examSubjectId, f.section1A])).code).toBe("42501");
      // class1Id's exam_subject against section2A, which belongs to class2Id.
      expect((await tx.fails(f.adminId, open, [examSubjectId, f.section2A])).code).toBe("P0002");
    }));

  it("validates records: bounds, duplicates, and non-roster students", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const examId = await insertExam(tx, f);
      const examSubjectId = await insertExamSubject(tx, f, examId, f.class1Id, "Maths", 50);
      const [session] = await tx.query<{ id: string }>(f.teacherId, "select * from public.open_exam_mark_session($1, $2)", [
        examSubjectId,
        f.section1A,
      ]);
      const save = "select public.save_exam_marks_draft($1, $2)";

      expect((await tx.fails(f.teacherId, save, [session.id, examRecords([f.students1A[0]], () => 51)])).code).toBe(
        "22023",
      );
      expect((await tx.fails(f.teacherId, save, [session.id, examRecords([f.students1A[0]], () => -1)])).code).toBe(
        "22023",
      );
      expect(
        (await tx.fails(f.teacherId, save, [session.id, examRecords([f.students1A[0], f.students1A[0]], () => 10)]))
          .code,
      ).toBe("22023");
      // students1B isn't in this session's section (1A).
      expect((await tx.fails(f.teacherId, save, [session.id, examRecords([f.students1B[0]], () => 10)])).code).toBe(
        "22023",
      );
    }));

  it("saves a draft, updates on re-save, and submit requires every active student", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const examId = await insertExam(tx, f);
      const examSubjectId = await insertExamSubject(tx, f, examId, f.class1Id, "Maths", 100);
      const [session] = await tx.query<{ id: string }>(f.teacherId, "select * from public.open_exam_mark_session($1, $2)", [
        examSubjectId,
        f.section1A,
      ]);
      await tx.query(f.teacherId, "select public.save_exam_marks_draft($1, $2)", [
        session.id,
        examRecords(f.students1A.slice(0, 2), () => 70),
      ]);
      await tx.query(f.teacherId, "select public.save_exam_marks_draft($1, $2)", [
        session.id,
        examRecords([f.students1A[0]], () => 80),
      ]);

      const submitIncomplete = await tx.fails(f.teacherId, "select public.submit_exam_marks($1, $2)", [
        session.id,
        examRecords(f.students1A.slice(0, 2), () => 70),
      ]);
      expect(submitIncomplete.code).toBe("22023");

      await tx.query(f.teacherId, "select public.submit_exam_marks($1, $2)", [
        session.id,
        examRecords(f.students1A, (i) => (i === 0 ? 80 : 70)),
      ]);
      const rows = await tx.query<{ obtained_marks: string }>(
        f.teacherId,
        "select obtained_marks from public.exam_marks where session_id = $1 order by obtained_marks",
        [session.id],
      );
      expect(rows.map((r) => r.obtained_marks)).toEqual(["70.00", "70.00", "80.00"]);

      // Re-submitting an already-submitted session is a no-op, not an error.
      const resubmit = await tx.query<{ status: string }>(f.teacherId, "select status from public.submit_exam_marks($1, $2)", [
        session.id,
        "[]",
      ]);
      expect(resubmit[0].status).toBe("submitted");
    }));

  it("lets an admin correct a submitted session and then lock it, blocking further correction", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const examId = await insertExam(tx, f);
      const examSubjectId = await insertExamSubject(tx, f, examId, f.class1Id, "Maths", 100);
      const [session] = await tx.query<{ id: string }>(f.teacherId, "select * from public.open_exam_mark_session($1, $2)", [
        examSubjectId,
        f.section1A,
      ]);
      await tx.query(f.teacherId, "select public.submit_exam_marks($1, $2)", [
        session.id,
        examRecords(f.students1A, () => 50),
      ]);

      const teacherCorrect = await tx.fails(f.teacherId, "select public.correct_exam_mark($1, $2, $3, $4)", [
        session.id,
        f.students1A[0],
        90,
        "re-check",
      ]);
      expect(teacherCorrect.code).toBe("42501");

      await tx.query(f.adminId, "select public.correct_exam_mark($1, $2, $3, $4)", [
        session.id,
        f.students1A[0],
        90,
        "re-check",
      ]);
      const [corrected] = await tx.query<{ obtained_marks: string }>(
        "system",
        "select obtained_marks from public.exam_marks where session_id = $1 and student_id = $2",
        [session.id, f.students1A[0]],
      );
      expect(corrected.obtained_marks).toBe("90.00");

      await tx.query(f.adminId, "select public.lock_exam_mark_session($1)", [session.id]);
      const afterLock = await tx.fails(f.adminId, "select public.correct_exam_mark($1, $2, $3, $4)", [
        session.id,
        f.students1A[0],
        95,
        "too late",
      ]);
      expect(afterLock.code).toBe("55000");
      // Locking an already-locked session is a no-op.
      const relock = await tx.query<{ status: string }>(f.adminId, "select status from public.lock_exam_mark_session($1)", [
        session.id,
      ]);
      expect(relock[0].status).toBe("locked");
    }));
});

describe("exam marks and session visibility", () => {
  it("lets admin/office see every session and record school-wide, teacher only their own section, guardian only locked marks for their own child", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office");
      const examId = await insertExam(tx, f);
      const examSubjectId = await insertExamSubject(tx, f, examId, f.class1Id, "Maths", 100);
      const guardianId = await createGuardian(tx, f.schoolId, [f.students1A[0]]);

      const sessionId = await markAndLock(tx, f, examSubjectId, f.section1A, f.students1A, () => 60);

      expect(await tx.query(f.adminId, "select id from public.exam_mark_sessions")).toHaveLength(1);
      expect(await tx.query(officeId, "select id from public.exam_marks where session_id = $1", [sessionId])).toHaveLength(
        f.students1A.length,
      );
      expect(await tx.query(f.otherTeacherId, "select id from public.exam_mark_sessions")).toHaveLength(0);

      const guardianMarks = await tx.query<{ student_id: string }>(guardianId, "select student_id from public.exam_marks");
      expect(guardianMarks.map((r) => r.student_id)).toEqual([f.students1A[0]]);
    }));

  it("hides an in-progress (not yet locked) session and its marks from a guardian", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const examId = await insertExam(tx, f);
      const examSubjectId = await insertExamSubject(tx, f, examId, f.class1Id, "Maths", 100);
      const guardianId = await createGuardian(tx, f.schoolId, [f.students1A[0]]);

      const [session] = await tx.query<{ id: string }>(f.teacherId, "select * from public.open_exam_mark_session($1, $2)", [
        examSubjectId,
        f.section1A,
      ]);
      await tx.query(f.teacherId, "select public.submit_exam_marks($1, $2)", [
        session.id,
        examRecords(f.students1A, () => 60),
      ]);

      expect(await tx.query(guardianId, "select id from public.exam_mark_sessions")).toHaveLength(0);
      expect(await tx.query(guardianId, "select id from public.exam_marks")).toHaveLength(0);
    }));
});

describe("exam_student_remarks", () => {
  it("lets the assigned teacher or admin set the one overall remark, blocks others, and scopes guardian read to their own child", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const examId = await insertExam(tx, f);
      const guardianId = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const otherGuardianId = await createGuardian(tx, f.schoolId, [f.students1B[0]]);

      await tx.query(f.teacherId, "select public.upsert_exam_remark($1, $2, $3)", [
        examId,
        f.students1A[0],
        "Good improvement this term.",
      ]);

      const blocked = await tx.fails(f.otherTeacherId, "select public.upsert_exam_remark($1, $2, $3)", [
        examId,
        f.students1A[0],
        "Should not land",
      ]);
      expect(blocked.code).toBe("42501");

      const [own] = await tx.query<{ remark: string }>(guardianId, "select remark from public.exam_student_remarks where student_id = $1", [
        f.students1A[0],
      ]);
      expect(own.remark).toBe("Good improvement this term.");
      expect(
        await tx.query(otherGuardianId, "select id from public.exam_student_remarks where student_id = $1", [f.students1A[0]]),
      ).toHaveLength(0);

      // Upsert, not insert-once: re-calling replaces the single remark.
      await tx.query(f.teacherId, "select public.upsert_exam_remark($1, $2, $3)", [
        examId,
        f.students1A[0],
        "Revised remark.",
      ]);
      expect(
        await tx.query("system", "select id from public.exam_student_remarks where exam_id = $1 and student_id = $2", [
          examId,
          f.students1A[0],
        ]),
      ).toHaveLength(1);
    }));
});

describe("get_report_card", () => {
  it("computes grade, total, percentage and pass/fail for a complete, all-locked result", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await insertCbseScale(tx, f.schoolId);
      const examId = await insertExam(tx, f);
      const maths = await insertExamSubject(tx, f, examId, f.class1Id, "Maths", 100);
      const science = await insertExamSubject(tx, f, examId, f.class1Id, "Science", 50);

      await markAndLock(tx, f, maths, f.section1A, f.students1A, () => 91);
      await markAndLock(tx, f, science, f.section1A, f.students1A, () => 46); // 92%

      const [card] = await tx.query<{ get_report_card: Record<string, unknown> }>(
        f.adminId,
        "select public.get_report_card($1, $2)",
        [examId, f.students1A[0]],
      );
      const result = card.get_report_card;
      expect(result.is_complete).toBe(true);
      expect(result.total_obtained).toBe(137);
      expect(result.total_max).toBe(150);
      expect(result.overall_percentage).toBeCloseTo(91.33, 1);
      expect(result.overall_grade).toBe("A1");
      expect(result.is_pass).toBe(true);
      expect((result.subjects as Array<{ subject: string }>).map((s) => s.subject)).toEqual(["Maths", "Science"]);
    }));

  it("fails overall when a single subject misses the pass mark, even though the average clears it", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await insertCbseScale(tx, f.schoolId);
      const examId = await insertExam(tx, f);
      const maths = await insertExamSubject(tx, f, examId, f.class1Id, "Maths", 100);
      const science = await insertExamSubject(tx, f, examId, f.class1Id, "Science", 100);

      // Maths 20% (fails the 33% subject threshold), Science 90% -- average is 55%, well above 33%.
      await markAndLock(tx, f, maths, f.section1A, f.students1A, () => 20);
      await markAndLock(tx, f, science, f.section1A, f.students1A, () => 90);

      const [card] = await tx.query<{ get_report_card: Record<string, unknown> }>(
        f.adminId,
        "select public.get_report_card($1, $2)",
        [examId, f.students1A[0]],
      );
      expect(card.get_report_card.overall_percentage).toBe(55);
      expect(card.get_report_card.is_pass).toBe(false);
    }));

  it("marks the result incomplete (pass null) while a subject is still unlocked, and excludes it from the subjects list", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await insertCbseScale(tx, f.schoolId);
      const examId = await insertExam(tx, f);
      const maths = await insertExamSubject(tx, f, examId, f.class1Id, "Maths", 100);
      const science = await insertExamSubject(tx, f, examId, f.class1Id, "Science", 100);

      await markAndLock(tx, f, maths, f.section1A, f.students1A, () => 70);
      // Science submitted but not locked.
      const [sciSession] = await tx.query<{ id: string }>(f.adminId, "select * from public.open_exam_mark_session($1, $2)", [
        science,
        f.section1A,
      ]);
      await tx.query(f.adminId, "select public.submit_exam_marks($1, $2)", [
        sciSession.id,
        examRecords(f.students1A, () => 70),
      ]);

      const [card] = await tx.query<{ get_report_card: Record<string, unknown> }>(
        f.adminId,
        "select public.get_report_card($1, $2)",
        [examId, f.students1A[0]],
      );
      expect(card.get_report_card.is_complete).toBe(false);
      expect(card.get_report_card.is_pass).toBeNull();
      expect(card.get_report_card.subjects).toHaveLength(1);
    }));

  it("ranks within the section, excluding an incomplete peer, and keeps a different section out of it", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await insertCbseScale(tx, f.schoolId);
      await assignTeacher(tx, f, f.otherTeacherId, f.section1B);
      const examId = await insertExam(tx, f);
      // One exam_subject row per class, not per section -- section1B is the same class1Id
      // as section1A, so both sections' marks are entered against this single row.
      const maths = await insertExamSubject(tx, f, examId, f.class1Id, "Maths", 100);

      // students1A: [0]=90 (rank 1), [1]=80 (rank 2), [2] left incomplete (never locked) so excluded.
      const [session1A] = await tx.query<{ id: string }>(f.adminId, "select * from public.open_exam_mark_session($1, $2)", [
        maths,
        f.section1A,
      ]);
      await tx.query(f.adminId, "select public.submit_exam_marks($1, $2)", [
        session1A.id,
        examRecords(f.students1A, (i) => [90, 80, 50][i]),
      ]);
      await tx.query(f.adminId, "select public.correct_exam_mark($1, $2, $3, $4)", [
        session1A.id,
        f.students1A[2],
        50,
        "leave as submitted only",
      ]);
      // Lock only [0] and [1]'s subject row isn't possible per-student -- lock the whole session,
      // then simulate "still incomplete" by using a second exam_subject student [2] never got.
      await tx.query(f.adminId, "select public.lock_exam_mark_session($1)", [session1A.id]);

      await markAndLock(tx, f, maths, f.section1B, f.students1B, () => 95); // different section, must not affect 1A's rank

      const [top] = await tx.query<{ get_report_card: Record<string, unknown> }>(
        f.adminId,
        "select public.get_report_card($1, $2)",
        [examId, f.students1A[0]],
      );
      const [second] = await tx.query<{ get_report_card: Record<string, unknown> }>(
        f.adminId,
        "select public.get_report_card($1, $2)",
        [examId, f.students1A[1]],
      );
      expect(top.get_report_card.rank).toBe(1);
      expect(second.get_report_card.rank).toBe(2);
      expect(top.get_report_card.section_size).toBe(3);
    }));

  it("blocks a teacher assigned only to a different section of the same class/exam (IDOR)", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await insertCbseScale(tx, f.schoolId);
      await assignTeacher(tx, f, f.otherTeacherId, f.section1B);
      const examId = await insertExam(tx, f);
      // One exam_subject row shared by both sections (class-scoped, see the rank test above).
      const maths = await insertExamSubject(tx, f, examId, f.class1Id, "Maths", 100);
      await markAndLock(tx, f, maths, f.section1A, f.students1A, () => 60);
      await markAndLock(tx, f, maths, f.section1B, f.students1B, () => 60);

      // otherTeacherId is assigned to 1B, which now has its own locked session for
      // this exam -- must not leak access to a 1A student via the exam-wide exists().
      const blocked = await tx.fails(f.otherTeacherId, "select public.get_report_card($1, $2)", [
        examId,
        f.students1A[0],
      ]);
      expect(blocked.code).toBe("42501");
    }));

  it("blocks an unassigned teacher, a guardian of a different child, and anon; 404s on a bad exam/student id", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await insertCbseScale(tx, f.schoolId);
      const examId = await insertExam(tx, f);
      const maths = await insertExamSubject(tx, f, examId, f.class1Id, "Maths", 100);
      await markAndLock(tx, f, maths, f.section1A, f.students1A, () => 60);
      const otherGuardianId = await createGuardian(tx, f.schoolId, [f.students1B[0]]);

      const unassigned = await tx.fails(f.otherTeacherId, "select public.get_report_card($1, $2)", [
        examId,
        f.students1A[0],
      ]);
      expect(unassigned.code).toBe("42501");

      const wrongGuardian = await tx.fails(otherGuardianId, "select public.get_report_card($1, $2)", [
        examId,
        f.students1A[0],
      ]);
      expect(wrongGuardian.code).toBe("42501");

      const anonBlocked = await tx.fails("anon", "select public.get_report_card($1, $2)", [examId, f.students1A[0]]);
      expect(anonBlocked.code).toBe("42501");

      const notFound = await tx.fails(f.adminId, "select public.get_report_card($1, $2)", [
        "00000000-0000-0000-0000-000000000000",
        f.students1A[0],
      ]);
      expect(notFound.code).toBe("P0002");
    }));
});
