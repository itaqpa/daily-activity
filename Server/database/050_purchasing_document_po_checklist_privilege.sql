-- 050_purchasing_document_po_checklist_privilege.sql
-- Tambah permission khusus checklist kelengkapan dokumen di Document PO
-- agar bisa diatur terpisah dari hak Edit (Tanggal Finish & Keterangan).

INSERT INTO permissions (nama_permission, deskripsi)
VALUES (
  'purchasing_document_po_checklist',
  'Checklist kelengkapan dokumen (BPB, SJ, INV, FP, Finish) pada Document PO'
)
ON CONFLICT (nama_permission) DO NOTHING;

-- Wariskan ke role/user yang sudah memiliki purchasing_document_po_edit
INSERT INTO jabatan_permissions (jabatan_id, permission_id, divisi_id)
SELECT jp.jabatan_id, p_new.id, jp.divisi_id
FROM jabatan_permissions jp
JOIN permissions p_old ON p_old.id = jp.permission_id
JOIN permissions p_new ON p_new.nama_permission = 'purchasing_document_po_checklist'
WHERE p_old.nama_permission = 'purchasing_document_po_edit'
ON CONFLICT DO NOTHING;

INSERT INTO user_permissions (user_id, permission_id)
SELECT up.user_id, p_new.id
FROM user_permissions up
JOIN permissions p_old ON p_old.id = up.permission_id
JOIN permissions p_new ON p_new.nama_permission = 'purchasing_document_po_checklist'
WHERE p_old.nama_permission = 'purchasing_document_po_edit'
ON CONFLICT DO NOTHING;
