import type { Metadata } from "next";
import Link from "next/link";
import { requireGuardian } from "@/lib/auth/guardian";
import {
  getReportCard,
  listExamIdsForClass,
  listExams,
  listOwnChildrenForExams,
  type ExamSummary,
  type ReportCard,
} from "@/services/examinations";

export const metadata: Metadata = { title: "Examinations" };

interface ChildExams {
  studentId: string;
  studentName: string;
  sectionLabel: string;
  items: { exam: ExamSummary; card: ReportCard | null }[];
}

export default async function ParentExaminationsPage() {
  const guardian = await requireGuardian();
  const children = await listOwnChildrenForExams(guardian.id);

  const childrenWithExams: ChildExams[] = await Promise.all(
    children.map(async (child) => {
      const [examIds, yearExams] = await Promise.all([
        listExamIdsForClass(child.classId),
        listExams(child.academicYearId),
      ]);
      const exams = yearExams.filter((e) => examIds.has(e.id));
      const cards = await Promise.all(exams.map((e) => getReportCard(e.id, child.studentId)));
      return {
        studentId: child.studentId,
        studentName: child.studentName,
        sectionLabel: child.sectionLabel,
        items: exams.map((exam, i) => ({ exam, card: cards[i] })),
      };
    }),
  );

  const hasAny = childrenWithExams.some((c) => c.items.length > 0);

  if (!hasAny) {
    return (
      <div>
        <h1 className="text-2xl font-bold">Examinations</h1>
        <p className="mt-4 rounded-xl border border-border bg-surface p-5 text-muted">
          No exams have been set up yet.
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Examinations</h1>

      <div className="mt-6 space-y-8">
        {childrenWithExams
          .filter((c) => c.items.length > 0)
          .map((child) => (
            <section key={child.studentId} aria-labelledby={`child-${child.studentId}`}>
              <h2 id={`child-${child.studentId}`} className="text-xl font-bold text-brand">
                {child.studentName}
              </h2>
              <p className="text-sm text-muted">{child.sectionLabel}</p>
              <ul className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                {child.items.map(({ exam, card }) => (
                  <li key={exam.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <p className="font-semibold">{exam.name}</p>
                    <div className="flex items-center gap-3">
                      <ResultBadge card={card} />
                      <Link
                        href={`/parent/examinations/${exam.id}/${child.studentId}`}
                        className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold hover:bg-accent-soft"
                      >
                        View
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
    </div>
  );
}

function ResultBadge({ card }: { card: ReportCard | null }) {
  if (!card || !card.isComplete) {
    return (
      <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-sm font-medium text-amber-800">
        In progress
      </span>
    );
  }
  return card.isPass ? (
    <span className="rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-sm font-medium text-green-800">
      Pass
    </span>
  ) : (
    <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-sm font-medium text-red-800">
      Fail
    </span>
  );
}
