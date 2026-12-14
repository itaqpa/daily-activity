INSERT INTO permissions (nama_permission, deskripsi) VALUES
('purchasing_menu_view', 'Melihat menu Purchasing'),
('purchasing_po_create', 'Membuat data PO Purchasing'), ('purchasing_po_edit', 'Mengubah data PO Purchasing'), ('purchasing_po_delete', 'Menghapus data PO Purchasing'),
('purchasing_sync', 'Sinkronisasi data Purchasing'), ('purchasing_export', 'Export data Purchasing'),
('purchasing_vendor_create', 'Membuat data vendor Purchasing'), ('purchasing_vendor_edit', 'Mengubah data vendor Purchasing'), ('purchasing_vendor_delete', 'Menghapus data vendor Purchasing'),
('purchasing_document_create', 'Membuat dokumen Purchasing'), ('purchasing_document_edit', 'Mengubah dokumen Purchasing'), ('purchasing_document_delete', 'Menghapus dokumen Purchasing'),
('purchasing_report_view', 'Melihat laporan Purchasing')
ON CONFLICT (nama_permission) DO UPDATE SET deskripsi = EXCLUDED.deskripsi;
