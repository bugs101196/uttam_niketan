import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportCardView } from "@/components/report-card-view";
import { requireGuardian } from "@/lib/auth/guardian";
import { getReportCard } from "@/services/examinations";

export const metadata: Metadata = { title: "Examinations" };

export default async function ParentReportCardPage({
  params,
}: {
  params: Promise<{ examId: string; studentId: string }>;
}) {
  await requireGuardian();
  const { examId, studentId } = await params;
  // get_report_card() is its own authority on who may see this -- a guardian
  // of a different child gets null here, same as an unauthorized staff member.
  const card = await getReportCard(examId, studentId);
  if (!card) notFound();

  return (
    <div>
      <Link href="/parent/examinations" className="inline-flex min-h-11 items-center font-semibold text-brand">
        ← Examinations
      </Link>
      <h1 className="sr-only">Report card</h1>
      <div className="mt-3">
        <ReportCardView card={card} />
      </div>
    </div>
  );
}
