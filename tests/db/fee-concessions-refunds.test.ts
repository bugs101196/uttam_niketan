// Permanent automated coverage for fee concessions and refunds (ERP roadmap
// §15, docs/post-audit-roadmap-expansion branch). See
// 20261203000300_fee_concessions_and_refunds.sql for the design notes this
// mirrors: concessions are a snapshot applied only at create_invoice() time,
// and a refund is a negative fee_payments row (so every existing balance
// computation keeps working) plus its own fee_refunds audit row.
import { afterAll, describe, expect, it } from "vitest";
import { closePool, createGuardian, createSchool, createUser, Tx, withTx } from "./helpers";

afterAll(closePool);

async function insertFeeHead(tx: Tx, schoolId: string, name = "Tuition") {
  const [row] = await tx.query<{ id: string }>(
    "system",
    "insert into public.fee_heads (school_id, name) values ($1, $2) returning id",
    [schoolId, name],
  );
  return row.id;
}

async function insertFeeStructure(
  tx: Tx,
  f: { schoolId: string; yearId: string; classId: string; feeHeadId: string },
  amount = 1000,
) {
  await tx.query(
    "system",
    "insert into public.fee_structures (school_id, academic_year_id, class_id, fee_head_id, amount) values ($1, $2, $3, $4, $5)",
    [f.schoolId, f.yearId, f.classId, f.feeHeadId, amount],
  );
}

async function insertConcession(
  tx: Tx,
  f: { schoolId: string; adminId: string },
  studentId: string,
  feeHeadId: string,
  kind: "amount" | "percentage",
  value: number,
) {
  const [row] = await tx.query<{ id: string }>(
    "system",
    `insert into public.fee_concessions (school_id, student_id, fee_head_id, kind, value, reason, created_by)
     values ($1, $2, $3, $4, $5, 'scholarship', $6) returning id`,
    [f.schoolId, studentId, feeHeadId, kind, value, f.adminId],
  );
  return row.id;
}

describe("fee_concessions", () => {
  it("reduces the invoice line amount at creation time (flat amount)", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const headId = await insertFeeHead(tx, f.schoolId);
      await insertFeeStructure(tx, { ...f, classId: f.class1Id, feeHeadId: headId }, 1000);
      await insertConcession(tx, f, f.students1A[0], headId, "amount", 300);

      const [invoice] = await tx.query<{ id: string; total_amount: string }>(
        f.adminId,
        "select * from public.create_invoice($1, $2)",
        [f.students1A[0], "Term 1"],
      );
      expect(invoice.total_amount).toBe("700.00");

      const [item] = await tx.query<{ amount: string; concession_id: string }>(
        f.adminId,
        "select amount, concession_id from public.invoice_items where invoice_id = $1",
        [invoice.id],
      );
      expect(item.amount).toBe("700.00");
      expect(item.concession_id).not.toBeNull();
    }));

  it("reduces the invoice line amount at creation time (percentage)", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const headId = await insertFeeHead(tx, f.schoolId);
      await insertFeeStructure(tx, { ...f, classId: f.class1Id, feeHeadId: headId }, 1000);
      await insertConcession(tx, f, f.students1A[0], headId, "percentage", 25);

      const [invoice] = await tx.query<{ total_amount: string }>(
        f.adminId,
        "select * from public.create_invoice($1, $2)",
        [f.students1A[0], "Term 1"],
      );
      expect(invoice.total_amount).toBe("750.00");
    }));

  it("never floors below zero even if the concession exceeds the fee amount", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const headId = await insertFeeHead(tx, f.schoolId);
      await insertFeeStructure(tx, { ...f, classId: f.class1Id, feeHeadId: headId }, 500);
      await insertConcession(tx, f, f.students1A[0], headId, "amount", 900);

      const [invoice] = await tx.query<{ total_amount: string }>(
        f.adminId,
        "select * from public.create_invoice($1, $2)",
        [f.students1A[0], "Term 1"],
      );
      expect(invoice.total_amount).toBe("0.00");
    }));

  it("never retroactively rewrites an already-issued invoice", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const headId = await insertFeeHead(tx, f.schoolId);
      await insertFeeStructure(tx, { ...f, classId: f.class1Id, feeHeadId: headId }, 1000);

      const [before] = await tx.query<{ id: string; total_amount: string }>(
        f.adminId,
        "select * from public.create_invoice($1, $2)",
        [f.students1A[0], "Before concession"],
      );
      expect(before.total_amount).toBe("1000.00");

      await insertConcession(tx, f, f.students1A[0], headId, "amount", 300);

      // The invoice created above must still read 1000.00 -- a concession
      // added afterwards only affects invoices created from now on.
      const [stillBefore] = await tx.query<{ total_amount: string }>(
        "system",
        "select total_amount from public.student_invoices where id = $1",
        [before.id],
      );
      expect(stillBefore.total_amount).toBe("1000.00");

      const [after] = await tx.query<{ total_amount: string }>(
        f.adminId,
        "select * from public.create_invoice($1, $2)",
        [f.students1A[0], "After concession"],
      );
      expect(after.total_amount).toBe("700.00");
    }));

  it("at most one active concession per student per fee head", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const headId = await insertFeeHead(tx, f.schoolId);
      await insertConcession(tx, f, f.students1A[0], headId, "amount", 100);
      const error = await tx.fails(
        "system",
        `insert into public.fee_concessions (school_id, student_id, fee_head_id, kind, value, reason, created_by)
         values ($1, $2, $3, 'percentage', 10, 'second one', $4)`,
        [f.schoolId, f.students1A[0], headId, f.adminId],
      );
      expect(error.code).toBe("23505");
    }));

  it("blocks office and teachers from reading or writing concessions", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const officeId = await createUser(tx, f.schoolId, "office");
      const headId = await insertFeeHead(tx, f.schoolId);
      await insertConcession(tx, f, f.students1A[0], headId, "amount", 100);

      for (const actor of [officeId, f.teacherId]) {
        expect(await tx.query(actor, "select id from public.fee_concessions")).toHaveLength(0);
        const error = await tx.fails(
          actor,
          `insert into public.fee_concessions (school_id, student_id, fee_head_id, kind, value, reason, created_by)
           values ($1, $2, $3, 'amount', 50, 'x', $4)`,
          [f.schoolId, f.students1B[0], headId, actor],
        );
        expect(error.code).toBe("42501");
      }
    }));
});

