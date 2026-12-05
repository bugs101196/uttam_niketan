import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { getExam, getRemarkRoster } from "@/services/examinations";
import { RemarkForm } from "./remark-form";

export const metadata: Metadata = { title: "Examinations" };

export default async function ExamRemarksSectionPage({
  params,
}: {
  params: Promise<{ examId: string; sectionId: string }>;
}) {
  await requireStaff();
  const { examId, sectionId } = await params;
  const exam = await getExam(examId);
  if (!exam) notFound();
  const roster = await getRemarkRoster(examId, sectionId);
  if (!roster) notFound();

  return (
    <div>
      <Link href={`/examinations/${examId}/remarks`} className="inline-flex min-h-11 items-center font-semibold text-brand">
        ← Remarks
      </Link>
      <h1 className="mt-1 text-2xl font-bold">{roster.sectionLabel}</h1>
      <p className="text-muted">{exam.name}</p>

      {roster.rows.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-border bg-surface p-8 text-center text-muted">
          There are no active students in this section.
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {roster.rows.map((row) => (
            <li key={row.studentId} className="rounded-xl border border-border bg-surface p-4">
              <p className="mb-2 font-semibold">
                {row.rollNo ? <span className="mr-2 text-muted">{row.rollNo}.</span> : null}
                {row.name}
              </p>
              <RemarkForm
                examId={examId}
                sectionId={sectionId}
                studentId={row.studentId}
                studentName={row.name}
                current={row.remark}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
