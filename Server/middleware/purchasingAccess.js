// Aturan akses modul Purchasing, dipakai bersama oleh route PO, user, dan hak akses.
export const ROLE_PURCHASING = ['staff', 'admin staff', 'leader', 'spv', 'manager'];

const AKTOR_SQL = `
  SELECT u.id, u.jabatan_id, u.role, j.nama_jabatan, d.nama_divisi
    FROM users u
    LEFT JOIN jabatans j ON j.id = u.jabatan_id
    LEFT JOIN divisis d ON d.id = u.divisi_id
   WHERE u.id = $1 AND ($2 OR (u.deleted_at IS NULL AND COALESCE(u.is_active, TRUE)))`;

// Harus sama dengan izin yang dikirim saat login (/api/me) supaya tombol yang
// terlihat di layar dan yang diterima server tidak berbeda.
const IZIN_SQL = `
  SELECT EXISTS (
    SELECT 1
      FROM permissions p
      JOIN users u ON u.id = $1
     WHERE p.nama_permission = $2
       AND (
         EXISTS (SELECT 1 FROM user_permissions up WHERE up.user_id = u.id AND up.permission_id = p.id)
         OR EXISTS (SELECT 1 FROM divisi_permissions dp WHERE dp.divisi_id = u.divisi_id AND dp.permission_id = p.id)
         OR EXISTS (
           SELECT 1 FROM jabatan_permissions jp
            WHERE jp.permission_id = p.id
              AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
              AND (jp.jabatan_id = u.jabatan_id
                OR jp.jabatan_id IN (SELECT uar.jabatan_id FROM user_additional_roles uar WHERE uar.user_id = u.id))
         )
       )
  ) AS allowed`;

export async function punyaIzin(pool, userId, namaIzin) {
  return Boolean((await pool.query(IZIN_SQL, [userId, namaIzin])).rows[0]?.allowed);
}

export async function aksesPurchasing(pool, userId, { termasukNonaktif = false } = {}) {
  const row = userId ? (await pool.query(AKTOR_SQL, [userId, termasukNonaktif])).rows[0] : null;
  const role = String(row?.role || '').trim().toLowerCase();
  const jabatan = String(row?.nama_jabatan || '').trim();
  const superAdmin = Boolean(row) && (Number(row.jabatan_id) === 1
    || /super\s*admin/i.test(jabatan)
    || ['admin', 'superadmin', 'super admin', 'super-admin'].includes(role));
  const divisiPurchasing = /purchasing/i.test(row?.nama_divisi || '');
  return {
    aktif: Boolean(row),
    superAdmin,
    anggota: superAdmin || (divisiPurchasing && ROLE_PURCHASING.includes(jabatan.toLowerCase())),
    admin: superAdmin || (divisiPurchasing && /admin/i.test(jabatan)),
    async boleh(menu, action) {
      if (superAdmin) return true;
      if (!this.anggota) return false;
      return punyaIzin(pool, userId, `purchasing_${menu}_${action}`);
    }
  };
}

