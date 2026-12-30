-- 071: perbaikan 070. Default hak Survey Kepuasan untuk Manager, Spv, Admin Staff, Leader, dan Staff
-- hanya berlaku di divisi Sales (SLS). Sebelumnya dipasang tanpa divisi sehingga berlaku ke semua divisi.
-- Aman dijalankan ulang (idempotent) dan aman untuk database yang sudah menjalankan 070.

-- 1. Hapus default tanpa divisi yang dipasang 070 untuk kelima jabatan ini.
--    Super Admin dan Admin tidak disentuh.
DELETE FROM jabatan_permissions jp
USING jabatans j, permissions p
WHERE jp.jabatan_id = j.id
  AND jp.permission_id = p.id
  AND jp.divisi_id IS NULL
  AND j.nama_jabatan IN ('Manager','Spv','Admin Staff','Leader','Staff')
  AND p.nama_permission LIKE 'survey_kepuasan_%';

-- 2. Pasang ulang default yang sama, khusus divisi Sales (SLS).
WITH defaults(jabatan_nama, menu_perm, scope) AS (VALUES
  -- Manager
  ('Manager', 'survey_kepuasan_dashboard_view',   'ALL'),
  ('Manager', 'survey_kepuasan_dashboard_export', 'ALL'),
  ('Manager', 'survey_kepuasan_form_view',        'ALL'),
  ('Manager', 'survey_kepuasan_form_create',      'ALL'),
  ('Manager', 'survey_kepuasan_form_edit',        'ALL'),
  ('Manager', 'survey_kepuasan_form_export',      'ALL'),
  ('Manager', 'survey_kepuasan_laporan_view',     'ALL'),
  ('Manager', 'survey_kepuasan_laporan_export',   'ALL'),
  ('Manager', 'survey_kepuasan_data_survey_view', 'OWN'),
  -- Spv
  ('Spv', 'survey_kepuasan_dashboard_view',   'DIVISION'),
  ('Spv', 'survey_kepuasan_dashboard_export', 'DIVISION'),
  ('Spv', 'survey_kepuasan_form_view',        'DIVISION'),
  ('Spv', 'survey_kepuasan_form_create',      'DIVISION'),
  ('Spv', 'survey_kepuasan_form_edit',        'DIVISION'),
  ('Spv', 'survey_kepuasan_form_export',      'DIVISION'),
  ('Spv', 'survey_kepuasan_laporan_view',     'DIVISION'),
  ('Spv', 'survey_kepuasan_laporan_export',   'DIVISION'),
  -- Admin Staff (seperti Spv, lingkup ALL)
  ('Admin Staff', 'survey_kepuasan_dashboard_view',   'ALL'),
  ('Admin Staff', 'survey_kepuasan_dashboard_export', 'ALL'),
  ('Admin Staff', 'survey_kepuasan_form_view',        'ALL'),
  ('Admin Staff', 'survey_kepuasan_form_create',      'ALL'),
  ('Admin Staff', 'survey_kepuasan_form_edit',        'ALL'),
  ('Admin Staff', 'survey_kepuasan_form_export',      'ALL'),
  ('Admin Staff', 'survey_kepuasan_laporan_view',     'ALL'),
  ('Admin Staff', 'survey_kepuasan_laporan_export',   'ALL'),
  -- Leader
  ('Leader', 'survey_kepuasan_dashboard_view', 'DIVISION'),
  ('Leader', 'survey_kepuasan_form_view',      'DIVISION'),
  ('Leader', 'survey_kepuasan_form_create',    'DIVISION'),
  ('Leader', 'survey_kepuasan_form_edit',      'DIVISION'),
  ('Leader', 'survey_kepuasan_laporan_view',   'DIVISION'),
  -- Staff
  ('Staff', 'survey_kepuasan_dashboard_view', 'OWN'),
  ('Staff', 'survey_kepuasan_form_view',      'OWN'),
  ('Staff', 'survey_kepuasan_form_create',    'OWN')
)
INSERT INTO jabatan_permissions (jabatan_id, permission_id, data_scope, divisi_id)
SELECT DISTINCT j.id, p.id, d.scope, dv.id
FROM defaults d
JOIN jabatans j ON LOWER(j.nama_jabatan) = LOWER(d.jabatan_nama)
JOIN permissions p ON p.nama_permission = d.menu_perm
JOIN divisis dv ON dv.kode_divisi = 'SLS'
WHERE NOT EXISTS (
  SELECT 1 FROM jabatan_permissions x
  WHERE x.jabatan_id = j.id AND x.permission_id = p.id AND x.divisi_id = dv.id
);
