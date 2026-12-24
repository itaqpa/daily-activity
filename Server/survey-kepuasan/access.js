// Hak akses Survey Kepuasan dari tabel permission aplikasi (user, jabatan, jabatan tambahan).
const rank = { OWN: 1, DIVISION: 2, ALL: 3 };
const NAMES = ['survey_kepuasan_view', 'survey_kepuasan_create', 'survey_kepuasan_edit', 'survey_kepuasan_export'];
export async function surveyAccess(pool, userId) {
  const { rows: [u] } = await pool.query('SELECT u.name,u.role,u.jabatan_id,u.divisi_id FROM users u WHERE u.id=$1', [userId]);
  if (!u) return null;
  const role = String(u.role || '').toLowerCase();
  const perms = {};
  if (Number(u.jabatan_id) === 1 || role === 'superadmin' || role === 'super admin') {
    for (const n of NAMES) perms[n] = 'ALL';
  } else {
    const add = (n, s) => { if (!perms[n] || rank[s] > rank[perms[n]]) perms[n] = s; };
    for (const r of (await pool.query("SELECT p.nama_permission n,COALESCE(up.data_scope,'ALL') s FROM user_permissions up JOIN permissions p ON p.id=up.permission_id WHERE up.user_id=$1 AND p.nama_permission LIKE 'survey_kepuasan_%'", [userId])).rows) add(r.n, r.s);
    for (const r of (await pool.query(`SELECT p.nama_permission n,jp.data_scope s FROM jabatan_permissions jp JOIN permissions p ON p.id=jp.permission_id
      WHERE p.nama_permission LIKE 'survey_kepuasan_%' AND (jp.jabatan_id=$1 OR jp.jabatan_id IN (SELECT jabatan_id FROM user_additional_roles WHERE user_id=$2))
      AND (jp.divisi_id IS NULL OR jp.divisi_id=$3)`, [u.jabatan_id, userId, u.divisi_id])).rows) add(r.n, r.s);
  }
  const has = n => !!perms['survey_kepuasan_' + n];
  return {
    name: u.name,
    can: { view: has('view'), viewAll: has('view') && perms.survey_kepuasan_view !== 'OWN', create: has('create'), edit: has('edit'), export: has('export') },
    createAll: has('create') && perms.survey_kepuasan_create !== 'OWN'
  };
}
