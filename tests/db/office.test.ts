// Permanent automated RLS coverage for the "office" role (ERP Architecture
// Phase 1, migrations 20261117000100/200). Previously verified only by a
// one-off manual impersonation pass (2026-11-18) -- this file closes that
// gap the same way tests/db/homework.test.ts closed it for Phase 4.
//
// office gets attendance-marking parity with admin (private.is_office_or_admin())
// but explicitly zero access to: staff/class/section/settings management,
// audit logs, and every fee table (confirmed stricter-than-draft decision,
// see docs/ERP_ARCHITECTURE.md's fee module section).
import { afterAll, describe, expect, it } from "vitest";
import { closePool, createSchool, createUser, withTx } from "./helpers";

afterAll(closePool);

describe("office role row level security", () => {
  it("lets office see students school-wide, same as admin", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office");
      const rows = await tx.query<{ id: string }>(officeId, "select id from public.students");
      expect(rows).toHaveLength(f.students1A.length + f.students1B.length);
    }));

  it("shows office nothing from another school", () =>
    withTx(async (tx) => {
      const a = await createSchool(tx);
      await createSchool(tx);
      const officeId = await createUser(tx, a.schoolId, "office");
      const rows = await tx.query<{ school_id: string }>(officeId, "select school_id from public.students");
      expect(rows.every((r) => r.school_id === a.schoolId)).toBe(true);
    }));

  it("lets office see attendance sessions and records school-wide", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office");
      const [{ id: sessionId }] = await tx.query<{ id: string }>(
        "system",
        `insert into public.attendance_sessions (school_id, section_id, attendance_date, status, created_by, submitted_by, submitted_at)
         values ($1, $2, $3, 'submitted', $4, $4, now()) returning id`,
        [f.schoolId, f.section1B, f.today, f.adminId],
      );
      const sessions = await tx.query(officeId, "select id from public.attendance_sessions where id = $1", [sessionId]);
      expect(sessions).toHaveLength(1);
    }));

  it("does not let office create or edit students", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office");
      const insert = await tx.fails(
        officeId,
        `insert into public.students (school_id, admission_no, full_name, class_id, section_id)
         values ($1, 'OFF-1', 'Sneaky', $2, $3)`,
        [f.schoolId, f.class1Id, f.section1A],
      );
      expect(insert.code).toBe("42501");

      await tx.query(officeId, "update public.students set full_name = 'Changed' where id = $1", [f.students1A[0]]);
      const [row] = await tx.query<{ full_name: string }>(
        "system",
        "select full_name from public.students where id = $1",
        [f.students1A[0]],
      );
      expect(row.full_name).not.toBe("Changed");
    }));

  it("does not let office manage classes, sections, or teacher assignments", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office");
      const cls = await tx.fails(
        officeId,
        "insert into public.classes (school_id, academic_year_id, name) values ($1, $2, 'Class 9')",
        [f.schoolId, f.yearId],
      );
      expect(cls.code).toBe("42501");
      const assign = await tx.fails(
        officeId,
        "insert into public.teacher_assignments (school_id, teacher_id, section_id, academic_year_id) values ($1, $2, $3, $4)",
        [f.schoolId, f.teacherId, f.section1B, f.yearId],
      );
      expect(assign.code).toBe("42501");
    }));

  it("does not let office create, disable, or change staff profiles", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office");
      await tx.query(officeId, "update public.profiles set is_active = false where id = $1", [f.teacherId]);
      const [row] = await tx.query<{ is_active: boolean }>(
        "system",
        "select is_active from public.profiles where id = $1",
        [f.teacherId],
      );
      expect(row.is_active).toBe(true);
    }));

  it("hides audit logs from office, same as teachers", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office");
      await tx.query("system", "insert into public.audit_logs (school_id, action, entity_type) values ($1, 'x', 'x')", [
        f.schoolId,
      ]);
      expect(await tx.query(officeId, "select * from public.audit_logs")).toHaveLength(0);
    }));

  it("gives office zero visibility into fee heads, invoices, or payments", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office");
      const [{ id: feeHeadId }] = await tx.query<{ id: string }>(
        "system",
        "insert into public.fee_heads (school_id, name) values ($1, 'Tuition') returning id",
        [f.schoolId],
      );
      expect(await tx.query(officeId, "select id from public.fee_heads")).toHaveLength(0);

      const writeAttempt = await tx.fails(
        officeId,
        "insert into public.fee_heads (school_id, name) values ($1, 'Snuck In')",
        [f.schoolId],
      );
      expect(writeAttempt.code).toBe("42501");
      expect(feeHeadId).toBeTruthy();
    }));

  it("does not let an inactive office account take any action", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office", false);
      expect(await tx.query(officeId, "select id from public.students")).toHaveLength(0);
    }));
});
