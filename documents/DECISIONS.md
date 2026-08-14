# Decisions

**Baseline:** `main` @ `c33f54c`.
**Rule we are following:** same inputs → same outputs, same errors, same edge cases. Characterization tests in Phase 2 lock that contract. A later refactor that "fixes" an oddity without an entry here is a regression, not an improvement.

Phase 1 logged oddities in `BEHAVIOR_INVENTORY.md` (O1–O27). None of them have a verified downstream owner we can ask. For a judged refactor whose hard constraint is "do not change behavior," the default is **preserve and document**. That is what this file records.

We cloned `main` @ `c33f54c`, froze those oddities, wrote 65 characterization tests against a real SQLite file, then moved code into slices that match write-sets. tRPC paths, error strings, and the broken `classUtilisation` subquery are the same as the starter. The only item I would still argue for changing in a real product is **O5** (password hashes in some responses).

The one item that is *not* a business-rule question is **O5** (password hashes in API responses). Stripping them would change a return shape, so it is still **preserved** here unless we explicitly reopen it. See the question at the bottom.

---

## Working principle

| If the oddity… | We… |
|---|---|
| Changes who gets a seat, a credit, a refund, or an error string | Preserve |
| Changes a JSON shape the UI or a test could depend on | Preserve |
| Is unused UI / dead enum / missing product feature | Preserve (do not invent the feature) |
| Is a comment that lies | May fix the **comment** during refactor — comments are not behavior |

---

## O1–O24

