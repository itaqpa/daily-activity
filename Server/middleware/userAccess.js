import { aksesPurchasing, punyaIzin } from './purchasingAccess.js';

const SESI_HABIS = 'Sesi login tidak berlaku. Silakan login ulang.';
const GAGAL = 'Gagal memeriksa hak akses.';

// Status user dibaca dari database, bukan dari tanda login, supaya user yang
// dinonaktifkan atau diganti jabatannya langsung kehilangan akses.
async function aksesUser(pool, userId) {
  const akses = await aksesPurchasing(pool, userId);
  return {
    ...akses,
    punya: async (izin) => akses.superAdmin || (akses.aktif && punyaIzin(pool, userId, izin))
  };
}

export function wajibLogin(pool) {
  return async (req, res, next) => {
    try {
      if (!(await aksesPurchasing(pool, req.user?.id)).aktif) return res.status(401).json({ error: SESI_HABIS });
      return next();
    } catch (error) {
      console.error('[akses] Gagal memeriksa login:', error.message);
      return res.status(500).json({ error: GAGAL });
    }
  };
}

const ditolak = (res, izin) => res.status(403).json({ error: `Anda tidak punya izin untuk tindakan ini (${izin}).` });

// Penjaga /api/users. Tulisan dari modul Purchasing diperiksa oleh jagaUserPurchasing.
export function jagaUser(pool) {
  return async (req, res, next) => {
    try {
      const akses = await aksesUser(pool, req.user?.id);
      if (!akses.aktif) return res.status(401).json({ error: SESI_HABIS });

      if (req.method === 'GET' || req.method === 'HEAD') {
        const rincian = await akses.punya('user_view') || await akses.punya('akses_view')
          || await akses.boleh('user_management', 'view');
        if (!rincian) {
          // Modul lain hanya butuh nama user untuk pilihan, bukan hak aksesnya.
          const kirim = res.json.bind(res);
          res.json = (data) => kirim(Array.isArray(data)
            ? data.map(({ permissions: _p, additional_roles: _r, ...user }) => user)
            : data);
        }
        return next();
      }

      if (req.body?.purchasing_only || String(req.query?.purchasing_only || '').toLowerCase() === 'true') return next();

      const bagian = decodeURIComponent(req.path).split('/').filter(Boolean);
      const massal = req.method === 'POST' && bagian[0]?.toLowerCase() === 'bulk';
      const targetId = req.method === 'POST' ? null : bagian[0];
      if (targetId !== null && !/^\d{1,18}$/.test(targetId || '')) return res.status(400).json({ error: 'ID user tidak valid.' });

      // Edit Profil: data diri sendiri boleh diubah, jabatan dan hak akses tidak.
      const diriSendiri = req.method === 'PUT' && bagian.length === 1 && Number(targetId) === Number(req.user.id);
      if (diriSendiri && (req.body?.profil_saja || !(await akses.punya('user_edit')))) {
        const asli = (await pool.query('SELECT name, username, email, is_active, divisi_id, jabatan_id FROM users WHERE id = $1', [targetId])).rows[0];
        const { name = asli.name, username = asli.username, email = asli.email, password } = req.body || {};
        req.body = { ...asli, name, username, email, password };
        return next();
      }

      const wajib = massal ? ['user_create', 'user_edit']
        : [req.method === 'POST' ? 'user_create' : req.method === 'DELETE' ? 'user_delete' : 'user_edit'];
      for (const izin of wajib) if (!(await akses.punya(izin))) return ditolak(res, izin);
      if (massal && !Array.isArray(req.body)) return res.status(400).json({ error: 'Daftar user tidak valid.' });
      if (akses.superAdmin) return next();

      // Selain Super Admin: tidak boleh menyentuh atau membuat Super Admin.
      const baris = massal ? req.body : [req.body || {}];
      const targetIds = targetId ? [targetId] : [];
      if (massal) {
        const nama = baris.map((row) => String(row?.username || '')).filter(Boolean);
        targetIds.push(...(await pool.query('SELECT id FROM users WHERE username = ANY($1)', [nama])).rows.map((row) => row.id));
      }
      for (const id of targetIds) {
        if ((await aksesPurchasing(pool, id, { termasukNonaktif: true })).superAdmin) {
          return res.status(403).json({ error: 'Akun Super Admin hanya dapat diubah oleh Super Admin.' });
        }
      }
      const jabatan = baris.flatMap((row) => [row?.jabatan_id, ...(Array.isArray(row?.additional_roles) ? row.additional_roles : [])])
        .map(Number).filter(Number.isSafeInteger);
      const adaSuper = (await pool.query(
        "SELECT 1 FROM jabatans WHERE id = ANY($1::bigint[]) AND (id = 1 OR nama_jabatan ~* 'super\\s*admin') LIMIT 1", [jabatan]
      )).rows.length;
      if (adaSuper) return res.status(403).json({ error: 'Jabatan Super Admin hanya dapat diberikan oleh Super Admin.' });
      // Hak akses langsung diatur lewat Manajemen Akses.
      if (!massal && req.body && !(await akses.punya('akses_edit'))) delete req.body.permissions;
      return next();
    } catch (error) {
      if (error instanceof URIError) return res.status(400).json({ error: 'Alamat tidak valid.' });
      console.error('[akses] Gagal memeriksa izin user:', error.message);
      return res.status(500).json({ error: GAGAL });
    }
  };
}

// Penjaga /api/permissions.
export function jagaHakAkses(pool) {
  return async (req, res, next) => {
    try {
      const akses = await aksesUser(pool, req.user?.id);
      if (!akses.aktif) return res.status(401).json({ error: SESI_HABIS });
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (await akses.punya('akses_view')) return next();
        if (akses.admin && await akses.boleh('user_privilege', 'view')) {
          const idUser = req.path.match(/^\/user\/(\d{1,18})\/?$/i)?.[1];
          const lain = /^\/(jabatan\/\d+)?\/?$/i.test(req.path);
          const target = idUser ? await aksesPurchasing(pool, idUser, { termasukNonaktif: true }) : null;
          if (lain || (target?.anggota && !target.superAdmin)) return next();
        }
        return ditolak(res, 'akses_view');
      }
      // Dua alamat ini diteruskan ke simpanMatrixPurchasing yang punya pemeriksaan sendiri.
      if (req.body?.purchasing_only && /^\/(jabatan|user)\/[^/]+\/?$/i.test(req.path)) return next();
      if (!(await akses.punya('akses_edit'))) return ditolak(res, 'akses_edit');
      return next();
    } catch (error) {
      console.error('[akses] Gagal memeriksa hak akses:', error.message);
      return res.status(500).json({ error: GAGAL });
    }
  };
}
