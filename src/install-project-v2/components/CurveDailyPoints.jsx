import { Fragment, useState } from 'react';

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

/**
 * Titik per hari untuk Kurva S (dipasang di dalam <svg>), plus nilai per tanggal saat
 * kursor diarahkan / grafik diketuk. Titik mengecil otomatis kalau jadwalnya panjang.
 */
export default function CurveDailyPoints({ dark, dates, series, xAt, yAt, fmtDate, fmtPct, fontSize = 11 }) {
  const [hi, setHi] = useState(null);
  const n = dates.length;
  if (n < 2) return null;
  const x0 = xAt(0);
  const x1 = xAt(n - 1);
  const gap = (x1 - x0) / (n - 1);
  const top = yAt(1);
  const bottom = yAt(0);
  const r = clamp(gap * 0.3, 0.9, 3.2);
  const ring = dark ? '#0f172a' : '#ffffff';

  const pick = (e) => {
    const m = e.currentTarget.getScreenCTM();
    if (m) setHi(clamp(Math.round(((e.clientX - m.e) / m.a - x0) / gap), 0, n - 1));
  };

  const lh = fontSize + 5;
  const w = fontSize * 11.5;
  const h = lh * (series.length + 1) + 8;
  const idx = hi != null && hi < n ? hi : null;
  const bx = idx == null ? 0 : xAt(idx) + 10 + w > x1 ? xAt(idx) - 10 - w : xAt(idx) + 10;

  return (
    <g>
      {series.map((s) => (
        <g key={s.name} fill={s.color} stroke={ring} strokeWidth={r >= 2 ? 0.8 : 0}>
          {s.points.map((v, i) => (v == null ? null : <circle key={dates[i]} cx={xAt(i)} cy={yAt(v)} r={r} />))}
        </g>
      ))}
      {idx != null && (
        <g pointerEvents="none">
          <line x1={xAt(idx)} x2={xAt(idx)} y1={top} y2={bottom} stroke={dark ? '#94a3b8' : '#64748b'} strokeWidth="1" />
          {series.map((s) => (s.points[idx] == null ? null : (
            <circle key={s.name} cx={xAt(idx)} cy={yAt(s.points[idx])} r={Math.max(4, r + 1)} fill={s.color} stroke={ring} strokeWidth="1.5" />
          )))}
          <rect x={bx} y={top} width={w} height={h} rx="6" fill={dark ? '#0f172a' : '#ffffff'} stroke={dark ? '#334155' : '#cbd5e1'} />
          <text x={bx + 8} y={top + lh} fontSize={fontSize} fontWeight="700" fill={dark ? '#f1f5f9' : '#0f172a'}>{fmtDate(dates[idx])}</text>
          {series.map((s, k) => (
            <Fragment key={s.name}>
              <circle cx={bx + 11} cy={top + lh * (k + 2) - fontSize * 0.35} r="3" fill={s.color} />
              <text x={bx + 19} y={top + lh * (k + 2)} fontSize={fontSize} fill={dark ? '#cbd5e1' : '#475569'}>{s.name}</text>
              <text x={bx + w - 8} y={top + lh * (k + 2)} textAnchor="end" fontSize={fontSize} fontWeight="700" fill={dark ? '#f1f5f9' : '#0f172a'}>
                {s.points[idx] == null ? '–' : fmtPct(s.points[idx])}
              </text>
            </Fragment>
          ))}
        </g>
      )}
      <rect
        x={x0 - gap / 2}
        y={top - 6}
        width={x1 - x0 + gap}
        height={bottom - top + 12}
        fill="transparent"
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setHi(null)}
      />
    </g>
  );
}
