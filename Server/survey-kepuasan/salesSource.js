const PAGE_SIZE = 1000;
const MAX_PAGES = 50;
const DEFAULT_FROM = '2026-01-01';
const LOOKBACK_MONTHS = 3;
const INSERT_CHUNK = 500;
const FIELDS = ['no_so','tgl_so','no_pelanggan','nama_pelanggan','nama_salesman','no_barang','deskripsi_barang','category_produk','tgl_estimasi','no_pengiriman','tgl_pengiriman','no_invoice','tgl_invoice'];

const day = value => (value ? String(value).slice(0, 10) : null);
const iso = date => date.toISOString().slice(0, 10);

async function fetchPage(base, key, params) {
  const url = new URL(base + '/penjualan-so');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const response = await fetch(url, { headers: { 'X-API-Key': key, Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error('API penjualan-so ' + response.status);
  return response.json();
}

const CONCURRENCY = 4;

function clean(body) { return (body.data || []).map(cleanSalesRow); }

async function pull() {
  const base = process.env.AKURASI_API_URL, key = process.env.AKURASI_API_KEY;
  if (!base || !key) throw new Error('AKURASI_API_URL dan AKURASI_API_KEY belum diisi di .env');
  const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
  const periodStart = isDate(process.env.SURVEY_SO_FROM) ? process.env.SURVEY_SO_FROM : DEFAULT_FROM;
  const lookback = new Date(periodStart + 'T00:00:00Z');
  lookback.setUTCMonth(lookback.getUTCMonth() - LOOKBACK_MONTHS);
  const from = isDate(process.env.SURVEY_SO_FETCH_FROM) ? process.env.SURVEY_SO_FETCH_FROM : iso(lookback);
  const to = iso(new Date());
  const keep = row => !row.tgl_pengiriman || row.tgl_pengiriman >= periodStart;
  const query = page => ({ limit: PAGE_SIZE, page, date_from: from, date_to: to });
  const first = await fetchPage(base, key, query(1));
  const rows = clean(first).filter(keep);
  const pages = Math.min(Number(first.meta?.total_pages) || 1, MAX_PAGES);
  for (let start = 2; start <= pages; start += CONCURRENCY) {
    const batch = [];
    for (let page = start; page < start + CONCURRENCY && page <= pages; page += 1) batch.push(fetchPage(base, key, query(page)));
    for (const body of await Promise.all(batch)) rows.push(...clean(body).filter(keep));
  }
  return rows;
}

let running = null;

const SHIPMENT = "COALESCE(o.no_pengiriman, o.tgl_pengiriman::text)";
const SHIPPED = 'o.tgl_pengiriman IS NOT NULL AND o.tgl_pengiriman<=CURRENT_DATE';

// Bersihkan satu baris SO dari Akurasi/NATS: ambil field yang dibutuhkan + normalkan tanggal.
export function cleanSalesRow(row) {
  const out = Object.fromEntries(FIELDS.map(f => [f, row[f] ?? null]));
  for (const f of ['tgl_so', 'tgl_estimasi', 'tgl_pengiriman', 'tgl_invoice']) out[f] = day(out[f]);
  return out;
}

// UPSERT per SO: hanya SO yang disebut yang dihapus+ditulis ulang. Dipakai NATS event-by-event.
export async function upsertSalesRows(pool, noSos, rows) {
  const unique = [...new Set(noSos.filter(Boolean))];
  if (!unique.length) return 0;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM kepuasan_sales_orders WHERE no_so = ANY($1::text[])', [unique]);
    for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
      const chunk = rows.slice(i, i + INSERT_CHUNK);
      const values = chunk.map((_, r) => '(' + FIELDS.map((_, c) => '$' + (r * FIELDS.length + c + 1)).join(',') + ')').join(',');
      await client.query('INSERT INTO kepuasan_sales_orders(' + FIELDS.join(',') + ') VALUES ' + values, chunk.flatMap(row => FIELDS.map(f => row[f])));
    }
    await client.query("INSERT INTO kepuasan_sales_sync(id,synced_at,row_count,error,error_at) VALUES (1,now(),(SELECT count(*)::int FROM kepuasan_sales_orders),NULL,NULL) ON CONFLICT(id) DO UPDATE SET synced_at=now(),row_count=excluded.row_count,error=NULL,error_at=NULL");
    await client.query('COMMIT');
    invalidateSales();
    return unique.length;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export function syncSales(pool) {
  running ??= (async () => {
    try {
      const rows = await pull();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('DELETE FROM kepuasan_sales_orders');
        for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
          const chunk = rows.slice(i, i + INSERT_CHUNK);
          const values = chunk.map((_, r) => '(' + FIELDS.map((_, c) => '$' + (r * FIELDS.length + c + 1)).join(',') + ')').join(',');
          await client.query('INSERT INTO kepuasan_sales_orders(' + FIELDS.join(',') + ') VALUES ' + values, chunk.flatMap(row => FIELDS.map(f => row[f])));
        }
        await client.query('INSERT INTO kepuasan_sales_sync(id,synced_at,row_count,error,error_at) VALUES (1,now(),$1,NULL,NULL) ON CONFLICT(id) DO UPDATE SET synced_at=now(),row_count=$1,error=NULL,error_at=NULL', [rows.length]);
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
      await autoCutoff(pool).catch(e => console.error('survey auto cutoff:', e.message));
      invalidateSales();
      return rows.length;
    } catch (e) {
      await pool.query('INSERT INTO kepuasan_sales_sync(id,error,error_at) VALUES (1,$1,now()) ON CONFLICT(id) DO UPDATE SET error=$1,error_at=now()', [e.message]).catch(() => {});
      throw e;
    }
  })().finally(() => { running = null; });
  return running;
}

let salesCache = null;
const CACHE_MS = 10 * 60 * 1000;
export const invalidateSales = () => { salesCache = null; };

export async function loadSales(pool) {
  if (salesCache && Date.now() - salesCache.at < CACHE_MS) return salesCache.rows;
  const rows = await querySales(pool);
  salesCache = { at: Date.now(), rows };
  return rows;
}

async function querySales(pool) {
  const date = col => "to_char(o." + col + ",'YYYY-MM-DD') AS " + col;
  const { rows } = await pool.query(
    'SELECT o.no_so,' + date('tgl_so') + ',o.no_pelanggan,o.nama_pelanggan,o.nama_salesman,o.no_barang,o.deskripsi_barang,o.category_produk,' +
    date('tgl_estimasi') + ',o.no_pengiriman,' + date('tgl_pengiriman') + ',o.no_invoice,' + date('tgl_invoice') + ',(' + SHIPPED + ') AS terkirim,c.period,c.id AS cutoff_id ' +
    'FROM kepuasan_sales_orders o ' +
    'LEFT JOIN kepuasan_cutoff_items ci ON ci.no_so=o.no_so AND ci.shipment=' + SHIPMENT + ' AND ' + SHIPPED + ' ' +
    'LEFT JOIN kepuasan_cutoffs c ON c.id=ci.cutoff_id ' +
    'ORDER BY o.tgl_so DESC NULLS LAST,o.no_so,o.id');
  return rows;
}

export async function closePeriod(pool, period, userId, range) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(5420057)');
    const { rows: pending } = await client.query(
      'SELECT o.no_so,' + SHIPMENT + ' AS shipment,count(*)::int AS n FROM kepuasan_sales_orders o ' +
      'LEFT JOIN kepuasan_cutoff_items ci ON ci.no_so=o.no_so AND ci.shipment=' + SHIPMENT + ' ' +
      'WHERE ' + SHIPPED + (range ? ' AND o.tgl_pengiriman BETWEEN $1 AND $2' : '') + ' AND ci.no_so IS NULL GROUP BY o.no_so,' + SHIPMENT, range ? [range.from, range.to] : []);
    if (!pending.length) { await client.query('ROLLBACK'); return null; }
    const soCount = new Set(pending.map(r => r.no_so)).size;
    const rowCount = pending.reduce((sum, r) => sum + r.n, 0);
    const { rows: [cut] } = await client.query('INSERT INTO kepuasan_cutoffs(period,cutoff_by,so_count,row_count,cutoff_at) VALUES ($1,$2,$3,$4,COALESCE($5::timestamptz,now())) RETURNING id,cutoff_at', [period, userId, soCount, rowCount, range?.at ?? null]);
    for (let i = 0; i < pending.length; i += INSERT_CHUNK) {
      const chunk = pending.slice(i, i + INSERT_CHUNK);
      await client.query('INSERT INTO kepuasan_cutoff_items(no_so,shipment,cutoff_id) SELECT *,$3::int FROM unnest($1::text[],$2::text[])', [chunk.map(r => r.no_so), chunk.map(r => r.shipment), cut.id]);
    }
    await client.query('COMMIT');
    invalidateSales();
    return { id: cut.id, cutoffAt: cut.cutoff_at, soCount, rowCount };
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// Tutup otomatis triwulan yang sudah lewat, berdasarkan tanggal DO (tgl_pengiriman) tiap pengiriman.
export async function autoCutoff(pool) {
  // Tanggal WIB, supaya triwulan tertutup tepat setelah tengah malam (bukan jam 07:00 karena UTC).
  const now = new Date(Date.now() + 7 * 36e5), startYear = Number((process.env.SURVEY_SO_FROM || DEFAULT_FROM).slice(0, 4)) || 2026;
  const today = iso(now);
  for (let y = startYear; y <= now.getUTCFullYear(); y += 1) {
    for (let q = 1; q <= 4; q += 1) {
      const from = y + '-' + String((q - 1) * 3 + 1).padStart(2, '0') + '-01';
      const to = iso(new Date(Date.UTC(y, q * 3, 0)));
      if (to >= today) continue;
      await closePeriod(pool, y + ' T' + q, null, { from, to, at: to + ' 23:59:59+07' });
    }
  }
}

export async function salesSyncInfo(pool) {
  const { rows: [row] } = await pool.query('SELECT synced_at,row_count,error,error_at FROM kepuasan_sales_sync WHERE id=1');
  return { syncedAt: row?.synced_at ?? null, rows: row?.row_count ?? 0, error: row?.error ?? null, errorAt: row?.error_at ?? null, running: !!running };
}

// Hanya membaca database (tanpa memanggil API): menutup triwulan begitu tanggalnya lewat.
export function startAutoCutoff(pool) {
  const check = () => autoCutoff(pool).catch(e => console.error('survey auto cutoff:', e.message));
  check();
  setInterval(check, 15 * 60 * 1000).unref();
}
