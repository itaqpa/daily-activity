import { itemName } from './scoring';

// Form cetak polos (tanpa desain online) dari daftar pertanyaan: dipakai untuk pratinjau, PDF, dan Word.
const MON = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const rangeText = p => {
  const m = /^(\d{4}) T([1-4])$/.exec(p || '');
  if (!m) return p || '';
  const q = m[2] - 1;
  return MON[q * 3] + '–' + MON[q * 3 + 2] + ' ' + m[1];
};
const DOT = '.......................................................';
const nums = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));

export function paperBlocks(form) {
  const qs = form.questions || [], items = form.items || [];
  const period = rangeText(form.period);
  const scale = qs.find(q => q.type === 'scale');
  const B = [
    { h1: 'Survei Kepuasan Pelanggan' },
    { meta: [['Kepada', form.customer], ['Dari', (form.sales || 'Tim Sales') + ', AQPA Indonesia'], ['Periode', period]] },
    { p: ['', `Mohon waktu sekitar 5 menit untuk menilai produk dan layanan kami selama periode ${period}. Jawaban Bapak/Ibu kami pakai untuk memperbaiki mutu produk dan layanan.`] }
  ];
  if (scale) {
    const parts = [];
    if (scale.minLabel) parts.push(scale.min + ' = ' + scale.minLabel);
    if (scale.maxLabel) parts.push(scale.max + ' = ' + scale.maxLabel);
    if (!parts.length) parts.push('Pilih satu angka pada setiap baris');
    B.push({ p: ['Skala penilaian:', ' ' + parts.join(' · ') + ' · TT = tidak tahu atau belum pernah mengalami'], soft: 1 });
  }
  let n = 0;
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i];
    if (q.type === 'section') { B.push({ h2: q.title }); continue; }
    if (q.type === 'scale' && !q.perItem) {
      const group = [];
      while (i < qs.length && qs[i].type === 'scale' && !qs[i].perItem) group.push(qs[i++]);
      i--;
      const lo = group[0].min, hi = group[0].max, tt = group.some(g => g.tt);
      B.push({ table: { head: ['No.', 'Pertanyaan'], cols: [...nums(lo, hi), ...(tt ? ['TT'] : [])], rows: group.map(g => [String(++n), g.title]) } });
      continue;
    }
    n += 1;
    const title = n + '. ' + q.title;
    if (q.type === 'scale') {
      B.push({ p: [title, q.help ? ' ' + q.help : ''], keep: 1 });
      B.push({ table: { head: ['Produk'], cols: [...nums(q.min, q.max), ...(q.tt ? ['TT'] : [])], rows: items.map(x => [itemName(x)]) } });
    } else if (q.type === 'nps') {
      B.push({ p: [title, ' ' + [q.minLabel && '0 = ' + q.minLabel, q.maxLabel && '10 = ' + q.maxLabel].filter(Boolean).join(', ')], keep: 1 });
      B.push({ table: { head: [], cols: nums(0, 10), rows: [[]] } });
    } else if (q.type === 'desc') {
      B.push({ p: [title, q.help ? ' ' + q.help : ' (pilih satu)'], keep: 1 });
      B.push({ list: (q.options || []).map(o => o.label) });
    } else if (q.type === 'choice') {
      const many = q.mode === 'multi';
      B.push({ p: [title, ' ' + (q.help ? q.help + ' ' : '') + (many ? `(pilih maksimal ${q.max || (q.options || []).length})` : '(pilih satu)')], keep: 1 });
      B.push({ list: q.options || [] });
    } else if (q.type === 'text') {
      B.push({ p: [title, q.help ? ' ' + q.help : ''], keep: 1 });
      B.push({ line: DOT });
    } else if (q.type === 'long') {
      B.push({ p: [title, q.help ? ' ' + q.help : ''], keep: 1 });
      B.push({ box: 1 });
    }
  }
  B.push({ p: ['', 'Terima kasih atas waktu dan masukan Bapak/Ibu.'] });
  B.push({ sign: [form.sales || 'Tim Sales', 'AQPA Indonesia'] });
  return B;
}

