-- M6: reservations and proof of payment (03 4.8, 4.9; 08 D10).

-- Screen AR shows the receipt's file name; the seed stores only the key. Seeded proofs have no stored file.
ALTER TABLE payment_proofs ADD COLUMN IF NOT EXISTS file_name TEXT;
CREATE INDEX IF NOT EXISTS payment_proofs_vendor_idx ON payment_proofs (vendor_id, submitted_at);
CREATE INDEX IF NOT EXISTS payment_proofs_ref_idx ON payment_proofs (upper(reference));
