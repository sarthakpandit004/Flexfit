import type { User } from "@/db/schema";
import { hoursUntil } from "../shared/clock";
import { deductFloored } from "../shared/credits";
import { badRequest, conflict, forbidden, notFound } from "../shared/errors";
import type { Context } from "../trpc";
import * as repo from "./repository";

type Db = Context["db"];

export const CORPORATE_FREE_CANCELLATION_HOURS = 24;

export async function mine(db: Db, userId: number, includePast: boolean) {
  const rows = await repo.mine(db, userId);
  const now = new Date();
  return rows.filter((r) => (includePast ? true : new Date(r.startsAt) >= now));
}

export async function book(db: Db, user: User, classId: number) {
  const cls = await repo.classById(db, classId);
  if (!cls) notFound("Class not found.");
  if (cls.cancelled) badRequest("This class has been cancelled.");
  if (hoursUntil(cls.startsAt) <= 0) badRequest("This class has already started.");

  const existing = await repo.existingActive(db, cls.id, user.id);
  if (existing) conflict("You are already on the list for this class.");

  const companyRow = await repo.getCompanyForMember(db, user.id);
  if (!companyRow) forbidden("You are not linked to an active company.");

  const company = companyRow.companies;
  if (company.creditPoolBalance < cls.creditCost) {
    forbidden("Your company does not have enough credits.");
  }

  const bookedCount = await repo.countBooked(db, cls.id);
  const isFull = bookedCount >= cls.capacity;

  const created = await repo.insertBooking(db, {
    classId: cls.id,
    userId: user.id,
    companyId: company.id,
    status: isFull ? "waitlisted" : "booked",
    creditsUsed: isFull ? 0 : cls.creditCost,
  });

  if (!isFull) {
    await repo.setPoolReturning(db, company.id, company.creditPoolBalance - cls.creditCost);
  }

  return created;
}

export async function cancel(db: Db, user: User, bookingId: number) {
  const row = await repo.bookingWithClass(db, bookingId);
  if (!row) notFound("Booking not found.");

  const isOwner = row.booking.userId === user.id;
  const isStaff = user.role === "admin" || user.role === "trainer";
  if (!isOwner && !isStaff) forbidden("You cannot cancel this booking.");

  if (row.booking.status !== "booked" && row.booking.status !== "waitlisted") {
    badRequest("This booking is no longer active.");
  }

  const refundable =
    hoursUntil(row.cls.startsAt) >= CORPORATE_FREE_CANCELLATION_HOURS &&
    row.booking.creditsUsed > 0;

  await repo.cancelBooking(db, row.booking.id, new Date().toISOString());

  if (refundable) {
    const company = await repo.companyById(db, row.booking.companyId);
    if (company) {
      await repo.setPoolReturning(db, company.id, company.creditPoolBalance + row.booking.creditsUsed);
    }
  }

  if (row.booking.status === "booked") {
    const next = await repo.nextWaitlisted(db, row.cls.id);
    if (next) {
      await repo.promote(db, next.id, row.cls.creditCost);
      const company = await repo.companyById(db, next.companyId);
      if (company && company.creditPoolBalance >= row.cls.creditCost) {
        await repo.setPoolReturning(
          db,
          company.id,
          deductFloored(company.creditPoolBalance, row.cls.creditCost),
        );
      }
    }
  }

  return { ok: true as const, refunded: refundable };
}

export async function markAttended(
  db: Db,
  bookingId: number,
  _source: "front_desk" | "kiosk" | "app",
) {
  const booking = await repo.bookingById(db, bookingId);
  if (!booking) notFound("Booking not found.");
  if (booking.status !== "booked") badRequest("Only confirmed bookings can be checked in.");
  await repo.markAttended(db, booking.id);
  await repo.insertCheckinNullBooking(db, booking.userId);
  return { ok: true as const };
}

export function rosterFor(db: Db, classId: number) {
  return repo.rosterFor(db, classId);
}

export function listCompanies(db: Db) {
  return repo.listCompanies(db);
}

export async function getById(db: Db, id: number) {
  const company = await repo.companyById(db, id);
  if (!company) notFound("Company not found.");
  const members = await repo.companyMembersOf(db, company.id);
  const recentBookings = await repo.recentCorporateBookings(db, company.id);
  return { ...company, members, recentBookings };
}

export function createCompany(
  db: Db,
  input: { name: string; contactEmail: string; creditPoolBalance: number },
) {
  return repo.insertCompany(db, { ...input, active: true });
}

export async function updateActive(db: Db, id: number, active: boolean) {
  const company = await repo.companyById(db, id);
  if (!company) notFound("Company not found.");
  return repo.setActive(db, id, active);
}

export async function topUp(db: Db, id: number, amount: number) {
  const company = await repo.companyById(db, id);
  if (!company) notFound("Company not found.");
  return repo.setPoolReturning(db, id, company.creditPoolBalance + amount);
}

export async function linkMember(db: Db, companyId: number, userId: number) {
  const company = await repo.companyById(db, companyId);
  if (!company) notFound("Company not found.");
  const user = await repo.userById(db, userId);
  if (!user) notFound("User not found.");
  if (user.role !== "member") badRequest("Only members can be linked to companies.");
  const existing = await repo.existingLink(db, userId, companyId);
  if (existing) conflict("This member is already linked to this company.");
  return repo.insertLink(db, userId, companyId);
}

export async function unlinkMember(db: Db, companyMemberId: number) {
  const companyMember = await repo.companyMemberById(db, companyMemberId);
  if (!companyMember) notFound("Company member link not found.");
  await repo.deleteLink(db, companyMemberId);
  return { ok: true as const };
}
