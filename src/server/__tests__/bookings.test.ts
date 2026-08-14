import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { bookings, memberships } from "@/db/schema";
import { callerFor, openTestDb, seedWorld, type TestDb, type World } from "./harness";

let db: TestDb;
let w: World;

beforeAll(() => {
  db = openTestDb();
});

beforeEach(async () => {
  w = await seedWorld(db);
});

describe("bookings.book", () => {
  it("books a future class and deducts credits", async () => {
    const created = await callerFor(db, w.member).bookings.book({ classId: w.openClass.id });
    expect(created.status).toBe("booked");
    expect(created.creditsUsed).toBe(1);
    const ms = await db.select().from(memberships).where(eq(memberships.id, w.msMember.id)).get();
    expect(ms?.creditsRemaining).toBe(4);
  });

  it("waitlists when full and does not deduct", async () => {
    await callerFor(db, w.member).bookings.book({ classId: w.tinyClass.id });
    const wait = await callerFor(db, w.memberB).bookings.book({ classId: w.tinyClass.id });
    expect(wait.status).toBe("waitlisted");
    expect(wait.creditsUsed).toBe(0);
    const ms = await db.select().from(memberships).where(eq(memberships.id, w.msB.id)).get();
    expect(ms?.creditsRemaining).toBe(5);
  });

  it("rejects missing, cancelled, started, duplicate, no-membership, and low credits", async () => {
    const asMember = callerFor(db, w.member);
    await expect(asMember.bookings.book({ classId: 999999 })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Class not found.",
    });
    await expect(asMember.bookings.book({ classId: w.cancelledClass.id })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "This class has been cancelled.",
    });
    await expect(asMember.bookings.book({ classId: w.pastClass.id })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "This class has already started.",
    });
    await asMember.bookings.book({ classId: w.openClass.id });
    await expect(asMember.bookings.book({ classId: w.openClass.id })).rejects.toMatchObject({
      code: "CONFLICT",
      message: "You are already on the list for this class.",
    });

    await expect(
      callerFor(db, w.trainer).bookings.book({ classId: w.openClass.id }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "An active membership is required to book classes.",
    });

    await db.update(memberships).set({ creditsRemaining: 0 }).where(eq(memberships.id, w.msMember.id));
    // member already booked openClass; use yogaA
    await expect(asMember.bookings.book({ classId: w.yogaA.id })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Not enough class credits remaining.",
    });
  });

  it("zero credits cannot waitlist a full class", async () => {
    await callerFor(db, w.member).bookings.book({ classId: w.tinyClass.id });
    await db.update(memberships).set({ creditsRemaining: 0 }).where(eq(memberships.id, w.msB.id));
    await expect(
      callerFor(db, w.memberB).bookings.book({ classId: w.tinyClass.id }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Not enough class credits remaining.",
    });
  });

  it("unlimited (>=999) waitlists without decrementing", async () => {
    await callerFor(db, w.member).bookings.book({ classId: w.tinyClass.id });
    const wait = await callerFor(db, w.memberC).bookings.book({ classId: w.tinyClass.id });
    expect(wait.status).toBe("waitlisted");
    const ms = await db.select().from(memberships).where(eq(memberships.id, w.msUnlimited.id)).get();
    expect(ms?.creditsRemaining).toBe(999);
  });

  it("requires sign-in", async () => {
    await expect(callerFor(db, null).bookings.book({ classId: w.openClass.id })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "Sign in required.",
    });
  });
});

