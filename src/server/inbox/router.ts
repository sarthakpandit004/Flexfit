import { z } from "zod";
import { router, protectedProcedure, adminProcedure } from "../trpc";
import * as service from "./service";

export const notificationsRouter = router({
  unreadCount: protectedProcedure.query(async ({ ctx }) => {
    return service.unreadCount(ctx.db, ctx.user.id);
  }),

  list: protectedProcedure
    .input(z.object({ limit: z.number().default(50) }).default({}))
    .query(async ({ ctx, input }) => {
      return service.list(ctx.db, ctx.user.id, input.limit);
    }),

  markAllAsRead: protectedProcedure.mutation(async ({ ctx }) => {
    return service.markAllAsRead(ctx.db, ctx.user.id);
  }),

  broadcast: adminProcedure
    .input(
      z.object({
        title: z.string(),
        message: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return service.broadcast(ctx.db, input);
    }),
});
