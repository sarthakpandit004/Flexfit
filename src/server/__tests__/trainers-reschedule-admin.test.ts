import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { bookings, memberships, notifications, payments } from "@/db/schema";
import { callerFor, openTestDb, seedWorld, type TestDb, type World } from "./harness";

let db: TestDb;
let w: World;

beforeAll(() => {
  db = openTestDb();
});

beforeEach(async () => {
  w = await seedWorld(db);
});

describe("trainers", () => {
  it("blocks non-trainers with Only trainers can access this", async () => {
    await expect(callerFor(db, w.admin).trainers.upcomingClasses()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Only trainers can access this.",
    });
    await expect(callerFor(db, w.member).trainers.availability()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Only trainers can access this.",
    });
  });

  it("lists upcoming uncancelled classes for the trainer", async () => {
    const rows = await callerFor(db, w.trainer).trainers.upcomingClasses();
    expect(rows.some((r) => r.id === w.openClass.id)).toBe(true);
    expect(rows.some((r) => r.id === w.pastClass.id)).toBe(false);
    expect(rows.some((r) => r.id === w.cancelledClass.id)).toBe(false);
  });

  it("upserts and removes availability; missing remove still succeeds", async () => {
    const asTrainer = callerFor(db, w.trainer);
    const first = await asTrainer.trainers.setAvailability({
      dayOfWeek: 2,
      startTime: "09:00",
      endTime: "17:00",
    });
    const second = await asTrainer.trainers.setAvailability({
      dayOfWeek: 2,
      startTime: "10:00",
      endTime: "16:00",
    });
    expect(second.id).toBe(first.id);
    expect(second.startTime).toBe("10:00");
    expect(await asTrainer.trainers.removeAvailability({ dayOfWeek: 2 })).toEqual({
      success: true,
    });
    expect(await asTrainer.trainers.removeAvailability({ dayOfWeek: 2 })).toEqual({
      success: true,
    });
  });

  it("checkAvailability is staff-only and reports missing day / overlap", async () => {
    await expect(
      callerFor(db, w.member).trainers.checkAvailability({
        trainerId: w.trainer.id,
        startsAt: w.openClass.startsAt,
        durationMin: 60,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "Staff only." });

    const none = await callerFor(db, w.admin).trainers.checkAvailability({
      trainerId: w.trainer.id,
      startsAt: "2099-01-03T12:00:00.000Z", // Sunday UTC
      durationMin: 60,
    });
    expect(none.available).toBe(false);
    expect(none.reason).toBe("No availability set for this day");
  });
});

