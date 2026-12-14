import { z } from "zod";

const isoDate = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date");

export const noticeSchema = z
  .object({
    title_en: z.string().trim().min(1, "Required").max(200, "Must be at most 200 characters"),
    title_hi: z.string().trim().min(1, "Required").max(200, "Must be at most 200 characters"),
    body_en: z.string().trim().min(1, "Required").max(2000, "Must be at most 2000 characters"),
    body_hi: z.string().trim().min(1, "Required").max(2000, "Must be at most 2000 characters"),
    notice_date: isoDate,
    highlight_until: isoDate
      .optional()
      .or(z.literal(""))
      .transform((v) => (v ? v : null)),
    is_published: z.boolean(),
  })
  .refine((v) => v.highlight_until === null || v.highlight_until >= v.notice_date, {
    message: "Must be on or after the notice date",
    path: ["highlight_until"],
  });

export type NoticeInput = z.infer<typeof noticeSchema>;
