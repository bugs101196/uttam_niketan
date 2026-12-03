"use client";

import { useActionState } from "react";
import { Alert, Button, Field, Input, Select } from "@/components/ui/form";
import type { CoachingBatchActionState, EnrollActionState } from "./actions";

export function BatchForm({
  action,
  submitLabel,
  pendingLabel,
  // Omitted entirely (not just empty) for office -- see actions.ts's note on
  // the confirmed "office gets zero fee visibility" rule carrying over here.
  feeHeads,
  defaultValues,
}: {
  action: (prev: CoachingBatchActionState, formData: FormData) => Promise<CoachingBatchActionState>;
  submitLabel: string;
  pendingLabel: string;
  feeHeads?: { id: string; name: string }[];
  defaultValues?: { name?: string; subject?: string; feeHeadId?: string | null };
}) {
  const [state, formAction, pending] = useActionState<CoachingBatchActionState, FormData>(action, {});
  const errors = state.fieldErrors ?? {};

  return (
    <div className="space-y-4">
      {state.message ? <Alert tone="error">{state.message}</Alert> : null}
      {state.success ? <Alert tone="success">{state.success}</Alert> : null}
      <form key={state.attempt ?? 0} action={formAction} className="grid gap-4 sm:grid-cols-3" noValidate>
        <Field label="Batch name" htmlFor="batch_name" error={errors.name}>
          <Input
            id="batch_name"
            name="name"
            required
            invalid={!!errors.name}
            autoComplete="off"
            defaultValue={defaultValues?.name}
            placeholder="Physics Batch A"
          />
        </Field>
        <Field label="Subject" htmlFor="batch_subject" error={errors.subject}>
          <Input
            id="batch_subject"
            name="subject"
            required
            invalid={!!errors.subject}
            autoComplete="off"
            defaultValue={defaultValues?.subject}
            placeholder="Physics"
          />
        </Field>
        {feeHeads ? (
          <Field label="Fee head (optional)" htmlFor="batch_fee_head" error={errors.fee_head_id}>
            <Select id="batch_fee_head" name="fee_head_id" defaultValue={defaultValues?.feeHeadId ?? ""}>
              <option value="">None</option>
              {feeHeads.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <div className="flex items-end sm:col-span-3">
          <Button type="submit" disabled={pending}>
            {pending ? pendingLabel : submitLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function EnrollForm({
  action,
}: {
  action: (prev: EnrollActionState, formData: FormData) => Promise<EnrollActionState>;
}) {
  const [state, formAction, pending] = useActionState<EnrollActionState, FormData>(action, {});

  return (
    <div className="space-y-3">
      {state.message ? <Alert tone="error">{state.message}</Alert> : null}
      {state.success ? <Alert tone="success">{state.success}</Alert> : null}
      <form key={state.attempt ?? 0} action={formAction} className="flex flex-wrap items-end gap-3" noValidate>
        <Field label="Student's admission number" htmlFor="enroll_admission_no">
          <Input id="enroll_admission_no" name="admission_no" required autoComplete="off" />
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? "Enrolling…" : "Enroll"}
        </Button>
      </form>
    </div>
  );
}
