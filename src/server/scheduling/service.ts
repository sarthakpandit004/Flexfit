import type { User } from "@/db/schema";
import { hoursUntil } from "../shared/clock";
import { UNLIMITED_CREDITS, deductFloored, isUnlimited } from "../shared/credits";
import { badRequest, conflict, forbidden, notFound } from "../shared/errors";
import type { Context } from "../trpc";
import * as repo from "./repository";

type Db = Context["db"];

export const FREE_CANCELLATION_HOURS = 12;
export const FREE_RESCHEDULE_HOURS = 4;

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

  const existing = await repo.existingActiveBooking(db, cls.id, user.id);
  if (existing) conflict("You are already on the list for this class.");

  const membership = await repo.activeMembershipFor(db, user.id);
  if (!membership) forbidden("An active membership is required to book classes.");

  const unlimited = isUnlimited(membership.creditsRemaining);
  if (!unlimited && membership.creditsRemaining < cls.creditCost) {
    forbidden("Not enough class credits remaining.");
  }

  const bookedCount = await repo.countBooked(db, cls.id);
  const isFull = bookedCount >= cls.capacity;

  const created = await repo.insertBooking(db, {
    classId: cls.id,
    userId: user.id,
    membershipId: membership.id,
    status: isFull ? "waitlisted" : "booked",
    creditsUsed: isFull ? 0 : cls.creditCost,
  });

  if (!isFull && !unlimited) {
    await repo.setCredits(db, membership.id, membership.creditsRemaining - cls.creditCost);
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
    hoursUntil(row.cls.startsAt) >= FREE_CANCELLATION_HOURS && row.booking.creditsUsed > 0;

  await repo.cancelBooking(db, row.booking.id, new Date().toISOString());

  if (refundable && row.booking.membershipId) {
    const ms = await repo.membershipById(db, row.booking.membershipId);
    if (ms && ms.creditsRemaining < UNLIMITED_CREDITS) {
      await repo.setCredits(db, ms.id, ms.creditsRemaining + row.booking.creditsUsed);
    }
  }

  if (row.booking.status === "booked") {
    const next = await repo.nextWaitlisted(db, row.cls.id);
    if (next) {
      await repo.promoteBooking(db, next.id, row.cls.creditCost);
      if (next.membershipId) {
        const ms = await repo.membershipById(db, next.membershipId);
        if (ms && ms.creditsRemaining < UNLIMITED_CREDITS) {
          await repo.setCredits(db, ms.id, deductFloored(ms.creditsRemaining, row.cls.creditCost));
        }
      }
    }
  }

  return { ok: true as const, refunded: refundable };
}

export async function markAttended(
  db: Db,
  bookingId: number,
  source: "front_desk" | "kiosk" | "app",
) {
  const booking = await repo.bookingById(db, bookingId);
  if (!booking) notFound("Booking not found.");
  if (booking.status !== "booked") badRequest("Only confirmed bookings can be checked in.");
  await repo.markAttended(db, booking.id);
  await repo.insertCheckin(db, {
    userId: booking.userId,
    bookingId: booking.id,
    source,
  });
  return { ok: true as const };
}

export function rosterFor(db: Db, classId: number) {
  return repo.rosterFor(db, classId);
}

export function upcomingForMember(db: Db, userId: number, hoursAhead: number) {
  const now = new Date().toISOString();
  const futureTime = new Date(Date.now() + hoursAhead * 60 * 60 * 1000).toISOString();
  return repo.upcomingForMember(db, userId, now, futureTime);
}

export function checkinCountFor(db: Db, classId: number) {
  return repo.checkinCountFor(db, classId);
}

export async function waitlisted(db: Db, userId: number) {
  const waitlistedBookings = await repo.waitlistedForUser(db, userId);
  return Promise.all(
    waitlistedBookings.map(async (wb) => {
      const ahead = await repo.waitlistAheadCount(db, wb.classId, wb.bookedAt);
      return { ...wb, position: ahead + 1 };
    }),
  );
}

