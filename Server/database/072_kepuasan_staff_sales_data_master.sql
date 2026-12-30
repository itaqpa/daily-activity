-- 072: Staff divisi Sales (SLS) boleh melihat Data master Survey Kepuasan, lingkup OWN (SO milik sendiri, baca saja).
-- Aman dijalankan walau 071 sudah berjalan: baris yang sudah ada tidak diduplikasi.
INSERT INTO jabatan_permissions (jabatan_id, permission_id, data_scope, divisi_id)
SELECT DISTINCT j.id, p.id, 'OWN', dv.id
FROM jabatans j
JOIN divisis dv ON dv.kode_divisi = 'SLS'
JOIN permissions p ON p.nama_permission = 'survey_kepuasan_data_survey_view'
WHERE LOWER(j.nama_jabatan) = 'staff'
  AND NOT EXISTS (
    SELECT 1 FROM jabatan_permissions x
    WHERE x.jabatan_id = j.id AND x.permission_id = p.id AND x.divisi_id = dv.id
  );
