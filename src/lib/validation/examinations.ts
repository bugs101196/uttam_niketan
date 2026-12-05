import { z } from "zod";

// Mirrors the `label` helper in lib/validation/classes.ts: any script, digits,
// spaces and simple punctuation.
const label = (max: number, what: string) =>
  z
    .string()
    .trim()
    .min(1, `${what} is required`)
    .max(max, `${what} must be at most ${max} characters`)
    .regex(/^[\p{L}\p{M}\p{N} .()\-/]+$/u, `${what} can use letters, numbers, spaces and . ( ) - /`);

export const examSchema = z.object({
  name: label(60, "Exam name"),
  pass_percentage: z.coerce.number().min(0, "Must be at least 0").max(100, "Must be at most 100"),
});

export const examSubjectSchema = z.object({
  subject: label(40, "Subject"),
  max_marks: z.coerce.number().positive("Max marks must be greater than zero").max(1000, "Max marks is too large"),
  sort_order: z.coerce.number().int("Order must be a whole number").min(0).max(99),
});

export const gradeScaleSchema = z
  .object({
    grade_label: z.string().trim().min(1, "Grade label is required").max(10, "Must be at most 10 characters"),
    min_percentage: z.coerce.number().min(0, "Must be at least 0").max(100, "Must be at most 100"),
    max_percentage: z.coerce.number().min(0, "Must be at least 0").max(100, "Must be at most 100"),
    sort_order: z.coerce.number().int("Order must be a whole number").min(0).max(99),
  })
  .refine((v) => v.max_percentage >= v.min_percentage, {
    path: ["max_percentage"],
    message: "Max % must be at least min %",
  });

export type ExamInput = z.infer<typeof examSchema>;
export type ExamSubjectInput = z.infer<typeof examSubjectSchema>;
export type GradeScaleInput = z.infer<typeof gradeScaleSchema>;