describe("reschedules", () => {
  it("moves a booking to a same-name class without extra charge", async () => {
    const from = await callerFor(db, w.member).bookings.book({ classId: w.yogaA.id });
    const result = await callerFor(db, w.member).reschedules.reschedule({
      fromBookingId: from.id,
      toClassId: w.yogaB.id,
    });
    expect(result.ok).toBe(true);
    expect(result.newStatus).toBe("booked");
    expect(result.newBooking.creditsUsed).toBe(1);
    const old = await db.select().from(bookings).where(eq(bookings.id, from.id)).get();
    expect(old?.status).toBe("cancelled");
    const ms = await db.select().from(memberships).where(eq(memberships.id, w.msMember.id)).get();
    expect(ms?.creditsRemaining).toBe(4);
  });

  it("does not promote waitlist on the vacated class", async () => {
    const from = await callerFor(db, w.member).bookings.book({ classId: w.yogaA.id });
    await callerFor(db, w.memberB).bookings.book({ classId: w.yogaA.id });
    const wait = await callerFor(db, w.memberC).bookings.book({ classId: w.yogaA.id });
    expect(wait.status).toBe("waitlisted");
    await callerFor(db, w.member).reschedules.reschedule({
      fromBookingId: from.id,
      toClassId: w.yogaB.id,
    });
    const still = await db.select().from(bookings).where(eq(bookings.id, wait.id)).get();
    expect(still?.status).toBe("waitlisted");
  });

  it("rejects wrong owner, inactive, different name, same class, started, cancelled, duplicate", async () => {
    const from = await callerFor(db, w.member).bookings.book({ classId: w.yogaA.id });
    await expect(
      callerFor(db, w.memberB).reschedules.reschedule({
        fromBookingId: from.id,
        toClassId: w.yogaB.id,
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "You cannot reschedule this booking.",
    });
    await expect(
      callerFor(db, w.member).reschedules.reschedule({
        fromBookingId: from.id,
        toClassId: w.openClass.id,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "You can only reschedule to a class with the same name.",
    });
    await expect(
      callerFor(db, w.member).reschedules.reschedule({
        fromBookingId: from.id,
        toClassId: w.yogaA.id,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "You are already booked for this class.",
    });
    await expect(
      callerFor(db, w.member).reschedules.reschedule({
        fromBookingId: 999,
        toClassId: w.yogaB.id,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "Booking not found." });
    await expect(
      callerFor(db, w.member).reschedules.reschedule({
        fromBookingId: from.id,
        toClassId: 999,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "Target class not found." });
  });

  it("validateReschedule returns reasons instead of throwing", async () => {
    const from = await callerFor(db, w.member).bookings.book({ classId: w.yogaA.id });
    const ok = await callerFor(db, w.member).reschedules.validateReschedule({
      fromBookingId: from.id,
      toClassId: w.yogaB.id,
    });
    expect(ok).toEqual({ valid: true, targetIsFull: false });
    const bad = await callerFor(db, w.member).reschedules.validateReschedule({
      fromBookingId: from.id,
      toClassId: w.openClass.id,
    });
    expect(bad).toEqual({
      valid: false,
      reason: "You can only reschedule to a class with the same name.",
    });
  });

  it("waitlisted target copies creditsUsed", async () => {
    await callerFor(db, w.memberB).bookings.book({ classId: w.yogaB.id });
    await callerFor(db, w.memberC).bookings.book({ classId: w.yogaB.id });
    const from = await callerFor(db, w.member).bookings.book({ classId: w.yogaA.id });
    const result = await callerFor(db, w.member).reschedules.reschedule({
      fromBookingId: from.id,
      toClassId: w.yogaB.id,
    });
    expect(result.newStatus).toBe("waitlisted");
    expect(result.newBooking.creditsUsed).toBe(1);
  });
});

describe("notifications", () => {
  it("broadcasts to every member including inactive, then mark-all-read", async () => {
    const result = await callerFor(db, w.admin).notifications.broadcast({
      title: "Hi",
      message: "There",
    });
    expect(result.ok).toBe(true);
    expect(result.count).toBe(4);
    const unread = await callerFor(db, w.inactive).notifications.unreadCount();
    expect(unread).toBe(1);
    expect(await callerFor(db, w.inactive).notifications.markAllAsRead()).toEqual({ ok: true });
    expect(await callerFor(db, w.inactive).notifications.unreadCount()).toBe(0);
    const listed = await callerFor(db, w.member).notifications.list({});
    expect(listed[0]?.type).toBe("announcement");
  });
});

describe("admin reports", () => {
  it("stats count paid revenue only and members of role member", async () => {
    await callerFor(db, w.member).plans.subscribe({ planId: w.dropIn.id, method: "card" });
    const stats = await callerFor(db, w.admin).admin.stats();
    expect(stats.totalMembers).toBe(4);
    expect(stats.revenueCents).toBe(10000);
    expect(stats.pendingPayments).toBe(0);
  });

  it("revenueByMonth / method / refundCount / expiring", async () => {
    const ms = await callerFor(db, w.member).plans.subscribe({ planId: w.dropIn.id });
    const pay = await db.select().from(payments).where(eq(payments.membershipId, ms.id)).get();
    const months = await callerFor(db, w.admin).admin.revenueByMonth();
    expect(months[0]?.totalCents).toBe(10000);
    const methods = await callerFor(db, w.admin).admin.revenueByMethod();
    expect(methods[0]?.method).toBe("card");
    expect(await callerFor(db, w.admin).admin.refundCount()).toEqual({ count: 0 });
    await callerFor(db, w.admin).payments.refund({ id: pay!.id });
    expect(await callerFor(db, w.admin).admin.refundCount()).toEqual({ count: 1 });
    expect(await callerFor(db, w.admin).admin.revenueByMonth()).toEqual([]);
    const expiring = await callerFor(db, w.admin).admin.expiringMemberships();
    expect(Array.isArray(expiring)).toBe(true);
  });

  it("classUtilisation booked subquery does not qualify class id (always 0 unless booking.id equals classId)", async () => {
    await callerFor(db, w.member).bookings.book({ classId: w.openClass.id });
    const rows = await callerFor(db, w.admin).admin.classUtilisation({ limit: 50 });
    const open = rows.find((r) => r.id === w.openClass.id);
    expect(open).toBeDefined();
    // Current SQL is `where "class_id" = "id"` inside the bookings subquery,
    // so it counts rows whose booking id equals their class id — not occupancy.
    expect(open?.booked).toBe(0);
    expect(open?.utilisation).toBe(0);
  });

  it("checkinsPerDay / topTrainers / noShowList against empty-ish fixtures", async () => {
    const booked = await callerFor(db, w.member).bookings.book({ classId: w.openClass.id });
    await callerFor(db, w.admin).bookings.markAttended({ bookingId: booked.id, source: "app" });
    const days = await callerFor(db, w.admin).admin.checkinsPerDay();
    expect(days[0]?.count).toBeGreaterThanOrEqual(1);
    const trainers = await callerFor(db, w.admin).admin.topTrainers();
    expect(trainers[0]?.attendedCount).toBe(1);
    expect(await callerFor(db, w.admin).admin.noShowList()).toEqual([]);
  });

  it("admin routes reject trainers", async () => {
    await expect(callerFor(db, w.trainer).admin.stats()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Admins only.",
    });
  });
});
