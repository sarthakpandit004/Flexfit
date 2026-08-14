import { and, desc, eq, sql } from "drizzle-orm";
import {
  bookings,
  checkins,
  classes,
  noShowLog,
  users,
  waitlistPromotionNotices,
  waitlistWatches,
} from "@/db/schema";
import type { Context } from "../trpc";

type Db = Context["db"];

export function allWaitlistedBookings(db: Db) {
  return db
    .select({
      bookingId: bookings.id,
      userId: bookings.userId,
      classId: bookings.classId,
      status: bookings.status,
    })
    .from(bookings)
    .where(eq(bookings.status, "waitlisted"));
}

export function allWatches(db: Db) {
  return db.select().from(waitlistWatches);
}

export function bookingById(db: Db, id: number) {
  return db.select().from(bookings).where(eq(bookings.id, id)).get();
}

export function classById(db: Db, id: number) {
  return db.select().from(classes).where(eq(classes.id, id)).get();
}

export function userById(db: Db, id: number) {
  return db.select().from(users).where(eq(users.id, id)).get();
}

export function insertWatch(
  db: Db,
  values: { bookingId: number; userId: number; classId: number },
) {
  return db.insert(waitlistWatches).values(values).onConflictDoNothing();
}

export function deleteWatch(db: Db, bookingId: number) {
  return db.delete(waitlistWatches).where(eq(waitlistWatches.bookingId, bookingId));
}

export function noticeByBookingId(db: Db, bookingId: number) {
  return db
    .select()
    .from(waitlistPromotionNotices)
    .where(eq(waitlistPromotionNotices.bookingId, bookingId))
    .get();
}

export function insertNotice(
  db: Db,
  values: {
    bookingId: number;
    userId: number;
    classId: number;
    className: string;
    classStartsAt: string;
    expiresAt: string;
    emailStub: string;
  },
) {
  return db.insert(waitlistPromotionNotices).values(values).returning().get();
}

export function noticesForUser(db: Db, userId: number) {
  return db
    .select()
    .from(waitlistPromotionNotices)
    .where(eq(waitlistPromotionNotices.userId, userId))
    .orderBy(desc(waitlistPromotionNotices.createdAt));
}

export function unreadNoticeCount(db: Db, userId: number) {
  return db
    .select()
    .from(waitlistPromotionNotices)
    .where(
      and(eq(waitlistPromotionNotices.userId, userId), eq(waitlistPromotionNotices.read, false)),
    );
}

export function markNoticesRead(db: Db, userId: number) {
  return db
    .update(waitlistPromotionNotices)
    .set({ read: true })
    .where(
      and(eq(waitlistPromotionNotices.userId, userId), eq(waitlistPromotionNotices.read, false)),
    );
}

export function noticeByIdForUser(db: Db, id: number, userId: number) {
  return db
    .select()
    .from(waitlistPromotionNotices)
    .where(
      and(eq(waitlistPromotionNotices.id, id), eq(waitlistPromotionNotices.userId, userId)),
    )
    .get();
}

export function confirmNotice(db: Db, id: number, confirmedAt: string) {
  return db
    .update(waitlistPromotionNotices)
    .set({ status: "confirmed", confirmedAt, read: true })
    .where(eq(waitlistPromotionNotices.id, id))
    .returning()
    .get();
}

export function pendingNotices(db: Db) {
  return db
    .select()
    .from(waitlistPromotionNotices)
    .where(eq(waitlistPromotionNotices.status, "pending"));
}

export function lapseNotice(db: Db, id: number) {
  return db
    .update(waitlistPromotionNotices)
    .set({ status: "lapsed" })
    .where(eq(waitlistPromotionNotices.id, id))
    .returning()
    .get();
}

export function bookedRows(db: Db) {
  return db
    .select({
      bookingId: bookings.id,
      userId: bookings.userId,
      classId: bookings.classId,
      status: bookings.status,
      className: classes.name,
      startsAt: classes.startsAt,
      durationMin: classes.durationMin,
      cancelled: classes.cancelled,
    })
    .from(bookings)
    .innerJoin(classes, eq(bookings.classId, classes.id))
    .where(eq(bookings.status, "booked"));
}

export function checkinForBooking(db: Db, bookingId: number) {
  return db.select().from(checkins).where(eq(checkins.bookingId, bookingId)).get();
}

export function noShowByBookingId(db: Db, bookingId: number) {
  return db.select().from(noShowLog).where(eq(noShowLog.bookingId, bookingId)).get();
}

export function insertNoShow(
  db: Db,
  values: {
    bookingId: number;
    userId: number;
    classId: number;
    className: string;
    classStartsAt: string;
  },
) {
  return db.insert(noShowLog).values(values).onConflictDoNothing();
}

export function noShowRows(db: Db) {
  return db
    .select({
      id: noShowLog.id,
      bookingId: noShowLog.bookingId,
      userId: noShowLog.userId,
      classId: noShowLog.classId,
      className: noShowLog.className,
      classStartsAt: noShowLog.classStartsAt,
      recordedAt: noShowLog.recordedAt,
      memberName: users.name,
      memberEmail: users.email,
    })
    .from(noShowLog)
    .innerJoin(users, eq(noShowLog.userId, users.id))
    .orderBy(desc(noShowLog.classStartsAt));
}

export async function noShowCounts(db: Db) {
  return db
    .select({
      userId: noShowLog.userId,
      count: sql<number>`count(*)`,
      memberName: users.name,
      memberEmail: users.email,
    })
    .from(noShowLog)
    .innerJoin(users, eq(noShowLog.userId, users.id))
    .groupBy(noShowLog.userId, users.name, users.email)
    .orderBy(sql`count(*) DESC`);
}
