# Architecture

**Baseline:** fat tRPC routers on `main` @ `c33f54c`.
**Constraint:** procedure paths, inputs, outputs, and errors stay identical. This document is the map of *where code lives*, not a rewrite of the gym.

---

## What was wrong with the starter

Every domain rule lived in a router file: Zod, SQL, waitlist math, credit math, and HTTP errors in one function. `bookings.ts` (405 lines) is a booking API, a credit ledger, a waitlist engine, and a front-desk check-in desk. `hoursUntil` and `activeMembershipFor` are copy-pasted into three files with small, easy-to-miss differences (12h vs 24h vs 4h).

The prompt suggested one folder per product noun:

```
src/server/modules/{members,bookings,credits,waitlists,front-desk,trainers,revenue,company-pools}
```

That split matches the **judging rubric's vocabulary**, not this codebase's **call graph**. Credits are not a router. Waitlists are a status on `bookings`. Front desk is three staff queries plus a kiosk page. Revenue is `SELECT` over `payments`. If we carved those into modules, `bookings.service` would import `credits.service` which would import `waitlists.service` which would import `bookings.repository` — a cycle pretending to be structure.

---

## Alternatives considered

| Approach | What it looks like | Why not |
|---|---|---|
| **A. Layer by technical concern** (`routers/`, `services/`, `repos/`) | All SQL in one folder, all rules in another | At 5k lines this is fine until two people edit `repository.ts`. It also hides that corporate booking SQL must not be mixed into member occupancy by accident. |
| **B. Prompt default: one module per noun** | `credits/`, `waitlists/`, `front-desk/` | Fake modules. Those nouns are *policies inside scheduling*, not deployment units. |
| **C. Keep fat routers, only extract helpers** | Smallest diff | Does not give a place to put a second caller (scripts, tests) without going through tRPC. The next person still cannot find "where is a credit deducted?" |
| **D. (chosen) Vertical slices along actual coupling** | Folders that match "who calls whom today" | See below. |

---

## Chosen layout

```
src/server/
  trpc.ts                 context, auth middleware
  routers/_app.ts         composition root — procedure *paths* never change
  shared/
    clock.ts              hoursUntil, todayStamp (one Date policy)
    credits.ts            UNLIMITED_CREDITS = 999 and the exact increment/floor rules
    errors.ts             throw the same TRPCError code+message as before
    occupancy.ts          "how many confirmed member rows / corporate rows"
  identity/               auth + members
  catalog/                plans + classes
  scheduling/             member bookings, waitlist, reschedule, check-in
  corporate/              companies, pools, corporate bookings
  studio/                 trainers + availability
  ledger/                 payments + admin reports
  inbox/                  notifications
```

Each slice:

| File | Allowed to contain | Not allowed |
|---|---|---|
| `router.ts` | `public/protected/staff/adminProcedure`, zod, `service.foo(ctx, input)` | SQL, `if (credits < cost)` |
| `service.ts` | rules, orchestration, which error to throw | `ctx.db.select` |
| `repository.ts` | Drizzle only | `throw new TRPCError` |
| `errors.ts` | functions that throw the **existing** strings | new wording |

`scheduling/` is one slice on purpose. Booking, waitlist promotion, credit deduct/refund, and check-in mutate the same two tables in one user action (`cancel` does three of those). Splitting them is how you get the "promoted but not charged" vs "charged but not promoted" bugs the inventory already found — we are *containing* that coupling, not pretending it isn't there.

Corporate stays a **sibling** of scheduling, not a child. Today the two occupancy counters are independent (O1). Putting them in one `occupancy.ts` with two functions (`countMemberBooked`, `countCorporateBooked`) makes that split obvious instead of accidental copy-paste. We will not merge the counters.

---

## Why this is what I'd defend in an interview

1. **Boundaries follow write-sets.** If two features write the same rows in one request, they belong in one service. That is why waitlist is not a module.
2. **Reads can sit farther away.** Revenue never writes a booking. It belongs in `ledger/`, even though the dashboard is "admin."
3. **The HTTP vocabulary is frozen.** Clients still call `bookings.book`, `admin.revenueByMonth`, `corporateBookings.cancel`. The folder names are for humans; tRPC paths are the compatibility surface.
4. **Shared is for *identical* code, not "kinda similar."** Member cancel refunds at 12h; corporate at 24h; reschedule blocks at 4h. Those constants stay next to the service that uses them. `hoursUntil` is shared because the formula is actually the same.

---

## Tradeoffs we are accepting

- A new engineer looking for `src/server/modules/waitlists` will not find it. They will find `documents/BEHAVIOR_INVENTORY.md` §5 and `scheduling/service.ts`. The inventory is the index.
- `scheduling/service.ts` will still be one of the larger files. That is honest. Extracting `promoteWaitlist()` *inside* the slice is allowed; extracting it to a `waitlists` package is not, because promotion is not independently invokable without cancel.
- Tests keep calling `appRouter.createCaller`. They do not import repositories. If a refactor breaks SQL, characterization tests fail. If we want unit tests later, services are the seam.

---

## Refactor order (increasing blast radius)

1. `studio` — no other domain calls it.
2. `inbox` — writes notifications only.
3. `identity` — auth/members; watched for `passwordHash` still present (O5).
4. `catalog` — plans/classes; class cancel still must *not* refund.
5. `ledger` — reports, including the broken utilisation subquery (O25) **verbatim**.
6. `corporate` — pool + corporate waitlist.
7. `scheduling` — last, because everything else hangs off it.

After each step: characterization tests green, then a commit that names the move.

---

## Metrics (Phase 6)

| | Before (`c33f54c`) | After |
|---|---|---|
| TypeScript files under `src/` | 40 | 73 |
| Lines under `src/` | ~5,400 | 6,815 |
| `pnpm test` | no test files (vitest exits 1) | 65 passing |
| Largest server file | `bookings.ts` 405 | `scheduling/repository.ts` 279 |

Line count went **up**. That is the 3-file split (imports, types, re-exports), not new features. Duplicated *logic* went down:

| Was copied | Now lives |
|---|---|
| `hoursUntil` in bookings, corporate, reschedules | `shared/clock.ts` |
| `activeMembershipFor` in bookings **and** reschedules | `scheduling/repository.ts` once |
| `UNLIMITED_CREDITS = 999` | `shared/credits.ts` |
| `Math.max(0, remaining - cost)` on both waitlist promotions | `deductFloored` |
| `throw new TRPCError({ code, message })` everywhere | `shared/errors.ts` (`notFound`, `forbidden`, …) same strings |
| `{ classId: z.number() }` / `{ bookingId: z.number() }` | `shared/inputs.ts` |

**File still doing two jobs:** `ledger/reports.ts` (272 lines) is both the admin tRPC router *and* the SQL. Each procedure is one query plus `Number()`, so a further split would be ceremony. Flagged, not forced.

`scheduling/service.ts` is still large. That is the occupancy engine — booking, waitlist, credits, check-in, reschedule — on purpose. Splitting it further would recreate the cycles the architecture rejected.

---

## What we will not do

- Introduce a Unit of Work / transactions (would change O9 races).
- Unify member and corporate capacity (O1).
- Strip password hashes (O5) unless product says so.
- Add `waitlist_promotion` notifications (O24).
- "Fix" `classUtilisation` SQL (O25). The broken correlation is current behavior; the repository will keep the same query text.
