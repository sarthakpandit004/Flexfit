import { z } from "zod";
import { router, protectedProcedure, adminProcedure } from "../trpc";
import { adminRouter } from "./reports";
import * as payments from "./service";

export { adminRouter };

export const paymentsRouter = router({
  mine: protectedProcedure.query(async ({ ctx }) => {
    return payments.mine(ctx.db, ctx.user.id);
  }),

  all: adminProcedure
    .input(z.object({ limit: z.number().default(100) }).default({}))
    .query(async ({ ctx, input }) => {
      return payments.all(ctx.db, input.limit);
    }),

  markPaid: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return payments.markPaid(ctx.db, input.id);
    }),

  refund: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return payments.refund(ctx.db, input.id);
    }),
});
