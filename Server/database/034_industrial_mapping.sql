-- 034_industrial_mapping.sql
-- Tabel untuk AQPA Industrial Mapping System (peta, data perusahaan, dan status/catatan sales per user)

CREATE TABLE IF NOT EXISTS industrial_mapping_maps (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) UNIQUE NOT NULL DEFAULT 'indonesia',
  w INTEGER NOT NULL,
  h INTEGER NOT NULL,
  box JSONB NOT NULL,
  d TEXT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS industrial_mapping_companies (
  id SERIAL PRIMARY KEY,
  company_key VARCHAR(512) UNIQUE NOT NULL,
  nama_perusahaan TEXT NOT NULL,
  alamat TEXT DEFAULT '',
  kbli VARCHAR(50) DEFAULT '',
  kategori_idx INTEGER NOT NULL,
  kategori_nama VARCHAR(150) NOT NULL,
  keyakinan INTEGER NOT NULL DEFAULT 0,
  segmen_idx INTEGER NOT NULL,
  segmen_nama VARCHAR(200) NOT NULL,
  provinsi_idx INTEGER NOT NULL,
  provinsi_nama VARCHAR(150) NOT NULL,
  kab_kota VARCHAR(200) NOT NULL DEFAULT '',
  halaman VARCHAR(50) DEFAULT '',
  is_key_account INTEGER NOT NULL DEFAULT 0,
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  telepon VARCHAR(150) DEFAULT '',
  website VARCHAR(255) DEFAULT '',
  sumber VARCHAR(255) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_im_companies_kategori ON industrial_mapping_companies(kategori_idx);
CREATE INDEX IF NOT EXISTS idx_im_companies_provinsi ON industrial_mapping_companies(provinsi_idx);
CREATE INDEX IF NOT EXISTS idx_im_companies_kab_kota ON industrial_mapping_companies(kab_kota);

CREATE TABLE IF NOT EXISTS industrial_mapping_notes (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES industrial_mapping_companies(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL,
  status_prospek VARCHAR(100) NOT NULL DEFAULT 'Belum dihubungi',
  catatan_sales TEXT DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(company_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_im_notes_user_id ON industrial_mapping_notes(user_id);
CREATE INDEX IF NOT EXISTS idx_im_notes_company_id ON industrial_mapping_notes(company_id);
