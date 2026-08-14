# FlexFit Studio — Behavior Inventory

**Baseline:** `main` @ `c33f54c` (unmodified starter).
**Method:** Read every tRPC router, every page/component, and every table. Rules below are what the code does, not what the names suggest.
**Contract:** Later phases must preserve this behavior unless an item is explicitly decided in `DECISIONS.md`.

Credits, waitlists, front desk, and revenue are **not** their own routers. They live inside `bookings`, `corporateBookings`, `admin`, and a handful of pages. This inventory is grouped by *domain* (how a new engineer thinks about the product), with the actual procedure path in the first column.

---

## 0. Auth matrix (applies to every procedure)

Session: httpOnly cookie `flexfit_session` → `sessions.token` → `users` row. Valid only if `expiresAt > now`. Expired tokens are ignored (user is treated as logged out; the row is not deleted).

| Middleware | Who gets through | Error if not |
|---|---|---|
| `publicProcedure` | anyone | — |
| `protectedProcedure` | cookie resolves to a user | `UNAUTHORIZED` `"Sign in required."` |
| `staffProcedure` | role is `admin` **or** `trainer` | `FORBIDDEN` `"Staff only."` (after the sign-in check) |
| `adminProcedure` | role is `admin` | `FORBIDDEN` `"Admins only."` |

Passwords: `scrypt` with a random 16-byte hex salt, stored as `salt:digest`. Login compares with `timingSafeEqual`. Emails are lowercased and trimmed **inside** login/register **after** zod. `z.string().email()` therefore rejects leading/trailing spaces before trim ever runs (O26).

Roles in schema: `member | trainer | admin`. There is no front-desk role; kiosk and attendance are staff pages gated on `admin || trainer`.

---

## 1. Database (what actually exists)

| Table | Purpose | Notes that aren't in the column names |
|---|---|---|
| `users` | people | `active` default true. Unique email. |
| `sessions` | login tokens | 30-day expiry written at login. No cleanup job. |
| `membership_plans` | sellable packs | `classCredits` is the starting balance, not a monthly refill. |
| `memberships` | a member's pack | Status enum includes `frozen` and `expired` — nothing in routers writes those two. "Active" in queries means `status = 'active'` **and** `endDate >= today` (UTC date string `YYYY-MM-DD`). |
| `classes` | scheduled sessions | `startsAt` is an ISO datetime string. `cancelled` is a boolean, not a status enum. |
| `bookings` | member class spots | Status: `booked`, `cancelled`, `attended`, `no_show`, `waitlisted`. Waitlist is a status on the same table, not a separate queue. |
| `checkins` | attendance events | `source`: `front_desk \| kiosk \| app`. `bookingId` is nullable. |
| `payments` | money | Integer **cents**. Status: `pending \| paid \| failed \| refunded`. Subscribe writes `paid` immediately. |
| `notifications` | in-app inbox | Types include `waitlist_promotion` and `class_cancelled`. Routers never insert those two; only seed data and `broadcast` (announcements) do. |
| `trainer_availability` | weekly windows | One row per trainer per `dayOfWeek` (0–6). Times are `"HH:MM"` strings. |
| `reschedules` | audit of moves | Points at old and new booking + class ids. |
| `companies` | corporate accounts | `creditPoolBalance` is a single integer on the company, not a dated pool. There is **no expiry column**. |
| `company_members` | employee link | A user can be linked to more than one company (no unique on `userId` alone). |
| `corporate_bookings` | employee class spots | Parallel to `bookings`. Same status enum. **Does not share capacity** with `bookings` (see O1). |

Foreign keys exist. There is **no unique constraint** on `(classId, userId)` for either booking table — double-book prevention is application-level only.

---

## 2. Members

Pages: `/dashboard` (`profile`), `/kiosk` (`lookupByEmailOrPhone`, `byId`), `/admin/companies/[id]` (`search`).

