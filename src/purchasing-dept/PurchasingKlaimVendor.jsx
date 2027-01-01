import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Edit3, Plus, RefreshCw, Search, X } from 'lucide-react';
import PurchasingLayout from './layout/PurchasingLayout';
import { apiUrl } from '../api';
import usePurchasingPermissions from './usePurchasingPermissions';

const PAGE_SIZES = [10, 25, 50, 100];
const STATUS_OPTIONS = ['Open', 'Proses', 'Selesai', 'Batal'];

const formatTanggal = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
};

const evidenceFiles = (value) => {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return value ? [{ name: value }] : [];
  }
};

export default function PurchasingKlaimVendor() {
  const { canCreate, canEdit } = usePurchasingPermissions('klaim_vendor');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalRow, setModalRow] = useState(null);

  const loadData = useCallback(async (opts = {}) => {
    const currentPage = opts.page ?? page;
    const currentLimit = opts.pageSize ?? pageSize;
    const currentSearch = opts.search ?? search;
    const currentStatus = opts.status ?? status;

    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: String(currentLimit)
      });
      if (currentSearch.trim()) params.set('search', currentSearch.trim());
      if (currentStatus) params.set('status', currentStatus);

      const response = await fetch(apiUrl(`purchasing/klaim-vendor?${params.toString()}`));
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal memuat data Klaim Vendor.');
      setRows(Array.isArray(result.data) ? result.data : []);
      setTotal(Number(result.meta?.total) || 0);
    } catch (err) {
      setError(err.message);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, status]);

  useEffect(() => {
    const timer = setTimeout(() => { loadData(); }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData({ page: 1 });
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  const handleSave = async () => {
    if (!modalRow || (modalRow.id ? !canEdit : !canCreate)) return;
    if (!modalRow) return;
    setSaving(true);
    setError('');
    try {
      const isEdit = Boolean(modalRow.id);
      const files = evidenceFiles(modalRow.evidence).filter((file) => file.data);
      const payload = { ...modalRow, evidence: '' };
      const url = isEdit
        ? apiUrl(`purchasing/klaim-vendor/${modalRow.id}`)
        : apiUrl('purchasing/klaim-vendor');
      const response = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal menyimpan Klaim Vendor.');
      if (files.length) await fetch(apiUrl('purchasing/attachments/upload'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ module: 'klaim-vendor', record_id: result.data?.id || modalRow.id, field_name: 'evidence', tanggal: modalRow.tanggal, no_po: modalRow.no_po, files: files.map((file) => ({ name: file.name, type: file.type, size: file.size, data: file.data })) }) });
      setModalRow(null);
      loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEvidenceUpload = (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length > 10) {
      setError('Evidence maksimal 10 file.');
      event.target.value = '';
      return;
    }

    Promise.all(files.map((file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, type: file.type, size: file.size, data: reader.result });
      reader.onerror = reject;
      reader.readAsDataURL(file);
    }))).then((uploaded) => {
      setModalRow((current) => ({ ...current, evidence: JSON.stringify(uploaded) }));
    }).catch(() => setError('Gagal membaca file evidence.'));
  };

  return (
    <PurchasingLayout title="Klaim Vendor">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Klaim Vendor</h1>
            <p className="text-xs text-slate-500">
              Catatan klaim &amp; penyelesaian masalah vendor terhubung ke <code>purchasing_po</code> dan <code>purchasing_vendors</code>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadData()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            {canCreate && <button
              type="button"
              onClick={() =>
                setModalRow({
                  tanggal: new Date().toISOString().slice(0, 10),
                  no_po: '',
                  nama_vendor: '',
                  purchaser: '',
                  keterangan: '',
                  evidence: '',
                  solusi: '',
                  keterangan_2: '',
                  tanggal_selesai: '',
                  status: 'Open'
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Klaim
            </button>}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari No. PO, Nama Vendor, Purchaser, Keterangan..."
                className="w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="">Semua Status</option>
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>

            <span className="ml-auto text-xs text-slate-500">
              Total: <strong>{total.toLocaleString('id-ID')}</strong> Klaim
            </span>
          </div>

          {error && (
            <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  <th className="px-3 py-2.5 text-center">No</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Tanggal</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Nomor PO</th>
                  <th className="px-3 py-2.5 min-w-[180px]">Nama Vendor</th>
                  <th className="px-3 py-2.5">Purchaser</th>
                  <th className="px-3 py-2.5 min-w-[160px]">Keterangan</th>
                  <th className="px-3 py-2.5">Evidence</th>
                  <th className="px-3 py-2.5 min-w-[140px]">Solusi</th>
                  <th className="px-3 py-2.5 min-w-[140px]">Keterangan 2</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Tanggal Selesai</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                  <th className="px-3 py-2.5 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && rows.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-10 text-center text-slate-400">
                      Memuat data Klaim Vendor...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-10 text-center text-slate-400">
                      Belum ada data Klaim Vendor.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2 text-center text-slate-500">{(safePage - 1) * pageSize + idx + 1}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{formatTanggal(row.tanggal)}</td>
                      <td className="px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">{row.no_po || '-'}</td>
                      <td className="px-3 py-2">{row.nama_vendor || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.purchaser || '-'}</td>
                      <td className="px-3 py-2 max-w-[200px] truncate" title={row.keterangan || ''}>{row.keterangan || '-'}</td>
                      <td className="px-3 py-2 max-w-[160px] truncate" title={evidenceFiles(row.evidence).map((file) => file.name).join(', ')}>{evidenceFiles(row.evidence).map((file) => file.name).join(', ') || '-'}</td>
                      <td className="px-3 py-2 max-w-[180px] truncate" title={row.solusi || ''}>{row.solusi || '-'}</td>
                      <td className="px-3 py-2 max-w-[180px] truncate" title={row.keterangan_2 || ''}>{row.keterangan_2 || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{formatTanggal(row.tanggal_selesai)}</td>
                      <td className="px-3 py-2 text-center">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${
                            row.status === 'Selesai'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : row.status === 'Proses'
                                ? 'border-amber-200 bg-amber-50 text-amber-700'
                                : 'border-slate-200 bg-slate-100 text-slate-700'
                          }`}
                        >
                          {row.status || 'Open'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center">
                        {canEdit && <button
                          type="button"
                          onClick={() =>
                            setModalRow({
                              ...row,
                              tanggal: row.tanggal ? String(row.tanggal).slice(0, 10) : '',
                              tanggal_selesai: row.tanggal_selesai ? String(row.tanggal_selesai).slice(0, 10) : ''
                            })
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>}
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
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded border border-slate-200 px-2 py-1 text-xs"
              >
                {PAGE_SIZES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <span>baris per halaman</span>
            </div>
            <div className="flex items-center gap-2">
              <span>Halaman <strong>{safePage}</strong> dari <strong>{totalPages}</strong></span>
              <button type="button" disabled={safePage <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded border border-slate-200 p-1 hover:bg-slate-50 disabled:opacity-40">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button type="button" disabled={safePage >= totalPages || loading} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="rounded border border-slate-200 p-1 hover:bg-slate-50 disabled:opacity-40">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {modalRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-bold text-slate-900">
                {modalRow.id ? `Edit Klaim Vendor #${modalRow.id}` : 'Tambah Klaim Vendor'}
              </h2>
              <button type="button" onClick={() => setModalRow(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 p-5 text-xs sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Tanggal</label>
                <input
                  type="date"
                  value={modalRow.tanggal || ''}
                  onChange={(e) => setModalRow((p) => ({ ...p, tanggal: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Nomor PO</label>
                <input
                  type="text"
                  value={modalRow.no_po || ''}
                  onChange={(e) => setModalRow((p) => ({ ...p, no_po: e.target.value }))}
                  placeholder="Contoh: AI-A-260001"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Nama Vendor</label>
                <input
                  type="text"
                  value={modalRow.nama_vendor || ''}
                  onChange={(e) => setModalRow((p) => ({ ...p, nama_vendor: e.target.value }))}
                  placeholder="Otomatis dari PO jika kosong"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Purchaser</label>
                <input
                  type="text"
                  value={modalRow.purchaser || ''}
                  onChange={(e) => setModalRow((p) => ({ ...p, purchaser: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold text-slate-700">Keterangan</label>
                <textarea
                  rows={2}
                  value={modalRow.keterangan || ''}
                  onChange={(e) => setModalRow((p) => ({ ...p, keterangan: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold text-slate-700">Evidence</label>
                <input type="file" multiple onChange={handleEvidenceUpload} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs" />
                <p className="mt-1 text-[11px] text-slate-500">Maksimal 10 file.</p>
                {!!evidenceFiles(modalRow.evidence).length && (
                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    {evidenceFiles(modalRow.evidence).map((file) => <div key={file.name}>📎 {file.name}</div>)}
                  </div>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold text-slate-700">Solusi</label>
                <textarea
                  rows={2}
                  value={modalRow.solusi || ''}
                  onChange={(e) => setModalRow((p) => ({ ...p, solusi: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold text-slate-700">Keterangan 2</label>
                <textarea
                  rows={2}
                  value={modalRow.keterangan_2 || ''}
                  onChange={(e) => setModalRow((p) => ({ ...p, keterangan_2: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Tanggal Selesai</label>
                <input
                  type="date"
                  value={modalRow.tanggal_selesai || ''}
                  onChange={(e) => setModalRow((p) => ({ ...p, tanggal_selesai: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Status</label>
                <select
                  value={modalRow.status || 'Open'}
                  onChange={(e) => setModalRow((p) => ({ ...p, status: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button type="button" onClick={() => setModalRow(null)} className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                Batal
              </button>
              <button type="button" disabled={saving || (modalRow.id ? !canEdit : !canCreate)} onClick={handleSave} className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PurchasingLayout>
  );
}
