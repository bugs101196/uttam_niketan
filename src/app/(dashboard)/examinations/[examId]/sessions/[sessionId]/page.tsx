import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/form";
import { requireStaff } from "@/lib/auth/staff";
import { formatDateTime } from "@/lib/dates";
import { getExamSessionDetail, getExamSessionHistory, type ExamHistoryEntry } from "@/services/examinations";
import { lockExamSession } from "../../../actions";
import { SessionStatusBadge } from "../../../session-status-badge";
import { CorrectionForm } from "./correction-form";
import { MarksEditor } from "./marks-editor";

export const metadata: Metadata = { title: "Examinations" };

export default async function ExamSessionPage({
  params,
}: {
  params: Promise<{ examId: string; sessionId: string }>;
}) {
  const staff = await requireStaff();
  const { examId, sessionId } = await params;
  // RLS hides sessions outside a teacher's sections, so they get a 404.
  const session = await getExamSessionDetail(sessionId);
  if (!session) notFound();

  const isAdmin = staff.role === "admin";
  const history = isAdmin && session.status !== "draft" ? await getExamSessionHistory(session.id) : [];
  const marked = session.roster.filter((r) => r.obtainedMarks !== null);
  const totalObtained = marked.reduce((n, r) => n + (r.obtainedMarks ?? 0), 0);
  const average = marked.length ? Math.round((totalObtained / marked.length / session.maxMarks) * 1000) / 10 : null;

  return (
    <div>
      <Link href={`/examinations/${examId}`} className="inline-flex min-h-11 items-center font-semibold text-brand">
        ← Back to the exam
      </Link>
      <div className="mt-1 mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{session.subject}</h1>
        <SessionStatusBadge status={session.status} />
      </div>
      <p className="-mt-2 mb-4 text-muted">
        {session.sectionLabel} · out of {session.maxMarks}
      </p>

      {session.status === "draft" ? (
        <MarksEditor
          examId={examId}
          sessionId={session.id}
          subject={session.subject}
          maxMarks={session.maxMarks}
          rows={session.roster}
        />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-surface p-3">
              <p className="text-sm text-muted">Students marked</p>
              <p className="text-2xl font-bold">{marked.length}</p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-3">
              <p className="text-sm text-muted">Average</p>
              <p className="text-2xl font-bold">{average !== null ? `${average}%` : "—"}</p>
            </div>
          </div>

          <p className="mb-3 text-sm text-muted">
            {session.status === "locked"
              ? "Locked — no further changes can be made."
              : isAdmin
                ? "Submitted. Use “Correct” to change a mark; every correction is recorded."
                : "Submitted. Ask the school office if a mark needs to be corrected."}
          </p>

          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
            {session.roster.map((row) => (
              <li key={row.studentId} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">
                    {row.rollNo ? <span className="mr-2 text-muted">{row.rollNo}.</span> : null}
                    {row.name}
                  </p>
                  <span className="font-semibold">
                    {row.obtainedMarks !== null ? `${row.obtainedMarks} / ${session.maxMarks}` : "—"}
                  </span>
                </div>
                {isAdmin && session.status === "submitted" ? (
                  <details className="mt-1">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">
                      Correct
                    </summary>
                    <CorrectionForm
                      examId={examId}
                      sessionId={session.id}
                      studentId={row.studentId}
                      studentName={row.name}
                      current={row.obtainedMarks}
                      maxMarks={session.maxMarks}
                    />
                  </details>
                ) : null}
              </li>
            ))}
          </ul>

          {isAdmin ? (
            <section aria-labelledby="history" className="mt-8">
              <h2 id="history" className="mb-2 text-lg font-bold">
                History
              </h2>
              <ol className="space-y-2">
                {history.map((entry, i) => (
                  <li key={i} className="rounded-lg border border-border bg-surface px-4 py-3 text-sm">
                    <HistoryLine entry={entry} roster={session.roster} maxMarks={session.maxMarks} />
                  </li>
                ))}
              </ol>
              {session.status === "submitted" ? (
                <form action={lockExamSession.bind(null, session.id, examId)} className="mt-4">
                  <Button type="submit" variant="secondary">
                    Lock these marks
                  </Button>
                  <p className="mt-1 text-sm text-muted">Locking prevents any further corrections.</p>
                </form>
              ) : null}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function HistoryLine({
  entry,
  roster,
  maxMarks,
}: {
  entry: ExamHistoryEntry;
  roster: { studentId: string; name: string }[];
  maxMarks: number;
}) {
  const when = <span className="text-muted">{formatDateTime(entry.at)}</span>;
  if (entry.action === "exam_marks.corrected") {
    const name = roster.find((r) => r.studentId === entry.details.student_id)?.name ?? "A student";
    return (
      <p>
        {when} — <strong>{entry.actor}</strong> changed {name} from {String(entry.details.from)} to{" "}
        {String(entry.details.to)} (out of {maxMarks}). Reason: “{String(entry.details.reason ?? "")}”
      </p>
    );
  }
  if (entry.action === "exam_marks.submitted") {
    return (
      <p>
        {when} — <strong>{entry.actor}</strong> submitted marks.
      </p>
    );
  }
  if (entry.action === "exam_marks.locked") {
    return (
      <p>
        {when} — <strong>{entry.actor}</strong> locked these marks.
      </p>
    );
  }
  return (
    <p>
      {when} — {entry.action}
    </p>
  );
}
