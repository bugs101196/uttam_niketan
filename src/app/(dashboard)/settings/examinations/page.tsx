import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/staff";
import { getYearStructure, listYears } from "@/services/classes";
import { listExams, listExamSubjects, listGradeScales, type ExamSubjectEntry } from "@/services/examinations";
import {
  createExam,
  createExamSubject,
  createGradeScale,
  deleteExam,
  deleteExamSubject,
  deleteGradeScale,
  updateExam,
  updateExamSubject,
} from "./actions";
import { InlineForm } from "./inline-form";

export const metadata: Metadata = { title: "Examinations" };

export default async function ExaminationsSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin();
  const { year: yearParam } = await searchParams;
  const years = await listYears();
  const active = years.find((y) => y.isActive);
  const selected = years.find((y) => y.id === yearParam) ?? active ?? years[0];

  const [classes, exams, gradeScales] = await Promise.all([
    selected ? getYearStructure(selected.id) : Promise.resolve([]),
    selected ? listExams(selected.id) : Promise.resolve([]),
    listGradeScales(),
  ]);
  const subjectsByExam = new Map(await Promise.all(exams.map(async (e) => [e.id, await listExamSubjects(e.id)] as const)));

  return (
    <div className="space-y-8">
      <div>
        <Link href="/settings" className="inline-flex min-h-11 items-center font-semibold text-brand">
          ← Settings
        </Link>
        <h1 className="text-2xl font-bold">Examinations</h1>
        <p className="text-muted">
          Set up exams and the subjects offered in each class, and the school&apos;s grading scale. Teachers enter
          marks against the subjects configured here.
        </p>
      </div>

      {years.length > 1 ? (
        <nav aria-label="Choose academic year" className="flex flex-wrap gap-2">
          {years.map((y) => (
            <Link
              key={y.id}
              href={`/settings/examinations?year=${y.id}`}
              aria-current={selected?.id === y.id ? "page" : undefined}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                selected?.id === y.id ? "border-brand bg-brand text-brand-contrast" : "border-border"
              }`}
            >
              {y.name}
              {y.isActive ? " (active)" : ""}
            </Link>
          ))}
        </nav>
      ) : null}

      {!selected ? (
        <p className="rounded-xl border border-dashed border-border bg-surface p-6 text-center text-muted">
          No academic year yet. Set one under{" "}
          <Link href="/settings/classes" className="font-semibold text-brand">
            Classes &amp; academic year
          </Link>{" "}
          first.
        </p>
      ) : (
        <section aria-labelledby="exams" className="space-y-4">
          <h2 id="exams" className="text-lg font-bold">
            Exams in {selected.name}
          </h2>

          {exams.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-surface p-6 text-center text-muted">
              No exams in this year yet. Add one below.
            </p>
          ) : (
            <ul className="space-y-3">
              {exams.map((exam) => {
                const subjects = subjectsByExam.get(exam.id) ?? [];
                return (
                  <li key={exam.id} className="rounded-xl border border-border bg-surface p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-lg font-semibold">{exam.name}</h3>
                      <span className="text-sm text-muted">Pass mark {exam.passPercentage}%</span>
                    </div>

                    {classes.length === 0 ? (
                      <p className="mt-2 text-sm text-muted">No classes in this year yet.</p>
                    ) : (
                      <ul className="mt-3 space-y-2">
                        {classes.map((c) => (
                          <ClassSubjects
                            key={c.id}
                            examId={exam.id}
                            classId={c.id}
                            className={c.name}
                            subjects={subjects.filter((s) => s.classId === c.id)}
                          />
                        ))}
                      </ul>
                    )}

                    <details className="mt-3">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">
                        Rename or delete {exam.name}
                      </summary>
                      <div className="mt-2 space-y-3">
                        <InlineForm
                          action={updateExam.bind(null, exam.id)}
                          submitLabel="Save"
                          fields={[
                            { name: "name", label: "Exam name", defaultValue: exam.name },
                            {
                              name: "pass_percentage",
                              label: "Pass %",
                              type: "number",
                              defaultValue: exam.passPercentage,
                              width: "w-24",
                            },
                          ]}
                        />
                        {subjects.length === 0 ? (
                          <InlineForm
                            action={deleteExam.bind(null, exam.id)}
                            submitLabel="Delete exam"
                            pendingLabel="Deleting…"
                            variant="danger"
                            confirmText={`Delete ${exam.name}?`}
                          />
                        ) : (
                          <p className="text-sm text-muted">Remove its subjects first to delete this exam.</p>
                        )}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="rounded-xl border border-border bg-surface p-4">
            <h3 className="mb-2 font-semibold">Add an exam to {selected.name}</h3>
            <InlineForm
              action={createExam.bind(null, selected.id)}
              submitLabel="Add exam"
              fields={[
                { name: "name", label: "Exam name", placeholder: "Term 1" },
                { name: "pass_percentage", label: "Pass %", type: "number", defaultValue: 33, width: "w-24" },
              ]}
            />
          </div>
        </section>
      )}

      <section aria-labelledby="grading-scale" className="rounded-xl border border-border bg-surface p-5">
        <h2 id="grading-scale" className="text-lg font-bold">
          Grading scale
        </h2>
        <p className="mt-1 text-muted">
          Applies to every exam and report card, across all academic years. Bands must not overlap.
        </p>

        {gradeScales.length === 0 ? (
          <p className="mt-3 text-muted">No grade bands yet. Add one below.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {gradeScales.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <p className="font-medium">
                  {g.gradeLabel}
                  <span className="ml-2 font-normal text-muted">
                    {g.minPercentage}–{g.maxPercentage}%
                  </span>
                </p>
                <InlineForm
                  action={deleteGradeScale.bind(null, g.id)}
                  submitLabel="Delete"
                  pendingLabel="Deleting…"
                  variant="danger"
                  confirmText={`Delete the ${g.gradeLabel} band?`}
                />
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 rounded-lg border border-border p-3">
          <h3 className="mb-2 font-semibold">Add a grade band</h3>
          <InlineForm
            action={createGradeScale}
            submitLabel="Add"
            fields={[
              { name: "grade_label", label: "Grade", placeholder: "A1", width: "w-24" },
              { name: "min_percentage", label: "Min %", type: "number", width: "w-24" },
              { name: "max_percentage", label: "Max %", type: "number", width: "w-24" },
              { name: "sort_order", label: "Order", type: "number", defaultValue: 0, width: "w-24" },
            ]}
          />
        </div>
      </section>
    </div>
  );
}

function ClassSubjects({
  examId,
  classId,
  className,
  subjects,
}: {
  examId: string;
  classId: string;
  className: string;
  subjects: ExamSubjectEntry[];
}) {
  const nextOrder = subjects.length ? Math.max(...subjects.map((s) => s.sortOrder)) + 1 : 0;
  return (
    <li className="rounded-lg border border-border bg-background p-3">
      <p className="font-medium">{className}</p>
      {subjects.length === 0 ? (
        <p className="mt-1 text-sm text-muted">No subjects yet.</p>
      ) : (
        <ul className="mt-1 divide-y divide-border">
          {subjects.map((s) => (
            <li key={s.id} className="py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {s.subject} <span className="text-sm text-muted">· max {s.maxMarks}</span>
                </span>
              </div>
              <details className="mt-1">
                <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">
                  Edit
                </summary>
                <div className="mt-2 space-y-2">
                  <InlineForm
                    action={updateExamSubject.bind(null, s.id)}
                    submitLabel="Save"
                    fields={[
                      { name: "subject", label: "Subject", defaultValue: s.subject, width: "w-40" },
                      { name: "max_marks", label: "Max marks", type: "number", defaultValue: s.maxMarks, width: "w-24" },
                      { name: "sort_order", label: "Order", type: "number", defaultValue: s.sortOrder, width: "w-20" },
                    ]}
                  />
                  <InlineForm
                    action={deleteExamSubject.bind(null, s.id)}
                    submitLabel="Delete subject"
                    pendingLabel="Deleting…"
                    variant="danger"
                    confirmText={`Delete ${s.subject} from ${className}?`}
                  />
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2">
        <InlineForm
          action={createExamSubject.bind(null, examId, classId)}
          submitLabel="Add subject"
          fields={[
            { name: "subject", label: "Subject", placeholder: "Maths", width: "w-40" },
            { name: "max_marks", label: "Max marks", type: "number", defaultValue: 100, width: "w-24" },
            { name: "sort_order", label: "Order", type: "number", defaultValue: nextOrder, width: "w-20" },
          ]}
        />
      </div>
    </li>
  );
}
