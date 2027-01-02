export const LOW = 0.4;
// Pilihan "tidak tahu" tampil sebagai N/A; nilai yang tersimpan tetap 'TT' supaya jawaban lama terbaca.
export const na = v => (v === 'TT' ? 'N/A' : v);
const avg = values => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

// Jawaban lama (V1) maupun baru ({v:2,a}) dijadikan peta {idPertanyaan: nilai}.
export function toMap(answers) {
  if (!answers) return {};
  if (answers.v === 2) return answers.a || {};
  const map = { items: answers.items, overall: answers.overall, nps: answers.nps, factors: answers.factors, comment: answers.comment, industry: answers.industry, role: answers.role, name: answers.name, contact: answers.contact };
  (answers.aspects || []).forEach((v, i) => { map['a' + (i + 1)] = v; });
  return map;
}
// Skor 0–1 (null untuk TT/kosong).
export function normalized(q, v) {
  if (v == null || v === '' || v === 'TT') return null;
  if (q.type === 'scale') { const n = Number(v); return Number.isFinite(n) && q.max ? n / q.max : null; }
  if (q.type === 'desc') {
    const o = (q.options || []).find(o => o.label === v), top = Math.max(...(q.options || []).map(o => o.score));
    return o && top > 0 ? o.score / top : null;
  }
  return null;
}
export const isRated = q => q.type === 'scale' || q.type === 'desc';
const list = v => Array.isArray(v) ? v : [v];
// Nilai (0–1) tiap jawaban bernilai suatu pertanyaan, berikut label itemnya.
export function ratings(q, v, items = []) {
  return q.perItem
    ? list(v ?? []).map((x, i) => ({ label: q.title + ' – ' + (items[i] ?? 'Item ' + (i + 1)), raw: x, score: normalized(q, x) }))
    : [{ label: q.title, raw: v, score: normalized(q, v) }];
}
// CSI (%) satu form: hanya dari pertanyaan kepuasan keseluruhan (bukan nilai produk/aspek CSI).
export function csi(f) {
  const map = toMap(f.answers), parts = [];
  for (const q of f.questions || []) {
    if (!isRated(q) || q.csi || q.perItem) continue;
    const mean = avg(ratings(q, map[q.id], f.items).map(r => r.score).filter(x => x !== null));
    if (mean !== null) parts.push(mean);
  }
  const score = avg(parts);
  return score === null ? null : score * 100;
}
export function npsValue(f) {
  const q = (f.questions || []).find(q => q.type === 'nps');
  const v = q && toMap(f.answers)[q.id];
  return v === '' || v == null ? null : Number(v);
}
export const periodLabel = period => {
  const m = /^(\d{4}) T([1-4])$/.exec(period || '');
  if (!m) return period || '';
  const names = ['Januari', 'Maret', 'April', 'Juni', 'Juli', 'September', 'Oktober', 'Desember'];
  const q = Number(m[2]) - 1;
  return names[q * 2] + ' - ' + names[q * 2 + 1] + ' ' + m[1];
};

export const PRODUCT_NAMES={EJM:'Expansion Joint Metal',EJF:'Expansion Joint Fabric',EJR:'Expansion Joint Rubber',SWG:'Spiral Wound Gasket',DFG:'Die Formed Graphite',DFR:'Die Formed Ring',RTI:'Removable Thermal Insulation',GPP:'Gland Packing',GRP:'Graphite Ring / Packing',NMG:'Non-Metallic Gasket (Sheet Gasket)',GMG:'Grooved Metal Gasket (Kammprofile)',GMGNC:'Grooved Metal Non-Circular',OTR:'Produk Lainnya',GTN:'Non-Metallic Gasket (Aramid Nitrile Sheet Gasket)',FJM:'Expansion Joint Metal',GTG:'Kammprofile Gasket',ORG:'O-Ring',GTM:'HP Heater Gasket',TLF:'Telescopic Cover (Flexible Cylinder Cover)',FJR:'Rubber Expansion Joint',OTP:'Sleeve Bearing dan PTFE Gasket',GT:'General Gasket and Packing',GR:'Graphite Ring / Packing',GTg:'Corrugated Metal Gasket',TLC:'Telescopic Chute',PFP:'Pipe & Fitting PTFE Lined',OTM:'Metal Fabrication',OTF:'Fabric Fabrication',MEP:'Mechanical Electrical Plumbing',GEQ:'General Equipment (Non GTE Product)'};
export const itemName=code=>PRODUCT_NAMES[code]||code;
