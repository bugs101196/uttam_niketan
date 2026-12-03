// Permanent automated coverage for the coaching module's backend (ERP
// roadmap §14, docs/post-audit-roadmap-expansion branch) -- mirrors
// homework.test.ts's three-tier RLS shape (admin/office school-wide,
// assigned teacher scoped, unassigned teacher/other-school nothing,
// guardian scoped to their own child) plus a slimmer version of
// attendance.test.ts's workflow coverage for the new attendance functions.
import { afterAll, describe, expect, it } from "vitest";
import { closePool, createGuardian, createSchool, createUser, records, Tx, withTx, type SchoolFixture } from "./helpers";

afterAll(closePool);

async function insertBatch(tx: Tx, f: { schoolId: string; yearId: string }, name = "Physics Batch A") {
  const [row] = await tx.query<{ id: string }>(
    "system",
    `insert into public.coaching_batches (school_id, academic_year_id, name, subject)
     values ($1, $2, $3, 'Physics') returning id`,
    [f.schoolId, f.yearId, name],
  );
  return row.id;
}

async function assignBatchTeacher(tx: Tx, f: { schoolId: string; yearId: string }, teacherId: string, batchId: string) {
  await tx.query(
    "system",
    `insert into public.coaching_batch_teachers (school_id, teacher_id, batch_id, academic_year_id)
     values ($1, $2, $3, $4)`,
    [f.schoolId, teacherId, batchId, f.yearId],
  );
}

async function enroll(tx: Tx, f: { schoolId: string }, batchId: string, studentId: string) {
  await tx.query(
    "system",
    "insert into public.coaching_enrollments (school_id, batch_id, student_id) values ($1, $2, $3)",
    [f.schoolId, batchId, studentId],
  );
}