export function PaperForm({ form }) {
  return <div className="sk-paper">{paperBlocks(form).map((b, i) => {
    if (b.h1) return <h1 key={i}>{b.h1}</h1>;
    if (b.h2) return <h2 key={i}>{b.h2}</h2>;
    if (b.meta) return <div className="meta" key={i}>{b.meta.map(m => [<span key={m[0]}>{m[0]}</span>, <b key={m[0] + 'v'}>{m[1]}</b>])}</div>;
    if (b.sign) return <p key={i} style={{ marginTop: 16 }}>Hormat kami,<br /><b>{b.sign[0]}</b>, {b.sign[1]}</p>;
    if (b.p) return <p key={i} className={b.soft ? 'soft' : ''}><b>{b.p[0]}</b>{b.p[1]}</p>;
    if (b.list) return <ul key={i}>{b.list.map(x => <li key={x}>☐ {x}{x === 'Lainnya' ? ': ………………' : ''}</li>)}</ul>;
    if (b.line) return <p key={i}>{b.line}</p>;
    if (b.box) return <div className="bx" key={i} />;
    const t = b.table;
    return <table key={i}><thead><tr>{t.head.map(h => <th key={h} className="l">{h}</th>)}{t.cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{t.rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci} className="l">{c}</td>)}{t.cols.map(c => <td key={c}>☐</td>)}</tr>)}</tbody></table>;
  })}</div>;
}

const fileName = (form, ext) => ('Survei Kepuasan - ' + (form.customer || 'Customer') + ' - ' + String(form.period || '').replace(' ', '-')).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + '.' + ext;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function wordHtml(form) {
  const td = 'border:1px solid #cfdbd7;padding:4px 6px;';
  const body = paperBlocks(form).map(b => {
    if (b.h1) return `<h1 style="font-size:22pt;color:#17413e;margin:0 0 10pt">${esc(b.h1)}</h1>`;
    if (b.h2) return `<h2 style="font-size:14pt;color:#17413e;margin:16pt 0 6pt">${esc(b.h2)}</h2>`;
    if (b.meta) return `<table style="width:100%;border-collapse:collapse;background:#eaf2ef;margin-bottom:10pt">${b.meta.map(m => `<tr><td style="padding:3px 8px;color:#5a6b68;width:70pt">${esc(m[0])}</td><td style="padding:3px 8px"><b>${esc(m[1])}</b></td></tr>`).join('')}</table>`;
    if (b.sign) return `<p style="margin-top:14pt">Hormat kami,<br><b>${esc(b.sign[0])}</b>, ${esc(b.sign[1])}</p>`;
    if (b.p) return `<p style="margin:0 0 6pt${b.soft ? ';color:#5a6b68' : ''}"><b>${esc(b.p[0])}</b>${esc(b.p[1])}</p>`;
    if (b.list) {
      const rows = [];
      for (let i = 0; i < b.list.length; i += 2) rows.push(`<tr>${[0, 1].map(j => { const x = b.list[i + j]; return `<td style="padding:2px 4px;width:50%;vertical-align:top">${x ? '&#9744; ' + esc(x) + (x === 'Lainnya' ? ': ................' : '') : ''}</td>`; }).join('')}</tr>`);
      return `<table style="width:100%;border-collapse:collapse;margin-bottom:8pt">${rows.join('')}</table>`;
    }
    if (b.line) return `<p>${esc(b.line)}</p>`;
    if (b.box) return `<table style="width:100%;border-collapse:collapse;margin-bottom:8pt"><tr><td style="${td}height:70pt">&nbsp;</td></tr></table>`;
    const t = b.table;
    return `<table style="width:100%;border-collapse:collapse;margin-bottom:10pt"><tr>${t.head.map(h => `<th style="${td}background:#eaf2ef;text-align:left">${esc(h)}</th>`).join('')}${t.cols.map(c => `<th style="${td}background:#eaf2ef;text-align:center">${esc(c)}</th>`).join('')}</tr>${t.rows.map(r => `<tr>${r.map(c => `<td style="${td}">${esc(c)}</td>`).join('')}${t.cols.map(() => `<td style="${td}text-align:center">&#9744;</td>`).join('')}</tr>`).join('')}</table>`;
  }).join('');
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>Survei Kepuasan Pelanggan</title><!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]--><style>@page{size:A4;margin:2cm}body{font-family:Arial,sans-serif;font-size:10pt;color:#1b2f2e}</style></head><body>${body}</body></html>`;
}

