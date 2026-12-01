import express from 'express';

export default (pool) => {
  const router = express.Router();

  // GET /api/industrial-mapping/init
  // Mengambil data peta, daftar perusahaan, dan status/catatan sales milik user yang login
  router.get('/init', async (req, res) => {
    try {
      const userId = req.user?.id_user || req.user?.id;

      const mapRes = await pool.query(
        `SELECT w, h, box, d FROM industrial_mapping_maps WHERE name = 'indonesia' LIMIT 1`
      );

      const companiesRes = await pool.query(
        `SELECT id, company_key, nama_perusahaan, alamat, kbli,
                kategori_idx, kategori_nama, keyakinan,
                segmen_idx, segmen_nama, provinsi_idx, provinsi_nama,
                kab_kota, halaman, is_key_account, lat, lon, telepon, website, sumber
         FROM industrial_mapping_companies
         ORDER BY id ASC`
      );

      const catsMap = new Map();
      const segsMap = new Map();
      const provsMap = new Map();

      const rows = companiesRes.rows.map((c) => {
        catsMap.set(c.kategori_idx, c.kategori_nama);
        segsMap.set(c.segmen_idx, c.segmen_nama);
        provsMap.set(c.provinsi_idx, c.provinsi_nama);

        return [
          c.nama_perusahaan,
          c.alamat || '',
          c.kbli || '',
          c.kategori_idx,
          c.keyakinan,
          c.segmen_idx,
          c.provinsi_idx,
          c.kab_kota || '',
          c.halaman || '',
          c.is_key_account,
          c.lat,
          c.lon,
          null,
          c.telepon || '',
          c.website || '',
          c.sumber || ''
        ];
      });

      const toDenseArray = (m) => {
        if (m.size === 0) return [];
        const maxIdx = Math.max(...m.keys());
        const arr = new Array(maxIdx + 1).fill('');
        for (const [k, v] of m.entries()) arr[k] = v;
        return arr;
      };

      const notes = {};
      if (userId) {
        const notesRes = await pool.query(
          `SELECT c.company_key, n.status_prospek, n.catatan_sales, n.updated_at
           FROM industrial_mapping_notes n
           JOIN industrial_mapping_companies c ON c.id = n.company_id
           WHERE n.user_id = $1`,
          [userId]
        );
        notesRes.rows.forEach((n) => {
          notes[n.company_key] = {
            s: n.status_prospek,
            n: n.catatan_sales || '',
            t: new Date(n.updated_at).getTime()
          };
        });
      }

      const mapRow = mapRes.rows[0];
      res.json({
        map: mapRow
          ? { W: mapRow.w, H: mapRow.h, box: mapRow.box, d: mapRow.d }
          : null,
        data: {
          cats: toDenseArray(catsMap),
          segs: toDenseArray(segsMap),
          provs: toDenseArray(provsMap),
          rows
        },
        notes
      });
    } catch (err) {
      console.error('Error /api/industrial-mapping/init:', err);
      res.status(500).json({ error: 'Gagal memuat data industrial mapping' });
    }
  });

  // GET /api/industrial-mapping/company-notes?company_key=...
  // Mengambil semua catatan sales dari seluruh manpower untuk 1 perusahaan
  router.get('/company-notes', async (req, res) => {
    try {
      const { company_key } = req.query;
      if (!company_key) {
        return res.status(400).json({ error: 'company_key wajib diisi' });
      }
      const result = await pool.query(
        `SELECT n.id, n.user_id, n.status_prospek, n.catatan_sales, n.updated_at,
                COALESCE(u.name, u.username, 'User #' || n.user_id) AS user_name
         FROM industrial_mapping_notes n
         JOIN industrial_mapping_companies c ON c.id = n.company_id
         LEFT JOIN users u ON u.id = n.user_id
         WHERE c.company_key = $1
         ORDER BY n.updated_at DESC`,
        [company_key]
      );
      res.json({ notes: result.rows });
    } catch (err) {
      console.error('Error GET /api/industrial-mapping/company-notes:', err);
      res.status(500).json({ error: 'Gagal memuat catatan manpower' });
    }
  });

  // PUT /api/industrial-mapping/notes/:noteId
  // Edit catatan: user biasa hanya boleh edit miliknya sendiri (own), kecuali punya industrial_mapping_edit_all / Super Admin
  router.put('/notes/:noteId', async (req, res) => {
    try {
      const userId = req.user?.id_user || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'Unauthorized' });

      const { noteId } = req.params;
      const { status_prospek, catatan_sales } = req.body;

      const existing = await pool.query(
        `SELECT id, user_id FROM industrial_mapping_notes WHERE id = $1 LIMIT 1`,
        [noteId]
      );
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: 'Catatan tidak ditemukan' });
      }

      const note = existing.rows[0];
      const perms = Array.isArray(req.user?.permissions) ? req.user.permissions : [];
      const isSuperAdmin = (req.user?.role || '').toLowerCase() === 'super admin';
      const canEditAll = isSuperAdmin || perms.includes('industrial_mapping_edit_all');

      if (Number(note.user_id) !== Number(userId) && !canEditAll) {
        return res.status(403).json({ error: 'Anda hanya dapat mengedit catatan milik sendiri' });
      }

      await pool.query(
        `UPDATE industrial_mapping_notes
         SET status_prospek = $1, catatan_sales = $2, updated_at = CURRENT_TIMESTAMP
         WHERE id = $3`,
        [status_prospek || 'Belum dihubungi', catatan_sales || '', noteId]
      );

      res.json({ success: true });
    } catch (err) {
      console.error('Error PUT /api/industrial-mapping/notes/:noteId:', err);
      res.status(500).json({ error: 'Gagal mengubah catatan' });
    }
  });

  // DELETE /api/industrial-mapping/notes/:noteId
  // Hapus catatan: hanya user dengan permission industrial_mapping_delete / Super Admin
  router.delete('/notes/:noteId', async (req, res) => {
    try {
      const userId = req.user?.id_user || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'Unauthorized' });

      const perms = Array.isArray(req.user?.permissions) ? req.user.permissions : [];
      const isSuperAdmin = (req.user?.role || '').toLowerCase() === 'super admin';
      if (!isSuperAdmin && !perms.includes('industrial_mapping_delete')) {
        return res.status(403).json({ error: 'Anda tidak memiliki izin untuk menghapus catatan' });
      }

      const { noteId } = req.params;
      await pool.query(`DELETE FROM industrial_mapping_notes WHERE id = $1`, [noteId]);
      res.json({ success: true });
    } catch (err) {
      console.error('Error DELETE /api/industrial-mapping/notes/:noteId:', err);
      res.status(500).json({ error: 'Gagal menghapus catatan' });
    }
  });

  // POST /api/industrial-mapping/notes
  // Simpan / update status prospek & catatan sales untuk 1 perusahaan per user
  router.post('/notes', async (req, res) => {
    try {
      const userId = req.user?.id_user || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'Unauthorized' });

      const { company_key, status_prospek, catatan_sales } = req.body;
      if (!company_key) {
        return res.status(400).json({ error: 'company_key wajib diisi' });
      }

      const compRes = await pool.query(
        `SELECT id FROM industrial_mapping_companies WHERE company_key = $1 LIMIT 1`,
        [company_key]
      );
      if (compRes.rows.length === 0) {
        return res.status(404).json({ error: 'Perusahaan tidak ditemukan di database' });
      }

      const companyId = compRes.rows[0].id;
      await pool.query(
        `INSERT INTO industrial_mapping_notes (company_id, user_id, status_prospek, catatan_sales, updated_at)
         VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
         ON CONFLICT (company_id, user_id)
         DO UPDATE SET status_prospek = EXCLUDED.status_prospek,
                       catatan_sales = EXCLUDED.catatan_sales,
                       updated_at = CURRENT_TIMESTAMP`,
        [companyId, userId, status_prospek || 'Belum dihubungi', catatan_sales || '']
      );

      res.json({ success: true });
    } catch (err) {
      console.error('Error POST /api/industrial-mapping/notes:', err);
      res.status(500).json({ error: 'Gagal menyimpan catatan sales' });
    }
  });

  // GET /api/industrial-mapping/company-notes?company_key=...
  // Mengambil semua catatan sales dari seluruh manpower untuk 1 perusahaan
  router.get('/company-notes', async (req, res) => {
    try {
      const { company_key } = req.query;
      if (!company_key) {
        return res.status(400).json({ error: 'company_key wajib diisi' });
      }
      const result = await pool.query(
        `SELECT n.id, n.user_id, n.status_prospek, n.catatan_sales, n.updated_at,
                COALESCE(u.name, u.username, 'User #' || n.user_id) AS user_name
         FROM industrial_mapping_notes n
         JOIN industrial_mapping_companies c ON c.id = n.company_id
         LEFT JOIN users u ON u.id = n.user_id
         WHERE c.company_key = $1
         ORDER BY n.updated_at DESC`,
        [company_key]
      );
      res.json({ notes: result.rows });
    } catch (err) {
      console.error('Error GET /api/industrial-mapping/company-notes:', err);
      res.status(500).json({ error: 'Gagal memuat catatan manpower' });
    }
  });

  // PUT /api/industrial-mapping/notes/:noteId
  // Edit catatan: user biasa hanya boleh edit miliknya sendiri (own), kecuali punya industrial_mapping_edit_all / Super Admin
  router.put('/notes/:noteId', async (req, res) => {
    try {
      const userId = req.user?.id_user || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'Unauthorized' });

      const { noteId } = req.params;
      const { status_prospek, catatan_sales } = req.body;

      const existing = await pool.query(
        `SELECT id, user_id FROM industrial_mapping_notes WHERE id = $1 LIMIT 1`,
        [noteId]
      );
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: 'Catatan tidak ditemukan' });
      }

      const note = existing.rows[0];
      const perms = Array.isArray(req.user?.permissions) ? req.user.permissions : [];
      const isSuperAdmin = (req.user?.role || '').toLowerCase() === 'super admin';
      const canEditAll = isSuperAdmin || perms.includes('industrial_mapping_edit_all');

      if (Number(note.user_id) !== Number(userId) && !canEditAll) {
        return res.status(403).json({ error: 'Anda hanya dapat mengedit catatan milik sendiri' });
      }

      await pool.query(
        `UPDATE industrial_mapping_notes
         SET status_prospek = $1, catatan_sales = $2, updated_at = CURRENT_TIMESTAMP
         WHERE id = $3`,
        [status_prospek || 'Belum dihubungi', catatan_sales || '', noteId]
      );

      res.json({ success: true });
    } catch (err) {
      console.error('Error PUT /api/industrial-mapping/notes/:noteId:', err);
      res.status(500).json({ error: 'Gagal mengubah catatan' });
    }
  });

  // DELETE /api/industrial-mapping/notes/:noteId
  // Hapus catatan: hanya user dengan permission industrial_mapping_delete / Super Admin
  router.delete('/notes/:noteId', async (req, res) => {
    try {
      const userId = req.user?.id_user || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'Unauthorized' });

      const perms = Array.isArray(req.user?.permissions) ? req.user.permissions : [];
      const isSuperAdmin = (req.user?.role || '').toLowerCase() === 'super admin';
      if (!isSuperAdmin && !perms.includes('industrial_mapping_delete')) {
        return res.status(403).json({ error: 'Anda tidak memiliki izin untuk menghapus catatan' });
      }

      const { noteId } = req.params;
      await pool.query(`DELETE FROM industrial_mapping_notes WHERE id = $1`, [noteId]);
      res.json({ success: true });
    } catch (err) {
      console.error('Error DELETE /api/industrial-mapping/notes/:noteId:', err);
      res.status(500).json({ error: 'Gagal menghapus catatan' });
    }
  });

  // POST /api/industrial-mapping/notes/bulk
  // Bulk update status prospek & catatan sales untuk banyak perusahaan sekaligus per user
  router.post('/notes/bulk', async (req, res) => {
    const client = await pool.connect();
    try {
      const userId = req.user?.id_user || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'Unauthorized' });

      const { company_keys, status_prospek, catatan_sales } = req.body;
      if (!Array.isArray(company_keys) || company_keys.length === 0) {
        return res.status(400).json({ error: 'company_keys harus berupa array yang tidak kosong' });
      }

      await client.query('BEGIN');
      const compRes = await client.query(
        `SELECT id, company_key FROM industrial_mapping_companies WHERE company_key = ANY($1::varchar[])`,
        [company_keys]
      );

      for (const comp of compRes.rows) {
        await client.query(
          `INSERT INTO industrial_mapping_notes (company_id, user_id, status_prospek, catatan_sales, updated_at)
           VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
           ON CONFLICT (company_id, user_id)
           DO UPDATE SET status_prospek = EXCLUDED.status_prospek,
                         catatan_sales = CASE WHEN $4 <> '' THEN $4 ELSE industrial_mapping_notes.catatan_sales END,
                         updated_at = CURRENT_TIMESTAMP`,
          [comp.id, userId, status_prospek || 'Belum dihubungi', catatan_sales || '']
        );
      }

      await client.query('COMMIT');
      res.json({ success: true, updated: compRes.rows.length });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('Error POST /api/industrial-mapping/notes/bulk:', err);
      res.status(500).json({ error: 'Gagal melakukan bulk update catatan sales' });
    } finally {
      client.release();
    }
  });

  // POST /api/industrial-mapping/import
  // Import data perusahaan tambahan dari CSV/JSON ke industrial_mapping_companies
  router.post('/import', async (req, res) => {
    const client = await pool.connect();
    try {
      const { rows } = req.body;
      if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ error: 'Data import kosong' });
      }

      const existingMeta = await client.query(
        `SELECT
           COALESCE(MAX(kategori_idx), 0) AS max_kat,
           COALESCE(MAX(segmen_idx), 0) AS max_seg,
           COALESCE(MAX(provinsi_idx), 0) AS max_prov
         FROM industrial_mapping_companies`
      );
      let nextKat = Number(existingMeta.rows[0].max_kat) + 1;
      let nextSeg = Number(existingMeta.rows[0].max_seg) + 1;
      let nextProv = Number(existingMeta.rows[0].max_prov) + 1;

      const katRows = await client.query(`SELECT DISTINCT kategori_idx, kategori_nama FROM industrial_mapping_companies`);
      const segRows = await client.query(`SELECT DISTINCT segmen_idx, segmen_nama FROM industrial_mapping_companies`);
      const provRows = await client.query(`SELECT DISTINCT provinsi_idx, provinsi_nama FROM industrial_mapping_companies`);

      const katMap = new Map(katRows.rows.map((r) => [r.kategori_nama.toLowerCase(), r.kategori_idx]));
      const segMap = new Map(segRows.rows.map((r) => [r.segmen_nama.toLowerCase(), r.segmen_idx]));
      const provMap = new Map(provRows.rows.map((r) => [r.provinsi_nama.toLowerCase(), r.provinsi_idx]));

      await client.query('BEGIN');
      let inserted = 0;

      for (const item of rows) {
        const nama = String(item.nama_perusahaan || '').trim();
        const kab = String(item.kab_kota || '').trim();
        if (!nama) continue;

        const katName = String(item.kategori || 'Lainnya').trim();
        const segName = String(item.segmen || 'Umum').trim();
        const provName = String(item.provinsi || 'Lainnya').trim();

        let katIdx = katMap.get(katName.toLowerCase());
        if (katIdx === undefined) {
          katIdx = nextKat++;
          katMap.set(katName.toLowerCase(), katIdx);
        }

        let segIdx = segMap.get(segName.toLowerCase());
        if (segIdx === undefined) {
          segIdx = nextSeg++;
          segMap.set(segName.toLowerCase(), segIdx);
        }

        let provIdx = provMap.get(provName.toLowerCase());
        if (provIdx === undefined) {
          provIdx = nextProv++;
          provMap.set(provName.toLowerCase(), provIdx);
        }

        const companyKey = `${nama}|${kab}`.slice(0, 510);
        const keyakinan = String(item.keyakinan || '').toLowerCase() === 'tinggi' || item.keyakinan === 1 ? 1 : 0;
        const isKa = String(item.key_account || '').toLowerCase() === 'ya' || item.key_account === 1 ? 1 : 0;

        const result = await client.query(
          `INSERT INTO industrial_mapping_companies (
            company_key, nama_perusahaan, alamat, kbli,
            kategori_idx, kategori_nama, keyakinan,
            segmen_idx, segmen_nama, provinsi_idx, provinsi_nama,
            kab_kota, is_key_account, telepon, website, sumber
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
          ON CONFLICT (company_key) DO NOTHING`,
          [
            companyKey,
            nama,
            String(item.alamat || ''),
            String(item.kbli || ''),
            katIdx,
            katName,
            keyakinan,
            segIdx,
            segName,
            provIdx,
            provName,
            kab,
            isKa,
            String(item.telepon || ''),
            String(item.website || ''),
            String(item.sumber || 'Import Manual')
          ]
        );
        if (result.rowCount > 0) inserted++;
      }

      await client.query('COMMIT');
      res.json({ success: true, inserted, total: rows.length });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('Error POST /api/industrial-mapping/import:', err);
      res.status(500).json({ error: 'Gagal mengimport data perusahaan' });
    } finally {
      client.release();
    }
  });

  return router;
};
