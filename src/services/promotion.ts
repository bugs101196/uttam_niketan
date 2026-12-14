import "server-only";
import { createClient } from "@/lib/supabase/server";

// Year-end student promotion (known-issues.md #12). No new tables -- a
// student's class_id/section_id ARE their current placement, so promoting
// is reassigning those to the target year's class/section rows. This file
// computes the DEFAULT mapping (next class by sort_order, same section
// name) in plain TypeScript; the database function
// (20261214000200_year_end_promotion.sql) only validates and applies the
// final, possibly-overridden decision -- it has no notion of "default".

export interface PromotionSection {
  id: string;
  name: string;
}

export interface PromotionClass {
  id: string;
  name: string;
  sortOrder: number;
  sections: PromotionSection[];
}

export interface PromotionStudentRow {
  studentId: string;
  fullName: string;
  admissionNo: string;
  rollNo: number | null;
  currentClassName: string;
  currentSectionId: string;
  currentSectionName: string;
  /** Pre-filled default -- null when there's no next class (the school's top class) or no same-named section to land in. */
  defaultClassId: string | null;
  defaultSectionId: string | null;
}

export interface PromotionData {
  fromYearName: string;
  targetYearName: string;
  targetClasses: PromotionClass[];
  // Grouped by the student's CURRENT section, ordered the same way the
  // Classes & academic year screen already orders classes/sections.
  sections: { sectionId: string; sectionLabel: string; students: PromotionStudentRow[] }[];
}

async function getYearClasses(supabase: Awaited<ReturnType<typeof createClient>>, yearId: string) {
  const { data, error } = await supabase
    .from("classes")
    .select("id, name, sort_order, sections(id, name)")
    .eq("academic_year_id", yearId)
    .order("sort_order")
    .order("name");
  if (error) throw error;
  return data;
}

/** Everything the promotion screen needs: the target year's structure, and every active student in the from-year, with a default decision computed. */
export async function getPromotionData(fromYearId: string, targetYearId: string): Promise<PromotionData> {
  const supabase = await createClient();

  const [{ data: years, error: yearsError }, fromClasses, targetClasses] = await Promise.all([
    supabase.from("academic_years").select("id, name").in("id", [fromYearId, targetYearId]),
    getYearClasses(supabase, fromYearId),
    getYearClasses(supabase, targetYearId),
  ]);
  if (yearsError) throw yearsError;

  const fromYearName = years.find((y) => y.id === fromYearId)?.name ?? "";
  const targetYearName = years.find((y) => y.id === targetYearId)?.name ?? "";

  const fromSectionIds = fromClasses.flatMap((c) => c.sections.map((s) => s.id));
  const { data: students, error: studentsError } = fromSectionIds.length
    ? await supabase
        .from("students")
        .select("id, admission_no, full_name, roll_no, section_id")
        .in("section_id", fromSectionIds)
        .eq("enrollment_status", "active")
        .order("roll_no")
        .order("full_name")
    : { data: [], error: null };
  if (studentsError) throw studentsError;

  // next-class lookup by sort_order, within the target year.
  const nextClassBySortOrder = new Map(targetClasses.map((c) => [c.sort_order, c]));

  const sections = fromClasses.flatMap((cls) => {
    const nextClass = nextClassBySortOrder.get(cls.sort_order + 1) ?? null;
    return cls.sections
      .map((sec) => {
        const rows: PromotionStudentRow[] = (students ?? [])
          .filter((s) => s.section_id === sec.id)
          .map((s) => {
            const defaultSection = nextClass?.sections.find((ns) => ns.name.toLowerCase() === sec.name.toLowerCase()) ?? null;
            return {
              studentId: s.id,
              fullName: s.full_name,
              admissionNo: s.admission_no,
              rollNo: s.roll_no,
              currentClassName: cls.name,
              currentSectionId: sec.id,
              currentSectionName: sec.name,
              defaultClassId: nextClass?.id ?? null,
              defaultSectionId: defaultSection?.id ?? null,
            };
          });
        return { sectionId: sec.id, sectionLabel: `${cls.name} – ${sec.name}`, students: rows };
      })
      .filter((s) => s.students.length > 0);
  });

  return {
    fromYearName,
    targetYearName,
    targetClasses: targetClasses.map((c) => ({
      id: c.id,
      name: c.name,
      sortOrder: c.sort_order,
      sections: c.sections.map((s) => ({ id: s.id, name: s.name })),
    })),
    sections,
  };
}

export type PromotionDecision = { studentId: string; leaving: true } | { studentId: string; leaving: false; classId: string; sectionId: string };

export async function promoteStudents(targetYearId: string, decisions: PromotionDecision[]): Promise<{ promoted: number; left: number }> {
  const supabase = await createClient();
  const p_decisions = decisions.map((d) =>
    d.leaving
      ? { student_id: d.studentId, leaving: true }
      : { student_id: d.studentId, leaving: false, class_id: d.classId, section_id: d.sectionId },
  );
  const { data, error } = await supabase.rpc("promote_students", { p_target_year_id: targetYearId, p_decisions });
  if (error) throw error;
  const result = data as unknown as { promoted: number; left: number };
  return { promoted: result.promoted, left: result.left };
}