export async function pdf(form) {
  const { jsPDF } = await import('jspdf');
  const { autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }), M = 17, W = 210 - 2 * M;
  const G = [23, 65, 62], INK = [27, 47, 46], MUT = [90, 107, 104], LINE = [207, 219, 215], SOFT = [234, 242, 239];
  let y = 20;
  const safe = s => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7e\xa0-\xff–—•]/g, ' ');
  const need = h => { if (y + h > 280) { doc.addPage(); y = 20; } };
  const para = (bold, rest, soft) => {
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    const bl = bold ? doc.splitTextToSize(safe(bold), W) : [];
    doc.setFont('helvetica', 'normal');
    const rl = rest ? doc.splitTextToSize(safe(rest.trim()), W) : [];
    const h = (bl.length + rl.length) * 4.5 + 2;
    need(h + 18);
    doc.setTextColor(...INK);
    doc.setFont('helvetica', 'bold');
    bl.forEach(t => { doc.text(t, M, y + 3.4); y += 4.5; });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...(soft ? MUT : INK));
    rl.forEach(t => { doc.text(t, M, y + 3.4); y += 4.5; });
    y += 2;
  };
  const box = (cx, cy) => { doc.setDrawColor(124, 143, 139); doc.setLineWidth(0.25); doc.roundedRect(cx - 1.75, cy - 1.75, 3.5, 3.5, 0.7, 0.7); };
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
    else if (b.p) para(b.p[0], b.p[1], b.soft);
    else if (b.line) { need(8); doc.setFontSize(9.5); doc.setTextColor(...INK); doc.text(b.line, M, y + 3.4); y += 8; }
    else if (b.box) { need(26); doc.setDrawColor(...LINE); doc.setLineWidth(0.25); doc.roundedRect(M, y, W, 22, 1.5, 1.5); y += 26; }
    else if (b.list) {
      doc.setFontSize(9);
      const lines = b.list.map(x => doc.splitTextToSize(safe(x + (x === 'Lainnya' ? ': ................' : '')), W / 2 - 9));
      for (let i = 0; i < lines.length; i += 2) {
        const h = Math.max(lines[i].length, lines[i + 1]?.length || 1) * 4.2 + 1.4;
        need(h);
        [0, 1].forEach(j => { const l = lines[i + j]; if (!l) return; const x = M + 1 + j * W / 2; box(x + 2, y + 2.2); doc.setFont('helvetica', 'normal'); doc.setTextColor(...INK); l.forEach((t, k) => doc.text(t, x + 6, y + 3.1 + k * 4.2)); });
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
        head: t.head.length || t.cols.length ? [[...t.head, ...t.cols].map(safe)] : undefined,
        body: t.rows.map(r => [...r.map(safe), ...t.cols.map(() => '')]),
        theme: 'grid', rowPageBreak: 'avoid', columnStyles: cs,
        styles: { font: 'helvetica', fontSize: 9, textColor: INK, lineColor: LINE, lineWidth: 0.2, cellPadding: 1.7, valign: 'middle', minCellHeight: 7.5 },
        headStyles: { fillColor: SOFT, textColor: INK, fontStyle: 'bold' },
        didParseCell: c => { if (c.section === 'head' && c.column.index >= m) c.cell.styles.halign = 'center'; },
        didDrawCell: c => { if (c.section === 'body' && c.column.index >= m) box(c.cell.x + c.cell.width / 2, c.cell.y + c.cell.height / 2); }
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
