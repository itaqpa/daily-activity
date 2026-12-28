CREATE TABLE IF NOT EXISTS kepuasan_responses (
  id bigserial PRIMARY KEY,
  form_id uuid NOT NULL REFERENCES kepuasan_forms(id) ON DELETE CASCADE,
  answers jsonb NOT NULL,
  source text NOT NULL DEFAULT 'Publik',
  submitted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kepuasan_responses_form_idx ON kepuasan_responses(form_id);

ALTER TABLE kepuasan_forms ADD COLUMN IF NOT EXISTS response_count int NOT NULL DEFAULT 0;

-- Migrate existing answers into responses table
INSERT INTO kepuasan_responses (form_id, answers, source, submitted_at)
SELECT id, answers, COALESCE(source, 'Manual'), COALESCE(submitted_at, now())
FROM kepuasan_forms WHERE answers IS NOT NULL
ON CONFLICT DO NOTHING;

UPDATE kepuasan_forms SET response_count = 1 WHERE answers IS NOT NULL AND response_count = 0;
