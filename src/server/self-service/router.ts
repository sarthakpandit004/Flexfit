import { z } from "zod";
import { router, protectedProcedure } from "../trpc";
import * as service from "./service";

export const selfServiceRouter = router({
  creditStatus: protectedProcedure.query(async ({ ctx }) => {
    return service.creditStatus(ctx.db, ctx.user.id);
  }),

  topUp: protectedProcedure
    .input(z.object({ credits: z.number().int().min(1).max(20) }))
    .mutation(async ({ ctx, input }) => {
      return service.topUp(ctx.db, ctx.user.id, input.credits);
    }),

  history: protectedProcedure.query(async ({ ctx }) => {
    return service.history(ctx.db, ctx.user.id);
  }),
});
