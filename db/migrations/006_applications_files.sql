-- M4: applications and verification (03 5.6 to 5.15, 10.11).

-- Uploaded files live in the database, not on disk: private by default (served only through an RBAC route) and they
-- survive redeploys on hosts without a persistent disk. Files staged during the public application have no owner
-- until the application is submitted; unclaimed ones are deleted by the sessions job after a day.
CREATE TABLE IF NOT EXISTS stored_files (
  key           TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  mime          TEXT NOT NULL,
  size_bytes    INTEGER NOT NULL CHECK (size_bytes > 0),
  data          BYTEA NOT NULL,
  claimed       BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by   INTEGER REFERENCES users(id),
  created_at    TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Fields on screen AH that the seed has no column for.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS home_address   TEXT;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS permit_type    TEXT CHECK (permit_type IN ('new', 'renewal', 'special', 'amended', 'later'));
ALTER TABLE applications ADD COLUMN IF NOT EXISTS permit_no      TEXT;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS permit_expires DATE;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS representative BOOLEAN NOT NULL DEFAULT FALSE;
-- 03 5.15 step 7: a resubmitted application goes to the end of the queue.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS resubmitted_at TIMESTAMP;

-- A required document the applicant never uploaded can be sent back as "needs fix" before any file exists.
ALTER TABLE documents ALTER COLUMN file_key DROP NOT NULL;
-- Remember the file name shown to the applicant and staff.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS file_name TEXT;
