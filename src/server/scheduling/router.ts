import { z } from "zod";
import { router, protectedProcedure, staffProcedure } from "../trpc";
import * as service from "./service";

export const bookingsRouter = router({
  mine: protectedProcedure
    .input(z.object({ includePast: z.boolean().default(false) }).default({}))
    .query(async ({ ctx, input }) => {
      return service.mine(ctx.db, ctx.user.id, input.includePast);
    }),

  book: protectedProcedure
    .input(z.object({ classId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return service.book(ctx.db, ctx.user, input.classId);
    }),

  cancel: protectedProcedure
    .input(z.object({ bookingId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return service.cancel(ctx.db, ctx.user, input.bookingId);
    }),

  markAttended: staffProcedure
    .input(
      z.object({
        bookingId: z.number(),
        source: z.enum(["front_desk", "kiosk", "app"]).default("front_desk"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return service.markAttended(ctx.db, input.bookingId, input.source);
    }),

  rosterFor: staffProcedure
    .input(z.object({ classId: z.number() }))
    .query(async ({ ctx, input }) => {
      return service.rosterFor(ctx.db, input.classId);
    }),

  upcomingForMember: staffProcedure
    .input(z.object({ userId: z.number(), hoursAhead: z.number().default(2) }))
    .query(async ({ ctx, input }) => {
      return service.upcomingForMember(ctx.db, input.userId, input.hoursAhead);
    }),

  checkinCountFor: staffProcedure
    .input(z.object({ classId: z.number() }))
    .query(async ({ ctx, input }) => {
      return service.checkinCountFor(ctx.db, input.classId);
    }),

  waitlisted: protectedProcedure.query(async ({ ctx }) => {
    return service.waitlisted(ctx.db, ctx.user.id);
  }),
});

export const reschedulesRouter = router({
  reschedule: protectedProcedure
    .input(z.object({ fromBookingId: z.number(), toClassId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return service.reschedule(ctx.db, ctx.user, input.fromBookingId, input.toClassId);
    }),

  history: protectedProcedure.query(async ({ ctx }) => {
    return service.history(ctx.db, ctx.user.id);
  }),

  validateReschedule: protectedProcedure
    .input(z.object({ fromBookingId: z.number(), toClassId: z.number() }))
    .query(async ({ ctx, input }) => {
      return service.validateReschedule(ctx.db, ctx.user, input.fromBookingId, input.toClassId);
    }),
});
