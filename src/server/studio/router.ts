import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure } from "../trpc";
import type { Context } from "../trpc";
import * as service from "./service";

function asTrainer(ctx: Context) {
  if (!ctx.user || ctx.user.role !== "trainer") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only trainers can access this.",
    });
  }
  return ctx.user;
}

export const trainersRouter = router({
  upcomingClasses: protectedProcedure.query(async ({ ctx }) => {
    const user = asTrainer(ctx);
    return service.upcomingClasses(ctx.db, user.id);
  }),

  availability: protectedProcedure.query(async ({ ctx }) => {
    const user = asTrainer(ctx);
    return service.listAvailability(ctx.db, user.id);
  }),

  setAvailability: protectedProcedure
    .input(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        startTime: z.string(),
        endTime: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = asTrainer(ctx);
      return service.setAvailability(ctx.db, user.id, input);
    }),

  removeAvailability: protectedProcedure
    .input(z.object({ dayOfWeek: z.number().int().min(0).max(6) }))
    .mutation(async ({ ctx, input }) => {
      const user = asTrainer(ctx);
      return service.removeAvailability(ctx.db, user.id, input.dayOfWeek);
    }),

  checkAvailability: protectedProcedure
    .input(
      z.object({
        trainerId: z.number(),
        startsAt: z.string(),
        durationMin: z.number(),
      }),
    )
    .query(async ({ ctx, input }) => {
      if (!ctx.user || (ctx.user.role !== "trainer" && ctx.user.role !== "admin")) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Staff only.",
        });
      }
      return service.checkAvailability(ctx.db, input);
    }),
});
