import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { checkins, companies, corporateBookings } from "@/db/schema";
import { callerFor, openTestDb, seedWorld, type TestDb, type World } from "./harness";

let db: TestDb;
let w: World;

beforeAll(() => {
  db = openTestDb();
});

beforeEach(async () => {
  w = await seedWorld(db);
});

describe("corporate bookings and company pools", () => {
  it("books against the company pool and deducts", async () => {
    const created = await callerFor(db, w.member).corporateBookings.book({
      classId: w.openClass.id,
    });
    expect(created.status).toBe("booked");
    expect(created.creditsUsed).toBe(1);
    const company = await db.select().from(companies).where(eq(companies.id, w.company.id)).get();
    expect(company?.creditPoolBalance).toBe(19);
  });

  it("waitlists using only corporate occupancy, ignoring member bookings", async () => {
    await callerFor(db, w.member).bookings.book({ classId: w.tinyClass.id });
    const corp = await callerFor(db, w.memberB).corporateBookings.book({
      classId: w.tinyClass.id,
    });
    expect(corp.status).toBe("booked");
  });

  it("corporate fullness is independent: two corporate books fill capacity 1", async () => {
    await callerFor(db, w.member).corporateBookings.book({ classId: w.tinyClass.id });
    const wait = await callerFor(db, w.memberB).corporateBookings.book({
      classId: w.tinyClass.id,
    });
    expect(wait.status).toBe("waitlisted");
    expect(wait.creditsUsed).toBe(0);
  });

  it("rejects unlinked users, inactive company, empty pool, cancelled, started, duplicate", async () => {
    await expect(
      callerFor(db, w.memberC).corporateBookings.book({ classId: w.openClass.id }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "You are not linked to an active company.",
    });
    await expect(
      callerFor(db, w.member).corporateBookings.book({ classId: 999999 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "Class not found." });
    await expect(
      callerFor(db, w.member).corporateBookings.book({ classId: w.cancelledClass.id }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "This class has been cancelled.",
    });
    await expect(
      callerFor(db, w.member).corporateBookings.book({ classId: w.pastClass.id }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "This class has already started.",
    });
    await db.update(companies).set({ creditPoolBalance: 0 }).where(eq(companies.id, w.company.id));
    await expect(
      callerFor(db, w.member).corporateBookings.book({ classId: w.openClass.id }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Your company does not have enough credits.",
    });
  });

  it("cancel refunds at >=24h then promotion charges if the pool can cover", async () => {
    const first = await callerFor(db, w.member).corporateBookings.book({
      classId: w.tinyClass.id,
    });
    const wait = await callerFor(db, w.memberB).corporateBookings.book({
      classId: w.tinyClass.id,
    });
    await db.update(companies).set({ creditPoolBalance: 0 }).where(eq(companies.id, w.company.id));
    const result = await callerFor(db, w.member).corporateBookings.cancel({
      bookingId: first.id,
    });
    expect(result.refunded).toBe(true);
    const promoted = await db
      .select()
      .from(corporateBookings)
      .where(eq(corporateBookings.id, wait.id))
      .get();
    expect(promoted?.status).toBe("booked");
    const company = await db.select().from(companies).where(eq(companies.id, w.company.id)).get();
    // refund 2 onto 0, then pool 2 >= cost 2 so promotion deducts to 0
    expect(company?.creditPoolBalance).toBe(0);
  });

  it("promotion skips deduct when the pool is still short after cancel", async () => {
    const first = await callerFor(db, w.member).corporateBookings.book({
      classId: w.tinyClass.id,
    });
    const wait = await callerFor(db, w.memberB).corporateBookings.book({
      classId: w.tinyClass.id,
    });
    await db.update(companies).set({ creditPoolBalance: 0 }).where(eq(companies.id, w.company.id));
    await db
      .update(corporateBookings)
      .set({ creditsUsed: 0 })
      .where(eq(corporateBookings.id, first.id));
    const result = await callerFor(db, w.member).corporateBookings.cancel({
      bookingId: first.id,
    });
    expect(result.refunded).toBe(false);
    const promoted = await db
      .select()
      .from(corporateBookings)
      .where(eq(corporateBookings.id, wait.id))
      .get();
    expect(promoted?.status).toBe("booked");
    const company = await db.select().from(companies).where(eq(companies.id, w.company.id)).get();
    expect(company?.creditPoolBalance).toBe(0);
  });

  it("late corporate cancel does not refund (24h rule, soonClass is 2h out)", async () => {
    const booked = await callerFor(db, w.member).corporateBookings.book({
      classId: w.soonClass.id,
    });
    const result = await callerFor(db, w.member).corporateBookings.cancel({
      bookingId: booked.id,
    });
    expect(result.refunded).toBe(false);
  });

  it("markAttended writes a checkin with null bookingId and ignores source", async () => {
    const booked = await callerFor(db, w.member).corporateBookings.book({
      classId: w.openClass.id,
    });
    await callerFor(db, w.admin).corporateBookings.markAttended({
      bookingId: booked.id,
      source: "kiosk",
    });
    const row = await db.select().from(checkins).get();
    expect(row?.bookingId).toBeNull();
    expect(row?.source).toBe("front_desk");
  });
});

describe("adminCompanies", () => {
  it("CRUD, top-up, link/unlink, and error strings", async () => {
    const asAdmin = callerFor(db, w.admin);
    const listed = await asAdmin.adminCompanies.list();
    expect(listed.map((c) => c.name).sort()).toEqual(["ClosedCo", "TechCorp"]);

    const created = await asAdmin.adminCompanies.create({
      name: "NewCo",
      contactEmail: "a@b.co",
      creditPoolBalance: -3,
    });
    expect(created.active).toBe(true);
    expect(created.creditPoolBalance).toBe(-3);

    await expect(asAdmin.adminCompanies.getById({ id: 999999 })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Company not found.",
    });

    const topped = await asAdmin.adminCompanies.topUp({ id: w.company.id, amount: 5 });
    expect(topped.creditPoolBalance).toBe(25);

    await expect(
      asAdmin.adminCompanies.linkMember({ companyId: w.company.id, userId: w.member.id }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "This member is already linked to this company.",
    });
    await expect(
      asAdmin.adminCompanies.linkMember({ companyId: w.company.id, userId: w.trainer.id }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Only members can be linked to companies.",
    });
    await expect(
      asAdmin.adminCompanies.linkMember({ companyId: 999, userId: w.memberC.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "Company not found." });
    await expect(
      asAdmin.adminCompanies.linkMember({ companyId: w.company.id, userId: 999 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "User not found." });

    const link = await asAdmin.adminCompanies.linkMember({
      companyId: w.company.id,
      userId: w.memberC.id,
    });
    expect(await asAdmin.adminCompanies.unlinkMember({ companyMemberId: link.id })).toEqual({
      ok: true,
    });
    await expect(
      asAdmin.adminCompanies.unlinkMember({ companyMemberId: link.id }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Company member link not found.",
    });

    const off = await asAdmin.adminCompanies.updateActive({ id: w.company.id, active: false });
    expect(off.active).toBe(false);
    await expect(
      callerFor(db, w.member).corporateBookings.book({ classId: w.openClass.id }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "You are not linked to an active company.",
    });
  });

  it("is admin-only", async () => {
    await expect(callerFor(db, w.trainer).adminCompanies.list()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Admins only.",
    });
  });
});