// Simpan matrix Purchasing untuk role (jenis 'role') atau pengecualian user ('user').
export async function simpanMatrixPurchasing(pool, req, res, jenis) {
  const client = await pool.connect();
  let mulai = false;
  try {
    const akses = await aksesPurchasing(client, req.user?.id);
    if (!akses.admin || !(await akses.boleh('user_privilege', 'edit'))) {
      return res.status(403).json({ error: 'Hanya Admin Purchasing yang dapat mengatur User Privilege Purchasing.' });
    }
    if (!Array.isArray(req.body?.permissions)) return res.status(400).json({ error: 'Daftar permission tidak valid.' });
    const diminta = [...new Set(req.body.permissions.map(Number))];
    // purchasing_view adalah pintu masuk modul dan tidak diatur dari matrix ini.
    const izin = await client.query(
      "SELECT id FROM permissions WHERE id = ANY($1::bigint[]) AND nama_permission LIKE 'purchasing\\_%' AND nama_permission <> 'purchasing_view'",
      [diminta.filter(Number.isSafeInteger)]
    );
    const izinIds = izin.rows.map((row) => Number(row.id));
    if (izinIds.length !== diminta.length) return res.status(400).json({ error: 'Hanya permission Purchasing yang dapat diatur di sini.' });

    await client.query('BEGIN');
    mulai = true;
    if (jenis === 'role') {
      const divisi = (await client.query("SELECT id FROM divisis WHERE id = $1 AND nama_divisi ILIKE '%purchasing%'", [Number(req.body.divisi_id) || 0])).rows[0];
      // Master jabatan bisa berisi nama ganda (Spv dan SPV); keduanya harus ikut berubah.
      const jabatan = (await client.query(
        `SELECT j.id FROM jabatans j
          WHERE LOWER(TRIM(j.nama_jabatan)) = (SELECT LOWER(TRIM(nama_jabatan)) FROM jabatans WHERE id = $1)
            AND LOWER(TRIM(j.nama_jabatan)) = ANY($2)`,
        [Number(req.params.id) || 0, ROLE_PURCHASING]
      )).rows.map((row) => row.id);
      if (!divisi || !jabatan.length) {
        await client.query('ROLLBACK');
        mulai = false;
        return res.status(400).json({ error: 'Role atau divisi bukan milik Purchasing.' });
      }
      await client.query(
        `DELETE FROM jabatan_permissions jp USING permissions p
          WHERE jp.permission_id = p.id AND jp.jabatan_id = ANY($1) AND jp.divisi_id = $2
            AND p.nama_permission LIKE 'purchasing\\_%' AND p.nama_permission <> 'purchasing_view'`,
        [jabatan, divisi.id]
      );
      await client.query(
        `INSERT INTO jabatan_permissions (jabatan_id, permission_id, data_scope, divisi_id)
         SELECT j.id, p.id, 'ALL', $3 FROM unnest($1::bigint[]) AS j(id) CROSS JOIN unnest($2::bigint[]) AS p(id)
         ON CONFLICT DO NOTHING`,
        [jabatan, izinIds, divisi.id]
      );
    } else {
      const target = await aksesPurchasing(client, req.params.id);
      if (!target.anggota || target.superAdmin) {
        await client.query('ROLLBACK');
        mulai = false;
        return res.status(400).json({ error: 'User ini bukan user Purchasing.' });
      }
      await client.query(
        `DELETE FROM user_permissions up USING permissions p
          WHERE up.permission_id = p.id AND up.user_id = $1 AND up.is_auto_assigned = false
            AND p.nama_permission LIKE 'purchasing\\_%' AND p.nama_permission <> 'purchasing_view'`,
        [req.params.id]
      );
      await client.query(
        `INSERT INTO user_permissions (user_id, permission_id, data_scope, is_auto_assigned)
         SELECT $1, p.id, 'ALL', false FROM unnest($2::bigint[]) AS p(id)
         ON CONFLICT (user_id, permission_id) DO UPDATE SET data_scope = 'ALL'`,
        [req.params.id, izinIds]
      );
    }
    await client.query('COMMIT');
    mulai = false;
    return res.json({ message: 'Hak akses Purchasing berhasil diperbarui' });
  } catch (error) {
    if (mulai) await client.query('ROLLBACK');
    console.error('[purchasing] Gagal menyimpan hak akses:', error.message);
    return res.status(500).json({ error: 'Gagal menyimpan hak akses Purchasing.' });
  } finally {
    client.release();
  }
}

// Penjaga kelola user dari halaman User Management Purchasing.
export function jagaUserPurchasing(pool) {
  return async (req, res, next) => {
    const purchasing = req.body?.purchasing_only || String(req.query?.purchasing_only || '').toLowerCase() === 'true';
    if (!purchasing || req.method === 'GET') return next();
    try {
      const akses = await aksesPurchasing(pool, req.user?.id);
      const action = req.method === 'POST' ? 'create' : req.method === 'DELETE' ? 'delete' : 'edit';
      if (!(await akses.boleh('user_management', action))) {
        return res.status(403).json({ error: `Permission ditolak: purchasing_user_management_${action}` });
      }
      const bagian = req.path.split('/').filter(Boolean);
      if (req.method === 'POST' ? bagian.length : !/^\d{1,18}$/.test(bagian[0] || '')) {
        return res.status(400).json({ error: 'Alamat user tidak valid.' });
      }
      const targetId = Number(bagian[0]) || null;
      // Penanda bisa datang dari alamat saja; samakan agar pemeriksaan divisi dan role tetap berjalan.
      if (req.method !== 'DELETE') req.body = { ...req.body, purchasing_only: true };
      if (targetId) {
        const target = (await pool.query(
          `SELECT u.jabatan_id, u.role, j.nama_jabatan, d.nama_divisi FROM users u
             LEFT JOIN jabatans j ON j.id = u.jabatan_id LEFT JOIN divisis d ON d.id = u.divisi_id
            WHERE u.id = $1`, [targetId])).rows[0];
        if (!target || !/purchasing/i.test(target.nama_divisi || '') || /super\s*admin/i.test(target.nama_jabatan || '') || /admin/i.test(target.role || '')) {
          return res.status(403).json({ error: 'Hanya user Purchasing yang dapat dikelola di sini.' });
        }
      }
      if (req.body && typeof req.body === 'object') {
        // Izin langsung hanya diatur lewat User Privilege, bukan lewat form user.
        delete req.body.permissions;
        const tambahan = req.body.additional_roles;
        if (Array.isArray(tambahan) && tambahan.length) {
          const sah = (await pool.query(
            `SELECT COUNT(*)::int AS n FROM jabatans j
              WHERE j.id = ANY($1::bigint[])
                AND (LOWER(TRIM(j.nama_jabatan)) = ANY($2)
                  OR EXISTS (SELECT 1 FROM user_additional_roles uar WHERE uar.user_id = $3 AND uar.jabatan_id = j.id))`,
            [tambahan.map(Number), ROLE_PURCHASING, targetId]
          )).rows[0].n;
          if (sah !== new Set(tambahan.map(Number)).size) return res.status(403).json({ error: 'Role tambahan harus role Purchasing.' });
        }
      }
      return next();
    } catch (error) {
      console.error('[purchasing] Gagal memeriksa izin user:', error.message);
      return res.status(500).json({ error: 'Gagal memeriksa hak akses.' });
    }
  };
}
