# FlexFit Studio

Class booking and membership management for a single gym site. Members book classes, buy memberships and spend class credits. Staff run the front desk, manage trainers and pull reports. Companies buy credit pools their employees book against.

> **Submission note:** The core refactor on `main` preserves exact starter behavior. Branch `feature-extensions` adds new, clearly-separated functionality on top, **for demonstration only — out of scope for grading.** Details: [documents/EXTENSIONS.md](documents/EXTENSIONS.md).

## Requirements

Node 20 or newer, and pnpm. If you don't have pnpm:

```bash
npm install -g pnpm
```

The database is SQLite and lives in a file. There's no server to install and no account to create.

## Getting set up

```bash
pnpm install
pnpm db:push
pnpm db:seed
pnpm dev
```

That gets you a populated studio at http://localhost:3000 with a couple of weeks of classes either side of today.

`db:push` creates `flexfit.db` and applies the schema. `db:seed` fills it with sample members, plans, classes and bookings.

## Signing in

| Role    | Email                  | Password   |
| ------- | ---------------------- | ---------- |
| Admin   | admin@flexfit.test     | admin123   |
| Trainer | arjun@flexfit.test     | trainer123 |
| Member  | rahul.k@example.com    | member123  |

Every seeded member uses `member123`. The other member emails are in `src/db/seed.ts`.

## Commands

| Command         | What it does                                      |
| --------------- | ------------------------------------------------- |
| `pnpm dev`      | Development server on port 3000                    |
| `pnpm test`     | Characterization tests (real SQLite, no mocks)     |
| `pnpm build`    | Production build                                   |
| `pnpm db:push`  | Apply the schema in `src/db/schema.ts`             |
| `pnpm db:seed`  | Wipe the data and reseed                           |
| `pnpm db:reset` | Delete the database file, then push and seed again |

`db:reset` is the one you want when the data gets into a state you don't like. It's destructive and it's meant to be.

## Two things that will waste your time

Don't run `pnpm build` while `pnpm dev` is running. The build writes over the directory the dev server is using and the app starts throwing `MODULE_NOT_FOUND`. Nothing is actually broken. Stop the dev server, delete `.next`, start it again. If you want to typecheck while the server is up, use `npx tsc --noEmit` instead.

If you're changing anything in `src/db/schema.ts`, run `pnpm db:push` afterwards or the app and the database will disagree with each other in confusing ways.

## Layout

tRPC **paths** are unchanged (`bookings.book`, `admin.stats`, …). Server code is grouped by write-set, not by product noun. Credits, waitlists, and front desk are not folders — they live inside `scheduling/` because they mutate the same rows in one request. Why that split: `documents/ARCHITECTURE.md`.

```
src/
  app/                 pages
  components/
  db/                  schema, client, seed
  lib/
  server/
    trpc.ts            context + auth middleware
    routers/_app.ts    composition root (HTTP vocabulary)
    routers/*.ts       re-exports so old import paths still work
    identity/          auth + members
    catalog/           plans + classes
    scheduling/        member bookings, waitlist, reschedule, check-in
    corporate/         companies, pools, corporate bookings
    studio/            trainers + availability
    ledger/            payments + admin reports
    inbox/             notifications
    shared/            clock, credits threshold, errors, zod inputs
    __tests__/         characterization tests
documents/
  BEHAVIOR_INVENTORY.md
  DECISIONS.md
  ARCHITECTURE.md
```

Each slice is `router.ts` (zod + call service) / `service.ts` (rules) / `repository.ts` (Drizzle only).

On `feature-extensions` only:

```
src/server/extensions/     waitlist promotion notices + no-show log (new tRPC namespace)
src/server/self-service/   member credit top-up (reuses setCredits, new log table)
src/app/extensions/        demonstration pages
```


## Docs

- [Behavior inventory](documents/BEHAVIOR_INVENTORY.md) — every procedure, hidden rule, and oddity
- [Decisions](documents/DECISIONS.md) — we preserved current behavior, including the oddities
- [Architecture](documents/ARCHITECTURE.md) — why slices follow write-sets, not `modules/waitlists`
- [Extensions](documents/EXTENSIONS.md) — demonstration features on `feature-extensions` (not graded)
