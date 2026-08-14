-- Additive credit-top-up log. Does not ALTER memberships or payments.

CREATE TABLE IF NOT EXISTS member_topups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  membership_id INTEGER NOT NULL REFERENCES memberships(id),
  credits_added INTEGER NOT NULL,
  credits_balance_after INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'member-initiated',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
