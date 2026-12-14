-- 042_purchasing_rencana_evaluasi.sql
-- Tabel Rencana Evaluasi Vendor (1-to-1 dengan purchasing_vendors via vendor_id).
-- Frekuensi PO & Jumlah PO dihitung real-time dari purchasing_po.

CREATE TABLE IF NOT EXISTS purchasing_rencana_evaluasi (
  vendor_id INTEGER PRIMARY KEY REFERENCES purchasing_vendors(id) ON DELETE CASCADE,
  pkp VARCHAR(64),
  non_consumable VARCHAR(64),
  safety_part VARCHAR(64),
  kompetitor_gte VARCHAR(128),
  estimasi_evaluasi VARCHAR(128),
  purchasing VARCHAR(256),
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
