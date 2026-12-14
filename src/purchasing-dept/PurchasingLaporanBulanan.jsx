import { useCallback, useEffect, useState } from 'react';
import { Check, ChevronDown, Filter, RefreshCw, RotateCcw, Search } from 'lucide-react';
import PurchasingLayout from './layout/PurchasingLayout';
import { apiUrl } from '../api';

const formatRupiah = (value) => {
  if (value === null || value === undefined || value === '') return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(value);
};

function HorizontalBarList({ items, emptyText = 'Belum ada data.', barColor = 'bg-blue-600' }) {
  const totalSum = items.reduce((acc, item) => acc + Number(item.total || 0), 0);
  if (!items.length) {
    return <p className="py-6 text-center text-xs text-slate-400">{emptyText}</p>;
  }
  return (
    <div className="space-y-3 text-xs">
      {items.map((item) => {
        const val = Number(item.total || 0);
        const pct = totalSum > 0 ? (val / totalSum) * 100 : 0;
        return (
          <div key={item.label}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="truncate font-medium text-slate-700" title={item.label}>
                {item.label}
              </span>
              <span className="shrink-0 font-semibold text-slate-800 tabular-nums">
                {val.toLocaleString('id-ID')} <span className="text-slate-400">({pct.toFixed(1)}%)</span>
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${Math.min(100, pct)}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SearchMultiSelect({ label, placeholder, options, values, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const filtered = options.filter((option) => String(option).toLowerCase().includes(query.toLowerCase()));
  const toggle = (option) => onChange(values.includes(option) ? values.filter((value) => value !== option) : [...values, option]);
  const allSelected = options.length > 0 && options.every((option) => values.includes(option));

  return (
    <div className="relative">
      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</label>
      <button type="button" onClick={() => setOpen((current) => !current)} className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs text-slate-700">
        <span className="truncate">{values.length ? `${values.length} dipilih` : placeholder}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute left-0 right-0 z-20 mt-1 rounded-lg border border-slate-200 bg-white p-2 shadow-xl">
            <div className="flex items-center gap-1.5 rounded-md border border-slate-200 px-2 py-1.5">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari..." className="w-full text-xs outline-none" />
            </div>
            <button type="button" onClick={() => onChange(allSelected ? [] : options)} className="mt-1.5 w-full rounded px-2 py-1.5 text-left text-xs font-semibold text-blue-600 hover:bg-blue-50">
              {allSelected ? 'Batalkan semua' : 'Pilih semua hasil'}
            </button>
            <div className="mt-1 max-h-44 overflow-y-auto">
              {filtered.map((option) => {
                const selected = values.includes(option);
                return <button key={option} type="button" onClick={() => toggle(option)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-slate-50"><span className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${selected ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300'}`}>{selected && <Check className="h-3 w-3" />}</span><span className="truncate">{option}</span></button>;
              })}
              {!filtered.length && <p className="px-2 py-2 text-xs text-slate-400">Tidak ada hasil.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function PurchasingLaporanBulanan() {
  const [periode, setPeriode] = useState([]);
  const [semester, setSemester] = useState([]);
  const [kode, setKode] = useState([]);
  const [purchaser, setPurchaser] = useState([]);
  const [status, setStatus] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (periode.length) params.set('periode', periode.join(','));
      if (semester.length) params.set('semester', semester.join(','));
      if (kode.length) params.set('kode', kode.join(','));
      if (purchaser.length) params.set('purchaser', purchaser.join(','));
      if (status.length) params.set('status', status.join(','));

      const response = await fetch(apiUrl(`purchasing/laporan-bulanan?${params.toString()}`));
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal memuat Laporan Bulanan.');
      setData(result.data || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [periode, semester, kode, purchaser, status]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const resetFilters = () => {
    setPeriode([]);
    setSemester([]);
    setKode('');
    setPurchaser('');
    setStatus('');
  };

  const byKode = data?.by_kode || [];
  const totalNominalAll = byKode.reduce((acc, k) => acc + Number(k.total_nominal || 0), 0);
  const totalPoAll = byKode.reduce((acc, k) => acc + Number(k.total_po || 0), 0);

  const byPajak = data?.by_pajak || [];
  const byTop = data?.by_top || [];
  const byDelivery = data?.by_delivery || [];
  const dokumen = data?.dokumen || { lengkap: 0, belum_lengkap: 0 };
  const seleksi = data?.seleksi || {};
  const vendorStatus = data?.vendor_status || { aktif: 0, dihentikan: 0 };
  const filterOpts = data?.filters || { periodes: [], kodes: [], purchasers: [] };
  const semesterOptions = [...new Set((filterOpts.periodes || []).map((value) => {
    const [month, year] = String(value).split('/');
    return year && month ? `${year}-S${Number(month) <= 6 ? 1 : 2}` : null;
  }).filter(Boolean))].sort().reverse();

  const dokumenItems = [
    { label: 'Lengkap (Finish)', total: Number(dokumen.lengkap || 0) },
    { label: 'Belum Lengkap', total: Number(dokumen.belum_lengkap || 0) }
  ];

  const seleksiItems = [
    { label: 'Form Seleksi', total: Number(seleksi.form_seleksi || 0) },
    { label: 'Form Pembanding', total: Number(seleksi.form_pembanding || 0) },
    { label: 'Form Uji Kelayakan', total: Number(seleksi.form_uji_kelayakan || 0) },
    { label: 'Form Pakta Integritas', total: Number(seleksi.form_pakta_integritas || 0) }
  ];

  const hasActiveFilter = Boolean(periode.length || semester.length || kode.length || purchaser.length || status.length);

  return (
    <PurchasingLayout title="Laporan Bulanan">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Laporan Bulanan Purchasing</h1>
            <p className="text-xs text-slate-500">
              Dashboard interaktif dari data aktual <code>purchasing_po</code> ({totalPoAll.toLocaleString('id-ID')} PO ·{' '}
              <strong>{formatRupiah(totalNominalAll)}</strong>).
            </p>
          </div>
          <div className="flex items-center gap-2">
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filter
              </button>
            )}
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Interactive Filters (Compact 1-row bar) */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Filter className="h-3.5 w-3.5 text-blue-600" />
            <span>Filter Laporan</span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <SearchMultiSelect label="Periode" placeholder="Semua Periode" options={filterOpts.periodes || []} values={periode} onChange={setPeriode} />
            <SearchMultiSelect label="Semester" placeholder="Semua Semester" options={semesterOptions} values={semester} onChange={setSemester} />
            <SearchMultiSelect label="Kode PO" placeholder="Semua Kode" options={filterOpts.kodes || []} values={kode} onChange={setKode} />
            <SearchMultiSelect label="Purchaser" placeholder="Semua Purchaser" options={filterOpts.purchasers || []} values={purchaser} onChange={setPurchaser} />
            <SearchMultiSelect label="Status PO" placeholder="Semua Status" options={['Menunggu', 'Diproses', 'Ditutup']} values={status} onChange={setStatus} />
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Top Cards by Kode PO (A, BM, C, S, SRV, ...) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {byKode.slice(0, 5).map((item) => {
            const nom = Number(item.total_nominal || 0);
            const pct = totalNominalAll > 0 ? (nom / totalNominalAll) * 100 : 0;
            return (
              <div key={item.kode} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xl font-extrabold text-slate-900">{item.kode}</span>
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 tabular-nums">
                    {pct.toFixed(2)}%
                  </span>
                </div>
                <div className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800 tabular-nums">
                  {formatRupiah(nom)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {Number(item.total_po || 0).toLocaleString('id-ID')} PO
                </div>
              </div>
            );
          })}
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">Pajak PO</h2>
            <HorizontalBarList items={byPajak} barColor="bg-blue-600" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">Term of Payment (TOP)</h2>
            <HorizontalBarList items={byTop} barColor="bg-indigo-600" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">Status Vendor</h2>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Aktif</div>
                <div className="mt-1 text-3xl font-extrabold text-emerald-900 tabular-nums">
                  {Number(vendorStatus.aktif || 0).toLocaleString('id-ID')}
                </div>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-center">
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Dihentikan</div>
                <div className="mt-1 text-3xl font-extrabold text-rose-900 tabular-nums">
                  {Number(vendorStatus.dihentikan || 0).toLocaleString('id-ID')}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">Delivery Performance</h2>
            <HorizontalBarList items={byDelivery} barColor="bg-emerald-600" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">Kelengkapan Dokumen</h2>
            <HorizontalBarList items={dokumenItems} barColor="bg-sky-600" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">Data Seleksi Vendor</h2>
            <HorizontalBarList items={seleksiItems} barColor="bg-amber-500" />
          </div>
        </div>
      </div>
    </PurchasingLayout>
  );
}
