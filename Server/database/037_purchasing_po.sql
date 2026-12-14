-- 037_purchasing_po.sql
-- Cache lokal data Purchase Order (hasil sinkronisasi dari API Akurasi).
-- Tujuan: API Akurasi hanya dipanggil saat sync; setelah itu UI membaca dari
-- tabel ini sehingga cepat dan tidak membebani API eksternal.

CREATE TABLE IF NOT EXISTS purchasing_po (
  no_po VARCHAR(64) PRIMARY KEY,
  tgl_po DATE,
  periode VARCHAR(16),
  kode VARCHAR(128),
  nama_pemasok VARCHAR(512),
  purchaser VARCHAR(256),
  tgl_perkiraan DATE,
  tgl_bpb DATE,
  limit_hari INTEGER,
  status_r VARCHAR(16),          -- 'Ontime' | 'Late' | NULL (belum ada BPB)
  status VARCHAR(24),            -- 'Menunggu' | 'Diproses' | 'Ditutup'
  mata_uang VARCHAR(8) DEFAULT 'IDR',
  jumlah_pesanan NUMERIC(18,2) DEFAULT 0,
  top VARCHAR(64),
  deskripsi_pajak VARCHAR(128),
  no_so VARCHAR(128),
  no_pr VARCHAR(128),
  synced_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_purchasing_po_tgl ON purchasing_po (tgl_po DESC);
CREATE INDEX IF NOT EXISTS idx_purchasing_po_status ON purchasing_po (status);
CREATE INDEX IF NOT EXISTS idx_purchasing_po_pemasok ON purchasing_po (nama_pemasok);

-- Metadata sync terakhir (jumlah PO, waktu, status)
CREATE TABLE IF NOT EXISTS purchasing_po_sync (
  id INTEGER PRIMARY KEY DEFAULT 1,
  last_sync_at TIMESTAMP,
  last_sync_status VARCHAR(24),
  last_sync_message TEXT,
  total_po INTEGER DEFAULT 0,
  CONSTRAINT purchasing_po_sync_single_row CHECK (id = 1)
);

INSERT INTO purchasing_po_sync (id, total_po) VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;
