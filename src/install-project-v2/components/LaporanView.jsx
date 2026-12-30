import React, { useState, useMemo, useEffect } from 'react';
import { FileText, FileSpreadsheet, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  todayStr,
  isDate,
  addDays,
  weekStart,
  monthOf,
  monthStart,
  monthEnd,
  minD,
  maxD,
  fmtDate,
  fmtMonth,
  fmtRange,
  dataDates,
  weekNo
} from '../utils/calc';
import {
  AUD,
  dailyModel,
  weeklyModel,
  monthlyModel,
  finalModel,
  costCompareModel,
  exportModelToXlsx,
  exportModelToPdf
} from '../utils/reportModels';
import ReportPaper from './ReportPaper';
import { fetchEvidenceUrl } from '../utils/useEvidence';

export default function LaporanView({ project, days, master, evidence, initialType = 'daily', initialDate = '' }) {
  const [photos, setPhotos] = useState([]);
  useEffect(() => {
    let alive = true;
    const rows = (evidence?.items || []).filter((x) => String(x.mime_type || '').startsWith('image/'));
    Promise.all(rows.map(async (item) => {
      const url = await fetchEvidenceUrl(project.id, item.id);
      try {
        const blob = await fetch(url).then((r) => r.blob());
        const bitmap = await createImageBitmap(blob);
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        return { data: canvas.toDataURL('image/jpeg', 0.82).split(',')[1], width: canvas.width, height: canvas.height, caption: `${item.date || ''} · ${item.file_name || 'Foto'}` };
      } finally { URL.revokeObjectURL(url); }
    })).then((result) => { if (alive) setPhotos(result); }).catch((err) => console.error('Gagal memuat foto laporan:', err));
    return () => { alive = false; };
  }, [project?.id, evidence?.items]);
  const dd = useMemo(() => dataDates(days), [days]);
  const defaultDate = useMemo(() => {
    if (isDate(initialDate)) return initialDate;
    return minD(todayStr(), maxD(dd.slice(-1)[0] || '', project?.reg?.estStart || '')) || todayStr();
  }, [initialDate, dd, project]);

  const [type, setType] = useState(initialType);
  const [aud, setAud] = useState('internal');
  const [date, setDate] = useState(defaultDate);

  const model = useMemo(() => {
    if (!project) return null;
    const effectiveType = type === 'biaya' && aud === 'customer' ? 'daily' : type;
    if (effectiveType === 'biaya') return costCompareModel(project, days, date, master);
    if (effectiveType === 'daily') return dailyModel(project, days, date, aud, master);
    if (effectiveType === 'weekly') return weeklyModel(project, days, weekStart(date), aud, master);
    if (effectiveType === 'monthly') return monthlyModel(project, days, monthOf(date), aud, master);
    return finalModel(project, days, aud, master);
  }, [project, days, type, aud, date, master]);

  if (!project || !model) return null;

  const types = [
    ['daily', 'Harian'],
    ['weekly', 'Mingguan'],
    ['monthly', 'Bulanan'],
    ['final', 'Akhir project'],
    ...(aud === 'internal' ? [['biaya', 'Biaya rencana vs aktual']] : [])
  ];

  const recentDays = dd.slice(-10).reverse();

  return (
    <div className="stack" style={{ width: '100%', maxWidth: '297mm', margin: '0 auto' }}>
      {/* Toolbar: judul + aksi + filter dalam satu kartu */}
      <div className="panel">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, paddingBottom: 12, marginBottom: 12, borderBottom: '1px solid var(--border2, #d6dde3)' }}>
        <div style={{ flex: '1 1 320px' }}>
          <h1 style={{ margin: 0 }}>Laporan</h1>
          <p className="note" style={{ margin: '4px 0 0' }}>
            Versi <b>Internal</b> untuk GM/manajemen (lengkap). Versi <b>Customer</b> tanpa team &amp; kehadiran manpower dan tanpa biaya. Pratinjau sama dengan isi PDF &amp; Excel.
          </p>
        </div>
        <div className="row" style={{ flexWrap: 'nowrap', flex: 'none' }}>
          <div className="seg" role="group" aria-label="Versi laporan">
            {Object.entries(AUD).map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setAud(k);
                  if (k === 'customer' && type === 'biaya') setType('daily');
                }}
                className={aud === k ? 'on' : ''}
              >
                {l}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => exportModelToPdf({ ...model, photos })}
            className="btn pri"
          >
            <FileText className="w-3.5 h-3.5" /> Save PDF
          </button>
          <button
            type="button"
            onClick={() => exportModelToXlsx(model)}
            className="btn"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel
          </button>
        </div>
      </div>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="seg" role="group" aria-label="Jenis laporan">
            {types.map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setType(k)}
                className={type === k ? 'on' : ''}
              >
                {l}
              </button>
            ))}
          </div>

          <div className="row">
            {(type === 'daily' || type === 'biaya') && (
              <>
                <button type="button" onClick={() => setDate(addDays(date, -1))} className="btn sm" aria-label="Sebelumnya">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => isDate(e.target.value) && setDate(e.target.value)}
                  style={{ width: 'auto' }}
                />
                <button type="button" onClick={() => setDate(addDays(date, 1))} className="btn sm" aria-label="Berikutnya">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
            {type === 'weekly' && (() => {
              const ws = weekStart(date);
              return (
                <>
                  <button type="button" onClick={() => setDate(addDays(date, -7))} className="btn sm" aria-label="Minggu sebelumnya">
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span style={{ fontFamily: 'var(--f-mono)', fontSize: 13 }}>
                    <b>Minggu ke-{weekNo(project, ws)}</b> · {fmtRange(ws, addDays(ws, 6))}
                  </span>
                  <button type="button" onClick={() => setDate(addDays(date, 7))} className="btn sm" aria-label="Minggu berikutnya">
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              );
            })()}
            {type === 'monthly' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const m = monthOf(date);
                    setDate(monthStart(monthOf(addDays(monthStart(m), -1))));
                  }}
                  className="btn sm"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <b style={{ fontFamily: 'var(--f-mono)', fontSize: 13 }}>{fmtMonth(monthOf(date))}</b>
                <button
                  type="button"
                  onClick={() => {
                    const m = monthOf(date);
                    setDate(monthStart(monthOf(addDays(monthEnd(m), 1))));
                  }}
                  className="btn sm"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
            {type === 'final' && (
              <span className="note">
                {project.status === 'closed' ? `Project ditutup ${fmtDate(project.closedAt)}` : 'Project belum ditutup – laporan bertanda draft'}
              </span>
            )}
          </div>
        </div>

        {type === 'daily' && recentDays.length > 0 && (
          <div className="chips" style={{ marginTop: 12 }}>
            {recentDays.map((x) => (
              <button
                key={x}
                type="button"
                onClick={() => setDate(x)}
                className={`chip ${x === date ? 'on' : ''}`}
              >
                {fmtDate(x)}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Pratinjau 1:1 dengan PDF & Excel */}
      <ReportPaper model={model} photos={photos} />
    </div>
  );
}
