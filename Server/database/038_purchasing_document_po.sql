-- 038_purchasing_document_po.sql
-- Tracking kelengkapan dokumen PO (1-to-1 dengan purchasing_po via no_po).
-- Data master PO (tanggal, periode, vendor, nominal, purchaser) tetap dibaca
-- dari purchasing_po melalui JOIN agar tidak ada duplikasi data.

CREATE TABLE IF NOT EXISTS purchasing_document_po (
  no_po VARCHAR(64) PRIMARY KEY REFERENCES purchasing_po(no_po) ON DELETE CASCADE,
  bpb BOOLEAN NOT NULL DEFAULT FALSE,
  sj BOOLEAN NOT NULL DEFAULT FALSE,
  inv BOOLEAN NOT NULL DEFAULT FALSE,
  fp BOOLEAN NOT NULL DEFAULT FALSE,
  finish BOOLEAN NOT NULL DEFAULT FALSE,
  aktual VARCHAR(32),
  status_doc VARCHAR(32) NOT NULL DEFAULT 'Open',
  tgl_finish DATE,
  keterangan TEXT,
  updated_by VARCHAR(128),
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_purchasing_doc_po_status ON purchasing_document_po (status_doc);
CREATE INDEX IF NOT EXISTS idx_purchasing_doc_po_finish ON purchasing_document_po (finish);
