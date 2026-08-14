import { and, desc, eq, like, or, sql } from "drizzle-orm";
import { users, memberships, membershipPlans, bookings, sessions } from "@/db/schema";
import type { Context } from "../trpc";

type Db = Context["db"];

export function userByEmail(db: Db, email: string) {
  return db.select().from(users).where(eq(users.email, email)).get();
}

export function insertUser(
  db: Db,
  values: {
    email: string;
    passwordHash: string;
    name: string;
    phone: string | null;
    role: "member";
  },
) {
  return db.insert(users).values(values).returning().get();
}

export function insertSession(db: Db, values: { userId: number; token: string; expiresAt: string }) {
  return db.insert(sessions).values(values);
}

export function deleteSessionByToken(db: Db, token: string) {
  return db.delete(sessions).where(eq(sessions.token, token));
}

export function latestMembershipFor(db: Db, userId: number) {
  return db
    .select({
      id: memberships.id,
      status: memberships.status,
      startDate: memberships.startDate,
      endDate: memberships.endDate,
      creditsRemaining: memberships.creditsRemaining,
      planName: membershipPlans.name,
      planCredits: membershipPlans.classCredits,
    })
    .from(memberships)
    .innerJoin(membershipPlans, eq(memberships.planId, membershipPlans.id))
    .where(eq(memberships.userId, userId))
    .orderBy(desc(memberships.endDate))
    .get();
}

export async function attendedCount(db: Db, userId: number) {
  const [{ attended }] = await db
    .select({ attended: sql<number>`count(*)` })
    .from(bookings)
    .where(and(eq(bookings.userId, userId), eq(bookings.status, "attended")));
  return Number(attended);
}

export function updateUser(
  db: Db,
  userId: number,
  patch: { name?: string; phone?: string | null },
) {
  return db.update(users).set(patch).where(eq(users.id, userId)).returning().get();
}

export function searchUsers(db: Db, q: string, limit: number) {
  const term = `%${q.trim()}%`;
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      role: users.role,
      active: users.active,
    })
    .from(users)
    .where(q.trim() ? or(like(users.name, term), like(users.email, term)) : undefined)
    .limit(limit);
}

export function userById(db: Db, id: number) {
  return db.select().from(users).where(eq(users.id, id)).get();
}

export function membershipHistory(db: Db, userId: number) {
  return db
    .select({
      id: memberships.id,
      planName: membershipPlans.name,
      startDate: memberships.startDate,
      endDate: memberships.endDate,
      status: memberships.status,
      creditsRemaining: memberships.creditsRemaining,
    })
    .from(memberships)
    .innerJoin(membershipPlans, eq(memberships.planId, membershipPlans.id))
    .where(eq(memberships.userId, userId))
    .orderBy(desc(memberships.startDate));
}

export function setActive(db: Db, id: number, active: boolean) {
  return db.update(users).set({ active }).where(eq(users.id, id)).returning().get();
}

export function setRole(db: Db, id: number, role: "member" | "trainer" | "admin") {
  return db.update(users).set({ role }).where(eq(users.id, id)).returning().get();
}

export function lookupByEmailOrPhone(db: Db, query: string) {
  const term = `%${query.trim()}%`;
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      role: users.role,
      active: users.active,
    })
    .from(users)
    .where(or(like(users.email, term), like(users.phone, term)))
    .get();
}