| Procedure | Auth | Input | Output | Errors |
|---|---|---|---|---|
| `members.profile` | protected | none | `{ id, name, email, phone, role, membership, classesAttended }` | sign-in |
| `members.updateProfile` | protected | `{ name?, phone? }` | **full `users` row** including `passwordHash` | sign-in |
| `members.search` | staff | `{ q default "", limit default 50 }` | `{ id, name, email, phone, role, active }[]` | staff |
| `members.byId` | staff | `{ id }` | user **without** `passwordHash`, plus membership history | `NOT_FOUND` `"Member not found."` |
| `members.setActive` | admin | `{ id, active }` | full `users` row including `passwordHash` | admin |
| `members.setRole` | admin | `{ id, role: member\|trainer\|admin }` | full `users` row including `passwordHash` | admin |
| `members.lookupByEmailOrPhone` | staff | `{ query }` | one member-shaped row | `NOT_FOUND` `"Member not found."` if no row **or** the match is not `role === "member"` |

### Rules that aren't in the names

- **Which membership is "the" membership?** `profile` joins plans and takes the row with the latest `endDate` — any status. A cancelled pack that ends later than an active one would still be shown.
- **`classesAttended`** counts `bookings.status = 'attended'` only (not corporate, not checkins).
- **`search` with empty `q`** returns every user (admins and trainers included), capped by `limit`.
- **`lookupByEmailOrPhone`** uses SQL `LIKE %query%` on email **or** phone, then `.get()` — first match wins, not necessarily exact. Trainers/admins matching the query are reported as "Member not found."
- **`setActive(false)`** does not delete sessions. A deactivated user who already has a cookie stays in until expiry or logout. A *new* login is blocked (`auth.login` checks `active`).
- **`setRole`** has no guard against demoting the last admin or changing your own role.

---

## 3. Bookings (member credits + waitlist)

Pages: `/schedule` (book), `/dashboard` (mine, cancel), `/waitlist` (waitlisted, cancel), trainer roster + kiosk check-in.

Constants in `bookings.ts`:

- `FREE_CANCELLATION_HOURS = 12`
- `UNLIMITED_CREDITS = 999` — a remaining balance **≥ 999** is treated as unlimited (never decremented, never incremented on refund). This is a magic number, not a plan flag.

### `bookings.book` — `{ classId }` → booking row

Happy path: insert `status: "booked"`, `creditsUsed: class.creditCost`, then subtract `creditCost` from the membership unless unlimited.

| Condition | Result |
|---|---|
| class missing | `NOT_FOUND` `"Class not found."` |
| `class.cancelled` | `BAD_REQUEST` `"This class has been cancelled."` |
| `hoursUntil(startsAt) <= 0` | `BAD_REQUEST` `"This class has already started."` |
| already `booked` or `waitlisted` on this class | `CONFLICT` `"You are already on the list for this class."` |
| no membership with `status='active'` and `endDate >= today` | `FORBIDDEN` `"An active membership is required to book classes."` |
| remaining credits `< creditCost` and not unlimited | `FORBIDDEN` `"Not enough class credits remaining."` |
| confirmed `booked` count `>= capacity` | insert `waitlisted`, `creditsUsed: 0`, **do not** deduct credits |
| otherwise | insert `booked`, deduct (unless unlimited) |

**Active membership picker:** latest `endDate` among rows that are `active` and not past `endDate`. Multiple overlapping active memberships are allowed (see plans). Frozen/expired status rows are ignored even if dates would qualify.

**0 credits:** cannot book **and cannot waitlist**. The credit check runs before the fullness check.

**Already started:** compared with `hoursUntil`, which is `(Date(iso) - Date.now()) / 36e5`. A class that starts *now* is rejected (`<= 0`).

**Past cancelled booking for the same class:** does **not** block a new book (only `booked`/`waitlisted` count as "already on the list").

### `bookings.cancel` — `{ bookingId }` → `{ ok: true, refunded: boolean }`

Owner **or** staff (admin/trainer) may cancel. Anyone else: `FORBIDDEN` `"You cannot cancel this booking."`

