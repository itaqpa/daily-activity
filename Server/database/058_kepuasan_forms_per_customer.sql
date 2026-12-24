ALTER TABLE kepuasan_forms ADD COLUMN IF NOT EXISTS customer_no text;
CREATE UNIQUE INDEX IF NOT EXISTS kepuasan_forms_customer_period_idx ON kepuasan_forms(customer_no, period);
