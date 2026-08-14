import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { appRouter } from "@/server/routers/_app";
import { hashPassword } from "@/lib/password";
import * as schema from "@/db/schema";
import {
  users,
  membershipPlans,
  memberships,
  classes,
  trainerAvailability,
  companies,
  companyMembers,
  reschedules,
  corporateBookings,
  notifications,
  waitlistWatches,
  waitlistPromotionNotices,
  noShowLog,
  memberTopups,
  sessions,
  checkins,
  bookings,
  payments,
  type User,
} from "@/db/schema";
import type { Context } from "@/server/trpc";

const TEST_DB = path.resolve(process.cwd(), "flexfit.test.db");

export type TestDb = ReturnType<typeof drizzle>;

let schemaReady = false;

export function ensureTestSchema() {
  if (schemaReady && fs.existsSync(TEST_DB)) return;
  for (const extra of ["", "-wal", "-shm", "-journal"]) {
    fs.rmSync(TEST_DB + extra, { force: true });
  }
  execSync("pnpm exec drizzle-kit push --force --config=drizzle.test.config.ts", {
    stdio: "pipe",
  });
  schemaReady = true;
}

export function openTestDb(): TestDb {
  ensureTestSchema();
  const client = createClient({ url: `file:${TEST_DB}` });
  return drizzle(client, { schema });
}

export function callerFor(db: TestDb, user: User | null, token: string | undefined = user ? "test-token" : undefined) {
  const ctx: Context = { db: db as Context["db"], user, token };
  return appRouter.createCaller(ctx);
}

function isoHoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * 36e5).toISOString();
}