| Condition | Result |
|---|---|
| missing booking | `NOT_FOUND` `"Booking not found."` |
| status not `booked` or `waitlisted` | `BAD_REQUEST` `"This booking is no longer active."` |

Then, always: set `cancelled` + `cancelledAt = now ISO`.

**Refund:** `refunded` is true iff `hoursUntil(startsAt) >= 12` **and** `creditsUsed > 0`. The membership is incremented only if that is true **and** a `membershipId` exists **and** current remaining `< 999`. Waitlist cancels have `creditsUsed = 0`, so they never refund (and never needed to). Late cancel of a confirmed booking: spot is freed, credit is **kept** (`refunded: false`).

**Waitlist promotion (only if the cancelled row was `booked`):** pick the waitlisted row for that class with the **earliest `bookedAt`** (FIFO). Set it to `booked` with `creditsUsed = class.creditCost`. Then, if that person has a membership with remaining `< 999`, subtract `creditCost` using `Math.max(0, remaining - cost)` — so a broke member still gets the seat. **No notification is written.** Unlimited (≥999) members are not decremented.

Cancelling a waitlisted row does **not** shuffle positions other than "this person is gone."

### Other booking procedures

| Procedure | Auth | Behavior |
|---|---|---|
| `bookings.mine` | protected | Join class. Default drops rows whose `startsAt < now`. `includePast: true` returns all statuses. |
| `bookings.waitlisted` | protected | Current user's waitlisted rows, with `position = 1 + count of waitlisted rows on that class with earlier bookedAt`. |
| `bookings.markAttended` | staff | Only `status === "booked"`. Sets `attended`, inserts a `checkins` row with `bookingId` and `source` (default `front_desk`). Waitlisted / already attended / cancelled → `BAD_REQUEST` `"Only confirmed bookings can be checked in."` |
| `bookings.rosterFor` | staff | All bookings for a class (any status), ordered by `bookedAt`. |
| `bookings.upcomingForMember` | staff | `booked` rows for that user, class not cancelled, `startsAt` in `[now, now + hoursAhead]` (default 2 hours). |
| `bookings.checkinCountFor` | staff | Count of checkin rows whose booking belongs to the class. Does not require `attended`. |

Kiosk page calls `markAttended` with `source: "kiosk"`. It still only checks in **member** bookings (`bookings.*`), not corporate.

---

## 4. Credits (member)

There is no `credits` router. All mutation of `memberships.creditsRemaining` happens in:

1. `plans.subscribe` — set to `plan.classCredits` (does not add to an existing pack).
2. `bookings.book` — subtract `creditCost` unless unlimited or waitlisted.
3. `bookings.cancel` — add `creditsUsed` back if the 12h rule + not unlimited.
4. Waitlist promotion inside `bookings.cancel` — subtract, floored at 0.

**Unlimited:** `creditsRemaining >= 999`. A plan that grants 999 credits is indistinguishable from infinity. Refunding onto a 998 balance can accidentally *create* unlimited; spending cannot cross the threshold downward because unlimited never decrements.

**Expired pack:** `endDate < today` is not bookable even if `status` is still `'active'` and credits remain. Nothing flips `status` to `'expired'`.

**Refund vs. original cost:** refund adds `booking.creditsUsed`, not "current class.creditCost". If staff later changed the class cost, the refund still uses what was stored on the booking.

---

## 5. Waitlists

Same table as bookings. Two independent queues exist: member (`bookings`) and corporate (`corporate_bookings`). They do not see each other.

**Join:** automatic when `book` finds confirmed count ≥ capacity. UI on `/schedule` still calls `bookings.book`; the button label changes to "Join waitlist" when `classes.list` says `full`.

**Position:** 1-based FIFO: `1 + count(waitlisted on that class with bookedAt < mine)`. Same-second joins all report position 1 (O27). Promotion still uses `orderBy(asc(bookedAt))` with no tie-break.

