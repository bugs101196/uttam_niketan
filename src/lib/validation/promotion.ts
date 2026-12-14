import { z } from "zod";

const uuid = z.string().uuid();

export const promotionDecisionSchema = z.discriminatedUnion("leaving", [
  z.object({ studentId: uuid, leaving: z.literal(true) }),
  z.object({ studentId: uuid, leaving: z.literal(false), classId: uuid, sectionId: uuid }),
]);

export const promoteStudentsSchema = z.object({
  targetYearId: uuid,
  decisions: z.array(promotionDecisionSchema).min(1, "At least one student is required"),
});
