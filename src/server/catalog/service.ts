import { and, eq, gte, lte } from "drizzle-orm";
import { classes } from "@/db/schema";
import { addDays, todayStamp } from "../shared/clock";
import { badRequest, notFound } from "../shared/errors";
import type { Context } from "../trpc";
import * as repo from "./repository";

type Db = Context["db"];

export async function listPlans(db: Db, includeInactive: boolean) {
  const rows = await repo.allPlans(db);
  return includeInactive ? rows : rows.filter((p) => p.active);
}

export async function subscribe(
  db: Db,
  userId: number,
  input: { planId: number; method: "card" | "cash" | "upi" | "transfer" },
) {
  const plan = await repo.planById(db, input.planId);
  if (!plan) {
    notFound("Plan not found.");
  }
  if (!plan.active) {
    badRequest("This plan is no longer available.");
  }
  const today = todayStamp();
  const membership = await repo.insertMembership(db, {
    userId,
    planId: plan.id,
    startDate: today,
    endDate: addDays(today, plan.durationDays),
    creditsRemaining: plan.classCredits,
    status: "active",
  });
  await repo.insertPaidPayment(db, {
    userId,
    membershipId: membership.id,
    amountCents: plan.priceCents,
    method: input.method,
    status: "paid",
    reference: `PAY-${Date.now()}`,
  });
  return membership;
}

export function createPlan(
  db: Db,
  input: {
    name: string;
    description?: string;
    priceCents: number;
    durationDays: number;
    classCredits: number;
  },
) {
  return repo.insertPlan(db, {
    ...input,
    description: input.description ?? null,
  });
}

export function setPlanActive(db: Db, id: number, active: boolean) {
  return repo.setPlanActive(db, id, active);
}

export async function listClasses(
  db: Db,
  input: { from?: string; to?: string; includeCancelled: boolean },
) {
  const filters = [];
  if (input.from) filters.push(gte(classes.startsAt, input.from));
  if (input.to) filters.push(lte(classes.startsAt, input.to));
  if (!input.includeCancelled) filters.push(eq(classes.cancelled, false));
  const rows = await repo.listClasses(db, filters.length ? and(...filters) : undefined);
  return rows.map((r) => ({
    ...r,
    spotsLeft: Math.max(0, r.capacity - Number(r.booked)),
    full: Number(r.booked) >= r.capacity,
  }));
}

export async function classById(db: Db, id: number) {
  const cls = await repo.classById(db, id);
  if (!cls) {
    notFound("Class not found.");
  }
  const roster = await repo.rosterForClass(db, cls.id);
  return { ...cls, roster };
}

export function createClass(
  db: Db,
  input: {
    name: string;
    description?: string;
    trainerId?: number;
    room: string;
    capacity: number;
    startsAt: string;
    durationMin: number;
    creditCost: number;
  },
) {
  return repo.insertClass(db, {
    ...input,
    description: input.description ?? null,
    trainerId: input.trainerId ?? null,
  });
}

export async function updateClass(
  db: Db,
  input: {
    id: number;
    name?: string;
    room?: string;
    capacity?: number;
    startsAt?: string;
    trainerId?: number | null;
  },
) {
  const { id, ...patch } = input;
  const updated = await repo.updateClass(db, id, patch);
  if (!updated) {
    notFound("Class not found.");
  }
  return updated;
}

export async function cancelClass(db: Db, id: number) {
  const cls = await repo.markClassCancelled(db, id);
  if (!cls) {
    notFound("Class not found.");
  }
  await repo.cancelBookedForClass(db, id, new Date().toISOString());
  return cls;
}
