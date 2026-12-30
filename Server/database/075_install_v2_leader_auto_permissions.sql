-- 075_install_v2_leader_auto_permissions.sql
-- Beri izin otomatis ke leader project Installation V2 yang masih aktif (data yang sudah ada).
-- Project baru / pergantian leader ditangani Server/utils/installationPermissions.js.
-- Lingkup default OWN (hanya project miliknya). Bila jabatan/divisi sudah memberi izin yang sama, lingkupnya dipertahankan.
INSERT INTO user_permissions (user_id, permission_id, data_scope, is_auto_assigned)
SELECT DISTINCT u.id, p.id,
       COALESCE(
         (SELECT jp.data_scope::text FROM jabatan_permissions jp
           WHERE jp.permission_id = p.id
             AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
             AND (jp.jabatan_id = u.jabatan_id
               OR jp.jabatan_id IN (SELECT jabatan_id FROM user_additional_roles WHERE user_id = u.id))
           ORDER BY array_position(ARRAY['ALL', 'DIVISION', 'OWN'], jp.data_scope::text) LIMIT 1),
         (SELECT 'DIVISION' FROM divisi_permissions dp WHERE dp.divisi_id = u.divisi_id AND dp.permission_id = p.id),
         'OWN'),
       TRUE
  FROM install_v2_projects ip
  JOIN users u ON LOWER(TRIM(COALESCE(NULLIF(u.name, ''), u.username))) = LOWER(TRIM(ip.leader))
  JOIN permissions p ON p.nama_permission IN (
    'install_project_view', 'install_project_progress',
    'daily_progress_view', 'daily_progress_create', 'daily_progress_edit', 'daily_progress_delete',
    'pengeluaran_view', 'pengeluaran_create', 'pengeluaran_edit', 'pengeluaran_delete',
    'laporan_project_view'
  )
 WHERE ip.status <> 'closed'
   AND TRIM(COALESCE(ip.leader, '')) <> ''
ON CONFLICT (user_id, permission_id) DO NOTHING;
