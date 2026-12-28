import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, ChevronLeft, ExternalLink, FileText, Loader2, Paperclip, Trash2, Upload, X } from 'lucide-react';
import { EVIDENCE_ACCEPT, fetchEvidenceUrl } from '../utils/useEvidence';

function useFileUrl(projectId, id) {
  const [st, setSt] = useState({ url: '', error: '' });
  useEffect(() => {
    let alive = true;
    let made = '';
    fetchEvidenceUrl(projectId, id)
      .then((url) => {
        if (!alive) { URL.revokeObjectURL(url); return; }
        made = url;
        setSt({ url, error: '' });
      })
      .catch((err) => { if (alive) setSt({ url: '', error: err.message }); });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [projectId, id]);
  return st;
}

function EvidenceTile({ dark, projectId, item, canEdit, onOpen, onRemove }) {
  const { url, error } = useFileUrl(projectId, item.id);
  const [busy, setBusy] = useState(false);
  const isPdf = item.mime_type === 'application/pdf';
  const at = new Date(item.created_at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <div className={`rounded-xl border overflow-hidden ${dark ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white'}`}>
      <button
        type="button"
        disabled={!url}
        onClick={() => (isPdf ? window.open(url, '_blank') : onOpen({ url, item }))}
        className={`w-full h-32 flex items-center justify-center cursor-pointer disabled:cursor-default ${dark ? 'bg-slate-950' : 'bg-slate-100'}`}
        aria-label={`Buka ${item.file_name}`}
      >
        {error ? (
          <span className="px-2 text-[11px] text-rose-500">Gagal memuat file</span>
        ) : !url ? (
          <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
        ) : isPdf ? (
          <span className="flex flex-col items-center gap-1.5 text-slate-500">
            <FileText className="w-8 h-8" />
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold">Buka PDF <ExternalLink className="w-3 h-3" /></span>
          </span>
        ) : (
          <img src={url} alt={item.file_name} className="w-full h-full object-cover" />
        )}
      </button>
      <div className="flex items-start justify-between gap-2 p-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold truncate" title={item.file_name}>{item.file_name}</div>
          <div className="text-[10px] text-slate-400 truncate">{item.uploaded_by} · {at}</div>
        </div>
        {canEdit && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (!window.confirm(`Hapus evidence "${item.file_name}"?`)) return;
              setBusy(true);
              await onRemove(item.id);
              setBusy(false);
            }}
            className="p-1 text-rose-500 hover:text-rose-400 disabled:opacity-40 cursor-pointer shrink-0"
            aria-label={`Hapus ${item.file_name}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Tombol evidence untuk satu item progres atau satu pengeluaran.
 * Belum ada file: langsung membuka pemilih file / kamera. Sudah ada: membuka galeri.
 */
export default function EvidenceButton({ dark, evidence, kind, date, refId, refLabel, title, canEdit, compact = false }) {
  const inputRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);
  const [zoom, setZoom] = useState(null);
  const items = evidence.listOf(kind, date, refId);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (zoom) setZoom(null);
      else setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, zoom]);

  if (!canEdit && items.length === 0) {
    return compact ? <span className="text-slate-400">–</span> : null;
  }

  const pick = () => inputRef.current?.click();
  const handleFiles = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    setErrors([]);
    const failed = await evidence.upload({ kind, date, refId, refLabel }, files);
    setBusy(false);
    setErrors(failed);
    if (failed.length) setOpen(true);
  };
  const handleRemove = async (id) => {
    try {
      setErrors([]);
      await evidence.remove(id);
    } catch (err) {
      setErrors([err.message]);
    }
  };
  const close = () => { setOpen(false); setZoom(null); setErrors([]); };

  const has = items.length > 0;
  const Icon = busy ? Loader2 : has ? Paperclip : Camera;
  const tone = has
    ? dark ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-emerald-200 bg-emerald-50 text-emerald-700'
    : dark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50';

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => (has ? setOpen(true) : pick())}
        title={has ? `Lihat ${items.length} evidence` : 'Upload foto atau PDF'}
        className={`inline-flex items-center gap-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60 transition-colors ${compact ? 'px-2 py-1' : 'px-3 py-1.5'} ${tone}`}
      >
        <Icon className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
        {busy ? 'Mengunggah…' : has ? `Evidence (${items.length})` : compact ? 'Upload' : 'Upload evidence'}
      </button>
      {canEdit && <input ref={inputRef} type="file" accept={EVIDENCE_ACCEPT} multiple hidden onChange={handleFiles} />}

      {open && createPortal(
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-3 bg-slate-950/70" onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Evidence"
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border shadow-xl text-left ${dark ? 'bg-[#0b1222] border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'}`}
          >
            <div className={`flex items-start justify-between gap-3 p-4 border-b ${dark ? 'border-slate-800' : 'border-slate-200'}`}>
              <div className="min-w-0">
                <h3 className="font-bold text-sm">{zoom ? zoom.item.file_name : 'Evidence'}</h3>
                <p className="text-xs text-slate-400 truncate">{title}</p>
              </div>
              <button type="button" onClick={close} className="p-1 cursor-pointer" aria-label="Tutup"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3">
              {errors.length > 0 && (
                <div role="alert" className={`rounded-xl border p-3 text-xs space-y-1 ${dark ? 'bg-rose-500/10 border-rose-500/30 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
                  {errors.map((m) => <div key={m}>{m}</div>)}
                </div>
              )}
              {zoom ? (
                <img src={zoom.url} alt={zoom.item.file_name} className="max-h-[65vh] mx-auto rounded-lg" />
              ) : items.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">Belum ada evidence.</p>
              ) : null}
              {/* Tetap terpasang saat zoom, karena object URL dilepas ketika tile dilepas */}
              <div className={zoom ? 'hidden' : 'grid grid-cols-2 sm:grid-cols-3 gap-3'}>
                {items.map((it) => (
                  <EvidenceTile key={it.id} dark={dark} projectId={evidence.projectId} item={it} canEdit={canEdit} onOpen={setZoom} onRemove={handleRemove} />
                ))}
              </div>
            </div>
            <div className={`flex items-center justify-between gap-3 p-4 border-t ${dark ? 'border-slate-800' : 'border-slate-200'}`}>
              {zoom ? (
                <button type="button" onClick={() => setZoom(null)} className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer">
                  <ChevronLeft className="w-3.5 h-3.5" /> Semua evidence
                </button>
              ) : (
                <span className="text-[11px] text-slate-400">JPG, PNG, WEBP, atau PDF · maks. 10 MB</span>
              )}
              {canEdit && !zoom && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={pick}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 ${dark ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950' : 'bg-sky-600 hover:bg-sky-700 text-white'}`}
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  {busy ? 'Mengunggah…' : 'Tambah file'}
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