| ID | Decision | Before (preserved) | Why not fix |
|---|---|---|---|
| O1 | **Preserve** | Member `bookings` and `corporate_bookings` each compare only their own `booked` count to `classes.capacity`. `classes.list.full` ignores corporate. | Sharing capacity would reject books that succeed today and confirm books that waitlist today. |
| O2 | **Preserve** | Waitlist promotion uses `Math.max(0, remaining - cost)` and still confirms. | Could be "never leave a seat empty" or "don't give free classes." Cannot tell. Changing it moves money and seats. |
| O3 | **Preserve** | Corporate promotion confirms even when the pool cannot cover the cost, and then does not deduct. | Same class of product decision as O2, with the opposite charge behavior. Unifying them would change one of the two paths. |
| O4 | **Preserve** | `classes.cancel` marks the class cancelled, flips member `booked` → `cancelled`, refunds nothing, ignores waitlist + corporate, writes no notifications. | A correct product cancel is a different feature. |
| O5 | **Preserve** (reopen if you want) | `auth.me`, `members.updateProfile`, `members.setActive`, `members.setRole` include `passwordHash`. `members.byId` omits it. | Stripping is the right security call, but it is a return-shape change. Frozen until you say otherwise. |
| O6 | **Preserve** | `plans.subscribe` inserts another `active` membership and does not close the previous one. Book picks latest `endDate`. | Members with two packs would lose access or credits if we started collapsing them. |
| O7 | **Preserve** behavior; comment is wrong | Reschedule cutoff is 4 hours, cancel-for-refund is 12. Reschedule does not promote the vacated class. | Tight reschedule window may be intentional. Auto-promoting would give seats to waitlisted people who currently do not get them. |
| O8 | **Preserve** | Reschedule copies `creditsUsed` onto the new row, including when the target is waitlisted. | Recalculating cost would charge or refund people who currently keep their original number. |
| O9 | **Preserve** | Book/cancel/promote are not in a transaction. Two last-spot books can both confirm. | Adding locking changes the winner of a race. Tests will cover the sequential case, not invent a serializable winner. |
| O10 | **Preserve** | Corporate check-in writes `checkins.bookingId = null` and ignores `source`. | Unused by UI. Matching the member path would change stored rows. |
| O11 | **Preserve** | `classes.byId` is public and returns member emails. | Tightening auth is a behavior change for unauthenticated callers. |
| O12 | **Preserve** | `trainers.checkAvailability` uses UTC day/hour against `HH:MM` strings. | Flipping to local time changes `available` for the same input near timezone boundaries. Unused by UI. |
| O13 | **Preserve** | `creditsRemaining >= 999` means unlimited. | A 999-credit pack is infinite today. An explicit flag would make that pack finite. |
| O14 | **Preserve** | `memberships.status` of `frozen`/`expired` and `bookings.status` of `no_show` are not written by routers (`no_show` only via seed). | Implementing freeze/expire/no-show is new product. |
| O15 | **Preserve** | `notifications.broadcast` inserts for every `role = member`, including `active = false`. | Deactivated members currently receive announcements. |
| O16 | **Preserve** | A user may belong to two companies; `getCompanyForMember` uses `.get()` (one arbitrary row). | Picking deterministically or rejecting the second link would change which pool is billed. |
| O17 | **Preserve** | `payments.refund` sets membership `cancelled` and leaves existing bookings as they are. | Auto-cancelling classes would free spots and trigger waitlist logic that does not run today. |
| O18 | **Preserve** | Waitlist join still requires enough credits, even though waitlist does not deduct. | Allowing 0-credit waitlist would succeed where we currently throw `FORBIDDEN`. |
| O19 | **Preserve** | `members.profile` shows the membership with the latest `endDate`, any status. | Filtering to `active` would hide cancelled/expired packs that currently appear. |
| O20 | **Preserve** | `payments.markPaid` overwrites already-paid. `plans.setActive` on a missing id returns `undefined` rather than `NOT_FOUND`. | Making them strict adds errors that do not exist today. |
| O21 | **Preserve** | `/schedule` always calls `bookings.book`. Corporate book is API-only. Seed creates companies but no corporate bookings. | Building a "use company pool" toggle is a feature, not a bugfix. |
| O22 | **Preserve** | `hoursUntil` / `addDays` use local `Date`; seed timestamps are UTC-sliced. | Normalizing timezone would shift "today" and "already started" for some wall clocks. |
| O23 | **Preserve** | `admin.classUtilisation` has no `ORDER BY`; `limit` is insertion order. | Sorting by utilisation would change which rows the admin dashboard shows. |
| O24 | **Preserve** | Promoting off the waitlist does not insert a `waitlist_promotion` notification. | Adding notifications is a new side effect (and a new inbox row). |
| O25 | **Preserve** | `classUtilisation.booked` is 0 for a class that has confirmed bookings, because the subquery does not qualify `classes.id`. | Qualifying the column would change dashboard utilisation from ~0 to the real ratio. |
| O26 | **Preserve** | Login email is validated as an email before trim/lowercase. Leading/trailing spaces → `BAD_REQUEST`. | Accepting padded emails would turn a current validation error into a successful login. |
| O27 | **Preserve** | Waitlist position uses strict `bookedAt <`, so same-second joins share position 1. | Ordering by id would change displayed queue numbers. |

---

## What we will change later (not behavior)

These are allowed in Phases 3–5 because they do not change inputs/outputs:

- Move code into domain modules (router / service / repository).
- Deduplicate the copied `hoursUntil` / `activeMembershipFor` helpers.
- Replace ad-hoc `throw new TRPCError` with shared error helpers **that still throw the same code + message**.
- Fix comments that contradict the code (O7).
- Tests, docs, folder layout.

---

## UI fix (not an API change)

| ID | Decision | Before | After | Why |
|---|---|---|---|---|
| **O28** | **Fix** | `/schedule` and the reschedule modal passed `from: new Date().toISOString()` into `classes.list` on every render. Each render is a new React Query key, so the page stayed on "Loading schedule..." and hammered the API. | `from` is pinned with `useState` once per mount. | Same procedure, same filter meaning (upcoming classes as of page load). The old loop made the app unusable. |

---

## Question (only if you want to reopen a preserve)

**O5 password hashes in responses.** I would fix this if this were a production app: `auth.me` and three member mutations return `passwordHash` (scrypt salt+digest). `members.byId` already omits it, so the codebase is inconsistent. Fixing it changes the return shape.

Reply `strip hashes` if you want O5 fixed before tests freeze the leak. Otherwise we keep current payloads and Phase 2 will assert the hash is present so a refactor cannot silently drop it.
