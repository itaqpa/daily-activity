import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Funnel, RefreshCw, Search } from 'lucide-react';
import PurchasingLayout from './layout/PurchasingLayout';
import { apiUrl } from '../api';

const COLUMNS = [
  { key: 'no', label: 'No', className: 'w-12 text-center' },
  { key: 'tgl_po', label: 'Tgl. PO', className: 'whitespace-nowrap' },
  { key: 'periode', label: 'Periode' },
  { key: 'no_po', label: 'No. PO', className: 'whitespace-nowrap font-semibold' },
  { key: 'revisi', label: 'Revision', className: 'text-center whitespace-nowrap' },
  { key: 'kode', label: 'Kode', className: 'whitespace-nowrap' },
  { key: 'nama_pemasok', label: 'Nama Pemasok', className: 'min-w-[200px]' },
  { key: 'purchaser', label: 'Purchaser' },
  { key: 'tgl_perkiraan', label: 'Tgl. Perkiraan', className: 'whitespace-nowrap' },
  { key: 'tgl_bpb', label: 'Tgl. BPB', className: 'whitespace-nowrap' },
  { key: 'limit_hari', label: 'Limit', className: 'text-right whitespace-nowrap' },
  { key: 'days_to_eta', label: 'Days To ETA', className: 'text-center whitespace-nowrap', filterable: false },
  { key: 'status', label: 'Status', className: 'text-center' },
  { key: 'mata_uang', label: 'Mata Uang', className: 'text-center' },
  { key: 'jumlah_pesanan', label: 'Jumlah Pesanan', className: 'text-right whitespace-nowrap' },
  { key: 'top', label: 'TOP', className: 'whitespace-nowrap' },
  { key: 'deskripsi_pajak', label: 'Deskripsi Pajak' },
  { key: 'no_so', label: 'No. SO', className: 'whitespace-nowrap' },
  { key: 'no_pr', label: 'No. PR', className: 'whitespace-nowrap' },
];

const PAGE_SIZES = [10, 25, 50, 100];

const STATUS_OPTIONS = ['Menunggu', 'Diproses', 'Ditutup'];

const formatTanggal = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
};

const dateDayNumber = (value) => {
  if (!value) return null;
  const match = String(value).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000);
};

