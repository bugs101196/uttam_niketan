import { createHmac, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { closePool, createGuardian, createSchool, Tx, withTx } from "./helpers";

afterAll(closePool);

const SECRET = "test-razorpay-key-secret";

async function seedSecret(tx: Tx) {
  await tx.query(
    "system",
    `insert into private.app_secrets (key, value) values ('razorpay_key_secret', $1)
     on conflict (key) do update set value = excluded.value`,
    [SECRET],
  );
}

async function createInvoiceDirect(tx: Tx, f: { schoolId: string; studentId: string; yearId: string }, totalAmount = 1000) {
  const [row] = await tx.query<{ id: string }>(
    "system",
    `insert into public.student_invoices (school_id, student_id, academic_year_id, label, total_amount)
     values ($1, $2, $3, 'Term 1', $4) returning id`,
    [f.schoolId, f.studentId, f.yearId, totalAmount],
  );
  return row.id;
}

async function createOrder(
  tx: Tx,
  f: { schoolId: string; invoiceId: string; guardianId: string },
  amount = 1000,
  gatewayOrderId = `order_${randomUUID()}`,
) {
  await tx.query(
    "system",
    `insert into public.payment_orders (school_id, invoice_id, guardian_id, amount, gateway_order_id)
     values ($1, $2, $3, $4, $5)`,
    [f.schoolId, f.invoiceId, f.guardianId, amount, gatewayOrderId],
  );
  return gatewayOrderId;
}

function sign(orderId: string, paymentId: string, secret = SECRET) {
  return createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

describe("online payments: payment_orders + record_online_payment", () => {
  it("lets a guardian create a payment order for their own child's invoice, but not someone else's", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] });
      const guardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const otherGuardian = await createGuardian(tx, f.schoolId, [f.students1B[0]]);

      await tx.query(
        guardian,
        `insert into public.payment_orders (school_id, invoice_id, guardian_id, amount, gateway_order_id)
         values ($1, $2, $3, 1000, $4)`,
        [f.schoolId, invoiceId, guardian, `order_${randomUUID()}`],
      );

      const err = await tx.fails(
        otherGuardian,
        `insert into public.payment_orders (school_id, invoice_id, guardian_id, amount, gateway_order_id)
         values ($1, $2, $3, 1000, $4)`,
        [f.schoolId, invoiceId, otherGuardian, `order_${randomUUID()}`],
      );
      expect(err.code).toBe("42501");
    }));

  it("records a payment when the signature is valid, and marks the order consumed", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await seedSecret(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] });
      const guardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const orderId = await createOrder(tx, { ...f, invoiceId, guardianId: guardian });
      const paymentId = `pay_${randomUUID()}`;

      const [payment] = await tx.query<{ amount: string; method: string; status: string }>(
        guardian,
        "select * from public.record_online_payment($1, $2, $3)",
        [orderId, paymentId, sign(orderId, paymentId)],
      );
      expect(payment.amount).toBe("1000.00");
      expect(payment.method).toBe("online");
      expect(payment.status).toBe("completed");

      const [order] = await tx.query<{ status: string }>(
        "system",
        "select status from public.payment_orders where gateway_order_id = $1",
        [orderId],
      );
      expect(order.status).toBe("consumed");

      const [invoice] = await tx.query<{ status: string }>(
        "system",
        "select status from public.student_invoices where id = $1",
        [invoiceId],
      );
      expect(invoice.status).toBe("paid");
    }));

  it("rejects a forged or wrong signature", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await seedSecret(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] });
      const guardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const orderId = await createOrder(tx, { ...f, invoiceId, guardianId: guardian });

      const err = await tx.fails(guardian, "select * from public.record_online_payment($1, $2, $3)", [
        orderId,
        `pay_${randomUUID()}`,
        "0".repeat(64),
      ]);
      expect(err.code).toBe("42501");
    }));

  it("is idempotent: confirming the same payment twice returns the same row, never double-records", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await seedSecret(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] });
      const guardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const orderId = await createOrder(tx, { ...f, invoiceId, guardianId: guardian });
      const paymentId = `pay_${randomUUID()}`;
      const signature = sign(orderId, paymentId);

      const [first] = await tx.query<{ id: string }>(guardian, "select * from public.record_online_payment($1, $2, $3)", [
        orderId,
        paymentId,
        signature,
      ]);
      const [second] = await tx.query<{ id: string }>(guardian, "select * from public.record_online_payment($1, $2, $3)", [
        orderId,
        paymentId,
        signature,
      ]);
      expect(second.id).toBe(first.id);

      const [{ count }] = await tx.query<{ count: string }>(
        "system",
        "select count(*)::int as count from public.fee_payments where gateway_payment_id = $1",
        [paymentId],
      );
      expect(count).toBe("1");
    }));

  it("lets the webhook (service_role, no auth.uid()) confirm a payment it did not initiate as a guardian", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await seedSecret(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] });
      const guardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const orderId = await createOrder(tx, { ...f, invoiceId, guardianId: guardian });
      const paymentId = `pay_${randomUUID()}`;

      const [payment] = await tx.query<{ status: string }>("service", "select * from public.record_online_payment($1, $2, $3)", [
        orderId,
        paymentId,
        sign(orderId, paymentId),
      ]);
      expect(payment.status).toBe("completed");
    }));

  it("rejects a different guardian trying to consume someone else's order, even with a valid-looking call shape", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await seedSecret(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] });
      const owner = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const stranger = await createGuardian(tx, f.schoolId, [f.students1B[0]]);
      const orderId = await createOrder(tx, { ...f, invoiceId, guardianId: owner });
      const paymentId = `pay_${randomUUID()}`;

      // The stranger cannot produce a valid signature without the secret --
      // but even granting them one for this test (simulating a leaked
      // secret), the explicit ownership check must still reject them.
      const err = await tx.fails(stranger, "select * from public.record_online_payment($1, $2, $3)", [
        orderId,
        paymentId,
        sign(orderId, paymentId),
      ]);
      expect(err.code).toBe("42501");
    }));

  it("rejects an unknown gateway order id", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await seedSecret(tx);
      const guardian = await createGuardian(tx, f.schoolId, []);

      const err = await tx.fails(guardian, "select * from public.record_online_payment($1, $2, $3)", [
        `order_${randomUUID()}`,
        `pay_${randomUUID()}`,
        "0".repeat(64),
      ]);
      expect(err.code).toBe("P0002");
    }));
});
