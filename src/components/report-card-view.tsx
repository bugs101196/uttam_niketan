import type { ReportCard } from "@/services/examinations";

/**
 * Pure presentational view of a computed report card -- used by both the
 * admin/office staff screen and the parent portal, since get_report_card()
 * already does all the role-scoping and computation server-side.
 */
export function ReportCardView({ card }: { card: ReportCard }) {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-xl font-bold">{card.studentName}</h2>
        <p className="text-muted">
          {card.admissionNo ? `Admission no. ${card.admissionNo} · ` : ""}
          {card.examName}
        </p>
      </div>

      {!card.isComplete ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900" role="status">
          Result in progress — {card.subjects.length ? `${card.subjects.length} subject(s) recorded so far.` : "no subjects locked yet."}
        </div>
      ) : null}

      {card.subjects.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          <table className="w-full text-left">
            <thead className="border-b border-border bg-background text-sm text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Subject</th>
                <th className="px-4 py-2 font-medium">Marks</th>
                <th className="px-4 py-2 font-medium">%</th>
                <th className="px-4 py-2 font-medium">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {card.subjects.map((s) => (
                <tr key={s.subject}>
                  <td className="px-4 py-2">{s.subject}</td>
                  <td className="px-4 py-2">
                    {s.obtainedMarks} / {s.maxMarks}
                  </td>
                  <td className="px-4 py-2">{s.percentage}%</td>
                  <td className="px-4 py-2 font-semibold">{s.grade ?? "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-border bg-background font-semibold">
              <tr>
                <td className="px-4 py-2">Total</td>
                <td className="px-4 py-2">
                  {card.totalObtained} / {card.totalMax}
                </td>
                <td className="px-4 py-2">{card.overallPercentage !== null ? `${card.overallPercentage}%` : "—"}</td>
                <td className="px-4 py-2">{card.overallGrade ?? "—"}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-sm text-muted">Result</p>
          <p
            className={`text-lg font-bold ${
              card.isPass === null ? "text-muted" : card.isPass ? "text-green-700" : "text-red-700"
            }`}
          >
            {card.isPass === null ? "In progress" : card.isPass ? "Pass" : "Fail"}
          </p>
          <p className="text-sm text-muted">Pass mark {card.passPercentage}%</p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-sm text-muted">Rank in section</p>
          <p className="text-lg font-bold">{card.rank !== null ? `${card.rank} of ${card.sectionSize}` : "—"}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-sm text-muted">Attendance</p>
          <p className="text-lg font-bold">
            {card.attendancePercentage !== null ? `${card.attendancePercentage}%` : "—"}
          </p>
        </div>
      </div>

      {card.remark ? (
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-sm font-semibold text-muted">Teacher&apos;s remark</p>
          <p className="mt-1">{card.remark}</p>
        </div>
      ) : null}
    </div>
  );
}
