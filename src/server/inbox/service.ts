import type { Context } from "../trpc";
import * as repo from "./repository";

type Db = Context["db"];

export function unreadCount(db: Db, userId: number) {
  return repo.unreadCount(db, userId);
}

export function list(db: Db, userId: number, limit: number) {
  return repo.listForUser(db, userId, limit);
}

export async function markAllAsRead(db: Db, userId: number) {
  await repo.markUnreadAsRead(db, userId);
  return { ok: true as const };
}

export async function broadcast(db: Db, input: { title: string; message: string }) {
  const activeMembers = await repo.memberIds(db);
  if (activeMembers.length === 0) {
    return { ok: true as const, count: 0 };
  }
  await repo.insertMany(
    db,
    activeMembers.map((member) => ({
      userId: member.id,
      type: "announcement" as const,
      title: input.title,
      message: input.message,
    })),
  );
  return { ok: true as const, count: activeMembers.length };
}
