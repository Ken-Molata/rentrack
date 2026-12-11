-- Team decision 2026-12-11: the government ID is uploaded as two files, front then back.
ALTER TABLE documents DROP CONSTRAINT IF EXISTS documents_doc_type_check;
ALTER TABLE documents ADD CONSTRAINT documents_doc_type_check CHECK (doc_type IN ('government_id','government_id_back','selfie_with_id','dti','sec','cda',
  'bir_2303','barangay_clearance','business_permit','sanitary_permit','fsic','authorization_letter'));
-- Applications from before the change hold the whole ID in one file; only new ones need a separate back.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS id_two_sides BOOLEAN NOT NULL DEFAULT FALSE;
