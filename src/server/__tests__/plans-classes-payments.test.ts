import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { bookings, classes, memberships, payments } from "@/db/schema";
import { callerFor, openTestDb, seedWorld, type TestDb, type World } from "./harness";

let db: TestDb;
let w: World;

beforeAll(() => {
  db = openTestDb();
});

beforeEach(async () => {
  w = await seedWorld(db);
});

describe("plans", () => {
  it("list hides inactive unless asked", async () => {
    const active = await callerFor(db, null).plans.list({});
    expect(active.some((p) => p.name === "Legacy")).toBe(false);
    const all = await callerFor(db, null).plans.list({ includeInactive: true });
    expect(all.some((p) => p.name === "Legacy")).toBe(true);
  });

  it("subscribe inserts another active membership and a paid payment", async () => {
    const ms = await callerFor(db, w.member).plans.subscribe({ planId: w.dropIn.id, method: "upi" });
    expect(ms.status).toBe("active");
    expect(ms.creditsRemaining).toBe(10);
    const pay = await db.select().from(payments).where(eq(payments.membershipId, ms.id)).get();
    expect(pay?.status).toBe("paid");
    expect(pay?.method).toBe("upi");
    expect(pay?.reference).toMatch(/^PAY-/);
  });

  it("subscribe rejects missing and inactive plans", async () => {
    await expect(
      callerFor(db, w.member).plans.subscribe({ planId: 999 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "Plan not found." });
    await expect(
      callerFor(db, w.member).plans.subscribe({ planId: w.inactivePlan.id }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "This plan is no longer available.",
    });
  });

  it("create and setActive are admin-only; missing setActive returns undefined", async () => {
    await expect(
      callerFor(db, w.member).plans.create({
        name: "X",
        priceCents: 1,
        durationDays: 1,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "Admins only." });
    const created = await callerFor(db, w.admin).plans.create({
      name: "X",
      priceCents: 1,
      durationDays: 1,
      classCredits: 3,
    });
    expect(created.classCredits).toBe(3);
    const missing = await callerFor(db, w.admin).plans.setActive({ id: 999999, active: false });
    expect(missing).toBeUndefined();
  });
});

describe("payments", () => {
  it("mine / all / markPaid / refund preserve current rules", async () => {
    const ms = await callerFor(db, w.member).plans.subscribe({ planId: w.dropIn.id });
    const mine = await callerFor(db, w.member).payments.mine();
    expect(mine[0]?.planName).toBe("Drop-in");
    const all = await callerFor(db, w.admin).payments.all({});
    expect(all.length).toBeGreaterThan(0);

    const pay = await db.select().from(payments).where(eq(payments.membershipId, ms.id)).get();
    const paidAgain = await callerFor(db, w.admin).payments.markPaid({ id: pay!.id });
    expect(paidAgain.status).toBe("paid");

    const refunded = await callerFor(db, w.admin).payments.refund({ id: pay!.id });
    expect(refunded.status).toBe("refunded");
    const membership = await db.select().from(memberships).where(eq(memberships.id, ms.id)).get();
    expect(membership?.status).toBe("cancelled");

    await expect(callerFor(db, w.admin).payments.markPaid({ id: pay!.id })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Refunded payments cannot be marked paid.",
    });
    await expect(callerFor(db, w.admin).payments.refund({ id: pay!.id })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Only paid payments can be refunded.",
    });
    await expect(callerFor(db, w.admin).payments.refund({ id: 999 })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Payment not found.",
    });
  });
});

describe("classes", () => {
  it("list computes spots from member booked rows only", async () => {
    await callerFor(db, w.member).bookings.book({ classId: w.tinyClass.id });
    await callerFor(db, w.memberB).corporateBookings.book({ classId: w.tinyClass.id });
    const rows = await callerFor(db, null).classes.list({ from: new Date().toISOString() });
    const tiny = rows.find((r) => r.id === w.tinyClass.id);
    expect(tiny?.full).toBe(true);
    expect(tiny?.spotsLeft).toBe(0);
    expect(tiny?.booked).toBe(1);
  });

  it("byId is public and includes emails; missing 404s", async () => {
    await callerFor(db, w.member).bookings.book({ classId: w.openClass.id });
    const row = await callerFor(db, null).classes.byId({ id: w.openClass.id });
    expect(row.roster[0]?.memberEmail).toBe("member@test.local");
    await expect(callerFor(db, null).classes.byId({ id: 999 })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Class not found.",
    });
  });

  it("create/update/cancel rules", async () => {
    const created = await callerFor(db, w.trainer).classes.create({
      name: "New",
      room: "C",
      capacity: 4,
      startsAt: w.hours.isoHoursFromNow(10),
    });
    expect(created.creditCost).toBe(1);
    const updated = await callerFor(db, w.admin).classes.update({
      id: created.id,
      capacity: 2,
    });
    expect(updated.capacity).toBe(2);
    await expect(callerFor(db, w.admin).classes.update({ id: 999, name: "x" })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Class not found.",
    });

    await callerFor(db, w.member).bookings.book({ classId: w.openClass.id });
    await callerFor(db, w.memberB).bookings.book({ classId: w.tinyClass.id });
    await callerFor(db, w.memberC).bookings.book({ classId: w.tinyClass.id });
    const cancelled = await callerFor(db, w.admin).classes.cancel({ id: w.tinyClass.id });
    expect(cancelled.cancelled).toBe(true);
    const roster = await db.select().from(bookings).where(eq(bookings.classId, w.tinyClass.id));
    expect(roster.find((b) => b.userId === w.memberB.id)?.status).toBe("cancelled");
    expect(roster.find((b) => b.userId === w.memberC.id)?.status).toBe("waitlisted");
    const ms = await db.select().from(memberships).where(eq(memberships.id, w.msB.id)).get();
    expect(ms?.creditsRemaining).toBe(3);

    await expect(callerFor(db, w.trainer).classes.cancel({ id: w.openClass.id })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Admins only.",
    });
    await expect(callerFor(db, w.admin).classes.cancel({ id: 999 })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Class not found.",
    });
  });
});
