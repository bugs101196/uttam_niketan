import { afterAll, describe, expect, it } from "vitest";
import { closePool, createSchool, createUser, Tx, withTx } from "./helpers";

afterAll(closePool);

async function insertNotice(
  tx: Tx,
  schoolId: string,
  overrides: { notice_date?: string; highlight_until?: string | null; is_published?: boolean } = {},
) {
  const [row] = await tx.query<{ id: string }>(
    "system",
    `insert into public.notices (school_id, title_en, title_hi, body_en, body_hi, notice_date, highlight_until, is_published)
     values ($1, 'Title', 'शीर्षक', 'Body', 'विवरण', $2, $3, $4) returning id`,
    [schoolId, overrides.notice_date ?? "2026-12-01", overrides.highlight_until ?? null, overrides.is_published ?? true],
  );
  return row.id;
}

describe("notices: admin RLS", () => {
  it("lets an admin create, read and update a notice", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await tx.query(
        f.adminId,
        `insert into public.notices (school_id, title_en, title_hi, body_en, body_hi, notice_date)
         values ($1, 'Holiday', 'छुट्टी', 'Body', 'विवरण', '2026-12-01')`,
        [f.schoolId],
      );
      const rows = await tx.query<{ title_en: string }>(f.adminId, "select title_en from public.notices where school_id = $1", [
        f.schoolId,
      ]);
      expect(rows).toHaveLength(1);
      expect(rows[0].title_en).toBe("Holiday");
    }));

  it("blocks a teacher from writing a notice", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const err = await tx.fails(
        f.teacherId,
        `insert into public.notices (school_id, title_en, title_hi, body_en, body_hi, notice_date)
         values ($1, 'Holiday', 'छुट्टी', 'Body', 'विवरण', '2026-12-01')`,
        [f.schoolId],
      );
      expect(err.code).toBe("42501");
    }));

  it("blocks office staff from writing a notice -- notices are admin-only, not office-or-admin", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const office = await createUser(tx, f.schoolId, "office");
      const err = await tx.fails(
        office,
        `insert into public.notices (school_id, title_en, title_hi, body_en, body_hi, notice_date)
         values ($1, 'Holiday', 'छुट्टी', 'Body', 'विवरण', '2026-12-01')`,
        [f.schoolId],
      );
      expect(err.code).toBe("42501");
    }));

  it("gives a teacher nothing from the raw table -- notices_admin's `for all` policy gates SELECT too", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await insertNotice(tx, f.schoolId);
      // A teacher isn't blocked with an error on SELECT (RLS just filters
      // rows, it doesn't raise) -- they simply see nothing from the raw
      // table. They're meant to use published_notices() instead, same as a
      // guardian or the public site.
      const rows = await tx.query("system", "select 1 from public.notices"); // sanity: the row really exists
      expect(rows).toHaveLength(1);
      const asTeacher = await tx.query(f.teacherId, "select 1 from public.notices");
      expect(asTeacher).toHaveLength(0);
    }));
});

describe("notices: published_notices()", () => {
  it("returns only published notices, newest first, to anon", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await insertNotice(tx, f.schoolId, { notice_date: "2026-11-01", is_published: true });
      const laterId = await insertNotice(tx, f.schoolId, { notice_date: "2026-12-01", is_published: true });
      await insertNotice(tx, f.schoolId, { notice_date: "2026-12-10", is_published: false });

      const rows = await tx.query<{ id: string; notice_date: string }>("anon", "select * from public.published_notices()");
      expect(rows).toHaveLength(2);
      expect(rows[0].id).toBe(laterId); // newest published first; the unpublished Dec 10 one is excluded
    }));

  it("is also callable by any authenticated user, same result shape -- the function has no role check at all", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await insertNotice(tx, f.schoolId, { is_published: true });
      const rowsAnon = await tx.query("anon", "select * from public.published_notices()");
      const rowsAuthenticated = await tx.query(f.teacherId, "select * from public.published_notices()");
      expect(rowsAuthenticated).toEqual(rowsAnon);
    }));
});
