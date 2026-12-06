import { afterAll, describe, expect, it } from "vitest";
import { closePool, createSchool, withTx, type Tx } from "./helpers";

afterAll(closePool);

async function setPolicy(tx: Tx, schoolId: string, percentage: number, graceDays = 7) {
  await tx.query("system", "update public.schools set late_fee_percentage = $1, late_fee_grace_days = $2 where id = $3", [
    percentage,
    graceDays,
    schoolId,
  ]);
}

/** Inserts an invoice directly with a due date, bypassing create_invoice so tests can control it. */
async function insertInvoice(
  tx: Tx,
  f: { schoolId: string; studentId: string; yearId: string },
  options: { daysFromToday: number | null; totalAmount?: number; status?: string },
) {
  const [row] = await tx.query<{ id: string }>(
    "system",
    `insert into public.student_invoices (school_id, student_id, academic_year_id, label, total_amount, due_date, status)
     values ($1, $2, $3, 'Term 1', $4, case when $5::integer is null then null else (select current_date) + $5::integer end, $6)
     returning id`,
    [f.schoolId, f.studentId, f.yearId, options.totalAmount ?? 1000, options.daysFromToday, options.status ?? "unpaid"],
  );
  return row.id;
}

async function pay(tx: Tx, f: { schoolId: string; invoiceId: string; adminId: string }, amount: number) {
  await tx.query(
    "system",
    `insert into public.fee_payments (school_id, invoice_id, amount, method, received_by, recorded_via)
     values ($1, $2, $3, 'cash', $4, $4)`,
    [f.schoolId, f.invoiceId, amount, f.adminId],
  );
}

const scan = (tx: Tx) =>
  tx.query<{ scan_overdue_invoices_for_late_fees: number }>("service", "select public.scan_overdue_invoices_for_late_fees()");

const lateFeeItem = (tx: Tx, invoiceId: string) =>
  tx.query<{ amount: number }>(
    "system",
    `select ii.amount from public.invoice_items ii
     join public.fee_heads fh on fh.id = ii.fee_head_id
     where ii.invoice_id = $1 and fh.name = 'Late Fee'`,
    [invoiceId],
  );

const invoiceTotal = async (tx: Tx, invoiceId: string) => {
  const [row] = await tx.query<{ total_amount: number }>(
    "system",
    "select total_amount from public.student_invoices where id = $1",
    [invoiceId],
  );
  return row.total_amount;
};

describe("scan_overdue_invoices_for_late_fees", () => {
  it("charges a late fee on an overdue, unpaid invoice past the grace period, from the outstanding balance", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await setPolicy(tx, f.schoolId, 10, 5);
      const invoiceId = await insertInvoice(tx, { ...f, studentId: f.students1A[0] }, { daysFromToday: -10, totalAmount: 1000 });
      await pay(tx, { schoolId: f.schoolId, invoiceId, adminId: f.adminId }, 400); // balance now 600

      const [{ scan_overdue_invoices_for_late_fees: count }] = await scan(tx);
      expect(count).toBe(1);

      const [item] = await lateFeeItem(tx, invoiceId);
      expect(Number(item.amount)).toBe(60); // 10% of the 600 balance, not the 1000 total
      expect(Number(await invoiceTotal(tx, invoiceId))).toBe(1060);
    }));

  it("charges nothing while still inside the grace period", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await setPolicy(tx, f.schoolId, 10, 5);
      const invoiceId = await insertInvoice(tx, { ...f, studentId: f.students1A[0] }, { daysFromToday: -3 });
      await scan(tx);
      expect(await lateFeeItem(tx, invoiceId)).toHaveLength(0);
    }));

  it("charges nothing while the school's rate is 0 (the default, off)", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const invoiceId = await insertInvoice(tx, { ...f, studentId: f.students1A[0] }, { daysFromToday: -30 });
      await scan(tx);
      expect(await lateFeeItem(tx, invoiceId)).toHaveLength(0);
    }));

  it("charges nothing for an invoice with no due date at all", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await setPolicy(tx, f.schoolId, 10);
      const invoiceId = await insertInvoice(tx, { ...f, studentId: f.students1A[0] }, { daysFromToday: null });
      await scan(tx);
      expect(await lateFeeItem(tx, invoiceId)).toHaveLength(0);
    }));

  it("charges nothing for an invoice that is already paid or waived", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await setPolicy(tx, f.schoolId, 10);
      const paidId = await insertInvoice(tx, { ...f, studentId: f.students1A[0] }, { daysFromToday: -30, status: "paid" });
      const waivedId = await insertInvoice(tx, { ...f, studentId: f.students1A[1] }, { daysFromToday: -30, status: "waived" });
      await scan(tx);
      expect(await lateFeeItem(tx, paidId)).toHaveLength(0);
      expect(await lateFeeItem(tx, waivedId)).toHaveLength(0);
    }));

  it("never charges twice, even across repeated runs", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await setPolicy(tx, f.schoolId, 10);
      const invoiceId = await insertInvoice(tx, { ...f, studentId: f.students1A[0] }, { daysFromToday: -30 });
      await scan(tx);
      await scan(tx);
      await scan(tx);
      expect(await lateFeeItem(tx, invoiceId)).toHaveLength(1);
      expect(Number(await invoiceTotal(tx, invoiceId))).toBe(1100); // one 10% charge, not three
    }));

  it("auto-creates the school's own Late Fee fee head, scoped per school", () =>
    withTx(async (tx) => {
      const a = await createSchool(tx);
      const b = await createSchool(tx);
      await setPolicy(tx, a.schoolId, 10);
      await setPolicy(tx, b.schoolId, 5);
      await insertInvoice(tx, { ...a, studentId: a.students1A[0] }, { daysFromToday: -30 });
      await insertInvoice(tx, { ...b, studentId: b.students1A[0] }, { daysFromToday: -30 });
      await scan(tx);

      const heads = await tx.query<{ school_id: string }>(
        "system",
        "select school_id from public.fee_heads where name = 'Late Fee'",
      );
      expect(heads).toHaveLength(2);
      expect(new Set(heads.map((h) => h.school_id))).toEqual(new Set([a.schoolId, b.schoolId]));
    }));

  it("rounds the charge to 2 decimal places", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await setPolicy(tx, f.schoolId, 7.5);
      const invoiceId = await insertInvoice(tx, { ...f, studentId: f.students1A[0] }, { daysFromToday: -30, totalAmount: 999 });
      await scan(tx);
      const [item] = await lateFeeItem(tx, invoiceId);
      expect(Number(item.amount)).toBe(74.93); // round(999 * 0.075, 2)
    }));
});

describe("scan_overdue_invoices_for_late_fees access control", () => {
  it("lets nobody but the server run it", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      for (const actor of [f.adminId, f.teacherId, "anon"] as const) {
        expect((await tx.fails(actor, "select public.scan_overdue_invoices_for_late_fees()")).code).toBe("42501");
      }
    }));
});
