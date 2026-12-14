// Sync langsung ke DB, tanpa lewat HTTP (hindari konflik port).
// Skip PO bermasalah satu per satu dan laporkan field yang bermasalah.
import pg from 'pg';
import dotenv from 'dotenv';
dotenv.config({ path: 'c:/Users/GTE-AQPA/Documents/GitHub/daily-activity/.env' });

const { Pool } = pg;
const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_DATABASE || 'db_aqpa_indonesia',
  user: process.env.DB_USERNAME || 'postgres',
  password: String(process.env.DB_PASSWORD || 'postgres'),
});

const AKURASI_BASE_URL = process.env.AKURASI_API_URL || 'https://akurasi-api.aqpa-indonesia.com/api/integration';
const AKURASI_API_KEY = process.env.AKURASI_API_KEY || 'Ym95Y29tcG9zaXRpb25leHBsYW5hdGlvbnRob3VnaHRwZWFjZWdpcmxjb2FjaHNlbnM=';
const PAGE_SIZE = 1000;
const MAX_PAGES = 60;

function deskripsiPajak({ dpp, ppnAmount, pph, kode }) {
  const parts = [];
  const ppnPct = dpp > 0 ? Number(((ppnAmount / dpp) * 100).toFixed(2)) : 0;
  if (kode.includes('A') && ppnAmount > 0 && ppnPct > 0) parts.push(`PPN ${ppnPct}%`);
  const pphPct = dpp > 0 ? Number(((Math.abs(pph) / dpp) * 100).toFixed(2)) : 0;
  if (pph < 0 && pphPct > 0) parts.push(`PPH 23 (-${pphPct}%)`);
  if (parts.length === 0 && kode.includes('D')) parts.push('PPH 23');
  return parts.length ? parts.join(', ') : 'Non PPN';
}

const limitHari = (a, b) => {
  if (!a || !b) return null;
  const da = new Date(a), db = new Date(b);
  if (Number.isNaN(da) || Number.isNaN(db)) return null;
  return Math.round((db - a) / 86400000);
};

// Fetch semua halaman (dengan cache disk agar rerun cepat)
import fs from 'node:fs';
const CACHE_FILE = 'c:/Users/GTE-AQPA/AppData/Local/Temp/akurasi_all_rows.json';
let allRows;
if (fs.existsSync(CACHE_FILE)) {
  allRows = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
  console.log('pakai cache baris:', allRows.length);
} else {
  allRows = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const url = new URL(`${AKURASI_BASE_URL}/pembelian`);
    url.searchParams.set('limit', String(PAGE_SIZE));
    url.searchParams.set('page', String(page));
    url.searchParams.set('sort_col', 'tgl_pembelian');
    url.searchParams.set('sort_dir', 'desc');
    const res = await fetch(url, {
      headers: { 'X-API-Key': AKURASI_API_KEY, 'Accept': 'application/json' },
      signal: AbortSignal.timeout(60000)
    });
    if (!res.ok) { console.log('Akurasi HTTP', res.status, 'di halaman', page); break; }
    const data = await res.json();
    const batch = Array.isArray(data.data) ? data.data : [];
    allRows.push(...batch);
    process.stdout.write(`\rfetch halaman ${page} | baris total ${allRows.length}   `);
    if (batch.length < PAGE_SIZE) break;
  }
  fs.writeFileSync(CACHE_FILE, JSON.stringify(allRows));
}
console.log('\ntotal baris item:', allRows.length);

// Group per PO
const map = new Map();
allRows.forEach((row) => {
  const noPo = row.no_pembelian;
  if (!noPo) return;
  if (!map.has(noPo)) {
    map.set(noPo, {
      no_po: noPo,
      tgl_po: row.tgl_pembelian || null,
      periode: row.tgl_pembelian ? `${row.tgl_pembelian.slice(5, 7)}/${row.tgl_pembelian.slice(0, 4)}` : null,
      kode: row.no_pemasok || null,
      nama_pemasok: row.nama_pemasok || null,
      purchaser: row.purchaser || null,
      tgl_perkiraan: row.tgl_ekspetasi || null,
      tgl_bpb: null,
      status: (row.tgl_penerimaan_barang) ? 'Ditutup' : (Number(row.sisa_po || 0) > 0 ? 'Diproses' : 'Menunggu'),
      mata_uang: 'IDR',
      top: row.top || null,
      no_so: row.so_no || null,
      no_pr: row.no_permintaan || null,
      jumlah_pesanan: 0,
      _dpp: 0, _ppn: 0, _pph: 0, _kode: ''
    });
  }
  const po = map.get(noPo);
  po.jumlah_pesanan += Number(row.nilai_po || row.amount || 0);
  po._dpp += Number(row.dpp || 0);
  po._ppn += Number(row.ppn_amount || 0);
  po._pph += Number(row.pph || 0);
  if (!po._kode.includes(String(row.ppn_kode || ''))) po._kode += String(row.ppn_kode || '');
  if (row.tgl_penerimaan_barang && (!po.tgl_bpb || row.tgl_penerimaan_barang > po.tgl_bpb)) po.tgl_bpb = row.tgl_penerimaan_barang;
  if (po.tgl_bpb) po.status = 'Ditutup';
});

