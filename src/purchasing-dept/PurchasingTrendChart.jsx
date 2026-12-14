import { useMemo } from 'react';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  Filler, Tooltip, Legend
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

const SERIES = [
  { key: 'delivery', label: 'Delivery tepat waktu', color: '#f97316', axis: 'yPo' },
  { key: 'dokumen', label: 'Dokumen selesai', color: '#8b5cf6', axis: 'yPo' },
  { key: 'vendor_aktif', label: 'Vendor aktif baru', color: '#0891b2', axis: 'yVendor' },
  { key: 'vendor_dihentikan', label: 'Vendor dihentikan baru', color: '#e11d48', axis: 'yVendor' }
];

const CATEGORY_COLORS = ['#2563eb', '#e11d48', '#16a34a', '#f97316', '#8b5cf6', '#0891b2', '#ca8a04', '#be185d', '#0f766e', '#7c3aed', '#475569', '#65a30d'];

const lineDepth = {
  id: 'lineDepth',
  beforeDatasetDraw(chart, args) {
    const color = chart.data.datasets[args.index].borderColor;
    chart.ctx.save();
    chart.ctx.shadowColor = `${color}66`;
    chart.ctx.shadowBlur = 10;
    chart.ctx.shadowOffsetY = 5;
  },
  afterDatasetDraw(chart) {
    chart.ctx.restore();
  }
};

export default function PurchasingTrendChart({ data, filter, breakdowns = { pajak: [], top: [] } }) {
  const extraSeries = useMemo(() => {
    const make = (rows, prefix, colors, title) => {
      const totals = new Map();
      rows.forEach((row) => totals.set(row.category, (totals.get(row.category) || 0) + Number(row.total || 0)));
      return [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([category], index) => ({ prefix, category, label: `${title} · ${category}`, color: colors[index] }));
    };
    return [...make(breakdowns.pajak || [], 'pajak', ['#2563eb', '#60a5fa', '#93c5fd'], 'PPN'), ...make(breakdowns.top || [], 'top', ['#16a34a', '#4ade80', '#86efac'], 'TOP')];
  }, [breakdowns]);
  const allSeries = [...SERIES, ...extraSeries];
  const hasValues = data.some((row) => allSeries.some(({ key, prefix, category }) => prefix ? Number((breakdowns[prefix] || []).find((item) => item.date === row.date && item.category === category)?.total || 0) > 0 : Number(row[key]) > 0));
  const chartData = useMemo(() => ({
    labels: data.map((row) => row.date),
    datasets: allSeries.map(({ key, label, color, axis, prefix, category }) => ({
      label,
      data: data.map((row) => prefix ? Number((breakdowns[prefix] || []).find((item) => item.date === row.date && item.category === category)?.total || 0) : Number(row[key]) || 0),
      yAxisID: axis || 'yPo',
      borderColor: color,
      backgroundColor: color,
      borderWidth: 3,
      pointRadius: data.length > 20 ? 0 : 2,
      pointHoverRadius: 5,
      pointHitRadius: 12,
      tension: 0.32,
      fill: false
    }))
  }), [data, allSeries, breakdowns]);

  const options = useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'bottom',
        align: 'start',
        labels: { usePointStyle: true, pointStyle: 'line', boxWidth: 24, boxHeight: 8, padding: 18, color: '#334155', font: { size: 11 } }
      },
      tooltip: {
        backgroundColor: '#0f172a',
        padding: 12,
        titleFont: { size: 12 },
        bodyFont: { size: 11 },
        callbacks: {
          title: (items) => items.length ? new Date(`${items[0].label}T12:00:00`).toLocaleDateString('id-ID', filter === 'month'
            ? { day: 'numeric', month: 'long', year: 'numeric' }
            : { month: 'long', year: 'numeric' }) : '',
          label: (item) => ` ${item.dataset.label}: ${item.parsed.y.toLocaleString('id-ID')}`
        }
      }
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: '#64748b',
          maxTicksLimit: 12,
          maxRotation: 0,
          callback(value) {
            const date = this.getLabelForValue(value);
            if (!date) return '';
            const [year, month, day] = date.split('-').map(Number);
            return filter === 'month' ? String(day).padStart(2, '0') :
              new Date(year, month - 1, 1).toLocaleDateString('id-ID', { month: 'short', year: filter === 'all' ? '2-digit' : undefined });
          }
        }
      },
      yPo: {
        type: 'linear', position: 'left', beginAtZero: true,
        title: { display: true, text: 'Jumlah PO', color: '#475569', font: { size: 11 } },
        ticks: { precision: 0, color: '#64748b' },
        grid: { color: '#e8eef5' },
        border: { display: false }
      },
      yVendor: {
        type: 'linear', position: 'right', beginAtZero: true,
        title: { display: true, text: 'Vendor baru', color: '#475569', font: { size: 11 } },
        ticks: { precision: 0, color: '#64748b' },
        grid: { drawOnChartArea: false },
        border: { display: false }
      }
    }
  }), [filter]);

  if (!data.length) return <p className="py-16 text-center text-sm text-slate-500">Belum ada periode yang dapat ditampilkan.</p>;

  return <>
    <div className="relative h-[360px] w-full sm:h-[390px]">
      <Line data={chartData} options={options} plugins={[lineDepth]} />
    </div>
    {!hasValues && <p className="mt-2 text-center text-xs text-slate-500">Tidak ada aktivitas pada periode ini.</p>}
    <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
      Angka per hari atau bulan berdasarkan tanggal PO dan tanggal pendaftaran vendor. Status vendor mengikuti status saat ini. Klik legenda untuk menampilkan atau menyembunyikan garis.
    </p>
  </>;
}

