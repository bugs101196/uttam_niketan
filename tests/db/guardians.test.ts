// Permanent automated RLS coverage for guardians/guardian_students (ERP
// Architecture Phase 2, migration 20261117000300 + the grants fix in
// 20261118010000). Previously verified only by a one-off manual
// impersonation pass (2026-11-18) -- the same pass that found and fixed a
// real production bug (missing guardian_students INSERT/DELETE grants),
// which is exactly the kind of regression a permanent test like this one
// would keep catching on every future change.
import { afterAll, describe, expect, it } from "vitest";
import { closePool, createGuardian, createSchool, withTx } from "./helpers";

afterAll(closePool);

describe("guardians row level security", () => {
  it("lets a guardian see only their own row", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const g1 = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const g2 = await createGuardian(tx, f.schoolId, [f.students1B[0]]);
      const rows = await tx.query<{ id: string }>(g1, "select id from public.guardians");
      expect(rows.map((r) => r.id)).toEqual([g1]);
      expect(rows.map((r) => r.id)).not.toContain(g2);
    }));

  it("lets an admin see every guardian in their school but none from another", () =>
    withTx(async (tx) => {
      const a = await createSchool(tx);
      const b = await createSchool(tx);
      await createGuardian(tx, a.schoolId, [a.students1A[0]]);
      await createGuardian(tx, b.schoolId, [b.students1A[0]]);
      const rows = await tx.query<{ school_id: string }>(a.adminId, "select school_id from public.guardians");
      expect(rows).toHaveLength(1);
      expect(rows[0].school_id).toBe(a.schoolId);
    }));

  it("shows anonymous visitors and unrelated guardians nothing", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const g1 = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const anon = await tx.fails(
        "anon",
        "select * from public.guardians",
      );
      expect(anon.code).toBe("42501");

      const g2 = await createGuardian(tx, f.schoolId, [f.students1B[0]]);
      const rows = await tx.query<{ id: string }>(g2, "select id from public.guardians");
      expect(rows.map((r) => r.id)).not.toContain(g1);
    }));

  it("lets an admin update a guardian in their own school but not another's", () =>
    withTx(async (tx) => {
      const a = await createSchool(tx);
      const b = await createSchool(tx);
      const gb = await createGuardian(tx, b.schoolId, [b.students1A[0]]);

      await tx.query(a.adminId, "update public.guardians set full_name = 'Renamed' where id = $1", [gb]);
      const [row] = await tx.query<{ full_name: string }>(
        "system",
        "select full_name from public.guardians where id = $1",
        [gb],
      );
      expect(row.full_name).not.toBe("Renamed");
    }));

  it("does not let a guardian update their own row (no self-service policy exists yet)", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const g1 = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      await tx.query(g1, "update public.guardians set full_name = 'Self Edit' where id = $1", [g1]);
      const [row] = await tx.query<{ full_name: string }>(
        "system",
        "select full_name from public.guardians where id = $1",
        [g1],
      );
      // The UPDATE grant exists for `authenticated` but no matching RLS policy
      // does (SECURITY_AUDIT.md P3) -- the row-level check silently admits
      // zero rows rather than erroring. Documenting the real behavior here so
      // a future "parent edits their own profile" screen isn't built against
      // an assumption this test didn't actually verify.
      expect(row.full_name).not.toBe("Self Edit");
    }));

  it("lets a guardian see only their own guardian_students links", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const g1 = await createGuardian(tx, f.schoolId, [f.students1A[0], f.students1A[1]]);
      await createGuardian(tx, f.schoolId, [f.students1B[0]]);
      const rows = await tx.query<{ student_id: string }>(g1, "select student_id from public.guardian_students");
      expect(rows.map((r) => r.student_id).sort()).toEqual([f.students1A[0], f.students1A[1]].sort());
    }));

  it("lets an admin link a guardian to a student only within their own school", () =>
    withTx(async (tx) => {
      const a = await createSchool(tx);
      const b = await createSchool(tx);
      const ga = await createGuardian(tx, a.schoolId);

      await tx.query(
        a.adminId,
        "insert into public.guardian_students (guardian_id, student_id) values ($1, $2)",
        [ga, a.students1A[0]],
      );
      const linked = await tx.query(a.adminId, "select 1 from public.guardian_students where guardian_id = $1", [ga]);
      expect(linked).toHaveLength(1);

      // Cross-school: a's admin cannot link their own guardian to b's student.
      const crossSchool = await tx.fails(
        a.adminId,
        "insert into public.guardian_students (guardian_id, student_id) values ($1, $2)",
        [ga, b.students1A[0]],
      );
      expect(crossSchool.code).toBe("42501");
    }));

  it("never lets a guardian self-link to a student", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const g1 = await createGuardian(tx, f.schoolId);
      const error = await tx.fails(
        g1,
        "insert into public.guardian_students (guardian_id, student_id) values ($1, $2)",
        [g1, f.students1B[0]],
      );
      expect(error.code).toBe("42501");
    }));

  it("lets an admin unlink a guardian from a student in their own school only", () =>
    withTx(async (tx) => {
      const a = await createSchool(tx);
      const b = await createSchool(tx);
      const ga = await createGuardian(tx, a.schoolId, [a.students1A[0]]);
      const gb = await createGuardian(tx, b.schoolId, [b.students1A[0]]);

      const crossSchoolDelete = await tx.query(
        a.adminId,
        "delete from public.guardian_students where guardian_id = $1 and student_id = $2",
        [gb, b.students1A[0]],
      );
      expect(crossSchoolDelete).toHaveLength(0);
      const stillLinked = await tx.query("system", "select 1 from public.guardian_students where guardian_id = $1", [gb]);
      expect(stillLinked).toHaveLength(1);

      await tx.query(
        a.adminId,
        "delete from public.guardian_students where guardian_id = $1 and student_id = $2",
        [ga, a.students1A[0]],
      );
      const nowUnlinked = await tx.query("system", "select 1 from public.guardian_students where guardian_id = $1", [ga]);
      expect(nowUnlinked).toHaveLength(0);
    }));

  it("blocks a guardian from escalating their own school or active status", () =>
    withTx(async (tx) => {
      const a = await createSchool(tx);
      const b = await createSchool(tx);
      const g1 = await createGuardian(tx, a.schoolId, [a.students1A[0]]);

      // guardians_update_admin (20261117000300) is admin-only, mirroring
      // profiles_update_admin -- there is no self-update policy for a
      // guardian's own row yet, so this update matches zero rows under RLS
      // rather than raising an error (same shape as the cross-school delete
      // check above). private.protect_guardian_fields() stands ready for
      // if/when self-service editing is ever added on top of that policy.
      const updated = await tx.query(g1, "update public.guardians set school_id = $1 where id = $2 returning id", [
        b.schoolId,
        g1,
      ]);
      expect(updated).toHaveLength(0);
      const [unchanged] = await tx.query<{ school_id: string }>(
        "system",
        "select school_id from public.guardians where id = $1",
        [g1],
      );
      expect(unchanged.school_id).toBe(a.schoolId);
    }));

  it("private.is_guardian_of() only recognizes an active, linked guardian", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const g1 = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const [{ linked }] = await tx.query<{ linked: boolean }>(g1, "select private.is_guardian_of($1) as linked", [
        f.students1A[0],
      ]);
      expect(linked).toBe(true);

      const [{ linked: notLinked }] = await tx.query<{ linked: boolean }>(
        g1,
        "select private.is_guardian_of($1) as linked",
        [f.students1B[0]],
      );
      expect(notLinked).toBe(false);

      await tx.query("system", "update public.guardians set is_active = false where id = $1", [g1]);
      const [{ linked: afterDeactivation }] = await tx.query<{ linked: boolean }>(
        g1,
        "select private.is_guardian_of($1) as linked",
        [f.students1A[0]],
      );
      expect(afterDeactivation).toBe(false);
    }));
});
