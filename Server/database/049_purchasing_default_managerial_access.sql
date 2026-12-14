-- Default full access hanya untuk role senior Purchasing.
-- Staff sengaja tidak diberi permission granular otomatis.
INSERT INTO jabatan_permissions (jabatan_id, permission_id, divisi_id)
SELECT j.id, p.id, d.id
FROM jabatans j
CROSS JOIN permissions p
CROSS JOIN divisis d
WHERE d.kode_divisi = 'PUR'
  AND LOWER(j.nama_jabatan) IN ('admin staff', 'spv', 'leader', 'manager')
  AND p.nama_permission LIKE 'purchasing_%'
  AND p.nama_permission <> 'purchasing_view'
ON CONFLICT DO NOTHING;
