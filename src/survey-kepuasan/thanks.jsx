import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Image as ImageIcon, MessageCircle } from 'lucide-react';
import html2canvas from 'html2canvas';
import { apiUrl } from '../api';
import { AnswerForm } from './form';
import { toMap, ratings, isRated, periodLabel, npsValue } from './scoring';
import { analyze } from './report';

function averageScore(form) {
  const map = toMap(form.answers);
  const values = (form.questions || []).filter(isRated)
    .flatMap(question => ratings(question, map[question.id], form.items).map(rating => rating.score))
    .filter(value => value != null);
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length * 5 : null;
}

// Kolom kontak bisa berisi email, nomor, atau keduanya. Hanya nomor yang boleh dipakai untuk WhatsApp.
function phoneIn(value) {
  const text = String(value || '').replace(/\S*@\S*/g, ' ');
  return (text.match(/\+?\d[\d\s().-]*\d/g) || []).map(item => item.trim())
    .find(item => { const n = item.replace(/\D/g, '').length; return n >= 9 && n <= 15; }) || '';
}

function respondentPhone(form) {
  const answers = toMap(form.answers);
  const phoneQuestion = (form.questions || []).find(question =>
    /whats\s?app|telepon|handphone|kontak|nomor\s*(hp|ponsel|telepon)|email/i.test(question.title || '')
  );
  return [form.contact, form.whatsapp, form.phone, answers.contact, answers.whatsapp, answers.phone, phoneQuestion && answers[phoneQuestion.id]]
    .flat().map(phoneIn).find(Boolean) || '';
}

