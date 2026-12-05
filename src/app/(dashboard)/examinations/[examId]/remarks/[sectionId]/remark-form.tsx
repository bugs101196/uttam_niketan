"use client";

import { useActionState } from "react";
import { Alert, Button, Field, Textarea } from "@/components/ui/form";
import { upsertExamRemark, type ExamRemarkState } from "../../../actions";

export function RemarkForm({
  examId,
  sectionId,
  studentId,
  studentName,
  current,
}: {
  examId: string;
  sectionId: string;
  studentId: string;
  studentName: string;
  current: string | null;
}) {
  const [state, action, pending] = useActionState<ExamRemarkState, FormData>(
    upsertExamRemark.bind(null, examId, sectionId, studentId),
    {},
  );
  const idBase = `remark-${studentId}`;

  return (
    <form action={action} className="space-y-2">
      <Field label={`Remark for ${studentName}`} htmlFor={idBase} error={state.fieldErrors?.remark}>
        <Textarea
          id={idBase}
          name="remark"
          defaultValue={current ?? ""}
          maxLength={1000}
          rows={2}
          invalid={!!state.fieldErrors?.remark}
        />
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Saving…" : current ? "Save" : "Add remark"}
        </Button>
        {state.success ? <Alert tone="success">{state.success}</Alert> : null}
      </div>
      {state.message ? <Alert tone="error">{state.message}</Alert> : null}
    </form>
  );
}
