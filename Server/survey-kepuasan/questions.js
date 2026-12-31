// Skema pertanyaan survei kepuasan (mirip Google Form) + validasi jawaban.
export const FACTORS = ['Kinerja dan umur pakai produk','Konsistensi mutu','Dokumen dan sertifikasi','Kecepatan penawaran dan respons','Dukungan teknis','Ketepatan waktu pengiriman','Penanganan keluhan','Harga'];
const TYPES = ['section','scale','desc','nps','choice','text','long'];
const MODES = ['single','multi','dropdown'];
const str = (x, n) => typeof x === 'string' ? x.trim().slice(0, n) : '';

const INDUSTRI = ['Pembangkit listrik','Migas, petrokimia, atau kimia','Pupuk atau semen','Pulp & paper','Tambang, smelter, atau baja','Kelapa sawit atau gula','EPC, kontraktor, atau trader','Lainnya'];
const PERAN = ['Pengguna: maintenance, produksi, atau engineering','Pembelian: procurement atau purchasing','Gudang atau QC','Manajemen','Lainnya'];
// Template V1 lama (daftar aspek) -> pertanyaan bertipe, tata letak mengikuti pratinjau online.
export function legacyQuestions(aspects = []) {
  const five = { type:'scale', min:1, max:5, minLabel:'Sangat tidak puas', maxLabel:'Sangat puas', required:true };
  return [
    { id:'s1', type:'section', title:'Produk yang Anda order', help:'Kinerja dan umur pakai saat beroperasi. N/A bila belum dipasang.' },
    { id:'items', ...five, title:'Kepuasan terhadap produk', perItem:true, tt:true, csi:true },
    { id:'s2', type:'section', title:'Mutu dan layanan', help:'Pengalaman Anda bersama AQPA Indonesia.' },
    ...aspects.map((title, i) => ({ id:'a' + (i + 1), ...five, title, tt:true, csi:true })),
    { id:'s3', type:'section', title:'Penentu memilih pemasok', help:'Pilih maksimal 3' },
    { id:'factors', type:'choice', mode:'multi', max:3, title:'Faktor penentu memilih pemasok', options:FACTORS },
    { id:'s4', type:'section', title:'Penilaian keseluruhan', box:true },
    { id:'overall', ...five, minLabel:'Tidak puas', maxLabel:'Puas', title:'Kepuasan Anda secara keseluruhan' },
    { id:'nps', type:'nps', title:'Seberapa mungkin Anda merekomendasikan AQPA Indonesia?', minLabel:'Tidak mungkin', maxLabel:'Sangat mungkin', required:true },
    { id:'s5', type:'section', title:'Satu hal yang perlu kami perbaiki', help:'Bila ada nilai 1 atau 2, mohon ceritakan kejadiannya.' },
    { id:'comment', type:'long', title:'Hal yang perlu diperbaiki', requiredIfLow:true },
    { id:'s6', type:'section', title:'Tentang Anda', help:'Isi kontak bila bersedia kami hubungi.' },
    { id:'industry', type:'choice', mode:'dropdown', title:'Bidang industri', options:INDUSTRI },
    { id:'role', type:'choice', mode:'dropdown', title:'Peran Anda', options:PERAN },
    { id:'name', type:'text', title:'Nama (opsional)' },
    { id:'contact', type:'text', title:'WhatsApp / email (opsional)' }
  ];
}

// Bersihkan & validasi daftar pertanyaan dari admin. Mengembalikan null bila tidak valid.
export function cleanQuestions(list) {
  if (!Array.isArray(list) || !list.length || list.length > 80) return null;
  const ids = new Set(), out = [];
  for (const q of list) {
    if (!q || !TYPES.includes(q.type) || typeof q.id !== 'string' || !/^[a-z0-9_]{1,24}$/i.test(q.id) || ids.has(q.id)) return null;
    ids.add(q.id);
    const title = str(q.title, 300);
    if (!title) return null;
    const c = { id:q.id, type:q.type, title, help:str(q.help, 400) };
    if (q.type === 'section') c.box = !!q.box;
    else c.required = !!q.required;
    if (q.type === 'scale') {
      const min = Number(q.min), max = Number(q.max);
      if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max > 10 || max - min < 1 || max < 2) return null;
      Object.assign(c, { min, max, minLabel:str(q.minLabel, 60), maxLabel:str(q.maxLabel, 60), tt:!!q.tt, csi:!!q.csi, perItem:!!q.perItem });
    } else if (q.type === 'desc') {
      const options = Array.isArray(q.options) ? q.options.map(o => ({ label:str(o?.label, 120), score:Number(o?.score) })) : [];
      if (options.length < 2 || options.length > 10 || options.some(o => !o.label || !Number.isFinite(o.score) || o.score < 0 || o.score > 100) || new Set(options.map(o => o.label)).size !== options.length) return null;
      Object.assign(c, { options, tt:!!q.tt, csi:!!q.csi, perItem:!!q.perItem });
    } else if (q.type === 'choice') {
      const options = Array.isArray(q.options) ? q.options.map(o => str(o, 120)) : [];
      if (options.length < 2 || options.length > 30 || options.some(o => !o) || new Set(options).size !== options.length || !MODES.includes(q.mode)) return null;
      Object.assign(c, { options, mode:q.mode });
      if (q.mode === 'multi') c.max = Math.min(Math.max(parseInt(q.max, 10) || options.length, 1), options.length);
    } else if (q.type === 'nps') Object.assign(c, { minLabel:str(q.minLabel, 60), maxLabel:str(q.maxLabel, 60) });
    else if (q.type === 'long') c.requiredIfLow = !!q.requiredIfLow;
    out.push(c);
  }
  return out.some(q => q.type !== 'section') ? out : null;
}

