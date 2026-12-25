-- Adds users and task ownership. Safe to run more than once, and never deletes data.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL CHECK (btrim(name) <> ''),
  email         VARCHAR(254) NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
  password_hash VARCHAR(100) NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Only creates the table on a fresh database; an existing one is left as it is
CREATE TABLE IF NOT EXISTS tasks (
  id          SERIAL PRIMARY KEY,
  title       VARCHAR(255) NOT NULL,
  description TEXT,
  priority    VARCHAR(20) DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High')),
  status      VARCHAR(20) DEFAULT 'Todo' CHECK (status IN ('Todo', 'In Progress', 'Completed')),
  due_date    DATE,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Deleting a user deletes that user's tasks
ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users (id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS tasks_user_id_idx ON tasks (user_id);

-- Require an owner once every task has one. Tasks created before authentication have
-- none: they are kept, but no user can see them until they are assigned (see README).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM tasks WHERE user_id IS NULL) THEN
    ALTER TABLE tasks ALTER COLUMN user_id SET NOT NULL;
  END IF;
END
$$;
