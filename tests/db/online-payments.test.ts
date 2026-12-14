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

async function createOrder(tx: Tx, guardian: string, invoiceId: string, expectedAmount: number, gatewayOrderId = `order_${randomUUID()}`) {
  const [row] = await tx.query<{ gateway_order_id: string; amount: string }>(
    guardian,
    "select * from public.create_payment_order($1, $2, $3)",
    [invoiceId, gatewayOrderId, expectedAmount],
  );
  return row;
}

function sign(orderId: string, paymentId: string, secret = SECRET) {
  return createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

describe("online payments: create_payment_order", () => {
  it("creates an order with the amount computed from the invoice's own balance", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] }, 1500);
      const guardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]);

      const order = await createOrder(tx, guardian, invoiceId, 1500);
      expect(order.amount).toBe("1500.00");
    }));

  it("computes the remaining balance, not the full invoice total, once a partial payment exists", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] }, 1500);
      const guardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      await tx.query(
        "system",
        `insert into public.fee_payments (school_id, invoice_id, amount, method, received_by, recorded_via)
         values ($1, $2, 500, 'cash', $3, $3)`,
        [f.schoolId, invoiceId, f.adminId],
      );

      const order = await createOrder(tx, guardian, invoiceId, 1000);
      expect(order.amount).toBe("1000.00");
    }));

  it("rejects when the expected amount disagrees with the invoice's actual balance, and creates no row", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] }, 1500);
      const guardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const gatewayOrderId = `order_${randomUUID()}`;

      // A real Razorpay order would have been created for ₹1,000 (stale --
      // the balance is actually ₹1,500) -- this must be rejected outright,
      // not silently stored with the fresh ₹1,500 against a stale ₹1,000
      // Razorpay order.
      const err = await tx.fails(guardian, "select * from public.create_payment_order($1, $2, $3)", [
        invoiceId,
        gatewayOrderId,
        1000,
      ]);
      expect(err.code).toBe("55000");

      const rows = await tx.query("system", "select 1 from public.payment_orders where gateway_order_id = $1", [gatewayOrderId]);
      expect(rows).toHaveLength(0);
    }));

  it("refuses to create an order for an invoice that isn't the guardian's own child's", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1B[0] });
      const guardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]); // a different child

      const err = await tx.fails(guardian, "select * from public.create_payment_order($1, $2, $3)", [
        invoiceId,
        `order_${randomUUID()}`,
        1000,
      ]);
      expect(err.code).toBe("42501");
    }));

  it("refuses to create an order for an already fully-paid invoice", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] }, 1000);
      const guardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      await tx.query(
        "system",
        `insert into public.fee_payments (school_id, invoice_id, amount, method, received_by, recorded_via)
         values ($1, $2, 1000, 'cash', $3, $3)`,
        [f.schoolId, invoiceId, f.adminId],
      );

      const err = await tx.fails(guardian, "select * from public.create_payment_order($1, $2, $3)", [
        invoiceId,
        `order_${randomUUID()}`,
        1000,
      ]);
      expect(err.code).toBe("55000");
    }));
});

describe("online payments: record_online_payment", () => {
  it("records a payment when the signature is valid, and marks the order consumed", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await seedSecret(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] }, 1000);
      const guardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const { gateway_order_id: orderId } = await createOrder(tx, guardian, invoiceId, 1000);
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
      const { gateway_order_id: orderId } = await createOrder(tx, guardian, invoiceId, 1000);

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
      const { gateway_order_id: orderId } = await createOrder(tx, guardian, invoiceId, 1000);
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

  it("does not let a guardian read back another family's payment via the idempotent shortcut, even knowing its payment id", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await seedSecret(tx);
      const victimInvoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] });
      const victim = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const { gateway_order_id: victimOrderId } = await createOrder(tx, victim, victimInvoiceId, 1000);
      const victimPaymentId = `pay_${randomUUID()}`;
      await tx.query(victim, "select * from public.record_online_payment($1, $2, $3)", [
        victimOrderId,
        victimPaymentId,
        sign(victimOrderId, victimPaymentId),
      ]);

      // Attacker has their own, unrelated, legitimate order -- and somehow
      // learned the victim's gateway_payment_id. Calling record_online_payment
      // with THEIR OWN order id (so the ownership check passes) but the
      // VICTIM's payment id must not return the victim's payment row: the
      // idempotent lookup is scoped to this exact order id, not the payment
      // id alone, so it finds nothing here and falls through to the
      // signature check, which the attacker cannot pass without the secret.
      const attackerInvoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1B[0] });
      const attacker = await createGuardian(tx, f.schoolId, [f.students1B[0]]);
      const { gateway_order_id: attackerOrderId } = await createOrder(tx, attacker, attackerInvoiceId, 1000);

      const err = await tx.fails(attacker, "select * from public.record_online_payment($1, $2, $3)", [
        attackerOrderId,
        victimPaymentId,
        "0".repeat(64),
      ]);
      // Rejected -- raised before the signature check even runs, because
      // this payment id is already attached to a different order -- the
      // point of this test is that the victim's row is never returned,
      // under any error code.
      expect(err.code).toBe("55000");
    }));

  it("lets the webhook (service_role, no auth.uid()) confirm a payment it did not initiate as a guardian", () =>
    withTx(async (tx) => {
      const f = await createSchool(tx);
      await seedSecret(tx);
      const invoiceId = await createInvoiceDirect(tx, { ...f, studentId: f.students1A[0] });
      const guardian = await createGuardian(tx, f.schoolId, [f.students1A[0]]);
      const { gateway_order_id: orderId } = await createOrder(tx, guardian, invoiceId, 1000);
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
      const { gateway_order_id: orderId } = await createOrder(tx, owner, invoiceId, 1000);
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
