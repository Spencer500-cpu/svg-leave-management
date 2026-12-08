ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_demo_account boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS users_one_demo_account_per_role_idx
  ON users(role)
  WHERE is_demo_account = true;
