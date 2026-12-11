-- M7: violations and standing (03 10.1 to 10.10).

-- 10.2 step 2: a manual violation may carry a photo. 10.8 step 1: a dispute may carry proof.
ALTER TABLE violations ADD COLUMN IF NOT EXISTS file_key TEXT REFERENCES stored_files(key);
ALTER TABLE violations ADD COLUMN IF NOT EXISTS file_name TEXT;
ALTER TABLE disputes ADD COLUMN IF NOT EXISTS file_key TEXT REFERENCES stored_files(key);
ALTER TABLE disputes ADD COLUMN IF NOT EXISTS file_name TEXT;
-- One dispute per violation (08 D18).
CREATE UNIQUE INDEX IF NOT EXISTS disputes_one_per_violation ON disputes (violation_id);
CREATE INDEX IF NOT EXISTS violations_vendor_idx ON violations (vendor_id, recorded_at);

-- 10.5 and 10.7: when and why a vendor was suspended (lift needs "a new permit approved" since then).
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMP;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS suspend_reason TEXT;

-- Screen AN "Keep former vendors (years)" has no key in the seed.
INSERT INTO settings (key, value) VALUES ('former_vendor_retention_years', '5') ON CONFLICT (key) DO NOTHING;
