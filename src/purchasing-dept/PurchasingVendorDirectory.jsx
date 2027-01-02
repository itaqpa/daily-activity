import { useCallback, useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Edit3, Plus, RefreshCw, Search, X } from 'lucide-react';
import PurchasingLayout from './layout/PurchasingLayout';
import { apiUrl } from '../api';
import usePurchasingPermissions from './usePurchasingPermissions';

const PAGE_SIZES = [10, 25, 50, 100];
const STATUS_OPTIONS = ['Aktif', 'Nonaktif', 'Blacklist'];

const formatTanggal = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
};

function FlagToggle({ active, disabled, onClick, label }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={`${label}: ${active ? 'Ya' : 'Tidak'}`}
      className={`inline-flex h-6 w-6 items-center justify-center rounded border text-xs transition ${
        active
          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
          : 'border-slate-200 bg-slate-50 text-slate-400 hover:border-slate-300 hover:text-slate-600'
      } disabled:opacity-50`}
    >
      {active ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
    </button>
  );
}

const FLAG_FIELDS = [
  ['dihentikan', 'Dihentikan'],
  ['sosialisasi', 'Sosialisasi'],
  ['form_pendaftaran', 'Form Pendaftaran Vendor'],
  ['k3l', 'K3L'],
  ['uji_kelayakan', 'Uji Kelayakan'],
  ['form_kuesioner', 'Form Kuesioner'],
  ['pakta_integritas', 'Pakta Integritas'],
  ['finish', 'Finish']
];