describe("record_refund", () => {
  async function invoiceWithPayment(tx: Tx, amountPaid = 1000) {
    const f = await createSchool(tx);
    const headId = await insertFeeHead(tx, f.schoolId);
    await insertFeeStructure(tx, { ...f, classId: f.class1Id, feeHeadId: headId }, 1000);
    const [invoice] = await tx.query<{ id: string }>(f.adminId, "select * from public.create_invoice($1, $2)", [
      f.students1A[0],
      "Term 1",
    ]);
    await tx.query(f.adminId, "select * from public.record_cash_payment($1, $2, $3)", [invoice.id, amountPaid, ""]);
    return { f, invoiceId: invoice.id };
  }

  it("refunds part of what was paid, as a negative fee_payments row plus its own audit row", () =>
    withTx(async (tx) => {
      const { f, invoiceId } = await invoiceWithPayment(tx, 1000);

      const [refund] = await tx.query<{ id: string; payment_id: string; amount: string }>(
        f.adminId,
        "select * from public.record_refund($1, $2, $3)",
        [invoiceId, 400, "overpaid"],
      );
      expect(refund.amount).toBe("400.00");

      const [negRow] = await tx.query<{ amount: string; method: string }>(
        "system",
        "select amount, method from public.fee_payments where id = $1",
        [refund.payment_id],
      );
      expect(negRow.amount).toBe("-400.00");
      expect(negRow.method).toBe("cash");

      const [invoice] = await tx.query<{ status: string }>(
        "system",
        "select status from public.student_invoices where id = $1",
        [invoiceId],
      );
      // 1000 paid - 400 refunded = 600 of 1000 -- still partial, not paid.
      expect(invoice.status).toBe("partial");
    }));

  it("refuses to refund more than has actually been paid", () =>
    withTx(async (tx) => {
      const { f, invoiceId } = await invoiceWithPayment(tx, 500);
      const error = await tx.fails(f.adminId, "select * from public.record_refund($1, $2, $3)", [
        invoiceId,
        600,
        "too much",
      ]);
      expect(error.code).toBe("22023");
    }));

  it("blocks office and teachers from recording a refund", () =>
    withTx(async (tx) => {
      const { f, invoiceId } = await invoiceWithPayment(tx, 1000);
      const officeId = await createUser(tx, f.schoolId, "office");
      for (const actor of [officeId, f.teacherId]) {
        const error = await tx.fails(actor, "select * from public.record_refund($1, $2, $3)", [invoiceId, 100, "x"]);
        expect(error.code).toBe("42501");
      }
    }));

  it("lets a guardian see the refund through fee_payments/fee_refunds for their own child, nobody else's", () =>
    withTx(async (tx) => {
      const { f, invoiceId } = await invoiceWithPayment(tx, 1000);
      const [refund] = await tx.query<{ payment_id: string }>(f.adminId, "select * from public.record_refund($1, $2, $3)", [
        invoiceId,
        200,
        "overpaid",
      ]);

      const ownGuardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const otherGuardian = await createGuardian(tx, f.schoolId, [f.students1A[1]]);

      expect(await tx.query(ownGuardian, "select id from public.fee_refunds where payment_id = $1", [refund.payment_id]))
        .toHaveLength(1);
      expect(
        await tx.query(otherGuardian, "select id from public.fee_refunds where payment_id = $1", [refund.payment_id]),
      ).toHaveLength(0);
    }));
});
