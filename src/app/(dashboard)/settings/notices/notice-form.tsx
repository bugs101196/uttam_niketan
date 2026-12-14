"use client";

import { useActionState, useId } from "react";
import { Alert, Button, Field, Input, Textarea } from "@/components/ui/form";
import type { AdminNotice } from "@/services/notices";
import type { FormState } from "./actions";

type EchoState = FormState & { attempt?: number };

const initial: EchoState = {};

export function NoticeForm({
  action,
  notice,
  submitLabel,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  notice?: AdminNotice;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState<EchoState, FormData>(
    async (prev, formData) => ({ ...(await action(prev, formData)), attempt: (prev.attempt ?? 0) + 1 }),
    initial,
  );
  const id = useId();
  const errors = state.fieldErrors ?? {};

  return (
    <form key={state.attempt} action={formAction} className="space-y-4">
      {state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : state.success ? (
        <Alert tone="success">{state.success}</Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title (English)" htmlFor={`${id}-title_en`} error={errors.title_en}>
          <Input id={`${id}-title_en`} name="title_en" defaultValue={notice?.title.en} required invalid={Boolean(errors.title_en)} />
        </Field>
        <Field label="Title (Hindi)" htmlFor={`${id}-title_hi`} error={errors.title_hi}>
          <Input id={`${id}-title_hi`} name="title_hi" defaultValue={notice?.title.hi} required invalid={Boolean(errors.title_hi)} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Body (English)" htmlFor={`${id}-body_en`} error={errors.body_en}>
          <Textarea id={`${id}-body_en`} name="body_en" defaultValue={notice?.body.en} required invalid={Boolean(errors.body_en)} />
        </Field>
        <Field label="Body (Hindi)" htmlFor={`${id}-body_hi`} error={errors.body_hi}>
          <Textarea id={`${id}-body_hi`} name="body_hi" defaultValue={notice?.body.hi} required invalid={Boolean(errors.body_hi)} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Notice date" htmlFor={`${id}-notice_date`} error={errors.notice_date}>
          <Input
            id={`${id}-notice_date`}
            name="notice_date"
            type="date"
            defaultValue={notice?.date}
            required
            invalid={Boolean(errors.notice_date)}
          />
        </Field>
        <Field
          label="Feature on home page until"
          htmlFor={`${id}-highlight_until`}
          hint="Optional — leave blank to never feature it"
          error={errors.highlight_until}
        >
          <Input
            id={`${id}-highlight_until`}
            name="highlight_until"
            type="date"
            defaultValue={notice?.highlightUntil ?? ""}
            invalid={Boolean(errors.highlight_until)}
          />
        </Field>
        <label className="flex min-h-12 items-center gap-2 pt-6 font-medium">
          <input type="checkbox" name="is_published" defaultChecked={notice?.isPublished ?? true} />
          Published (visible on the website)
        </label>
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}
