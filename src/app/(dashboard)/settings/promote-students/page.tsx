import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/staff";
import { getYearStructure, listYears } from "@/services/classes";
import { getPromotionData } from "@/services/promotion";
import { PromotionGrid } from "./promotion-grid";

export const metadata: Metadata = { title: "Promote students" };

export default async function PromoteStudentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin();
  const { from, to } = await searchParams;
  const years = await listYears();
  const active = years.find((y) => y.isActive);
  const fromYearId = from ?? active?.id;
  const fromYear = years.find((y) => y.id === fromYearId);
  const toYear = years.find((y) => y.id === to);

  const otherYears = years.filter((y) => y.id !== fromYearId);
  const targetStructure = toYear ? await getYearStructure(toYear.id) : null;
  const targetHasClasses = Boolean(targetStructure?.length);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/settings/classes" className="inline-flex min-h-11 items-center font-semibold text-brand">
          ← Classes &amp; academic year
        </Link>
        <h1 className="text-2xl font-bold">Promote students</h1>
        <p className="text-muted">
          Move active students from one year&apos;s classes into another year&apos;s classes. Attendance, fees and
          exam history stay exactly where they are — only each student&apos;s current class/section changes.
        </p>
      </div>

      <section className="flex flex-wrap items-end gap-4 rounded-xl border border-border bg-surface p-5">
        <form action="/settings/promote-students" method="get" className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            From year
            <select name="from" defaultValue={fromYearId ?? ""} className="min-h-11 rounded-lg border border-border bg-background px-3">
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                  {y.isActive ? " (active)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            To year
            <select name="to" defaultValue={to ?? ""} className="min-h-11 rounded-lg border border-border bg-background px-3">
              <option value="" disabled>
                Choose a year…
              </option>
              {otherYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="inline-flex min-h-11 items-center rounded-lg border border-brand px-4 font-semibold text-brand">
            Show students
          </button>
        </form>
      </section>

      {!fromYear ? (
        <p className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-muted">
          No academic years set up yet. Add one in Classes &amp; academic year first.
        </p>
      ) : !toYear ? (
        <p className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-muted">
          Choose the year to promote students <em>into</em> above.
        </p>
      ) : !targetHasClasses ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
          {toYear.name} has no classes yet. Go to{" "}
          <Link href="/settings/classes" className="underline">
            Classes &amp; academic year
          </Link>{" "}
          and copy the class structure into it first.
        </p>
      ) : (
        <PromotionPanel fromYearId={fromYear.id} targetYearId={toYear.id} />
      )}
    </div>
  );
}

async function PromotionPanel({ fromYearId, targetYearId }: { fromYearId: string; targetYearId: string }) {
  const data = await getPromotionData(fromYearId, targetYearId);

  if (data.sections.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-muted">
        No active students found in {data.fromYearName}&apos;s classes.
      </p>
    );
  }

  return (
    <PromotionGrid
      targetYearId={targetYearId}
      fromYearName={data.fromYearName}
      targetYearName={data.targetYearName}
      targetClasses={data.targetClasses}
      sections={data.sections}
    />
  );
}
