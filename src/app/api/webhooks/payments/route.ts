import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { razorpayConfig } from "@/lib/payments/config";

// Razorpay webhook: the authoritative safety net for online payments (ERP
// Architecture §9.3). Modeled directly on app/api/webhooks/whatsapp/route.ts's
// signature-then-parse order -- nothing is parsed or written until the raw
// body's signature checks out.
//
// Configure https://<site>/api/webhooks/payments as the webhook URL in the
// Razorpay dashboard, subscribed to "payment.captured", with
// RAZORPAY_WEBHOOK_SECRET set to the same secret shown there.
//
// This is a *different* secret from RAZORPAY_KEY_SECRET (used for the
// checkout-callback signature verified inside record_online_payment()) --
// Razorpay issues the two separately, for two different purposes.

export const dynamic = "force-dynamic";

function verifyWebhookSignature(raw: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signature, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

interface RazorpayPaymentCapturedEvent {
  event: string;
  payload: {
    payment: {
      entity: { id: string; order_id: string };
    };
  };
}

export async function POST(request: NextRequest) {
  const raw = await request.text();
  const { webhookSecret } = razorpayConfig();

  if (!verifyWebhookSignature(raw, request.headers.get("x-razorpay-signature"), webhookSecret)) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  let payload: RazorpayPaymentCapturedEvent;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }

  if (payload.event !== "payment.captured") {
    // Other event types (order.paid, payment.failed, …) aren't acted on yet.
    return NextResponse.json({ received: true, ignored: payload.event });
  }

  const payment = payload.payload?.payment?.entity;
  if (!payment?.order_id || !payment?.id) {
    return new NextResponse("Bad request", { status: 400 });
  }

  // The webhook doesn't carry the checkout signature (that only exists on
  // the client-side callback) -- but record_online_payment() still requires
  // one, since the signature IS the authorization check, not a convenience.
  // Razorpay's webhook payload has no equivalent field to pass through, so
  // this route recomputes the same checkout-style signature itself, using
  // the same key secret the function will verify against -- it is allowed
  // to, because the webhook's own signature (checked above) already proves
  // this request genuinely came from Razorpay.
  const { keySecret } = razorpayConfig();
  const checkoutSignature = createHmac("sha256", keySecret).update(`${payment.order_id}|${payment.id}`).digest("hex");

  const db = createAdminClient();
  const { error } = await db.rpc("record_online_payment", {
    p_gateway_order_id: payment.order_id,
    p_gateway_payment_id: payment.id,
    p_gateway_signature: checkoutSignature,
  });

  if (error) {
    // "already consumed" is the expected outcome when the client-side
    // callback already recorded this payment -- not a failure to retry.
    if (error.code === "55000") return NextResponse.json({ received: true, already: true });
    console.error("payments webhook: record_online_payment failed", error.code);
    return new NextResponse("Retry later", { status: 500 });
  }

  return NextResponse.json({ received: true });
}
