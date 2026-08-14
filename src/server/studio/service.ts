import type { Context } from "../trpc";
import * as repo from "./repository";

type Db = Context["db"];

export function upcomingClasses(db: Db, trainerId: number) {
  return repo.upcomingClasses(db, trainerId);
}

export function listAvailability(db: Db, trainerId: number) {
  return repo.listAvailability(db, trainerId);
}

export async function setAvailability(
  db: Db,
  trainerId: number,
  input: { dayOfWeek: number; startTime: string; endTime: string },
) {
  const existing = await repo.availabilityForDay(db, trainerId, input.dayOfWeek);
  if (existing) {
    return repo.updateAvailability(db, existing.id, {
      startTime: input.startTime,
      endTime: input.endTime,
    });
  }
  return repo.insertAvailability(db, {
    trainerId,
    dayOfWeek: input.dayOfWeek,
    startTime: input.startTime,
    endTime: input.endTime,
  });
}

export async function removeAvailability(db: Db, trainerId: number, dayOfWeek: number) {
  const existing = await repo.availabilityForDay(db, trainerId, dayOfWeek);
  if (existing) {
    await repo.deleteAvailability(db, existing.id);
  }
  return { success: true as const };
}

export async function checkAvailability(
  db: Db,
  input: { trainerId: number; startsAt: string; durationMin: number },
) {
  const classStart = new Date(input.startsAt);
  const classEnd = new Date(classStart.getTime() + input.durationMin * 60000);

  const dayOfWeek = classStart.getUTCDay();
  const startTimeStr =
    String(classStart.getUTCHours()).padStart(2, "0") +
    ":" +
    String(classStart.getUTCMinutes()).padStart(2, "0");
  const endTimeStr =
    String(classEnd.getUTCHours()).padStart(2, "0") +
    ":" +
    String(classEnd.getUTCMinutes()).padStart(2, "0");

  const availability = await repo.availabilityForDay(db, input.trainerId, dayOfWeek);

  if (!availability) {
    return { available: false, reason: "No availability set for this day" };
  }

  const isWithinAvailability =
    startTimeStr >= availability.startTime && endTimeStr <= availability.endTime;

  if (!isWithinAvailability) {
    return { available: false, reason: "Outside availability hours" };
  }

  const conflictingClasses = await repo.uncancelledClassesForTrainer(db, input.trainerId);

  for (const cls of conflictingClasses) {
    const existStart = new Date(cls.startsAt);
    const existEnd = new Date(existStart.getTime() + cls.durationMin * 60000);

    if (classStart < existEnd && classEnd > existStart) {
      return { available: false, reason: "Trainer already has a class at this time" };
    }
  }

  return { available: true };
}
