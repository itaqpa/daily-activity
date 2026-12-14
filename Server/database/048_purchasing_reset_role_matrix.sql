-- Matrix role Purchasing harus dikonfigurasi manual oleh Admin.
-- Hapus grant granular otomatis dari migration default sebelumnya.
DELETE FROM jabatan_permissions jp
USING permissions p, divisis d
WHERE jp.permission_id = p.id
  AND jp.divisi_id = d.id
  AND d.kode_divisi = 'PUR'
  AND p.nama_permission LIKE 'purchasing_%'
  AND p.nama_permission <> 'purchasing_view';

DELETE FROM divisi_permissions dp
USING permissions p, divisis d
WHERE dp.permission_id = p.id
  AND dp.divisi_id = d.id
  AND d.kode_divisi = 'PUR'
  AND p.nama_permission LIKE 'purchasing_%'
  AND p.nama_permission <> 'purchasing_view';
