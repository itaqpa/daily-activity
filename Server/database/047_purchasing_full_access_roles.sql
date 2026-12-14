-- Semua role operasional Purchasing mendapat akses penuh hanya pada modul Purchasing.
INSERT INTO divisi_permissions (divisi_id, permission_id)
SELECT d.id, p.id
FROM divisis d CROSS JOIN permissions p
WHERE d.kode_divisi = 'PUR' AND p.nama_permission LIKE 'purchasing_%'
ON CONFLICT DO NOTHING;

INSERT INTO jabatan_permissions (jabatan_id, permission_id, divisi_id)
SELECT j.id, p.id, d.id
FROM jabatans j
CROSS JOIN permissions p
CROSS JOIN divisis d
WHERE d.kode_divisi = 'PUR'
  AND LOWER(j.nama_jabatan) IN ('staff', 'admin staff', 'spv', 'leader', 'manager')
  AND p.nama_permission LIKE 'purchasing_%'
ON CONFLICT DO NOTHING;
