import { na, itemName, toMap } from './scoring';

// Form cetak polos (tanpa desain online) dari daftar pertanyaan: dipakai untuk pratinjau, PDF, dan Word.
const MON = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const rangeText = p => {
  const m = /^(\d{4}) T([1-4])$/.exec(p || '');
  if (!m) return p || '';
  const q = m[2] - 1;
  return MON[q * 3] + '–' + MON[q * 3 + 2] + ' ' + m[1];
};
// Jawaban tersimpan (bila form sudah diisi) ikut tercetak di PDF dan Word.
const answerMap = form => { try { return form.answers ? toMap(form.answers) : {}; } catch { return {}; } };
const chosen = (v, field, option, max) => { const x = v[field]; return max ? Array.isArray(x) && x.includes(option) : x === option; };
const cellOn = (v, t, ri, col) => String(t.perItem ? v[t.perItem]?.[ri] : v[t.fields?.[ri]]) === String(col);
const DOT = '.......................................................';
// Urutan pilihan mengalir per kolom (kiri dulu, lalu kanan), sama seperti pratinjau.
const flow = list => { const n = Math.ceil(list.length / 2); return Array.from({ length: n }, (_, r) => [list[r], list[r + n]]); };
const nums = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));

const aspects = [
  'Kesesuaian produk dengan spesifikasi yang dipesan',
  'Konsistensi mutu dari satu pengiriman ke pengiriman berikutnya',
  'Kelengkapan dokumen produk, misalnya datasheet, sertifikat material, atau TKDN',
  'Kecepatan kami mengirim penawaran harga',
  'Kemampuan teknis tim kami dalam merekomendasikan produk yang tepat',
  'Kecepatan tim sales menanggapi pertanyaan atau permintaan',
  'Ketepatan waktu pengiriman dibanding jadwal yang disepakati',
  'Kondisi dan kelengkapan barang saat diterima',
  'Penyelesaian keluhan (pilih N/A bila belum pernah mengajukan keluhan)',
  'Kesesuaian harga dengan manfaat yang diperoleh'
];
const aspectTitles = ['Kesesuaian dengan spesifikasi','Konsistensi mutu antar pengiriman','Kelengkapan dokumen','Kecepatan penawaran harga','Kemampuan teknis merekomendasikan produk','Kecepatan respons tim sales','Ketepatan waktu pengiriman','Kondisi dan kelengkapan barang','Penyelesaian keluhan','Kesesuaian harga dengan manfaat'];

function isStandardSurvey(questions) {
  const fields = questions.filter(q => q.type !== 'section');
  const byId = Object.fromEntries(fields.map(q => [q.id, q]));
  const scale = (q, perItem, tt) => q?.type === 'scale' && q.min === 1 && q.max === 5 && !!q.tt === tt && !!q.perItem === perItem;
  return fields.length === 19 && scale(byId.items,true,true) && scale(byId.overall,false,false)
    && aspectTitles.every((_, i) => scale(byId['a'+(i+1)],false,true))
    && ['industry','role'].every(id => byId[id]?.type === 'choice' && byId[id].mode !== 'multi')
    && byId.factors?.mode === 'multi' && byId.nps?.type === 'nps' && byId.comment?.type === 'long'
    && byId.name?.type === 'text' && byId.contact?.type === 'text';
}

