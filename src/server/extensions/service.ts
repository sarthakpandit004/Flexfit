import { badRequest, notFound } from "../shared/errors";
import type { Context } from "../trpc";
import { sendEmail } from "./email-stub";
import * as repo from "./repository";

type Db = Context["db"];

export const CONFIRM_WINDOW_HOURS = 2;

export async function syncPromotions(db: Db) {
  const waitlisted = await repo.allWaitlistedBookings(db);
  for (const row of waitlisted) {
    await repo.insertWatch(db, {
      bookingId: row.bookingId,
      userId: row.userId,
      classId: row.classId,
    });
  }

  const watches = await repo.allWatches(db);
  let created = 0;
  let lapsed = 0;

  for (const watch of watches) {
    const booking = await repo.bookingById(db, watch.bookingId);
    if (!booking || booking.status === "waitlisted") {
      if (!booking) await repo.deleteWatch(db, watch.bookingId);
      continue;
    }

    if (booking.status === "booked") {
      const existing = await repo.noticeByBookingId(db, booking.id);
      if (!existing) {
        const cls = await repo.classById(db, booking.classId);
        const member = await repo.userById(db, booking.userId);
        const expiresAt = new Date(Date.now() + CONFIRM_WINDOW_HOURS * 36e5).toISOString();
        const className = cls?.name ?? "Class";
        const emailStub = sendEmail({
          to: member?.email ?? "unknown",
          subject: `You're booked: ${className}`,
          body: `A waitlist spot opened. You are now booked for ${className}. Confirm in the app within ${CONFIRM_WINDOW_HOURS} hours. (Demo: lapsing the notice does not release the seat.)`,
        });
        await repo.insertNotice(db, {
          bookingId: booking.id,
          userId: booking.userId,
          classId: booking.classId,
          className,
          classStartsAt: cls?.startsAt ?? "",
          expiresAt,
          emailStub,
        });
        created += 1;
      }
    }

    await repo.deleteWatch(db, watch.bookingId);
  }

  const pending = await repo.pendingNotices(db);
  const now = Date.now();
  for (const notice of pending) {
    if (new Date(notice.expiresAt).getTime() <= now) {
      await repo.lapseNotice(db, notice.id);
      lapsed += 1;
    }
  }

  return { created, lapsed, watched: waitlisted.length };
}

export async function myNotices(db: Db, userId: number) {
  return repo.noticesForUser(db, userId);
}

export async function unreadCount(db: Db, userId: number) {
  const rows = await repo.unreadNoticeCount(db, userId);
  return rows.length;
}

export async function markAllRead(db: Db, userId: number) {
  await repo.markNoticesRead(db, userId);
  return { ok: true as const };
}

export async function confirm(db: Db, userId: number, noticeId: number) {
  const notice = await repo.noticeByIdForUser(db, noticeId, userId);
  if (!notice) notFound("Notice not found.");
  if (notice.status !== "pending") badRequest("This notice is no longer pending.");
  if (new Date(notice.expiresAt).getTime() <= Date.now()) {
    await repo.lapseNotice(db, notice.id);
    badRequest("The confirmation window has closed.");
  }
  return repo.confirmNotice(db, notice.id, new Date().toISOString());
}
