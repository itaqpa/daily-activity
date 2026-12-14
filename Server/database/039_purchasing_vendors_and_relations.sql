-- 039_purchasing_vendors_and_relations.sql
-- 1. Master Vendor (Vendor Directory)
CREATE TABLE IF NOT EXISTS purchasing_vendors (
  id SERIAL PRIMARY KEY,
  kode_vendor VARCHAR(64),
  nama_vendor VARCHAR(512) NOT NULL UNIQUE,
  kategori VARCHAR(128),
  pic_vendor VARCHAR(256),
  telepon VARCHAR(64),
  email VARCHAR(256),
  alamat TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'Aktif',
  catatan TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_purchasing_vendors_nama ON purchasing_vendors (nama_vendor);

-- Backfill vendor unik dari purchasing_po yang sudah ada
INSERT INTO purchasing_vendors (nama_vendor)
SELECT DISTINCT TRIM(nama_pemasok)
FROM purchasing_po
WHERE nama_pemasok IS NOT NULL AND TRIM(nama_pemasok) <> ''
ON CONFLICT (nama_vendor) DO NOTHING;

-- 2. Tambahkan relasi vendor_id pada purchasing_po
ALTER TABLE purchasing_po
  ADD COLUMN IF NOT EXISTS vendor_id INTEGER REFERENCES purchasing_vendors(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_purchasing_po_vendor_id ON purchasing_po (vendor_id);

-- Backfill vendor_id pada purchasing_po
UPDATE purchasing_po p
SET vendor_id = v.id
FROM purchasing_vendors v
WHERE TRIM(p.nama_pemasok) = v.nama_vendor
  AND p.vendor_id IS NULL;

-- 3. Tabel Seleksi Vendor (1-to-1 dengan purchasing_po via no_po)
CREATE TABLE IF NOT EXISTS purchasing_seleksi_vendor (
  no_po VARCHAR(64) PRIMARY KEY REFERENCES purchasing_po(no_po) ON DELETE CASCADE,
  seleksi VARCHAR(64),
  pembanding VARCHAR(128),
  uji_kelayakan VARCHAR(64),
  pakta_integritas VARCHAR(64),
  ada_tidak_ada VARCHAR(32),
  ket TEXT,
  pembanding_2 VARCHAR(128),
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. Tabel Klaim Vendor (relasi ke purchasing_po & purchasing_vendors)
CREATE TABLE IF NOT EXISTS purchasing_klaim_vendor (
  id SERIAL PRIMARY KEY,
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  no_po VARCHAR(64) REFERENCES purchasing_po(no_po) ON DELETE SET NULL,
  vendor_id INTEGER REFERENCES purchasing_vendors(id) ON DELETE SET NULL,
  nama_vendor VARCHAR(512),
  purchaser VARCHAR(256),
  keterangan TEXT,
  evidence TEXT,
  solusi TEXT,
  keterangan_2 TEXT,
  tanggal_selesai DATE,
  status VARCHAR(32) NOT NULL DEFAULT 'Open',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_purchasing_klaim_no_po ON purchasing_klaim_vendor (no_po);
CREATE INDEX IF NOT EXISTS idx_purchasing_klaim_vendor_id ON purchasing_klaim_vendor (vendor_id);
CREATE INDEX IF NOT EXISTS idx_purchasing_klaim_status ON purchasing_klaim_vendor (status);
