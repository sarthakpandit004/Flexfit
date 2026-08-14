export const UNLIMITED_CREDITS = 999;

export function isUnlimited(remaining: number): boolean {
  return remaining >= UNLIMITED_CREDITS;
}

/** Member waitlist promotion: never go negative. */
export function deductFloored(remaining: number, cost: number): number {
  return Math.max(0, remaining - cost);
}
