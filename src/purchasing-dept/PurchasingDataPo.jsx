import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Download, Funnel, RefreshCw, Search } from 'lucide-react';
import PurchasingLayout from './layout/PurchasingLayout';
import { apiUrl } from '../api';
import usePurchasingPermissions from './usePurchasingPermissions';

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
  { key: 'days_to_eta', label: 'Days To ETA', className: 'text-center whitespace-nowrap', filterable: false },
  { key: 'status', label: 'Status', className: 'text-center' },
  { key: 'mata_uang', label: 'Mata Uang', className: 'text-center' },
  { key: 'jumlah_pesanan', label: 'Jumlah Pesanan', className: 'text-right whitespace-nowrap' },
  { key: 'top', label: 'TOP', className: 'whitespace-nowrap' },
  { key: 'deskripsi_pajak', label: 'Deskripsi Pajak' },
  { key: 'no_so', label: 'No. SO', className: 'whitespace-nowrap' },
  { key: 'no_pr', label: 'No. PR', className: 'whitespace-nowrap' },
];


const STATUS_OPTIONS = ['Mengantri', 'Menunggu', 'Diproses', 'Diterima', 'Ditutup'];
const PAGE_SIZES = [25, 50, 100, 200];

const buildPoParams = ({ page, limit, search, status, sortConfig, selectedFilters }) => {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search.trim()) params.set('search', search.trim());
  if (status) params.set('status', status);
  if (sortConfig.column && sortConfig.direction) {
    params.set('sort_by', sortConfig.column);
    params.set('sort_dir', sortConfig.direction);
  }
  if (Object.keys(selectedFilters).length) params.set('filters', JSON.stringify(selectedFilters));
  return params;
};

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
  diterima: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ditutup: 'bg-slate-100 text-slate-600 border-slate-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
  canceled: 'bg-red-50 text-red-700 border-red-200'
};

const getStatusStyle = (status) => STATUS_STYLES[String(status || '').toLowerCase()] || 'bg-slate-50 text-slate-600 border-slate-200';

