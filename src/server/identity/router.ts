import { z } from "zod";
import { cookies } from "next/headers";
import { router, publicProcedure, protectedProcedure, staffProcedure, adminProcedure, SESSION_COOKIE } from "../trpc";
import * as service from "./service";

export const authRouter = router({
  me: publicProcedure.query(({ ctx }) => ctx.user),

  login: publicProcedure
    .input(z.object({ email: z.string().email(), password: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const result = await service.login(ctx.db, input.email, input.password);
      const store = await cookies();
      store.set(SESSION_COOKIE, result.token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        expires: result.expiresAt,
      });
      return result.publicUser;
    }),

  register: publicProcedure
    .input(
      z.object({
        email: z.string().email(),
        password: z.string().min(6),
        name: z.string().min(1),
        phone: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return service.register(ctx.db, input);
    }),

  logout: protectedProcedure.mutation(async ({ ctx }) => {
    const result = await service.logout(ctx.db, ctx.token ?? null);
    const store = await cookies();
    store.delete(SESSION_COOKIE);
    return result;
  }),
});

export const membersRouter = router({
  profile: protectedProcedure.query(async ({ ctx }) => {
    return service.profile(ctx.db, ctx.user);
  }),

  updateProfile: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).optional(),
        phone: z.string().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return service.updateProfile(ctx.db, ctx.user.id, input);
    }),

  search: staffProcedure
    .input(z.object({ q: z.string().default(""), limit: z.number().default(50) }))
    .query(async ({ ctx, input }) => {
      return service.search(ctx.db, input.q, input.limit);
    }),

  byId: staffProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      return service.byId(ctx.db, input.id);
    }),

  setActive: adminProcedure
    .input(z.object({ id: z.number(), active: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      return service.setActive(ctx.db, input.id, input.active);
    }),

  setRole: adminProcedure
    .input(z.object({ id: z.number(), role: z.enum(["member", "trainer", "admin"]) }))
    .mutation(async ({ ctx, input }) => {
      return service.setRole(ctx.db, input.id, input.role);
    }),

  lookupByEmailOrPhone: staffProcedure
    .input(z.object({ query: z.string() }))
    .query(async ({ ctx, input }) => {
      return service.lookupByEmailOrPhone(ctx.db, input.query);
    }),
});
