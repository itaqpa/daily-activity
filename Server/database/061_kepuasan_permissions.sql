-- Hak akses Survey Kepuasan: view (lingkup data), create (buat form/tautan/isi manual),
-- edit (master pertanyaan, data master, cut off), export (laporan & unduhan)
INSERT INTO permissions (nama_permission, deskripsi) VALUES
('survey_kepuasan_view', 'Membuka Survey Kepuasan: dashboard dan daftar form (lingkup OWN = hanya customer sales sendiri)'),
('survey_kepuasan_create', 'Membuat form, tautan, dan mengisi manual Survey Kepuasan'),
('survey_kepuasan_edit', 'Mengubah Master Pertanyaan, sinkron Data Master, pemetaan sales, dan Tutup Periode'),
('survey_kepuasan_export', 'Mengunduh laporan Survey Kepuasan (PDF, Word, Excel)')
ON CONFLICT (nama_permission) DO NOTHING;

-- Super Admin dan Admin: semua hak, lingkup ALL (perilaku sebelumnya)
INSERT INTO jabatan_permissions (jabatan_id, permission_id, data_scope, divisi_id)
SELECT j.id, p.id, 'ALL', NULL
FROM jabatans j CROSS JOIN permissions p
WHERE j.nama_jabatan IN ('Super Admin','Admin') AND p.nama_permission LIKE 'survey_kepuasan_%'
  AND NOT EXISTS (SELECT 1 FROM jabatan_permissions x WHERE x.jabatan_id=j.id AND x.permission_id=p.id AND x.divisi_id IS NULL);

-- Jabatan yang bertugas di divisi Sales (SLS): lihat dan buat form untuk customer sendiri (perilaku sebelumnya: lihat saja)
INSERT INTO jabatan_permissions (jabatan_id, permission_id, data_scope, divisi_id)
SELECT DISTINCT u.jabatan_id, p.id, 'OWN', d.id
FROM users u JOIN divisis d ON d.id=u.divisi_id AND d.kode_divisi='SLS'
CROSS JOIN permissions p
WHERE u.jabatan_id IS NOT NULL AND p.nama_permission IN ('survey_kepuasan_view')
  AND NOT EXISTS (SELECT 1 FROM jabatan_permissions x WHERE x.jabatan_id=u.jabatan_id AND x.permission_id=p.id AND x.divisi_id=d.id);
