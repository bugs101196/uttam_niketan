import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Button, Input } from "@/components/ui/form";
import { countStatuses, STATUS_LABELS, type AttendanceStatus } from "@/lib/attendance";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate, formatDateTime, isIsoDate, todayIn } from "@/lib/dates";
import { getSchoolTimezone } from "@/services/attendance";
import {
  getCoachingBatchHeader,
  getCoachingSessionDetail,
  getCoachingSessionHistory,
  getCoachingSessionIdForDate,
  listCoachingEnrollments,
  type CoachingHistoryEntry,
} from "@/services/coaching";
import { enrollStudentAction, lockCoachingAttendance, startCoachingAttendance, unenrollStudentAction } from "../actions";
import { EnrollForm } from "../forms";
import { CorrectionForm } from "./correction-form";
import { RosterEditor } from "./roster-editor";

export const metadata: Metadata = { title: "Coaching batch" };

const attendanceErrors: Record<string, string> = {
  invalid: "Choose a valid date.",
  future: "Attendance cannot be taken for a future date.",
  "outside-year": "That date is outside the current academic year.",
  forbidden: "You can only take attendance for batches you are assigned to.",
  failed: "Attendance could not be opened. Please try again.",
};

const statusText: Record<AttendanceStatus, string> = {
  present: "text-green-700",
  absent: "text-red-700 font-semibold",
  late: "text-amber-700",
  excused: "text-blue-700",
};

