// Hak akses Survey Kepuasan per menu dan per aksi (survey_kepuasan_<menu>_<aksi>).
// Lingkup data (ALL / DIVISION / OWN) ada di setiap hak "view" dan dipakai untuk menentukan data yang terlihat.
const rank = { OWN: 1, DIVISION: 2, ALL: 3 };
const MENUS = {
  dashboard: ['view', 'export'],
  form: ['view', 'create', 'edit', 'delete', 'export'],
  laporan: ['view', 'export'],
  data_survey: ['view', 'import', 'edit'],
  master_pertanyaan: ['view', 'edit'],
};
const NAMES = Object.entries(MENUS).flatMap(([menu, actions]) => actions.map(a => `survey_kepuasan_${menu}_${a}`));

const isSuperName = v => /^super[\s_-]*admin(istrator)?$/i.test(String(v || '').trim());

export async function surveyAccess(pool, userId) {
  const { rows: [u] } = await pool.query('SELECT u.name,u.role,u.jabatan_id,u.divisi_id,j.nama_jabatan FROM users u LEFT JOIN jabatans j ON j.id=u.jabatan_id WHERE u.id=$1', [userId]);
  if (!u) return null;
  const role = String(u.role || '').toLowerCase();
  const perms = {};
  // Super Admin (jabatan utama, role, atau jabatan tambahan) selalu punya semua hak, tanpa bergantung isi tabel permission.
  let superAdmin = Number(u.jabatan_id) === 1 || isSuperName(role) || isSuperName(u.nama_jabatan);
  if (!superAdmin) {
    const { rows } = await pool.query('SELECT j.nama_jabatan FROM user_additional_roles uar JOIN jabatans j ON j.id=uar.jabatan_id WHERE uar.user_id=$1', [userId]);
    superAdmin = rows.some(r => isSuperName(r.nama_jabatan));
  }
  if (superAdmin) {
    for (const n of NAMES) perms[n] = 'ALL';
  } else {
    const add = (n, s) => { if (!perms[n] || rank[s] > rank[perms[n]]) perms[n] = s; };
    for (const r of (await pool.query("SELECT p.nama_permission n,COALESCE(up.data_scope,'ALL') s FROM user_permissions up JOIN permissions p ON p.id=up.permission_id WHERE up.user_id=$1 AND p.nama_permission LIKE 'survey_kepuasan_%'", [userId])).rows) add(r.n, r.s);
    for (const r of (await pool.query(`SELECT p.nama_permission n,jp.data_scope s FROM jabatan_permissions jp JOIN permissions p ON p.id=jp.permission_id
      WHERE p.nama_permission LIKE 'survey_kepuasan_%' AND (jp.jabatan_id=$1 OR jp.jabatan_id IN (SELECT jabatan_id FROM user_additional_roles WHERE user_id=$2))
      AND (jp.divisi_id IS NULL OR jp.divisi_id=$3)`, [u.jabatan_id, userId, u.divisi_id])).rows) add(r.n, r.s);
  }
  // Admin Staff bukan Staff biasa: lingkupnya mengikuti hak yang diberikan (default ALL).
  const jabatan = String(u.nama_jabatan || '').trim().toLowerCase();
  const isStaff = superAdmin ? false : jabatan ? jabatan.includes('staff') && !jabatan.includes('admin') : role === 'staff';
  const has = (menu, action) => !!perms[`survey_kepuasan_${menu}_${action}`];
  // can.<menu>.<aksi> = true/false
  const can = {};
  for (const [menu, actions] of Object.entries(MENUS)) {
    can[menu] = {};
    for (const a of actions) can[menu][a] = has(menu, a);
  }
  // Lingkup data: yang paling luas dari menu yang memuat data survei (Ringkasan, Form survei, Laporan)
  const dataScopes = ['survey_kepuasan_dashboard_view', 'survey_kepuasan_form_view', 'survey_kepuasan_laporan_view']
    .map(n => perms[n]).filter(Boolean);
  const scope = dataScopes.length ? dataScopes.reduce((a, b) => (rank[b] > rank[a] ? b : a)) : null;
  return {
    name: u.name,
    userId: String(userId),
    divisiId: u.divisi_id == null ? null : String(u.divisi_id),
    isStaff,
    scope,
    // Lingkup khusus menu Data Survey, terpisah dari lingkup data survei
    dataSurveyScope: perms.survey_kepuasan_data_survey_view || null,
    // Bisa membuka modul apa pun yang memuat data survei
    canOpen: dataScopes.length > 0,
    can,
    viewAll: scope === 'ALL' && !isStaff,
    superAdmin,
    createAll: has('form', 'create') && !isStaff && perms.survey_kepuasan_form_create === 'ALL',
  };
}