function standardBlocks(form, intro) {
  const questions = Object.fromEntries(form.questions.map(q => [q.id, q]));
  const cols = [...nums(1, 5), 'TT'];
  const period = rangeText(form.period);
  const aspectTable = (name, start, end) => ({
    table: {
      head: ['No.', name], cols,
      rows: aspects.slice(start, end).map((title, i) => {
        const saved = questions['a' + (start+i+1)].title;
        return [String(start+i+5), saved === aspectTitles[start+i] ? title : saved];
      }),
      fields: aspects.slice(start, end).map((_, i) => 'a' + (start + i + 1))
    }
  });
  const prompt = { p: ['Seberapa puas Bapak/Ibu dengan hal berikut?', ''] };
  return [...intro,
    { p: ['Skala penilaian:', ' 1 = sangat tidak puas · 2 = tidak puas · 3 = cukup · 4 = puas · 5 = sangat puas · N/A = tidak tahu atau belum pernah mengalami'], soft: true },
    { h2: 'A. Profil' },
    { p: ['1. Nama perusahaan:', ' ' + form.customer] },
    { p: ['', 'Nama kontak (opsional): '], field: 'name' },
    { p: ['', 'Nomor WhatsApp atau email (opsional): '], field: 'contact' },
    { p: ['2. Bidang industri', ' (pilih satu)'] }, { list: questions.industry.options, field: 'industry' },
    { p: ['3. Peran Bapak/Ibu', ' (pilih satu)'] }, { list: questions.role.options, field: 'role' },
    { h2: 'B. Produk' },
    { p: ['4. Seberapa puas Bapak/Ibu dengan kinerja dan umur pakai produk berikut saat beroperasi?', ' Daftar ini berisi produk yang perusahaan Bapak/Ibu order pada ' + period + '. Pilih N/A bila produk belum dipasang.'] },
    { table: { head: ['Produk'], cols, rows: form.items.map(code => [code === 'NON GTE' ? itemName('GEQ') : code === 'EJR' ? 'Rubber Expansion Joint' : itemName(code)]), perItem: 'items' } },
    prompt, aspectTable('Aspek produk', 0, 3),
    { h2: 'C. Layanan' }, prompt, aspectTable('Aspek layanan', 3, 10),
    { h2: 'D. Penilaian keseluruhan' },
    { p: ['15. Secara keseluruhan, seberapa puas Bapak/Ibu dengan AQPA Indonesia?', ''] },
    { table: { head: [], cols: nums(1, 5), rows: [[]], fields: ['overall'] } },
    { p: ['16. Seberapa besar kemungkinan Bapak/Ibu merekomendasikan AQPA Indonesia kepada rekan atau perusahaan lain?', ' 0 = sangat tidak mungkin, 10 = sangat mungkin'] },
    { table: { head: [], cols: nums(0, 10), rows: [[]], fields: ['nps'] } },
    { p: ['17. Apa yang paling menentukan saat Bapak/Ibu memilih pemasok?', ' (pilih maksimal ' + questions.factors.max + ')'] },
    { list: questions.factors.options, field: 'factors', max: questions.factors.max },
    { p: ['18. Apa satu hal yang paling perlu kami perbaiki?', ' Bila ada nilai 1 atau 2 di atas, mohon ceritakan kejadiannya.'] }, { box: 1, field: 'comment' },
    { p: ['', 'Terima kasih atas waktu dan masukan Bapak/Ibu.'] },
    { sign: [form.sales || 'Tim Sales', 'Sales, AQPA Indonesia'] }
  ];
}

