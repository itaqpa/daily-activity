import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Edit3, RefreshCw, Search, X } from 'lucide-react';
import PurchasingLayout from './layout/PurchasingLayout';
import { apiUrl } from '../api';
import usePurchasingPermissions from './usePurchasingPermissions';

const PAGE_SIZES = [10, 25, 50, 100];
const STATUS_OPTIONS = ['Menunggu', 'Diproses', 'Ditutup'];

const formatTanggal = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
};

const formatRupiah = (value) => {
  if (value === null || value === undefined || value === '') return '-';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(value);
};

const checklistValue = (value) => {
  if (value === 1 || value === '1' || value === true || value === 'true') return '✓';
  if (value === 0 || value === '0' || value === false || value === 'false') return '×';
  return '-';
};

const checklistBadge = (value) => {
  const symbol = checklistValue(value);
  const color = symbol === '✓'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
    : symbol === '×'
      ? 'border-red-200 bg-red-50 text-red-600'
      : 'border-slate-200 bg-white text-slate-400';
  return <span className={`inline-flex h-7 w-7 items-center justify-center rounded-md border text-xs font-bold ${color}`}>{symbol}</span>;
};

export default function PurchasingSeleksiVendor() {
  const { canEdit } = usePurchasingPermissions('seleksi_vendor');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingRow, setEditingRow] = useState(null);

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
      params.set('min_nominal', '10000000');

      const response = await fetch(apiUrl(`purchasing/seleksi-vendor?${params.toString()}`));
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal memuat data Seleksi Vendor.');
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
    if (!canEdit) return;
    if (!editingRow) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(apiUrl(`purchasing/seleksi-vendor/${encodeURIComponent(editingRow.no_po)}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seleksi: editingRow.seleksi,
          pembanding: editingRow.pembanding,
          uji_kelayakan: editingRow.uji_kelayakan,
          pakta_integritas: editingRow.pakta_integritas,
          ada_tidak_ada: editingRow.ada_tidak_ada,
          ket: editingRow.ket,
          pembanding_2: editingRow.pembanding_2
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal menyimpan Seleksi Vendor.');
      const updated = result.data || {};
      setRows((prev) => prev.map((r) => (r.no_po === editingRow.no_po ? { ...r, ...updated } : r)));
      setEditingRow(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PurchasingLayout title="Seleksi Vendor">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Seleksi Vendor</h1>
            <p className="text-xs text-slate-500">
              Evaluasi seleksi, pembanding, uji kelayakan, dan pakta integritas per PO (relasi <code>purchasing_po</code>).
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadData()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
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
                placeholder="Cari No. PO, Pemasok, Kode, Purchaser, Ket..."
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
              <option value="">Semua Status PO</option>
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>

            <span className="ml-auto text-xs text-slate-500">
              Total: <strong>{total.toLocaleString('id-ID')}</strong> PO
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
                  <th className="px-3 py-2.5 whitespace-nowrap">Tgl. PO</th>
                  <th className="px-3 py-2.5">Bulan</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">No. PO</th>
                  <th className="px-3 py-2.5">Kode</th>
                  <th className="px-3 py-2.5 min-w-[180px]">Nama Pemasok</th>
                  <th className="px-3 py-2.5">Purchaser</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Mata Uang</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Jumlah Pesanan</th>
                  <th className="px-3 py-2.5">TOP</th>
                  <th className="px-3 py-2.5">Deskripsi Pajak</th>
                  <th className="px-3 py-2.5">Seleksi</th>
                  <th className="px-3 py-2.5">Pembanding</th>
                  <th className="px-3 py-2.5">Uji Kelayakan</th>
                  <th className="px-3 py-2.5">Pakta Integritas</th>
                  <th className="px-3 py-2.5">Ada/Tidak Ada</th>
                  <th className="px-3 py-2.5 min-w-[140px]">Ket</th>
                  <th className="px-3 py-2.5">Pembanding 2</th>
                  <th className="px-3 py-2.5 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && rows.length === 0 ? (
                  <tr>
                    <td colSpan={20} className="px-4 py-10 text-center text-slate-400">
                      Memuat data Seleksi Vendor...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={20} className="px-4 py-10 text-center text-slate-400">
                      Tidak ada data yang sesuai.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => (
                    <tr key={row.no_po} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2 text-center text-slate-500">{(safePage - 1) * pageSize + idx + 1}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{formatTanggal(row.tgl_po)}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.periode || '-'}</td>
                      <td className="px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">{row.no_po}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.kode || '-'}</td>
                      <td className="px-3 py-2">{row.nama_pemasok || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.purchaser || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.status || '-'}</td>
                      <td className="px-3 py-2 text-center">{row.mata_uang || 'IDR'}</td>
                      <td className="px-3 py-2 text-right font-medium tabular-nums whitespace-nowrap">{formatRupiah(row.jumlah_pesanan)}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.top || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.deskripsi_pajak || '-'}</td>
                      <td className="px-3 py-2 text-center">{checklistBadge(row.seleksi)}</td>
                      <td className="px-3 py-2 text-center">{checklistBadge(row.pembanding)}</td>
                      <td className="px-3 py-2 text-center">{checklistBadge(row.uji_kelayakan)}</td>
                      <td className="px-3 py-2 text-center">{checklistBadge(row.pakta_integritas)}</td>
                      <td className="px-3 py-2">{row.ada_tidak_ada || '-'}</td>
                      <td className="px-3 py-2 max-w-[180px] truncate" title={row.ket || ''}>{row.ket || '-'}</td>
                      <td className="px-3 py-2">{row.pembanding_2 || '-'}</td>
                      <td className="px-3 py-2 text-center">
                        {canEdit && <button
                          type="button"
                          onClick={() => setEditingRow({ ...row })}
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

      {editingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Edit Seleksi Vendor — {editingRow.no_po}</h2>
                <p className="text-xs text-slate-500">{editingRow.nama_pemasok}</p>
              </div>
              <button type="button" onClick={() => setEditingRow(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 p-5 text-xs sm:grid-cols-2">
              {[
                ['seleksi', 'Seleksi'],
                ['pembanding', 'Pembanding'],
                ['uji_kelayakan', 'Uji Kelayakan'],
                ['pakta_integritas', 'Pakta Integritas'],
                ['ada_tidak_ada', 'Ada / Tidak Ada'],
                ['pembanding_2', 'Pembanding 2']
              ].map(([key, label]) => (
                <div key={key}>
                  <label className="mb-1 block font-semibold text-slate-700">{label}</label>
                  {['seleksi', 'pembanding', 'uji_kelayakan', 'pakta_integritas'].includes(key) ? (
                    <select
                      value={editingRow[key] ?? ''}
                      onChange={(e) => setEditingRow((p) => ({ ...p, [key]: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                    >
                      <option value="">-</option>
                      <option value="1">✓</option>
                      <option value="0">×</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={editingRow[key] || ''}
                      onChange={(e) => setEditingRow((p) => ({ ...p, [key]: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                    />
                  )}
                </div>
              ))}
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold text-slate-700">Keterangan</label>
                <textarea
                  rows={3}
                  value={editingRow.ket || ''}
                  onChange={(e) => setEditingRow((p) => ({ ...p, ket: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button type="button" onClick={() => setEditingRow(null)} className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                Batal
              </button>
              <button type="button" disabled={saving || !canEdit} onClick={handleSave} className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PurchasingLayout>
  );
}
