-- 005 (M3): fields the ledger screens show that the seed has no column for.
-- payments.notes: the Record Payment modal (screen D) has an optional Notes field (200 characters).
-- payments.adjusts_payment_id / adjusts_charge_id: an adjustment "references the original entry" (03 4.5 step 2,
--   10.3 step 4). A reversal points to a payment, a penalty waiver to a charge.
-- charges.description: the Add Charge drawer (screen O) has "Description · Shown on the vendor's statement".
ALTER TABLE payments ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS adjusts_payment_id INTEGER REFERENCES payments(id);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS adjusts_charge_id INTEGER REFERENCES charges(id);
ALTER TABLE charges ADD COLUMN IF NOT EXISTS description TEXT;

-- The seed's only adjustment, ADJ-0007 ("Duplicate entry of OR-2026-1118"), reverses OR-2026-1118.
UPDATE payments a SET adjusts_payment_id = p.id
  FROM payments p
 WHERE a.reference = 'ADJ-0007' AND p.reference = 'OR-2026-1118' AND a.adjusts_payment_id IS NULL;