**Promotion trigger:** only `bookings.cancel` / `corporateBookings.cancel` of a **confirmed** (`booked`) row. Not triggered by: class cancel, reschedule, attendance, no-show, or capacity increase.

**Class cancel** (`classes.cancel`): confirmed member bookings become `cancelled`. Waitlisted member bookings are **left as `waitlisted`**. Corporate bookings are **untouched**. No credits refunded. No notifications.

---

## 6. Front desk / kiosk

| Page | Who (UI) | Procedures |
|---|---|---|
| `/kiosk` | admin or trainer (page-level; APIs are staff) | lookup → upcoming 2h booked classes → `markAttended` source `kiosk` |
| `/admin/attendance` | admin (nav); APIs are `adminProcedure` | `checkinsPerDay`, `topTrainers`, `noShowList` |
| Trainer `/trainer/schedule?classId=` | trainer | `rosterFor`, `checkinCountFor` |

Kiosk **warns** in the UI if the member's latest-by-`startDate` membership `endDate` is in the past, or credits remaining is 0. It does **not** block check-in. Server `markAttended` does not re-check membership or credits.

`upcomingForMember` only returns `booked` member bookings. A corporate employee with only a corporate booking will look like they have nothing to check in to.

---

## 7. Trainers

| Procedure | Auth | Behavior / errors |
|---|---|---|
| `trainers.upcomingClasses` | protected, then must be `role === "trainer"` | Future, not cancelled, `trainerId = me`. `FORBIDDEN` `"Only trainers can access this."` for everyone else (including admins). |
| `trainers.availability` | same | All availability rows for me, ordered by `dayOfWeek`. |
| `trainers.setAvailability` | same | Upsert by `(trainerId, dayOfWeek)`. Does not validate `startTime < endTime` or `HH:MM` format. |
| `trainers.removeAvailability` | same | Delete if present; always `{ success: true }`. |
| `trainers.checkAvailability` | protected, role trainer **or** admin | `{ available: boolean, reason? }`. Uses **UTC** `getUTCDay` / `getUTCHours` against stored `"HH:MM"` strings. Then scans **all** uncancelled classes for that trainer (including past) for interval overlap. |

`checkAvailability` is not called by any page. `classes.create` does **not** consult it — staff can schedule a trainer outside their window and overlapping another class.

Admin cannot call `upcomingClasses` / `setAvailability` (trainer-only after the protected check).

---

## 8. Revenue reports

