import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { bookings, classes, memberships, checkins, users, reschedules } from "@/db/schema";
import { todayStamp } from "../shared/clock";
import type { Context } from "../trpc";

type Db = Context["db"];

export function classById(db: Db, id: number) {
  return db.select().from(classes).where(eq(classes.id, id)).get();
}

export function activeMembershipFor(db: Db, userId: number) {
  const today = todayStamp();
  return db
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        eq(memberships.status, "active"),
        sql`${memberships.endDate} >= ${today}`,
      ),
    )
    .orderBy(desc(memberships.endDate))
    .get();
}

export function existingActiveBooking(db: Db, classId: number, userId: number) {
  return db
    .select()
    .from(bookings)
    .where(
      and(
        eq(bookings.classId, classId),
        eq(bookings.userId, userId),
        inArray(bookings.status, ["booked", "waitlisted"]),
      ),
    )
    .get();
}

export async function countBooked(db: Db, classId: number) {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(bookings)
    .where(and(eq(bookings.classId, classId), eq(bookings.status, "booked")));
  return Number(count);
}

export function insertBooking(
  db: Db,
  values: {
    classId: number;
    userId: number;
    membershipId: number | null;
    status: "booked" | "waitlisted";
    creditsUsed: number;
  },
) {
  return db.insert(bookings).values(values).returning().get();
}

export function setCredits(db: Db, membershipId: number, creditsRemaining: number) {
  return db.update(memberships).set({ creditsRemaining }).where(eq(memberships.id, membershipId));
}

export function bookingWithClass(db: Db, bookingId: number) {
  return db
    .select({ booking: bookings, cls: classes })
    .from(bookings)
    .innerJoin(classes, eq(bookings.classId, classes.id))
    .where(eq(bookings.id, bookingId))
    .get();
}

export function cancelBooking(db: Db, id: number, cancelledAt: string) {
  return db
    .update(bookings)
    .set({ status: "cancelled", cancelledAt })
    .where(eq(bookings.id, id));
}

export function membershipById(db: Db, id: number) {
  return db.select().from(memberships).where(eq(memberships.id, id)).get();
}

export function nextWaitlisted(db: Db, classId: number) {
  return db
    .select()
    .from(bookings)
    .where(and(eq(bookings.classId, classId), eq(bookings.status, "waitlisted")))
    .orderBy(asc(bookings.bookedAt))
    .get();
}

export function promoteBooking(db: Db, id: number, creditsUsed: number) {
  return db.update(bookings).set({ status: "booked", creditsUsed }).where(eq(bookings.id, id));
}

export function bookingById(db: Db, id: number) {
  return db.select().from(bookings).where(eq(bookings.id, id)).get();
}

export function markAttended(db: Db, id: number) {
  return db.update(bookings).set({ status: "attended" }).where(eq(bookings.id, id));
}

export function insertCheckin(
  db: Db,
  values: { userId: number; bookingId: number; source: "front_desk" | "kiosk" | "app" },
) {
  return db.insert(checkins).values(values);
}

export function mine(db: Db, userId: number) {
  return db
    .select({
      id: bookings.id,
      status: bookings.status,
      creditsUsed: bookings.creditsUsed,
      bookedAt: bookings.bookedAt,
      classId: classes.id,
      className: classes.name,
      room: classes.room,
      startsAt: classes.startsAt,
      durationMin: classes.durationMin,
      cancelled: classes.cancelled,
    })
    .from(bookings)
    .innerJoin(classes, eq(bookings.classId, classes.id))
    .where(eq(bookings.userId, userId))
    .orderBy(asc(classes.startsAt));
}

export function rosterFor(db: Db, classId: number) {
  return db
    .select({
      bookingId: bookings.id,
      status: bookings.status,
      memberId: users.id,
      memberName: users.name,
      memberEmail: users.email,
      bookedAt: bookings.bookedAt,
    })
    .from(bookings)
    .innerJoin(users, eq(bookings.userId, users.id))
    .where(eq(bookings.classId, classId))
    .orderBy(asc(bookings.bookedAt));
}

