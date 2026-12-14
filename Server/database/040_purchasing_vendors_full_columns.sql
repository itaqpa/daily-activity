-- 040_purchasing_vendors_full_columns.sql
-- Melengkapi kolom Master Vendor sesuai sheet Data Vendor di src/purchasing-dept/test

ALTER TABLE purchasing_vendors
  ADD COLUMN IF NOT EXISTS top VARCHAR(64),
  ADD COLUMN IF NOT EXISTS ket_top VARCHAR(128),
  ADD COLUMN IF NOT EXISTS purchaser VARCHAR(256),
  ADD COLUMN IF NOT EXISTS pajak_1 VARCHAR(128),
  ADD COLUMN IF NOT EXISTS pajak_2 VARCHAR(128),
  ADD COLUMN IF NOT EXISTS dihentikan BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS sosialisasi BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS form_pendaftaran BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS k3l BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS uji_kelayakan BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS form_kuesioner BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pakta_integritas BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS finish BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS vendor_masuk DATE;

-- Backfill kode_vendor, top, purchaser, pajak_1 dari PO terbaru jika masih kosong
UPDATE purchasing_vendors v
SET
  kode_vendor = COALESCE(v.kode_vendor, latest.kode),
  top = COALESCE(v.top, latest.top),
  purchaser = COALESCE(v.purchaser, latest.purchaser),
  pajak_1 = COALESCE(v.pajak_1, latest.deskripsi_pajak)
FROM (
  SELECT DISTINCT ON (vendor_id)
    vendor_id, kode, top, purchaser, deskripsi_pajak
  FROM purchasing_po
  WHERE vendor_id IS NOT NULL
  ORDER BY vendor_id, tgl_po DESC NULLS LAST, no_po DESC
) latest
WHERE v.id = latest.vendor_id;
