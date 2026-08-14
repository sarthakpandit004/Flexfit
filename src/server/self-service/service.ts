import { isUnlimited } from "../shared/credits";
import { badRequest, forbidden } from "../shared/errors";
import {
  activeMembershipFor,
  membershipById,
  setCredits,
} from "../scheduling/repository";
import type { Context } from "../trpc";
import * as repo from "./repository";

type Db = Context["db"];

export const LOW_CREDIT_THRESHOLD = 3;
export const MAX_TOPUP = 20;

export async function creditStatus(db: Db, userId: number) {
  const membership = await activeMembershipFor(db, userId);
  if (!membership) {
    return {
      hasMembership: false as const,
      creditsRemaining: 0,
      unlimited: false,
      low: false,
    };
  }
  const unlimited = isUnlimited(membership.creditsRemaining);
  return {
    hasMembership: true as const,
    membershipId: membership.id,
    creditsRemaining: membership.creditsRemaining,
    unlimited,
    low: !unlimited && membership.creditsRemaining <= LOW_CREDIT_THRESHOLD,
  };
}

export async function topUp(db: Db, userId: number, credits: number) {
  if (!Number.isInteger(credits) || credits < 1 || credits > MAX_TOPUP) {
    badRequest(`Top-up must be between 1 and ${MAX_TOPUP} credits.`);
  }
  const membership = await activeMembershipFor(db, userId);
  if (!membership) forbidden("An active membership is required.");
  if (isUnlimited(membership.creditsRemaining)) {
    badRequest("Unlimited plans do not need a top-up.");
  }

  const next = membership.creditsRemaining + credits;
  await setCredits(db, membership.id, next);
  const updated = await membershipById(db, membership.id);
  const balanceAfter = updated?.creditsRemaining ?? next;

  const log = await repo.insertTopup(db, {
    userId,
    membershipId: membership.id,
    creditsAdded: credits,
    balanceAfter,
    source: "member-initiated",
  });

  return {
    ok: true as const,
    creditsAdded: credits,
    balanceAfter,
    source: log.source,
  };
}

export function history(db: Db, userId: number) {
  return repo.topupsForUser(db, userId);
}
