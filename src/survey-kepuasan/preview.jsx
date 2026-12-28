import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, Link2, Maximize, Minus, Plus, RefreshCw, Share2 } from 'lucide-react';
import { PaperForm, pdf } from './paper';

const STEPS = [50, 75, 100, 125, 150, 200], PAPER = 794;

// Form cetak dengan zoom. Jumlah halaman diambil dari PDF aslinya.
export function PaperView({ form, id }) {
  const box = useRef(null), [zoom, setZoom] = useState(100), [room, setRoom] = useState(PAPER), [pages, setPages] = useState(0);
  useLayoutEffect(() => {
    const o = new ResizeObserver(([e]) => setRoom(e.contentRect.width));
    o.observe(box.current);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    let live = true;
    pdf(form).then(d => live && setPages(d.getNumberOfPages())).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const base = Math.min(PAPER, room), fit = Math.min(200, Math.floor(room / base * 100));
  const smaller = STEPS.filter(s => s < zoom).at(-1), bigger = STEPS.find(s => s > zoom);
  return <>
    <div className="sk-pvzoom" role="toolbar" aria-label="Ukuran pratinjau">
      <button type="button" onClick={() => setZoom(fit)}><Maximize size={16}/> Fit to screen</button>
      <span className="grp">
        <button type="button" aria-label="Perkecil" disabled={!smaller} onClick={() => setZoom(smaller)}><Minus size={16}/></button>
        <output aria-live="polite">{zoom}%</output>
        <button type="button" aria-label="Perbesar" disabled={!bigger} onClick={() => setZoom(bigger)}><Plus size={16}/></button>
      </span>
      {pages > 0 && <span className="pg" title="Jumlah halaman saat diunduh sebagai PDF">{pages} halaman</span>}
    </div>
    <div className="sk-pvpaper" ref={box}><div style={{ width: base, zoom: zoom / 100 }}><PaperForm form={form}/></div></div>
  </>;
}

// Belum ada tautan: Generate Link. Sudah ada: Bagikan dengan pilihan Copy dan Generate Ulang.
export function ShareButton({ url, busy, copied, onCopy, onGenerate }) {
  const [open, setOpen] = useState(false), root = useRef(null);
  useEffect(() => {
    if (!open) return;
    const out = e => { if (!root.current?.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') { setOpen(false); root.current?.querySelector('button').focus(); } };
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!url) return <button type="button" className="sk-pvshare" disabled={busy} onClick={onGenerate}><Link2 size={17}/> {busy ? 'Memproses…' : 'Generate Link'}</button>;
  const pick = fn => () => { setOpen(false); fn(); };
  return <div className="sk-pvdrop" ref={root}>
    <button type="button" className="sk-pvshare" disabled={busy} aria-expanded={open} onClick={() => setOpen(o => !o)}>{copied ? <Check size={17}/> : <Share2 size={17}/>} <span aria-live="polite">{copied ? 'Link tersalin' : 'Bagikan'}</span><i/><ChevronDown size={16}/></button>
    {open && <div className="sk-pvmenu">
      <button type="button" onClick={pick(onCopy)}><Copy size={16}/> Copy</button>
      <button type="button" onClick={pick(onGenerate)}><RefreshCw size={16}/> Generate Ulang</button>
    </div>}
  </div>;
}
