-- 001: server-side sessions (08 D12) and password reset tokens (03 2.2, 2.3).
CREATE TABLE IF NOT EXISTS sessions (
  id           TEXT PRIMARY KEY,                 -- sha256 of the cookie token, never the token itself
  user_id      INT NOT NULL REFERENCES users(id),
  ip_address   TEXT,
  user_agent   TEXT,
  remember     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMP NOT NULL,
  last_seen_at TIMESTAMP NOT NULL,
  revoked_at   TIMESTAMP,
  revoked_reason TEXT
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id),
  token_hash  TEXT NOT NULL UNIQUE,              -- sha256 of the emailed token
  created_at  TIMESTAMP NOT NULL,
  expires_at  TIMESTAMP NOT NULL,
  used_at     TIMESTAMP
);
