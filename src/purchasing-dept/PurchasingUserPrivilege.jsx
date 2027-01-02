import { useEffect, useMemo, useState } from 'react';
import { Save, Shield } from 'lucide-react';
import { apiUrl } from '../api';
import { useAuth } from '../context/AuthContext';
import usePurchasingPermissions from './usePurchasingPermissions';

const PREFIX = 'purchasing_';
// Hanya aksi yang benar-benar ada di aplikasi, supaya setiap centang punya efek.
const MENUS = [
  { key: 'overview', label: 'Overview', actions: [] },
  { key: 'data_po', label: 'Data PO', actions: ['sync', 'export'] },
  { key: 'document_po', label: 'Document PO', actions: ['edit', 'checklist'] },
  { key: 'seleksi_vendor', label: 'Seleksi Vendor', actions: ['edit'] },
  { key: 'klaim_vendor', label: 'Klaim Vendor', actions: ['create', 'edit'] },
  { key: 'vendor_directory', label: 'Data Vendor', actions: ['create', 'edit'] },
  { key: 'register_smap', label: 'Register SMAP', actions: ['create', 'edit'] },
  { key: 'register_sml', label: 'Register SML', actions: ['create', 'edit'] },
  { key: 'kunjungan_vendor', label: 'Kunjungan Vendor', actions: ['create', 'edit'] },
  { key: 'rencana_evaluasi', label: 'Rencana Evaluasi', actions: ['edit'] },
  { key: 'laporan_bulanan', label: 'Laporan Bulanan', actions: [] },
  { key: 'kpi_activity_plan', label: 'KPI & Activity Plan', actions: [] },
  { key: 'master_purchaser', label: 'Master Purchaser', actions: ['create', 'edit'] },
  { key: 'user_management', label: 'User Management', actions: ['create', 'edit', 'delete', 'export'] },
  { key: 'user_privilege', label: 'User Privilege', actions: ['edit'], adminOnly: true }
];
const ACTION_LABELS = { create: 'Tambah', edit: 'Edit', delete: 'Hapus', checklist: 'Checklist', sync: 'Sync', export: 'Export' };
const ACTION_HINTS = { sync: 'Sync terbaru, Sync semua, dan perbarui per PO' };
const ROLE_NAMES = ['staff', 'admin staff', 'leader', 'spv', 'manager'];

const getJson = async (path) => {
  const response = await fetch(apiUrl(path));
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Gagal memuat data hak akses.');
  return data;
};
const toIds = (rows) => (Array.isArray(rows) ? rows : []).map((row) => Number(row.permission_id));

