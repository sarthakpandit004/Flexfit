-- Additive extension tables only. No ALTER on existing tables.
-- Applied via drizzle-kit push from src/db/schema.ts; this file is the reviewable migration.

CREATE TABLE IF NOT EXISTS waitlist_watches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  class_id INTEGER NOT NULL REFERENCES classes(id),
  watched_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS waitlist_promotion_notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  class_id INTEGER NOT NULL REFERENCES classes(id),
  class_name TEXT NOT NULL,
  class_starts_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,
  confirmed_at TEXT,
  email_stub TEXT
);