export default function PurchasingDataPo() {
  const { canSync, canExport } = usePurchasingPermissions('data_po');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [exporting, setExporting] = useState(false);
  const requestId = useRef(0);
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const [natsState, setNatsState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncMenuOpen, setSyncMenuOpen] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [syncingPo, setSyncingPo] = useState('');
  const [notice, setNotice] = useState('');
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
    setPage(1);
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
  };

  const resetColumnFilter = (column) => {
    setPage(1);
    setSelectedFilters((current) => {
      const next = { ...current };
      delete next[column];
      return next;
    });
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
    const currentRequest = ++requestId.current;
    const currentPage = opts.page ?? page;
    const currentPageSize = opts.pageSize ?? pageSize;
    const currentSearch = opts.search ?? search;
    const currentStatus = opts.status ?? status;

    // silent: pembaruan latar belakang, tabel lama tetap tampil sampai data baru siap.
    if (!opts.silent) {
      setLoading(true);
      setError('');
    }
    try {
      const params = buildPoParams({ page: currentPage, limit: currentPageSize, search: currentSearch, status: currentStatus, sortConfig, selectedFilters });

      const response = await fetch(apiUrl(`purchasing/po?${params.toString()}`));
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal memuat data PO.');
      if (currentRequest !== requestId.current) return;
      setTotal(Number(result.meta?.total) || 0);
      setRows(Array.isArray(result.data) ? result.data : []);
      setLastSyncAt(result.meta?.last_sync_at || null);
    } catch (err) {
      if (currentRequest !== requestId.current || opts.silent) return;
      setError(err.message);
      setRows([]);
      setTotal(0);
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [page, pageSize, search, status, sortConfig, selectedFilters]);

  // Debounce untuk search & status agar tidak fetch tiap ketikan.
  // Reset ke halaman 1 dilakukan di handler input, bukan di dalam effect.
  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadData]);

  const loadDataRef = useRef(loadData);
  useEffect(() => { loadDataRef.current = loadData; }, [loadData]);

  // Cek ringan tiap 30 detik; tabel hanya dimuat ulang bila versi data berubah.
  // Tab yang tidak dilihat tidak mengirim permintaan sama sekali.
  useEffect(() => {
    let active = true;
    let versi = null;
    const cekPembaruan = async () => {
      if (document.hidden) return;
      try {
        const response = await fetch(apiUrl('purchasing/sync-status'));
        const result = await response.json().catch(() => ({}));
        if (!active || !response.ok) return;
        setNatsState(result.nats || null);
        setSyncError(result.last_sync_status === 'failed' ? (result.last_sync_message || 'Sync terakhir gagal.') : '');
        if (versi !== null && result.versi_data !== versi) loadDataRef.current({ silent: true });
        versi = result.versi_data ?? null;
      } catch { /* dicoba lagi pada pengecekan berikutnya */ }
    };
    cekPembaruan();
    const timer = setInterval(cekPembaruan, 30000);
    document.addEventListener('visibilitychange', cekPembaruan);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', cekPembaruan);
    };
  }, []);

  const resetToFirstPage = () => setPage(1);

  useEffect(() => {
    if (!syncMenuOpen) return undefined;
    const close = (event) => {
      if (event.key === 'Escape' || (event.type === 'mousedown' && !event.target.closest('.po-sync-menu'))) setSyncMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [syncMenuOpen]);

  const handleSyncPo = async (noPo) => {
    if (syncingPo) return;
    setSyncingPo(noPo);
    setError('');
    setNotice('');
    try {
      const response = await fetch(apiUrl(`purchasing/sync/po/${encodeURIComponent(noPo)}`), { method: 'POST' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Gagal memperbarui ${noPo}.`);
      if (!result.tampil) setNotice(`${noPo} tersimpan, tetapi tidak tampil karena purchaser "${result.purchaser || 'kosong'}" tidak aktif di Master Purchaser.`);
      else setNotice(result.berubah ? `${noPo} berhasil diperbarui.` : `${noPo} sudah sesuai dengan Akurasi.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncingPo('');
    }
  };

  const handleSync = async (mode) => {
    setSyncMenuOpen(false);
    if (syncing) return;
    if (mode === 'semua' && !window.confirm('Sync semua mengambil ulang seluruh PO dan bisa memakan waktu lama. Lanjutkan?')) return;
    setSyncing(true);
    setError('');
    setNotice('');
    try {
      // Sinkronisasi berjalan di latar belakang agar tidak terkena timeout Cloudflare (524)
      const response = await fetch(apiUrl('purchasing/sync'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode })
      });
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
              setSyncError(statusData.last_sync_message || 'Sync terakhir gagal.');
              // Sebagian PO bisa saja sudah tersimpan sebelum sync gagal.
              await loadData();
              throw new Error(`Sync gagal: ${statusData.last_sync_message || 'tidak ada keterangan dari Akurasi.'}`);
            }
            setSyncError('');
            setNotice(statusData.last_sync_message || 'Sync selesai.');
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

  const handleExportCsv = async () => {
    if (!total || exporting) return;
    setExporting(true);
    setError('');
    try {
      const allRows = [];
      const totalPages = Math.ceil(total / 200);
      for (let exportPage = 1; exportPage <= totalPages; exportPage += 1) {
        const params = buildPoParams({ page: exportPage, limit: 200, search, status, sortConfig, selectedFilters });
        const response = await fetch(apiUrl(`purchasing/po?${params.toString()}`));
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Gagal mengekspor data PO.');
        allRows.push(...(Array.isArray(result.data) ? result.data : []));
      }
      const header = COLUMNS.map((c) => c.label);
      const lines = allRows.map((row, idx) => [
      idx + 1,
      row.tgl_po || '', row.periode || '', row.no_po || '', row.revisi || '', row.kode || '',
      row.nama_pemasok || '', row.purchaser || '', row.tgl_perkiraan || '',
      row.tgl_bpb || '', getDaysToEta(row).label, row.status || '',
      row.mata_uang || '', row.jumlah_pesanan ?? '', row.top || '',
      row.deskripsi_pajak || '', row.no_so || '', row.no_pr || ''
    ].map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','));
    const csv = [header.join(','), ...lines].join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'data-po.csv';
    link.click();
    URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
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

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const searchedPo = search.trim().toUpperCase();
  const canFetchSearchedPo = canSync && /^AI-[A-Z0-9]+-[0-9]+(-[0-9]+)?$/.test(searchedPo);
  const columnCount = COLUMNS.length + (canSync ? 1 : 0);
  const summary = { from: total ? (page - 1) * pageSize + 1 : 0, to: Math.min(page * pageSize, total) };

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
          {syncError && <span className="text-xs whitespace-nowrap text-amber-700" title={syncError}>Sync terakhir gagal</span>}
          {natsState && <span className={`text-xs whitespace-nowrap ${natsState.connected ? 'text-emerald-700' : 'text-amber-700'}`} title={!natsState.connected ? `NATS hanya bisa dijangkau dari jaringan kantor. Data tetap diperbarui lewat sync berkala.${natsState.last_error ? ` (${natsState.last_error})` : ''}` : natsState.last_error || (natsState.last_message_at ? `Pesan NATS terakhir: ${new Date(natsState.last_message_at).toLocaleString('id-ID')}` : 'Menunggu pesan PO baru dari NATS')}>
            NATS {natsState.connected ? 'terhubung' : 'terputus'}
          </span>}
          <div className="flex items-center gap-2 sm:ml-auto">
            {canSync && <div className="po-sync-menu relative inline-flex rounded-xl border border-slate-200 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => handleSync('terbaru')}
                disabled={syncing || loading}
                className="inline-flex items-center gap-2 rounded-l-xl px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
                title="Ambil PO 60 hari terakhir dan PO yang belum selesai"
              >
                <RefreshCw className={`w-4 h-4 text-teal-600 ${syncing ? 'animate-spin' : ''}`} />
                <span className="whitespace-nowrap">{syncing ? 'Menyinkronkan...' : 'Sync terbaru'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSyncMenuOpen((open) => !open)}
                disabled={syncing || loading}
                className="rounded-r-xl border-l border-slate-200 px-2.5 text-slate-500 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                aria-label="Pilihan sync lainnya"
                aria-haspopup="menu"
                aria-expanded={syncMenuOpen}
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              {syncMenuOpen && <div role="menu" className="absolute left-0 sm:left-auto sm:right-0 top-full z-50 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                <button type="button" role="menuitem" onClick={() => handleSync('terbaru')} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50 cursor-pointer">
                  <span className="block text-sm font-semibold text-slate-700">Sync terbaru</span>
                  <span className="block text-xs text-slate-500">PO 60 hari terakhir dan yang belum selesai</span>
                </button>
                <button type="button" role="menuitem" onClick={() => handleSync('semua')} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50 cursor-pointer">
                  <span className="block text-sm font-semibold text-slate-700">Sync semua</span>
                  <span className="block text-xs text-slate-500">Seluruh PO, bisa memakan waktu lama</span>
                </button>
              </div>}
            </div>}
            {canExport && <button
              type="button"
              onClick={handleExportCsv}
              disabled={total === 0 || exporting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold shadow-sm hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-teal-600" />
              <span className="hidden sm:inline">{exporting ? 'Mengekspor...' : 'Export'}</span>
            </button>}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}

        {notice && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800" role="status">
            {notice}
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
                  {canSync && <th className="sticky right-0 z-10 bg-slate-50 border-l border-slate-200 py-3.5 px-4 text-center text-xs font-bold uppercase tracking-wide text-slate-500">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && (
                  <tr>
                    <td colSpan={columnCount} className="py-12 text-center text-slate-500">
                      Memuat data PO...
                    </td>
                  </tr>
                )}
               {!loading && sortedRows.map((row, idx) => (
                  <tr key={row.no_po || idx} className="hover:bg-teal-50/40 transition-colors">
                    <td className="py-3 px-4 text-center text-slate-500">{(page - 1) * pageSize + idx + 1}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatTanggal(row.tgl_po)}</td>
                    <td className="py-3 px-4 text-slate-600">{row.periode}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">{row.no_po}</td>
                    <td className="py-3 px-4 text-center text-slate-600 whitespace-nowrap">{row.revisi || '-'}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{row.kode}</td>
                    <td className="py-3 px-4 font-medium text-slate-800">{row.nama_pemasok}</td>
                    <td className="py-3 px-4 text-slate-600">{row.purchaser || '-'}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatTanggal(row.tgl_perkiraan)}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatTanggal(row.tgl_bpb)}</td>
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
                    {canSync && <td className="sticky right-0 bg-white border-l border-slate-200 py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleSyncPo(row.no_po)}
                        disabled={Boolean(syncingPo)}
                        className="inline-flex rounded-lg border border-slate-200 p-1.5 text-teal-600 hover:bg-teal-50 disabled:opacity-50 cursor-pointer"
                        title={`Perbarui ${row.no_po} dari Akurasi`}
                        aria-label={`Perbarui ${row.no_po} dari Akurasi`}
                      >
                        <RefreshCw className={`w-4 h-4 ${syncingPo === row.no_po ? 'animate-spin' : ''}`} />
                      </button>
                    </td>}
                  </tr>
                ))}
                {!loading && rows.length === 0 && (
                  <tr>
                    <td colSpan={columnCount} className="py-12 text-slate-500">
                      <div className="sticky left-0 inline-flex flex-col items-start px-5">
                      <p>Tidak ada data PO yang cocok dengan filter.</p>
                      {canFetchSearchedPo && <button
                        type="button"
                        onClick={() => handleSyncPo(searchedPo)}
                        disabled={Boolean(syncingPo)}
                        className="mt-3 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                      >
                        <RefreshCw className={`w-4 h-4 text-teal-600 ${syncingPo ? 'animate-spin' : ''}`} />
                        Ambil {searchedPo} dari Akurasi
                      </button>}
                      </div>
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
              <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="rounded border border-slate-200 px-2 py-1">
                {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
              <span>baris per halaman</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-slate-600">
                {summary.from} - {summary.to} dari {total}
              </span>
              <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((current) => Math.max(1, current - 1))} className="rounded border border-slate-200 p-1 disabled:opacity-40" aria-label="Halaman sebelumnya">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm text-slate-600">{page} / {totalPages}</span>
              <button type="button" disabled={page >= totalPages || loading} onClick={() => setPage((current) => Math.min(totalPages, current + 1))} className="rounded border border-slate-200 p-1 disabled:opacity-40" aria-label="Halaman berikutnya">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </PurchasingLayout>
  );
}
