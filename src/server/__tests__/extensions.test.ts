import { describe, expect, it, beforeEach } from "vitest";
import { bookings } from "@/db/schema";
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
