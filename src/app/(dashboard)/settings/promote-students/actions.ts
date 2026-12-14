"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/staff";
import { promoteStudentsSchema } from "@/lib/validation/promotion";
import { promoteStudents } from "@/services/promotion";

export interface PromoteResult {
  ok: boolean;
  message: string;
}

const knownMessages: { match: RegExp; message: string }[] = [
  { match: /target year not found/i, message: "That year could not be found." },
  { match: /at least one decision is required/i, message: "Choose at least one student." },
  { match: /student not found/i, message: "One of the selected students could not be found." },
  { match: /only active students can be promoted/i, message: "Only active students can be promoted." },
  { match: /a target class and section are required/i, message: "Choose a class and section for every promoted student." },
  { match: /not part of the target year/i, message: "One of the chosen classes/sections is not part of the target year." },
];

function describe(error: { code?: string; message?: string }): string {
  const known = knownMessages.find((k) => k.match.test(error.message ?? ""));
  if (known) return known.message;
  if (error.code === "42501") return "You do not have permission to do this.";
  return "Something went wrong. Please try again.";
}

export async function promoteStudentsAction(
  targetYearId: string,
  decisions: { studentId: string; leaving: boolean; classId?: string; sectionId?: string }[],
): Promise<PromoteResult> {
  await requireAdmin();

  const parsed = promoteStudentsSchema.safeParse({
    targetYearId,
    decisions: decisions.map((d) => (d.leaving ? { studentId: d.studentId, leaving: true as const } : { ...d, leaving: false as const })),
  });
  if (!parsed.success) {
    return { ok: false, message: "Choose a class and section for every promoted student." };
  }

  try {
    const result = await promoteStudents(
      parsed.data.targetYearId,
      parsed.data.decisions.map((d) => (d.leaving ? { studentId: d.studentId, leaving: true } : { ...d, leaving: false })),
    );
    revalidatePath("/", "layout");
    const parts = [];
    if (result.promoted) parts.push(`${result.promoted} promoted`);
    if (result.left) parts.push(`${result.left} marked as left`);
    return { ok: true, message: parts.length ? `Done: ${parts.join(", ")}.` : "Done." };
  } catch (error) {
    console.error("promoteStudentsAction", (error as { code?: string }).code);
    return { ok: false, message: describe(error as { code?: string; message?: string }) };
  }
}
