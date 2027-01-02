import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, Link2, Maximize, Minus, Plus, RefreshCw, Share2, MessageCircle, X, Send } from 'lucide-react';
import { PaperForm, pdf } from './paper';

const STEPS = [50, 75, 100, 125, 150, 200], PAPER = 794, DEFAULT_ZOOM = 130;

// Form cetak dengan zoom. Jumlah halaman diambil dari PDF aslinya.
export function PaperView({ form, id }) {
  const box = useRef(null), [zoom, setZoom] = useState(null), [room, setRoom] = useState(PAPER), [pages, setPages] = useState(0);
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
  const base = Math.min(PAPER, room), fit = Math.min(200, Math.floor(Math.max(base, room - 50) / base * 100)), zoomLevel=zoom??Math.min(DEFAULT_ZOOM,fit);
  const smaller = STEPS.filter(s => s < zoomLevel).at(-1), bigger = STEPS.find(s => s > zoomLevel);
  return <>
    <div className="sk-pvzoom" role="toolbar" aria-label="Ukuran pratinjau">
      <button type="button" onClick={() => setZoom(fit)}><Maximize size={16}/> Fit to screen</button>
      <span className="grp">
        <button type="button" aria-label="Perkecil" disabled={!smaller} onClick={() => setZoom(smaller)}><Minus size={16}/></button>
        <output aria-live="polite">{zoomLevel}%</output>
        <button type="button" aria-label="Perbesar" disabled={!bigger} onClick={() => setZoom(bigger)}><Plus size={16}/></button>
      </span>
      {pages > 0 && <span className="pg" title="Jumlah halaman saat diunduh sebagai PDF">{pages} halaman</span>}
    </div>
    <div className="sk-pvpaper" ref={box}><div style={{ width: base, zoom: zoomLevel / 100 }}><PaperForm form={form}/></div></div>
  </>;
}

// Belum ada tautan: Generate Link. Sudah ada: Bagikan dengan pilihan Copy dan Generate Ulang.
export function ShareButton({ url, busy, copied, onCopy, onWhatsApp, onGenerate }) {
  const [open, setOpen] = useState(false), [whatsapp, setWhatsapp] = useState(false), [phone, setPhone] = useState(''), [phoneError, setPhoneError] = useState(''), root = useRef(null);
  useEffect(() => {
    if (!open) return;
    const out = e => { if (!root.current?.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') { setOpen(false); root.current?.querySelector('button').focus(); } };
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!url) return <button type="button" className="sk-pvshare" disabled={busy} onClick={onGenerate}><Link2 size={17}/> {busy ? 'Memproses…' : 'Generate Link'}</button>;
  const pick = fn => () => { setOpen(false); fn(); };
  const submitWhatsApp = e => { e.preventDefault(); const digits=phone.replace(/\D/g,''); if(digits.length<9||digits.length>15){setPhoneError('Masukkan nomor WhatsApp yang valid (9–15 digit).');return} setPhoneError('');setWhatsapp(false);onWhatsApp?.(phone) };
  return <div className="sk-pvdrop" ref={root}>
    <button type="button" className="sk-pvshare" disabled={busy} aria-expanded={open} onClick={() => setOpen(o => !o)}>{copied ? <Check size={17}/> : <Share2 size={17}/>} <span aria-live="polite">{copied ? 'Link tersalin' : 'Bagikan'}</span><i/><ChevronDown size={16}/></button>
    {open && <div className="sk-pvmenu">
      <button type="button" onClick={pick(onCopy)}><Copy size={16}/> Salin link</button>
      <button type="button" onClick={()=>{setOpen(false);setWhatsapp(true);setPhoneError('')}}><MessageCircle size={16}/> Kirim via WhatsApp</button>
      <button type="button" onClick={pick(onGenerate)}><RefreshCw size={16}/> Generate Ulang</button>
    </div>}
    {whatsapp&&<div className="sk-wa-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setWhatsapp(false)}><form className="sk-wa-dialog" onSubmit={submitWhatsApp}>
      <button type="button" className="sk-wa-close" aria-label="Tutup" onClick={()=>setWhatsapp(false)}><X size={17}/></button>
      <h3><MessageCircle size={19}/> Kirim tautan via WhatsApp</h3>
      <p>Masukkan nomor WhatsApp customer. Chat akan terbuka dengan pesan pengingat dan link survei siap dikirim.</p>
      <label htmlFor="sk-wa-phone">Nomor WhatsApp</label><input id="sk-wa-phone" type="tel" inputMode="tel" autoFocus placeholder="08xxxxxxxxxx atau 62xxxxxxxxxx" value={phone} onChange={e=>{setPhone(e.target.value);setPhoneError('')}}/>
      {phoneError&&<small className="sk-wa-error">{phoneError}</small>}
      <div className="sk-wa-notice">Link berlaku untuk satu responden dan hanya bisa digunakan satu kali, paling lama 1 bulan sejak dibuat.</div>
      <div className="sk-wa-actions"><button type="button" className="sk-btn" onClick={()=>setWhatsapp(false)}>Batal</button><button type="submit" className="sk-btn-primary"><Send size={15}/> Buka WhatsApp</button></div>
    </form></div>}
  </div>;
}
