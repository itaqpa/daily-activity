-- Hak akses Survey Kepuasan per menu dan per aksi (pola sama dengan Purchasing: survey_kepuasan_<menu>_<aksi>).
-- Lingkup data (data_scope: ALL / DIVISION / OWN) diatur di setiap baris hak "view".
--
-- Menu        Aksi
-- dashboard   view, export            (Ringkasan, Unduh laporan)
-- form        view, create, edit, delete, export
--                                     (Form survei: buat form, generate link, isi manual, ubah item,
--                                      kirim pengingat, cabut link, export Excel, cetak PDF/Word)
-- laporan     view, export            (Laporan, unduh PDF/Excel)
-- data_survey view, import, edit      (Data Survey: sinkron SO, akun sales, periode aktif, tutup periode)
-- master_pertanyaan view, edit        (Master pertanyaan)

-- Database lama pernah menyimpan divisi_id sebagai teks. Normalisasi agar
-- penyalinan izin di bawah selalu memakai ID integer yang sesuai dengan divisis.id.
DO $$
DECLARE
  current_type TEXT;
BEGIN
  SELECT data_type INTO current_type
  FROM information_schema.columns
  WHERE table_schema = current_schema()
    AND table_name = 'jabatan_permissions'
    AND column_name = 'divisi_id';

  IF current_type IN ('text', 'character varying', 'character') THEN
    UPDATE jabatan_permissions jp
    SET divisi_id = d.id::text
    FROM divisis d
    WHERE UPPER(BTRIM(jp.divisi_id::text)) IN (
      UPPER(BTRIM(d.kode_divisi)),
      UPPER(BTRIM(d.nama_divisi)),
      d.id::text
    );

    IF EXISTS (
      SELECT 1 FROM jabatan_permissions
      WHERE NULLIF(BTRIM(divisi_id::text), '') IS NOT NULL
        AND BTRIM(divisi_id::text) !~ '^[0-9]+$'
    ) THEN
      RAISE EXCEPTION 'jabatan_permissions.divisi_id berisi kode yang tidak cocok dengan divisis; migration dihentikan agar hak akses tidak hilang';
    END IF;
  END IF;

  IF current_type IS NOT NULL AND current_type <> 'integer' THEN
    ALTER TABLE jabatan_permissions
      ALTER COLUMN divisi_id TYPE INTEGER
      USING CASE
        WHEN NULLIF(BTRIM(divisi_id::text), '') IS NULL THEN NULL
        WHEN BTRIM(divisi_id::text) ~ '^[0-9]+$' THEN BTRIM(divisi_id::text)::integer
        ELSE NULL
      END;
  END IF;
END $$;

INSERT INTO permissions (nama_permission, deskripsi) VALUES
('survey_kepuasan_dashboard_view',     'Melihat menu Ringkasan Survey Kepuasan'),
('survey_kepuasan_dashboard_export',   'Mengunduh laporan dari menu Ringkasan Survey Kepuasan'),
('survey_kepuasan_form_view',          'Melihat menu Form survei Survey Kepuasan'),
('survey_kepuasan_form_create',        'Membuat form, tautan, dan mengisi manual Survey Kepuasan'),
('survey_kepuasan_form_edit',          'Mengubah item form dan mengirim pengingat Survey Kepuasan'),
('survey_kepuasan_form_delete',        'Mencabut tautan form Survey Kepuasan'),
('survey_kepuasan_form_export',        'Export Excel dan cetak PDF/Word dari menu Form survei'),
('survey_kepuasan_laporan_view',       'Melihat menu Laporan Survey Kepuasan'),
('survey_kepuasan_laporan_export',     'Mengunduh laporan PDF dan Excel Survey Kepuasan'),
('survey_kepuasan_data_survey_view',   'Melihat menu Data Survey (data master SO)'),
('survey_kepuasan_data_survey_import', 'Sinkronisasi data SO dari sumber Akurasi'),
('survey_kepuasan_data_survey_edit',   'Mengubah akun sales, periode aktif, dan tutup periode'),
('survey_kepuasan_master_pertanyaan_view', 'Melihat menu Master pertanyaan Survey Kepuasan'),
('survey_kepuasan_master_pertanyaan_edit', 'Mengubah Master pertanyaan Survey Kepuasan')
ON CONFLICT (nama_permission) DO UPDATE SET deskripsi = EXCLUDED.deskripsi;

