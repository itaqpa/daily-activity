ALTER TABLE install_v2_manpower
  ADD COLUMN IF NOT EXISTS active_from DATE,
  ADD COLUMN IF NOT EXISTS active_until DATE;

CREATE TABLE IF NOT EXISTS install_v2_day_manpower_status (
  day_id TEXT NOT NULL REFERENCES install_v2_days(id) ON DELETE CASCADE,
  manpower_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('off', 'finished')),
  PRIMARY KEY (day_id, manpower_id)
);
