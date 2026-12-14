-- 041_purchasing_kunjungan_smap_sml.sql
-- Tabel Kunjungan Vendor, Register SMAP, dan Register SML

CREATE TABLE IF NOT EXISTS purchasing_kunjungan_vendor (
  id SERIAL PRIMARY KEY,
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  vendor_id INTEGER REFERENCES purchasing_vendors(id) ON DELETE SET NULL,
  nama_vendor VARCHAR(512),
  evident TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_purchasing_kunjungan_tgl ON purchasing_kunjungan_vendor (tanggal DESC);

CREATE TABLE IF NOT EXISTS purchasing_register_smap (
  id SERIAL PRIMARY KEY,
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  vendor_id INTEGER REFERENCES purchasing_vendors(id) ON DELETE SET NULL,
  nama_vendor VARCHAR(512),
  barang VARCHAR(512),
  qty NUMERIC(18,2) DEFAULT 0,
  foto_fkap TEXT,
  surat_fakp TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_purchasing_smap_tgl ON purchasing_register_smap (tanggal DESC);

CREATE TABLE IF NOT EXISTS purchasing_register_sml (
  id SERIAL PRIMARY KEY,
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  no_po VARCHAR(64) REFERENCES purchasing_po(no_po) ON DELETE SET NULL,
  vendor_id INTEGER REFERENCES purchasing_vendors(id) ON DELETE SET NULL,
  nama_vendor VARCHAR(512),
  purchaser VARCHAR(256),
  keterangan TEXT,
  evidence TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_purchasing_sml_tgl ON purchasing_register_sml (tanggal DESC);
CREATE INDEX IF NOT EXISTS idx_purchasing_sml_po ON purchasing_register_sml (no_po);
