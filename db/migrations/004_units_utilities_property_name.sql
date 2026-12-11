-- 004 (M2): unit utilities and the property name shown on public pages.
-- The Unit Form (screen L) has Utilities checkboxes and the public unit page (AP) shows utilities,
-- but the seed's units table has no column for them. Existing units get water and power, as the
-- public page design shows for every unit ("Water and power, billed monthly").
ALTER TABLE units ADD COLUMN IF NOT EXISTS utilities TEXT[] NOT NULL DEFAULT '{}';
UPDATE units SET utilities = ARRAY['water','power'] WHERE utilities = '{}';

-- The public page header reads "[Property name], Naga City". The seed has no setting for it.
INSERT INTO settings (key, value, description)
VALUES ('property_name', 'RentTrack Demo Plaza', 'Property name shown on public pages')
ON CONFLICT (key) DO NOTHING;
