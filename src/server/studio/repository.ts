import { and, eq, gte } from "drizzle-orm";
import { classes, trainerAvailability } from "@/db/schema";
import type { Context } from "../trpc";

type Db = Context["db"];

export function upcomingClasses(db: Db, trainerId: number) {
  const now = new Date().toISOString();
  return db
    .select({
      id: classes.id,
      name: classes.name,
      room: classes.room,
      startsAt: classes.startsAt,
      durationMin: classes.durationMin,
      cancelled: classes.cancelled,
    })
    .from(classes)
    .where(
      and(
        eq(classes.trainerId, trainerId),
        gte(classes.startsAt, now),
        eq(classes.cancelled, false),
      ),
    )
    .orderBy(classes.startsAt);
}

export function listAvailability(db: Db, trainerId: number) {
  return db
    .select()
    .from(trainerAvailability)
    .where(eq(trainerAvailability.trainerId, trainerId))
    .orderBy(trainerAvailability.dayOfWeek);
}

export function availabilityForDay(db: Db, trainerId: number, dayOfWeek: number) {
  return db
    .select()
    .from(trainerAvailability)
    .where(
      and(
        eq(trainerAvailability.trainerId, trainerId),
        eq(trainerAvailability.dayOfWeek, dayOfWeek),
      ),
    )
    .get();
}

export function updateAvailability(
  db: Db,
  id: number,
  patch: { startTime: string; endTime: string },
) {
  return db
    .update(trainerAvailability)
    .set(patch)
    .where(eq(trainerAvailability.id, id))
    .returning()
    .get();
}

export function insertAvailability(
  db: Db,
  values: { trainerId: number; dayOfWeek: number; startTime: string; endTime: string },
) {
  return db.insert(trainerAvailability).values(values).returning().get();
}

export function deleteAvailability(db: Db, id: number) {
  return db.delete(trainerAvailability).where(eq(trainerAvailability.id, id));
}

export function uncancelledClassesForTrainer(db: Db, trainerId: number) {
  return db
    .select()
    .from(classes)
    .where(and(eq(classes.trainerId, trainerId), eq(classes.cancelled, false)));
}
