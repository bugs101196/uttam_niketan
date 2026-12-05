import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { getExam, listExamSectionOptions, listExamSubjects } from "@/services/examinations";

export const metadata: Metadata = { title: "Examinations" };

export default async function ExamReportCardsPage({ params }: { params: Promise<{ examId: string }> }) {
  const staff = await requireStaff();
  const { examId } = await params;
  const exam = await getExam(examId);
  if (!exam) notFound();

  const [subjects, sections] = await Promise.all([listExamSubjects(examId), listExamSectionOptions(staff)]);
  const classesWithSubjects = new Set(subjects.map((s) => s.classId));
  const rows = sections.filter((s) => classesWithSubjects.has(s.classId));

  return (
    <div>
      <Link href={`/examinations/${examId}`} className="inline-flex min-h-11 items-center font-semibold text-brand">
        ← {exam.name}
      </Link>
      <h1 className="mt-1 text-2xl font-bold">Report cards</h1>
      <p className="text-muted">Pick a section to open a student&apos;s report card for {exam.name}.</p>

      {rows.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-border bg-surface p-8 text-center text-muted">
          {staff.role === "admin"
            ? "No subjects are set up for this exam yet. Add them under Settings → Examinations."
            : "No subjects have been set up for your sections in this exam yet."}
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {rows.map((section) => (
            <li key={section.id} className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-3">
              <p className="font-semibold">{section.label}</p>
              <Link
                href={`/examinations/${examId}/report-cards/${section.id}`}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold hover:bg-accent-soft"
              >
                Open
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
