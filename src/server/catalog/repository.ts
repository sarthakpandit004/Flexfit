import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import { membershipPlans, memberships, payments, classes, bookings, users } from "@/db/schema";
import type { Context } from "../trpc";

type Db = Context["db"];

export function allPlans(db: Db) {
  return db.select().from(membershipPlans);
}

export function planById(db: Db, id: number) {
  return db.select().from(membershipPlans).where(eq(membershipPlans.id, id)).get();
}

export function insertPlan(
  db: Db,
  values: {
    name: string;
    description: string | null;
    priceCents: number;
    durationDays: number;
    classCredits: number;
  },
) {
  return db.insert(membershipPlans).values(values).returning().get();
}

export function setPlanActive(db: Db, id: number, active: boolean) {
  return db
    .update(membershipPlans)
    .set({ active })
    .where(eq(membershipPlans.id, id))
    .returning()
    .get();
}

export function insertMembership(
  db: Db,
  values: {
    userId: number;
    planId: number;
    startDate: string;
    endDate: string;
    creditsRemaining: number;
    status: "active";
  },
) {
  return db.insert(memberships).values(values).returning().get();
}

export function insertPaidPayment(
  db: Db,
  values: {
    userId: number;
    membershipId: number;
    amountCents: number;
    method: "card" | "cash" | "upi" | "transfer";
    status: "paid";
    reference: string;
  },
) {
  return db.insert(payments).values(values);
}

export function listClasses(
  db: Db,
  filters: ReturnType<typeof and> | undefined,
) {
  return db
    .select({
      id: classes.id,
      name: classes.name,
      description: classes.description,
      room: classes.room,
      capacity: classes.capacity,
      startsAt: classes.startsAt,
      durationMin: classes.durationMin,
      creditCost: classes.creditCost,
      cancelled: classes.cancelled,
      trainerName: users.name,
      booked: sql<number>`(
            select count(*) from ${bookings}
            where ${bookings.classId} = ${classes.id}
              and ${bookings.status} = 'booked'
          )`.as("booked"),
    })
    .from(classes)
    .leftJoin(users, eq(classes.trainerId, users.id))
    .where(filters)
    .orderBy(asc(classes.startsAt));
}

export function classById(db: Db, id: number) {
  return db.select().from(classes).where(eq(classes.id, id)).get();
}

export function rosterForClass(db: Db, classId: number) {
  return db
    .select({
      bookingId: bookings.id,
      status: bookings.status,
      memberName: users.name,
      memberEmail: users.email,
    })
    .from(bookings)
    .innerJoin(users, eq(bookings.userId, users.id))
    .where(eq(bookings.classId, classId));
}

export function insertClass(
  db: Db,
  values: {
    name: string;
    description: string | null;
    trainerId: number | null;
    room: string;
    capacity: number;
    startsAt: string;
    durationMin: number;
    creditCost: number;
  },
) {
  return db.insert(classes).values(values).returning().get();
}

export function updateClass(
  db: Db,
  id: number,
  patch: {
    name?: string;
    room?: string;
    capacity?: number;
    startsAt?: string;
    trainerId?: number | null;
  },
) {
  return db.update(classes).set(patch).where(eq(classes.id, id)).returning().get();
}

export function markClassCancelled(db: Db, id: number) {
  return db.update(classes).set({ cancelled: true }).where(eq(classes.id, id)).returning().get();
}

export function cancelBookedForClass(db: Db, classId: number, cancelledAt: string) {
  return db
    .update(bookings)
    .set({ status: "cancelled", cancelledAt })
    .where(and(eq(bookings.classId, classId), eq(bookings.status, "booked")));
}

export { classes };
