-- 035_industrial_mapping_permissions.sql
-- Menambahkan permission untuk modul AQPA Industrial Mapping System

INSERT INTO permissions (nama_permission, deskripsi) VALUES
('industrial_mapping_view', 'Melihat AQPA Industrial Mapping System'),
('industrial_mapping_create', 'Menambah Data Industrial Mapping'),
('industrial_mapping_edit', 'Mengubah Catatan Sendiri (Industrial Mapping)'),
('industrial_mapping_edit_all', 'Mengubah Catatan Semua User (Industrial Mapping)'),
('industrial_mapping_delete', 'Menghapus Catatan Industrial Mapping'),
('industrial_mapping_export', 'Export Data Industrial Mapping')
ON CONFLICT (nama_permission) DO UPDATE SET deskripsi = EXCLUDED.deskripsi;
