-- 074_install_project_plan_privilege.sql
-- Hak akses khusus Plan Awal: mengedit, mengunci, dan membuka kunci plan.
-- Hanya Super Admin yang langsung mendapatkannya; role lain diatur lewat Manajemen Akses.
INSERT INTO permissions (nama_permission, deskripsi)
VALUES ('install_project_plan', 'Mengatur Plan Awal Project (Edit, Kunci & Buka Kunci)')
ON CONFLICT (nama_permission) DO NOTHING;

INSERT INTO jabatan_permissions (jabatan_id, permission_id)
SELECT j.id, p.id
  FROM jabatans j
  JOIN permissions p ON p.nama_permission = 'install_project_plan'
 WHERE LOWER(j.nama_jabatan) = 'super admin'
   AND NOT EXISTS (
     SELECT 1 FROM jabatan_permissions jp WHERE jp.jabatan_id = j.id AND jp.permission_id = p.id
   );

-- NULL = ikuti baseline (project lama yang sudah punya baseline dianggap terkunci)
ALTER TABLE install_v2_projects ADD COLUMN IF NOT EXISTS plan_locked BOOLEAN;
