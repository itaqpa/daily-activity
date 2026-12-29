// Super Admin (jabatan utama, role, atau jabatan tambahan) selalu boleh membuka Survey Kepuasan.
export const isSurveySuperAdmin = user => !!user && (Number(user.jabatan_id) === 1 ||
  [user.jabatan, user.role, ...(user.additional_roles_data || []).map(r => r.nama_jabatan)]
    .some(v => /^super[\s_-]*admin(istrator)?$/i.test(String(v || '').trim())));

const MENUS = { dashboard: ['view', 'export'], form: ['view', 'create', 'edit', 'delete', 'export'], laporan: ['view', 'export'], data_survey: ['view', 'import', 'edit'], master_pertanyaan: ['view', 'edit'] };
const build = allow => Object.fromEntries(Object.entries(MENUS).map(([m, list]) => [m, Object.fromEntries(list.map(a => [a, !!allow(m, a)]))]));

// Hak per menu untuk layar. Super Admin selalu penuh. Server versi lama mengirim hak datar (view/create/edit/export), jadi dipetakan ke menu.
export function surveyCan(user, data) {
  if (!data) return build(() => false);
  if (isSurveySuperAdmin(user)) return build(() => true);
  const c = data.can;
  if (!c) return build(() => data.admin);
  if (typeof c.form === 'object') return build((m, a) => c[m]?.[a]);
  return build((m, a) => m === 'data_survey' || m === 'master_pertanyaan' ? c.edit
    : a === 'view' ? c.view : a === 'export' ? c.export : c.create && a !== 'delete');
}
