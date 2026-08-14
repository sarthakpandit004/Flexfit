import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  corporateBookings,
  classes,
  companies,
  companyMembers,
  checkins,
  users,
} from "@/db/schema";
import type { Context } from "../trpc";

type Db = Context["db"];

export function classById(db: Db, id: number) {
  return db.select().from(classes).where(eq(classes.id, id)).get();
}

export function getCompanyForMember(db: Db, userId: number) {
  return db
    .select()
    .from(companyMembers)
    .innerJoin(companies, eq(companyMembers.companyId, companies.id))
    .where(and(eq(companyMembers.userId, userId), eq(companies.active, true)))
    .get();
}

export function existingActive(db: Db, classId: number, userId: number) {
  return db
    .select()
    .from(corporateBookings)
    .where(
      and(
        eq(corporateBookings.classId, classId),
        eq(corporateBookings.userId, userId),
        inArray(corporateBookings.status, ["booked", "waitlisted"]),
      ),
    )
    .get();
}

export async function countBooked(db: Db, classId: number) {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(corporateBookings)
    .where(and(eq(corporateBookings.classId, classId), eq(corporateBookings.status, "booked")));
  return Number(count);
}

export function insertBooking(
  db: Db,
  values: {
    classId: number;
    userId: number;
    companyId: number;
    status: "booked" | "waitlisted";
    creditsUsed: number;
  },
) {
  return db.insert(corporateBookings).values(values).returning().get();
}

export function setPoolReturning(db: Db, companyId: number, creditPoolBalance: number) {
  return db
    .update(companies)
    .set({ creditPoolBalance })
    .where(eq(companies.id, companyId))
    .returning()
    .get();
}

export function bookingWithClass(db: Db, bookingId: number) {
  return db
    .select({ booking: corporateBookings, cls: classes })
    .from(corporateBookings)
    .innerJoin(classes, eq(corporateBookings.classId, classes.id))
    .where(eq(corporateBookings.id, bookingId))
    .get();
}

export function cancelBooking(db: Db, id: number, cancelledAt: string) {
  return db
    .update(corporateBookings)
    .set({ status: "cancelled", cancelledAt })
    .where(eq(corporateBookings.id, id));
}

export function companyById(db: Db, id: number) {
  return db.select().from(companies).where(eq(companies.id, id)).get();
}

export function nextWaitlisted(db: Db, classId: number) {
  return db
    .select()
    .from(corporateBookings)
    .where(and(eq(corporateBookings.classId, classId), eq(corporateBookings.status, "waitlisted")))
    .orderBy(asc(corporateBookings.bookedAt))
    .get();
}

export function promote(db: Db, id: number, creditsUsed: number) {
  return db
    .update(corporateBookings)
    .set({ status: "booked", creditsUsed })
    .where(eq(corporateBookings.id, id));
}

export function bookingById(db: Db, id: number) {
  return db.select().from(corporateBookings).where(eq(corporateBookings.id, id)).get();
}

export function markAttended(db: Db, id: number) {
  return db.update(corporateBookings).set({ status: "attended" }).where(eq(corporateBookings.id, id));
}

export function insertCheckinNullBooking(db: Db, userId: number) {
  return db.insert(checkins).values({ userId, bookingId: null });
}

export function mine(db: Db, userId: number) {
  return db
    .select({
      id: corporateBookings.id,
      status: corporateBookings.status,
      creditsUsed: corporateBookings.creditsUsed,
      bookedAt: corporateBookings.bookedAt,
      classId: classes.id,
      className: classes.name,
      room: classes.room,
      startsAt: classes.startsAt,
      durationMin: classes.durationMin,
      cancelled: classes.cancelled,
      companyName: companies.name,
    })
    .from(corporateBookings)
    .innerJoin(classes, eq(corporateBookings.classId, classes.id))
    .innerJoin(companies, eq(corporateBookings.companyId, companies.id))
    .where(eq(corporateBookings.userId, userId))
    .orderBy(asc(classes.startsAt));
}

export function rosterFor(db: Db, classId: number) {
  return db
    .select({
      bookingId: corporateBookings.id,
      status: corporateBookings.status,
      memberId: users.id,
      memberName: users.name,
      memberEmail: users.email,
      bookedAt: corporateBookings.bookedAt,
      companyName: companies.name,
    })
    .from(corporateBookings)
    .innerJoin(users, eq(corporateBookings.userId, users.id))
    .innerJoin(companies, eq(corporateBookings.companyId, companies.id))
    .where(eq(corporateBookings.classId, classId))
    .orderBy(asc(corporateBookings.bookedAt));
}

export function listCompanies(db: Db) {
  return db
    .select({
      id: companies.id,
      name: companies.name,
      contactEmail: companies.contactEmail,
      creditPoolBalance: companies.creditPoolBalance,
      active: companies.active,
      createdAt: companies.createdAt,
    })
    .from(companies)
    .orderBy(desc(companies.createdAt));
}

export function companyMembersOf(db: Db, companyId: number) {
  return db
    .select({
      id: users.id,
      companyMemberId: companyMembers.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
    })
    .from(companyMembers)
    .innerJoin(users, eq(companyMembers.userId, users.id))
    .where(eq(companyMembers.companyId, companyId))
    .orderBy(users.name);
}

export function recentCorporateBookings(db: Db, companyId: number) {
  return db
    .select({
      id: corporateBookings.id,
      status: corporateBookings.status,
      creditsUsed: corporateBookings.creditsUsed,
      bookedAt: corporateBookings.bookedAt,
      className: classes.name,
      startsAt: classes.startsAt,
      memberName: users.name,
    })
    .from(corporateBookings)
    .innerJoin(classes, eq(corporateBookings.classId, classes.id))
    .innerJoin(users, eq(corporateBookings.userId, users.id))
    .where(eq(corporateBookings.companyId, companyId))
    .orderBy(desc(corporateBookings.bookedAt))
    .limit(20);
}

export function insertCompany(
  db: Db,
  values: { name: string; contactEmail: string; creditPoolBalance: number; active: true },
) {
  return db.insert(companies).values(values).returning().get();
}

export function setActive(db: Db, id: number, active: boolean) {
  return db.update(companies).set({ active }).where(eq(companies.id, id)).returning().get();
}

export function userById(db: Db, id: number) {
  return db.select().from(users).where(eq(users.id, id)).get();
}

export function existingLink(db: Db, userId: number, companyId: number) {
  return db
    .select()
    .from(companyMembers)
    .where(and(eq(companyMembers.userId, userId), eq(companyMembers.companyId, companyId)))
    .get();
}

export function insertLink(db: Db, userId: number, companyId: number) {
  return db.insert(companyMembers).values({ userId, companyId }).returning().get();
}

export function companyMemberById(db: Db, id: number) {
  return db.select().from(companyMembers).where(eq(companyMembers.id, id)).get();
}

export function deleteLink(db: Db, id: number) {
  return db.delete(companyMembers).where(eq(companyMembers.id, id));
}