-- Salin hak lama (061) ke hak per menu yang setara, dengan lingkup dan divisi yang sama.
-- survey_kepuasan_view   -> view menu Ringkasan, Form survei, Laporan
-- survey_kepuasan_create -> create dan edit menu Form survei (edit = kirim pesan/pengingat)
-- survey_kepuasan_edit   -> view, import, edit menu Data Survey; view, edit Master pertanyaan
-- survey_kepuasan_export -> export menu Ringkasan, Form survei, Laporan
WITH map(old_name, new_name) AS (VALUES
  ('survey_kepuasan_view',   'survey_kepuasan_dashboard_view'),
  ('survey_kepuasan_view',   'survey_kepuasan_form_view'),
  ('survey_kepuasan_view',   'survey_kepuasan_laporan_view'),
  ('survey_kepuasan_create', 'survey_kepuasan_form_create'),
  ('survey_kepuasan_create', 'survey_kepuasan_form_edit'),
  ('survey_kepuasan_edit',   'survey_kepuasan_data_survey_view'),
  ('survey_kepuasan_edit',   'survey_kepuasan_data_survey_import'),
  ('survey_kepuasan_edit',   'survey_kepuasan_data_survey_edit'),
  ('survey_kepuasan_edit',   'survey_kepuasan_master_pertanyaan_view'),
  ('survey_kepuasan_edit',   'survey_kepuasan_master_pertanyaan_edit'),
  ('survey_kepuasan_export', 'survey_kepuasan_dashboard_export'),
  ('survey_kepuasan_export', 'survey_kepuasan_form_export'),
  ('survey_kepuasan_export', 'survey_kepuasan_laporan_export')
)
INSERT INTO jabatan_permissions (jabatan_id, permission_id, data_scope, divisi_id)
SELECT DISTINCT jp.jabatan_id, np.id, jp.data_scope,
  CASE
    WHEN BTRIM(jp.divisi_id::text) ~ '^[0-9]+$' THEN BTRIM(jp.divisi_id::text)::integer
    ELSE source_divisi.id
  END
FROM jabatan_permissions jp
JOIN permissions op ON op.id = jp.permission_id
JOIN map m ON m.old_name = op.nama_permission
JOIN permissions np ON np.nama_permission = m.new_name
LEFT JOIN divisis source_divisi ON UPPER(BTRIM(jp.divisi_id::text)) IN (
  UPPER(BTRIM(source_divisi.kode_divisi)),
  UPPER(BTRIM(source_divisi.nama_divisi)),
  source_divisi.id::text
)
WHERE NOT EXISTS (
  SELECT 1 FROM jabatan_permissions x
  WHERE x.jabatan_id = jp.jabatan_id AND x.permission_id = np.id
    AND x.divisi_id IS NOT DISTINCT FROM CASE
      WHEN BTRIM(jp.divisi_id::text) ~ '^[0-9]+$' THEN BTRIM(jp.divisi_id::text)::integer
      ELSE source_divisi.id
    END
);

WITH map(old_name, new_name) AS (VALUES
  ('survey_kepuasan_view',   'survey_kepuasan_dashboard_view'),
  ('survey_kepuasan_view',   'survey_kepuasan_form_view'),
  ('survey_kepuasan_view',   'survey_kepuasan_laporan_view'),
  ('survey_kepuasan_create', 'survey_kepuasan_form_create'),
  ('survey_kepuasan_create', 'survey_kepuasan_form_edit'),
  ('survey_kepuasan_edit',   'survey_kepuasan_data_survey_view'),
  ('survey_kepuasan_edit',   'survey_kepuasan_data_survey_import'),
  ('survey_kepuasan_edit',   'survey_kepuasan_data_survey_edit'),
  ('survey_kepuasan_edit',   'survey_kepuasan_master_pertanyaan_view'),
  ('survey_kepuasan_edit',   'survey_kepuasan_master_pertanyaan_edit'),
  ('survey_kepuasan_export', 'survey_kepuasan_dashboard_export'),
  ('survey_kepuasan_export', 'survey_kepuasan_form_export'),
  ('survey_kepuasan_export', 'survey_kepuasan_laporan_export')
)
INSERT INTO user_permissions (user_id, permission_id, data_scope)
SELECT DISTINCT up.user_id, np.id, up.data_scope
FROM user_permissions up
JOIN permissions op ON op.id = up.permission_id
JOIN map m ON m.old_name = op.nama_permission
JOIN permissions np ON np.nama_permission = m.new_name
WHERE NOT EXISTS (
  SELECT 1 FROM user_permissions x WHERE x.user_id = up.user_id AND x.permission_id = np.id
);

-- Super Admin dan Admin: semua hak menu, lingkup ALL.
INSERT INTO jabatan_permissions (jabatan_id, permission_id, data_scope, divisi_id)
SELECT j.id, p.id, 'ALL', NULL
FROM jabatans j CROSS JOIN permissions p
WHERE j.nama_jabatan IN ('Super Admin','Admin') AND p.nama_permission LIKE 'survey_kepuasan_%'
  AND NOT EXISTS (SELECT 1 FROM jabatan_permissions x WHERE x.jabatan_id = j.id AND x.permission_id = p.id AND x.divisi_id IS NULL);

-- Default per jabatan (disetujui): Manager, Spv, Admin Staff, Leader, Staff.
-- Admin Staff disamakan dengan Spv, tetapi lingkup ALL.
-- Manager: Data Survey lingkup OWN (sesuai keputusan).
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
SELECT DISTINCT j.id, p.id, d.scope, NULL
FROM defaults d
JOIN jabatans j ON LOWER(j.nama_jabatan) = LOWER(d.jabatan_nama)
JOIN permissions p ON p.nama_permission = d.menu_perm
WHERE NOT EXISTS (
  SELECT 1 FROM jabatan_permissions x
  WHERE x.jabatan_id = j.id AND x.permission_id = p.id AND x.divisi_id IS NULL
);