describe("coaching_batches / coaching_enrollments row level security", () => {
  it("lets an admin see batches school-wide but not from another school", () =>
    withTx(async (tx) => {
      const a = await createSchool(tx);
      const b = await createSchool(tx);
      await insertBatch(tx, a, "A1");
      await insertBatch(tx, a, "A2");
      await insertBatch(tx, b, "B1");

      const rows = await tx.query<{ school_id: string }>(a.adminId, "select school_id from public.coaching_batches");
      expect(rows).toHaveLength(2);
      expect(rows.every((r) => r.school_id === a.schoolId)).toBe(true);
    }));

  it("lets office staff see batches school-wide, same as admin", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office");
      await insertBatch(tx, f, "A1");
      await insertBatch(tx, f, "A2");

      expect(await tx.query(officeId, "select id from public.coaching_batches")).toHaveLength(2);
    }));

  it("lets an assigned teacher see only their own batch", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const mine = await insertBatch(tx, f, "Mine");
      await insertBatch(tx, f, "Not mine");
      await assignBatchTeacher(tx, f, f.teacherId, mine);

      const rows = await tx.query<{ id: string }>(f.teacherId, "select id from public.coaching_batches");
      expect(rows.map((r) => r.id)).toEqual([mine]);
    }));

  it("shows an unassigned teacher no batches at all", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await insertBatch(tx, f);
      expect(await tx.query(f.otherTeacherId, "select id from public.coaching_batches")).toHaveLength(0);
    }));

  it("lets a guardian see only their own child's batch", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const theirBatch = await insertBatch(tx, f, "Their child's batch");
      const otherBatch = await insertBatch(tx, f, "Someone else's batch");
      await enroll(tx, f, theirBatch, f.students1A[0]);
      await enroll(tx, f, otherBatch, f.students1A[1]);
      const guardianId = await createGuardian(tx, f.schoolId, [f.students1A[0]]);

      const rows = await tx.query<{ id: string }>(guardianId, "select id from public.coaching_batches");
      expect(rows.map((r) => r.id)).toEqual([theirBatch]);
    }));

  it("shows anonymous visitors no batches", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await insertBatch(tx, f);
      const error = await tx.fails("anon", "select * from public.coaching_batches");
      expect(error.code).toBe("42501");
    }));

  // The roadmap's own frontend acceptance criteria says this plainly
  // ("Admin/office can create a batch, enroll existing students") -- unlike
  // every other config table in this codebase (classes/sections/fee_heads
  // are admin-only), so this is tested explicitly rather than assumed.
  it("lets office staff create a batch and enroll an existing student", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office");
      const [batch] = await tx.query<{ id: string }>(
        officeId,
        `insert into public.coaching_batches (school_id, academic_year_id, name, subject)
         values ($1, $2, 'Chemistry Batch', 'Chemistry') returning id`,
        [f.schoolId, f.yearId],
      );
      await tx.query(officeId, "insert into public.coaching_enrollments (school_id, batch_id, student_id) values ($1, $2, $3)", [
        f.schoolId,
        batch.id,
        f.students1A[0],
      ]);
      const rows = await tx.query<{ student_id: string }>(
        "system",
        "select student_id from public.coaching_enrollments where batch_id = $1",
        [batch.id],
      );
      expect(rows.map((r) => r.student_id)).toEqual([f.students1A[0]]);
    }));

  it("blocks a teacher from creating a batch or enrolling a student", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const batch = await insertBatch(tx, f);
      await assignBatchTeacher(tx, f, f.teacherId, batch);

      const createError = await tx.fails(
        f.teacherId,
        `insert into public.coaching_batches (school_id, academic_year_id, name, subject)
         values ($1, $2, 'Hack Batch', 'Hack')`,
        [f.schoolId, f.yearId],
      );
      expect(createError.code).toBe("42501");

      // Even on their own assigned batch, a teacher cannot enroll students -- view-only.
      const enrollError = await tx.fails(
        f.teacherId,
        "insert into public.coaching_enrollments (school_id, batch_id, student_id) values ($1, $2, $3)",
        [f.schoolId, batch, f.students1A[0]],
      );
      expect(enrollError.code).toBe("42501");
    }));

  it("blocks anyone but an admin from assigning a teacher to a batch", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office");
      const batch = await insertBatch(tx, f);

      const error = await tx.fails(
        officeId,
        "insert into public.coaching_batch_teachers (school_id, teacher_id, batch_id, academic_year_id) values ($1, $2, $3, $4)",
        [f.schoolId, f.teacherId, batch, f.yearId],
      );
      expect(error.code).toBe("42501");

      await tx.query(
        f.adminId,
        "insert into public.coaching_batch_teachers (school_id, teacher_id, batch_id, academic_year_id) values ($1, $2, $3, $4)",
        [f.schoolId, f.teacherId, batch, f.yearId],
      );
      expect(
        await tx.query("system", "select 1 from public.coaching_batch_teachers where teacher_id = $1 and batch_id = $2", [
          f.teacherId,
          batch,
        ]),
      ).toHaveLength(1);
    }));
});

