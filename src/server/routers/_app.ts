import { router } from "../trpc";
import { authRouter, membersRouter } from "../identity/router";
import { notificationsRouter } from "../inbox/router";
import { plansRouter, classesRouter } from "../catalog/router";
import { bookingsRouter } from "./bookings";
import { paymentsRouter } from "./payments";
import { adminRouter } from "./admin";
import { trainersRouter } from "../studio/router";
import { corporateBookingsRouter } from "./corporate-bookings";
import { adminCompaniesRouter } from "./admin-companies";
import { reschedulesRouter } from "./reschedules";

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
});

export type AppRouter = typeof appRouter;
