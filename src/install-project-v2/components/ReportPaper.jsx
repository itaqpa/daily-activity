import React, { useEffect, useRef, useState } from 'react';
import { clamp, fmtDate, fmtDay, fmtPct } from '../utils/calc';
import { cellText, isNumFmt } from '../utils/reportModels';
import { LOGO } from '../utils/exportEngine';

/*
 * Pratinjau laporan 1:1 dengan HTML referensi (renderModel + CSS .paper).
 * Kertas selalu putih (tidak ikut tema gelap) supaya sama dengan PDF.
 */
const CSS = `
.rp-paper{width:100%;max-width:297mm;margin:0 auto;position:relative;isolation:isolate;background:#fff;color:#172029;border:1px solid #d6dde3;border-radius:4px;
 padding:clamp(16px,3vw,36px);box-shadow:0 2px 12px rgba(0,0,0,.06);font:16px/1.5 'Barlow',system-ui,-apple-system,'Segoe UI',sans-serif;font-variant-numeric:tabular-nums}
.rp-paper.land{max-width:340mm}
.rp-paper::before{content:"";position:absolute;inset:0;background:var(--wm) center 40%/min(60%,460px) no-repeat;opacity:.06;pointer-events:none;z-index:-1}
.rp-paper *{box-sizing:border-box;min-width:0}
.rp-paper h2,.rp-paper h3{font-family:'Barlow Semi Condensed','Arial Narrow',Arial,sans-serif;margin:0;line-height:1.1}
.rp-paper h2{font-size:22px;font-weight:700;margin:2px 0}
.rp-paper h3{margin:18px 0 8px;font-size:17px;font-weight:600;color:#164a6e}
.rp-paper .kop{display:flex;gap:16px;align-items:center;border-bottom:2px solid #164a6e;padding-bottom:12px;margin-bottom:8px}
.rp-paper .kop img{width:64px;height:64px;flex:none}
.rp-paper .small{font-size:13px}.rp-paper .note{color:#566572;font-size:14px}
.rp-paper .tb{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));border:1.5px solid #172029;margin:10px 0 16px}
.rp-paper .tb div{padding:6px 10px;border:.5px solid #9aa7b2;font-size:14px}
.rp-paper .tb span{display:block;font-size:12px;color:#566572}
.rp-paper .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:10px;margin:10px 0}
.rp-paper .kpi{border:1px solid #d6dde3;border-radius:10px;padding:12px 14px;background:#fff}
.rp-paper .kpi .l,.rp-paper .kpi .s{font-size:13px;color:#566572}
.rp-paper .kpi .v{font-family:'Barlow Semi Condensed','Arial Narrow',Arial,sans-serif;font-size:clamp(16px,1.5vw,21px);font-weight:700;line-height:1.15;overflow-wrap:anywhere}
.rp-paper .kpi.good .v{color:#164a6e}.rp-paper .kpi.badv .v{color:#b42318}
.rp-paper .scroll{overflow-x:auto}
.rp-paper table{border-collapse:collapse;width:100%;font-size:14px}
.rp-paper th,.rp-paper td{padding:8px 10px;border-bottom:1px solid #d6dde3;text-align:left;vertical-align:middle}
.rp-paper th{font-size:13px;color:#3c4a56;font-weight:600;background:#eaeff3;white-space:normal;vertical-align:bottom}
.rp-paper td.n,.rp-paper th.n{text-align:right;white-space:nowrap}
.rp-paper tr.tot td{font-weight:700;background:#eaeff3}
.rp-paper .sign{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:16px;margin-top:24px}
.rp-paper .sign div{border:1px solid #d6dde3;padding:10px;text-align:center;font-size:14px;min-height:110px;display:flex;flex-direction:column;justify-content:space-between}
.rp-paper .fig{position:relative;min-height:320px;outline:none}
.rp-paper .fig>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.rp-paper .tip{position:absolute;pointer-events:none;background:#fff;border:1px solid #d6dde3;border-radius:8px;padding:8px 10px;font-size:14px;box-shadow:0 6px 20px rgba(0,0,0,.14);min-width:150px;z-index:2}
.rp-paper .tip .d{color:#566572;font-size:13px;margin-bottom:4px}
.rp-paper .tip .r{display:flex;align-items:center;gap:8px;justify-content:space-between}
.rp-paper .tip .r span{display:flex;align-items:center;gap:6px;color:#566572}
.rp-paper .tip .r i{display:inline-block;width:14px;height:3px;border-radius:2px}
.rp-paper .legend{display:flex;gap:16px;flex-wrap:wrap;font-size:14px;color:#566572;margin-top:8px}
.rp-paper .legend i{display:inline-block;width:18px;height:3px;border-radius:2px;vertical-align:middle;margin-right:6px}
.rp-paper .legend i.dash{background:repeating-linear-gradient(90deg,currentColor 0 5px,transparent 5px 8px)!important}
@media(max-width:760px){
 .rp-paper .stack-sm thead{display:none}
 .rp-paper .stack-sm tr{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;padding:10px 0;border-bottom:1px solid #d6dde3}
 .rp-paper .stack-sm td{border:0;padding:2px 0}
 .rp-paper .stack-sm td::before{content:attr(data-l);display:block;font-size:12px;color:#566572}
 .rp-paper table{font-size:14px}
}`;

