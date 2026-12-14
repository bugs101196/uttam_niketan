"use server";

import { revalidatePath } from "next/cache";
import { requireGuardian } from "@/lib/auth/guardian";
import { describeFeesError } from "@/lib/fees";
import { confirmOnlinePaymentSchema } from "@/lib/validation/fees";
import { razorpayConfig } from "@/lib/payments/config";
import { createRazorpayOrder, RazorpayOrderError } from "@/lib/payments/razorpay";
import { confirmOnlinePayment, getOwnInvoiceById, savePaymentOrder } from "@/services/fees";

export interface StartPaymentResult {
  ok: true;
  orderId: string;
  amountPaise: number;
  keyId: string;
  invoiceLabel: string;
  studentName: string;
  guardianName: string;
}

export interface PaymentActionError {
  ok: false;
  message: string;
}

/** Creates a Razorpay order for one of the signed-in guardian's own invoices' outstanding balance. */
export async function startOnlinePaymentAction(invoiceId: string): Promise<StartPaymentResult | PaymentActionError> {
  const guardian = await requireGuardian();

  const invoice = await getOwnInvoiceById(invoiceId);
  if (!invoice) return { ok: false, message: "That invoice could not be found." };
  if (invoice.balance <= 0) return { ok: false, message: "This invoice has no balance due." };

  const config = razorpayConfig();
  if (!config.configured) return { ok: false, message: "Online payments are not set up yet. Please pay at the office." };

  const amountPaise = Math.round(invoice.balance * 100);

  let order;
  try {
    order = await createRazorpayOrder(amountPaise, invoice.id);
  } catch (error) {
    if (error instanceof RazorpayOrderError) return { ok: false, message: error.message };
    console.error("startOnlinePaymentAction: order creation failed", error);
    return { ok: false, message: "Could not start the payment. Please try again." };
  }

  try {
    // create_payment_order() independently recomputes the invoice's
    // balance and rejects -- creating no row at all -- if it disagrees
    // with invoice.balance (e.g. a cash payment landed between the read
    // above and this call). No separate mismatch check needed here: the
    // database is the one place this is actually enforced atomically.
    await savePaymentOrder(invoice.id, order.id, invoice.balance);
  } catch (error) {
    console.error("startOnlinePaymentAction: saving order failed", (error as { code?: string }).code);
    return { ok: false, message: describeFeesError(error as { code?: string; message?: string }) };
  }

  return {
    ok: true,
    orderId: order.id,
    amountPaise: order.amount,
    keyId: config.keyId,
    invoiceLabel: invoice.label,
    studentName: invoice.studentName,
    guardianName: guardian.fullName,
  };
}

export interface ConfirmPaymentResult {
  ok: boolean;
  message: string;
}

/** Called from the Razorpay checkout widget's own success handler -- see pay-now-button.tsx. */
export async function confirmOnlinePaymentAction(
  gatewayOrderId: string,
  gatewayPaymentId: string,
  gatewaySignature: string,
): Promise<ConfirmPaymentResult> {
  await requireGuardian();

  const parsed = confirmOnlinePaymentSchema.safeParse({ gatewayOrderId, gatewayPaymentId, gatewaySignature });
  if (!parsed.success) {
    return { ok: false, message: "Something went wrong with that payment. Please try again." };
  }

  try {
    await confirmOnlinePayment(parsed.data);
  } catch (error) {
    console.error("confirmOnlinePaymentAction: failed", (error as { code?: string }).code);
    return { ok: false, message: describeFeesError(error as { code?: string; message?: string }) };
  }

  revalidatePath("/parent/fees");
  return { ok: true, message: "Payment received. Thank you." };
}
