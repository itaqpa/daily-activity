import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Edit3, Plus, RefreshCw, Search, X } from 'lucide-react';
import PurchasingLayout from './layout/PurchasingLayout';
import { apiUrl } from '../api';
import usePurchasingPermissions from './usePurchasingPermissions';

const PAGE_SIZES = [10, 25, 50, 100];

const formatTanggal = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
};

const uploadedFiles = (value) => { try { const parsed = JSON.parse(value || '[]'); return Array.isArray(parsed) ? parsed : []; } catch { return value ? [{ name: value }] : []; } };

export default function PurchasingRegisterSmap() {
  const { canCreate, canEdit } = usePurchasingPermissions('register_smap');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalRow, setModalRow] = useState(null);

  const handleFileUpload = (event, field) => {
    const files = Array.from(event.target.files || []);
    if (files.length > 10) return setError('Maksimal 10 file per field.');
    Promise.all(files.map((file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, type: file.type, size: file.size, data: reader.result });
      reader.onerror = reject;
      reader.readAsDataURL(file);
    }))).then((uploaded) => setModalRow((current) => ({ ...current, [field]: JSON.stringify(uploaded) }))).catch(() => setError('Gagal membaca file.'));
  };

  const loadData = useCallback(async (opts = {}) => {
    const currentPage = opts.page ?? page;
    const currentLimit = opts.pageSize ?? pageSize;
    const currentSearch = opts.search ?? search;

    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(currentPage), limit: String(currentLimit) });
      if (currentSearch.trim()) params.set('search', currentSearch.trim());

      const response = await fetch(apiUrl(`purchasing/register-smap?${params.toString()}`));
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal memuat Register SMAP.');
      setRows(Array.isArray(result.data) ? result.data : []);
      setTotal(Number(result.meta?.total) || 0);
    } catch (err) {
      setError(err.message);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search]);

  useEffect(() => {
    const timer = setTimeout(() => { loadData(); }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize]);

  useEffect(() => {
    const timer = setTimeout(() => { loadData({ page: 1 }); }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  const handleSave = async () => {
    if (!modalRow || (modalRow.id ? !canEdit : !canCreate)) return;
    if (!modalRow) return;
    setSaving(true);
    setError('');
    try {
      const isEdit = Boolean(modalRow.id);
      const fotoFiles = uploadedFiles(modalRow.foto_fkap).filter((file) => file.data);
      const suratFiles = uploadedFiles(modalRow.surat_fakp).filter((file) => file.data);
      const payload = { ...modalRow, foto_fkap: '', surat_fakp: '' };
      const url = isEdit ? apiUrl(`purchasing/register-smap/${modalRow.id}`) : apiUrl('purchasing/register-smap');
      const response = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal menyimpan data.');
      const recordId = result.data?.id || modalRow.id;
      for (const [fieldName, files] of [['foto_fkap', fotoFiles], ['surat_fakp', suratFiles]]) {
        if (files.length) await fetch(apiUrl('purchasing/attachments/upload'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ module: 'register-smap', record_id: recordId, field_name: fieldName, tanggal: modalRow.tanggal, files }) });
      }
      setModalRow(null);
      loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PurchasingLayout title="Register SMAP">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Register SMAP</h1>
            <p className="text-xs text-slate-500">Pencatatan Register SMAP (Vendor, Barang, Qty, Foto FKAP, Surat FAKP).</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => loadData()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              disabled={!canCreate}
              onClick={() => setModalRow({ tanggal: new Date().toISOString().slice(0, 10), nama_vendor: '', barang: '', qty: 0, foto_fkap: '', surat_fakp: '' })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah SMAP
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Cari Nama Vendor atau Barang..."
                className="w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <span className="ml-auto text-xs text-slate-500">Total: <strong>{total.toLocaleString('id-ID')}</strong></span>
          </div>

          {error && <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">{error}</div>}

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  <th className="px-3 py-2.5 text-center">No</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Tanggal</th>
                  <th className="px-3 py-2.5 min-w-[200px]">Nama Vendor</th>
                  <th className="px-3 py-2.5 min-w-[180px]">Barang</th>
                  <th className="px-3 py-2.5 text-right">Qty</th>
                  <th className="px-3 py-2.5">Foto FKAP</th>
                  <th className="px-3 py-2.5">Surat FAKP</th>
                  <th className="px-3 py-2.5 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && rows.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">Memuat data...</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">Belum ada data Register SMAP.</td></tr>
                ) : (
                  rows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2 text-center text-slate-500">{(safePage - 1) * pageSize + idx + 1}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{formatTanggal(row.tanggal)}</td>
                      <td className="px-3 py-2 font-semibold text-slate-900">{row.nama_vendor || '-'}</td>
                      <td className="px-3 py-2">{row.barang || '-'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{Number(row.qty || 0).toLocaleString('id-ID')}</td>
                      <td className="px-3 py-2">{row.foto_fkap || '-'}</td>
                      <td className="px-3 py-2">{row.surat_fakp || '-'}</td>
                      <td className="px-3 py-2 text-center">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => setModalRow({ ...row, tanggal: row.tanggal ? String(row.tanggal).slice(0, 10) : '' })}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span>Tampilkan</span>
              <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} className="rounded border border-slate-200 px-2 py-1 text-xs">
                {PAGE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <span>baris per halaman</span>
            </div>
            <div className="flex items-center gap-2">
              <span>Halaman <strong>{safePage}</strong> dari <strong>{totalPages}</strong></span>
              <button type="button" disabled={safePage <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded border border-slate-200 p-1 hover:bg-slate-50 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" disabled={safePage >= totalPages || loading} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="rounded border border-slate-200 p-1 hover:bg-slate-50 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      </div>

      {modalRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-bold text-slate-900">{modalRow.id ? 'Edit Register SMAP' : 'Tambah Register SMAP'}</h2>
              <button type="button" onClick={() => setModalRow(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Tanggal</label>
                <input type="date" value={modalRow.tanggal || ''} onChange={(e) => setModalRow((p) => ({ ...p, tanggal: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Nama Vendor</label>
                <input type="text" value={modalRow.nama_vendor || ''} onChange={(e) => setModalRow((p) => ({ ...p, nama_vendor: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Barang</label>
                <input type="text" value={modalRow.barang || ''} onChange={(e) => setModalRow((p) => ({ ...p, barang: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Qty</label>
                <input type="number" value={modalRow.qty ?? 0} onChange={(e) => setModalRow((p) => ({ ...p, qty: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Foto FKAP</label>
                  <input type="file" multiple accept="image/*,.pdf" onChange={(e) => handleFileUpload(e, 'foto_fkap')} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs" />
                  <p className="mt-1 text-[11px] text-slate-500">Foto atau PDF, maksimal 10 file.</p>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Surat FAKP</label>
                  <input type="file" multiple onChange={(e) => handleFileUpload(e, 'surat_fakp')} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs" />
                  <p className="mt-1 text-[11px] text-slate-500">Maksimal 10 file.</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button type="button" onClick={() => setModalRow(null)} className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Batal</button>
              <button type="button" disabled={saving || (modalRow.id ? !canEdit : !canCreate)} onClick={handleSave} className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan'}</button>
            </div>
          </div>
        </div>
      )}
    </PurchasingLayout>
  );
}