function SCurveFig({ spec }) {
  const ref = useRef(null);
  const [size, setSize] = useState({ w: 640, h: 320 });
  const [hi, setHi] = useState(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const upd = () => setSize({ w: el.clientWidth || 640, h: el.clientHeight || 320 });
    upd();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w: W, h: H } = size;
  const small = W < 520;
  const L = 42, R = small ? 12 : 44, T = 12, B = 26;
  const n = spec.dates.length;
  const MX = spec.max || 1;
  const X = (i) => L + (n <= 1 ? (W - L - R) / 2 : ((W - L - R) * i) / (n - 1));
  const Y = (v) => T + (H - T - B) * (1 - clamp(v / MX, 0, 1));

  const pick = (clientX) => {
    if (!n) return;
    const r = ref.current.getBoundingClientRect();
    setHi(clamp(Math.round((clientX - r.left - L) / ((W - L - R) / Math.max(1, n - 1))), 0, n - 1));
  };

  let body;
  if (!n) {
    body = <text x={W / 2} y={H / 2} textAnchor="middle" fill="#566572" fontSize="14">Belum ada jadwal – isi Plan Awal</text>;
  } else {
    const tk = Math.max(2, Math.floor((W - L - R) / (small ? 80 : 96)));
    const step = Math.max(1, Math.ceil(n / tk));
    const ticks = [];
    for (let i = 0; i < n; i += step) ticks.push(i);
    const mi = spec.marker ? spec.dates.indexOf(spec.marker) : -1;
    body = (
      <>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => f * MX).map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="#d6dde3" strokeWidth="1" />
            <text x={L - 6} y={Y(v) + 4} textAnchor="end" fontSize="12" fill="#566572">{Math.round(v * 100)}%</text>
          </g>
        ))}
        {ticks.map((i) => (
          <text key={i} x={X(i)} y={H - 6} textAnchor="middle" fontSize="12" fill="#566572">{fmtDate(spec.dates[i]).replace(/ \d{4}$/, '')}</text>
        ))}
        {mi >= 0 && (
          <g>
            <line x1={X(mi)} x2={X(mi)} y1={T} y2={H - B} stroke="#566572" strokeDasharray="3 3" />
            <text x={Math.min(X(mi) + 4, W - R - 60)} y={T + 12} fontSize="12" fill="#566572">{spec.markerLabel || ''}</text>
          </g>
        )}
        {spec.series.map((s, si) => {
          let d = '', open = false, li = -1;
          s.points.forEach((v, i) => {
            if (v == null) { open = false; return; }
            d += `${open ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`;
            open = true;
            li = i;
          });
          const showEnd = li >= 0 && !small && (s.bold || spec.series.length === 1);
          return (
            <g key={si}>
              <path d={d} fill="none" stroke={s.hex} strokeWidth={s.bold ? 2.6 : 2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dash ? '6 4' : undefined} />
              {s.points.map((v, i) => (v == null ? null : <circle key={i} cx={X(i)} cy={Y(v)} r={clamp(((W - L - R) / Math.max(1, n - 1)) * 0.3, 0.9, 3)} fill={s.hex} />))}
              {showEnd && (
                <>
                  <circle cx={X(li)} cy={Y(s.points[li])} r="4.5" fill={s.hex} stroke="#fff" strokeWidth="2" />
                  <text x={X(li) + 8} y={Y(s.points[li]) + 4} fontSize="13" fontWeight="700" fill="#172029">{fmtPct(s.points[li])}</text>
                </>
              )}
            </g>
          );
        })}
        {hi != null && <line x1={X(hi)} x2={X(hi)} y1={T} y2={H - B} stroke="#172029" strokeWidth="1" opacity=".35" />}
      </>
    );
  }

  const tipX = hi != null ? X(hi) : 0;
  return (
    <>
      <div
        ref={ref}
        className="fig"
        tabIndex={0}
        role="img"
        aria-label="Kurva S rencana dan aktual"
        onPointerMove={(e) => pick(e.clientX)}
        onPointerLeave={() => setHi(null)}
        onBlur={() => setHi(null)}
        onFocus={() => setHi(n ? n - 1 : null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            setHi((h) => clamp((h ?? 0) + (e.key === 'ArrowLeft' ? -1 : 1), 0, n - 1));
          }
        }}
      >
        <svg viewBox={`0 0 ${W} ${H}`}>{body}</svg>
        {hi != null && n > 0 && (
          <div className="tip" style={tipX > W * 0.6 ? { right: W - tipX + 12, top: 12 } : { left: tipX + 12, top: 12 }}>
            <div className="d">{fmtDay(spec.dates[hi])}</div>
            {spec.series.map((s, si) => (
              <div className="r" key={si}>
                <span><i style={{ background: s.hex }} />{s.name}</span>
                <b>{s.points[hi] == null ? '–' : fmtPct(s.points[hi])}</b>
              </div>
            ))}
          </div>
        )}
      </div>
      {spec.series.length > 1 && (
        <div className="legend">
          {spec.series.map((s, si) => (
            <span key={si}><i className={s.dash ? 'dash' : ''} style={{ background: s.hex, color: s.hex }} />{s.name}</span>
          ))}
        </div>
      )}
    </>
  );
}

