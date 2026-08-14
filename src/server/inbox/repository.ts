import { and, desc, eq, not, sql } from "drizzle-orm";
import { notifications, users } from "@/db/schema";
import type { Context } from "../trpc";

type Db = Context["db"];

export async function unreadCount(db: Db, userId: number) {
  const [{ count }] = await db
    .select({
      count: sql<number>`count(*)`,
    })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), not(notifications.read)));
  return Number(count) || 0;
}

export function listForUser(db: Db, userId: number, limit: number) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

export function markUnreadAsRead(db: Db, userId: number) {
  return db
    .update(notifications)
    .set({ read: true })
    .where(and(eq(notifications.userId, userId), not(notifications.read)));
}

export function memberIds(db: Db) {
  return db.select({ id: users.id }).from(users).where(eq(users.role, "member"));
}

export function insertMany(
  db: Db,
  rows: { userId: number; type: "announcement"; title: string; message: string }[],
) {
  return db.insert(notifications).values(rows);
}
