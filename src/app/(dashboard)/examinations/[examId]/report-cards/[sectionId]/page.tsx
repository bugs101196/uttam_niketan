import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { getExam, listSectionRoster } from "@/services/examinations";

export const metadata: Metadata = { title: "Examinations" };

export default async function ExamReportCardsSectionPage({
  params,
}: {
  params: Promise<{ examId: string; sectionId: string }>;
}) {
  await requireStaff();
  const { examId, sectionId } = await params;
  const exam = await getExam(examId);
  if (!exam) notFound();
  const roster = await listSectionRoster(sectionId);

  return (
    <div>
      <Link
        href={`/examinations/${examId}/report-cards`}
        className="inline-flex min-h-11 items-center font-semibold text-brand"
      >
        ← Report cards
      </Link>
      <h1 className="mt-1 text-2xl font-bold">{exam.name}</h1>

      {roster.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-border bg-surface p-8 text-center text-muted">
          There are no active students in this section.
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {roster.map((row) => (
            <li key={row.studentId} className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-3">
              <p className="font-medium">
                {row.rollNo ? <span className="mr-2 text-muted">{row.rollNo}.</span> : null}
                {row.name}
              </p>
              <Link
                href={`/examinations/${examId}/report-cards/${sectionId}/${row.studentId}`}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold hover:bg-accent-soft"
              >
                View
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
