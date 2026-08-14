import { router } from "../trpc";
import { authRouter, membersRouter } from "../identity/router";
import { notificationsRouter } from "../inbox/router";
import { plansRouter, classesRouter } from "../catalog/router";
import { bookingsRouter, reschedulesRouter } from "../scheduling/router";
import { paymentsRouter, adminRouter } from "../ledger/router";
import { trainersRouter } from "../studio/router";
import { corporateBookingsRouter, adminCompaniesRouter } from "../corporate/router";
import { extensionsRouter } from "../extensions/router";
import { selfServiceRouter } from "../self-service/router";

export const appRouter = router({
  auth: authRouter,
  members: membersRouter,
  plans: plansRouter,
  classes: classesRouter,
  bookings: bookingsRouter,
  reschedules: reschedulesRouter,
  corporateBookings: corporateBookingsRouter,
  payments: paymentsRouter,
  admin: adminRouter,
  adminCompanies: adminCompaniesRouter,
  notifications: notificationsRouter,
  trainers: trainersRouter,
  extensions: extensionsRouter,
  selfService: selfServiceRouter,
});

export type AppRouter = typeof appRouter;
