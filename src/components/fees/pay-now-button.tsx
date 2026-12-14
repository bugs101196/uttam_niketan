"use client";

import Script from "next/script";
import { useState } from "react";
import { Button } from "@/components/ui/form";
import { confirmOnlinePaymentAction, startOnlinePaymentAction } from "@/app/(parent)/parent/(protected)/fees/actions";

// Minimal shape of the Razorpay Checkout widget this file actually uses --
// see https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/.
// Loaded from Razorpay's own CDN (checkout.js), not bundled -- it's their
// hosted, PCI-scope-reducing widget, not something to vendor or reimplement.
interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: { name?: string };
  theme?: { color?: string };
  handler: (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => void;
  modal?: { ondismiss?: () => void };
}
interface RazorpayCheckout {
  open(): void;
}
declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayCheckout;
  }
}

export function PayNowButton({ invoiceId, studentName, label }: { invoiceId: string; studentName: string; label: string }) {
  const [status, setStatus] = useState<"idle" | "starting" | "paying" | "confirming">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);

  async function handleClick() {
    setMessage(null);
    setStatus("starting");

    const result = await startOnlinePaymentAction(invoiceId);
    if (!result.ok) {
      setStatus("idle");
      setMessage(result.message);
      return;
    }

    if (!window.Razorpay) {
      setStatus("idle");
      setMessage("Payment is still loading. Please try again in a moment.");
      return;
    }

    setStatus("paying");
    const checkout = new window.Razorpay({
      key: result.keyId,
      amount: result.amountPaise,
      currency: "INR",
      name: "Uttam Niketan",
      description: `${result.invoiceLabel} — ${studentName}`,
      order_id: result.orderId,
      prefill: { name: result.guardianName },
      theme: { color: "#7a1f2b" },
      modal: {
        ondismiss: () => setStatus("idle"),
      },
      handler: (response) => {
        setStatus("confirming");
        confirmOnlinePaymentAction(response.razorpay_order_id, response.razorpay_payment_id, response.razorpay_signature)
          .then((confirmResult) => {
            setMessage(confirmResult.message);
            setStatus("idle");
          })
          .catch(() => {
            setMessage("We received your payment but could not confirm it here. Please contact the office if it does not show shortly.");
            setStatus("idle");
          });
      },
    });
    checkout.open();
  }

  const busy = status !== "idle";

  return (
    <div>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" onReady={() => setScriptReady(true)} />
      <Button type="button" variant="primary" className="mt-2" disabled={busy || !scriptReady} onClick={handleClick}>
        {status === "starting" ? "Starting…" : status === "confirming" ? "Confirming…" : status === "paying" ? "Paying…" : `Pay ${label} now`}
      </Button>
      {message ? (
        <p className="mt-2 text-sm" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
