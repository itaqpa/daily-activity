CREATE TABLE IF NOT EXISTS kepuasan_sales_orders (
 id bigserial PRIMARY KEY,
 no_so text NOT NULL, tgl_so date, no_pelanggan text, nama_pelanggan text, nama_salesman text,
 no_barang text, deskripsi_barang text, category_produk text, tgl_estimasi date,
 no_pengiriman text, tgl_pengiriman date,
 synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kepuasan_sales_orders_so_idx ON kepuasan_sales_orders(no_so);
CREATE INDEX IF NOT EXISTS kepuasan_sales_orders_kirim_idx ON kepuasan_sales_orders(tgl_pengiriman);
CREATE TABLE IF NOT EXISTS kepuasan_sales_sync (
 id int PRIMARY KEY CHECK (id = 1),
 synced_at timestamptz, row_count int, error text, error_at timestamptz
);
