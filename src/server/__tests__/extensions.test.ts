import { describe, expect, it, beforeEach } from "vitest";
import { bookings, memberships } from "@/db/schema";
import { eq } from "drizzle-orm";
import { callerFor, openTestDb, seedWorld, type TestDb, type World } from "./harness";

describe("extensions: waitlist promotion notices", () => {
  let db: TestDb;
  let w: World;

  beforeEach(async () => {
    db = openTestDb();
    w = await seedWorld(db);
  });

  it("does not create a notice until a watched waitlist row becomes booked", async () => {
    const first = await callerFor(db, w.member).bookings.book({ classId: w.tinyClass.id });
    const wait = await callerFor(db, w.memberB).bookings.book({ classId: w.tinyClass.id });
    expect(wait.status).toBe("waitlisted");

    const firstScan = await callerFor(db, w.memberB).extensions.syncPromotions();
    expect(firstScan.created).toBe(0);
    expect(await callerFor(db, w.memberB).extensions.myPromotionNotices()).toEqual([]);

    await callerFor(db, w.member).bookings.cancel({ bookingId: first.id });

    const secondScan = await callerFor(db, w.memberB).extensions.syncPromotions();
    expect(secondScan.created).toBe(1);

    const notices = await callerFor(db, w.memberB).extensions.myPromotionNotices();
    expect(notices).toHaveLength(1);
    expect(notices[0]?.status).toBe("pending");
    expect(notices[0]?.className).toBe("Tiny HIIT");
  });

  it("confirming a notice does not change the booking row", async () => {
    const first = await callerFor(db, w.member).bookings.book({ classId: w.tinyClass.id });
    const wait = await callerFor(db, w.memberB).bookings.book({ classId: w.tinyClass.id });
    await callerFor(db, w.memberB).extensions.syncPromotions();
    await callerFor(db, w.member).bookings.cancel({ bookingId: first.id });
    await callerFor(db, w.memberB).extensions.syncPromotions();

    const [notice] = await callerFor(db, w.memberB).extensions.myPromotionNotices();
    const before = await db.select().from(bookings).where(eq(bookings.id, wait.id)).get();
    await callerFor(db, w.memberB).extensions.confirmPromotion({ noticeId: notice.id });
    const after = await db.select().from(bookings).where(eq(bookings.id, wait.id)).get();

    expect(after?.status).toBe("booked");
    expect(after?.creditsUsed).toBe(before?.creditsUsed);
    const confirmed = await callerFor(db, w.memberB).extensions.myPromotionNotices();
    expect(confirmed[0]?.status).toBe("confirmed");
  });
});

describe("extensions: no-show log", () => {
  let db: TestDb;
  let w: World;

  beforeEach(async () => {
    db = openTestDb();
    w = await seedWorld(db);
  });

  it("records booked-but-not-checked-in after class end without changing booking status", async () => {
    const row = await db
      .insert(bookings)
      .values({
        classId: w.pastClass.id,
        userId: w.member.id,
        membershipId: w.msMember.id,
        status: "booked",
        creditsUsed: 1,
      })
      .returning()
      .get();

    const result = await callerFor(db, w.admin).extensions.recordNoShows();
    expect(result.recorded).toBe(1);

    const again = await callerFor(db, w.admin).extensions.recordNoShows();
    expect(again.recorded).toBe(0);

    const still = await db.select().from(bookings).where(eq(bookings.id, row.id)).get();
    expect(still?.status).toBe("booked");

    const summary = await callerFor(db, w.admin).extensions.noShowSummary();
    expect(summary.members).toHaveLength(1);
    expect(summary.members[0]?.noShowCount).toBe(1);
    expect(summary.members[0]?.flagged).toBe(false);
  });

  it("skips members who checked in", async () => {
    const row = await db
      .insert(bookings)
      .values({
        classId: w.pastClass.id,
        userId: w.member.id,
        membershipId: w.msMember.id,
        status: "booked",
        creditsUsed: 1,
      })
      .returning()
      .get();

    await callerFor(db, w.admin).bookings.markAttended({
      bookingId: row.id,
      source: "kiosk",
    });

    const result = await callerFor(db, w.admin).extensions.recordNoShows();
    expect(result.recorded).toBe(0);
    const summary = await callerFor(db, w.admin).extensions.noShowSummary();
    expect(summary.events).toEqual([]);
  });
});

describe("selfService: member top-up", () => {
  let db: TestDb;
  let w: World;

  beforeEach(async () => {
    db = openTestDb();
    w = await seedWorld(db);
  });

  it("adds credits through setCredits and logs a member-initiated row", async () => {
    const before = await db.select().from(memberships).where(eq(memberships.id, w.msMember.id)).get();
    const result = await callerFor(db, w.member).selfService.topUp({ credits: 5 });
    expect(result.ok).toBe(true);
    expect(result.source).toBe("member-initiated");
    expect(result.balanceAfter).toBe((before?.creditsRemaining ?? 0) + 5);

    const after = await db.select().from(memberships).where(eq(memberships.id, w.msMember.id)).get();
    expect(after?.creditsRemaining).toBe((before?.creditsRemaining ?? 0) + 5);

    const history = await callerFor(db, w.member).selfService.history();
    expect(history).toHaveLength(1);
    expect(history[0]?.creditsAdded).toBe(5);
  });

  it("rejects unlimited memberships", async () => {
    await expect(callerFor(db, w.memberC).selfService.topUp({ credits: 5 })).rejects.toThrow(
      "Unlimited plans do not need a top-up.",
    );
    const ms = await db.select().from(memberships).where(eq(memberships.id, w.msUnlimited.id)).get();
    expect(ms?.creditsRemaining).toBe(999);
  });
});
