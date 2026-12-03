import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { todayIn } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { getSchoolTimezone, listDaySections } from "@/services/attendance";
import { SessionStatusBadge } from "../attendance/session-status-badge";

export default async function DashboardPage() {
  const staff = await requireStaff();
  const supabase = await createClient();
  const schoolWide = staff.role !== "teacher"; // admin and office both see the whole school

  // "Unpaid invoices" matches /reports/fees?view=dues's own default (the
  // active academic year), so the two numbers never disagree -- needs the
  // active year's id first, so this one query runs ahead of the Promise.all.
  const activeYearId =
    staff.role === "admin"
      ? ((await supabase.from("academic_years").select("id").eq("is_active", true).maybeSingle()).data?.id ?? null)
      : null;

  // RLS scopes every count: admins/office see the school, teachers their
  // sections. student_invoices has no office/teacher read policy at all
  // (confirmed zero fee visibility), so that count is admin-only, same as
  // the "Active teachers" card below.
  const [students, sections, teachers, homework, unpaidInvoices] = await Promise.all([
    supabase.from("students").select("id", { count: "exact", head: true }).eq("enrollment_status", "active"),
    schoolWide
      ? supabase.from("sections").select("id", { count: "exact", head: true })
      : supabase.from("teacher_assignments").select("id", { count: "exact", head: true }).eq("teacher_id", staff.id),
    staff.role === "admin"
      ? supabase
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("role", "teacher")
          .eq("is_active", true)
      : Promise.resolve(null),
    supabase.from("homework").select("id", { count: "exact", head: true }),
    activeYearId
      ? supabase
          .from("student_invoices")
          .select("id", { count: "exact", head: true })
          .eq("academic_year_id", activeYearId)
          .in("status", ["unpaid", "partial"])
      : Promise.resolve(null),
  ]);

  const stats = [
    { label: "Active students", value: students.count ?? 0, href: "/students" },
    { label: schoolWide ? "Sections" : "My sections", value: sections.count ?? 0 },
    ...(teachers ? [{ label: "Active teachers", value: teachers.count ?? 0, href: "/staff" }] : []),
    { label: "Homework posted", value: homework.count ?? 0, href: "/homework" },
    ...(unpaidInvoices ? [{ label: "Unpaid invoices", value: unpaidInvoices.count ?? 0, href: "/reports/fees?view=dues" }] : []),
  ];
  // Tailwind needs each class written out literally to generate it; stats.length is
  // always 3 (teacher/office) or 5 (admin) given the role branches above.
  const gridCols = stats.length >= 5 ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" : "grid-cols-3";

  return (
    <div>
      <h1 className="text-2xl font-bold">Namaste, {staff.fullName}</h1>
      <p className="mt-1 text-muted">{schoolWide ? "School overview" : "Your classes at a glance"}</p>

      <TodayAttendance />

      {/*
        Admin now has 5 cards, which can wrap to multiple rows on narrow
        screens -- divide-x/divide-y add borders by DOM order regardless of
        visual row/column, which misplaces borders once a grid wraps. A
        gap-px/bg-border "mosaic" grid divides correctly at any column count.
      */}
      <ul className={`mt-6 grid ${gridCols} gap-px overflow-hidden rounded-xl border border-border bg-border`}>
        {stats.map((stat) => (
          <li key={stat.label} className="bg-surface p-4 sm:p-5">
            <p className="text-sm text-muted">{stat.label}</p>
            {stat.href ? (
              <Link
                href={stat.href}
                className="mt-1 inline-flex min-h-11 items-center gap-1 text-3xl font-bold text-foreground hover:text-brand"
              >
                {stat.value}
                <span className="sr-only">— view {stat.label.toLowerCase()}</span>
                <span aria-hidden className="text-base text-brand">
                  →
                </span>
              </Link>
            ) : (
              <p className="mt-1 flex min-h-11 items-center text-3xl font-bold">{stat.value}</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

async function TodayAttendance() {
  const staff = await requireStaff();
  const today = todayIn(await getSchoolTimezone(staff));
  const sections = await listDaySections(staff, today);
  const done = sections.filter((s) => s.session && s.session.status !== "draft").length;
  const pending = sections.filter((s) => !s.session || s.session.status === "draft");

  return (
    <section aria-labelledby="today-attendance" className="mt-6 rounded-xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="today-attendance" className="text-lg font-bold">
          Today&apos;s attendance
        </h2>
        <Link href="/attendance" className="inline-flex min-h-11 items-center font-semibold text-brand">
          Open attendance →
        </Link>
      </div>
      <p className="text-muted">
        Submitted for {done} of {sections.length} {sections.length === 1 ? "section" : "sections"}
      </p>
      {pending.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {pending.slice(0, 12).map((s) => (
            <li key={s.id} className="flex items-center gap-2 rounded-full border border-border py-1 pr-1 pl-3 text-sm">
              {s.label}
              <SessionStatusBadge status={s.session?.status ?? null} />
            </li>
          ))}
        </ul>
      ) : sections.length > 0 ? (
        <p className="mt-2 font-semibold text-green-700">All done for today.</p>
      ) : null}
    </section>
  );
}
