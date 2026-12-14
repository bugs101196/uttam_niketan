import { z } from "zod";

export const createInvoiceSchema = z.object({
  label: z.string().trim().min(1, "A label is required").max(100, "Must be at most 100 characters"),
  dueDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date")
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : null)),
});

export const cashPaymentSchema = z.object({
  amount: z.coerce
    .number({ message: "Enter an amount" })
    .positive("Amount must be greater than zero")
    .max(10_000_000, "Amount is too large"),
  note: z
    .string()
    .trim()
    .max(300, "Must be at most 300 characters")
    .optional()
    .transform((v) => v ?? ""),
});

export const reversePaymentSchema = z.object({
  reason: z.string().trim().min(3, "Give a short reason for the reversal").max(300, "Must be at most 300 characters"),
});

// Online payments (ERP Architecture §9.3, Phase 6). gateway_* fields come
// straight from Razorpay's checkout callback -- shape-validated here, the
// actual authorization is the signature check inside record_online_payment().
export const confirmOnlinePaymentSchema = z.object({
  gatewayOrderId: z.string().trim().min(1).max(100),
  gatewayPaymentId: z.string().trim().min(1).max(100),
  gatewaySignature: z.string().trim().regex(/^[0-9a-f]+$/i, "Invalid signature format").max(200),
});

export const feeHeadSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(50, "Must be at most 50 characters"),
  name_hi: z
    .string()
    .trim()
    .max(50, "Must be at most 50 characters")
    .optional()
    .transform((v) => (v ? v : null)),
});

export const feeAmountSchema = z.object({
  fee_head_id: z.string().uuid("Choose a fee head"),
  amount: z.coerce
    .number({ message: "Enter an amount" })
    .min(0, "Amount cannot be negative")
    .max(10_000_000, "Amount is too large"),
});

export const concessionSchema = z
  .object({
    fee_head_id: z.string().uuid("Choose a fee head"),
    kind: z.enum(["amount", "percentage"], { message: "Choose amount or percentage" }),
    value: z.coerce.number({ message: "Enter a value" }).positive("Value must be greater than zero"),
    reason: z.string().trim().min(3, "Give a short reason for the concession").max(300, "Must be at most 300 characters"),
  })
  .refine((v) => v.kind === "amount" || v.value <= 100, { message: "A percentage must be 100 or less", path: ["value"] });

export const refundSchema = z.object({
  amount: z.coerce
    .number({ message: "Enter an amount" })
    .positive("Amount must be greater than zero")
    .max(10_000_000, "Amount is too large"),
  reason: z.string().trim().min(3, "Give a short reason for the refund").max(300, "Must be at most 300 characters"),
});

export const lateFeePolicySchema = z.object({
  late_fee_percentage: z.coerce
    .number({ message: "Enter a percentage" })
    .min(0, "Cannot be negative")
    .max(100, "Must be at most 100"),
  late_fee_grace_days: z.coerce
    .number({ message: "Enter a number of days" })
    .int("Must be a whole number")
    .min(0, "Cannot be negative")
    .max(365, "Must be at most 365"),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type CashPaymentInput = z.infer<typeof cashPaymentSchema>;
export type ReversePaymentInput = z.infer<typeof reversePaymentSchema>;
export type FeeHeadInput = z.infer<typeof feeHeadSchema>;
export type FeeAmountInput = z.infer<typeof feeAmountSchema>;
export type ConcessionInput = z.infer<typeof concessionSchema>;
export type RefundInput = z.infer<typeof refundSchema>;
export type LateFeePolicyInput = z.infer<typeof lateFeePolicySchema>;
