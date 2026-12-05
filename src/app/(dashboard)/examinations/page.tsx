import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { getYearStructure, listYears } from "@/services/classes";
import { listExams } from "@/services/examinations";

export const metadata: Metadata = { title: "Examinations" };

export default async function ExaminationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const staff = await requireStaff();
  const { year: yearParam } = await searchParams;
  const years = await listYears();
  const active = years.find((y) => y.isActive);
  const selected = years.find((y) => y.id === yearParam) ?? active ?? years[0];
  const [exams, classes] = await Promise.all([
    selected ? listExams(selected.id) : Promise.resolve([]),
    selected ? getYearStructure(selected.id) : Promise.resolve([]),
  ]);
  const hasAnySubjects = classes.length > 0;

  return (
    <div>
      <h1 className="text-2xl font-bold">Examinations</h1>
      <p className="text-muted">{selected ? selected.name : "No academic year set up yet"}</p>

      {years.length > 1 ? (
        <nav aria-label="Choose academic year" className="mt-3 flex flex-wrap gap-2">
          {years.map((y) => (
            <Link
              key={y.id}
              href={`/examinations?year=${y.id}`}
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

      {exams.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-border bg-surface p-8 text-center text-muted">
          {staff.role === "admin"
            ? "No exams set up for this year yet. Add one under Settings → Examinations."
            : "No exams have been set up for this year yet."}
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {exams.map((exam) => (
            <li key={exam.id} className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-semibold">{exam.name}</p>
                <p className="text-sm text-muted">Pass mark {exam.passPercentage}%</p>
              </div>
              <Link
                href={`/examinations/${exam.id}`}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold hover:bg-accent-soft"
              >
                Open
              </Link>
            </li>
          ))}
        </ul>
      )}

      {!hasAnySubjects && staff.role === "admin" ? (
        <p className="mt-4 text-sm text-muted">
          Set up classes under{" "}
          <Link href="/settings/classes" className="font-semibold text-brand">
            Classes &amp; academic year
          </Link>{" "}
          before configuring exam subjects.
        </p>
      ) : null}
    </div>
  );
}
