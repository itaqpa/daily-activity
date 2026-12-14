-- Permission granular per menu Purchasing.
WITH menus(menu_key, menu_name, actions) AS (
  VALUES
    ('overview', 'Overview', ARRAY['view']),
    ('data_po', 'Data PO', ARRAY['view','create','edit','delete','sync','export']),
    ('document_po', 'Document PO', ARRAY['view','create','edit','delete','export']),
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
    ('user_privilege', 'User Privilege', ARRAY['view','create','edit','delete','export'])
)
INSERT INTO permissions (nama_permission, deskripsi)
SELECT 'purchasing_' || menu_key || '_' || action,
       'Akses ' || action || ' pada menu ' || menu_name || ' Purchasing'
FROM menus CROSS JOIN LATERAL unnest(menus.actions) AS action
ON CONFLICT (nama_permission) DO UPDATE SET deskripsi = EXCLUDED.deskripsi;