describe("bookings.cancel and waitlist promotion", () => {
  it("refunds when >=12h and not unlimited", async () => {
    const booked = await callerFor(db, w.member).bookings.book({ classId: w.openClass.id });
    const result = await callerFor(db, w.member).bookings.cancel({ bookingId: booked.id });
    expect(result).toEqual({ ok: true, refunded: true });
    const ms = await db.select().from(memberships).where(eq(memberships.id, w.msMember.id)).get();
    expect(ms?.creditsRemaining).toBe(5);
  });

  it("does not refund inside 12h but still frees the spot", async () => {
    const booked = await callerFor(db, w.member).bookings.book({ classId: w.soonClass.id });
    const result = await callerFor(db, w.member).bookings.cancel({ bookingId: booked.id });
    expect(result.refunded).toBe(false);
    const ms = await db.select().from(memberships).where(eq(memberships.id, w.msMember.id)).get();
    expect(ms?.creditsRemaining).toBe(4);
  });

  it("promotes FIFO waitlist and floors credits at 0", async () => {
    const first = await callerFor(db, w.member).bookings.book({ classId: w.tinyClass.id });
    const wait = await callerFor(db, w.memberB).bookings.book({ classId: w.tinyClass.id });
    expect(wait.status).toBe("waitlisted");
    await db.update(memberships).set({ creditsRemaining: 0 }).where(eq(memberships.id, w.msB.id));
    await callerFor(db, w.member).bookings.cancel({ bookingId: first.id });
    const promoted = await db.select().from(bookings).where(eq(bookings.id, wait.id)).get();
    expect(promoted?.status).toBe("booked");
    expect(promoted?.creditsUsed).toBe(2);
    const ms = await db.select().from(memberships).where(eq(memberships.id, w.msB.id)).get();
    expect(ms?.creditsRemaining).toBe(0);
  });

  it("cancelling waitlist does not refund or promote", async () => {
    await callerFor(db, w.member).bookings.book({ classId: w.tinyClass.id });
    const wait = await callerFor(db, w.memberB).bookings.book({ classId: w.tinyClass.id });
    const result = await callerFor(db, w.memberB).bookings.cancel({ bookingId: wait.id });
    expect(result.refunded).toBe(false);
    const remaining = await callerFor(db, w.admin).bookings.rosterFor({ classId: w.tinyClass.id });
    expect(remaining.filter((r) => r.status === "booked")).toHaveLength(1);
    expect(remaining.filter((r) => r.status === "waitlisted")).toHaveLength(0);
  });

  it("staff can cancel another member; strangers cannot", async () => {
    const booked = await callerFor(db, w.member).bookings.book({ classId: w.openClass.id });
    await expect(
      callerFor(db, w.memberB).bookings.cancel({ bookingId: booked.id }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "You cannot cancel this booking.",
    });
    const result = await callerFor(db, w.admin).bookings.cancel({ bookingId: booked.id });
    expect(result.ok).toBe(true);
  });

  it("rejects missing and already-cancelled bookings", async () => {
    await expect(callerFor(db, w.member).bookings.cancel({ bookingId: 999999 })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Booking not found.",
    });
    const booked = await callerFor(db, w.member).bookings.book({ classId: w.openClass.id });
    await callerFor(db, w.member).bookings.cancel({ bookingId: booked.id });
    await expect(callerFor(db, w.member).bookings.cancel({ bookingId: booked.id })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "This booking is no longer active.",
    });
  });
});

describe("bookings queries, check-in, waitlist position", () => {
  it("mine hides past by default", async () => {
    await callerFor(db, w.member).bookings.book({ classId: w.openClass.id });
    await db.insert(bookings).values({
      classId: w.pastClass.id,
      userId: w.member.id,
      membershipId: w.msMember.id,
      status: "attended",
      creditsUsed: 1,
    });
    const upcoming = await callerFor(db, w.member).bookings.mine({});
    expect(upcoming.every((r) => r.classId === w.openClass.id)).toBe(true);
    const all = await callerFor(db, w.member).bookings.mine({ includePast: true });
    expect(all.length).toBeGreaterThanOrEqual(2);
  });

  it("waitlisted position is 1-based FIFO; same-second joins all count as 1", async () => {
    await callerFor(db, w.member).bookings.book({ classId: w.tinyClass.id });
    const waitB = await callerFor(db, w.memberB).bookings.book({ classId: w.tinyClass.id });
    const waitC = await callerFor(db, w.memberC).bookings.book({ classId: w.tinyClass.id });
    await db
      .update(bookings)
      .set({ bookedAt: "2026-01-01T00:00:00.000Z" })
      .where(eq(bookings.id, waitB.id));
    await db
      .update(bookings)
      .set({ bookedAt: "2026-01-01T00:00:01.000Z" })
      .where(eq(bookings.id, waitC.id));
    const b = await callerFor(db, w.memberB).bookings.waitlisted();
    const c = await callerFor(db, w.memberC).bookings.waitlisted();
    expect(b[0]?.position).toBe(1);
    expect(c[0]?.position).toBe(2);
  });

  it("markAttended only accepts booked rows and writes a checkin", async () => {
    const booked = await callerFor(db, w.member).bookings.book({ classId: w.openClass.id });
    await expect(
      callerFor(db, w.member).bookings.markAttended({ bookingId: booked.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "Staff only." });
    expect(
      await callerFor(db, w.trainer).bookings.markAttended({
        bookingId: booked.id,
        source: "kiosk",
      }),
    ).toEqual({ ok: true });
    await expect(
      callerFor(db, w.trainer).bookings.markAttended({ bookingId: booked.id }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Only confirmed bookings can be checked in.",
    });
    const counts = await callerFor(db, w.admin).bookings.checkinCountFor({
      classId: w.openClass.id,
    });
    expect(counts.count).toBe(1);
  });

  it("upcomingForMember only returns booked classes in the window", async () => {
    await callerFor(db, w.member).bookings.book({ classId: w.soonClass.id });
    await callerFor(db, w.member).bookings.book({ classId: w.openClass.id });
    const soon = await callerFor(db, w.admin).bookings.upcomingForMember({
      userId: w.member.id,
      hoursAhead: 3,
    });
    expect(soon.map((r) => r.classId)).toEqual([w.soonClass.id]);
  });
});