function todayPlus(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function wipe(db: TestDb) {
  await db.delete(waitlistPromotionNotices);
  await db.delete(waitlistWatches);
  await db.delete(noShowLog);
  await db.delete(memberTopups);
  await db.delete(reschedules);
  await db.delete(corporateBookings);
  await db.delete(companyMembers);
  await db.delete(companies);
  await db.delete(notifications);
  await db.delete(sessions);
  await db.delete(checkins);
  await db.delete(bookings);
  await db.delete(payments);
  await db.delete(memberships);
  await db.delete(classes);
  await db.delete(membershipPlans);
  await db.delete(trainerAvailability);
  await db.delete(users);
}

export async function seedWorld(db: TestDb) {
  await wipe(db);

  const password = {
    admin: hashPassword("admin123"),
    trainer: hashPassword("trainer123"),
    member: hashPassword("member123"),
  };

  const [admin, trainer, member, memberB, memberC, inactive, otherRole] = await db
    .insert(users)
    .values([
      { email: "admin@test.local", passwordHash: password.admin, name: "Admin", role: "admin", active: true },
      { email: "trainer@test.local", passwordHash: password.trainer, name: "Trainer", role: "trainer", active: true },
      { email: "member@test.local", passwordHash: password.member, name: "Member One", phone: "900001", role: "member", active: true },
      { email: "memberb@test.local", passwordHash: password.member, name: "Member Two", phone: "900002", role: "member", active: true },
      { email: "memberc@test.local", passwordHash: password.member, name: "Member Three", phone: "900003", role: "member", active: true },
      { email: "inactive@test.local", passwordHash: password.member, name: "Inactive", role: "member", active: false },
      { email: "stafflook@test.local", passwordHash: password.trainer, name: "Not A Member", phone: "900009", role: "trainer", active: true },
    ])
    .returning();

  const [dropIn, unlimited, inactivePlan, zeroPlan] = await db
    .insert(membershipPlans)
    .values([
      { name: "Drop-in", priceCents: 10000, durationDays: 90, classCredits: 10, active: true },
      { name: "Unlimited", priceCents: 20000, durationDays: 30, classCredits: 999, active: true },
      { name: "Legacy", priceCents: 1, durationDays: 30, classCredits: 5, active: false },
      { name: "Zero", priceCents: 0, durationDays: 30, classCredits: 0, active: true },
    ])
    .returning();

  const [msMember, msB, msUnlimited, msZero, msExpired] = await db
    .insert(memberships)
    .values([
      {
        userId: member.id,
        planId: dropIn.id,
        startDate: todayPlus(-10),
        endDate: todayPlus(80),
        creditsRemaining: 5,
        status: "active",
      },
      {
        userId: memberB.id,
        planId: dropIn.id,
        startDate: todayPlus(-10),
        endDate: todayPlus(80),
        creditsRemaining: 5,
        status: "active",
      },
      {
        userId: memberC.id,
        planId: unlimited.id,
        startDate: todayPlus(-1),
        endDate: todayPlus(20),
        creditsRemaining: 999,
        status: "active",
      },
      {
        userId: inactive.id,
        planId: zeroPlan.id,
        startDate: todayPlus(-1),
        endDate: todayPlus(20),
        creditsRemaining: 0,
        status: "active",
      },
      {
        userId: member.id,
        planId: dropIn.id,
        startDate: todayPlus(-100),
        endDate: todayPlus(-1),
        creditsRemaining: 8,
        status: "active",
      },
    ])
    .returning();

  const [openClass, tinyClass, pastClass, cancelledClass, soonClass, yogaA, yogaB] = await db
    .insert(classes)
    .values([
      {
        name: "Open Yoga",
        room: "A",
        capacity: 10,
        startsAt: isoHoursFromNow(48),
        durationMin: 60,
        creditCost: 1,
        trainerId: trainer.id,
        cancelled: false,
      },
      {
        name: "Tiny HIIT",
        room: "B",
        capacity: 1,
        startsAt: isoHoursFromNow(48),
        durationMin: 45,
        creditCost: 2,
        trainerId: trainer.id,
        cancelled: false,
      },
      {
        name: "Past Spin",
        room: "Spin",
        capacity: 8,
        startsAt: isoHoursFromNow(-3),
        durationMin: 45,
        creditCost: 1,
        trainerId: trainer.id,
        cancelled: false,
      },
      {
        name: "Cancelled Box",
        room: "B",
        capacity: 8,
        startsAt: isoHoursFromNow(48),
        durationMin: 60,
        creditCost: 1,
        trainerId: trainer.id,
        cancelled: true,
      },
      {
        name: "Soon Yoga",
        room: "A",
        capacity: 8,
        startsAt: isoHoursFromNow(2),
        durationMin: 60,
        creditCost: 1,
        trainerId: trainer.id,
        cancelled: false,
      },
      {
        name: "Sunrise Yoga",
        room: "A",
        capacity: 2,
        startsAt: isoHoursFromNow(72),
        durationMin: 60,
        creditCost: 1,
        trainerId: trainer.id,
        cancelled: false,
      },
      {
        name: "Sunrise Yoga",
        room: "A",
        capacity: 2,
        startsAt: isoHoursFromNow(96),
        durationMin: 60,
        creditCost: 1,
        trainerId: trainer.id,
        cancelled: false,
      },
    ])
    .returning();

  const [company, inactiveCompany] = await db
    .insert(companies)
    .values([
      { name: "TechCorp", contactEmail: "hr@tech.local", creditPoolBalance: 20, active: true },
      { name: "ClosedCo", contactEmail: "hr@closed.local", creditPoolBalance: 50, active: false },
    ])
    .returning();

  await db.insert(companyMembers).values([
    { userId: member.id, companyId: company.id },
    { userId: memberB.id, companyId: company.id },
  ]);

  await db.insert(trainerAvailability).values({
    trainerId: trainer.id,
    dayOfWeek: 1,
    startTime: "08:00",
    endTime: "18:00",
  });

  return {
    admin,
    trainer,
    member,
    memberB,
    memberC,
    inactive,
    otherRole,
    dropIn,
    unlimited,
    inactivePlan,
    zeroPlan,
    msMember,
    msB,
    msUnlimited,
    msZero,
    msExpired,
    openClass,
    tinyClass,
    pastClass,
    cancelledClass,
    soonClass,
    yogaA,
    yogaB,
    company,
    inactiveCompany,
    hours: { isoHoursFromNow, todayPlus },
  };
}

export type World = Awaited<ReturnType<typeof seedWorld>>;