function Block({ x }) {
  if (x.t === 'h') return <h3>{x.text}</h3>;
  if (x.t === 'p') return <p className={x.ink ? '' : 'note'} style={{ margin: '6px 0' }}>{x.text}</p>;
  if (x.t === 'kv') {
    return (
      <div className="tb" style={x.cols === 1 ? { gridTemplateColumns: '1fr' } : undefined}>
        {x.rows.map(([k, v], i) => (
          <div key={i}><span>{k}</span><b>{cellText(v, x.fmt)}</b></div>
        ))}
      </div>
    );
  }
  if (x.t === 'kpi') {
    return (
      <div className="kpis">
        {x.items.map((it, i) => (
          <div key={i} className={`kpi ${it.tone === 'ok' ? 'good' : it.tone === 'bad' ? 'badv' : ''}`}>
            <div className="l">{it.l}</div>
            <div className="v">{it.v}</div>
            {it.s && <div className="s">{it.s}</div>}
          </div>
        ))}
      </div>
    );
  }
  if (x.t === 'table') {
    const F = x.fmt || [];
    return (
      <div className="scroll">
        <table className="stack-sm">
          <thead>
            <tr>{x.head.map((h, i) => <th key={i} className={isNumFmt(F[i]) ? 'n' : ''}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {x.rows.length ? x.rows.map((r, ri) => (
              <tr key={ri} className={(x.tot || []).includes(ri) ? 'tot' : ''}>
                {r.map((v, i) => (
                  <td key={i} className={isNumFmt(F[i]) ? 'n' : ''} data-l={x.head[i]}>{cellText(v, F[i])}</td>
                ))}
              </tr>
            )) : (
              <tr><td colSpan={x.head.length} className="note">{x.empty || 'Tidak ada data.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }
  if (x.t === 'chart') {
    return (
      <>
        {x.title && <h3>{x.title}</h3>}
        <SCurveFig spec={{ max: x.max, dates: x.dates, series: x.series, marker: x.marker, markerLabel: x.markerLabel }} />
      </>
    );
  }
  if (x.t === 'sign') {
    return (
      <div className="sign">
        {x.items.map((it, i) => (
          <div key={i}><b>{it.role}</b><span>{it.name || '(…………………………)'}</span></div>
        ))}
      </div>
    );
  }
  return null;
}

export default function ReportPaper({ model, photos = [] }) {
  if (!model) return null;
  return (
    <>
      <style>{CSS}</style>
      <div className={`rp-paper ${model.orientation === 'landscape' ? 'land' : ''}`} style={{ '--wm': `url(${LOGO.png})` }}>
        <div className="kop">
          <img src={LOGO.png} alt="Logo AQPA Indonesia" />
          <div>
            <div className="small" style={{ color: '#0380ff', fontWeight: 700, letterSpacing: '.04em' }}>AQPA INDONESIA</div>
            <h2>{model.title}</h2>
            {model.subtitle && <div className="note small">{model.subtitle}</div>}
          </div>
        </div>
        {(model.sheets || []).map((sh, si) => (
          <React.Fragment key={si}>
            {(sh.blocks || []).map((b, bi) => <Block key={bi} x={b} />)}
          </React.Fragment>
        ))}
      </div>
      {photos.length > 0 && Array.from({ length: Math.ceil(photos.length / 6) }, (_, page) => (
        <div key={`photo-page-${page}`} className="rp-paper rp-photo-page" style={{ '--wm': `url(${LOGO.png})` }}>
          <div className="kop"><img src={LOGO.png} alt="Logo AQPA Indonesia" /><div><div className="small" style={{ color: '#0380ff', fontWeight: 700 }}>AQPA INDONESIA</div><h2>Lampiran Foto</h2><div className="note small">{model.title} · Halaman {page + 1}</div></div></div>
          <div className="rp-photo-grid">
            {photos.slice(page * 6, page * 6 + 6).map((photo, index) => <figure key={`${page}-${index}`}><img src={`data:image/jpeg;base64,${photo.data}`} alt={photo.caption || 'Foto evidence'} /><figcaption>{photo.caption || 'Foto evidence'}</figcaption></figure>)}
          </div>
        </div>
      ))}
      <style>{`.rp-photo-page{break-before:page;page-break-before:always;min-height:270mm}.rp-photo-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(3,1fr);gap:12px;height:220mm}.rp-photo-grid figure{margin:0;border:1px solid #9aa7b2;padding:7px;display:flex;flex-direction:column;min-height:0}.rp-photo-grid img{width:100%;height:calc(100% - 28px);object-fit:contain;background:#f3f6f8}.rp-photo-grid figcaption{font-size:12px;color:#566572;padding-top:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}@media print{.rp-photo-page{border:0;border-radius:0;box-shadow:none}}`}</style>
    </>
  );
}