export function paperBlocks(form) {
  const qs = form.questions || [], items = form.items || [];
  const period = rangeText(form.period);
  const scale = qs.find(q => q.type === 'scale');
  const B = [
    { h1: 'Survei Kepuasan Pelanggan' },
    { meta: [['Kepada', form.customer], ['Dari', (form.sales || 'Tim Sales') + ', AQPA Indonesia'], ['Periode', period]] },
    { p: ['', `Mohon waktu sekitar 5 menit untuk menilai produk dan layanan kami selama periode ${period}. Jawaban Bapak/Ibu kami pakai untuk memperbaiki mutu produk dan layanan.`] }
  ];
  if (isStandardSurvey(qs)) {
    B[1].meta[1][1] = (form.sales || 'Tim Sales') + ', Sales, AQPA Indonesia';
    return standardBlocks(form, B);
  }
  if (scale) {
    const parts = [];
    if (scale.minLabel) parts.push(scale.min + ' = ' + scale.minLabel);
    if (scale.maxLabel) parts.push(scale.max + ' = ' + scale.maxLabel);
    if (!parts.length) parts.push('Pilih satu angka pada setiap baris');
    B.push({ p: ['Skala penilaian:', ' ' + parts.join(' · ') + ' · N/A = tidak tahu atau belum pernah mengalami'], soft: 1 });
  }
  const headings = ['A. Profil','B. Produk','C. Layanan','D. Penilaian keseluruhan'];
  const sections = headings.map(() => []);
  let section, defaultGroup = 3;
  for (const q of qs) {
    if (q.type === 'section') {
      section = q;
      defaultGroup = /profil|tentang anda|identitas/i.test(q.title) ? 0 : /layanan/i.test(q.title) ? 2 : /produk/i.test(q.title) ? 1 : 3;
      continue;
    }
    let group = defaultGroup;
    if (['name','contact','role','industry'].includes(q.id)) group = 0;
    else if (q.perItem || /^a[1-3]$/.test(q.id)) group = 1;
    else if (/^a(?:[4-9]|10)$/.test(q.id)) group = 2;
    sections[group].push({question:q,section});
  }
  let n = 1;
  for (const [index, entries] of sections.entries()) {
    B.push({ h2: headings[index] });
    if (index === 0) B.push({p:['1. Nama perusahaan:', ' ' + form.customer]});
    for (let i = 0; i < entries.length; i++) {
    const {question:q,section:head} = entries[i];
    if (head && head !== entries[i-1]?.section && head.title !== headings[index]) B.push({p:[head.title,head.help ? ' '+head.help : '']});
    if (q.type === 'scale' && !q.perItem) {
      const group = [];
      while (i < entries.length) {
        const next = entries[i].question;
        if (entries[i].section !== head || next.type !== 'scale' || next.perItem || next.min !== q.min || next.max !== q.max || !!next.tt !== !!q.tt) break;
        group.push(next);
        i++;
      }
      i--;
      const lo = group[0].min, hi = group[0].max, tt = group.some(g => g.tt);
      B.push({ table: { head: ['No.', 'Pertanyaan'], cols: [...nums(lo, hi), ...(tt ? ['TT'] : [])], fields: group.map(g=>g.id), rows: group.map(g => [String(++n), [g.title,g.help].filter(Boolean).join(' ')]) } });
      continue;
    }
    n += 1;
    const title = n + '. ' + q.title;
    if (q.type === 'scale') {
      B.push({ p: [title, q.help ? ' ' + q.help : ''], keep: 1 });
      B.push({ table: { head: ['Produk'], cols: [...nums(q.min, q.max), ...(q.tt ? ['TT'] : [])], perItem: q.id, rows: items.map(x => [itemName(x)]) } });
    } else if (q.type === 'nps') {
      B.push({ p: [title, ' ' + [q.minLabel && '0 = ' + q.minLabel, q.maxLabel && '10 = ' + q.maxLabel].filter(Boolean).join(', ')], keep: 1 });
      B.push({ table: { head: [], cols: nums(0, 10), fields: [q.id], rows: [[]] } });
    } else if (q.type === 'desc') {
      B.push({ p: [title, q.help ? ' ' + q.help : ' (pilih satu)'], keep: 1 });
      const cols = [...q.options.map(o=>o.label), ...(q.tt ? ['TT'] : [])];
      if (q.perItem) B.push({ table: {head:['Produk'], cols, perItem:q.id, rows:items.map(x=>[itemName(x)])} });
      else B.push({ list:cols, field:q.id });
    } else if (q.type === 'choice') {
      const many = q.mode === 'multi';
      B.push({ p: [title, ' ' + (q.help ? q.help + ' ' : '') + (many ? `(pilih maksimal ${q.max || (q.options || []).length})` : '(pilih satu)')], keep: 1 });
      B.push({ list: q.options || [], field:q.id, max:many ? q.max : undefined });
    } else if (q.type === 'text') {
      B.push({ p: [title, q.help ? ' ' + q.help : ''], keep: 1 });
      B.push({ line: DOT, field:q.id, label:q.title });
    } else if (q.type === 'long') {
      B.push({ p: [title, q.help ? ' ' + q.help : ''], keep: 1 });
      B.push({ box: 1, field:q.id, label:q.title });
    }
    }
  }
  B.push({ p: ['', 'Terima kasih atas waktu dan masukan Bapak/Ibu.'] });
  B.push({ sign: [form.sales || 'Tim Sales', 'AQPA Indonesia'] });
  return B;
}

const Ck = ({ on }) => <i className={'ck' + (on ? ' on' : '')} role="img" aria-label={on ? 'dipilih' : 'tidak dipilih'} />;

