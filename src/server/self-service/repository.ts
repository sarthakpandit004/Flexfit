import { desc, eq } from "drizzle-orm";
import { memberTopups } from "@/db/schema";
import type { Context } from "../trpc";

type Db = Context["db"];

export function insertTopup(
  db: Db,
  values: {
    userId: number;
    membershipId: number;
    creditsAdded: number;
    balanceAfter: number;
    source: string;
  },
) {
  return db.insert(memberTopups).values(values).returning().get();
}

export function topupsForUser(db: Db, userId: number) {
  return db
    .select()
    .from(memberTopups)
    .where(eq(memberTopups.userId, userId))
    .orderBy(desc(memberTopups.createdAt));
}