export function ThanksCard({ form, onClose, phoneOptions = [] }) {
  const score = averageScore(form);
  // Nilai per bagian untuk satu responden, memakai cara hitung yang sama dengan Ringkasan.
  const rep = analyze([form]);
  const average = list => { const nums = (list || []).map(x => x.v).filter(Number.isFinite); return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null; };
  const recommend = npsValue(form);
  const subScores = [
    ['Product', average(rep.prod), '#0f766e', '#13a89d', 5],
    ['Layanan', average(rep.asp), '#1d4ed8', '#3b82f6', 5],
    ['Kepuasan', rep.tot, '#b45309', '#f59e0b', 5],
    ['Rekomendasi', recommend == null ? null : recommend, '#15803d', '#22c55e', 10],
  ];
  const level = score == null ? 'Belum ada nilai' : ['Tidak puas', 'Kurang puas', 'Cukup', 'Puas', 'Sangat puas'][Math.max(0, Math.min(4, Math.round(score) - 1))];
  const [msg, setMsg] = useState('');
  const [caption, setCaption] = useState('');
  const [captionEdited, setCaptionEdited] = useState(false);
  const savedPhone = respondentPhone(form);
  const hasSavedPhone = savedPhone.length > 0;
  const initialPhoneChoice = hasSavedPhone ? 'respondent' : phoneOptions.length ? `link:${phoneOptions[0].id}` : 'other';
  const [phoneChoice, setPhoneChoice] = useState(initialPhoneChoice);
  const [otherPhone, setOtherPhone] = useState('');
  const [pngData, setPngData] = useState('');
  const [pngBlob, setPngBlob] = useState(null);
  const [pngError, setPngError] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const formRef = useRef(null);
  const period = periodLabel(form.period);
  const baseCaption = `Yth. ${form.customer},\n\nTerima kasih telah meluangkan waktu untuk mengisi Survei Kepuasan Pelanggan kami. Kami merasa terhormat atas kepercayaan dan masukan yang telah Bapak/Ibu berikan.\n\nMasukan tersebut sangat berarti bagi kami. Kami akan terus memperbaiki kualitas produk dan layanan AQPA Indonesia agar dapat memenuhi kebutuhan Bapak/Ibu dengan lebih baik.\n\nSalam hangat,\nAQPA Indonesia`;
  const defaultCaption = imageUrl ? baseCaption + '\n\n' + imageUrl : baseCaption;

  useEffect(() => { if (!captionEdited) setCaption(defaultCaption); }, [defaultCaption, captionEdited]);

  // Link gambar dibuat begitu PNG siap, lalu langsung masuk ke pesan.
  useEffect(() => {
    if (!pngData) return;
    let live = true;
    (async () => {
      try {
        const response = await fetch(apiUrl('survey-kepuasan/forms/' + form.id + '/share'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: pngData, responseId: form.feedbackResponseId || null }),
        });
        const result = await response.json();
        if (!response.ok || !result.path) throw new Error(result.error || 'Link gambar gagal dibuat.');
        if (live) setImageUrl(new URL(apiUrl(result.path), location.href).href);
      } catch (error) {
        if (live) setMsg(error.message || 'Link gambar gagal dibuat.');
      }
    })();
    return () => { live = false; };
  }, [pngData, form.id, form.feedbackResponseId]);

  const png = async () => {
    if (!formRef.current) throw new Error('Pratinjau jawaban belum siap.');
    await document.fonts.ready;
    const element = formRef.current;
    const ready = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const modal = element.closest('.sk-modal');
    element.classList.add('exporting');
    modal?.classList.add('exporting');
    try {
      await ready();
      const qf2 = element.querySelector('.qf2');
      // html2canvas can under-measure the last compact fields by a few pixels,
      // especially when web fonts finish loading during the capture.
      // Ukur sampai elemen terbawah isi form, karena scrollHeight bisa tertahan oleh tinggi layout di layar.
      const top = element.getBoundingClientRect().top;
      // Tinggi = dasar grid form (panel hijau ikut sampai dasar ini), tanpa ruang tambahan di bawah.
      const contentBottom = qf2 ? qf2.getBoundingClientRect().bottom - top : 0;
      const height = Math.ceil(Math.max(contentBottom, qf2?.querySelector('form')?.scrollHeight || 0));
      return await html2canvas(element, {
        scale: 2,
        width: 1180,
        height,
        windowWidth: 1280,
        windowHeight: Math.max(window.innerHeight, height),
        scrollX: 0,
        scrollY: 0,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
      });
    } finally {
      element.classList.remove('exporting');
      modal?.classList.remove('exporting');
      await ready();
    }
  };
  useEffect(() => {
    let live = true;
    const render = async () => {
      try {
        const canvas = await png();
        const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('PNG gagal dibuat.')), 'image/png'));
        if (live) { setPngData(canvas.toDataURL('image/png')); setPngBlob(blob); }
      } catch (error) { if (live) setPngError(error.message || 'PNG gagal dibuat.'); }
    };
    render();
    return () => { live = false; };
  }, [form]);
  const copyImage = async () => {
    try {
      if (!pngBlob) throw new Error('PNG belum siap.');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      setMsg('gambar');
    } catch { setMsg('Browser ini tidak bisa menyalin gambar. Pakai Unduh PNG.'); }
  };
  const save = async () => {
    try {
      if (!pngData) throw new Error('PNG belum siap.');
      const link = document.createElement('a');
      link.href = pngData;
      link.download = 'Jawaban survei ' + form.customer.replace(/[\\/:*?"<>|]/g, ' ') + '.png';
      link.click();
    } catch { setMsg('PNG gagal dibuat. Coba lagi setelah pratinjau jawaban tampil.'); }
  };
  const copyText = async () => {
    try { await navigator.clipboard.writeText(caption); setMsg('teks'); }
    catch { setMsg('Browser ini tidak bisa menyalin teks. Blok caption, lalu tekan Ctrl+C.'); }
  };
  const shareWhatsApp = async () => {
    if (!pngBlob || !imageUrl) { setMsg('PNG dan linknya belum siap. Coba lagi sebentar.'); return; }
    const rawPhone = phoneChoice === 'respondent'
      ? savedPhone
      : phoneChoice.startsWith('link:')
        ? phoneOptions.find(option => String(option.id) === phoneChoice.slice(5))?.phone || ''
        : otherPhone;
    let digits = rawPhone.replace(/\D/g, '');
    if (digits.startsWith('0')) digits = '62' + digits.slice(1);
    if (digits.length < 9 || digits.length > 15) { setMsg('Masukkan nomor WhatsApp yang valid (9–15 digit).'); return; }
    // Buka tab saat masih dalam klik pengguna agar browser tidak memblokir popup.
    const popup = window.open('about:blank', '_blank');
    setMsg('Menyiapkan WhatsApp…');
    try {
      // Link gambar sudah tertulis di pesan; yang dikirim adalah isi pesan apa adanya.
      const message = caption.trim();
      const whatsappUrl = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
      if (popup && !popup.closed) {
        popup.opener = null;
        popup.location.href = whatsappUrl;
      } else {
        window.location.href = whatsappUrl;
      }
      setMsg('WhatsApp dibuka untuk nomor tersebut. Periksa caption dan preview PNG, lalu tekan Kirim.');
    } catch (error) {
      popup?.close();
      setMsg(error?.message || 'Gagal menyiapkan PNG untuk WhatsApp.');
    }
  };

  return <div className="sk-modal" role="dialog" aria-modal="true" aria-label="Kirim feedback" onClick={onClose}>
    <div className="sk-modal-box sk-thx" onClick={event => event.stopPropagation()}>
      <div className="sk-modal-bar"><b>Kirim feedback</b><button type="button" onClick={onClose}>Tutup</button></div>
      <div className="sk-thx-body">
        <div className="sk-thx-form-preview">
          {pngData ? <img src={pngData} alt={'PNG jawaban survei '+form.customer} /> : <div className="sk-thx-png-loading">{pngError || 'Menyiapkan PNG jawaban survei…'}</div>}
        </div>
        <div className="sk-thx-side">
          <div className="sk-thx-subscores">{subScores.map(([label, value, c1, c2, max = 5]) => <div key={label} style={{ '--c1': c1, '--c2': c2 }}><span>{label}</span><b>{value == null ? '–' : value.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}<small> / {max}</small></b></div>)}</div>
          <label>Nomor WhatsApp<select value={phoneChoice} onChange={event => { setPhoneChoice(event.target.value); setMsg(''); }}>
            {hasSavedPhone ? <option value="respondent">Nomor dari jawaban responden ({savedPhone})</option> : <option value="respondent" disabled>Nomor dari jawaban responden tidak tersedia</option>}
            {phoneOptions.map(option => <option key={option.id} value={`link:${option.id}`}>Nomor tersimpan di {option.label} ({option.phone})</option>)}
            <option value="other">Nomor lain</option>
          </select></label>
          {phoneChoice === 'other' && <label>Masukkan nomor WhatsApp<input type="tel" inputMode="tel" placeholder="08xxxxxxxxxx atau 62xxxxxxxxxx" value={otherPhone} onChange={event => { setOtherPhone(event.target.value); setMsg(''); }} /></label>}
          <label>Pesan WhatsApp<textarea rows={6} value={caption} onChange={event => { setCaption(event.target.value); setCaptionEdited(true); setMsg(''); }} /></label>
          <div className="sk-thx-share-note">Tautan gambar sudah ada di pesan. Pilih nomor, periksa pesan, lalu tekan Kirim via WhatsApp.</div>
          <div className="sk-thx-btn">
            <button type="button" className="sk-btn-primary" onClick={copyImage} disabled={!pngBlob}>{msg === 'gambar' ? <><Check size={15} /> Tersalin</> : <><ImageIcon size={15} /> Salin PNG</>}</button>
            <button type="button" onClick={copyText}>{msg === 'teks' ? <><Check size={15} /> Tersalin</> : <><Copy size={15} /> Salin teks</>}</button>
            <button type="button" onClick={save} disabled={!pngData}><Download size={15} /> Unduh PNG</button>
            <button type="button" className="sk-btn-primary" onClick={shareWhatsApp} disabled={!pngBlob || !imageUrl}><MessageCircle size={15} /> Kirim via WhatsApp</button>
          </div>
          <p role="status">{msg === 'gambar' || msg === 'teks' ? 'Tersalin. Tempel (Ctrl+V) di WhatsApp atau email.' : msg}</p>
        </div>
      </div>
    </div>
    <div className="sk-public sk-thx-formshot" ref={formRef} aria-hidden="true">
      {form.questions?.length ? <AnswerForm form={form} customerView preview readOnly /> : <div className="sk-thx-noform">Data pertanyaan untuk jawaban ini belum tersedia.</div>}
    </div>
  </div>;
}