export function PaperForm({ form, values = answerMap(form), change }) {
  return <div className="sk-paper">{paperBlocks(form).map((b, i) => {
    if (b.h1) return <h1 key={i}>{b.h1}</h1>;
    if (b.h2) return <h2 key={i}>{b.h2}</h2>;
    if (b.meta) return <div className="meta" key={i}>{b.meta.map(m => [<span key={m[0]}>{m[0]}</span>, <b key={m[0] + 'v'}>{m[1]}</b>])}</div>;
    if (b.sign) return <p key={i} style={{ marginTop: 16 }}>Hormat kami,<br /><b>{b.sign[0]}</b>, {b.sign[1]}</p>;
    if (b.field && b.p) return <p key={i}><label>{b.p[1]}{change ? <input name={b.field} maxLength={100} value={values[b.field] || ''} onChange={e => change(b.field,e.target.value)}/> : values[b.field] || '………………………………'}</label></p>;
    if (b.p) return <p key={i} className={b.soft ? 'soft' : ''}><b>{b.p[0]}</b>{b.p[1]}</p>;
    if (b.field && b.list) return <ul key={i}>{b.list.map(option => {
      const value = values[b.field], selected = b.max ? (value || []).includes(option) : value === option;
      return <li key={option}><label>{change ? <input type={b.max ? 'checkbox' : 'radio'} name={b.field} checked={selected} disabled={b.max && !selected && value.length >= b.max} onChange={() => change(b.field,b.max ? selected ? value.filter(x => x !== option) : [...value,option] : option)} /> : <Ck on={selected} />} {na(option)}{option === 'Lainnya' && !change ? ': ………………' : ''}</label></li>;
    })}</ul>;
    if (b.list) return <ul key={i}>{b.list.map(x => <li key={x}><Ck /> {na(x)}{x === 'Lainnya' ? ': ………………' : ''}</li>)}</ul>;
    if (b.line) return <p key={i}>{change ? <input name={b.field} aria-label={b.label} maxLength={100} value={values[b.field] || ''} onChange={e=>change(b.field,e.target.value)}/> : values[b.field] || b.line}</p>;
    if (b.box) return b.field && change ? <textarea key={i} name={b.field} maxLength={2000} aria-label={b.label || 'Hal yang perlu diperbaiki'} value={values[b.field]} onChange={e=>change(b.field,e.target.value)}/> : <div className="bx" key={i}>{values[b.field]}</div>;
    const t = b.table;
    return <table key={i}><thead><tr>{t.head.map(h => <th key={h} className="l">{h}</th>)}{t.cols.map(c => <th key={c}>{na(c)}</th>)}</tr></thead>
      <tbody>{t.rows.map((r, ri) => {
        const field = t.perItem || t.fields[ri];
        const value = t.perItem ? values[field]?.[ri] : values[field];
        return <tr key={ri}>{r.map((c, ci) => <td key={ci} className="l">{c}</td>)}{t.cols.map(c => <td key={c}>{change ? <input type="radio" name={t.perItem ? field+'-'+ri : field} aria-label={(r.at(-1) || field)+' · '+na(c)} checked={String(value)===c} onChange={()=>change(field,t.perItem ? values[field].map((v,j)=>ri===j?c:v) : c)}/> : <Ck on={String(value)===c} />}</td>)}</tr>;
      })}</tbody></table>;
  })}</div>;
}

const fileName = (form, ext) => ('Survei Kepuasan - ' + (form.customer || 'Customer') + ' - ' + String(form.period || '').replace(' ', '-')).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + '.' + ext;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function wordHtml(form) {
  const V = answerMap(form);
  const td = 'border:1px solid #cfdbd7;padding:4px 6px;';
  const body = paperBlocks(form).map(b => {
    if (b.h1) return `<h1 style="font-size:22pt;color:#17413e;margin:0 0 10pt">${esc(b.h1)}</h1>`;
    if (b.h2) return `<h2 style="font-size:14pt;color:#17413e;margin:16pt 0 6pt">${esc(b.h2)}</h2>`;
    if (b.meta) return `<table style="width:100%;border-collapse:collapse;background:#eaf2ef;margin-bottom:10pt">${b.meta.map(m => `<tr><td style="padding:3px 8px;color:#5a6b68;width:70pt">${esc(m[0])}</td><td style="padding:3px 8px"><b>${esc(m[1])}</b></td></tr>`).join('')}</table>`;
    if (b.sign) return `<p style="margin-top:14pt">Hormat kami,<br><b>${esc(b.sign[0])}</b>, ${esc(b.sign[1])}</p>`;
    if (b.p) return `<p style="margin:0 0 6pt${b.soft ? ';color:#5a6b68' : ''}"><b>${esc(b.p[0])}</b>${esc(b.p[1] + (b.field ? (V[b.field] || DOT) : ''))}</p>`;
    if (b.list) {
      const rows = flow(b.list).map(pair => `<tr>${pair.map(x => `<td style="padding:2px 4px;width:50%;vertical-align:top">${x ? (chosen(V, b.field, x, b.max) ? '&#9745; ' : '&#9744; ') + esc(na(x)) + (x === 'Lainnya' ? ': ................' : '') : ''}</td>`).join('')}</tr>`);
      return `<table style="width:100%;border-collapse:collapse;margin-bottom:8pt">${rows.join('')}</table>`;
    }
    if (b.line) return `<p>${esc(V[b.field] || b.line)}</p>`;
    if (b.box) return `<table style="width:100%;border-collapse:collapse;margin-bottom:8pt"><tr><td style="${td}height:70pt">${esc(V[b.field]) || '&nbsp;'}</td></tr></table>`;
    const t = b.table;
    return `<table style="width:100%;border-collapse:collapse;margin-bottom:10pt"><tr>${t.head.map(h => `<th style="${td}background:#eaf2ef;text-align:left">${esc(h)}</th>`).join('')}${t.cols.map(c => `<th style="${td}background:#eaf2ef;text-align:center">${esc(na(c))}</th>`).join('')}</tr>${t.rows.map((r, ri) => `<tr>${r.map(c => `<td style="${td}">${esc(c)}</td>`).join('')}${t.cols.map(c => `<td style="${td}text-align:center">${cellOn(V, t, ri, c) ? '&#9745;' : '&#9744;'}</td>`).join('')}</tr>`).join('')}</table>`;
  }).join('');
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>Survei Kepuasan Pelanggan</title><!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]--><style>@page{size:A4;margin:2cm}body{font-family:Arial,sans-serif;font-size:10pt;color:#1b2f2e}</style></head><body>${body}</body></html>`;
}

