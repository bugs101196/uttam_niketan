import { z } from "zod";
import type { DbErrorLike } from "@/lib/db-errors";

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export const examMarkRecordsSchema = z
  .array(
    z.object({
      student_id: z.string().uuid(),
      obtained_marks: z.coerce.number().min(0, "Marks cannot be negative").max(1000, "Marks is too large"),
    }),
  )
  .max(500)
  .refine((rows) => new Set(rows.map((r) => r.student_id)).size === rows.length, {
    message: "A student appears more than once",
  });

export const openExamSessionSchema = z.object({
  exam_subject_id: z.string().uuid("Choose a subject"),
  section_id: z.string().uuid("Choose a section"),
});

export const examCorrectionSchema = z.object({
  student_id: z.string().uuid(),
  obtained_marks: z.coerce.number().min(0, "Marks cannot be negative").max(1000, "Marks is too large"),
  reason: z.string().trim().min(3, "Give a short reason for the correction").max(300),
});

export const examRemarkSchema = z.object({
  remark: z.string().trim().min(1, "A remark is required").max(1000, "Must be at most 1000 characters"),
});

// ---------------------------------------------------------------------------
// Error messages
// ---------------------------------------------------------------------------

// The exam-marks database functions raise these messages (see the
// 20261204000600 migration). Map them to wording for school staff instead of
// showing database text directly. Mirrors lib/attendance.ts's approach.
const knownMessages: { match: RegExp; message: string }[] = [
  { match: /not allowed to enter marks/i, message: "You can only enter marks for your assigned sections." },
  {
    match: /exam subject not found for this section/i,
    message: "That subject is not configured for this section's class.",
  },
  { match: /already been submitted/i, message: "These marks have already been submitted." },
  {
    match: /roster changed/i,
    message: "The class list changed since this draft was saved. Reload the page and check again.",
  },
  {
    match: /not in this section's active roster/i,
    message: "The class list has changed. Reload the page and try again.",
  },
  { match: /must be between 0 and the subject/i, message: "Marks must be between 0 and the subject's maximum." },
  { match: /duplicate student in records/i, message: "A student appears more than once." },
  { match: /only an administrator can correct submitted marks/i, message: "Only an administrator can correct submitted marks." },
  { match: /only submitted, unlocked marks can be corrected/i, message: "This exam is locked and can no longer be corrected." },
  { match: /only submitted marks can be locked/i, message: "Only submitted marks can be locked." },
  { match: /marks and a reason are required/i, message: "Give a short reason for the correction." },
  { match: /a remark is required/i, message: "A remark is required." },
  { match: /not allowed to enter a remark/i, message: "You can only enter a remark for students in your assigned sections." },
];

export function describeExamError(error: DbErrorLike): string {
  const missing = error.message?.match(/missing for (\d+) student/i);
  if (missing) {
    const n = Number(missing[1]);
    return `Enter marks for every student before submitting (${n} ${n === 1 ? "student is" : "students are"} not marked).`;
  }
  const known = knownMessages.find((k) => k.match.test(error.message ?? ""));
  if (known) return known.message;
  if (error.code === "42501") return "You do not have permission to do this.";
  if (error.code === "P0002") return "That record could not be found.";
  return "Something went wrong. Please try again.";
}
