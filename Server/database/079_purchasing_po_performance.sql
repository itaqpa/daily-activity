-- 079_purchasing_po_performance.sql
-- Skema purchasing_po yang sebelumnya dibuat di setiap request GET, ditambah
-- index untuk pagination. Wajib dijalankan sebelum/bersamaan dengan deploy.

-- Sebelumnya ALTER TABLE ini ada di route dan mengunci tabel setiap halaman dibuka.
ALTER TABLE purchasing_po ADD COLUMN IF NOT EXISTS revisi VARCHAR(50);

-- Document PO kini join vendor hanya lewat vendor_id, jadi relasi lama harus terisi.
UPDATE purchasing_po p
   SET vendor_id = v.id
  FROM purchasing_vendors v
 WHERE p.vendor_id IS NULL
   AND v.nama_vendor = TRIM(p.nama_pemasok);

-- Harus sama persis dengan ORDER BY tgl_po DESC NULLS LAST, no_po DESC.
CREATE INDEX IF NOT EXISTS idx_purchasing_po_tgl_no
  ON purchasing_po (tgl_po DESC NULLS LAST, no_po DESC);

ANALYZE purchasing_po;
