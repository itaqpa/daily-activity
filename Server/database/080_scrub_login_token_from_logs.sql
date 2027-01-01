-- Tahap 2 keamanan: jangan simpan tanda login (JWT) di log aktivitas.
-- Token yang pernah tersimpan bisa dipakai memakai sesi orang lain, jadi kolomnya dihapus.
ALTER TABLE log_activity_all DROP COLUMN IF EXISTS token_used;