export async function pdf(form) {
  const { jsPDF } = await import('jspdf');
  const { autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }), M = 17, W = 210 - 2 * M;
  const G = [23, 65, 62], INK = [27, 47, 46], MUT = [90, 107, 104], LINE = [207, 219, 215], SOFT = [234, 242, 239];
  const V = answerMap(form);
  let y = 20;
  const safe = s => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7e\xa0-\xff–—•]/g, ' ');
  const need = h => { if (y + h > 280) { doc.addPage(); y = 20; } };
  const para = (bold, rest, soft) => {
    // Teks tebal dan lanjutannya mengalir dalam satu paragraf, seperti di pratinjau.
    const FS = 9.5, LH = 4.5, SP = 0;
    doc.setFontSize(FS);
    const words = [];
    const push = (txt, b) => String(txt || '').split(/\s+/).filter(Boolean).forEach(w => words.push({ w: safe(w), b }));
    push(bold, true); push(rest, false);
    const wid = x => { doc.setFont('helvetica', x.b ? 'bold' : 'normal'); return doc.getTextWidth(x.w); };
    doc.setFont('helvetica', 'normal');
    const space = doc.getTextWidth(' ') + SP;
    const lines = [[]]; let cur = 0;
    for (const x of words) {
      const ww = wid(x);
      if (cur && cur + space + ww > W) { lines.push([]); cur = 0; }
      lines.at(-1).push({ ...x, x: cur ? cur + space : 0 });
      cur = (cur ? cur + space : 0) + ww;
    }
    const h = lines.length * LH + 2;
    need(h + 18);
    for (const ln of lines) {
      for (const x of ln) {
        doc.setFont('helvetica', x.b ? 'bold' : 'normal');
        doc.setTextColor(...(x.b || !soft ? INK : MUT));
        doc.text(x.w, M + x.x, y + 3.4);
      }
      y += LH;
    }
    y += 2;
  };
  const box = (cx, cy, on) => {
    doc.setLineWidth(0.25);
    if (on) {
      doc.setFillColor(...G); doc.setDrawColor(...G); doc.roundedRect(cx - 1.75, cy - 1.75, 3.5, 3.5, 0.7, 0.7, 'FD');
      doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.5); doc.line(cx - 1.1, cy + 0.1, cx - 0.3, cy + 1); doc.line(cx - 0.3, cy + 1, cx + 1.2, cy - 1);
    } else { doc.setDrawColor(124, 143, 139); doc.roundedRect(cx - 1.75, cy - 1.75, 3.5, 3.5, 0.7, 0.7); }
  };
  for (const b of paperBlocks(form)) {
    if (b.h1) { doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(...G); doc.text(b.h1, M, y + 6); y += 12; }
    else if (b.h2) { need(52); y += 3; doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5); doc.setTextColor(...G); doc.text(safe(b.h2), M, y + 4); y += 8; }
    else if (b.meta) {
      const h = b.meta.length * 5.6 + 4;
      doc.setFillColor(...SOFT); doc.roundedRect(M, y, W, h, 2, 2, 'F'); y += 3;
      for (const m of b.meta) { doc.setFontSize(9.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUT); doc.text(safe(m[0]), M + 4, y + 3.4); doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK); doc.text(safe(m[1]), M + 26, y + 3.4, { maxWidth: W - 30 }); y += 5.6; }
      y += 3;
    }
    else if (b.sign) { need(16); para('', 'Hormat kami,'); para(b.sign[0] + ', ' + b.sign[1], ''); }
    else if (b.p) para(b.p[0], b.p[1] + (b.field ? (V[b.field] || DOT) : ''), b.soft);
    else if (b.line) { need(8); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...INK); doc.text(safe(V[b.field] || b.line), M, y + 3.4); y += 8; }
    else if (b.box) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
      const txt = V[b.field] ? doc.splitTextToSize(safe(V[b.field]), W - 6) : [], bh = Math.max(22, txt.length * 4.4 + 6);
      need(bh + 4); doc.setDrawColor(...LINE); doc.setLineWidth(0.25); doc.roundedRect(M, y, W, bh, 1.5, 1.5);
      doc.setTextColor(...INK); txt.forEach((t, k) => doc.text(t, M + 3, y + 5.5 + k * 4.4)); y += bh + 4;
    }
    else if (b.list) {
      doc.setFontSize(9);
      const raw = b.list;
      const lines = b.list.map(x => doc.splitTextToSize(safe(na(x) + (x === 'Lainnya' ? ': ................' : '')), W / 2 - 9));
      const n = Math.ceil(lines.length / 2);
      for (let r = 0; r < n; r++) {
        const h = Math.max(lines[r].length, lines[r + n]?.length || 1) * 4.2 + 1.4;
        need(h);
        [0, 1].forEach(j => { const l = lines[r + j * n]; if (!l) return; const x = M + 1 + j * W / 2; box(x + 2, y + 2.2, chosen(V, b.field, raw[r + j * n], b.max)); doc.setFont('helvetica', 'normal'); doc.setTextColor(...INK); l.forEach((t, k) => doc.text(t, x + 6, y + 3.1 + k * 4.2)); });
        y += h;
      }
      y += 2;
    }
    else {
      const t = b.table, m = t.head.length, cw = m ? 10.5 : Math.floor(W / t.cols.length), cs = {};
      if (m === 2) cs[0] = { cellWidth: 11 };
      t.cols.forEach((_, i) => { cs[m + i] = { cellWidth: cw, halign: 'center' }; });
      need(Math.min(10 + t.rows.length * 8, 90));
      autoTable(doc, {
        startY: y, margin: { left: M, right: M, top: 20, bottom: 18 },
        head: t.head.length || t.cols.length ? [[...t.head, ...t.cols.map(na)].map(safe)] : undefined,
        body: t.rows.map(r => [...r.map(safe), ...t.cols.map(() => '')]),
        theme: 'grid', rowPageBreak: 'avoid', columnStyles: cs,
        styles: { font: 'helvetica', fontSize: 9, textColor: INK, lineColor: LINE, lineWidth: 0.2, cellPadding: 1.7, valign: 'middle', minCellHeight: 7.5 },
        headStyles: { fillColor: SOFT, textColor: INK, fontStyle: 'bold' },
        didParseCell: c => { if (c.section === 'head' && c.column.index >= m) c.cell.styles.halign = 'center'; },
        didDrawCell: c => { if (c.section === 'body' && c.column.index >= m) box(c.cell.x + c.cell.width / 2, c.cell.y + c.cell.height / 2, cellOn(V, t, c.row.index, t.cols[c.column.index - m])); }
      });
      y = doc.lastAutoTable.finalY + 4;
    }
  }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...MUT);
    doc.text('AQPA Indonesia · Survei Kepuasan Pelanggan · Periode ' + rangeText(form.period), M, 12);
    doc.text('Halaman ' + i + ' dari ' + n, 210 - M, 289, { align: 'right' });
  }
  return doc;
}

export async function downloadPaper(type, form) {
  if (type === 'PDF') { (await pdf(form)).save(fileName(form, 'pdf')); return; }
  const url = URL.createObjectURL(new Blob(['\ufeff', wordHtml(form)], { type: 'application/msword' }));
  const a = document.createElement('a');
  a.href = url; a.download = fileName(form, 'doc'); a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
