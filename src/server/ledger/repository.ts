import { desc, eq } from "drizzle-orm";
import { payments, users, memberships, membershipPlans } from "@/db/schema";
import type { Context } from "../trpc";

type Db = Context["db"];

export function mine(db: Db, userId: number) {
  return db
    .select({
      id: payments.id,
      amountCents: payments.amountCents,
      method: payments.method,
      status: payments.status,
      reference: payments.reference,
      createdAt: payments.createdAt,
      planName: membershipPlans.name,
    })
    .from(payments)
    .leftJoin(memberships, eq(payments.membershipId, memberships.id))
    .leftJoin(membershipPlans, eq(memberships.planId, membershipPlans.id))
    .where(eq(payments.userId, userId))
    .orderBy(desc(payments.createdAt));
}

export function all(db: Db, limit: number) {
  return db
    .select({
      id: payments.id,
      amountCents: payments.amountCents,
      method: payments.method,
      status: payments.status,
      reference: payments.reference,
      createdAt: payments.createdAt,
      memberName: users.name,
      memberEmail: users.email,
    })
    .from(payments)
    .innerJoin(users, eq(payments.userId, users.id))
    .orderBy(desc(payments.createdAt))
    .limit(limit);
}

export function paymentById(db: Db, id: number) {
  return db.select().from(payments).where(eq(payments.id, id)).get();
}

export function setStatus(db: Db, id: number, status: "paid" | "refunded") {
  return db.update(payments).set({ status }).where(eq(payments.id, id)).returning().get();
}

export function cancelMembership(db: Db, membershipId: number) {
  return db.update(memberships).set({ status: "cancelled" }).where(eq(memberships.id, membershipId));
}
