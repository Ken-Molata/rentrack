-- 003: vendor preference "Email me payment and permit reminders" (screen AA). The seed has no column for it.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_reminders BOOLEAN NOT NULL DEFAULT TRUE;
