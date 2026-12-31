// Data contoh Survey Kepuasan untuk presentasi. Semua jawaban bertanda source='Contoh'.
//   node scratch/survey_data_contoh.mjs cek             -> lihat jumlah data
//   node scratch/survey_data_contoh.mjs isi [--simpan]  -> tambah data contoh
//   node scratch/survey_data_contoh.mjs hapus [--simpan]-> hapus data contoh saja
// Tanpa --simpan semua perubahan dibatalkan (uji coba).
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { loadSales } from '../Server/survey-kepuasan/salesSource.js';
import { withQuestions, validateAnswers, FACTORS } from '../Server/survey-kepuasan/questions.js';

const TAG = 'Contoh';
const PLAN = [
  { period: '2026 T1', count: 8, base: 3.7, months: ['05', '06'] },
  { period: '2026 T2', count: 12, base: 4.0, months: ['07', '08', '09'] },
  { period: '2026 T3', count: 16, base: 4.3, months: ['10', '11', '12'] },
];
const [mode, flag] = process.argv.slice(2);
if (!['cek', 'isi', 'hapus'].includes(mode)) { console.error('Pakai: cek | isi | hapus [--simpan]'); process.exit(1); }
const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').split(/\r?\n/).filter(l => /^DB_/.test(l))
  .map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
const db = new pg.Client({ host: env.DB_HOST, port: env.DB_PORT, database: env.DB_DATABASE, user: env.DB_USERNAME, password: env.DB_PASSWORD });

let seed = 2026;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = l => l[Math.floor(rnd() * l.length)];
const score = base => String(Math.max(3, Math.min(5, Math.round(base + (rnd() - 0.5) * 1.8))));

function makeAnswers(questions, items, base) {
  const a = {};
  for (const q of questions) {
    if (q.type === 'section') continue;
    if (q.type === 'scale') a[q.id] = q.perItem ? items.map(() => score(base)) : score(base);
    else if (q.type === 'nps') a[q.id] = String(Math.max(6, Math.min(10, Math.round(base * 2 + (rnd() - 0.5) * 3))));
    else if (q.id === 'factors') a[q.id] = [...FACTORS].sort(() => rnd() - 0.5).slice(0, 2);
    else if (q.type === 'choice') a[q.id] = q.mode === 'multi' ? [pick(q.options)] : pick(q.options);
    else if (q.type === 'long') a[q.id] = '[Data contoh] Bukan jawaban customer.';
    else a[q.id] = '';
  }
  return validateAnswers(questions, items, { v: 2, a });
}

async function show(title) {
  const { rows } = await db.query(`SELECT f.period, count(*)::int AS form, count(f.answers)::int AS terisi,
    count(*) FILTER (WHERE EXISTS(SELECT 1 FROM kepuasan_responses r WHERE r.form_id=f.id AND r.source=$1))::int AS contoh
    FROM kepuasan_forms f GROUP BY 1 ORDER BY 1`, [TAG]);
  console.log(title); console.table(rows);
}

async function isi() {
  if ((await db.query('SELECT 1 FROM kepuasan_responses WHERE source=$1 LIMIT 1', [TAG])).rowCount) throw new Error('Data contoh sudah ada. Jalankan hapus dulu.');
  const { rows: [t] } = await db.query('SELECT * FROM kepuasan_templates ORDER BY version DESC LIMIT 1');
  const questions = withQuestions(t).questions;
  const taken = new Set((await db.query('SELECT customer_no, period FROM kepuasan_forms')).rows.map(r => r.customer_no + '/' + r.period));
  const groups = new Map();
  for (const r of (await loadSales(db)).filter(r => r.period)) {
    const no = r.no_pelanggan || r.nama_pelanggan, key = no + '/' + r.period;
    if (!groups.has(key)) groups.set(key, { no, period: r.period, customer: r.nama_pelanggan, sos: new Set(), sales: new Set(), items: new Set() });
    const g = groups.get(key);
    g.sos.add(r.no_so); g.sales.add(r.nama_salesman); g.items.add(r.category_produk || 'Lainnya');
  }
  for (const p of PLAN) {
    const list = [...groups.values()].filter(g => g.period === p.period && g.customer && !taken.has(g.no + '/' + g.period))
      .sort((a, b) => a.no.localeCompare(b.no)).map(g => [rnd(), g]).sort((a, b) => a[0] - b[0]).slice(0, p.count).map(x => x[1]);
    if (list.length < p.count) throw new Error(p.period + ': customer tidak cukup');
    for (const g of list) {
      const id = randomUUID(), items = [...g.items], answers = makeAnswers(questions, items, p.base);
      if (!answers) throw new Error('Jawaban contoh tidak lolos validasi');
      const at = `2026-${pick(p.months)}-${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}T03:00:00Z`;
      await db.query(`INSERT INTO kepuasan_forms(id,so,customer_no,period,customer,sales,items,version,answers,source,submitted_at,response_count)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,1)`,
      [id, [...g.sos].join(', '), g.no, g.period, g.customer, [...g.sales].join(', '), JSON.stringify(items), t.version, answers, TAG, at]);
      await db.query('INSERT INTO kepuasan_responses(form_id,answers,source,submitted_at) VALUES($1,$2,$3,$4)', [id, answers, TAG, at]);
    }
  }
}

async function hapus() {
  // Form contoh yang sudah menerima jawaban asli atau link tidak dihapus, hanya dilaporkan.
  const { rows: keep } = await db.query(`SELECT f.period, f.customer FROM kepuasan_forms f
    WHERE EXISTS(SELECT 1 FROM kepuasan_responses r WHERE r.form_id=f.id AND r.source=$1)
    AND (EXISTS(SELECT 1 FROM kepuasan_responses r WHERE r.form_id=f.id AND r.source<>$1) OR EXISTS(SELECT 1 FROM kepuasan_form_links l WHERE l.form_id=f.id))`, [TAG]);
  const { rowCount } = await db.query(`DELETE FROM kepuasan_forms f
    WHERE EXISTS(SELECT 1 FROM kepuasan_responses r WHERE r.form_id=f.id AND r.source=$1)
    AND NOT EXISTS(SELECT 1 FROM kepuasan_responses r WHERE r.form_id=f.id AND r.source<>$1)
    AND NOT EXISTS(SELECT 1 FROM kepuasan_form_links l WHERE l.form_id=f.id)`, [TAG]);
  console.log('Form contoh dihapus:', rowCount);
  if (keep.length) { console.log('DILEWATI, sudah punya link atau jawaban asli, cek manual:'); console.table(keep); }
}

await db.connect();
try {
  await db.query('BEGIN');
  await show('Sebelum');
  if (mode === 'isi') await isi();
  if (mode === 'hapus') await hapus();
  if (mode !== 'cek') await show('Sesudah');
  if (mode === 'isi' && flag !== '--simpan') { await hapus(); await show('Uji hapus'); }
  const save = mode !== 'cek' && flag === '--simpan';
  await db.query(save ? 'COMMIT' : 'ROLLBACK');
  console.log(save ? 'TERSIMPAN' : 'Tidak ada yang disimpan');
} catch (e) { await db.query('ROLLBACK'); console.error('GAGAL, dibatalkan:', e.message); process.exitCode = 1; }
finally { await db.end(); }