export default async function CoachingBatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ batchId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const staff = await requireStaff();
  const { batchId } = await params;
  const sp = await searchParams;

  // RLS hides batches outside a teacher's assignment, so they get a 404.
  const batch = await getCoachingBatchHeader(batchId);
  if (!batch) notFound();

  const canManage = staff.role !== "teacher";
  const today = todayIn(await getSchoolTimezone(staff));
  const date = isIsoDate(sp.date) && sp.date <= today ? sp.date : today;

  const [enrollments, sessionId] = await Promise.all([
    listCoachingEnrollments(batchId),
    getCoachingSessionIdForDate(batchId, date),
  ]);
  const session = sessionId ? await getCoachingSessionDetail(sessionId) : null;
  const isAdmin = staff.role === "admin";
  const history = isAdmin && session && session.status !== "draft" ? await getCoachingSessionHistory(session.id) : [];
  const counts = session ? countStatuses(session.roster.flatMap((r) => (r.status ? [r.status] : []))) : null;

  return (
    <div className="space-y-8">
      <div>
        <Link href="/coaching" className="inline-flex min-h-11 items-center font-semibold text-brand">
          ← Coaching
        </Link>
        <h1 className="mt-1 text-2xl font-bold">{batch.name}</h1>
        <p className="text-muted">{batch.subject}</p>
      </div>

      <section aria-labelledby="enrolled-students" className="rounded-xl border border-border bg-surface p-5">
        <h2 id="enrolled-students" className="text-lg font-bold">
          Enrolled students ({enrollments.length})
        </h2>
        {enrollments.length === 0 ? (
          <p className="mt-2 text-muted">No students enrolled yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {enrollments.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <span>
                  {e.studentName} <span className="text-muted">· {e.sectionLabel}</span>
                </span>
                {canManage ? (
                  <form action={unenrollStudentAction.bind(null, batchId, e.id)}>
                    <Button type="submit" variant="danger">
                      Remove
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canManage ? (
          <div className="mt-4">
            <EnrollForm action={enrollStudentAction.bind(null, batchId)} />
          </div>
        ) : null}
      </section>

      <section aria-labelledby="attendance">
        <h2 id="attendance" className="mb-3 text-lg font-bold">
          Attendance
        </h2>

        <form className="flex flex-wrap items-end gap-3" aria-label="Choose date">
          <div>
            <label htmlFor="date" className="mb-1 block font-medium">
              Date
            </label>
            <Input id="date" name="date" type="date" defaultValue={date} max={today} />
          </div>
          <Button type="submit" variant="secondary">
            Show
          </Button>
          {date !== today ? (
            <Link href={`/coaching/${batchId}`} className="inline-flex min-h-12 items-center font-semibold text-brand">
              Back to today
            </Link>
          ) : null}
        </form>

        {sp.error && attendanceErrors[sp.error] ? (
          <div className="mt-4">
            <Alert tone="error">{attendanceErrors[sp.error]}</Alert>
          </div>
        ) : null}

        <div className="mt-4">
          {!session ? (
            enrollments.length === 0 ? (
              <p className="text-muted">Enroll a student above before taking attendance.</p>
            ) : (
              <form action={startCoachingAttendance}>
                <input type="hidden" name="batch_id" value={batchId} />
                <input type="hidden" name="date" value={date} />
                <Button type="submit">Take attendance for {date === today ? "today" : formatDate(date)}</Button>
              </form>
            )
          ) : session.status === "draft" ? (
            <RosterEditor sessionId={session.id} batchId={batchId} rows={session.roster} dateLabel={formatDate(date)} />
          ) : (
            <>
              {counts ? (
                <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(["present", "absent", "late", "excused"] as const).map((s) => (
                    <div key={s} className="rounded-xl border border-border bg-surface p-3">
                      <p className="text-sm text-muted">{STATUS_LABELS[s]}</p>
                      <p className="text-2xl font-bold">{counts[s]}</p>
                    </div>
                  ))}
                </div>
              ) : null}

              <p className="mb-3 text-sm text-muted">
                {session.status === "locked"
                  ? "Locked — no further changes can be made."
                  : isAdmin
                    ? "Submitted. Use “Correct” to change a mark; every correction is recorded."
                    : "Submitted. Ask an administrator if a mark needs to be corrected."}
              </p>

              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                {session.roster.map((row) => (
                  <li key={row.studentId} className={`px-4 py-3 ${row.status === "absent" ? "bg-red-50" : ""}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">
                        {row.rollNo ? <span className="mr-2 text-muted">{row.rollNo}.</span> : null}
                        {row.name}
                      </p>
                      <span className={row.status ? statusText[row.status] : "text-muted"}>
                        {row.status ? STATUS_LABELS[row.status] : "—"}
                      </span>
                    </div>
                    {isAdmin && session.status === "submitted" && row.status ? (
                      <details className="mt-1">
                        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">
                          Correct
                        </summary>
                        <CorrectionForm
                          sessionId={session.id}
                          batchId={batchId}
                          studentId={row.studentId}
                          studentName={row.name}
                          current={row.status}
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
                        <HistoryLine entry={entry} roster={session.roster} />
                      </li>
                    ))}
                  </ol>
                  {session.status === "submitted" ? (
                    <form action={lockCoachingAttendance.bind(null, session.id, batchId)} className="mt-4">
                      <Button type="submit" variant="secondary">
                        Lock this day
                      </Button>
                      <p className="mt-1 text-sm text-muted">Locking prevents any further corrections.</p>
                    </form>
                  ) : null}
                </section>
              ) : null}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function HistoryLine({ entry, roster }: { entry: CoachingHistoryEntry; roster: { studentId: string; name: string }[] }) {
  const when = <span className="text-muted">{formatDateTime(entry.at)}</span>;
  if (entry.action === "coaching_attendance.corrected") {
    const name = roster.find((r) => r.studentId === entry.details.student_id)?.name ?? "A student";
    const from = STATUS_LABELS[entry.details.from as AttendanceStatus] ?? String(entry.details.from);
    const to = STATUS_LABELS[entry.details.to as AttendanceStatus] ?? String(entry.details.to);
    return (
      <p>
        {when} — <strong>{entry.actor}</strong> changed {name} from {from} to {to}. Reason: “
        {String(entry.details.reason ?? "")}”
      </p>
    );
  }
  if (entry.action === "coaching_attendance.submitted") {
    return (
      <p>
        {when} — <strong>{entry.actor}</strong> submitted attendance ({String(entry.details.absent_count ?? 0)} absent).
      </p>
    );
  }
  if (entry.action === "coaching_attendance.locked") {
    return (
      <p>
        {when} — <strong>{entry.actor}</strong> locked this day.
      </p>
    );
  }
  return (
    <p>
      {when} — {entry.action}
    </p>
  );
}
