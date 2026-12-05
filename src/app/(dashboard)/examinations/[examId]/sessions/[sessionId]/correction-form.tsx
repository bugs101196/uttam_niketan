"use client";

import { useActionState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui/form";
import { correctExamMark, type ExamCorrectionState } from "../../../actions";

export function CorrectionForm({
  examId,
  sessionId,
  studentId,
  studentName,
  current,
  maxMarks,
}: {
  examId: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  current: number | null;
  maxMarks: number;
}) {
  const [state, action, pending] = useActionState<ExamCorrectionState, FormData>(
    correctExamMark.bind(null, sessionId, examId),
    {},
  );
  const idBase = `correct-${studentId}`;

  return (
    <form action={action} className="mt-3 space-y-3 rounded-lg border border-border bg-background p-3">
      {state.message ? <Alert tone="error">{state.message}</Alert> : null}
      {state.success ? <Alert tone="success">{state.success}</Alert> : null}
      <input type="hidden" name="student_id" value={studentId} />
      <Field
        label={`New marks for ${studentName} (out of ${maxMarks})`}
        htmlFor={`${idBase}-marks`}
        error={state.fieldErrors?.obtained_marks}
      >
        <Input
          id={`${idBase}-marks`}
          name="obtained_marks"
          type="number"
          min={0}
          max={maxMarks}
          step="0.01"
          defaultValue={current ?? ""}
          invalid={!!state.fieldErrors?.obtained_marks}
        />
      </Field>
      <Field label="Reason (kept in the history)" htmlFor={`${idBase}-reason`} error={state.fieldErrors?.reason}>
        <Input id={`${idBase}-reason`} name="reason" required maxLength={300} invalid={!!state.fieldErrors?.reason} />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save correction"}
      </Button>
    </form>
  );
}
