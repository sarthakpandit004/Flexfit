import { z } from "zod";
import { router, protectedProcedure, staffProcedure } from "../trpc";
import * as service from "./service";

export const extensionsRouter = router({
  syncPromotions: protectedProcedure.mutation(async ({ ctx }) => {
    return service.syncPromotions(ctx.db);
  }),

  myPromotionNotices: protectedProcedure.query(async ({ ctx }) => {
    return service.myNotices(ctx.db, ctx.user.id);
  }),

  promotionUnreadCount: protectedProcedure.query(async ({ ctx }) => {
    return service.unreadCount(ctx.db, ctx.user.id);
  }),

  markPromotionNoticesRead: protectedProcedure.mutation(async ({ ctx }) => {
    return service.markAllRead(ctx.db, ctx.user.id);
  }),

  confirmPromotion: protectedProcedure
    .input(z.object({ noticeId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return service.confirm(ctx.db, ctx.user.id, input.noticeId);
    }),

  /** Staff can run the detector without opening the member page. */
  scanPromotions: staffProcedure.mutation(async ({ ctx }) => {
    return service.syncPromotions(ctx.db);
  }),

  recordNoShows: staffProcedure.mutation(async ({ ctx }) => {
    return service.recordNoShows(ctx.db);
  }),

  noShowSummary: staffProcedure.query(async ({ ctx }) => {
    return service.noShowSummary(ctx.db);
  }),
});
