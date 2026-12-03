import { z } from "zod";

export const coachingBatchSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100, "Name must be at most 100 characters"),
  subject: z.string().trim().min(1, "Subject is required").max(100, "Subject must be at most 100 characters"),
  fee_head_id: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .refine((v) => v === null || z.string().uuid().safeParse(v).success, "Choose a valid fee head"),
});

export type CoachingBatchInput = z.infer<typeof coachingBatchSchema>;

export const enrollStudentSchema = z.object({
  admission_no: z.string().trim().min(1, "Enter the student's admission number"),
});