export default function PurchasingVendorDirectory() {
  const { canCreate, canEdit } = usePurchasingPermissions('vendor_directory');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState(null);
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

      const response = await fetch(apiUrl(`purchasing/vendors?${params.toString()}`));
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal memuat Vendor Directory.');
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
    const timer = setTimeout(() => {
      loadData();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadData]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  const handleToggleFlag = async (row, field) => {
    if (!canEdit) return;
    setSavingId(row.id);
    setError('');
    try {
      const response = await fetch(apiUrl(`purchasing/vendors/${row.id}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: !row[field] })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal menyimpan perubahan.');
      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, ...result.data } : r)));
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  };

  const handleSave = async () => {
    if (!modalRow || (modalRow.id ? !canEdit : !canCreate)) return;
    if (!modalRow.nama_vendor?.trim()) {
      setError('Nama Pemasok wajib diisi.');
      return;
    }
    setSavingId(modalRow.id || 'new');
    setError('');
    try {
      const isEdit = Boolean(modalRow.id);
      const url = isEdit
        ? apiUrl(`purchasing/vendors/${modalRow.id}`)
        : apiUrl('purchasing/vendors');
      const response = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(modalRow)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal menyimpan data vendor.');
      setModalRow(null);
      loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <PurchasingLayout title="Data Vendor">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Data Vendor</h1>
            <p className="text-xs text-slate-500">
              Data lengkap pemasok, kelengkapan dokumen registrasi, dan status relasi ke <code>purchasing_po</code>.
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
                  kode_vendor: '',
                  nama_vendor: '',
                  pic_vendor: '',
                  email: '',
                  top: '',
                  ket_top: '',
                  purchaser: '',
                  pajak_1: '',
                  pajak_2: '',
                  dihentikan: false,
                  sosialisasi: false,
                  form_pendaftaran: false,
                  k3l: false,
                  uji_kelayakan: false,
                  form_kuesioner: false,
                  pakta_integritas: false,
                  finish: false,
                  status: 'Aktif',
                  vendor_masuk: '',
                  tgl_mulai_countdown_dokumen: ''
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Vendor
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
                placeholder="Cari No. Pemasok, Nama Pemasok, Kontak, Purchaser..."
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
              Total: <strong>{total.toLocaleString('id-ID')}</strong> Vendor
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
                  <th className="px-3 py-2.5 whitespace-nowrap">No. Pemasok</th>
                  <th className="px-3 py-2.5 min-w-[200px]">Nama Pemasok</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Nama Kontak</th>
                  <th className="px-3 py-2.5">Email</th>
                  <th className="px-3 py-2.5">TOP</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Ket TOP</th>
                  <th className="px-3 py-2.5">Purchaser</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Pajak 1</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Pajak 2</th>
                  <th className="px-2 py-2.5 text-center">Dihentikan</th>
                  <th className="px-2 py-2.5 text-center">Sosialisasi</th>
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">Form Pendaftaran</th>
                  <th className="px-2 py-2.5 text-center">K3L</th>
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">Uji Kelayakan</th>
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">Form Kuesioner</th>
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">Pakta Integritas</th>
                  <th className="px-2 py-2.5 text-center">Finish</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Vendor Masuk</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Kesiapan Dokumen</th>
                  <th className="px-3 py-2.5 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && rows.length === 0 ? (
                  <tr>
                    <td colSpan={22} className="px-4 py-10 text-center text-slate-400">
                      Memuat data Vendor Directory...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={22} className="px-4 py-10 text-center text-slate-400">
                      Tidak ada vendor yang sesuai.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2 text-center text-slate-500">{(safePage - 1) * pageSize + idx + 1}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.kode_vendor || '-'}</td>
                      <td className="px-3 py-2 font-semibold text-slate-900">{row.nama_vendor}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.pic_vendor || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.email || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.top || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.ket_top || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.purchaser || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.pajak_1 || '-'}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{row.pajak_2 || '-'}</td>
                      {FLAG_FIELDS.map(([key, label]) => (
                        <td key={key} className="px-2 py-2 text-center">
                          <FlagToggle
                            label={label}
                            active={Boolean(row[key])}
                            disabled={savingId === row.id || !canEdit}
                            onClick={() => handleToggleFlag(row, key)}
                          />
                        </td>
                      ))}
                      <td className="px-3 py-2 text-center">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${
                            row.status === 'Aktif'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : row.status === 'Blacklist'
                                ? 'border-red-200 bg-red-50 text-red-700'
                                : 'border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                        >
                          {row.status || 'Aktif'}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{formatTanggal(row.vendor_masuk)}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{formatTanggal(row.tgl_mulai_countdown_dokumen)}</td>
                      <td className="px-3 py-2 text-center">
                        {canEdit && <button
                          type="button"
                          onClick={() =>
                            setModalRow({
                              ...row,
                              vendor_masuk: row.vendor_masuk ? String(row.vendor_masuk).slice(0, 10) : '',
                              tgl_mulai_countdown_dokumen: row.tgl_mulai_countdown_dokumen ? String(row.tgl_mulai_countdown_dokumen).slice(0, 10) : ''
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
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-bold text-slate-900">
                {modalRow.id ? `Edit Vendor — ${modalRow.nama_vendor}` : 'Tambah Vendor Baru'}
              </h2>
              <button type="button" onClick={() => setModalRow(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 p-5 text-xs sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">No. Pemasok</label>
                <input type="text" value={modalRow.kode_vendor || ''} onChange={(e) => setModalRow((p) => ({ ...p, kode_vendor: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Status</label>
                <select value={modalRow.status || 'Aktif'} onChange={(e) => setModalRow((p) => ({ ...p, status: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5">
                  {STATUS_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold text-slate-700">Nama Pemasok *</label>
                <input type="text" value={modalRow.nama_vendor || ''} onChange={(e) => setModalRow((p) => ({ ...p, nama_vendor: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Nama Kontak</label>
                <input type="text" value={modalRow.pic_vendor || ''} onChange={(e) => setModalRow((p) => ({ ...p, pic_vendor: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Email</label>
                <input type="email" value={modalRow.email || ''} onChange={(e) => setModalRow((p) => ({ ...p, email: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">TOP</label>
                <input type="text" value={modalRow.top || ''} onChange={(e) => setModalRow((p) => ({ ...p, top: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Ket TOP</label>
                <input type="text" value={modalRow.ket_top || ''} onChange={(e) => setModalRow((p) => ({ ...p, ket_top: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Purchaser</label>
                <input type="text" value={modalRow.purchaser || ''} onChange={(e) => setModalRow((p) => ({ ...p, purchaser: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Vendor Masuk</label>
                <input type="date" value={modalRow.vendor_masuk || ''} onChange={(e) => setModalRow((p) => ({ ...p, vendor_masuk: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Kesiapan Dokumen</label>
                <input type="date" value={modalRow.tgl_mulai_countdown_dokumen || ''} onChange={(e) => setModalRow((p) => ({ ...p, tgl_mulai_countdown_dokumen: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Pajak 1</label>
                <input type="text" value={modalRow.pajak_1 || ''} onChange={(e) => setModalRow((p) => ({ ...p, pajak_1: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Pajak 2</label>
                <input type="text" value={modalRow.pajak_2 || ''} onChange={(e) => setModalRow((p) => ({ ...p, pajak_2: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block font-semibold text-slate-700">Kelengkapan &amp; Status Vendor</label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {FLAG_FIELDS.map(([key, label]) => (
                    <label key={key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={Boolean(modalRow[key])}
                        onChange={(e) => setModalRow((p) => ({ ...p, [key]: e.target.checked }))}
                      />
                      <span className="text-[11px] font-medium text-slate-700">{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button type="button" onClick={() => setModalRow(null)} className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                Batal
              </button>
              <button type="button" disabled={Boolean(savingId) || (modalRow.id ? !canEdit : !canCreate)} onClick={handleSave} className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                {savingId ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PurchasingLayout>
  );
}