// Ambil skor 0–1 dari jawaban satu pertanyaan (null bila TT/kosong).
export function normalized(q, v) {
  if (v == null || v === '' || v === 'TT') return null;
  if (q.type === 'scale') { const n = Number(v); return Number.isFinite(n) ? n / q.max : null; }
  if (q.type === 'desc') {
    const o = q.options.find(o => o.label === v), top = Math.max(...q.options.map(o => o.score));
    return o && top > 0 ? o.score / top : null;
  }
  return null;
}
const LOW = 0.4;

// Validasi jawaban baru; hasilnya {v:2,a:{...}} atau null.
export function validateAnswers(questions, items, answers) {
  const raw = answers && typeof answers === 'object' && answers.a && typeof answers.a === 'object' ? answers.a : null;
  if (!raw) return null;
  const a = {};
  let low = false;
  for (const q of questions) {
    if (q.type === 'section') continue;
    const v = raw[q.id];
    const one = x => {
      if (x === '' || x == null) return !q.required ? '' : null;
      if (x === 'TT') return q.tt ? 'TT' : null;
      if (q.type === 'scale') { const n = Number(x); return Number.isInteger(n) && n >= q.min && n <= q.max ? String(n) : null; }
      if (q.type === 'desc') return q.options.some(o => o.label === x) ? x : null;
      return null;
    };
    if (q.type === 'scale' || q.type === 'desc') {
      if (q.perItem) {
        if (!Array.isArray(v) || v.length !== items.length) return null;
        const list = v.map(one);
        if (list.includes(null)) return null;
        a[q.id] = list;
        if (list.some(x => (normalized(q, x) ?? 1) <= LOW)) low = true;
      } else {
        const x = one(v);
        if (x === null) return null;
        a[q.id] = x;
        if ((normalized(q, x) ?? 1) <= LOW) low = true;
      }
    } else if (q.type === 'nps') {
      if (v === '' || v == null) { if (q.required) return null; a[q.id] = ''; }
      else if (/^(10|[0-9])$/.test(String(v))) a[q.id] = String(v);
      else return null;
    } else if (q.type === 'choice') {
      if (q.mode === 'multi') {
        const list = Array.isArray(v) ? v : [];
        if (list.length > q.max || new Set(list).size !== list.length || !list.every(x => q.options.includes(x)) || (q.required && !list.length)) return null;
        a[q.id] = list;
      } else {
        if (v === '' || v == null) { if (q.required) return null; a[q.id] = ''; }
        else if (q.options.includes(v)) a[q.id] = v;
        else return null;
      }
    } else {
      const text = typeof v === 'string' ? v.trim() : '';
      if (text.length > (q.type === 'long' ? 2000 : 100) || (q.required && !text)) return null;
      a[q.id] = text;
    }
  }
  for (const q of questions) if (q.type === 'long' && q.requiredIfLow && low && !a[q.id]) return null;
  return { v:2, a };
}

// Teks pertanyaan lama yang masih menyebut "TT" ditampilkan sebagai "N/A" (nilai jawabannya tetap 'TT').
const naText = s => (typeof s === 'string' ? s.replace(/\bTT\b/g, 'N/A') : s);
export const withQuestions = f => (f ? { ...f, questions:(f.questions || legacyQuestions(f.aspects)).map(q => ({ ...q, title:naText(q.title), ...(q.help != null && { help:naText(q.help) }) })) } : f);
