# Feature extensions (demonstration only)

**This branch is out of scope for grading.**

The core refactor on `main` preserves exact starter behavior (same tRPC paths, inputs, outputs, and errors). This branch adds new, clearly-separated functionality on top, for demonstration only.

> Core refactor preserves exact behavior; this branch adds new, clearly-separated functionality on top, for demonstration only.

## The additive rule

- **New** tables, **new** tRPC namespaces (`extensions`, `selfService`), **new** pages.
- **No** `ALTER` of existing tables, **no** edits to existing procedures, **no** changes to booking / cancel / check-in / credit-deduct logic.
- Characterization tests (`pnpm test`) must stay **65/65** with zero assertion changes.

Existing `notifications` already exists, so Feature 1 does **not** reuse or alter it. Existing `admin.noShowList` looks for `bookings.status = 'no_show'` (a status the starter never writes); Feature 2 does **not** start writing that status, because that would change an existing report's output.

## Feature 1 — Waitlist promotion notices

**Problem:** `scheduling.service.cancel` already promotes FIFO waitlist silently.

**Approach:** A derived detector, not a hook inside `cancel`.

1. New tables `waitlist_watches` and `waitlist_promotion_notices`.
2. `extensions.syncPromotions` snapshots current `status='waitlisted'` rows, then on the next sync treats a watched row that is now `status='booked'` as a promotion.
3. Writes a notice + `console.log` email stub.
4. Member can **confirm** (new table only). **Lapse does not call `bookings.cancel`** — releasing the seat would change occupancy vs the preserved promotion rule (immediate book). The UI states that clearly.

## Feature 2 — No-show log

**Problem:** Front desk check-in already exists; there is no durable per-member no-show count.

**Approach:** After class end, `booked` and not in `checkins` → insert `no_show_log`. Never updates `bookings.status`. New staff page `/extensions/no-shows`.

## Feature 3 — Member credit top-up

**Problem:** Members cannot add credits without staff / a new plan.

**Approach:** New `selfService.topUp` calls the existing `setCredits` helper (same write as cancel/promotion) and logs `member_topups` with source `member-initiated`. Does not edit the catalog or scheduling routers. Unlimited (999) memberships are rejected so we do not disturb that sentinel.
