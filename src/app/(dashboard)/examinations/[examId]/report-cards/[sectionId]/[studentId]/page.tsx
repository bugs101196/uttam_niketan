import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { ReportCardView } from "@/components/report-card-view";
import { getReportCard } from "@/services/examinations";

export const metadata: Metadata = { title: "Examinations" };

export default async function ExamReportCardPage({
  params,
}: {
  params: Promise<{ examId: string; sectionId: string; studentId: string }>;
}) {
  await requireStaff();
  const { examId, sectionId, studentId } = await params;
  // RLS/get_report_card's own authorization hides a student outside the
  // viewer's assigned sections, so an unauthorized direct link 404s here.
  const card = await getReportCard(examId, studentId);
  if (!card) notFound();

  return (
    <div>
      <Link
        href={`/examinations/${examId}/report-cards/${sectionId}`}
        className="inline-flex min-h-11 items-center font-semibold text-brand"
      >
        ← Back
      </Link>
      <h1 className="sr-only">Report card</h1>
      <div className="mt-3">
        <ReportCardView card={card} />
      </div>
    </div>
  );
}