export async function reschedule(db: Db, user: User, fromBookingId: number, toClassId: number) {
  const originalRow = await repo.bookingWithClass(db, fromBookingId);
  if (!originalRow) notFound("Booking not found.");

  const originalBooking = originalRow.booking;
  const originalClass = originalRow.cls;

  if (originalBooking.userId !== user.id) forbidden("You cannot reschedule this booking.");
  if (originalBooking.status !== "booked" && originalBooking.status !== "waitlisted") {
    badRequest("This booking is no longer active.");
  }
  if (hoursUntil(originalClass.startsAt) < FREE_RESCHEDULE_HOURS) {
    badRequest(
      `You can only reschedule up to ${FREE_RESCHEDULE_HOURS} hours before the class starts.`,
    );
  }

  const targetClass = await repo.classById(db, toClassId);
  if (!targetClass) notFound("Target class not found.");
  if (targetClass.name !== originalClass.name) {
    badRequest("You can only reschedule to a class with the same name.");
  }
  if (targetClass.id === originalClass.id) badRequest("You are already booked for this class.");
  if (hoursUntil(targetClass.startsAt) <= 0) badRequest("This class has already started.");
  if (targetClass.cancelled) badRequest("This class has been cancelled.");

  const existingBooking = await repo.existingActiveOnClass(db, targetClass.id, user.id);
  if (existingBooking) conflict("You already have an active booking for this class.");

  const bookedCount = await repo.countBooked(db, targetClass.id);
  const targetIsFull = bookedCount >= targetClass.capacity;

  const newBooking = await repo.insertBooking(db, {
    classId: targetClass.id,
    userId: user.id,
    membershipId: originalBooking.membershipId,
    status: targetIsFull ? "waitlisted" : "booked",
    creditsUsed: originalBooking.creditsUsed,
  });

  await repo.cancelBooking(db, originalBooking.id, new Date().toISOString());
  await repo.insertReschedule(db, {
    userId: user.id,
    fromBookingId: originalBooking.id,
    toBookingId: newBooking.id,
    fromClassId: originalClass.id,
    toClassId: targetClass.id,
  });

  return {
    ok: true as const,
    newBooking,
    newStatus: targetIsFull ? ("waitlisted" as const) : ("booked" as const),
  };
}

export function history(db: Db, userId: number) {
  return repo.rescheduleHistory(db, userId);
}

export async function validateReschedule(
  db: Db,
  user: User,
  fromBookingId: number,
  toClassId: number,
) {
  const originalRow = await repo.bookingWithClass(db, fromBookingId);
  if (!originalRow) return { valid: false, reason: "Booking not found." };
  const originalBooking = originalRow.booking;
  const originalClass = originalRow.cls;
  if (originalBooking.userId !== user.id) {
    return { valid: false, reason: "You cannot reschedule this booking." };
  }
  if (originalBooking.status !== "booked" && originalBooking.status !== "waitlisted") {
    return { valid: false, reason: "This booking is no longer active." };
  }
  if (hoursUntil(originalClass.startsAt) < FREE_RESCHEDULE_HOURS) {
    return {
      valid: false,
      reason: `You can only reschedule up to ${FREE_RESCHEDULE_HOURS} hours before the class starts.`,
    };
  }
  const targetClass = await repo.classById(db, toClassId);
  if (!targetClass) return { valid: false, reason: "Target class not found." };
  if (targetClass.name !== originalClass.name) {
    return { valid: false, reason: "You can only reschedule to a class with the same name." };
  }
  if (targetClass.id === originalClass.id) {
    return { valid: false, reason: "You are already booked for this class." };
  }
  if (hoursUntil(targetClass.startsAt) <= 0) {
    return { valid: false, reason: "This class has already started." };
  }
  if (targetClass.cancelled) return { valid: false, reason: "This class has been cancelled." };
  const existingBooking = await repo.existingActiveOnClass(db, targetClass.id, user.id);
  if (existingBooking) {
    return { valid: false, reason: "You already have an active booking for this class." };
  }
  const bookedCount = await repo.countBooked(db, targetClass.id);
  return { valid: true, targetIsFull: bookedCount >= targetClass.capacity };
}