const poList = [...map.values()].map((po) => {
  const lh = (po.tgl_bpb && po.tgl_perkiraan) ? limitHari(po.tgl_perkiraan, po.tgl_bpb) : null;
  const sr = lh === null ? null : (lh >= 0 ? 'Ontime' : 'Late');
  const deskripsi = deskripsiPajak({ dpp: po._dpp, ppnAmount: po._ppn, pph: po._pph, kode: po._kode });
  const { _dpp, _ppn, _pph, _kode, ...rest } = po;
  return { ...rest, limit_hari: lh, status_r: sr, deskripsi_pajak: deskripsi };
});
console.log('total PO unik:', poList.length);

// Insert dengan skip per PO
const client = await pool.connect();
let ok = 0, fail = 0;
const failSamples = [];
try {
  await client.query('BEGIN');
  for (const po of poList) {
    await client.query('SAVEPOINT sp_po');
    try {
      await client.query(
        `INSERT INTO purchasing_po
           (no_po, tgl_po, periode, kode, nama_pemasok, purchaser, tgl_perkiraan,
            tgl_bpb, limit_hari, status_r, status, mata_uang, jumlah_pesanan,
            top, deskripsi_pajak, no_so, no_pr, synced_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,CURRENT_TIMESTAMP)
         ON CONFLICT (no_po) DO UPDATE SET
           tgl_po=EXCLUDED.tgl_po, periode=EXCLUDED.periode, kode=EXCLUDED.kode,
           nama_pemasok=EXCLUDED.nama_pemasok, purchaser=EXCLUDED.purchaser,
           tgl_perkiraan=EXCLUDED.tgl_perkiraan, tgl_bpb=EXCLUDED.tgl_bpb,
           limit_hari=EXCLUDED.limit_hari, status_r=EXCLUDED.status_r, status=EXCLUDED.status,
           mata_uang=EXCLUDED.mata_uang, jumlah_pesanan=EXCLUDED.jumlah_pesanan,
           top=EXCLUDED.top, deskripsi_pajak=EXCLUDED.deskripsi_pajak,
           no_so=EXCLUDED.no_so, no_pr=EXCLUDED.no_pr, synced_at=CURRENT_TIMESTAMP`,
        [po.no_po, po.tgl_po, po.periode, po.kode, po.nama_pemasok, po.purchaser,
         po.tgl_perkiraan, po.tgl_bpb, po.limit_hari, po.status_r, po.status,
         po.mata_uang, po.jumlah_pesanan, po.top, po.deskripsi_pajak, po.no_so, po.no_pr]
      );
      ok += 1;
      await client.query('RELEASE SAVEPOINT sp_po');
    } catch (e) {
      fail += 1;
      await client.query('ROLLBACK TO SAVEPOINT sp_po');
      if (failSamples.length < 5) {
        const long = Object.entries(po).filter(([, v]) => String(v ?? '').length > 60)
          .map(([k, v]) => `${k}(${String(v).length})`).join(',');
        failSamples.push({ no: po.no_po, err: e.message, longFields: long });
      }
    }
  }
  await client.query(
    `UPDATE purchasing_po_sync SET last_sync_at=CURRENT_TIMESTAMP, last_sync_status='success',
       last_sync_message=$1, total_po=$2 WHERE id=1`,
    [`Berhasil ${ok}, gagal ${fail}`, ok]
  );
  await client.query('COMMIT');
  console.log(`SELESAI: ok=${ok} fail=${fail}`);
  if (failSamples.length) console.log('contoh gagal:', JSON.stringify(failSamples, null, 1));
} catch (e) {
  await client.query('ROLLBACK');
  console.log('FATAL:', e.message);
} finally {
  client.release();
  await pool.end();
}
