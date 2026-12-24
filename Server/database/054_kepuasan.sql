CREATE TABLE IF NOT EXISTS kepuasan_templates (
 version serial PRIMARY KEY, aspects jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS kepuasan_demo_owners (
 sales text PRIMARY KEY, user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE
);
INSERT INTO kepuasan_templates(version,aspects) VALUES (1,'["Kesesuaian dengan spesifikasi","Konsistensi mutu antar pengiriman","Kelengkapan dokumen","Kecepatan penawaran harga","Kemampuan teknis merekomendasikan produk","Kecepatan respons tim sales","Ketepatan waktu pengiriman","Kondisi dan kelengkapan barang","Penyelesaian keluhan","Kesesuaian harga dengan manfaat"]') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS kepuasan_forms (
 id uuid PRIMARY KEY, so text NOT NULL, period text NOT NULL, customer text NOT NULL,
 sales text NOT NULL, items jsonb NOT NULL, version int NOT NULL REFERENCES kepuasan_templates(version),
 token_hash text UNIQUE, expires_at timestamptz, answers jsonb, source text, submitted_at timestamptz,
 UNIQUE(so,period)
);
