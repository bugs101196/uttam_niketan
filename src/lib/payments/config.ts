// Server-side Razorpay settings. Nothing here is NEXT_PUBLIC_ except the key
// id, which Razorpay's own checkout widget needs in the browser by design
// (it identifies the merchant account, it is not a secret -- the key
// *secret* below is what must never reach the browser or the logs).
//
// The key secret is needed in two places for two different reasons, and
// both must be kept in sync by whoever sets them up:
//   - here (process.env), so Next.js server code can call Razorpay's REST
//     API (Basic Auth) to create an order.
//   - in the database (`private.app_secrets`, key 'razorpay_key_secret'),
//     so the record_online_payment() function can verify a payment's HMAC
//     signature without ever sending the secret back out to application
//     code. Seeded via the Supabase SQL Editor, never a migration -- see
//     the 20261214000100 migration's own comment.

export interface RazorpayConfig {
  configured: boolean;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}

export function razorpayConfig(env: Record<string, string | undefined> = process.env): RazorpayConfig {
  const keyId = env.RAZORPAY_KEY_ID ?? "";
  const keySecret = env.RAZORPAY_KEY_SECRET ?? "";
  return {
    configured: Boolean(keyId && keySecret),
    keyId,
    keySecret,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET ?? "",
  };
}
