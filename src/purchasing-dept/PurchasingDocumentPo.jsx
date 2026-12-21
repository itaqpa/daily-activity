import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Edit3, Funnel, RefreshCw, Search, X } from 'lucide-react';
import PurchasingLayout from './layout/PurchasingLayout';
import { apiUrl } from '../api';
import { useAuth } from '../context/AuthContext';

const PAGE_SIZES = [10, 25, 50, 100];
const STATUS_DOC_OPTIONS = ['Open', 'Proses', 'Finish', 'Pending', 'Batal'];
const AKTUAL_OPTIONS = ['ON TIME', 'IN TIME', 'LATE'];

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

const STATUS_DOC_STYLES = {
  open: 'bg-slate-100 text-slate-700 border-slate-200',
  proses: 'bg-amber-50 text-amber-700 border-amber-200',
  finish: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-orange-50 text-orange-700 border-orange-200',
  batal: 'bg-red-50 text-red-700 border-red-200',
  ditutup: 'bg-slate-100 text-slate-600 border-slate-200',
  menunggu: 'bg-slate-100 text-slate-600 border-slate-200',
  diproses: 'bg-amber-50 text-amber-700 border-amber-200',
  lengkap: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'belum lengkap': 'bg-amber-50 text-amber-700 border-amber-200'
};

const AKTUAL_STYLES = {
  'on time': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ontime: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'in time': 'bg-sky-50 text-sky-700 border-sky-200',
  late: 'bg-red-50 text-red-700 border-red-200'
};

const getStatusDocStyle = (val) => STATUS_DOC_STYLES[String(val || '').toLowerCase()] || 'bg-slate-50 text-slate-600 border-slate-200';
const getAktualStyle = (val) => AKTUAL_STYLES[String(val || '').toLowerCase()] || 'bg-slate-50 text-slate-500 border-slate-200';

const getAktualPercentage = (row) => {
  if (row?.finish) return '100%';
  const completed = ['bpb', 'sj', 'inv', 'fp'].filter((field) => Boolean(row[field])).length;
  return `${Math.round((completed / 5) * 100)}%`;
};

const getDocumentCompletenessStatus = (row) => (
  row?.finish ? 'Lengkap' : 'Belum Lengkap'
);

const toLocalMidnight = (value) => {
  if (!value) return null;
  const raw = String(value).slice(0, 10);
  const [y, m, d] = raw.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
};

const getBpbCountdownInfo = (row) => {
  const bpbDate = toLocalMidnight(row?.tgl_bpb);
  if (!bpbDate) {
    return {
      label: '-',
      className: 'text-slate-400'
    };
  }

  const msPerDay = 86400000;

  if (row?.finish) {
    const finishDate = toLocalMidnight(row?.tgl_finish);
    if (!finishDate) {
      return {
        label: 'Selesai',
        className: 'inline-block rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700'
      };
    }
    const durationDays = Math.max(0, Math.round((finishDate - bpbDate) / msPerDay));
    return {
      label: `Selesai (${durationDays} hari)`,
      className: 'inline-block rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700'
    };
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const elapsedDays = Math.round((today - bpbDate) / msPerDay);
  const remainingDays = 14 - elapsedDays;

  if (remainingDays < 0) {
    return {
      label: `Lewat ${Math.abs(remainingDays)} hari`,
      className: 'inline-block rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700'
    };
  }

  if (remainingDays === 0) {
    return {
      label: '0 hari (Jatuh Tempo)',
      className: 'inline-block rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700'
    };
  }

  if (remainingDays <= 3) {
    return {
      label: `Sisa ${remainingDays} hari`,
      className: 'inline-block rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700'
    };
  }

  return {
    label: `Sisa ${remainingDays} hari`,
    className: 'inline-block rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700'
  };
};

function DocFlagCheckbox({ active, disabled, canEdit, onToggle, label }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      title={
        canEdit
          ? `${label}: ${active ? 'Lengkap' : 'Belum'}`
          : `${label}: ${active ? 'Lengkap' : 'Belum'} (Tidak ada hak akses edit)`
      }
      checked={Boolean(active)}
      disabled={disabled || !canEdit}
      onChange={onToggle}
      className="h-4 w-4 rounded border-slate-300 accent-emerald-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
    />
  );
}

