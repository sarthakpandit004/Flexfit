# UX Audit — FlexFit Studio

**Scope:** presentation only. No tRPC inputs, routes, or server error strings change.
**Baseline look:** dark theme, ad-hoc CSS variables, two incomplete button systems (`.btn` in `globals.css` vs undefined `btn-sm` / `btn-outline` / `btn-danger` / `--bg-secondary` / `--fg`).

---

## Cross-cutting

| Issue | Where | Severity |
|---|---|---|
| No visible `:focus-visible` ring | All interactive controls | A11y |
| `btn-sm`, `btn-outline`, `btn-danger` referenced but **not defined** | Admin, kiosk, trainer, companies | Visual inconsistency |
| `--bg-secondary` and `--fg` used but **never defined** | Kiosk search, trainer time inputs | Broken/invisible fields |
| Loading is a single muted sentence | Almost every page | Missing hierarchy |
| Success after book/cancel/check-in is silent or a one-off banner | Schedule, waitlist, dashboard cancel | Missing feedback |
| Nav overflows on narrow viewports | `NavBar` is a single `flex` row with many links | Responsive |
| Hardcoded hex (`#f87171`, `#3a2a1a`, `#ef4444`) mixed with tokens | Errors, Full badge, danger text | Inconsistent color |
| Emoji as the only notifications icon (`🔔`) | Nav | A11y (no accessible name beyond the link) |
| Login labels not wired with `htmlFor` | Login | A11y |
| Kiosk search has placeholder only, no `<label>` | Kiosk | A11y |
| Modal overlay not a dialog (no `role`, no Escape, click-outside closes) | Reschedule | A11y (presentation of the same close action is OK; adding Escape is keyboard nav) |
| Primary green on dark (`#4ade80` on `#0f1115`) is OK; muted `#8b93a3` on `#0f1115` is borderline | Global | Contrast |

---

## Page notes

### Home `/`
Hero + three room cards. Fine hierarchy. CTAs are clear. No loading (static).

### Login `/login`
Has error display. No `htmlFor`. Demo accounts are useful. Input styling uses `.input` (good) unlike later admin forms that use raw `border rounded`.

### Schedule `/schedule`
Row-per-class. **No empty state** if the list is empty. **No success** after Book / Join waitlist. Error is a red panel (keep the *message*). Full badge is amber-on-brown, not a shared status pill. Book vs Join waitlist is the same primary button — meaning is only in the label (keep labels). Disabled when signed out with no explanation except a line at the bottom.

### Dashboard `/dashboard`
Membership is a 4-column dl (good). Status is raw text (`active`). Cancel has no success toast (reschedule does). Empty: "No upcoming bookings." Loading: "Loading...". `booked` vs `waitlisted` is easy to miss (tiny uppercase muted).

### Plans `/plans`
Card grid is the strongest layout in the app. Success + error exist. No empty state if `plans` is []. Subscribe disabled when signed out — label already says "Sign in to subscribe" (keep).

### Waitlist `/waitlist`
Position badge exists but is a one-off style. Empty copy is clear. Leave waitlist has no success confirmation. No skeleton.

### Kiosk `/kiosk`
Staff-only copy. Search uses undefined CSS vars. Check-in success banner exists. Warnings for expired / 0 credits exist. **Select** then **Check in** is a two-step flow that is not labeled as such. Lookup error shows "Member not found" (client-chosen; keep that string). `btn-sm` undefined.

### Trainer `/trainer/schedule`
Upcoming classes + weekly availability. Time inputs use undefined vars (likely unreadable). No success after Save/Remove availability. Empty class list exists. Editing row can overflow on mobile.

### Admin `/admin`
Stat tiles are a wall of equal-weight numbers — Revenue should be visually primary. Utilisation list has no empty state. Payments show raw `status` text. Link row (`Reports`, `Corporate`, `Announcement`) will wrap poorly. **No refund control on this page** (API exists; we will not add a refund button).

### Reports `/admin/reports`
Four equal tiles then two flat lists. Month vs method are not visually distinct. No bars/relative scale for month amounts. Empty states exist. Loading is a sentence.

### Attendance `/admin/attendance`
Same tile+list pattern. No-shows dump four lines of muted text with no grouping. Denied state is a sentence.

### Announcements `/admin/announcements`
Form works. Inputs don't use `.input`. Success/error exist. Submit disabled when empty (keep).

### Companies list + detail
Create form uses raw inputs. Active/Inactive uses `text-green-600` / `text-red-600` which is poor on a dark background. Top-up / link member have no success toast. `btn-danger` undefined so Deactivate looks like a default button.

### Notifications `/notifications`
Unread opacity trick. Bell in nav has no text. Empty exists.

### Reschedule modal
No focus trap. Selected row uses a blue border (`#3b82f6`) that appears nowhere else. Empty copy exists.

---

## First-time-user confusion

1. Schedule "Book" on a full class actually waitlists — only the button label changes; no confirmation of *which* outcome happened.
2. Dashboard status `booked` vs `waitlisted` is easy to miss.
3. Credits `999` is shown as "Unlimited" on dashboard but kiosk treats `=== 0` only — already product logic; we only badge the displayed number.
4. Admin utilisation percents are often 0 (known query behavior). We must **not** "fix" the number; we can still show it as a muted bar.

---

## Plan for the visual pass

1. Design tokens + primitives (Button variants that actually exist, Card, Badge, Empty, Skeleton, Toast).
2. Front desk / trainer (kiosk, trainer schedule).
3. Revenue / admin overview / attendance.
4. Member booking (home, login, schedule, dashboard, plans).
5. Waitlist + notifications.
6. Admin companies + announcements (money-adjacent: no new actions).

Each step: restyle only → `pnpm test` → commit.

---

## Applied (visual pass)

Shared primitives live in `src/components/ui/` and tokens in `src/app/globals.css`. Characterization tests: **65/65 green** after the pass.

| Flow | What changed visually |
|---|---|
| Kiosk / trainer | Labels, defined button variants, readable time inputs, skeletons, success toasts |
| Admin / reports / attendance | Stat tiles with revenue/check-in emphasis, relative bars, payment status badges |
| Member booking | Status pills, empty/loading states, book/cancel toasts, focusable login labels |
| Waitlist | Queue badge + leave-waitlist toast |
| Companies / announcements | Shared inputs, Active/Inactive badges, destructive Deactivate styling |

No tRPC inputs, routes, or server error strings were changed. There is still no refund button on admin (the API exists; adding one would be a behavior change).

