import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Edit3, RefreshCw, Search, X } from 'lucide-react';
import PurchasingLayout from './layout/PurchasingLayout';
import { apiUrl } from '../api';
import usePurchasingPermissions from './usePurchasingPermissions';

const PAGE_SIZES = [10, 25, 50, 100];

const TABS = [
  { id: 'evaluasi', label: 'Rencana Evaluasi Vendor' },
  { id: 'frekuensi', label: 'Pivot Frekuensi PO' },
  { id: 'nominal', label: 'Pivot Nominal PO' }
];

const formatRupiah = (value) => {
  if (value === null || value === undefined || value === '') return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(value);
};

export default function PurchasingRencanaEvaluasi() {
  const { canEdit } = usePurchasingPermissions('rencana_evaluasi');
  const [activeTab, setActiveTab] = useState('evaluasi');
  const [search, setSearch] = useState('');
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
    const currentMode = opts.mode ?? activeTab;

    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: String(currentLimit),
        mode: currentMode
      });
      if (currentSearch.trim()) params.set('search', currentSearch.trim());

      const response = await fetch(apiUrl(`purchasing/rencana-evaluasi?${params.toString()}`));
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal memuat data Rencana Evaluasi.');
      setRows(Array.isArray(result.data) ? result.data : []);
      setTotal(Number(result.meta?.total) || 0);
    } catch (err) {
      setError(err.message);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, activeTab]);

  useEffect(() => {
    const timer = setTimeout(() => { loadData(); }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, activeTab]);

  useEffect(() => {
    const timer = setTimeout(() => { loadData({ page: 1 }); }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  const handleSave = async () => {
    if (!canEdit) return;
    if (!editingRow) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(apiUrl(`purchasing/rencana-evaluasi/${editingRow.vendor_id}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pkp: editingRow.pkp,
          non_consumable: editingRow.non_consumable,
          safety_part: editingRow.safety_part,
          kompetitor_gte: editingRow.kompetitor_gte,
          estimasi_evaluasi: editingRow.estimasi_evaluasi,
          purchasing: editingRow.purchasing
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal menyimpan Rencana Evaluasi.');
      setRows((prev) =>
        prev.map((r) => (r.vendor_id === editingRow.vendor_id ? { ...r, ...result.data } : r))
      );
      setEditingRow(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PurchasingLayout title="Rencana Evaluasi">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Evaluasi Vendor &amp; Pivot PO</h1>
            <p className="text-xs text-slate-500">
              Agregasi otomatis Frekuensi PO &amp; Nominal PO dari <code>purchasing_po</code> beserta rencana evaluasi vendor.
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
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 px-3 pt-2">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setPage(1);
                }}
                className={`border-b-2 px-3 py-2 text-xs font-semibold transition ${
                  activeTab === tab.id
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Cari Nama Vendor..."
                className="w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <span className="ml-auto text-xs text-slate-500">
              Total: <strong>{total.toLocaleString('id-ID')}</strong> Vendor
            </span>
          </div>

          {error && (
            <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="overflow-x-auto">
            {activeTab === 'frekuensi' && (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-3 py-2.5 text-center w-12">No</th>
                    <th className="px-3 py-2.5">Data Vendor</th>
                    <th className="px-3 py-2.5 text-right">Total PO</th>
                    <th className="px-3 py-2.5 text-right">Persentase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && rows.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-400">Memuat data...</td></tr>
                  ) : rows.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-400">Tidak ada data.</td></tr>
                  ) : (
                    rows.map((row, idx) => (
                      <tr key={row.vendor_id} className="hover:bg-slate-50/80">
                        <td className="px-3 py-2 text-center text-slate-500">{(safePage - 1) * pageSize + idx + 1}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900">{row.nama_vendor}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{Number(row.frekuensi_po || 0).toLocaleString('id-ID')}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{Number(row.persentase_frekuensi || 0).toFixed(2)}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {activeTab === 'nominal' && (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-3 py-2.5 text-center w-12">No</th>
                    <th className="px-3 py-2.5">Label Baris</th>
                    <th className="px-3 py-2.5 text-right">Nominal PO</th>
                    <th className="px-3 py-2.5 text-right">Persentase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && rows.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-400">Memuat data...</td></tr>
                  ) : rows.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-400">Tidak ada data.</td></tr>
                  ) : (
                    rows.map((row, idx) => (
                      <tr key={row.vendor_id} className="hover:bg-slate-50/80">
                        <td className="px-3 py-2 text-center text-slate-500">{(safePage - 1) * pageSize + idx + 1}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900">{row.nama_vendor}</td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums whitespace-nowrap">{formatRupiah(row.jumlah_po)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{Number(row.persentase_nominal || 0).toFixed(2)}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {activeTab === 'evaluasi' && (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-3 py-2.5 text-center w-12">No</th>
                    <th className="px-3 py-2.5 min-w-[200px]">Nama Vendor</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Frekuensi PO</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Jumlah PO</th>
                    <th className="px-3 py-2.5">PKP</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Non Consumable</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Safety Part</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Kompetitor GTE</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Estimasi Evaluasi</th>
                    <th className="px-3 py-2.5">Purchasing</th>
                    <th className="px-3 py-2.5 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && rows.length === 0 ? (
                    <tr><td colSpan={11} className="px-4 py-10 text-center text-slate-400">Memuat data...</td></tr>
                  ) : rows.length === 0 ? (
                    <tr><td colSpan={11} className="px-4 py-10 text-center text-slate-400">Tidak ada data.</td></tr>
                  ) : (
                    rows.map((row, idx) => (
                      <tr key={row.vendor_id} className="hover:bg-slate-50/80">
                        <td className="px-3 py-2 text-center text-slate-500">{(safePage - 1) * pageSize + idx + 1}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900">{row.nama_vendor}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{Number(row.frekuensi_po || 0).toLocaleString('id-ID')}</td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums whitespace-nowrap">{formatRupiah(row.jumlah_po)}</td>
                        <td className="px-3 py-2">{row.pkp || '-'}</td>
                        <td className="px-3 py-2">{row.non_consumable || '-'}</td>
                        <td className="px-3 py-2">{row.safety_part || '-'}</td>
                        <td className="px-3 py-2">{row.kompetitor_gte || '-'}</td>
                        <td className="px-3 py-2">{row.estimasi_evaluasi || '-'}</td>
                        <td className="px-3 py-2">{row.purchasing || '-'}</td>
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
            )}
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

      {editingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Edit Rencana Evaluasi</h2>
                <p className="text-xs text-slate-500">{editingRow.nama_vendor}</p>
              </div>
              <button type="button" onClick={() => setEditingRow(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-1 gap-3 p-5 text-xs sm:grid-cols-2">
              {[
                ['pkp', 'PKP'],
                ['non_consumable', 'Non Consumable'],
                ['safety_part', 'Safety Part'],
                ['kompetitor_gte', 'Kompetitor GTE'],
                ['estimasi_evaluasi', 'Estimasi Evaluasi'],
                ['purchasing', 'Purchasing']
              ].map(([key, label]) => (
                <div key={key}>
                  <label className="mb-1 block font-semibold text-slate-700">{label}</label>
                  <input
                    type="text"
                    value={editingRow[key] || ''}
                    onChange={(e) => setEditingRow((p) => ({ ...p, [key]: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button type="button" onClick={() => setEditingRow(null)} className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Batal</button>
              <button type="button" disabled={saving || !canEdit} onClick={handleSave} className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan'}</button>
            </div>
          </div>
        </div>
      )}
    </PurchasingLayout>
  );
}
