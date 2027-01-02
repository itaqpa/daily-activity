-- Samakan hak akses modul Purchasing untuk lima jabatan operasional.
-- Permission tetap granular per menu dan aksi: purchasing_<menu>_<action>.
WITH menus(menu_key, menu_name, actions) AS (
  VALUES
    ('overview', 'Overview', ARRAY['view']),
    ('data_po', 'Data PO', ARRAY['view','create','edit','delete','sync','export']),
    ('document_po', 'Document PO', ARRAY['view','create','edit','delete','export','checklist']),
    ('seleksi_vendor', 'Seleksi Vendor', ARRAY['view','create','edit','delete','export']),
    ('klaim_vendor', 'Klaim Vendor', ARRAY['view','create','edit','delete','export']),
    ('vendor_directory', 'Data Vendor', ARRAY['view','create','edit','delete','export']),
    ('register_smap', 'Register SMAP', ARRAY['view','create','edit','delete','export']),
    ('register_sml', 'Register SML', ARRAY['view','create','edit','delete','export']),
    ('kunjungan_vendor', 'Kunjungan Vendor', ARRAY['view','create','edit','delete','export']),
    ('rencana_evaluasi', 'Rencana Evaluasi', ARRAY['view','create','edit','delete','export']),
    ('laporan_bulanan', 'Laporan Bulanan', ARRAY['view','export']),
    ('kpi_activity_plan', 'KPI & Activity Plan', ARRAY['view','create','edit','delete','export']),
    ('user_management', 'User Management', ARRAY['view','create','edit','delete','export']),
    ('user_privilege', 'User Privilege', ARRAY['view','create','edit','delete','export']),
    ('master_purchaser', 'Master Purchaser', ARRAY['view','create','edit','delete','export'])
), permission_rows AS (
  SELECT 'purchasing_' || menu_key || '_' || action AS permission_name,
         'Akses ' || action || ' pada menu ' || menu_name || ' Purchasing' AS description
    FROM menus CROSS JOIN LATERAL unnest(menus.actions) AS action
  UNION ALL
  SELECT 'purchasing_view', 'Melihat Modul Purchasing Report'
)
INSERT INTO permissions (nama_permission, deskripsi)
SELECT permission_name, description FROM permission_rows
ON CONFLICT (nama_permission) DO UPDATE SET deskripsi = EXCLUDED.deskripsi;

-- Semua fitur operasional Purchasing sama untuk role yang ditetapkan di divisi PUR.
-- User Privilege sengaja tetap dikelola lewat kebijakan admin aplikasi.
INSERT INTO jabatan_permissions (jabatan_id, permission_id, divisi_id)
SELECT j.id, p.id, d.id
  FROM jabatans j
  CROSS JOIN permissions p
  CROSS JOIN divisis d
 WHERE d.kode_divisi = 'PUR'
   AND LOWER(TRIM(j.nama_jabatan)) IN ('staff', 'admin staff', 'spv', 'leader', 'manager')
   AND p.nama_permission LIKE 'purchasing_%'
   AND p.nama_permission NOT LIKE 'purchasing_user_privilege_%'
ON CONFLICT DO NOTHING;

-- Permission masuk modul untuk route guard dan kartu Portal.
INSERT INTO divisi_permissions (divisi_id, permission_id)
SELECT d.id, p.id
  FROM divisis d
  JOIN permissions p ON p.nama_permission = 'purchasing_view'
 WHERE d.kode_divisi = 'PUR'
ON CONFLICT DO NOTHING;

-- Pastikan semua role operasional dapat lolos ModuleGuard pada halaman Purchasing.
INSERT INTO jabatan_permissions (jabatan_id, permission_id)
SELECT j.id, p.id
  FROM jabatans j
  CROSS JOIN permissions p
 WHERE LOWER(TRIM(j.nama_jabatan)) IN ('staff', 'admin staff', 'spv', 'leader', 'manager')
   AND p.nama_permission = 'purchasing_view'
ON CONFLICT DO NOTHING;
