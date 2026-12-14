-- 036_purchasing_permissions.sql
-- Menambahkan permission untuk modul Purchasing Department

INSERT INTO permissions (nama_permission, deskripsi) VALUES
('purchasing_view', 'Melihat Modul Purchasing Report')
ON CONFLICT (nama_permission) DO UPDATE SET deskripsi = EXCLUDED.deskripsi;
