import { useCallback, useEffect, useState } from 'react';
import { Check, Pencil, Plus, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import PurchasingLayout from './layout/PurchasingLayout';
import { apiUrl } from '../api';
import usePurchasingPermissions from './usePurchasingPermissions';

async function readJson(response, endpoint) {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(`${endpoint} membalas ${response.status}, bukan JSON. Pastikan backend terbaru berjalan dan URL API mengarah ke backend.`);
  }
  return response.json();
}

const EMPTY_FORM = { id: null, nama: '', aliasesText: '', user_id: '', is_active: true };
const EXCLUDED_PURCHASER_KEYS = new Set(['IDA', 'ALIKA', 'ATHIYYAH FAADILAH', 'DIMAS AR']);
const purchaserKey = (value) => String(value || '').trim().replace(/\s+/g, ' ').toUpperCase();

export default function PurchasingMasterPurchaser() {
  const { canCreate, canEdit } = usePurchasingPermissions('master_purchaser');
  const [rows, setRows] = useState([]);
  const [users, setUsers] = useState([]);
  const [sourceValues, setSourceValues] = useState([]);
  const [auditGroups, setAuditGroups] = useState([]);
  const [aliasSearch, setAliasSearch] = useState('');
  const [mappingTarget, setMappingTarget] = useState('');
  const [mappingValue, setMappingValue] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [purchaserResponse, userResponse, sourceResponse, auditResponse] = await Promise.all([
        fetch(apiUrl('purchasing/purchasers')),
        fetch(apiUrl('users')),
        fetch(apiUrl('purchasing/purchasers/source-values')),
        fetch(apiUrl('purchasing/purchasers/audit-groups'))
      ]);
      const purchaserData = await readJson(purchaserResponse, '/api/purchasing/purchasers');
      const userData = await readJson(userResponse, '/api/users');
      const sourceData = await readJson(sourceResponse, '/api/purchasing/purchasers/source-values');
      if (!purchaserResponse.ok) throw new Error(purchaserData.error || 'Gagal memuat master purchaser.');
      if (!userResponse.ok) throw new Error(userData.error || 'Gagal memuat daftar akun.');
      if (!sourceResponse.ok) throw new Error(sourceData.error || 'Gagal memuat nama purchaser dari data PO.');
      let auditData;
      if (auditResponse.ok) {
        auditData = await readJson(auditResponse, '/api/purchasing/purchasers/audit-groups');
      } else if (auditResponse.status === 404) {
        // Compatibility for a backend instance that has source-values but has not
        // yet been restarted with the dedicated audit-groups endpoint.
        const grouped = new Map();
        for (const item of Array.isArray(sourceData) ? sourceData : []) {
          const key = item.mapped_to || 'Belum dipetakan';
          const purchaser = (Array.isArray(purchaserData) ? purchaserData : []).find((row) => row.nama === key);
          if (!grouped.has(key)) grouped.set(key, { group_name: key, purchaser_id: purchaser?.id || null, is_active: purchaser?.is_active || false, user_name: purchaser?.user_name || null, po_count: 0, variants: [] });
          const group = grouped.get(key);
          group.po_count += Number(item.po_count || 0);
          group.variants.push({ value: item.value, po_count: Number(item.po_count || 0) });
        }
        auditData = [...grouped.values()].sort((a, b) => (a.purchaser_id ? 0 : 1) - (b.purchaser_id ? 0 : 1) || a.group_name.localeCompare(b.group_name));
      } else {
        const auditDataError = await auditResponse.json().catch(() => ({}));
        throw new Error(auditDataError.error || `Gagal memuat ringkasan mapping PO (${auditResponse.status}).`);
      }
      setRows(purchaserData);
      setUsers(Array.isArray(userData) ? userData : []);
      setSourceValues(Array.isArray(sourceData) ? sourceData : []);
      setAuditGroups(Array.isArray(auditData) ? auditData : []);
      setError('');
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const activeCount = rows.filter((row) => row.is_active).length;
  const linkedCount = rows.filter((row) => row.user_id).length;
  const visibleGroups = auditGroups.filter((group) => showInactive || group.is_active || !group.purchaser_id);

  const reset = () => { setForm(EMPTY_FORM); setIsFormOpen(false); };
  const addSourceAlias = (value) => {
    const current = form.aliasesText.split(/[\n,;]/).map((item) => item.trim()).filter(Boolean);
    if ([form.nama, ...current].some((item) => item.toLowerCase() === value.toLowerCase())) return;
    setForm({ ...form, aliasesText: [...current, value].join('\n') });
  };
  const editPurchaser = (id) => {
    if (!canEdit) return;
    const row = rows.find((item) => Number(item.id) === Number(id));
    if (!row) return;
    const aliases = (row.aliases || []).filter((alias) => alias.toLowerCase() !== row.nama.toLowerCase());
    setForm({ id: row.id, nama: row.nama, aliasesText: aliases.join('\n'), user_id: row.user_id || '', is_active: row.is_active });
    setIsFormOpen(true);
  };
  const mapSourceValue = async (value) => {
    if (!canEdit) return;
    const target = rows.find((row) => String(row.id) === String(mappingTarget) && row.is_active);
    if (!target) { setError('Pilih purchaser aktif sebagai tujuan pemetaan.'); return; }
    const nextAliases = [...new Set([...(target.aliases || []), value])];
    setMappingValue(value);
    setError('');
    try {
      const response = await fetch(apiUrl(`purchasing/purchasers/${target.id}`), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nama: target.nama, user_id: target.user_id || null, is_active: true, aliases: nextAliases })
      });
      const result = await readJson(response, 'API pemetaan purchaser');
      if (!response.ok) throw new Error(result.error || 'Gagal memetakan ejaan PO.');
      await load();
    } catch (e) { setError(e.message); } finally { setMappingValue(''); }
  };
  const save = async (event) => {
    event.preventDefault();
    if (form.id ? !canEdit : !canCreate) return;
    setSaving(true);
    setError('');
    try {
      const aliases = form.aliasesText.split(/[\n,;]/).map((value) => value.trim()).filter(Boolean);
      const response = await fetch(apiUrl(`purchasing/purchasers${form.id ? `/${form.id}` : ''}`), {
        method: form.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, aliases, user_id: form.user_id || null })
      });
      const result = await readJson(response, 'API Master Purchaser');
      if (!response.ok) throw new Error(result.error || 'Gagal menyimpan purchaser.');
      reset();
      await load();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  };

  return <PurchasingLayout title="Master Purchaser">
    <div className="mx-auto max-w-6xl space-y-5 pb-8">
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-teal-100 bg-gradient-to-r from-white via-white to-teal-50 p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">
        <div>
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-teal-700"><ShieldCheck size={13} /> Kontrol akses PO</div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">Master Purchaser</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">Atur siapa yang boleh muncul di Data PO. Satukan typo dan variasi nama menggunakan alias.</p>
        </div>
        {canCreate && <button type="button" onClick={() => { setForm(EMPTY_FORM); setIsFormOpen(true); }} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"><Plus size={16} />Tambah purchaser</button>}
      </section>

      {error && <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><span>{error}</span><button aria-label="Tutup pesan" onClick={() => setError('')}><X size={17} /></button></div>}

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Purchaser terdaftar</div><div className="mt-2 text-2xl font-bold text-slate-900">{rows.length}</div><div className="mt-1 text-xs text-slate-500">Termasuk nama nonaktif</div></div>
        <div className="rounded-xl border border-teal-100 bg-teal-50/60 p-4 shadow-sm"><div className="text-xs font-semibold uppercase tracking-wide text-teal-700">Diizinkan tampil di PO</div><div className="mt-2 text-2xl font-bold text-teal-800">{activeCount}</div><div className="mt-1 text-xs text-teal-700/80">Purchaser aktif</div></div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Terhubung ke akun</div><div className="mt-2 text-2xl font-bold text-slate-900">{linkedCount}</div><div className="mt-1 text-xs text-slate-500">Relasi akun bersifat opsional</div></div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5"><div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center"><div><h2 className="font-bold text-slate-900">Review kelompok nama dari PO</h2><p className="mt-1 text-xs text-slate-500">Query mengelompokkan setiap ejaan mentah ke nama resmi melalui alias. Periksa variasi dan jumlah PO sebelum mempertahankan mapping.</p></div><div className="flex items-center gap-3"><label className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-slate-500"><input type="checkbox" checked={showInactive} onChange={(event) => setShowInactive(event.target.checked)} className="h-3.5 w-3.5 accent-teal-700" />Tampilkan nonaktif</label><button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-teal-700"><RefreshCw size={12} className={loading ? 'animate-spin' : ''} />Muat ulang</button><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">{visibleGroups.length} kelompok</span></div></div></div>
        <div className="space-y-2 p-3 sm:p-4">
          {visibleGroups.map((group) => {
            const isUnmapped = !group.purchaser_id;
            return <details key={group.purchaser_id || 'unmapped'} className={`group rounded-xl border ${isUnmapped ? 'border-amber-200 bg-amber-50/40' : 'border-slate-200 bg-white'}`}>
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-4 [&::-webkit-details-marker]:hidden">
                <div className="flex min-w-0 items-center gap-2.5"><span className={`h-2 w-2 shrink-0 rounded-full ${isUnmapped ? 'bg-amber-500' : group.is_active ? 'bg-emerald-500' : 'bg-slate-400'}`} /><span className="truncate text-sm font-semibold text-slate-800">{group.group_name}</span>{group.user_name && <span className="hidden rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500 sm:inline">Akun: {group.user_name}</span>}</div>
                <div className="flex items-center gap-2"><span className="text-[11px] text-slate-500">{group.variants?.length || 0} ejaan</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">{Number(group.po_count || 0).toLocaleString('id-ID')} PO</span>{canEdit && group.purchaser_id && <button type="button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); editPurchaser(group.purchaser_id); }} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-50"><Pencil size={11} />Periksa / edit</button>}</div>
              </summary>
              <div className="border-t border-inherit px-3 py-3 sm:px-4">{isUnmapped && <div className="mb-3 flex flex-col gap-2 rounded-lg border border-amber-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"><div><div className="text-xs font-semibold text-slate-700">Petakan ejaan yang benar</div><div className="mt-0.5 text-[11px] text-slate-500">Pilih purchaser resmi, lalu tekan petakan pada variasi yang sesuai.</div></div><select value={mappingTarget} onChange={(event) => setMappingTarget(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-teal-600"><option value="">Pilih purchaser aktif...</option>{rows.filter((row) => row.is_active).map((row) => <option key={row.id} value={row.id}>{row.nama}</option>)}</select></div>}<div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">{(group.variants || []).map((variant) => { const excluded = EXCLUDED_PURCHASER_KEYS.has(purchaserKey(variant.value)); const pending = mappingValue === variant.value; return <div key={variant.value} className="flex items-center justify-between gap-2 rounded-lg bg-white/80 px-2.5 py-2 text-xs"><span className="min-w-0 truncate text-slate-700" title={variant.value}>{variant.value}</span><span className="shrink-0 text-[10px] font-medium text-slate-400">{Number(variant.po_count || 0).toLocaleString('id-ID')} PO</span>{isUnmapped && (excluded ? <span className="shrink-0 rounded bg-slate-100 px-1.5 py-1 text-[9px] font-semibold text-slate-400">Dikecualikan</span> : <button type="button" disabled={!mappingTarget || Boolean(mappingValue)} onClick={() => mapSourceValue(variant.value)} className="shrink-0 rounded-md px-1.5 py-1 text-[10px] font-semibold text-teal-700 hover:bg-teal-50 disabled:cursor-not-allowed disabled:text-slate-300">{pending ? 'Memetakan...' : 'Petakan'}</button>)}</div>; })}</div>{isUnmapped && <p className="mt-3 text-[11px] text-amber-800">PO yang belum dipetakan tetap tersimpan tetapi tidak muncul di Data PO. Nama yang dikecualikan tidak dapat dipetakan dari sini.</p>}</div>
            </details>;
          })}
          {!auditGroups.length && !loading && <p className="py-8 text-center text-sm text-slate-500">Belum ada nilai purchaser dari PO.</p>}
        </div>
      </section>

      {isFormOpen && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) reset(); }} className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/40 p-3 backdrop-blur-[2px] sm:p-6">
      <form id="purchaser-form" onSubmit={save} onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="purchaser-form-title" className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-5">
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div><h2 id="purchaser-form-title" className="font-bold text-slate-900">{form.id ? 'Ubah data purchaser' : 'Tambah purchaser'}</h2><p className="mt-1 text-xs text-slate-500">Nama resmi menjadi label yang ditampilkan pada Data PO.</p></div>
          <button type="button" aria-label="Tutup" onClick={reset} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={18} /></button>
          {form.id && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">Mode edit</span>}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <label className="text-xs font-semibold text-slate-700">Nama resmi purchaser<span className="ml-1 text-red-500">*</span><input required value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-100" placeholder="Contoh: Alfi Fauzi" /></label>
          <label className="text-xs font-semibold text-slate-700">Akun aplikasi <span className="font-normal text-slate-400">(opsional)</span><select value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })} className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"><option value="">Tidak ditautkan</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.username}</option>)}</select></label>
          <div className="lg:col-span-2"><label className="text-xs font-semibold text-slate-700">Alias atau typo yang ditemukan pada PO<p className="mt-1 font-normal text-slate-400">Pilih ejaan dari data PO agar variasi itu dipetakan ke nama resmi di atas.</p><textarea value={form.aliasesText} onChange={(e) => setForm({ ...form, aliasesText: e.target.value })} className="mt-2 block min-h-20 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-100" placeholder={'Alfi Fauzy\nAlf Fauzi'} /></label>
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3"><div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div><div className="text-xs font-semibold text-slate-700">Nama yang terbaca dari Data PO</div><div className="mt-0.5 text-[11px] text-slate-500">Klik variasi untuk menambahkannya sebagai alias.</div></div><label className="relative"><Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" /><input value={aliasSearch} onChange={(e) => setAliasSearch(e.target.value)} className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-2 text-xs outline-none focus:border-teal-600 sm:w-48" placeholder="Cari ejaan PO" /></label></div><div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">{sourceValues.filter((item) => item.value?.toLowerCase().includes(aliasSearch.toLowerCase().trim())).slice(0, 60).map((item) => <button key={item.value} type="button" disabled={Boolean(item.mapped_to && item.mapped_to !== form.nama)} onClick={() => addSourceAlias(item.value)} title={item.mapped_to ? `Sudah dipetakan ke ${item.mapped_to}` : `${item.po_count} PO`} className={`rounded-md border px-2 py-1 text-[11px] transition ${item.mapped_to === form.nama ? 'border-teal-200 bg-teal-50 text-teal-700' : item.mapped_to ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400' : 'border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-teal-700'}`}>{item.value}<span className="ml-1 text-[10px] opacity-60">{item.mapped_to === form.nama ? '✓' : item.mapped_to ? `· ${item.mapped_to}` : `· ${item.po_count}`}</span></button>)}{sourceValues.length === 0 && <span className="text-xs text-slate-400">Belum ada nilai purchaser dari PO.</span>}</div></div>
          </div>
          {form.id && <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="h-4 w-4 rounded border-slate-300 accent-teal-700" />Izinkan purchaser ini tampil pada Data PO</label>}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4"><button disabled={saving || (form.id ? !canEdit : !canCreate)} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-wait disabled:opacity-60">{saving ? <RefreshCw size={15} className="animate-spin" /> : <Check size={15} />}{saving ? 'Menyimpan...' : form.id ? 'Simpan perubahan' : 'Simpan purchaser'}</button>{form.id && <button type="button" onClick={reset} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Batal</button>}</div>
      </form></div>}
    </div>
  </PurchasingLayout>;
}
