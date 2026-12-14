import "server-only";
import { razorpayConfig } from "@/lib/payments/config";

// Thin, swappable wrapper around Razorpay's Orders API -- per
// docs/ERP_ARCHITECTURE.md §9.3, nothing about the schema or the
// verification function depends on this specific gateway's SDK, only on
// getting back an order id to hand to the checkout widget.

export class RazorpayOrderError extends Error {}

export interface RazorpayOrder {
  id: string;
  amount: number; // paise
  currency: string;
}

/** amountPaise must be a positive integer (Razorpay's smallest currency unit, paise). */
export async function createRazorpayOrder(amountPaise: number, receipt: string): Promise<RazorpayOrder> {
  const config = razorpayConfig();
  if (!config.configured) {
    throw new RazorpayOrderError("Online payments are not configured yet.");
  }
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new RazorpayOrderError("Invalid amount.");
  }

  const auth = Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt }),
  });

  if (!response.ok) {
    // Never surface the raw gateway response to a parent -- log server-side only.
    console.error("razorpay: order creation failed", response.status, await response.text().catch(() => ""));
    throw new RazorpayOrderError("Could not start the payment. Please try again.");
  }

  const data = (await response.json()) as { id: string; amount: number; currency: string };
  return { id: data.id, amount: data.amount, currency: data.currency };
}
