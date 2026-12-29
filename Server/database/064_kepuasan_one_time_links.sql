CREATE TABLE IF NOT EXISTS kepuasan_form_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id uuid NOT NULL REFERENCES kepuasan_forms(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  token text NOT NULL,
  link_code char(4) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  revoked_at timestamptz,
  created_by integer REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT kepuasan_form_link_code_digits CHECK (link_code ~ '^[0-9]{4}$'),
  CONSTRAINT kepuasan_form_link_code_unique UNIQUE (form_id, link_code)
);

CREATE INDEX IF NOT EXISTS kepuasan_form_links_form_created_idx
  ON kepuasan_form_links(form_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS kepuasan_form_links_one_open_idx
  ON kepuasan_form_links(form_id)
  WHERE used_at IS NULL AND revoked_at IS NULL;

-- Simpan tautan lama sebagai riwayat nonaktif. Tautan lama tidak bisa
-- dijadikan sekali pakai secara retroaktif karena mungkin pernah dipakai berkali-kali.
INSERT INTO kepuasan_form_links(form_id, token_hash, token, link_code, created_at, expires_at, used_at, revoked_at)
SELECT f.id,
       f.token_hash,
       f.token,
       COALESCE(substring(f.token from '([0-9]{4})$'), lpad((floor(random()*9000)+1000)::int::text,4,'0')),
       COALESCE(f.submitted_at, now()),
       COALESCE(f.expires_at, now()),
       CASE WHEN f.answers IS NOT NULL THEN COALESCE(f.submitted_at, now()) END,
       now()
  FROM kepuasan_forms f
 WHERE f.token_hash IS NOT NULL
ON CONFLICT (token_hash) DO NOTHING;

ALTER TABLE kepuasan_forms
  ADD COLUMN IF NOT EXISTS link_used_at timestamptz,
  ADD COLUMN IF NOT EXISTS link_revoked_at timestamptz;

UPDATE kepuasan_forms f
   SET link_used_at = l.used_at,
       link_revoked_at = l.revoked_at
  FROM kepuasan_form_links l
 WHERE l.form_id = f.id
   AND l.id = (SELECT l2.id FROM kepuasan_form_links l2 WHERE l2.form_id = f.id ORDER BY l2.created_at DESC LIMIT 1);