const getDaysToEta = (row, now = new Date()) => {
  const etaDay = dateDayNumber(row.tgl_perkiraan);
  if (etaDay === null) return { label: '-', tone: 'bg-slate-50 text-slate-500 border-slate-200' };

  if (row.tgl_bpb) {
    const receivedDay = dateDayNumber(row.tgl_bpb);
    if (receivedDay === null) return { label: '-', tone: 'bg-slate-50 text-slate-500 border-slate-200' };
    const lateDays = receivedDay - etaDay;
    return lateDays > 0
      ? { label: `Terlambat ${lateDays} hari`, tone: 'bg-red-50 text-red-700 border-red-200' }
      : { label: 'Ontime', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }

  const todayDay = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  const remainingDays = etaDay - todayDay;
  if (remainingDays > 0) return { label: `Tiba dalam ${remainingDays} hari`, tone: 'bg-amber-50 text-amber-700 border-amber-200' };
  if (remainingDays === 0) return { label: 'Tiba hari ini', tone: 'bg-amber-50 text-amber-700 border-amber-200' };
  return { label: `Terlambat ${Math.abs(remainingDays)} hari`, tone: 'bg-red-50 text-red-700 border-red-200' };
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

const STATUS_STYLES = {
  menunggu: 'bg-slate-100 text-slate-600 border-slate-200',
  diproses: 'bg-amber-50 text-amber-700 border-amber-200',
  ditutup: 'bg-slate-100 text-slate-600 border-slate-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
  canceled: 'bg-red-50 text-red-700 border-red-200'
};

const getStatusStyle = (status) => STATUS_STYLES[String(status || '').toLowerCase()] || 'bg-slate-50 text-slate-600 border-slate-200';

export default function PurchasingDataPo() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const [natsState, setNatsState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [activeFilter, setActiveFilter] = useState(null);
  const [filterValues, setFilterValues] = useState([]);
  const [filterSearch, setFilterSearch] = useState('');
  const [filterPosition, setFilterPosition] = useState({ top: 0, left: 0 });
  const [selectedFilters, setSelectedFilters] = useState({});

  const [sortConfig, setSortConfig] = useState({
    column: null,
    direction: null
  });

  const handleSort = (column, direction) => {
    setSortConfig({ column, direction });
    setPage(1);
    setActiveFilter(null);
  };

  const toggleFilterValue = (column, value) => {
    setSelectedFilters((current) => {
      const values = current[column] || [];
      const nextValues = values.includes(String(value))
        ? values.filter((item) => item !== String(value))
        : [...values, String(value)];
      const next = { ...current };
      if (nextValues.length) next[column] = nextValues;
      else delete next[column];
      return next;
    });
    setPage(1);
  };

  const resetColumnFilter = (column) => {
    setSelectedFilters((current) => {
      const next = { ...current };
      delete next[column];
      return next;
    });
    setPage(1);
  };

  useEffect(() => {
    if (!activeFilter) return undefined;
    const closeFilter = (event) => {
      if (!event.target.closest('.po-filter-menu') && !event.target.closest('.po-filter-trigger')) {
        setActiveFilter(null);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setActiveFilter(null);
    };
    document.addEventListener('mousedown', closeFilter);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeFilter);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [activeFilter]);

  const openColumnFilter = async (column, event) => {
    if (activeFilter === column.key) {
      setActiveFilter(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    setFilterPosition({
      top: rect.bottom + 6,
      left: Math.min(rect.left, window.innerWidth - 240)
    });
    setActiveFilter(column.key);
    setFilterSearch('');
    try {
      const response = await fetch(apiUrl(`purchasing/po/filter-values?column=${encodeURIComponent(column.key)}`));
      const result = await response.json();
      setFilterValues(Array.isArray(result.data) ? result.data : []);
    } catch {
      setFilterValues([]);
    }
  };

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
      if (sortConfig.column && sortConfig.direction) {
        params.set('sort_by', sortConfig.column);
        params.set('sort_dir', sortConfig.direction);
      }
      if (Object.keys(selectedFilters).length) {
        params.set('filters', JSON.stringify(selectedFilters));
      }

      const response = await fetch(apiUrl(`purchasing/po?${params.toString()}`));
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal memuat data PO.');
      setRows(Array.isArray(result.data) ? result.data : []);
      setTotal(Number(result.meta?.total) || 0);
      setLastSyncAt(result.meta?.last_sync_at || null);
    } catch (err) {
      setError(err.message);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, status, sortConfig, selectedFilters]);

  useEffect(() => {
    const timer = setTimeout(() => { loadData(); }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize]);

  // Debounce untuk search & status agar tidak fetch tiap ketikan.
  // Reset ke halaman 1 dilakukan di handler input, bukan di dalam effect.
  useEffect(() => {
    const timer = setTimeout(() => {
      loadData({ page: 1 });
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status, sortConfig, selectedFilters]);

  useEffect(() => {
    let active = true;
    const refreshNatsStatus = async () => {
      try {
        const response = await fetch(apiUrl('purchasing/sync-status'));
        const result = await response.json().catch(() => ({}));
        if (active && response.ok) setNatsState(result.nats || null);
      } catch { /* status koneksi akan dicoba lagi pada interval berikutnya */ }
    };
    refreshNatsStatus();
    const timer = setInterval(refreshNatsStatus, 15000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  const resetToFirstPage = () => setPage(1);

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setError('');
    try {
      // Sinkronisasi berjalan di latar belakang agar tidak terkena timeout Cloudflare (524)
      const response = await fetch(apiUrl('purchasing/sync'), { method: 'POST' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal sinkronisasi.');

      if (response.status === 202 || result.running) {
        const maxPollMs = 15 * 60 * 1000;
        const startedAt = Date.now();
        while (Date.now() - startedAt < maxPollMs) {
          await new Promise((resolve) => setTimeout(resolve, 3000));
          const statusRes = await fetch(apiUrl('purchasing/sync-status'));
          const statusData = await statusRes.json().catch(() => ({}));
          if (!statusRes.ok) throw new Error(statusData.error || 'Gagal memeriksa status sinkronisasi.');
          if (!statusData.running) {
            if (statusData.last_sync_status === 'failed') {
              throw new Error(statusData.last_sync_message || 'Sinkronisasi dari Akurasi gagal.');
            }
            break;
          }
        }
      }

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncing(false);
    }
  };

  const handleExportCsv = () => {
    if (!rows.length) return;
    const header = COLUMNS.filter((c) => c.key !== 'no').map((c) => c.label);
    const lines = rows.map((row, idx) => [
      (safePage - 1) * pageSize + idx + 1,
      row.tgl_po || '', row.periode || '', row.no_po || '', row.revisi || '', row.kode || '',
      row.nama_pemasok || '', row.purchaser || '', row.tgl_perkiraan || '',
      row.tgl_bpb || '', row.limit_hari ?? '', getDaysToEta(row).label, row.status || '',
      row.mata_uang || '', row.jumlah_pesanan ?? '', row.top || '',
      row.deskripsi_pajak || '', row.no_so || '', row.no_pr || ''
    ].map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','));
    const csv = [header.join(','), ...lines].join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `data-po-halaman-${safePage}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const sortedRows = [...rows].sort((a, b) => {
    if (!sortConfig.column || !sortConfig.direction) return 0;

    const aValue = a[sortConfig.column];
    const bValue = b[sortConfig.column];

    if (aValue === bValue) return 0;
    if (aValue === null || aValue === undefined || aValue === '') return 1;
    if (bValue === null || bValue === undefined || bValue === '') return -1;

    const numericColumns = ['limit_hari', 'jumlah_pesanan'];

    if (numericColumns.includes(sortConfig.column)) {
      const result = Number(aValue) - Number(bValue);
      return sortConfig.direction === 'asc' ? result : -result;
    }

    const result = String(aValue).localeCompare(
      String(bValue),
      'id',
      { numeric: true, sensitivity: 'base' }
    );

    return sortConfig.direction === 'asc' ? result : -result;
  });

  const summary = useMemo(() => ({ from: total === 0 ? 0 : (safePage - 1) * pageSize + 1, to: Math.min(safePage * pageSize, total) }), [total, safePage, pageSize]);

  return (
    <PurchasingLayout>
      <div className="flex flex-col gap-5">
        {/* Filter bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 sm:max-w-sm">
            <input
              type="search"
              value={search}
              onChange={(e) => { setSearch(e.target.value); resetToFirstPage(); }}
              placeholder="Cari No. PO, pemasok, No. SO / PR..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          </div>
          <select
            value={status}
            onChange={(e) => { setStatus(e.target.value); resetToFirstPage(); }}
            className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition cursor-pointer"
            aria-label="Filter status"
          >
            <option value="">Semua status</option>
            {STATUS_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
          </select>
          <span className="text-sm text-slate-500 whitespace-nowrap" title={lastSyncAt ? `Sinkron terakhir: ${new Date(lastSyncAt).toLocaleString('id-ID')}` : 'Belum pernah sinkron'}>
            {loading ? 'Memuat...' : `${total} data`}
            {lastSyncAt && <span className="hidden lg:inline text-slate-400"> · sync {new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(lastSyncAt))}</span>}
          </span>
          {natsState && <span className={`text-xs whitespace-nowrap ${natsState.connected ? 'text-emerald-700' : 'text-amber-700'}`} title={natsState.last_error || (natsState.last_message_at ? `Pesan NATS terakhir: ${new Date(natsState.last_message_at).toLocaleString('id-ID')}` : 'Menunggu pesan PO baru dari NATS')}>
            NATS {natsState.connected ? 'terhubung' : 'terputus'}
          </span>}
          <div className="flex items-center gap-2 sm:ml-auto">
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing || loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold shadow-sm hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
              title="Tarik data terbaru dari Akurasi ke penyimpanan lokal"
            >
              <RefreshCw className={`w-4 h-4 text-teal-600 ${syncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{syncing ? 'Menyinkronkan...' : 'Sync'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={rows.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold shadow-sm hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-teal-600" />
              <span className="hidden sm:inline">Export</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}

        {/* Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {COLUMNS.map((col) => (
                    <th
                      key={col.key}
                      className={`relative py-3.5 px-4 text-xs font-bold uppercase tracking-wide text-slate-500 whitespace-nowrap ${col.className || ''}`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {col.label}
                        {col.filterable !== false && <button type="button" onClick={(event) => openColumnFilter(col, event)} className={`po-filter-trigger ${activeFilter === col.key || selectedFilters[col.key]?.length ? 'text-teal-600' : 'text-slate-400'} hover:text-teal-600`} title={`Filter ${col.label}`} aria-label={`Filter ${col.label}`}>
                          <Funnel className="w-3.5 h-3.5 fill-current" />
                        </button>}
                      </span>
                      {activeFilter === col.key && (
                        <div style={{ top: filterPosition.top, left: filterPosition.left }} className="po-filter-menu fixed z-[100] w-56 rounded-xl border border-slate-200 bg-white p-3 text-left normal-case font-normal shadow-xl">
                          <input autoFocus value={filterSearch} onChange={(e) => setFilterSearch(e.target.value)} placeholder="Search value..." className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-teal-500" />
                          <div className="mt-2 border-b border-slate-100 pb-2 space-y-1">
                            <button
                              type="button"
                              onClick={() => handleSort(col.key, 'asc')}
                              className="block w-full rounded px-2 py-1.5 text-left text-xs hover:bg-slate-50"
                            >
                              ↑ Urutkan A–Z / terkecil–terbesar
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSort(col.key, 'desc')}
                              className="block w-full rounded px-2 py-1.5 text-left text-xs hover:bg-slate-50"
                            >
                              ↓ Urutkan Z–A / terbesar–terkecil
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSort(col.key, null)}
                              className="block w-full rounded px-2 py-1.5 text-left text-xs text-red-600 hover:bg-red-50"
                            >
                              Hapus pengurutan
                            </button>
                          </div>
                          <div className="mt-2 max-h-48 overflow-y-auto space-y-1">
                            {filterValues.filter((value) => String(value).toLowerCase().includes(filterSearch.toLowerCase())).map((value) => (
                              <label key={String(value)} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-slate-50">
                                <input
                                  type="checkbox"
                                  className="accent-teal-600"
                                  checked={(selectedFilters[col.key] || []).includes(String(value))}
                                  onChange={() => toggleFilterValue(col.key, value)}
                                />
                                <span className="truncate">{String(value)}</span>
                              </label>
                            ))}
                            {!filterValues.length && <span className="text-xs text-slate-400">Tidak ada nilai</span>}
                          </div>
                          {selectedFilters[col.key]?.length > 0 && (
                            <button type="button" onClick={() => resetColumnFilter(col.key)} className="mt-2 w-full border-t border-slate-100 pt-2 text-left text-xs text-red-600 hover:text-red-700">
                              Reset filter kolom
                            </button>
                          )}
                        </div>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && (
                  <tr>
                    <td colSpan={COLUMNS.length} className="py-12 text-center text-slate-500">
                      Memuat data PO...
                    </td>
                  </tr>
                )}
               {!loading && sortedRows.map((row, idx) => (
                  <tr key={row.no_po || idx} className="hover:bg-teal-50/40 transition-colors">
                    <td className="py-3 px-4 text-center text-slate-500">{(safePage - 1) * pageSize + idx + 1}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatTanggal(row.tgl_po)}</td>
                    <td className="py-3 px-4 text-slate-600">{row.periode}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">{row.no_po}</td>
                    <td className="py-3 px-4 text-center text-slate-600 whitespace-nowrap">{row.revisi || '-'}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{row.kode}</td>
                    <td className="py-3 px-4 font-medium text-slate-800">{row.nama_pemasok}</td>
                    <td className="py-3 px-4 text-slate-600">{row.purchaser || '-'}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatTanggal(row.tgl_perkiraan)}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatTanggal(row.tgl_bpb)}</td>
                    <td className="py-3 px-4 text-right text-slate-700 whitespace-nowrap">
                      {row.limit_hari === null || row.limit_hari === undefined ? '-' : `${row.limit_hari} hari`}
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap"><span className={`inline-flex items-center justify-center rounded-full border px-2.5 py-1 text-xs font-semibold ${getDaysToEta(row).tone}`}>{getDaysToEta(row).label}</span></td>
                    <td className="py-3 px-4 text-center">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full border text-xs font-bold ${getStatusStyle(row.status)}`}>
                        {row.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-slate-600">{row.mata_uang}</td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-800 whitespace-nowrap">
                      {formatRupiah(row.jumlah_pesanan)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{row.top || '-'}</td>
                    <td className="py-3 px-4 text-slate-600">{row.deskripsi_pajak}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{row.no_so || '-'}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{row.no_pr || '-'}</td>
                  </tr>
                ))}
                {!loading && rows.length === 0 && (
                  <tr>
                    <td colSpan={COLUMNS.length} className="py-12 text-center text-slate-500">
                      Tidak ada data PO yang cocok dengan filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="border-t border-slate-100 px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/60">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span>Tampilkan</span>
              <select
                value={pageSize}
                onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
                className="border border-slate-200 rounded-lg px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-teal-500/40 cursor-pointer"
                aria-label="Baris per halaman"
              >
                {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
              <span>baris</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-slate-600">
                {summary.from} - {summary.to} dari {total}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                  aria-label="Halaman sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 text-sm font-semibold text-slate-700">{safePage} / {totalPages}</span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                  aria-label="Halaman berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PurchasingLayout>
  );
}
