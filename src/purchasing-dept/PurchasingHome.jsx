import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckSquare, Clock } from 'lucide-react';
import PurchasingLayout from './layout/PurchasingLayout';
import PurchasingTrendChart from './PurchasingTrendChart';
import { apiUrl } from '../api';

export default function PurchasingHome() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [trendFilter, setTrendFilter] = useState('year');
  const [trendResult, setTrendResult] = useState({ key: '', data: [], error: '', availableYears: [], breakdowns: { pajak: [], top: [] } });
  const [trendYear, setTrendYear] = useState(new Date().getFullYear());
  const [trendMonth, setTrendMonth] = useState(new Date().getMonth() + 1);
  const [trendSemester, setTrendSemester] = useState(1);
  const trendKey = [trendFilter, trendYear, trendMonth, trendSemester].join(':');
  const trendLoading = trendResult.key !== trendKey;
  const trendData = trendLoading ? [] : trendResult.data;
  const trendError = trendLoading ? '' : trendResult.error;
  const availableYears = trendResult.availableYears;

  useEffect(() => {
    const controller = new AbortController();
    fetch(apiUrl('purchasing/overview'), { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Gagal memuat Overview.');
        return result;
      })
      .then((result) => setData(result.data || null))
      .catch((err) => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ filter: trendFilter, year: String(trendYear) });
    if (trendFilter === 'month') params.set('month', String(trendMonth));
    if (trendFilter === 'semester') params.set('semester', String(trendSemester));
    fetch(apiUrl(`purchasing/overview/trend?${params.toString()}`), { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Gagal memuat grafik.');
        return result;
      })
      .then((result) => {
        const years = Array.isArray(result.availableYears) ? result.availableYears : [];
        setTrendResult({
          key: trendKey,
          data: Array.isArray(result.data) ? result.data : [],
          error: '',
          availableYears: years,
          breakdowns: { pajak: result.breakdowns?.pajak || [], top: result.breakdowns?.top || [] }
        });
        if (trendFilter !== 'all' && years.length && !years.includes(trendYear)) setTrendYear(years[years.length - 1]);
      })
      .catch((err) => { if (err.name !== 'AbortError') setTrendResult((previous) => ({ ...previous, key: trendKey, data: [], error: err.message })); });
    return () => controller.abort();
  }, [trendFilter, trendYear, trendMonth, trendSemester, trendKey]);

  const po = data?.po || {};
  const doc = data?.doc || {};
  const vendor = data?.vendor || {};
  const klaim = data?.klaim || {};
  const latePic = data?.late_pic || [];
  const seleksi = data?.seleksi || {};
  const kunjungan = data?.kunjungan || {};

  const totalPo = Number(po.total_po || 0);
  const belumFinish = Number(doc.belum_finish || 0);
  const finishDone = Number(doc.finish_done || 0);
  const totalLate = Number(po.late || 0);
  const totalVendors = Number(vendor.total_vendors || 0);
  const klaimOpen = Number(klaim.klaim_open || 0);
  const maxPicLate = Math.max(1, ...latePic.map((p) => Number(p.total_late || 0)));

  const deliveryRows = [
    { label: 'ON TIME', count: Number(po.on_time || 0), color: 'bg-blue-600' },
    { label: 'LATE', count: Number(po.late || 0), color: 'bg-rose-500' },
    { label: 'IN TIME', count: Number(po.in_time || 0), color: 'bg-blue-600' },
    { label: 'MENUNGGU', count: Number(po.menunggu || 0), color: 'bg-blue-600' },
    { label: 'DIPROSES', count: Number(po.diproses || 0), color: 'bg-blue-600' }
  ];

  const docTotal = finishDone + belumFinish;
  const pctFinish = docTotal > 0 ? (finishDone / docTotal) * 100 : 0;
  const pctBelum = docTotal > 0 ? (belumFinish / docTotal) * 100 : 0;

  return (
    <PurchasingLayout title="Overview">
      <div className="space-y-4">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Row 1: 4 KPI Cards */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-medium text-slate-500">Purchase Orders</div>
            <div className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {totalPo.toLocaleString('id-ID')}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Register PO</div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-medium text-slate-500">Dokumen perlu diperiksa</div>
            <div className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {belumFinish.toLocaleString('id-ID')}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Barang diterima - belum Finish</div>
          </div>

          <div className="rounded-xl border border-amber-400 bg-white p-4 shadow-sm">
            <div className="text-xs font-medium text-slate-500">Alasan Late diperlukan</div>
            <div className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {totalLate.toLocaleString('id-ID')}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Tindak lanjut PIC</div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-medium text-slate-500">Vendor terdaftar</div>
            <div className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {totalVendors.toLocaleString('id-ID')}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Master pemasok</div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div><h2 className="text-base font-bold text-slate-900">Purchasing Progress</h2><p className="mt-1 text-xs text-slate-500">Tren delivery, dokumen, vendor, pajak, dan TOP</p></div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">Periode
                <select aria-label="Jenis periode grafik" value={trendFilter} onChange={(e) => setTrendFilter(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800">
                  <option value="month">Bulanan (harian)</option><option value="year">Tahunan (bulanan)</option><option value="semester">Semester (bulanan)</option><option value="all">Semua data</option>
                </select>
              </label>
              {trendFilter !== 'all' && <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">Tahun
                <select aria-label="Tahun grafik" value={trendYear} onChange={(e) => setTrendYear(Number(e.target.value))} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800">
                  {(availableYears.includes(trendYear) ? availableYears : [...availableYears, trendYear]).slice().reverse().map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>}
              {trendFilter === 'month' && <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">Bulan
                <select aria-label="Bulan grafik" value={trendMonth} onChange={(e) => setTrendMonth(Number(e.target.value))} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800">
                  {['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'].map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
                </select>
              </label>}
              {trendFilter === 'semester' && <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">Semester
                <select aria-label="Semester grafik" value={trendSemester} onChange={(e) => setTrendSemester(Number(e.target.value))} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800">
                  <option value="1">Semester 1 (Jan–Jun)</option><option value="2">Semester 2 (Jul–Des)</option>
                </select>
              </label>}
            </div>
          </div>
          {trendError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{trendError}</p>}
          {trendLoading ? <p className="py-16 text-center text-sm text-slate-500">Memuat grafik…</p> : !trendError && <PurchasingTrendChart data={trendData} filter={trendFilter} breakdowns={trendResult.breakdowns} />}
        </div>

        {!trendLoading && !trendError && <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
          {[['Pajak PO', trendResult.breakdowns.pajak], ['TOP PO', trendResult.breakdowns.top]].map(([label, rows]) => {
            const totals = rows.reduce((map, row) => map.set(row.category, (map.get(row.category) || 0) + Number(row.total || 0)), new Map());
            const sortedEntries = [...totals.entries()].sort((a, b) => b[1] - a[1]);
            const entries = sortedEntries.slice(0, 5);
            const otherTotal = sortedEntries.slice(5).reduce((sum, [, total]) => sum + total, 0);
            if (otherTotal > 0) entries.push(['Lainnya', otherTotal]);
            return <div key={label} className="min-w-0 rounded-lg bg-slate-50 px-3 py-2">
              <div className="mb-1 text-[11px] font-bold text-slate-600">{label}</div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                {entries.length ? entries.map(([category, total]) => <span key={category} className="truncate" title={`${category}: ${total.toLocaleString('id-ID')} PO`}><b className="text-slate-700">{category}</b> {total.toLocaleString('id-ID')}</span>) : <span>Belum ada data</span>}
              </div>
            </div>;
          })}
        </div>}

        {/* Row 2: Antrean pekerjaan + Workload alasan keterlambatan */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Antrean pekerjaan</h2>
              <span className="text-[11px] text-slate-400">Antrean sistem</span>
            </div>

            <div className="divide-y divide-slate-100">
              <div className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <CheckSquare className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Periksa dokumen</div>
                    <div className="text-[11px] text-slate-500">Admin · BPB, SJ, INV, FP</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-lg font-bold text-slate-900 tabular-nums">
                    {belumFinish.toLocaleString('id-ID')}
                  </span>
                  <Link
                    to="/purchasing-dept/purchasing/document-po"
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Buka →
                  </Link>
                </div>
              </div>

              <div className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Alasan keterlambatan</div>
                    <div className="text-[11px] text-slate-500">Staff · tindak lanjut berdasarkan PIC</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-lg font-bold text-slate-900 tabular-nums">
                    {totalLate.toLocaleString('id-ID')}
                  </span>
                  <Link
                    to="/purchasing-dept/purchasing/data-po"
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Buka →
                  </Link>
                </div>
              </div>

              <div className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Klaim belum ditutup</div>
                    <div className="text-[11px] text-slate-500">Register klaim · tindak lanjut vendor</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-lg font-bold text-slate-900 tabular-nums">
                    {klaimOpen.toLocaleString('id-ID')}
                  </span>
                  <Link
                    to="/purchasing-dept/purchasing/klaim-vendor"
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Buka →
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Workload alasan keterlambatan</h2>
              <span className="text-[11px] text-slate-400">Top 5 PIC</span>
            </div>

            <div className="space-y-3 text-xs">
              {latePic.length === 0 ? (
                <p className="py-6 text-center text-slate-400">Tidak ada PO Late.</p>
              ) : (
                latePic.map((item) => {
                  const cnt = Number(item.total_late || 0);
                  const pct = (cnt / maxPicLate) * 100;
                  return (
                    <div key={item.purchaser} className="grid grid-cols-[120px_1fr_36px] items-center gap-3">
                      <span className="truncate font-medium text-slate-700" title={item.purchaser}>
                        {item.purchaser}
                      </span>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-right font-bold text-slate-800 tabular-nums">{cnt}</span>
                    </div>
                  );
                })
              )}
            </div>
            <p className="mt-4 text-[11px] text-slate-400">
              Jumlah kasus PO Late per PIC dari tabel <code>purchasing_po</code>.
            </p>
          </div>
        </div>

        {/* Row 3: Delivery performance + Kelengkapan dokumen */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Delivery performance</h2>
              <Link
                to="/purchasing-dept/purchasing/data-po"
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                Laporan
              </Link>
            </div>

            <div className="space-y-3 text-xs">
              {deliveryRows.map((row) => {
                const pct = totalPo > 0 ? (row.count / totalPo) * 100 : 0;
                return (
                  <div key={row.label} className="grid grid-cols-[95px_1fr_95px] items-center gap-3">
                    <span className="font-medium text-slate-600">{row.label}</span>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full rounded-full ${row.color}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                    <span className="text-right font-bold text-slate-800 tabular-nums">
                      {row.count.toLocaleString('id-ID')} · {pct.toFixed(1)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Kelengkapan dokumen</h2>
              <span className="text-[11px] text-slate-400">Seluruh record</span>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-[95px_1fr_95px] items-center gap-3">
                <span className="font-medium text-slate-600">Lengkap</span>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-blue-600" style={{ width: `${pctFinish}%` }} />
                </div>
                <span className="text-right font-bold text-slate-800 tabular-nums">
                  {finishDone.toLocaleString('id-ID')} · {pctFinish.toFixed(0)}%
                </span>
              </div>

              <div className="grid grid-cols-[95px_1fr_95px] items-center gap-3">
                <span className="font-medium text-slate-600">Belum Lengkap</span>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-rose-500" style={{ width: `${pctBelum}%` }} />
                </div>
                <span className="text-right font-bold text-slate-800 tabular-nums">
                  {belumFinish.toLocaleString('id-ID')} · {pctBelum.toFixed(0)}%
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Row 4: 3 Bottom Cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">Seleksi vendor</h3>
            <div className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
              {Number(seleksi.total_seleksi || 0).toLocaleString('id-ID')}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Record seleksi &amp; pembanding</div>
            <Link
              to="/purchasing-dept/purchasing/seleksi-vendor"
              className="mt-4 inline-block rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Buka seleksi
            </Link>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">Vendor development</h3>
            <div className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
              {Number(kunjungan.total_kunjungan || 0).toLocaleString('id-ID')}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Kunjungan vendor tercatat</div>
            <Link
              to="/purchasing-dept/vendor-development/kunjungan-vendor"
              className="mt-4 inline-block rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Buka program
            </Link>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">Data reconciliation</h3>
            <div className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
              {Number(po.unlinked_po || 0).toLocaleString('id-ID')}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Record PO perlu verifikasi relasi vendor</div>
            <Link
              to="/purchasing-dept/vendor-management/vendor-directory"
              className="mt-4 inline-block rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Rekonsiliasi
            </Link>
          </div>
        </div>
      </div>
    </PurchasingLayout>
  );
}