export function PurchasingBreakdownChart({ periods, rows, filter, title, description }) {
  const categories = useMemo(() => {
    const totals = new Map();
    rows.forEach(({ category, total }) => totals.set(category, (totals.get(category) || 0) + Number(total)));
    return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id-ID'));
  }, [rows]);
  const chartData = useMemo(() => {
    const values = new Map(rows.map(({ date, category, total }) => [`${date}\u0000${category}`, Number(total)]));
    return {
      labels: periods.map((period) => period.date),
      datasets: categories.map(([category], index) => ({
        label: category,
        data: periods.map((period) => values.get(`${period.date}\u0000${category}`) || 0),
        borderColor: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
        backgroundColor: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
        borderWidth: 2.5,
        pointRadius: periods.length > 20 ? 0 : 2,
        pointHoverRadius: 5,
        pointHitRadius: 12,
        tension: 0.28
      }))
    };
  }, [periods, rows, categories]);
  const options = useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'nearest', intersect: false },
    plugins: {
      legend: {
        position: 'bottom', align: 'start',
        labels: { usePointStyle: true, pointStyle: 'line', boxWidth: 20, boxHeight: 8, padding: 13, color: '#334155', font: { size: 11 } }
      },
      tooltip: {
        backgroundColor: '#0f172a', padding: 11,
        callbacks: {
          title: (items) => items.length ? new Date(`${items[0].label}T12:00:00`).toLocaleDateString('id-ID', filter === 'month'
            ? { day: 'numeric', month: 'long', year: 'numeric' }
            : { month: 'long', year: 'numeric' }) : '',
          label: (item) => `${item.dataset.label}: ${item.parsed.y.toLocaleString('id-ID')} PO`
        }
      }
    },
    scales: {
      x: {
        grid: { display: false }, border: { display: false },
        ticks: {
          color: '#64748b', maxTicksLimit: 12, maxRotation: 0,
          callback(value) {
            const date = this.getLabelForValue(value);
            if (!date) return '';
            const [year, month, day] = date.split('-').map(Number);
            return filter === 'month' ? String(day).padStart(2, '0') :
              new Date(year, month - 1, 1).toLocaleDateString('id-ID', { month: 'short', year: filter === 'all' ? '2-digit' : undefined });
          }
        }
      },
      y: {
        beginAtZero: true,
        title: { display: true, text: 'Jumlah PO', color: '#475569', font: { size: 11 } },
        ticks: { precision: 0, color: '#64748b' },
        grid: { color: '#e8eef5' }, border: { display: false }
      }
    }
  }), [filter]);

  return <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <h3 className="text-sm font-bold text-slate-900">{title}</h3>
    <p className="mt-1 text-xs text-slate-500">{description}</p>
    {categories.length ? <>
      <div className="mt-4 flex flex-wrap gap-2">
        {categories.map(([category, total], index) => <span key={category} className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] text-slate-700">
          <span style={{ color: CATEGORY_COLORS[index % CATEGORY_COLORS.length] }}>●</span> {category}: <strong>{total.toLocaleString('id-ID')}</strong>
        </span>)}
      </div>
      <div className="mt-4 h-[350px] w-full sm:h-[390px]"><Line data={chartData} options={options} plugins={[lineDepth]} /></div>
      <p className="mt-2 text-[11px] text-slate-500">Klik legenda untuk menampilkan atau menyembunyikan kategori.</p>
    </> : <p className="py-14 text-center text-sm text-slate-500">Tidak ada PO pada periode ini.</p>}
  </section>;
}
