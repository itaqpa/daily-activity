CREATE TABLE IF NOT EXISTS purchasing_purchaser_aliases (
  id BIGSERIAL PRIMARY KEY,
  purchaser_id BIGINT NOT NULL REFERENCES purchasing_purchasers(id) ON DELETE CASCADE,
  alias VARCHAR(200) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS purchasing_purchaser_alias_norm_uq
  ON purchasing_purchaser_aliases (LOWER(REGEXP_REPLACE(TRIM(alias), '\s+', ' ', 'g')));

-- Hasil seed dari daftar teks PO bukan whitelist yang valid: typo/nama manpower
-- tidak otomatis menjadi purchaser yang boleh tampil. Admin mengaktifkan nama
-- resmi dan mengisi alias yang memang milik orang tersebut.
DELETE FROM purchasing_purchaser_aliases;
UPDATE purchasing_purchasers SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP;
