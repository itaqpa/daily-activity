/**
 * Utility to sync / auto-assign user permissions for Installation Project leaders
 * Sesuai logic surveyPermissions.js
 */
export const syncInstallationProjectPermissionsForUsers = async (pool, affectedUserIdentifiers = []) => {
  if (!affectedUserIdentifiers || affectedUserIdentifiers.length === 0) return;

  const client = await pool.connect();
  try {
    // Kumpulkan user IDs yang valid (dari id angka atau nama user)
    const rawIds = [];
    const rawNames = [];

    for (const item of affectedUserIdentifiers) {
      if (!item) continue;
      if (typeof item === 'object') {
        if (item.value && !isNaN(Number(item.value))) rawIds.push(Number(item.value));
        else if (item.value) rawNames.push(String(item.value).trim());
        if (item.id && !isNaN(Number(item.id))) rawIds.push(Number(item.id));
        if (item.name) rawNames.push(String(item.name).trim());
        if (item.label) rawNames.push(String(item.label).trim());
      } else if (!isNaN(Number(item)) && Number(item) > 0) {
        rawIds.push(Number(item));
      } else if (typeof item === 'string') {
        rawNames.push(item.trim());
      }
    }

    let validUserIds = [...new Set(rawIds)];

    if (rawNames.length > 0) {
      const matchedUsers = await client.query(
        `SELECT id FROM users WHERE LOWER(TRIM(name)) = ANY($1::text[]) OR LOWER(TRIM(username)) = ANY($1::text[])`,
        [rawNames.map(n => n.toLowerCase())]
      );
      for (const row of matchedUsers.rows) {
        validUserIds.push(row.id);
      }
      validUserIds = [...new Set(validUserIds)];
    }

    if (validUserIds.length === 0) return;

    // Permission yang otomatis diberikan ke leader proyek instalasi
    const autoGrantedPermissions = [
      'install_project_view',
      'install_project_progress',
      'daily_progress_view',
      'daily_progress_create',
      'daily_progress_edit',
      'daily_progress_delete',
      'pengeluaran_view',
      'pengeluaran_create',
      'pengeluaran_edit',
      'pengeluaran_delete',
      'laporan_project_view'
    ];

    const permRes = await client.query(
      `SELECT id FROM permissions WHERE nama_permission = ANY($1::text[])`,
      [autoGrantedPermissions]
    );
    const permIds = permRes.rows.map(r => r.id);
    if (permIds.length === 0) return;

    for (const userId of validUserIds) {
      // Ambil data user (id, name, username) untuk pengecekan
      const userRes = await client.query(`SELECT id, name, username FROM users WHERE id = $1`, [userId]);
      if (userRes.rows.length === 0) continue;
      const u = userRes.rows[0];

      // Cek apakah user menjadi leader di ANY project yang aktif (status NOT IN ('closed', 'close'))
      const activeProjectRes = await client.query(
        `SELECT count(*) as count 
         FROM projects 
         WHERE LOWER(COALESCE(status, '')) NOT IN ('closed', 'close')
         AND (
           LOWER(COALESCE(leader, '')) LIKE '%' || LOWER($1) || '%'
           OR LOWER(COALESCE(leader, '')) LIKE '%' || LOWER($2) || '%'
           OR (leaders IS NOT NULL AND (
             leaders::jsonb @> $3::jsonb
             OR leaders::jsonb @> $4::jsonb
             OR leaders::jsonb @> $5::jsonb
             OR leaders::jsonb @> $6::jsonb
             OR leaders::jsonb @> $7::jsonb
           ))
         )`,
        [
          u.name,
          u.username || u.name,
          JSON.stringify([{ value: userId }]),
          JSON.stringify([{ value: String(userId) }]),
          JSON.stringify([{ id: userId }]),
          JSON.stringify([{ name: u.name }]),
          JSON.stringify([{ label: u.name }])
        ]
      );

      const hasLegacyProject = parseInt(activeProjectRes.rows[0].count, 10) > 0;

      // Installation Project V2 menyimpan leader sebagai nama, dicocokkan sama persis seperti cek akses di route V2
      const activeV2Res = await client.query(
        `SELECT 1 FROM install_v2_projects
          WHERE status <> 'closed' AND LOWER(TRIM(COALESCE(leader, ''))) = LOWER(TRIM($1))
          LIMIT 1`,
        [u.name || u.username || '']
      );
      const hasActiveProject = hasLegacyProject || activeV2Res.rows.length > 0;

      if (hasActiveProject) {
        // Berikan permission secara otomatis (is_auto_assigned = true)
        for (const permId of permIds) {
          await client.query(
            `INSERT INTO user_permissions (user_id, permission_id, data_scope, is_auto_assigned)
             SELECT u.id, $2::int,
                    -- Default OWN. Khusus leader V2, lingkup dari jabatan/divisi dipertahankan bila sudah ada,
                    -- karena izin langsung di user mengalahkan izin jabatan
                    CASE WHEN $3::boolean THEN 'OWN' ELSE COALESCE(
                      (SELECT jp.data_scope::text FROM jabatan_permissions jp
                        WHERE jp.permission_id = $2
                          AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
                          AND (jp.jabatan_id = u.jabatan_id
                            OR jp.jabatan_id IN (SELECT jabatan_id FROM user_additional_roles WHERE user_id = u.id))
                        ORDER BY array_position(ARRAY['ALL', 'DIVISION', 'OWN'], jp.data_scope::text) LIMIT 1),
                      (SELECT 'DIVISION' FROM divisi_permissions dp WHERE dp.divisi_id = u.divisi_id AND dp.permission_id = $2),
                      'OWN') END,
                    true
               FROM users u
              WHERE u.id = $1
             ON CONFLICT (user_id, permission_id) 
             DO UPDATE SET data_scope = EXCLUDED.data_scope WHERE user_permissions.is_auto_assigned = true`,
            [userId, permId, hasLegacyProject]
          );
        }
      } else {
        // Cabut auto-assigned permission jika sudah tidak punya project aktif
        await client.query(
          `DELETE FROM user_permissions 
           WHERE user_id = $1 AND permission_id = ANY($2::int[]) AND is_auto_assigned = true`,
          [userId, permIds]
        );
      }
    }
  } catch (err) {
    console.error('Error in syncInstallationProjectPermissionsForUsers:', err);
  } finally {
    client.release();
  }
};
