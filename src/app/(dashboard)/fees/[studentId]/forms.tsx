"use client";

import { useActionState } from "react";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui/form";
import { formatMoney } from "@/lib/money";
import type { FeesActionState } from "./actions";

type BoundAction = (prev: FeesActionState, formData: FormData) => Promise<FeesActionState>;

export function CreateInvoiceForm({ action }: { action: BoundAction }) {
  const [state, formAction, pending] = useActionState<FeesActionState, FormData>(action, {});
  const errors = state.fieldErrors ?? {};

  return (
    <div className="space-y-4">
      {state.message ? <Alert tone="error">{state.message}</Alert> : null}
      {state.success ? <Alert tone="success">{state.success}</Alert> : null}
      <form key={state.attempt ?? 0} action={formAction} className="flex flex-wrap items-end gap-3" noValidate>
        <div className="min-w-48 flex-1">
          <Field label="Label" htmlFor="invoice_label" error={errors.label} hint='e.g. "Term 1, 2026-27"'>
            <Input id="invoice_label" name="label" required invalid={!!errors.label} autoComplete="off" />
          </Field>
        </div>
        <div>
          <Field label="Due date (optional)" htmlFor="invoice_due_date" error={errors.dueDate} hint="For fee reminders">
            <Input id="invoice_due_date" name="due_date" type="date" invalid={!!errors.dueDate} />
          </Field>
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create invoice"}
        </Button>
      </form>
    </div>
  );
}

export function RecordPaymentForm({ action, balance }: { action: BoundAction; balance: number }) {
  const [state, formAction, pending] = useActionState<FeesActionState, FormData>(action, {});
  const errors = state.fieldErrors ?? {};

  return (
    <div className="space-y-3">
      {state.message ? <Alert tone="error">{state.message}</Alert> : null}
      {state.success ? <Alert tone="success">{state.success}</Alert> : null}
      <form key={state.attempt ?? 0} action={formAction} className="flex flex-wrap items-end gap-3" noValidate>
        <div className="w-32">
          <Field
            label="Amount (₹)"
            htmlFor="payment_amount"
            error={errors.amount}
            hint={`Balance ${formatMoney(balance)} · a partial amount is fine`}
          >
            <Input
              id="payment_amount"
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              required
              invalid={!!errors.amount}
            />
          </Field>
        </div>
        <div className="min-w-48 flex-1">
          <Field label="Note (optional)" htmlFor="payment_note" error={errors.note}>
            <Input id="payment_note" name="note" autoComplete="off" />
          </Field>
        </div>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Recording…" : "Record cash payment"}
        </Button>
      </form>
    </div>
  );
}

export function ReversePaymentForm({ action }: { action: BoundAction }) {
  const [state, formAction, pending] = useActionState<FeesActionState, FormData>(action, {});
  const errors = state.fieldErrors ?? {};

  if (state.success) return <Alert tone="success">{state.success}</Alert>;

  return (
    <div className="space-y-2">
      {state.message ? <Alert tone="error">{state.message}</Alert> : null}
      <form key={state.attempt ?? 0} action={formAction} className="flex flex-wrap items-end gap-2" noValidate>
        <div className="min-w-40 flex-1">
          <Field label="Reason for reversal" htmlFor="reverse_reason" error={errors.reason}>
            <Textarea id="reverse_reason" name="reason" required invalid={!!errors.reason} />
          </Field>
        </div>
        <Button type="submit" variant="danger" disabled={pending}>
          {pending ? "Reversing…" : "Reverse"}
        </Button>
      </form>
    </div>
  );
}

export function RefundForm({ action, maxAmount }: { action: BoundAction; maxAmount: number }) {
  const [state, formAction, pending] = useActionState<FeesActionState, FormData>(action, {});
  const errors = state.fieldErrors ?? {};

  return (
    <div className="space-y-3">
      {state.message ? <Alert tone="error">{state.message}</Alert> : null}
      {state.success ? <Alert tone="success">{state.success}</Alert> : null}
      <form key={state.attempt ?? 0} action={formAction} className="flex flex-wrap items-end gap-3" noValidate>
        <div className="w-32">
          <Field
            label="Amount (₹)"
            htmlFor="refund_amount"
            error={errors.amount}
            hint={`Up to ${formatMoney(maxAmount)} paid so far`}
          >
            <Input
              id="refund_amount"
              name="amount"
              type="number"
              min="0.01"
              max={maxAmount}
              step="0.01"
              required
              invalid={!!errors.amount}
            />
          </Field>
        </div>
        <div className="min-w-48 flex-1">
          <Field label="Reason" htmlFor="refund_reason" error={errors.reason}>
            <Input id="refund_reason" name="reason" required invalid={!!errors.reason} autoComplete="off" />
          </Field>
        </div>
        <Button type="submit" variant="danger" disabled={pending}>
          {pending ? "Recording…" : "Record refund"}
        </Button>
      </form>
    </div>
  );
}

export function ConcessionForm({
  action,
  feeHeads,
}: {
  action: BoundAction;
  feeHeads: { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState<FeesActionState, FormData>(action, {});
  const errors = state.fieldErrors ?? {};

  return (
    <div className="space-y-3">
      {state.message ? <Alert tone="error">{state.message}</Alert> : null}
      {state.success ? <Alert tone="success">{state.success}</Alert> : null}
      <form key={state.attempt ?? 0} action={formAction} className="grid gap-3 sm:grid-cols-5" noValidate>
        <Field label="Fee head" htmlFor="concession_fee_head" error={errors.fee_head_id}>
          <Select id="concession_fee_head" name="fee_head_id" required defaultValue="">
            <option value="">Choose…</option>
            {feeHeads.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Type" htmlFor="concession_kind" error={errors.kind}>
          <Select id="concession_kind" name="kind" defaultValue="percentage">
            <option value="percentage">Percentage</option>
            <option value="amount">Flat amount (₹)</option>
          </Select>
        </Field>
        <Field label="Value" htmlFor="concession_value" error={errors.value}>
          <Input id="concession_value" name="value" type="number" min="0.01" step="0.01" required invalid={!!errors.value} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Reason" htmlFor="concession_reason" error={errors.reason}>
            <Input id="concession_reason" name="reason" required invalid={!!errors.reason} autoComplete="off" />
          </Field>
        </div>
        <div className="sm:col-span-5">
          <Button type="submit" variant="secondary" disabled={pending}>
            {pending ? "Adding…" : "Add concession"}
          </Button>
        </div>
      </form>
    </div>
  );
}