export default function PurchasingDocumentPo() {
  const { user, hasPermission } = useAuth();
  const userRole = String(user?.role || '').trim().toLowerCase();
  const isSuperAdmin =
    Number(user?.jabatan_id) === 1 ||
    /super\s*admin/i.test(user?.jabatan || user?.nama_jabatan || '') ||
    ['admin', 'superadmin', 'super admin', 'super-admin'].includes(userRole);
  const canEditDocumentPo = isSuperAdmin || hasPermission('purchasing_document_po_edit');
  const canChecklistDocumentPo = isSuperAdmin || hasPermission('purchasing_document_po_checklist');

  const [search, setSearch] = useState('');
  const [statusDoc, setStatusDoc] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingNoPo, setSavingNoPo] = useState('');
  const [editingRow, setEditingRow] = useState(null);
  const [sortConfig, setSortConfig] = useState({ column: null, direction: null });
  const [activeFilter, setActiveFilter] = useState(null);
  const [filterValues, setFilterValues] = useState([]);
  const [filterSearch, setFilterSearch] = useState('');
  const [selectedFilters, setSelectedFilters] = useState({});
  const [nominalRange, setNominalRange] = useState({ min: '', max: '' });

  const handleSort = (column, direction) => {
    setSortConfig({ column, direction });
    setPage(1);
    setActiveFilter(null);
  };

  const openValueFilter = async (column) => {
    if (activeFilter === column) {
      setActiveFilter(null);
      return;
    }
    setActiveFilter(column);
    setFilterSearch('');
    if (column === 'jumlah_pesanan') {
      setFilterValues([]);
      return;
    }
    const response = await fetch(apiUrl(`purchasing/document-po/filter-values?column=${encodeURIComponent(column)}`));
    const result = await response.json().catch(() => ({}));
    setFilterValues(Array.isArray(result.data) ? result.data : []);
  };

  const toggleFilterValue = (column, value) => {
    setSelectedFilters((current) => {
      const values = current[column] || [];
      const item = String(value);
      const nextValues = values.includes(item) ? values.filter((v) => v !== item) : [...values, item];
      const next = { ...current };
      if (nextValues.length) next[column] = nextValues;
      else delete next[column];
      return next;
    });
    setPage(1);
  };

  const resetValueFilter = (column) => {
    setSelectedFilters((current) => {
      const next = { ...current };
      delete next[column];
      return next;
    });
    setPage(1);
  };

  const loadData = useCallback(async (opts = {}) => {
    const currentPage = opts.page ?? page;
    const currentLimit = opts.pageSize ?? pageSize;
    const currentSearch = opts.search ?? search;
    const currentStatus = opts.statusDoc ?? statusDoc;

    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: String(currentLimit)
      });
      if (currentSearch.trim()) params.set('search', currentSearch.trim());
      if (currentStatus) params.set('status_doc', currentStatus);
      if (sortConfig.column && sortConfig.direction) {
        params.set('sort_by', sortConfig.column);
        params.set('sort_dir', sortConfig.direction);
      }
      if (Object.keys(selectedFilters).length) params.set('filters', JSON.stringify(selectedFilters));
      if (nominalRange.min !== '') params.set('min_nominal', nominalRange.min);
      if (nominalRange.max !== '') params.set('max_nominal', nominalRange.max);

      const response = await fetch(apiUrl(`purchasing/document-po?${params.toString()}`));
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal memuat data Document PO.');
      setRows(Array.isArray(result.data) ? result.data : []);
      setTotal(Number(result.meta?.total) || 0);
    } catch (err) {
      setError(err.message);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, statusDoc, sortConfig, selectedFilters, nominalRange]);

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
  }, [search, statusDoc, sortConfig, selectedFilters, nominalRange]);

  const columnHeader = (label, column, numeric = false) => (
    <span className="relative inline-flex items-center gap-1 whitespace-nowrap">
      {label}
      <button
        type="button"
        onClick={() => openValueFilter(column)}
        className={`${activeFilter === column || selectedFilters[column]?.length ? 'text-teal-600' : 'text-slate-400'} hover:text-teal-600`}
        aria-label={`Filter ${label}`}
      >
        <Funnel className="h-3.5 w-3.5 fill-current" />
      </button>
      {activeFilter === column && (
        <span className="absolute left-0 top-full z-50 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-3 text-left normal-case font-normal shadow-xl">
          <button type="button" onClick={() => handleSort(column, 'asc')} className="block w-full rounded px-2 py-1.5 text-left text-xs hover:bg-slate-50">
            ↑ {numeric ? 'Terkecil–terbesar' : 'A–Z'}
          </button>
          <button type="button" onClick={() => handleSort(column, 'desc')} className="block w-full rounded px-2 py-1.5 text-left text-xs hover:bg-slate-50">
            ↓ {numeric ? 'Terbesar–terkecil' : 'Z–A'}
          </button>
          {column === 'jumlah_pesanan' && (
            <div className="my-2 border-t border-slate-100 pt-3">
              <div className="mb-2 flex justify-between text-[11px] font-semibold text-slate-600">
                <span>From</span>
                <span>To</span>
              </div>
              <div className="relative h-5">
                <input type="range" min="0" max="1000000000" step="100000" value={nominalRange.min || 0} onChange={(event) => {
                  const value = Math.min(Number(event.target.value), Number(nominalRange.max || 1000000000));
                  setNominalRange((current) => ({ ...current, min: value }));
                  setPage(1);
                }} className="absolute z-20 h-2 w-full cursor-pointer appearance-none bg-transparent" />
                <input type="range" min="0" max="1000000000" step="100000" value={nominalRange.max || 1000000000} onChange={(event) => {
                  const value = Math.max(Number(event.target.value), Number(nominalRange.min || 0));
                  setNominalRange((current) => ({ ...current, max: value }));
                  setPage(1);
                }} className="absolute z-30 h-2 w-full cursor-pointer appearance-none bg-transparent" />
                <div className="absolute top-2 h-1 w-full rounded bg-slate-200" />
              </div>
              <div className="mt-3 flex items-center gap-1 text-[10px]">
                <span className="rounded border border-slate-200 px-1.5 py-1">Rp {Number(nominalRange.min || 0).toLocaleString('id-ID')}</span>
                <span>–</span>
                <span className="rounded border border-slate-200 px-1.5 py-1">Rp {Number(nominalRange.max || 1000000000).toLocaleString('id-ID')}</span>
              </div>
              <button type="button" onClick={() => { setNominalRange({ min: '', max: '' }); setPage(1); }} className="mt-2 text-xs text-red-600">
                Reset range
              </button>
              {/*
              <input
                type="number"
                placeholder="From (Rp)"
                value={nominalRange.min}
                onChange={(event) => {
                  setNominalRange((current) => ({ ...current, min: event.target.value }));
                  setPage(1);
                }}
                className="mb-2 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
              />
              <input
                type="number"
                placeholder="To (Rp)"
                value={nominalRange.max}
                onChange={(event) => {
                  setNominalRange((current) => ({ ...current, max: event.target.value }));
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => { setNominalRange({ min: '', max: '' }); setPage(1); }}
                className="mt-2 text-xs text-red-600"
              >
                Reset nominal
              </button>
              */}
            </div>
          )}
          <input value={filterSearch} onChange={(event) => setFilterSearch(event.target.value)} placeholder="Search value..." className="my-2 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs outline-none focus:border-teal-500" />
          <div className="max-h-40 overflow-y-auto border-t border-slate-100 pt-1">
            {filterValues.filter((value) => String(value).toLowerCase().includes(filterSearch.toLowerCase())).map((value) => (
              <label key={String(value)} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-xs hover:bg-slate-50">
                <input type="checkbox" className="accent-teal-600" checked={(selectedFilters[column] || []).includes(String(value))} onChange={() => toggleFilterValue(column, value)} />
                <span className="truncate">{String(value)}</span>
              </label>
            ))}
          </div>
          {selectedFilters[column]?.length ? <button type="button" onClick={() => resetValueFilter(column)} className="mt-2 border-t border-slate-100 pt-2 text-xs text-red-600">Reset filter</button> : null}
        </span>
      )}
    </span>
  );

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  const saveDocumentRow = async (row, patch) => {
    setSavingNoPo(row.no_po);
    setError('');
    const payload = {
      bpb: row.bpb,
      sj: row.sj,
      inv: row.inv,
      fp: row.fp,
      finish: row.finish,
      aktual: row.aktual,
      status_doc: row.status_doc,
      tgl_finish: row.tgl_finish ? String(row.tgl_finish).slice(0, 10) : null,
      keterangan: row.keterangan || '',
      ...patch
    };

    try {
      const response = await fetch(apiUrl(`purchasing/document-po/${encodeURIComponent(row.no_po)}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal menyimpan perubahan.');

      const updated = result.data || payload;
      setRows((prev) =>
        prev.map((item) => (item.no_po === row.no_po ? { ...item, ...updated } : item))
      );
      if (editingRow?.no_po === row.no_po) {
        setEditingRow(null);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingNoPo('');
    }
  };

  const handleToggleFlag = (row, field) => {
    if (!canChecklistDocumentPo || savingNoPo === row.no_po) return;
    const nextVal = !row[field];
    const patch = { [field]: nextVal, checklist_only: true };
    if (field === 'finish') {
      patch.status_doc = nextVal ? 'Finish' : (row.status_doc === 'Finish' ? 'Proses' : row.status_doc);
      patch.tgl_finish = nextVal ? new Date().toISOString().slice(0, 10) : null;
    }
    saveDocumentRow(row, patch);
  };

  return (
    <PurchasingLayout title="Document PO">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Document PO</h1>
            <p className="text-xs text-slate-500">
              Tracking kelengkapan dokumen PO (BPB, SJ, INV, FP, Finish) terhubung langsung ke tabel <code>purchasing_po</code>.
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
                placeholder="Cari No. PO, Vendor, Kode, Purchaser, Keterangan..."
                className="w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <select
              value={statusDoc}
              onChange={(e) => {
                setStatusDoc(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="">Semua Status</option>
              {STATUS_DOC_OPTIONS.map((opt) => (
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
                  <th className="relative px-3 py-2.5 whitespace-nowrap">{columnHeader('Tanggal PO', 'tgl_po')}</th>
                  <th className="relative px-3 py-2.5">{columnHeader('Periode', 'periode')}</th>
                  <th className="relative px-3 py-2.5 whitespace-nowrap">{columnHeader('Nomor PO', 'no_po')}</th>
                  <th className="relative px-3 py-2.5 text-center whitespace-nowrap">{columnHeader('Revisi', 'revisi')}</th>
                  <th className="relative px-3 py-2.5 whitespace-nowrap">{columnHeader('Kode PO', 'kode')}</th>
                  <th className="relative px-3 py-2.5 min-w-[180px]">{columnHeader('Nama Vendor', 'nama_pemasok')}</th>
                  <th className="relative px-3 py-2.5 text-right whitespace-nowrap">{columnHeader('Nominal PO', 'jumlah_pesanan', true)}</th>
                  <th className="relative px-3 py-2.5">{columnHeader('Purch', 'purchaser')}</th>
                  <th className="relative px-3 py-2.5 whitespace-nowrap">{columnHeader('Tanggal BPB', 'tgl_bpb')}</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Countdown (14 Hari)</th>
                  <th className="relative px-2 py-2.5 text-center">{columnHeader('BPB', 'bpb')}</th>
                  <th className="relative px-2 py-2.5 text-center">{columnHeader('SJ', 'sj')}</th>
                  <th className="relative px-2 py-2.5 text-center">{columnHeader('INV', 'inv')}</th>
                  <th className="relative px-2 py-2.5 text-center">{columnHeader('FP', 'fp')}</th>
                  <th className="relative px-2 py-2.5 text-center">{columnHeader('Finish', 'finish')}</th>
                  <th className="relative px-3 py-2.5 text-center">{columnHeader('Aktual', 'aktual')}</th>
                  <th className="relative px-3 py-2.5 text-center">{columnHeader('Status', 'status_doc')}</th>
                  <th className="relative px-3 py-2.5 whitespace-nowrap">{columnHeader('Tanggal Finish', 'tgl_finish')}</th>
                  <th className="relative px-3 py-2.5 min-w-[160px]">{columnHeader('Keterangan', 'keterangan')}</th>
                  <th className="px-3 py-2.5 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && rows.length === 0 ? (
                  <tr>
                    <td colSpan={21} className="px-4 py-10 text-center text-slate-400">
                      Memuat data Document PO...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={21} className="px-4 py-10 text-center text-slate-400">
                      Tidak ada data PO yang sesuai.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => {
                    const rowNum = (safePage - 1) * pageSize + idx + 1;
                    const isSaving = savingNoPo === row.no_po;
                    return (
                      <tr key={row.no_po} className="hover:bg-slate-50/80">
                        <td className="px-3 py-2 text-center text-slate-500">{rowNum}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{formatTanggal(row.tgl_po)}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{row.periode || '-'}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">{row.no_po}</td>
                        <td className="px-3 py-2 text-center whitespace-nowrap">{row.revisi || '-'}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{row.kode || '-'}</td>
                        <td className="px-3 py-2">{row.nama_pemasok || '-'}</td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums whitespace-nowrap">
                          {formatRupiah(row.jumlah_pesanan)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">{row.purchaser || '-'}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{formatTanggal(row.tgl_bpb)}</td>
                        <td className="px-3 py-2 text-center whitespace-nowrap">
                          {(() => {
                            const info = getBpbCountdownInfo(row);
                            return <span className={info.className}>{info.label}</span>;
                          })()}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <DocFlagCheckbox label="BPB" active={row.bpb} disabled={isSaving} canEdit={canChecklistDocumentPo} onToggle={() => handleToggleFlag(row, 'bpb')} />
                        </td>
                        <td className="px-2 py-2 text-center">
                          <DocFlagCheckbox label="SJ" active={row.sj} disabled={isSaving} canEdit={canChecklistDocumentPo} onToggle={() => handleToggleFlag(row, 'sj')} />
                        </td>
                        <td className="px-2 py-2 text-center">
                          <DocFlagCheckbox label="INV" active={row.inv} disabled={isSaving} canEdit={canChecklistDocumentPo} onToggle={() => handleToggleFlag(row, 'inv')} />
                        </td>
                        <td className="px-2 py-2 text-center">
                          <DocFlagCheckbox label="FP" active={row.fp} disabled={isSaving} canEdit={canChecklistDocumentPo} onToggle={() => handleToggleFlag(row, 'fp')} />
                        </td>
                        <td className="px-2 py-2 text-center">
                          <DocFlagCheckbox label="Finish" active={row.finish} disabled={isSaving} canEdit={canChecklistDocumentPo} onToggle={() => handleToggleFlag(row, 'finish')} />
                        </td>
                        <td className="px-3 py-2 text-center whitespace-nowrap">
                          <span className="inline-block rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                            {getAktualPercentage(row)}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center whitespace-nowrap">
                          <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${getStatusDocStyle(getDocumentCompletenessStatus(row))}`}>
                            {getDocumentCompletenessStatus(row)}
                          </span>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">{formatTanggal(row.tgl_finish)}</td>
                        <td className="px-3 py-2 max-w-[220px] truncate" title={row.keterangan || ''}>
                          {row.keterangan || '-'}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            disabled={!canEditDocumentPo}
                            title={canEditDocumentPo ? 'Edit Tanggal Finish & Keterangan' : 'Tidak ada hak akses edit'}
                            onClick={() =>
                              setEditingRow({
                                ...row,
                                tgl_finish: row.tgl_finish ? String(row.tgl_finish).slice(0, 10) : ''
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Edit3 className="h-3 w-3" />
                            Edit
                          </button>
                        </td>
                      </tr>
                    );
                  })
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
              <span>
                Halaman <strong>{safePage}</strong> dari <strong>{totalPages}</strong>
              </span>
              <button
                type="button"
                disabled={safePage <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-slate-200 p-1 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border border-slate-200 p-1 hover:bg-slate-50 disabled:opacity-40"
              >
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
                <h2 className="text-sm font-bold text-slate-900">Edit Document PO — {editingRow.no_po}</h2>
                <p className="text-xs text-slate-500">{editingRow.nama_pemasok}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Tanggal Finish</label>
                <input
                  type="date"
                  value={editingRow.tgl_finish || ''}
                  onChange={(e) => setEditingRow((prev) => ({ ...prev, tgl_finish: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Catatan / Keterangan</label>
                <textarea
                  rows={3}
                  value={editingRow.keterangan || ''}
                  onChange={(e) => setEditingRow((prev) => ({ ...prev, keterangan: e.target.value }))}
                  placeholder="Catatan kelengkapan dokumen..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingNoPo === editingRow.no_po}
                onClick={() =>
                  saveDocumentRow(editingRow, {
                    tgl_finish: editingRow.tgl_finish || null,
                    keterangan: editingRow.keterangan || ''
                  })
                }
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {savingNoPo === editingRow.no_po ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PurchasingLayout>
  );
}
