import { describe, expect, afterAll, it } from "vitest";
import { closePool, createSchool, createUser, Tx, withTx } from "./helpers";

afterAll(closePool);

/** A second year mirroring the fixture's Class 1 (A, B) / Class 2 (A) shape, as copy_class_structure would produce. */
async function createTargetYear(tx: Tx, schoolId: string) {
  const [{ id: yearId }] = await tx.query<{ id: string }>(
    "system",
    `insert into public.academic_years (school_id, name, start_date, end_date, is_active)
     values ($1, 'Next', now()::date + 200, now()::date + 565, false) returning id`,
    [schoolId],
  );
  const mkClass = async (name: string, order: number) =>
    (
      await tx.query<{ id: string }>(
        "system",
        "insert into public.classes (school_id, academic_year_id, name, sort_order) values ($1, $2, $3, $4) returning id",
        [schoolId, yearId, name, order],
      )
    )[0].id;
  const mkSection = async (classId: string, name: string) =>
    (
      await tx.query<{ id: string }>(
        "system",
        "insert into public.sections (class_id, school_id, academic_year_id, name) values ($1, $2, $3, $4) returning id",
        [classId, schoolId, yearId, name],
      )
    )[0].id;

  const class1Id = await mkClass("Class 1", 1);
  const class2Id = await mkClass("Class 2", 2);
  return {
    yearId,
    class1Id,
    class2Id,
    section1A: await mkSection(class1Id, "A"),
    section1B: await mkSection(class1Id, "B"),
    section2A: await mkSection(class2Id, "A"),
  };
}

describe("year-end promotion: promote_students", () => {
  it("promotes students into the next class, same section letter, in the target year", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const target = await createTargetYear(tx, f.schoolId);

      const decisions = f.students1A.map((studentId) => ({ student_id: studentId, leaving: false, class_id: target.class2Id, section_id: target.section2A }));
      const [result] = await tx.query<{ promote_students: { promoted: number; left: number } }>(
        f.adminId,
        "select public.promote_students($1, $2::jsonb) as promote_students",
        [target.yearId, JSON.stringify(decisions)],
      );
      expect(result.promote_students).toEqual({ promoted: 3, left: 0 });

      const moved = await tx.query<{ class_id: string; section_id: string }>(
        "system",
        "select class_id, section_id from public.students where id = any($1)",
        [f.students1A],
      );
      for (const row of moved) {
        expect(row.class_id).toBe(target.class2Id);
        expect(row.section_id).toBe(target.section2A);
      }

      const [audit] = await tx.query<{ action: string }>(
        "system",
        "select action from public.audit_logs where entity_id = $1 and action = 'students.promoted'",
        [target.yearId],
      );
      expect(audit.action).toBe("students.promoted");
    }));

  it("marks a student as leaving instead of moving them into the target year", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const target = await createTargetYear(tx, f.schoolId);
      const [staying, leaving] = f.students1B;

      const decisions = [
        { student_id: staying, leaving: false, class_id: target.class2Id, section_id: target.section2A },
        { student_id: leaving, leaving: true },
      ];
      const [result] = await tx.query<{ promote_students: { promoted: number; left: number } }>(
        f.adminId,
        "select public.promote_students($1, $2::jsonb) as promote_students",
        [target.yearId, JSON.stringify(decisions)],
      );
      expect(result.promote_students).toEqual({ promoted: 1, left: 1 });

      const [leftStudent] = await tx.query<{ enrollment_status: string; class_id: string }>(
        "system",
        "select enrollment_status, class_id from public.students where id = $1",
        [leaving],
      );
      expect(leftStudent.enrollment_status).toBe("transferred");
      expect(leftStudent.class_id).toBe(f.class1Id); // untouched -- still points at the old year's class

      const [movedStudent] = await tx.query<{ class_id: string }>(
        "system",
        "select class_id from public.students where id = $1",
        [staying],
      );
      expect(movedStudent.class_id).toBe(target.class2Id);
    }));

  it("rejects a non-admin caller", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const target = await createTargetYear(tx, f.schoolId);
      const office = await createUser(tx, f.schoolId, "office");

      const decisions = [{ student_id: f.students1A[0], leaving: false, class_id: target.class2Id, section_id: target.section2A }];
      const err = await tx.fails(office, "select public.promote_students($1, $2::jsonb)", [target.yearId, JSON.stringify(decisions)]);
      expect(err.code).toBe("42501");
    }));

  it("rejects a target class/section that isn't actually part of the target year", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const target = await createTargetYear(tx, f.schoolId);

      // f.class2Id/section2A belong to the SOURCE year, not the target --
      // an easy mistake if the UI ever sent the wrong year's ids.
      const decisions = [{ student_id: f.students1A[0], leaving: false, class_id: f.class2Id, section_id: f.section2A }];
      const err = await tx.fails(f.adminId, "select public.promote_students($1, $2::jsonb)", [target.yearId, JSON.stringify(decisions)]);
      expect(err.code).toBe("22023");
    }));

  it("rejects promoting a student who isn't active", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const target = await createTargetYear(tx, f.schoolId);
      await tx.query("system", "update public.students set enrollment_status = 'inactive' where id = $1", [f.students1A[0]]);

      const decisions = [{ student_id: f.students1A[0], leaving: false, class_id: target.class2Id, section_id: target.section2A }];
      const err = await tx.fails(f.adminId, "select public.promote_students($1, $2::jsonb)", [target.yearId, JSON.stringify(decisions)]);
      expect(err.code).toBe("55000");
    }));

  it("is atomic: one bad decision in a batch rolls back every update already made in that same call", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const target = await createTargetYear(tx, f.schoolId);

      const decisions = [
        // Valid -- would succeed on its own.
        { student_id: f.students1A[0], leaving: false, class_id: target.class2Id, section_id: target.section2A },
        // Invalid -- a section that doesn't belong to that class.
        { student_id: f.students1A[1], leaving: false, class_id: target.class1Id, section_id: target.section2A },
      ];
      await tx.fails(f.adminId, "select public.promote_students($1, $2::jsonb)", [target.yearId, JSON.stringify(decisions)]);

      const [first] = await tx.query<{ class_id: string }>(
        "system",
        "select class_id from public.students where id = $1",
        [f.students1A[0]],
      );
      expect(first.class_id).toBe(f.class1Id); // not the target class -- rolled back
    }));
});
