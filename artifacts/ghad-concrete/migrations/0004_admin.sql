CREATE TABLE IF NOT EXISTS auth_users (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  username TEXT UNIQUE,
  password_hash TEXT,
  salt TEXT,
  activation_hash TEXT,
  activation_expires INTEGER,
  CHECK (
    (username IS NULL AND password_hash IS NULL AND salt IS NULL AND activation_hash IS NOT NULL AND activation_expires IS NOT NULL)
    OR (username IS NOT NULL AND password_hash IS NOT NULL AND salt IS NOT NULL AND activation_hash IS NULL AND activation_expires IS NULL)
  )
);