export function upcomingForMember(db: Db, userId: number, now: string, futureTime: string) {
  return db
    .select({
      bookingId: bookings.id,
      bookingStatus: bookings.status,
      classId: classes.id,
      className: classes.name,
      room: classes.room,
      startsAt: classes.startsAt,
      durationMin: classes.durationMin,
      capacity: classes.capacity,
      trainerId: classes.trainerId,
      trainerName: users.name,
    })
    .from(bookings)
    .innerJoin(classes, eq(bookings.classId, classes.id))
    .leftJoin(users, eq(classes.trainerId, users.id))
    .where(
      and(
        eq(bookings.userId, userId),
        eq(bookings.status, "booked"),
        sql`${classes.startsAt} >= ${now}`,
        sql`${classes.startsAt} <= ${futureTime}`,
        eq(classes.cancelled, false),
      ),
    )
    .orderBy(classes.startsAt);
}

export async function checkinCountFor(db: Db, classId: number) {
  const [result] = await db
    .select({ count: sql<number>`count(*)` })
    .from(checkins)
    .innerJoin(bookings, eq(checkins.bookingId, bookings.id))
    .where(eq(bookings.classId, classId));
  return { count: Number(result?.count ?? 0) };
}

export function waitlistedForUser(db: Db, userId: number) {
  return db
    .select({
      bookingId: bookings.id,
      classId: classes.id,
      className: classes.name,
      room: classes.room,
      startsAt: classes.startsAt,
      durationMin: classes.durationMin,
      capacity: classes.capacity,
      bookedAt: bookings.bookedAt,
    })
    .from(bookings)
    .innerJoin(classes, eq(bookings.classId, classes.id))
    .where(and(eq(bookings.userId, userId), eq(bookings.status, "waitlisted")))
    .orderBy(asc(classes.startsAt));
}

export async function waitlistAheadCount(db: Db, classId: number, bookedAt: string) {
  const [{ position }] = await db
    .select({ position: sql<number>`count(*)` })
    .from(bookings)
    .where(
      and(
        eq(bookings.classId, classId),
        eq(bookings.status, "waitlisted"),
        sql`${bookings.bookedAt} < ${bookedAt}`,
      ),
    );
  return Number(position);
}

export function existingActiveOnClass(db: Db, classId: number, userId: number) {
  return db
    .select()
    .from(bookings)
    .where(
      and(
        eq(bookings.classId, classId),
        eq(bookings.userId, userId),
        sql`${bookings.status} in ('booked', 'waitlisted')`,
      ),
    )
    .get();
}

export function insertReschedule(
  db: Db,
  values: {
    userId: number;
    fromBookingId: number;
    toBookingId: number;
    fromClassId: number;
    toClassId: number;
  },
) {
  return db.insert(reschedules).values(values);
}

export function rescheduleHistory(db: Db, userId: number) {
  return db
    .select({
      id: reschedules.id,
      rescheduledAt: reschedules.rescheduledAt,
      fromClassName: classes.name,
      fromClassTime: sql<string>`(
          SELECT ${classes.startsAt} FROM ${classes}
          WHERE ${classes.id} = ${reschedules.fromClassId}
        )`,
      fromClassRoom: sql<string>`(
          SELECT ${classes.room} FROM ${classes}
          WHERE ${classes.id} = ${reschedules.fromClassId}
        )`,
      toClassName: sql<string>`(
          SELECT ${classes.name} FROM ${classes}
          WHERE ${classes.id} = ${reschedules.toClassId}
        )`,
      toClassTime: sql<string>`(
          SELECT ${classes.startsAt} FROM ${classes}
          WHERE ${classes.id} = ${reschedules.toClassId}
        )`,
      toClassRoom: sql<string>`(
          SELECT ${classes.room} FROM ${classes}
          WHERE ${classes.id} = ${reschedules.toClassId}
        )`,
    })
    .from(reschedules)
    .innerJoin(classes, eq(reschedules.fromClassId, classes.id))
    .where(eq(reschedules.userId, userId))
    .orderBy(desc(reschedules.rescheduledAt));
}