All money is integer cents. Display (`formatMoney`) is INR, `cents/100`, **zero fraction digits** (rounds via `Intl`, not custom banker's rounding). Aggregation itself does not round.

**What counts as revenue:** `payments.status === 'paid'`. Pending, failed, and refunded are excluded. Corporate credit top-ups are **not** payments (they just increment `creditPoolBalance`) so they never appear in revenue.

| Procedure | Window | Aggregation |
|---|---|---|
| `admin.stats.revenueCents` | **all time** | `sum(amount_cents)` where paid |
| `admin.revenueByMonth` | all time | `strftime('%Y-%m', createdAt)`, paid, desc |
| `admin.revenueByMethod` | all time | group by method, paid, ordered by sum desc |
| `admin.refundCount` | all time | count of `status = refunded` (count of rows, not cents) |
| `admin.stats` other fields | members = all `role=member` (incl. inactive); active memberships = status active + endDate ≥ today; upcoming classes = `startsAt >= now` and not cancelled; checkins = all time; pending payments = count | |
| `admin.classUtilisation` | **no date filter**, `limit` default 10, **no orderBy** | booked count = status in `('booked','attended')` on **member** bookings only. `utilisation = booked/capacity` or 0 if capacity 0. |
| `admin.expiringMemberships` | endDate in `[today, today+14d]` and status active | |
| `admin.checkinsPerDay` | `date(checkedInAt) >= (local now − 14 days) date` | |
| `admin.topTrainers` | attended member bookings, `date(class.startsAt) >= local now−14d` | `classCount` = `count(distinct classId)`, `attendedCount` = count of those bookings. Inner-join trainer — classes with `trainerId` null are dropped. |
| `admin.noShowList` | `bookings.status = 'no_show'` in last 14 local days | No router **writes** `no_show`. Seed does, for past classes. |

Reports page `/admin/reports` sums `revenueByMonth` for "Total Revenue" (same paid-all-time figure, grouped then summed).

---

## 9. Company credit pools

| Procedure | Auth | Behavior / errors |
|---|---|---|
| `adminCompanies.list` | admin | all companies, newest first |
| `adminCompanies.getById` | admin | company + members + last 20 corporate bookings. `NOT_FOUND` `"Company not found."` |
| `adminCompanies.create` | admin | `{ name min 1, contactEmail email, creditPoolBalance int default 0 }`. Always `active: true`. Negative balance is allowed by zod (`int`, not `nonnegative`). |
| `adminCompanies.updateActive` | admin | toggle `active`. Does not cancel existing corporate bookings. |
| `adminCompanies.topUp` | admin | `{ amount: int positive }` added to balance. No payment row. |
| `adminCompanies.linkMember` | admin | user must exist and `role === "member"`. Duplicate pair → `CONFLICT` `"This member is already linked to this company."` Same user, different company: allowed. |
| `adminCompanies.unlinkMember` | admin | deletes the link row. Existing corporate bookings remain. |

**Pooling rules (in `corporateBookings`):**

- Company must be `active` and the user must have a `company_members` row. `.get()` — if the user is in two companies, **one arbitrary row** is used.
- Book requires `creditPoolBalance >= creditCost`. Waitlist still requires this even though waitlist does not deduct.
- There is **no pool expiry**. "Expired credit pool" in the product sense does not exist; deactivate the company instead. Deactivated company: `getCompanyForMember` filters `active = true`, so new books fail with `"You are not linked to an active company."`
- Deduct on confirmed book only. Refund on cancel if `hoursUntil >= 24` (not 12) and `creditsUsed > 0`.
- Promotion: FIFO on corporate waitlist only. Sets `booked` + `creditsUsed = creditCost`. Deducts only if `company.creditPoolBalance >= creditCost` **at deduct time** (after any refund on the cancelled booking). Otherwise the person is still confirmed and the pool is **not** reduced (free seat). A 24h+ cancel of a 2-credit booking onto a 0 pool refunds to 2, then promotion *can* charge. Unlike member promotion, it does **not** floor-subtract when the pool is short — it skips the deduct entirely.

No page calls `corporateBookings.book`. Schedule always uses `bookings.book`. Seed creates companies and links, but **zero** `corporate_bookings` rows.

---

## 10. Plans, payments, classes, auth, notifications, reschedule

### Plans

| Procedure | Notes |
|---|---|
| `plans.list` | public. Default hides `active=false`. Loads all rows then filters in JS. |
| `plans.subscribe` | protected. Inactive plan → `BAD_REQUEST` `"This plan is no longer available."` Missing → `NOT_FOUND`. Inserts a **new** active membership and a `paid` payment (`reference: PAY-${Date.now()}`). Does **not** cancel or freeze existing memberships. `endDate = today + durationDays` via local `setDate`, formatted `YYYY-MM-DD`. |
| `plans.create` / `setActive` | admin. No UI. `setActive` on a missing id returns `undefined`, does not throw. |

### Payments

| Procedure | Notes |
|---|---|
| `payments.mine` | own rows, newest first, with plan name via left joins (null plan name if membership missing). |
| `payments.all` | admin, default limit 100. |
| `payments.markPaid` | admin. Refunded cannot be marked paid. Missing → not found. **Pending or failed or already paid** can be set to paid (already-paid is a no-op-ish overwrite). |
| `payments.refund` | admin. Only `status === "paid"`. Sets refunded; if `membershipId` set, membership `status = 'cancelled'`. Does **not** restore credits, cancel future bookings, or refund cents to a processor. |

### Classes

| Procedure | Notes |
|---|---|
| `classes.list` | public. `booked` subquery = member bookings with `status='booked'` only (not attended, not corporate). `spotsLeft = max(0, capacity - booked)`, `full = booked >= capacity`. Filters `from`/`to` on `startsAt`; default excludes cancelled. |
| `classes.byId` | **public**. Returns class + full roster (names **and emails**). |
| `classes.create` | staff. No overlap / availability check. |
| `classes.update` | staff. Partial patch. Missing id → `NOT_FOUND`. Can set capacity below current booked count (no error). |
| `classes.cancel` | **admin only**. Sets `cancelled=true`. Member `booked` → `cancelled`. No credit refund, no corporate touch, no waitlist promotion, no notifications. |

### Auth

| Procedure | Notes |
|---|---|
| `auth.me` | public, returns `ctx.user` or `null` (full user row **including `passwordHash`**). |
| `auth.login` | email+password. Wrong credentials → `UNAUTHORIZED` `"Email or password is incorrect."` (no user-enumeration difference). Inactive → `FORBIDDEN` `"This account has been deactivated."` Sets cookie, 30-day session. Returns `{ id, name, role }` only. |
| `auth.register` | password min 6. Duplicate email → `CONFLICT`. Creates `role: member`. Does **not** log the user in. Returns `{ id, name }`. |
| `auth.logout` | protected. Deletes this token row + cookie. `{ ok: true }`. |

### Notifications

`unreadCount` / `list` / `markAllAsRead` are the signed-in user's inbox. `broadcast` inserts `type: announcement` for every `role === "member"` (including `active = false`). Empty title/message are allowed (zod `z.string()` with no min).

### Reschedule (`FREE_RESCHEDULE_HOURS = 4`)

Comment in code says this is "more generous than cancellation." **It is not** — 4h is tighter than the 12h cancel window. You can still cancel for a refund 12h out, but you cannot reschedule inside 4h.

`reschedules.reschedule`:

- Must own the booking (staff cannot reschedule someone else).
- Source must be `booked` or `waitlisted`.
- Target: same **name** string, different id, not started, not cancelled.
- Cannot already have booked/waitlisted on the target.
- New booking copies `creditsUsed` from the old one (no extra charge, no refund, ignores target `creditCost`).
- Old booking set to `cancelled`. **Does not run waitlist promotion** on the old class.
- If target is full, new status is `waitlisted` but `creditsUsed` is still copied (so a waitlisted reschedule can show `creditsUsed > 0`, unlike a normal waitlist join).
- Does not check that the source class itself isn't cancelled.

`validateReschedule` repeats the same checks but returns `{ valid, reason }` / `{ valid: true, targetIsFull }` instead of throwing. **No page calls it**; the modal calls `reschedule` directly.

---

## 11. Pages → procedures (UI surface)

| Route | Procedures used |
|---|---|
| `/` | none |
| `/login` | `auth.login` |
| `/schedule` | `classes.list`, `bookings.book` |
| `/plans` | `plans.list`, `plans.subscribe` |
| `/dashboard` | `members.profile`, `bookings.mine`, `bookings.cancel`, `reschedules.history` |
| `/waitlist` | `bookings.waitlisted`, `bookings.cancel` |
| `/notifications` | `notifications.list`, `markAllAsRead` |
| `/kiosk` | `members.lookupByEmailOrPhone`, `members.byId`, `bookings.upcomingForMember`, `bookings.markAttended` |
| `/trainer/schedule` | `trainers.upcomingClasses`, availability CRUD, `bookings.rosterFor`, `checkinCountFor` |
| `/admin` | `admin.stats`, `classUtilisation`, `payments.all` |
| `/admin/reports` | revenue month/method, expiring, refundCount |
| `/admin/attendance` | checkinsPerDay, topTrainers, noShowList |
| `/admin/announcements` | `notifications.broadcast` |
| `/admin/companies` | `adminCompanies.list/create` |
| `/admin/companies/[id]` | getById, topUp, updateActive, link/unlink, `members.search` |

**Defined but unused by any page:** `auth.register`, `members.updateProfile/setActive/setRole`, `plans.create/setActive`, `classes.byId/create/update/cancel`, `bookings.rosterFor` is used, `corporateBookings.*` (entire router), `trainers.checkAvailability`, `payments.mine/markPaid/refund`, `reschedules.validateReschedule`, `admin.stats` used.

---

## 12. Edge-case traces (actual path)

| Scenario | What happens |
|---|---|
| 0 credits, class has space | `book` → `FORBIDDEN` `"Not enough class credits remaining."` |
| 0 credits, class full | Same error. Cannot waitlist. |
| Unlimited (≥999), class full | Waitlisted, credits unchanged. |
| Class full (member count) | Member waitlisted. Corporate `book` still counts only corporate confirmed rows, so it may confirm and overfill the room. |
| Last spot, two concurrent `book` calls | No transaction / no `SELECT FOR UPDATE`. Both can see count = capacity−1 and both insert `booked`. Application unique constraint does not exist. |
| Cancel confirmed ≥12h out | Credit returned (if not unlimited). Oldest waitlisted member promoted and charged (floored at 0). |
| Cancel confirmed <12h out | No credit return. Promotion still happens. |
| Cancel waitlist | No refund, no promotion. |
| Cancel after attended | `BAD_REQUEST` `"This booking is no longer active."` |
| Class cancelled by admin | Member `booked` → cancelled, no refund. Waitlist left waitlisted. Corporate untouched. |
| Membership ended but status still `active` | Cannot book. Kiosk can still check in an already-booked class. |
| Subscribe twice | Two active memberships. Book uses the one with later `endDate`. |
| Payment refund | Membership status `cancelled`. Future bookings remain `booked`. Credits stay on the cancelled row (and won't be chosen by `activeMembershipFor` because status ≠ active). |
| Corporate pool 0 | Cannot book or waitlist. |
| Corporate pool short on promotion | Promote to `booked` anyway, skip deduct. |
| Company deactivated mid-waitlist | Promotion still uses `next.companyId` and will confirm; new books fail. |
| Reschedule onto a full same-name class | New row waitlisted, old cancelled, **no promotion** on the old class (spot may sit empty while a waitlist exists). |
| `no_show` | Only created by seed. No staff action marks no-show. Report can be empty after a `db:reset` of only future data… seed does create past no-shows. |
| Frozen membership | Schema only. Cannot get there through the API. |

---

## 13. Oddities (do not fix yet)

For each: (a) what's odd, (b) likely intent, (c) recommendation.

| ID | (a) What's odd | (b) Likely intent | (c) Rec |
|---|---|---|---|
| **O1** | Member and corporate booking tables each compare **their own** confirmed count to `classes.capacity`. A class can be double-sold. `classes.list.full` ignores corporate. | One shared room capacity. | Leave + document. Fixing changes who gets a seat. |
| **O2** | Waitlist promotion charges with `Math.max(0, remaining - cost)` so a member with 0 credits still gets the spot. | Probably: don't leave the seat empty; or probably: skip if they can't pay. Unclear. | Leave. Changing it is a business rule. |
| **O3** | Corporate promotion confirms even when the pool cannot cover the cost, and then **doesn't charge**. | Probably skip promotion, or charge into negative. | Leave. |
| **O4** | `classes.cancel` does not refund, notify, promote, or touch corporate bookings. Notification type `class_cancelled` exists only in seed. | Refund + notify + cancel everyone. | Leave. Large behavior change. |
| **O5** | `auth.me`, `members.updateProfile`, `setActive`, `setRole` return `passwordHash`. `byId` strips it. | Never return the hash. | **Ask.** Stripping changes a return shape. Security vs. freeze-behavior. |
| **O6** | `plans.subscribe` stacks active memberships. | Replace or refuse a second pack. | Leave. |
| **O7** | Reschedule comment says "more generous than cancel" but 4h < 12h. Reschedule does not promote the old class waitlist. | Promote on the vacated seat; 4h vs 12h may be intentional (reschedule is a *privilege* with a tighter cutoff). | Leave both. Comment is wrong; behavior may be intended. |
| **O8** | Reschedule copies `creditsUsed` onto a waitlisted target. Normal waitlist join uses 0. | Recalculate against target cost / 0 if waitlisted. | Leave. |
| **O9** | No DB transaction around book/cancel/promote. Last-spot race can overbook. | Serialize / unique remaining seats. | Leave. Fixing needs locking and changes race outcomes. |
| **O10** | `corporateBookings.markAttended` inserts checkin with `bookingId: null` and **ignores `source`**. Member path writes both. | Same as member check-in. | Leave (unused by UI). |
| **O11** | `classes.byId` is public and includes emails. | Staff-only roster. | Leave. |
| **O12** | `trainers.checkAvailability` uses UTC against times that look like local wall-clock. | Studio-local timezone. | Leave. Unused by UI; changing it would flip true/false. |
| **O13** | `UNLIMITED_CREDITS = 999` magic threshold. | Explicit `unlimited` flag on the plan. | Leave. |
| **O14** | Schema `frozen` / `expired` membership statuses and booking `no_show` are almost never written by routers (`no_show` only via seed). | Admin freeze, auto-expire job, staff no-show button. | Leave. Dead enum values. |
| **O15** | `notifications.broadcast` targets all members, including deactivated, and the variable is named `activeMembers`. | Active members only. | Leave. |
| **O16** | `getCompanyForMember` + multi-company links: `.get()` is undefined which company pays. | One company per member, or an explicit picker. | Leave. |
| **O17** | Refunding a payment cancels the membership but leaves bookings standing. | Cancel or keep with remaining credits. | Leave. |
| **O18** | Credit check applies to waitlist join, even though waitlist is free until promotion. | Allow waitlist at 0 credits. | Leave. |
| **O19** | `members.profile` membership is latest `endDate` regardless of status. | Latest *active* pack. | Leave. |
| **O20** | `payments.markPaid` allowed on already-paid; `plans.setActive` on missing id returns `undefined` not NOT_FOUND. | Idempotent vs. strict. | Leave. |
| **O21** | Entire `corporateBookings` router has no member UI; schedule always bills the personal pack even if the user is a company employee. | Toggle "book on company pool". | Leave. Product hole, not a silent bug in the procedure. |
| **O22** | `hoursUntil` / `addDays` mix local `Date` with UTC-sliced seed timestamps. DST and timezone can shift "today" and "already started." | One timezone (studio local or UTC). | Leave. Pervasive. |
| **O23** | `admin.classUtilisation` has no `orderBy` — "top 10" is insertion order. | Highest utilisation or upcoming. | Leave. |
| **O24** | Waitlist promotion does not insert a `waitlist_promotion` notification (seed has examples). | Notify on promote. | Leave. |
| **O25** | `admin.classUtilisation` subquery compiles to `where "class_id" = "id"` inside `bookings`, so occupancy is almost always 0. `classes.list` has a `leftJoin` so drizzle qualifies `classes.id` and that count works. | Correlated occupancy for booked+attended. | Leave. Fixing it changes the admin dashboard numbers. |
| **O26** | `z.string().email()` runs before `toLowerCase().trim()`, so `"  a@b.co "` never logs in. | Trim then validate. | Leave. |
| **O27** | Waitlist `position` uses `bookedAt < mine`, so two joins in the same second both report position 1. | Tie-break on id. | Leave. |

---

## 14. What I am not guessing about

I did not run a concurrency test; O9 is from the absence of a transaction around the read of `count(*)` and the insert. I did not measure SQLite WAL vs. multiple Next workers. Everything else in this file is a straight-line read of the TypeScript that shipped on `c33f54c`.