export default function PurchasingUserPrivilege() {
  const { user } = useAuth();
  const { canView, canEdit } = usePurchasingPermissions('user_privilege');
  const isAdmin = canView && /admin/i.test(`${user?.jabatan || ''} ${user?.role || ''}`);
  const [users, setUsers] = useState([]);
  const [jabatans, setJabatans] = useState([]);
  const [divisionId, setDivisionId] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [source, setSource] = useState('role');
  const [roleId, setRoleId] = useState('');
  const [userId, setUserId] = useState('');
  const [checked, setChecked] = useState([]);
  const [inherited, setInherited] = useState([]);
  const [loadedKey, setLoadedKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    Promise.all([getJson('/users?department=Purchasing'), getJson('/jabatans'), getJson('/divisis'), getJson('/permissions')])
      .then(([userRows, jabatanRows, divisiRows, permissionRows]) => {
        if (!active) return;
        setUsers(userRows);
        setJabatans(jabatanRows);
        setDivisionId(divisiRows.find((row) => /purchasing/i.test(row.nama_divisi || ''))?.id ?? null);
        setPermissions(permissionRows.filter((row) => row.nama_permission?.startsWith(PREFIX) && row.nama_permission !== 'purchasing_view'));
      })
      .catch((error) => active && setNotice({ ok: false, text: error.message }));
    return () => { active = false; };
  }, [isAdmin]);

  const roles = useMemo(() => {
    const byName = new Map();
    jabatans.forEach((row) => {
      const name = String(row.nama_jabatan || '').trim().toLowerCase();
      if (ROLE_NAMES.includes(name) && !byName.has(name)) byName.set(name, { id: row.id, name: name === 'spv' ? 'SPV' : row.nama_jabatan });
    });
    return [...byName.values()];
  }, [jabatans]);
  const idByName = useMemo(() => new Map(permissions.map((row) => [row.nama_permission, Number(row.id)])), [permissions]);
  const permissionId = (menu, action) => idByName.get(`${PREFIX}${menu}_${action}`);

  const targetId = source === 'role' ? roleId : userId;
  const selectedRoleName = source === 'role'
    ? roles.find((row) => String(row.id) === String(roleId))?.name
    : users.find((row) => String(row.id) === String(userId))?.nama_jabatan;
  const ready = Boolean(targetId) && permissions.length > 0 && (source === 'user' || divisionId !== null);

  // Centang hanya boleh dipakai bila sudah dimuat untuk target yang sedang dipilih,
  // supaya izin satu role tidak tersimpan ke role lain.
  const targetKey = `${source}:${targetId}`;
  const loading = ready && loadedKey !== targetKey;
  useEffect(() => {
    if (!ready) return undefined;
    let active = true;
    const managed = new Set(permissions.map((row) => Number(row.id)));
    const keep = (rows) => toIds(rows).filter((id) => managed.has(id));
    const request = source === 'role'
      ? getJson(`/permissions/jabatan/${targetId}?divisi_id=${divisionId}`).then((rows) => [keep(rows), []])
      : getJson(`/permissions/user/${targetId}`).then((data) => [keep(data.direct), [...keep(data.inherited_jabatan), ...keep(data.inherited_divisi)]]);
    request
      .then(([direct, fromRole]) => {
        if (!active) return;
        setChecked(direct);
        setInherited(fromRole);
        setLoadedKey(targetKey);
      })
      .catch((error) => active && setNotice({ ok: false, text: error.message }));
    return () => { active = false; };
  }, [ready, source, targetId, targetKey, divisionId, permissions]);

  const isOn = (id) => checked.includes(id) || inherited.includes(id);
  const toggleView = (menu) => {
    const viewId = permissionId(menu, 'view');
    setChecked((current) => {
      if (!current.includes(viewId)) return [...current, viewId];
      // Tanpa View, aksi lain di menu yang sama tidak bisa dipakai.
      const menuIds = ['view', ...Object.keys(ACTION_LABELS)].map((action) => permissionId(menu, action));
      return current.filter((id) => !menuIds.includes(id));
    });
  };
  const toggleAction = (menu, action) => {
    const id = permissionId(menu, action);
    const viewId = permissionId(menu, 'view');
    setChecked((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      const next = [...current, id];
      return isOn(viewId) ? next : [...next, viewId];
    });
  };

  const save = async () => {
    if (!ready || loading || !canEdit) return;
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch(apiUrl(`/permissions/${source === 'role' ? 'jabatan' : 'user'}/${targetId}`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: checked, purchasing_only: true, ...(source === 'role' ? { divisi_id: divisionId } : {}) })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal menyimpan hak akses.');
      setNotice({ ok: true, text: 'Hak akses tersimpan. User melihat perubahannya setelah memuat ulang halaman.' });
    } catch (error) {
      setNotice({ ok: false, text: error.message });
    } finally {
      setSaving(false);
    }
  };
  const changeTarget = (setter) => (event) => { setNotice(null); setter(event.target.value); };

  if (!isAdmin) {
    return <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700"><b>Akses terbatas</b><p className="text-sm">Hanya Admin Purchasing yang dapat mengatur privilege.</p></div>;
  }

  const menus = MENUS.filter((menu) => !menu.adminOnly || /admin/i.test(selectedRoleName || ''));
  const tabClass = (name) => `border-b-2 px-1 py-3 text-sm font-bold ${source === name ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500'}`;
  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <Shield className="text-teal-600" size={25} />
        <div>
          <h2 className="text-xl font-bold text-slate-900">Hak Akses Purchasing</h2>
          <p className="text-sm text-slate-500">Atur izin per role, atau tambahkan izin khusus untuk satu user.</p>
        </div>
      </div>

      <div className="flex gap-6 border-b border-slate-200">
        <button type="button" onClick={() => { setNotice(null); setSource('role'); }} className={tabClass('role')}>Per Role</button>
        <button type="button" onClick={() => { setNotice(null); setSource('user'); }} className={tabClass('user')}>Izin Khusus User</button>
      </div>

      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-[1fr_1fr_auto] md:items-end">
        <label className="text-sm font-bold text-slate-700">
          {source === 'role' ? 'Role' : 'User'}
          {source === 'role' ? (
            <select value={roleId} onChange={changeTarget(setRoleId)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal">
              <option value="">Pilih role</option>
              {roles.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          ) : (
            <select value={userId} onChange={changeTarget(setUserId)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal">
              <option value="">Pilih user</option>
              {users.map((row) => <option key={row.id} value={row.id}>{row.name} - {row.nama_jabatan}</option>)}
            </select>
          )}
        </label>
        <p className="text-xs text-slate-500">
          {source === 'role'
            ? 'Berlaku untuk semua user Purchasing dengan role ini.'
            : 'Hanya menambah izin. Izin dari role ditandai "Role" dan diubah lewat tab Per Role.'}
        </p>
        {canEdit && (
          <button type="button" onClick={save} disabled={!ready || loading || saving} className="flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 font-bold text-white hover:bg-teal-800 disabled:opacity-50">
            <Save size={16} />{saving ? 'Menyimpan...' : 'Simpan'}
          </button>
        )}
      </div>

      {notice && (
        <div role={notice.ok ? 'status' : 'alert'} className={`rounded-lg border p-3 text-sm font-medium ${notice.ok ? 'border-teal-200 bg-teal-50 text-teal-800' : 'border-red-200 bg-red-50 text-red-700'}`}>{notice.text}</div>
      )}

      {!targetId ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">Pilih {source === 'role' ? 'role' : 'user'} untuk melihat hak aksesnya.</p>
      ) : loading ? (
        <p className="p-8 text-center text-sm text-slate-500">Memuat hak akses...</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {menus.map((menu) => {
            const viewId = permissionId(menu.key, 'view');
            if (!viewId) return null;
            const viewOn = isOn(viewId);
            const viewInherited = inherited.includes(viewId);
            return (
              <article key={menu.key} className={`rounded-xl border bg-white ${viewOn ? 'border-teal-300' : 'border-slate-200'}`}>
                <label className={`flex items-center gap-2 rounded-t-xl p-3 text-sm font-bold ${viewOn ? 'bg-teal-50 text-teal-900' : 'bg-slate-50 text-slate-600'}`}>
                  <input type="checkbox" className="accent-teal-600" checked={viewOn} disabled={!canEdit || viewInherited} onChange={() => toggleView(menu.key)} />
                  {menu.label}
                  {viewInherited && <span className="ml-auto text-xs font-normal text-slate-500">Role</span>}
                </label>
                <div className="flex min-h-12 flex-wrap items-center gap-1.5 p-3">
                  {menu.actions.length === 0 && <span className="text-xs text-slate-400">Hanya lihat</span>}
                  {menu.actions.map((action) => {
                    const id = permissionId(menu.key, action);
                    if (!id) return null;
                    const on = isOn(id);
                    const fromRole = inherited.includes(id);
                    return (
                      <button
                        key={action}
                        type="button"
                        aria-pressed={on}
                        title={ACTION_HINTS[action]}
                        disabled={!canEdit || fromRole}
                        onClick={() => toggleAction(menu.key, action)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${on ? 'border-teal-400 bg-teal-100 text-teal-800' : 'border-slate-300 bg-white text-slate-500'} ${fromRole ? 'opacity-60' : ''}`}
                      >
                        {ACTION_LABELS[action]}{fromRole ? ' · Role' : ''}
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
