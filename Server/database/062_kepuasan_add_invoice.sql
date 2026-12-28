ALTER TABLE kepuasan_sales_orders ADD COLUMN IF NOT EXISTS no_invoice text;
ALTER TABLE kepuasan_sales_orders ADD COLUMN IF NOT EXISTS tgl_invoice date;