describe("coaching attendance workflow", () => {
  async function setupBatch(tx: Tx, f: SchoolFixture) {
    const batchId = await insertBatch(tx, f);
    await assignBatchTeacher(tx, f, f.teacherId, batchId);
    await enroll(tx, f, batchId, f.students1A[0]);
    await enroll(tx, f, batchId, f.students1A[1]);
    return batchId;
  }

  async function openSession(tx: Tx, actor: string, batchId: string, date: string) {
    const [session] = await tx.query<{ id: string; status: string }>(
      actor,
      "select * from public.open_coaching_attendance_session($1, $2)",
      [batchId, date],
    );
    return session;
  }

  it("opens a session idempotently for the assigned teacher", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const batchId = await setupBatch(tx, f);
      const first = await openSession(tx, f.teacherId, batchId, f.today);
      const second = await openSession(tx, f.teacherId, batchId, f.today);
      expect(second.id).toBe(first.id);
      expect(first.status).toBe("draft");
    }));

  it("refuses sessions for an unassigned teacher and a future date", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const batchId = await setupBatch(tx, f);
      const open = "select public.open_coaching_attendance_session($1, $2)";
      expect((await tx.fails(f.otherTeacherId, open, [batchId, f.today])).code).toBe("42501");

      const [{ tomorrow }] = await tx.query<{ tomorrow: string }>("system", "select ($1::date + 1)::text as tomorrow", [
        f.today,
      ]);
      expect((await tx.fails(f.teacherId, open, [batchId, tomorrow])).code).toBe("22023");
    }));

  it("lets office view but not take attendance for a batch", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const batchId = await setupBatch(tx, f);
      const officeId = await createUser(tx, f.schoolId, "office");
      const error = await tx.fails(officeId, "select public.open_coaching_attendance_session($1, $2)", [
        batchId,
        f.today,
      ]);
      expect(error.code).toBe("42501");
    }));

  it("saves a draft and reopens it with the saved statuses", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const batchId = await setupBatch(tx, f);
      const session = await openSession(tx, f.teacherId, batchId, f.today);
      await tx.query(f.teacherId, "select public.save_coaching_attendance_draft($1, $2)", [
        session.id,
        records(f.students1A.slice(0, 2), (i) => (i === 0 ? "absent" : "present")),
      ]);
      await tx.query(f.teacherId, "select public.save_coaching_attendance_draft($1, $2)", [
        session.id,
        records([f.students1A[0]], () => "present"),
      ]);
      const rows = await tx.query<{ student_id: string; status: string }>(
        f.teacherId,
        "select student_id, status from public.coaching_attendance_records where session_id = $1 order by student_id",
        [session.id],
      );
      expect(rows).toHaveLength(2);
      expect(rows.every((r) => r.status === "present")).toBe(true);
    }));

  it("rejects a record for a student who is not actively enrolled in the batch", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const batchId = await setupBatch(tx, f);
      const session = await openSession(tx, f.teacherId, batchId, f.today);
      // students1A[2] exists at the school but was never enrolled in this batch.
      const error = await tx.fails(f.teacherId, "select public.save_coaching_attendance_draft($1, $2)", [
        session.id,
        records([f.students1A[2]]),
      ]);
      expect(error.code).toBe("22023");
    }));

  it("submits only once every actively enrolled student has a record, then blocks further correction by non-admins", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const batchId = await setupBatch(tx, f);
      const session = await openSession(tx, f.teacherId, batchId, f.today);

      const missing = await tx.fails(f.teacherId, "select public.submit_coaching_attendance_session($1, $2)", [
        session.id,
        records([f.students1A[0]]),
      ]);
      expect(missing.code).toBe("22023");

      await tx.query(f.teacherId, "select public.submit_coaching_attendance_session($1, $2)", [
        session.id,
        records(f.students1A.slice(0, 2)),
      ]);
      const [row] = await tx.query<{ status: string }>(
        "system",
        "select status from public.coaching_attendance_sessions where id = $1",
        [session.id],
      );
      expect(row.status).toBe("submitted");

      // Only an admin can correct a submitted session.
      const correctError = await tx.fails(f.teacherId, "select public.correct_coaching_attendance_record($1, $2, $3, $4)", [
        session.id,
        f.students1A[0],
        "absent",
        "teacher tried to self-correct",
      ]);
      expect(correctError.code).toBe("42501");

      await tx.query(f.adminId, "select public.correct_coaching_attendance_record($1, $2, $3, $4)", [
        session.id,
        f.students1A[0],
        "absent",
        "corrected after the fact",
      ]);
      const [corrected] = await tx.query<{ status: string }>(
        "system",
        "select status from public.coaching_attendance_records where session_id = $1 and student_id = $2",
        [session.id, f.students1A[0]],
      );
      expect(corrected.status).toBe("absent");
    }));

  it("lets an admin lock a submitted session; a teacher cannot", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const batchId = await setupBatch(tx, f);
      const session = await openSession(tx, f.teacherId, batchId, f.today);
      await tx.query(f.teacherId, "select public.submit_coaching_attendance_session($1, $2)", [
        session.id,
        records(f.students1A.slice(0, 2)),
      ]);

      const lockError = await tx.fails(f.teacherId, "select public.lock_coaching_attendance_session($1)", [session.id]);
      expect(lockError.code).toBe("42501");

      await tx.query(f.adminId, "select public.lock_coaching_attendance_session($1)", [session.id]);
      const [row] = await tx.query<{ status: string }>(
        "system",
        "select status from public.coaching_attendance_sessions where id = $1",
        [session.id],
      );
      expect(row.status).toBe("locked");
    }));
});
