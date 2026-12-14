-- Role dan departemen yang dipakai khusus User Management Purchasing.
INSERT INTO divisis (nama_divisi, kode_divisi)
VALUES ('Purchasing', 'PUR')
ON CONFLICT (kode_divisi) DO NOTHING;

INSERT INTO jabatans (nama_jabatan, level) VALUES
('Admin Staff', 2),
('SPV', 3)
ON CONFLICT DO NOTHING;

-- Semua role Purchasing dapat membuka workspace Purchasing, termasuk User Management.
INSERT INTO divisi_permissions (divisi_id, permission_id)
SELECT d.id, p.id
FROM divisis d CROSS JOIN permissions p
WHERE d.kode_divisi = 'PUR' AND p.nama_permission = 'purchasing_view'
ON CONFLICT DO NOTHING;

INSERT INTO jabatan_permissions (jabatan_id, permission_id)
SELECT j.id, p.id
FROM jabatans j CROSS JOIN permissions p
WHERE LOWER(j.nama_jabatan) IN ('staff', 'admin staff', 'leader', 'spv', 'manager')
  AND p.nama_permission = 'purchasing_view'
ON CONFLICT DO NOTHING;
