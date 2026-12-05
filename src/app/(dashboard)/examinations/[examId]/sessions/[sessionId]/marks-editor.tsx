"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui/form";
import type { ExamRosterRow } from "@/services/examinations";
import { saveExamMarksDraft, submitExamMarks } from "../../../actions";

export function MarksEditor({
  examId,
  sessionId,
  subject,
  maxMarks,
  rows,
}: {
  examId: string;
  sessionId: string;
  subject: string;
  maxMarks: number;
  rows: ExamRosterRow[];
}) {
  const router = useRouter();
  const [marks, setMarks] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((r) => [r.studentId, r.obtainedMarks === null ? "" : String(r.obtainedMarks)])),
  );
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const unmarked = useMemo(() => rows.filter((r) => marks[r.studentId] === "").length, [marks, rows]);
  const anyInvalid = useMemo(
    () => Object.values(marks).some((v) => v !== "" && (Number(v) < 0 || Number(v) > maxMarks)),
    [marks, maxMarks],
  );

  // Warn before leaving with unsaved marks.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function setMark(studentId: string, value: string) {
    setMarks((m) => ({ ...m, [studentId]: value }));
    setDirty(true);
    setMessage(null);
  }

  const records = () =>
    Object.entries(marks)
      .filter((entry): entry is [string, string] => entry[1] !== "")
      .map(([student_id, value]) => ({ student_id, obtained_marks: Number(value) }));

  function save() {
    startTransition(async () => {
      const result = await saveExamMarksDraft(sessionId, records());
      if (result.ok) {
        setDirty(false);
        setMessage({ tone: "success", text: "Draft saved." });
      } else {
        setMessage({ tone: "error", text: result.message ?? "Could not save. Please try again." });
      }
    });
  }

  function submit() {
    const summary = `Submit ${subject} marks for ${rows.length} student(s)?\n\nAfter submitting, only an administrator can make corrections.`;
    if (!window.confirm(summary)) return;
    startTransition(async () => {
      const result = await submitExamMarks(sessionId, examId, records());
      if (result.ok) {
        setDirty(false);
        router.refresh();
      } else {
        setMessage({ tone: "error", text: result.message ?? "Could not submit. Please try again." });
      }
    });
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-muted">
        There are no active students in this section.
      </div>
    );
  }

  return (
    <div className="pb-40">
      <p className="mb-3 text-sm text-muted">Enter each student&apos;s marks out of {maxMarks}.</p>

      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
        {rows.map((row) => {
          const value = marks[row.studentId];
          const invalid = value !== "" && (Number(value) < 0 || Number(value) > maxMarks);
          return (
            <li key={row.studentId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="font-semibold">
                  {row.rollNo ? <span className="mr-2 text-muted">{row.rollNo}.</span> : null}
                  {row.name}
                </p>
                {value === "" ? <p className="text-sm text-amber-700">Not marked</p> : null}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={maxMarks}
                  step="0.01"
                  aria-label={`Marks for ${row.name}, out of ${maxMarks}`}
                  value={value}
                  onChange={(e) => setMark(row.studentId, e.target.value)}
                  className={`h-11 w-24 rounded-lg border-2 px-3 text-right text-base font-semibold ${
                    invalid ? "border-red-500" : "border-border"
                  }`}
                />
                <span className="text-sm text-muted">/ {maxMarks}</span>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto max-w-6xl space-y-2 px-4 py-3">
          {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm" aria-live="polite">
              {rows.length - unmarked} of {rows.length} marked
              {unmarked ? <span className="text-amber-700"> · {unmarked} not marked</span> : null}
              {dirty ? <span className="text-muted"> · unsaved changes</span> : null}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={save} disabled={pending || !dirty || anyInvalid}>
                {pending ? "Saving…" : "Save draft"}
              </Button>
              <Button type="button" onClick={submit} disabled={pending || unmarked > 0 || anyInvalid}>
                Submit
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
