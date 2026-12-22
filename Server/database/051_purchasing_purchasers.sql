CREATE TABLE IF NOT EXISTS purchasing_purchasers (
  id BIGSERIAL PRIMARY KEY,
  nama VARCHAR(150) NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS purchasing_purchasers_nama_lower_uq
  ON purchasing_purchasers (LOWER(TRIM(nama)));
CREATE UNIQUE INDEX IF NOT EXISTS purchasing_purchasers_user_id_uq
  ON purchasing_purchasers (user_id) WHERE user_id IS NOT NULL;

INSERT INTO purchasing_purchasers (nama)
SELECT DISTINCT INITCAP(TRIM(purchaser))
  FROM purchasing_po
 WHERE NULLIF(TRIM(purchaser), '') IS NOT NULL
ON CONFLICT DO NOTHING;
