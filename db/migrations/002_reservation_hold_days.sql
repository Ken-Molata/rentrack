-- 002: reservation hold length as a setting (08 D7, 01 section 6).
INSERT INTO settings (key, value, description)
VALUES ('reservation_hold_days', '3', 'Days a reserved unit is held for the reservation fee')
ON CONFLICT (key) DO NOTHING;
