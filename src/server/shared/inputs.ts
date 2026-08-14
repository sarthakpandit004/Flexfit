import { z } from "zod";

export const idInput = z.object({ id: z.number() });
export const classIdInput = z.object({ classId: z.number() });
export const bookingIdInput = z.object({ bookingId: z.number() });
export const limitInput = z.object({ limit: z.number().default(50) }).default({});
