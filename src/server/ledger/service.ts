import { badRequest, notFound } from "../shared/errors";
import type { Context } from "../trpc";
import * as repo from "./repository";

type Db = Context["db"];

export function mine(db: Db, userId: number) {
  return repo.mine(db, userId);
}

export function all(db: Db, limit: number) {
  return repo.all(db, limit);
}

export async function markPaid(db: Db, id: number) {
  const row = await repo.paymentById(db, id);
  if (!row) notFound("Payment not found.");
  if (row.status === "refunded") badRequest("Refunded payments cannot be marked paid.");
  return repo.setStatus(db, id, "paid");
}

export async function refund(db: Db, id: number) {
  const row = await repo.paymentById(db, id);
  if (!row) notFound("Payment not found.");
  if (row.status !== "paid") badRequest("Only paid payments can be refunded.");
  const updated = await repo.setStatus(db, id, "refunded");
  if (row.membershipId) {
    await repo.cancelMembership(db, row.membershipId);
  }
  return updated;
}
