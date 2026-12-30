-- Gambar feedback (PNG jawaban survei) disimpan di database, bukan bucket.
-- Link berlaku selama data induknya ada: terhapus otomatis bila form atau responsnya dihapus.
CREATE TABLE IF NOT EXISTS kepuasan_feedback_images (
  id text PRIMARY KEY,
  form_id uuid NOT NULL REFERENCES kepuasan_forms(id) ON DELETE CASCADE,
  response_id bigint REFERENCES kepuasan_responses(id) ON DELETE CASCADE,
  content_type text NOT NULL DEFAULT 'image/png',
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kepuasan_feedback_images_form_idx ON kepuasan_feedback_images(form_id);
