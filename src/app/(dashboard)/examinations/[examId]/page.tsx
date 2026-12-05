import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Button } from "@/components/ui/form";
import { requireStaff } from "@/lib/auth/staff";
import {
  getExam,
  listExamSectionOptions,
  listExamSessionStatuses,
  listExamSubjects,
  type ExamSectionOption,
  type ExamSubjectEntry,
  type SubjectSectionSession,
} from "@/services/examinations";
import { openExamSession } from "../actions";
import { SessionStatusBadge } from "../session-status-badge";

export const metadata: Metadata = { title: "Examinations" };

const errors: Record<string, string> = {
  invalid: "Choose a subject and section.",
  forbidden: "You can only enter marks for your assigned sections.",
  "not-found": "That subject is not configured for this section's class.",
  failed: "The session could not be opened. Please try again.",
};

export default async function ExamPage({
  params,
  searchParams,
}: {
  params: Promise<{ examId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const staff = await requireStaff();
  const { examId } = await params;
  const search = await searchParams;
  const exam = await getExam(examId);
  if (!exam) notFound();

  const [subjects, sections, sessions] = await Promise.all([
    listExamSubjects(examId),
    listExamSectionOptions(staff),
    listExamSessionStatuses(examId),
  ]);
  const subjectsByClass = new Map<string, ExamSubjectEntry[]>();
  for (const s of subjects) subjectsByClass.set(s.classId, [...(subjectsByClass.get(s.classId) ?? []), s]);

  const rows = sections.filter((s) => (subjectsByClass.get(s.classId) ?? []).length > 0);

  return (
    <div>
      <Link href="/examinations" className="inline-flex min-h-11 items-center font-semibold text-brand">
        ← Examinations
      </Link>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold">{exam.name}</h1>
        <div className="flex gap-4">
          <Link href={`/examinations/${examId}/remarks`} className="font-semibold text-brand">
            Remarks →
          </Link>
          <Link href={`/examinations/${examId}/report-cards`} className="font-semibold text-brand">
            Report cards →
          </Link>
        </div>
      </div>
      <p className="text-muted">Pass mark {exam.passPercentage}%</p>

      {search.error && errors[search.error] ? (
        <div className="mt-4">
          <Alert tone="error">{errors[search.error]}</Alert>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-border bg-surface p-8 text-center text-muted">
          {staff.role === "admin"
            ? "No subjects are set up for this exam yet. Add them under Settings → Examinations."
            : "No subjects have been set up for your sections in this exam yet."}
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {rows.map((section) => (
            <SectionRow
              key={section.id}
              examId={examId}
              section={section}
              subjects={subjectsByClass.get(section.classId) ?? []}
              sessions={sessions}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function SectionRow({
  examId,
  section,
  subjects,
  sessions,
}: {
  examId: string;
  section: ExamSectionOption;
  subjects: ExamSubjectEntry[];
  sessions: Map<string, SubjectSectionSession>;
}) {
  return (
    <li className="rounded-xl border border-border bg-surface p-4">
      <h2 className="text-lg font-semibold">{section.label}</h2>
      <ul className="mt-2 divide-y divide-border">
        {subjects.map((subject) => {
          const session = sessions.get(`${subject.id}:${section.id}`);
          return (
            <li key={subject.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{subject.subject}</p>
                <p className="text-sm text-muted">Max marks {subject.maxMarks}</p>
              </div>
              <div className="flex items-center gap-3">
                <SessionStatusBadge status={session?.status ?? null} />
                {session ? (
                  <Link
                    href={`/examinations/${examId}/sessions/${session.sessionId}`}
                    className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold hover:bg-accent-soft"
                  >
                    {session.status === "draft" ? "Continue" : "View"}
                  </Link>
                ) : (
                  <form action={openExamSession.bind(null, examId)}>
                    <input type="hidden" name="exam_subject_id" value={subject.id} />
                    <input type="hidden" name="section_id" value={section.id} />
                    <Button type="submit">Enter marks</Button>
                  </form>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </li>
  );
}
