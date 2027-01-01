import express from 'express';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { connect as connectNats, StringCodec } from 'nats';
import { aksesPurchasing } from '../middleware/purchasingAccess.js';

const purchasingMinio = new S3Client({
  region: 'us-east-1',
  endpoint: 'http://bucket.gte.co.id',
  forcePathStyle: true,
  credentials: { accessKeyId: 'gtefileadmin', secretAccessKey: 'gte1122@2026' }
});
const PURCHASING_BUCKET = 'purchasing-dept';
const cleanStorageSegment = (value, fallback) => String(value || fallback).trim().replace(/[^a-zA-Z0-9._-]/g, '_');

// Konfigurasi API Akurasi (fallback hardcoded bila .env belum diisi)
const AKURASI_BASE_URL = process.env.AKURASI_API_URL || 'https://akurasi-api.aqpa-indonesia.com/api/integration';
const AKURASI_API_KEY = process.env.AKURASI_API_KEY || 'Ym95Y29tcG9zaXRpb25leHBsYW5hdGlvbnRob3VnaHRwZWFjZWdpcmxjb2FjaHNlbnM=';

// Endpoint list Akurasi mengembalikan BARIS PER ITEM BARANG (bukan per PO).
// Item satu PO selalu berdekatan karena diurutkan per tanggal, jadi grouping
// per halaman aman. Data ini hanya diambil saat SYNC, lalu disimpan ke DB.
const AKURASI_PAGE_SIZE = 1000;
const SYNC_BATCH_SIZE = 500;
// Sync parsial: PO beberapa hari terakhir + PO lama yang belum selesai.
const SYNC_TERBARU_HARI = 60;
const STATUS_BELUM_SELESAI = ['Menunggu', 'Mengantri', 'Diproses'];
const NATS_KUMPUL_MS = 2000;
const NATS_COBA_LAGI_MS = 5 * 60 * 1000;
const NATS_SYNC_JEDA_MS = 5 * 60 * 1000;
const NATS_MAKS_PO_PER_PESAN = 20;
// Jadwal sync parsial otomatis dalam menit; isi 0 untuk mematikan.
const SYNC_INTERVAL_ENV = Number(process.env.PURCHASING_SYNC_INTERVAL_MIN ?? 30);
const SYNC_INTERVAL_MIN = Number.isFinite(SYNC_INTERVAL_ENV) && SYNC_INTERVAL_ENV >= 0 ? SYNC_INTERVAL_ENV : 30;
const AKURASI_TIMEOUT_SEC = Number(process.env.AKURASI_API_TIMEOUT);
const AKURASI_TIMEOUT_MS = (Number.isFinite(AKURASI_TIMEOUT_SEC) && AKURASI_TIMEOUT_SEC > 0 ? AKURASI_TIMEOUT_SEC : 30) * 1000;

async function fetchAkurasi(path, params) {
  const url = new URL(`${AKURASI_BASE_URL}${path}`);
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  });

  const response = await fetch(url, {
    headers: {
      'X-API-Key': AKURASI_API_KEY,
      'Accept': 'application/json'
    },
    signal: AbortSignal.timeout(AKURASI_TIMEOUT_MS)
  });

  if (!response.ok) throw new Error(`Akurasi API ${response.status} ${response.statusText}`);
  return response.json();
}

// Deskripsi pajak berformat lengkap, dihitung dari nilai & DPP karena
// ppn_rate dari Akurasi selalu 0 (tidak dipakai).
//   ppn_amount > 0 -> PPN {rate}%   (rate = ppn_amount / dpp; 11%, 1.1%, dst.)
//   pph < 0        -> PPH 23 (-{rate}%)  (rate = |pph| / dpp)
// Bisa keduanya sekaligus, mis. "PPN 11%, PPH 23 (-2%)".
function deskripsiPajak(agg) {
  const { dpp, ppnAmount, pph, kode } = agg;
  const parts = [];

  const ppnPct = dpp > 0 ? Number(((ppnAmount / dpp) * 100).toFixed(2)) : 0;
  if (ppnAmount > 0 && ppnPct > 0) {
    parts.push(`PPN ${ppnPct}%`);
  }

  const pphPct = dpp > 0 ? Number(((Math.abs(pph) / dpp) * 100).toFixed(2)) : 0;
  if (pph < 0 && pphPct > 0) {
    parts.push(`PPH 23 (-${pphPct}%)`);
  }

  // Kode 'D'/'BD' menandakan objek PPh; bila nilainya tak terbaca, tetap labeli PPH 23
  if (parts.length === 0 && kode.includes('D')) {
    parts.push('PPH 23');
  }

  return parts.length ? parts.join(', ') : 'Non PPN';
}

function hitungLimitHari(tglPerkiraan, tglBpb) {
  if (!tglPerkiraan || !tglBpb) return null;
  const a = new Date(tglPerkiraan);
  const b = new Date(tglBpb);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((a - b) / 86400000);
}

// Parse angka dari API Akurasi secara aman: mendukung angka JSON maupun string
// berformat Indonesia ("1.000,00") atau internasional ("1,000.00") agar tidak salah baca.
function parseAkurasiNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (value === null || value === undefined) return 0;
  const raw = String(value).trim();
  if (!raw) return 0;

  let normalized = raw.replace(/\s+/g, '');
  const hasDot = normalized.includes('.');
  const hasComma = normalized.includes(',');

  if (hasDot && hasComma) {
    if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else if (hasComma) {
    if (/,\d{1,2}$/.test(normalized)) {
      normalized = normalized.replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

// Normalisasi kode mata uang dari API Akurasi (IDR / USD / lainnya)
function normalizeCurrency(value) {
  const raw = String(value || '').trim().toUpperCase();
  if (!raw || raw === 'IDR' || raw === 'RP' || raw === 'RUPIAH') return 'IDR';
  if (raw === 'USD' || raw === 'US$' || raw === '$' || raw === 'DOLLAR' || raw === 'DOLAR') return 'USD';
  return raw;
}

// Status PO: prioritaskan status dari API jika tersedia; jika tidak, hitung dari BPB & sisa_po.
function statusPo(row) {
  const apiStatus = String(row.status || row.status_po || '').trim();
  if (apiStatus) return apiStatus;
  if (row.tgl_penerimaan_barang) return 'Diterima';
  if (parseAkurasiNumber(row.sisa_po) > 0) return 'Diproses';
  return 'Menunggu';
}

function groupPerPo(rows) {
  const map = new Map();
  rows.forEach((row) => {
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
        mata_uang: normalizeCurrency(row.currency),
        revisi: row.revision !== undefined && row.revision !== null && String(row.revision).trim() !== '' ? String(row.revision).trim() : null,
        top: row.top || null,
        no_so: row.so_no || null,
        no_pr: row.no_permintaan || null,
        status: statusPo(row),
        jumlah_pesanan: 0,
        pajak_dpp: 0,
        pajak_ppn: 0,
        pajak_pph: 0,
        pajak_kode: ''
      });
    }
    const po = map.get(noPo);
    if (row.nilai_po !== undefined && row.nilai_po !== null) {
      po.jumlah_pesanan = parseAkurasiNumber(row.nilai_po);
    } else {
      po.jumlah_pesanan += parseAkurasiNumber(row.amount);
    }

    // Agregasi dasar pajak untuk dihitung setelah semua item terkumpul
    po.pajak_dpp += parseAkurasiNumber(row.dpp);
    po.pajak_ppn += parseAkurasiNumber(row.ppn_amount);
    po.pajak_pph += parseAkurasiNumber(row.pph);
    if (!po.pajak_kode.includes(String(row.ppn_kode || ''))) {
      po.pajak_kode += String(row.ppn_kode || '');
    }

    // Simpan BPB terbaru untuk PO ini
    if (row.tgl_penerimaan_barang && (!po.tgl_bpb || row.tgl_penerimaan_barang > po.tgl_bpb)) {
      po.tgl_bpb = row.tgl_penerimaan_barang;
    }
  });

  const result = [...map.values()];
  result.forEach((po) => {
    const statusLower = String(po.status || '').trim().toLowerCase();

    // Status R mengukur ketepatan penerimaan, sedangkan Ditutup adalah
    // status alur PO. PO yang sudah diterima tetap Ontime/Late walau ditutup.
    if (po.tgl_bpb && po.tgl_perkiraan) {
      const diff = hitungLimitHari(po.tgl_perkiraan, po.tgl_bpb);
      po.limit_hari = diff >= 0 ? 0 : Math.abs(diff);
      po.status_r = diff >= 0 ? 'Ontime' : 'Late';
    } else if (statusLower === 'ditutup') {
      po.limit_hari = null;
      po.status_r = 'Cancelled';
    } else if (statusLower === 'diterima' || statusLower === 'sudah diterima') {
      if (po.tgl_bpb && po.tgl_perkiraan) {
        const diff = hitungLimitHari(po.tgl_perkiraan, po.tgl_bpb);
        if (diff >= 0) {
          po.limit_hari = 0;
          po.status_r = 'Ontime';
        } else {
          po.limit_hari = Math.abs(diff);
          po.status_r = 'Late';
        }
      } else {
        po.limit_hari = null;
        po.status_r = null;
      }
    } else if (statusLower === 'menunggu' || statusLower === 'diproses') {
      po.limit_hari = null;
      po.status_r = '-';
    } else if (po.tgl_bpb && po.tgl_perkiraan) {
      po.limit_hari = hitungLimitHari(po.tgl_perkiraan, po.tgl_bpb);
      po.status_r = po.limit_hari >= 0 ? 'Ontime' : 'Late';
    } else {
      po.limit_hari = null;
      po.status_r = null;
    }

    // Label pajak dihitung dari agregat seluruh item PO
    po.deskripsi_pajak = deskripsiPajak({
      dpp: po.pajak_dpp,
      ppnAmount: po.pajak_ppn,
      pph: po.pajak_pph,
      kode: po.pajak_kode
    });
    delete po.pajak_dpp;
    delete po.pajak_ppn;
    delete po.pajak_pph;
    delete po.pajak_kode;
  });
  return result;
}

const tunggu = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchHalamanPembelian(page) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const data = await fetchAkurasi('/pembelian', {
        limit: AKURASI_PAGE_SIZE,
        page,
        sort_col: 'tgl_pembelian',
        sort_dir: 'desc'
      });
      if (!Array.isArray(data?.data)) throw new Error('Format data Akurasi tidak dikenali');
      return data.data;
    } catch (error) {
      if (attempt >= 3) throw error;
      await tunggu(attempt * 1000);
    }
  }
}

// Ambil PO dari yang terbaru dan serahkan bertahap ke onPo, sehingga data ratusan
// ribu baris tidak menumpuk di memori. `sejak` (YYYY-MM-DD) membatasi sync parsial.
async function ambilPoBertahap({ sejak = null, onPo }) {
  let sisa = [];
  let ukuranHalaman = 0;
  let halamanSebelumnya = '';
  for (let page = 1; ; page += 1) {
    const batch = await fetchHalamanPembelian(page);
    if (batch.length) {
      const isi = JSON.stringify(batch);
      if (isi === halamanSebelumnya) throw new Error('Akurasi mengulang halaman yang sama; sync dihentikan agar data tidak terpotong');
      halamanSebelumnya = isi;
    }
    if (page === 1) ukuranHalaman = batch.length;
    const tglAkhir = batch.at(-1)?.tgl_pembelian || null;
    const lewatBatas = Boolean(sejak && tglAkhir && String(tglAkhir).slice(0, 10) < sejak);
    const selesai = batch.length === 0 || batch.length < ukuranHalaman || lewatBatas;

    const rows = [...sisa, ...batch].filter((row) => !sejak || !row.tgl_pembelian || String(row.tgl_pembelian).slice(0, 10) >= sejak);
    // Item satu PO bisa terpotong di batas halaman. Tahan tanggal terakhir sampai
    // halaman berikutnya supaya nilai PO dihitung dari item yang lengkap.
    sisa = selesai ? [] : rows.filter((row) => (row.tgl_pembelian || null) === tglAkhir);
    const siap = selesai ? rows : rows.filter((row) => (row.tgl_pembelian || null) !== tglAkhir);
    if (siap.length) await onPo(groupPerPo(siap));
    if (selesai) return;
  }
}

async function fetchPoFromAkurasi(noPo) {
  const data = await fetchAkurasi(`/pembelian/${encodeURIComponent(noPo)}`);
  const rows = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
  return groupPerPo(rows);
}

// Pesan NATS hanya dipakai sebagai pemberitahuan nomor PO yang berubah. Isi PO tetap
// diambil dari Akurasi, karena pesan bisa berisi sebagian kolom/item saja.
function bacaPesanNats(payload) {
  const body = payload?.data ?? payload?.payload ?? payload?.po ?? payload?.purchase_order ?? payload;
  const daftar = Array.isArray(body) ? body : Array.isArray(body?.items) && !body.no_pembelian && !body.no_po ? body.items : [body];
  const perPo = new Map();
  daftar.forEach((row) => {
    const noPo = typeof row === 'string'
      ? row
      : row?.no_pembelian || row?.no_po || row?.purchase_order_no || row?.po_number || row?.nomor_po || row?.no;
    const kunci = String(noPo || '').trim().toUpperCase();
    if (!kunci) return;
    if (!perPo.has(kunci)) perPo.set(kunci, []);
    if (row && typeof row === 'object') perPo.get(kunci).push(row);
  });
  return perPo;
}

// Data sementara saat Akurasi tidak bisa dihubungi; hanya bila pesannya cukup lengkap.
function poCadanganDariPesan(rows) {
  const lengkap = rows.length > 0 && rows.every((row) => row.no_pembelian && row.tgl_pembelian && row.nama_pemasok
    && row.purchaser && row.nilai_po !== undefined && row.nilai_po !== null);
  return lengkap ? groupPerPo(rows) : null;
}

// Berubah setiap ada PO yang benar-benar berubah; dipakai browser untuk tahu kapan
// perlu memuat ulang tabel tanpa meminta data PO terus-menerus.
const versiAwal = Date.now().toString(36);
let versiUrut = 0;

// Simpan per batch agar lock singkat dan batch yang berhasil tidak hilang saat
// batch berikutnya gagal. Antrean mencegah sync dan NATS saling deadlock.
let antreanSimpan = Promise.resolve();
function simpanKeDatabase(pool, poList) {
  const tugas = antreanSimpan.then(async () => {
    const total = { changed: 0, unchanged: 0, fail: 0 };
    for (let i = 0; i < poList.length; i += SYNC_BATCH_SIZE) {
      const hasil = await simpanBatch(pool, poList.slice(i, i + SYNC_BATCH_SIZE));
      Object.keys(total).forEach((key) => { total[key] += hasil[key]; });
      if (hasil.changed) versiUrut += 1;
    }
    return total;
  });
  antreanSimpan = tugas.catch(() => {});
  return tugas;
}

async function simpanBatch(pool, poList) {
  const client = await pool.connect();
  const vendorIdCache = new Map();
  let changed = 0;
  let unchanged = 0;
  let fail = 0;
  try {
    await client.query('BEGIN');

    // Upsert per PO. SAVEPOINT menjaga agar satu PO bermasalah tidak
    // membatalkan seluruh transaksi (transaksi aborted tidak menerima query).
    for (const po of poList) {
      await client.query('SAVEPOINT sp_po');
      try {
        let vendorId = null;
        const vendorName = String(po.nama_pemasok || '').trim();
        if (vendorName) {
          if (vendorIdCache.has(vendorName)) {
            vendorId = vendorIdCache.get(vendorName);
          } else {
            const vRes = await client.query(
              `INSERT INTO purchasing_vendors (nama_vendor)
               VALUES ($1)
               ON CONFLICT (nama_vendor) DO UPDATE SET nama_vendor = EXCLUDED.nama_vendor
               RETURNING id`,
              [vendorName]
            );
            vendorId = vRes.rows[0]?.id || null;
            if (vendorId) vendorIdCache.set(vendorName, vendorId);
          }
        }

        const upsertResult = await client.query(
          `INSERT INTO purchasing_po
             (no_po, tgl_po, periode, kode, nama_pemasok, vendor_id, purchaser, tgl_perkiraan,
              tgl_bpb, limit_hari, status_r, status, mata_uang, revisi, jumlah_pesanan,
              top, deskripsi_pajak, no_so, no_pr, synced_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,CURRENT_TIMESTAMP)
           ON CONFLICT (no_po) DO UPDATE SET
             tgl_po = EXCLUDED.tgl_po,
             periode = EXCLUDED.periode,
             kode = EXCLUDED.kode,
             nama_pemasok = EXCLUDED.nama_pemasok,
             vendor_id = COALESCE(EXCLUDED.vendor_id, purchasing_po.vendor_id),
             purchaser = EXCLUDED.purchaser,
             tgl_perkiraan = EXCLUDED.tgl_perkiraan,
             tgl_bpb = EXCLUDED.tgl_bpb,
             limit_hari = EXCLUDED.limit_hari,
             status_r = EXCLUDED.status_r,
             status = EXCLUDED.status,
             mata_uang = EXCLUDED.mata_uang,
             revisi = EXCLUDED.revisi,
             jumlah_pesanan = EXCLUDED.jumlah_pesanan,
             top = EXCLUDED.top,
             deskripsi_pajak = EXCLUDED.deskripsi_pajak,
             no_so = EXCLUDED.no_so,
             no_pr = EXCLUDED.no_pr,
             synced_at = CURRENT_TIMESTAMP
           WHERE purchasing_po.tgl_po IS DISTINCT FROM EXCLUDED.tgl_po
              OR purchasing_po.periode IS DISTINCT FROM EXCLUDED.periode
              OR purchasing_po.kode IS DISTINCT FROM EXCLUDED.kode
              OR purchasing_po.nama_pemasok IS DISTINCT FROM EXCLUDED.nama_pemasok
              OR (EXCLUDED.vendor_id IS NOT NULL AND purchasing_po.vendor_id IS DISTINCT FROM EXCLUDED.vendor_id)
              OR purchasing_po.purchaser IS DISTINCT FROM EXCLUDED.purchaser
              OR purchasing_po.tgl_perkiraan IS DISTINCT FROM EXCLUDED.tgl_perkiraan
              OR purchasing_po.tgl_bpb IS DISTINCT FROM EXCLUDED.tgl_bpb
              OR purchasing_po.limit_hari IS DISTINCT FROM EXCLUDED.limit_hari
              OR purchasing_po.status_r IS DISTINCT FROM EXCLUDED.status_r
              OR purchasing_po.status IS DISTINCT FROM EXCLUDED.status
              OR purchasing_po.mata_uang IS DISTINCT FROM EXCLUDED.mata_uang
              OR purchasing_po.revisi IS DISTINCT FROM EXCLUDED.revisi
              OR purchasing_po.jumlah_pesanan IS DISTINCT FROM EXCLUDED.jumlah_pesanan
              OR purchasing_po.top IS DISTINCT FROM EXCLUDED.top
              OR purchasing_po.deskripsi_pajak IS DISTINCT FROM EXCLUDED.deskripsi_pajak
              OR purchasing_po.no_so IS DISTINCT FROM EXCLUDED.no_so
              OR purchasing_po.no_pr IS DISTINCT FROM EXCLUDED.no_pr
           RETURNING no_po`,
          [
            po.no_po, po.tgl_po, po.periode, po.kode, po.nama_pemasok, vendorId, po.purchaser,
            po.tgl_perkiraan, po.tgl_bpb, po.limit_hari, po.status_r, po.status,
            po.mata_uang, po.revisi, po.jumlah_pesanan, po.top, po.deskripsi_pajak, po.no_so, po.no_pr
          ]
        );
        if (upsertResult.rowCount > 0) changed += 1;
        else unchanged += 1;
        await client.query('RELEASE SAVEPOINT sp_po');
      } catch (insertError) {
        fail += 1;
        await client.query('ROLLBACK TO SAVEPOINT sp_po');
        console.error('[purchasing] Skip PO bermasalah:', po.no_po, '|', insertError.message);
      }
    }

    await client.query('COMMIT');
    return { changed, unchanged, fail };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function catatSyncSukses(pool, message) {
  await pool.query(
    `UPDATE purchasing_po_sync SET
       last_sync_at = CURRENT_TIMESTAMP,
       last_sync_status = 'success',
       last_sync_message = $1,
       total_po = (SELECT COUNT(*) FROM purchasing_po)
     WHERE id = 1`,
    [message]
  );
}

// last_sync_at sengaja tidak diubah: kolom itu berarti waktu sync terakhir yang BERHASIL.
async function catatSyncGagal(pool, message) {
  try {
    await pool.query(
      `UPDATE purchasing_po_sync SET
         last_sync_status = 'failed',
         last_sync_message = $1
       WHERE id = 1`,
      [String(message).slice(0, 500)]
    );
  } catch {
    // abaikan: kegagalan mencatat status tidak boleh menutupi error utama
  }
}

// Akurasi mengirim PO semua divisi (FAT, GA, MR, Purchasing) tanpa penanda divisi.
// PO milik Purchasing AQPA = nomor berawalan AI- dan purchaser-nya aktif di Master
// Purchaser. Semua tampilan/laporan wajib membaca dari sini; purchasing_po mentah
// hanya untuk sinkronisasi dan pemetaan alias.
const PO_AQPA = `(
  SELECT r.no_po, r.tgl_po, r.periode, r.kode, r.nama_pemasok, r.vendor_id,
         m.nama AS purchaser, r.purchaser AS purchaser_asli,
         r.tgl_perkiraan, r.tgl_bpb, r.limit_hari, r.status_r, r.status, r.mata_uang,
         r.revisi, r.jumlah_pesanan, r.top, r.deskripsi_pajak, r.no_so, r.no_pr, r.synced_at
    FROM purchasing_po r
    -- Alias dicocokkan sekali per nama unik, bukan per PO (regex per baris sangat lambat).
    JOIN (
      SELECT teks.purchaser AS teks_po, pp.nama
        FROM (SELECT DISTINCT purchaser FROM purchasing_po WHERE purchaser IS NOT NULL) teks
        JOIN purchasing_purchaser_aliases pa
          ON LOWER(REGEXP_REPLACE(TRIM(pa.alias), '\\s+', ' ', 'g')) = LOWER(REGEXP_REPLACE(TRIM(teks.purchaser), '\\s+', ' ', 'g'))
        JOIN purchasing_purchasers pp ON pp.id = pa.purchaser_id AND pp.is_active = TRUE
    ) m ON m.teks_po = r.purchaser
   WHERE r.no_po LIKE 'AI-%'
)`;

export default function purchasingRoutes(pool) {
  const router = express.Router();
  const purchaserConflictMessage = (err) => {
    if (err.constraint === 'purchasing_purchasers_nama_lower_uq') return 'Nama purchaser ini sudah terdaftar (termasuk data nonaktif). Centang “Tampilkan nonaktif”, lalu edit dan aktifkan data tersebut.';
    if (err.constraint === 'purchasing_purchasers_user_id_uq') return 'Akun ini sudah ditautkan ke purchaser lain. Lepaskan tautan dari data tersebut sebelum dipakai di sini.';
    if (err.constraint === 'purchasing_purchaser_alias_norm_uq') return 'Salah satu alias sudah dipetakan ke purchaser lain. Hapus alias itu dari data sebelumnya sebelum memindahkannya.';
    return err.message;
  };

  // Permission granular Purchasing: view pada GET, aksi sesuai method/endpoint.
  const MENU_PER_ROUTE = {
    po: 'data_po', sync: 'data_po', 'sync-status': 'data_po', 'document-po': 'document_po',
    'seleksi-vendor': 'seleksi_vendor', 'klaim-vendor': 'klaim_vendor', vendors: 'vendor_directory',
    'kunjungan-vendor': 'kunjungan_vendor', 'register-smap': 'register_smap', 'register-sml': 'register_sml',
    'rencana-evaluasi': 'rencana_evaluasi', 'laporan-bulanan': 'laporan_bulanan', overview: 'overview',
    purchasers: 'master_purchaser'
  };
  router.use(async (req, res, next) => {
    try {
      if (!req.user?.id) return res.status(401).json({ error: 'Sesi login diperlukan.' });
      const akses = await aksesPurchasing(pool, req.user.id);
      if (!akses.anggota) return res.status(403).json({ error: 'Modul Purchasing hanya dapat diakses oleh role Purchasing.' });
      if (akses.superAdmin) return next();

      const [bagian, sub] = req.path.split('/').filter(Boolean);
      let menu = MENU_PER_ROUTE[bagian];
      let action = { GET: 'view', HEAD: 'view', POST: 'create', PUT: 'edit', PATCH: 'edit', DELETE: 'delete' }[req.method];
      if (bagian === 'sync' && req.method === 'POST') action = 'sync';
      if (bagian === 'document-po' && req.method === 'PATCH' && req.body?.checklist_only === true) action = 'checklist';
      if (bagian === 'attachments') {
        // Lampiran mengikuti izin menu pemiliknya, mis. klaim-vendor -> klaim_vendor.
        let modul = req.method === 'GET' ? req.query.module : req.body?.module;
        if (req.method === 'DELETE') {
          modul = (await pool.query('SELECT module FROM purchasing_file_attachments WHERE id = $1', [Number(sub) || 0])).rows[0]?.module;
          if (!modul) return res.status(404).json({ error: 'Attachment tidak ditemukan.' });
        }
        menu = MENU_PER_ROUTE[String(modul || '')];
        if (!menu) return res.status(400).json({ error: 'Modul lampiran tidak valid.' });
        // Menambah lampiran pada data lama adalah bagian dari mengedit data itu.
        if (req.method === 'POST' && (await akses.boleh(menu, 'edit'))) return next();
      }
      if (!menu || !action) return res.status(404).json({ error: 'Endpoint Purchasing tidak ditemukan.' });
      if (!(await akses.boleh(menu, action))) return res.status(403).json({ error: `Permission ditolak: purchasing_${menu}_${action}` });
      return next();
    } catch (error) {
      console.error('[purchasing] Gagal memeriksa izin:', error.message);
      return res.status(500).json({ error: 'Gagal memeriksa hak akses Purchasing.' });
    }
  });

  // Master purchaser: nama dari Akurasi dipetakan ke akun aplikasi opsional.
  router.get('/purchasers', async (_req, res) => {
    try {
      const result = await pool.query(`
        SELECT p.id, p.nama, p.user_id, p.is_active,
               u.name AS user_name, u.username,
               COALESCE((SELECT json_agg(a.alias ORDER BY a.alias) FROM purchasing_purchaser_aliases a WHERE a.purchaser_id = p.id), '[]'::json) AS aliases
          FROM purchasing_purchasers p
          LEFT JOIN users u ON u.id = p.user_id
         ORDER BY p.is_active DESC, p.nama
      `);
      res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // Nilai purchaser mentah yang benar-benar datang bersama data PO, untuk dipilih sebagai alias.
  router.get('/purchasers/source-values', async (req, res) => {
    try {
      const search = String(req.query.search || '').trim();
      const values = [];
      let searchSql = '';
      if (search) { values.push(`%${search}%`); searchSql = `WHERE p.purchaser ILIKE $1`; }
      const result = await pool.query(`
        SELECT TRIM(p.purchaser) AS value, COUNT(*)::int AS po_count,
               mapped.nama AS mapped_to
          FROM purchasing_po p
          LEFT JOIN LATERAL (
            SELECT pp.nama FROM purchasing_purchaser_aliases pa
            JOIN purchasing_purchasers pp ON pp.id = pa.purchaser_id AND pp.is_active = TRUE
            WHERE LOWER(REGEXP_REPLACE(TRIM(pa.alias), '\\s+', ' ', 'g')) = LOWER(REGEXP_REPLACE(TRIM(p.purchaser), '\\s+', ' ', 'g'))
            ORDER BY pp.id LIMIT 1
          ) mapped ON TRUE
          ${searchSql}
         GROUP BY TRIM(p.purchaser), mapped.nama
         ORDER BY COUNT(*) DESC, TRIM(p.purchaser)
         LIMIT 500
      `, values);
      res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // Ringkasan audit: variasi teks dari PO dikelompokkan menurut purchaser resmi.
  router.get('/purchasers/audit-groups', async (_req, res) => {
    try {
      const result = await pool.query(`
        WITH raw_values AS (
          SELECT TRIM(purchaser) AS value, COUNT(*)::int AS po_count
            FROM purchasing_po
           WHERE purchaser IS NOT NULL AND LENGTH(TRIM(purchaser)) > 0
           GROUP BY TRIM(purchaser)
        ), mapped_values AS (
          SELECT r.value, r.po_count, matched.id AS purchaser_id, matched.nama AS purchaser_name,
                 matched.is_active, matched.user_name, matched.username
            FROM raw_values r
            LEFT JOIN LATERAL (
              SELECT pp.id, pp.nama, pp.is_active, u.name AS user_name, u.username
                FROM purchasing_purchaser_aliases pa
                JOIN purchasing_purchasers pp ON pp.id = pa.purchaser_id
                LEFT JOIN users u ON u.id = pp.user_id
               WHERE LOWER(REGEXP_REPLACE(TRIM(pa.alias), '\\s+', ' ', 'g')) = LOWER(REGEXP_REPLACE(TRIM(r.value), '\\s+', ' ', 'g'))
               ORDER BY pp.is_active DESC, pp.id LIMIT 1
            ) matched ON TRUE
        )
        SELECT COALESCE(purchaser_name, 'Belum dipetakan') AS group_name,
               purchaser_id, COALESCE(is_active, FALSE) AS is_active,
               user_name, username,
               SUM(po_count)::int AS po_count,
               json_agg(json_build_object('value', value, 'po_count', po_count) ORDER BY po_count DESC, value) AS variants
          FROM mapped_values
         GROUP BY purchaser_name, purchaser_id, is_active, user_name, username
         ORDER BY purchaser_id NULLS LAST, group_name
      `);
      res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  router.post('/purchasers', async (req, res) => {
    const nama = String(req.body?.nama || '').trim();
    const userId = req.body?.user_id || null;
    if (!nama) return res.status(400).json({ error: 'Nama purchaser wajib diisi.' });
    try {
      const client = await pool.connect();
      let result;
      try {
        await client.query('BEGIN');
        result = await client.query(`INSERT INTO purchasing_purchasers (nama, user_id) VALUES ($1, $2) RETURNING id, nama, user_id, is_active`, [nama, userId]);
        const aliases = [...new Set([nama, ...(Array.isArray(req.body?.aliases) ? req.body.aliases : [])].map((value) => String(value || '').trim()).filter(Boolean))];
        for (const alias of aliases) await client.query('INSERT INTO purchasing_purchaser_aliases (purchaser_id, alias) VALUES ($1, $2)', [result.rows[0].id, alias]);
        await client.query('COMMIT');
      } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
      res.status(201).json(result.rows[0]);
    } catch (err) {
      res.status(err.code === '23505' ? 409 : 500).json({ error: err.code === '23505' ? purchaserConflictMessage(err) : err.message });
    }
  });

  router.put('/purchasers/:id', async (req, res) => {
    const nama = String(req.body?.nama || '').trim();
    if (!nama) return res.status(400).json({ error: 'Nama purchaser wajib diisi.' });
    try {
      const client = await pool.connect();
      let result;
      try {
        await client.query('BEGIN');
        result = await client.query(`
        UPDATE purchasing_purchasers
           SET nama = $1, user_id = $2, is_active = $3, updated_at = CURRENT_TIMESTAMP
         WHERE id = $4 RETURNING id, nama, user_id, is_active
      `, [nama, req.body?.user_id || null, req.body?.is_active !== false, req.params.id]);
        if (result.rowCount) {
          await client.query('DELETE FROM purchasing_purchaser_aliases WHERE purchaser_id = $1', [req.params.id]);
          const aliases = [...new Set([nama, ...(Array.isArray(req.body?.aliases) ? req.body.aliases : [])].map((value) => String(value || '').trim()).filter(Boolean))];
          for (const alias of aliases) await client.query('INSERT INTO purchasing_purchaser_aliases (purchaser_id, alias) VALUES ($1, $2)', [req.params.id, alias]);
        }
        await client.query('COMMIT');
      } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
      if (!result.rowCount) return res.status(404).json({ error: 'Purchaser tidak ditemukan.' });
      res.json(result.rows[0]);
    } catch (err) {
      res.status(err.code === '23505' ? 409 : 500).json({ error: err.code === '23505' ? purchaserConflictMessage(err) : err.message });
    }
  });

  // GET /api/purchasing/po — baca dari DB (cepat, tidak memanggil Akurasi)
  router.get('/po', async (req, res) => {
    try {
      const { search, status, status_r: statusR } = req.query;
      const page = Math.max(1, Number(req.query.page) || 1);
      const allowedSortColumns = new Set([
        'tgl_po', 'periode', 'no_po', 'kode', 'nama_pemasok', 'purchaser',
        'tgl_perkiraan', 'tgl_bpb', 'limit_hari', 'status_r', 'status',
        'mata_uang', 'revisi', 'jumlah_pesanan', 'top', 'no_so', 'no_pr'
      ]);
      const requestedSort = String(req.query.sort_by || 'tgl_po');
      const sortBy = allowedSortColumns.has(requestedSort) ? requestedSort : 'tgl_po';
      const sortDir = String(req.query.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 25));
      const offset = (page - 1) * limit;

      const where = [];
      const values = [];
      const filterColumns = new Set([
        'tgl_po', 'periode', 'no_po', 'kode', 'nama_pemasok', 'purchaser',
        'tgl_perkiraan', 'tgl_bpb', 'limit_hari', 'status_r', 'status',
        'mata_uang', 'revisi', 'jumlah_pesanan', 'top', 'no_so', 'no_pr'
      ]);
      if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        const i = values.length;
        where.push(`(no_po ILIKE $${i} OR nama_pemasok ILIKE $${i} OR kode ILIKE $${i} OR purchaser_asli ILIKE $${i} OR no_so ILIKE $${i} OR no_pr ILIKE $${i})`);
      }
      if (status) {
        values.push(status);
        where.push(`status = $${values.length}`);
      }
      if (statusR) {
        values.push(statusR);
        where.push(`status_r = $${values.length}`);
      }
      if (req.query.filters) {
        try {
          const filters = JSON.parse(req.query.filters);
          Object.entries(filters).forEach(([column, selected]) => {
            if (!filterColumns.has(column) || !Array.isArray(selected) || !selected.length) return;
            values.push(selected);
            where.push(`CAST("${column}" AS TEXT) = ANY($${values.length})`);
          });
        } catch {
          return res.status(400).json({ error: 'Format filter tidak valid.' });
        }
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const countResult = await pool.query(`SELECT COUNT(*)::int AS total FROM ${PO_AQPA} po ${whereSql}`, values);
      const total = countResult.rows[0]?.total || 0;

      const dataResult = await pool.query(
        `SELECT no_po, tgl_po, periode, kode, nama_pemasok, purchaser, tgl_perkiraan,
                tgl_bpb, limit_hari, status_r, status, mata_uang, revisi, jumlah_pesanan,
                top, deskripsi_pajak, no_so, no_pr, synced_at
           FROM ${PO_AQPA} po
           ${whereSql}
          ORDER BY "${sortBy}" ${sortDir} NULLS LAST, no_po DESC
          LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, offset]
      );

      const syncResult = await pool.query('SELECT last_sync_at, last_sync_status, total_po FROM purchasing_po_sync WHERE id = 1');

      // Status R harus mengikuti status PO yang sekarang tersimpan, termasuk
      // memperbaiki nilai lama yang tertinggal setelah status PO berubah.
      const poRows = dataResult.rows.map((row) => {
        const status = String(row.status || '').trim().toLowerCase();
        if (status === 'menunggu' || status === 'diproses') {
          return { ...row, limit_hari: null, status_r: '-' };
        }

        const limitHari = hitungLimitHari(row.tgl_perkiraan, row.tgl_bpb);
        if (status === 'ditutup' && limitHari === null) {
          return { ...row, limit_hari: null, status_r: 'Cancelled' };
        }
        if (status === 'diterima' || status === 'sudah diterima') {
          if (limitHari === null) return { ...row, limit_hari: null, status_r: null };
          return {
            ...row,
            limit_hari: limitHari >= 0 ? 0 : Math.abs(limitHari),
            status_r: limitHari >= 0 ? 'Ontime' : 'Late'
          };
        }
        if (limitHari !== null) {
          return { ...row, limit_hari: limitHari, status_r: limitHari >= 0 ? 'Ontime' : 'Late' };
        }
        return { ...row, limit_hari: null, status_r: null };
      });

      res.json({
        data: poRows,
        meta: {
          page,
          limit,
          total,
          total_pages: Math.max(1, Math.ceil(total / limit)),
          last_sync_at: syncResult.rows[0]?.last_sync_at || null,
          last_sync_status: syncResult.rows[0]?.last_sync_status || null,
          cached: total > 0
        }
      });
    } catch (error) {
      console.error('[purchasing] Gagal membaca PO:', error.message);
      res.status(500).json({ error: `Gagal membaca data PO: ${error.message}` });
    }
  });

  // Nilai unik untuk filter corong Data PO (berasal dari seluruh data, bukan halaman aktif)
  router.get('/po/filter-values', async (req, res) => {
    const columns = new Set(['tgl_po', 'periode', 'no_po', 'kode', 'nama_pemasok', 'purchaser', 'tgl_perkiraan', 'tgl_bpb', 'limit_hari', 'status_r', 'status', 'mata_uang', 'revisi', 'top', 'no_so', 'no_pr']);
    const column = String(req.query.column || '');
    if (!columns.has(column)) return res.status(400).json({ error: 'Kolom filter tidak valid.' });
    try {
      const result = column === 'purchaser'
        ? await pool.query('SELECT nama AS value FROM purchasing_purchasers WHERE is_active = TRUE ORDER BY nama')
        : await pool.query(`SELECT DISTINCT CAST("${column}" AS TEXT) AS value FROM ${PO_AQPA} po WHERE "${column}" IS NOT NULL AND TRIM(CAST("${column}" AS TEXT)) <> '' ORDER BY value`);
      res.json({ data: result.rows.map((row) => row.value) });
    } catch (error) {
      res.status(500).json({ error: `Gagal memuat nilai filter: ${error.message}` });
    }
  });

  let syncInProgress = false;
  const natsStatus = { connected: false, last_message_at: null, last_error: null, antrean: 0 };

  // Sync parsial yang dipicu kejadian (NATS tersambung lagi / pesan massal), paling
  // sering sekali per 5 menit supaya koneksi yang naik-turun tidak membebani Akurasi.
  let syncKejadianTerakhir = 0;
  let syncKejadianTimer = null;
  const mintaSyncSusulan = () => {
    if (syncKejadianTimer) return;
    const jeda = Math.max(0, syncKejadianTerakhir + NATS_SYNC_JEDA_MS - Date.now());
    syncKejadianTimer = setTimeout(() => {
      syncKejadianTimer = null;
      syncKejadianTerakhir = Date.now();
      if (!mulaiSync('terbaru')) mintaSyncSusulan();
    }, jeda);
    syncKejadianTimer.unref();
  };

  // PO dari NATS dikumpulkan sebentar agar pesan beruntun untuk PO yang sama cukup
  // satu kali ke Akurasi, dan tetap di antrean bila Akurasi sedang error.
  const antreanNats = new Map();
  let prosesNatsAktif = false;
  let prosesNatsTimer = null;
  const jadwalkanNats = (jeda) => {
    clearTimeout(prosesNatsTimer);
    prosesNatsTimer = setTimeout(prosesAntreanNats, jeda);
    prosesNatsTimer.unref();
  };
  async function prosesAntreanNats() {
    if (prosesNatsAktif) return;
    prosesNatsAktif = true;
    let cobaLagi = false;
    try {
      for (const noPo of [...antreanNats.keys()]) {
        const tugas = antreanNats.get(noPo);
        antreanNats.delete(noPo);
        try {
          const poList = (await fetchPoFromAkurasi(noPo)).filter((po) => po.no_po === noPo);
          if (!poList.length) throw new Error(`Akurasi API 404: ${noPo} tidak ditemukan`);
          const hasil = await simpanKeDatabase(pool, poList);
          if (hasil.fail) console.error('[purchasing] PO dari NATS ditolak database:', noPo);
          natsStatus.last_error = null;
        } catch (error) {
          natsStatus.last_error = error.message;
          const tidakAda = /^Akurasi API 404\b/.test(error.message);
          // PO baru kadang belum terbaca di API; setelah 5 kali dianggap memang tidak ada.
          if (tidakAda && tugas.percobaan >= 4) {
            console.error('[purchasing] PO dari NATS dilepas:', error.message);
            continue;
          }
          cobaLagi = true;
          const cadangan = tidakAda ? null : poCadanganDariPesan(tugas.rows);
          if (cadangan) {
            await simpanKeDatabase(pool, cadangan)
              .catch((gagal) => console.error('[purchasing] Gagal menyimpan data sementara:', noPo, '|', gagal.message));
          }
          // Pesan yang lebih baru untuk PO ini bisa sudah masuk; jangan ditimpa.
          if (!antreanNats.has(noPo)) antreanNats.set(noPo, { rows: cadangan ? [] : tugas.rows, percobaan: tugas.percobaan + 1 });
          // Tanpa cadangan, percuma meneruskan ke PO lain saat Akurasi sedang error.
          if (!tidakAda && !cadangan) break;
        }
      }
    } finally {
      prosesNatsAktif = false;
      natsStatus.antrean = antreanNats.size;
      if (antreanNats.size) jadwalkanNats(cobaLagi ? NATS_COBA_LAGI_MS : NATS_KUMPUL_MS);
    }
  }

  let formatNatsTercatat = false;
  const terimaPesanNats = (message) => {
    const payload = JSON.parse(StringCodec().decode(message.data));
    const perPo = bacaPesanNats(payload);
    if (!formatNatsTercatat) {
      formatNatsTercatat = true;
      const contoh = [...perPo.values()][0]?.[0];
      console.log(`[purchasing] Format pesan NATS: ${perPo.size} PO, kolom: ${contoh ? Object.keys(contoh).join(', ') : '(hanya nomor)'}`);
    }
    if (!perPo.size) throw new Error('Pesan NATS tidak memiliki nomor PO yang dikenali');
    natsStatus.last_message_at = new Date().toISOString();
    const aqpa = [...perPo].filter(([noPo]) => noPo.startsWith('AI-'));
    if (!aqpa.length) return;
    if (aqpa.length > NATS_MAKS_PO_PER_PESAN) {
      mintaSyncSusulan();
      return;
    }
    aqpa.forEach(([noPo, rows]) => antreanNats.set(noPo, { rows, percobaan: 0 }));
    natsStatus.antrean = antreanNats.size;
    jadwalkanNats(NATS_KUMPUL_MS);
  };

  const natsTersambung = () => {
    natsStatus.connected = true;
    natsStatus.last_error = null;
    console.log('[purchasing] NATS terhubung');
    // NATS tidak menyimpan pesan selama terputus, jadi susul lewat sync parsial.
    mintaSyncSusulan();
    if (antreanNats.size) jadwalkanNats(NATS_KUMPUL_MS);
  };
  const natsTerputus = (alasan) => {
    // Catat sekali saja: di luar jaringan kantor kondisi ini normal dan berlangsung lama.
    if (natsStatus.connected || natsStatus.last_error !== alasan) console.warn('[purchasing] NATS tidak terhubung:', alasan);
    natsStatus.connected = false;
    natsStatus.last_error = alasan;
  };

  if (process.env.NATS_URL && process.env.NATS_PURCHASE_ORDER_LIST_SUBJECT) {
    (async function listenNats() {
      let jeda = 5000;
      while (true) {
        try {
          const nc = await connectNats({ servers: process.env.NATS_URL, maxReconnectAttempts: -1, reconnectTimeWait: 5000, timeout: 10000 });
          jeda = 5000;
          const subscription = nc.subscribe(process.env.NATS_PURCHASE_ORDER_LIST_SUBJECT);
          natsTersambung();
          (async () => {
            for await (const status of nc.status()) {
              if (status.type === 'disconnect') natsTerputus('Koneksi ke server NATS terputus');
              if (status.type === 'reconnect') natsTersambung();
            }
          })().catch((error) => natsTerputus(error.message));
          for await (const message of subscription) {
            try { terimaPesanNats(message); }
            catch (error) {
              natsStatus.last_error = error.message;
              console.error('[purchasing] Pesan NATS diabaikan:', error.message);
            }
          }
          natsTerputus('Langganan NATS berakhir');
          await nc.close();
        } catch (error) {
          natsTerputus(error.message);
        }
        await tunggu(jeda);
        jeda = Math.min(jeda * 2, 60000);
      }
    })();
  } else {
    console.warn('[purchasing] NATS tidak aktif: isi NATS_URL dan NATS_PURCHASE_ORDER_LIST_SUBJECT di environment');
  }

  // GET /api/purchasing/sync-status — pantau progres sinkronisasi latar belakang
  router.get('/sync-status', async (req, res) => {
    try {
      const result = await pool.query(
        'SELECT last_sync_at, last_sync_status, last_sync_message, total_po FROM purchasing_po_sync WHERE id = 1'
      );
      const row = result.rows[0] || {};
      res.json({
        running: syncInProgress,
        last_sync_at: row.last_sync_at || null,
        last_sync_status: row.last_sync_status || null,
        last_sync_message: row.last_sync_message || null,
        total_po: row.total_po || 0,
        versi_data: `${versiAwal}-${versiUrut}`,
        nats: natsStatus
      });
    } catch (error) {
      res.status(500).json({ error: `Gagal memeriksa status sync: ${error.message}` });
    }
  });

  const jalankanSync = async (mode) => {
    const total = { changed: 0, unchanged: 0, fail: 0 };
    const simpan = async (poList) => {
      const hasil = await simpanKeDatabase(pool, poList);
      Object.keys(total).forEach((key) => { total[key] += hasil[key]; });
    };
    try {
      await pool.query(
        `UPDATE purchasing_po_sync SET last_sync_status = 'running', last_sync_message = $1 WHERE id = 1`,
        [mode === 'semua' ? 'Sedang menyinkronkan semua PO...' : 'Sedang menyinkronkan PO terbaru...']
      );
      const sejak = mode === 'semua'
        ? null
        : new Date(Date.now() - SYNC_TERBARU_HARI * 86400000).toISOString().slice(0, 10);
      await ambilPoBertahap({ sejak, onPo: simpan });

      let gagalDiambil = 0;
      let tidakDitemukan = 0;
      if (sejak) {
        // PO lama yang belum selesai masih bisa berubah, jadi diambil satu per satu.
        const lama = await pool.query(
          `SELECT no_po FROM ${PO_AQPA} po WHERE status = ANY($1) AND (tgl_po < $2::date OR tgl_po IS NULL) ORDER BY no_po`,
          [STATUS_BELUM_SELESAI, sejak]
        );
        const antrean = lama.rows.map((row) => row.no_po);
        await Promise.all(Array.from({ length: 4 }, async () => {
          while (antrean.length) {
            const noPo = antrean.shift();
            try {
              const poList = (await fetchPoFromAkurasi(noPo)).filter((po) => po.no_po === noPo);
              if (poList.length) await simpan(poList);
              else tidakDitemukan += 1;
            } catch (error) {
              // PO yang sudah dihapus di Akurasi bukan kegagalan sync.
              if (/^Akurasi API 404\b/.test(error.message)) {
                tidakDitemukan += 1;
                continue;
              }
              gagalDiambil += 1;
              // Akurasi sedang bermasalah: jangan habiskan waktu menunggu sisanya.
              if (gagalDiambil >= 10) antrean.length = 0;
              console.error('[purchasing] Gagal memperbarui PO lama:', noPo, '|', error.message);
            }
          }
        }));
      }

      const label = mode === 'semua' ? 'Sync semua' : 'Sync terbaru';
      const gagal = total.fail + gagalDiambil;
      const pesan = `${label}: ${total.changed} PO ditambahkan/diperbarui, ${total.unchanged} tidak berubah${tidakDitemukan ? `, ${tidakDitemukan} tidak ditemukan di Akurasi` : ''}${gagal ? `, ${gagal} gagal` : ''}`;
      if (gagal) await catatSyncGagal(pool, pesan);
      else await catatSyncSukses(pool, pesan);
    } catch (error) {
      console.error('[purchasing] Gagal sync:', error.message);
      await catatSyncGagal(pool, error.message);
    } finally {
      syncInProgress = false;
    }
  };

  const mulaiSync = (mode) => {
    if (syncInProgress) return false;
    syncInProgress = true;
    jalankanSync(mode);
    return true;
  };

  if (SYNC_INTERVAL_MIN > 0) {
    setInterval(() => mulaiSync('terbaru'), SYNC_INTERVAL_MIN * 60 * 1000).unref();
  }

  // POST /api/purchasing/sync — latar belakang agar tidak terkena timeout proxy (524).
  // mode: 'terbaru' (parsial) atau 'semua'.
  router.post('/sync', (req, res) => {
    const mode = req.body?.mode ?? 'semua';
    if (!['terbaru', 'semua'].includes(mode)) return res.status(400).json({ error: 'Mode sync tidak valid.' });
    const dimulai = mulaiSync(mode);
    return res.status(202).json({
      success: true,
      running: true,
      message: dimulai ? 'Sinkronisasi PO dimulai di latar belakang.' : 'Sinkronisasi PO lain sedang berjalan.'
    });
  });

  // POST /api/purchasing/sync/po/:noPo — perbarui satu PO
  router.post('/sync/po/:noPo', async (req, res) => {
    const noPo = String(req.params.noPo || '').trim().toUpperCase();
    if (!/^AI-[A-Z0-9-]+$/.test(noPo)) return res.status(400).json({ error: 'Nomor PO harus berawalan AI-.' });
    let poList;
    try {
      poList = (await fetchPoFromAkurasi(noPo)).filter((po) => po.no_po === noPo);
    } catch (error) {
      console.error('[purchasing] Gagal mengambil PO:', noPo, '|', error.message);
      return res.status(502).json({ error: `Gagal mengambil ${noPo} dari Akurasi: ${error.message}` });
    }
    if (!poList.length) return res.status(404).json({ error: `${noPo} tidak ditemukan di Akurasi.` });
    try {
      const hasil = await simpanKeDatabase(pool, poList);
      if (hasil.fail) throw new Error('data PO ditolak database');
      const tampil = await pool.query(`SELECT 1 FROM ${PO_AQPA} po WHERE no_po = $1`, [noPo]);
      return res.json({ no_po: noPo, berubah: hasil.changed > 0, tampil: tampil.rows.length > 0, purchaser: poList[0].purchaser });
    } catch (error) {
      return res.status(500).json({ error: `Gagal menyimpan ${noPo}: ${error.message}` });
    }
  });

  // GET /api/purchasing/po/:noPo — detail satu PO dari Akurasi (semua item)
  router.get('/po/:noPo', async (req, res) => {
    try {
      const data = await fetchAkurasi(`/pembelian/${encodeURIComponent(req.params.noPo)}`);
      res.json({ data });
    } catch (error) {
      console.error('[purchasing] Gagal memuat detail PO:', error.message);
      res.status(502).json({ error: `Gagal mengambil detail PO: ${error.message}` });
    }
  });

  // GET /api/purchasing/document-po — daftar PO beserta status kelengkapan dokumen
  router.get('/document-po', async (req, res) => {
    try {
      const { search, status_doc: statusDoc, periode } = req.query;
      const minNominal = Number(req.query.min_nominal);
      const maxNominal = Number(req.query.max_nominal);
      const page = Math.max(1, Number(req.query.page) || 1);
      const allowedDocumentSortColumns = new Set([
        'tgl_po', 'periode', 'no_po', 'kode', 'nama_pemasok',
        'jumlah_pesanan', 'purchaser', 'tgl_bpb',
        'bpb', 'sj', 'inv', 'fp', 'finish',
        'aktual', 'status_doc', 'tgl_finish', 'keterangan'
      ]);
      const requestedDocumentSort = String(req.query.sort_by || 'tgl_po');
      const documentSortBy = allowedDocumentSortColumns.has(requestedDocumentSort)
        ? requestedDocumentSort
        : 'tgl_po';
      const documentSortDir = String(req.query.sort_dir || 'desc').toLowerCase() === 'asc'
        ? 'ASC'
        : 'DESC';
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 25));
      const offset = (page - 1) * limit;

      const where = [];
      const values = [];
      if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        const i = values.length;
        where.push(`(p.no_po ILIKE $${i} OR p.nama_pemasok ILIKE $${i} OR p.kode ILIKE $${i} OR p.purchaser_asli ILIKE $${i} OR COALESCE(d.keterangan, '') ILIKE $${i})`);
      }
      if (statusDoc) {
        values.push(statusDoc);
        where.push(`COALESCE(d.status_doc, 'Open') = $${values.length}`);
      }
      if (periode) {
        values.push(periode);
        where.push(`p.periode = $${values.length}`);
      }
      if (Number.isFinite(minNominal)) {
        values.push(minNominal);
        where.push(`p.jumlah_pesanan >= $${values.length}`);
      }
      if (Number.isFinite(maxNominal)) {
        values.push(maxNominal);
        where.push(`p.jumlah_pesanan <= $${values.length}`);
      }
      if (req.query.filters) {
        const filterExpressions = {
          tgl_po: 'p.tgl_po', periode: 'p.periode', no_po: 'p.no_po', kode: 'p.kode',
          nama_pemasok: 'p.nama_pemasok', purchaser: 'p.purchaser',
          tgl_bpb: 'p.tgl_bpb',
          bpb: "CASE WHEN COALESCE(d.bpb, false) THEN 'Lengkap' ELSE 'Belum' END",
          sj: "CASE WHEN COALESCE(d.sj, false) THEN 'Lengkap' ELSE 'Belum' END",
          inv: "CASE WHEN COALESCE(d.inv, false) THEN 'Lengkap' ELSE 'Belum' END",
          fp: "CASE WHEN COALESCE(d.fp, false) THEN 'Lengkap' ELSE 'Belum' END",
          finish: "CASE WHEN COALESCE(d.finish, false) THEN 'Lengkap' ELSE 'Belum' END",
          aktual: 'COALESCE(d.aktual, p.status_r)',
          status_doc: "COALESCE(d.status_doc, 'Open')",
          tgl_finish: 'd.tgl_finish', keterangan: "COALESCE(d.keterangan, '')"
        };
        const filters = JSON.parse(req.query.filters);
        Object.entries(filters).forEach(([column, selectedValues]) => {
          const expression = filterExpressions[column];
          if (!expression || !Array.isArray(selectedValues) || !selectedValues.length) return;
          values.push(selectedValues);
          where.push(`CAST(${expression} AS TEXT) = ANY($${values.length})`);
        });
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const countResult = await pool.query(
        `SELECT COUNT(*)::int AS total
           FROM ${PO_AQPA} p
           LEFT JOIN purchasing_document_po d ON d.no_po = p.no_po
           ${whereSql}`,
        values
      );
      const total = countResult.rows[0]?.total || 0;

      const dataResult = await pool.query(
        `SELECT p.no_po,
                p.tgl_po,
                p.periode,
                p.kode,
                p.nama_pemasok,
                p.jumlah_pesanan,
                p.purchaser,
                p.tgl_bpb,
                v.tgl_mulai_countdown_dokumen,
                p.status AS status_po,
                p.status_r AS status_r_po,
                COALESCE(d.bpb, false) AS bpb,
                COALESCE(d.sj, false) AS sj,
                COALESCE(d.inv, false) AS inv,
                COALESCE(d.fp, false) AS fp,
                COALESCE(d.finish, false) AS finish,
                COALESCE(d.aktual, p.status_r) AS aktual,
                COALESCE(d.status_doc, 'Open') AS status_doc,
                d.tgl_finish,
                COALESCE(d.keterangan, '') AS keterangan,
                d.updated_at
           FROM ${PO_AQPA} p
           LEFT JOIN purchasing_document_po d ON d.no_po = p.no_po
           LEFT JOIN purchasing_vendors v ON v.id = p.vendor_id
           ${whereSql}
          ORDER BY "${documentSortBy}" ${documentSortDir} NULLS LAST, p.no_po DESC
          LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, offset]
      );

      res.json({
        data: dataResult.rows,
        meta: {
          page,
          limit,
          total,
          total_pages: Math.max(1, Math.ceil(total / limit))
        }
      });
    } catch (error) {
      console.error('[purchasing] Gagal memuat document PO:', error.message);
      res.status(500).json({ error: 'Gagal memuat data Document PO dari database.' });
    }
  });

  router.get('/document-po/filter-values', async (req, res) => {
    const expressions = {
      tgl_po: 'p.tgl_po', periode: 'p.periode', no_po: 'p.no_po', kode: 'p.kode',
      nama_pemasok: 'p.nama_pemasok', purchaser: 'p.purchaser',
      tgl_bpb: 'p.tgl_bpb',
      bpb: "CASE WHEN COALESCE(d.bpb, false) THEN 'Lengkap' ELSE 'Belum' END",
      sj: "CASE WHEN COALESCE(d.sj, false) THEN 'Lengkap' ELSE 'Belum' END",
      inv: "CASE WHEN COALESCE(d.inv, false) THEN 'Lengkap' ELSE 'Belum' END",
      fp: "CASE WHEN COALESCE(d.fp, false) THEN 'Lengkap' ELSE 'Belum' END",
      finish: "CASE WHEN COALESCE(d.finish, false) THEN 'Lengkap' ELSE 'Belum' END",
      aktual: 'COALESCE(d.aktual, p.status_r)',
      status_doc: "COALESCE(d.status_doc, 'Open')",
      tgl_finish: 'd.tgl_finish', keterangan: "COALESCE(d.keterangan, '')"
    };
    const column = String(req.query.column || '');
    const expression = expressions[column];
    if (!expression) return res.status(400).json({ error: 'Kolom filter tidak valid.' });
    try {
      const result = await pool.query(`
        SELECT DISTINCT CAST(${expression} AS TEXT) AS value
        FROM ${PO_AQPA} p
        LEFT JOIN purchasing_document_po d ON d.no_po = p.no_po
        WHERE ${expression} IS NOT NULL
          AND TRIM(CAST(${expression} AS TEXT)) <> ''
        ORDER BY value
      `);
      res.json({ data: result.rows.map((row) => row.value) });
    } catch (error) {
      res.status(500).json({ error: `Gagal memuat value filter: ${error.message}` });
    }
  });

  // PATCH /api/purchasing/document-po/:noPo — simpan/update status dokumen PO
  router.patch('/document-po/:noPo', async (req, res) => {
    try {
      const { noPo } = req.params;
      let {
        bpb = false,
        sj = false,
        inv = false,
        fp = false,
        finish = false,
        aktual = null,
        status_doc: statusDoc = 'Open',
        tgl_finish: tglFinish = null,
        keterangan = ''
      } = req.body || {};

      // Izin checklist hanya mencakup centang dokumen; kolom lain tetap dari database.
      if (req.body?.checklist_only === true) {
        const lama = (await pool.query(
          'SELECT aktual, status_doc, tgl_finish::text AS tgl_finish, keterangan FROM purchasing_document_po WHERE no_po = $1',
          [noPo]
        )).rows[0];
        aktual = lama?.aktual ?? null;
        keterangan = lama?.keterangan ?? '';
        tglFinish = finish ? lama?.tgl_finish ?? null : null;
        statusDoc = finish ? 'Finish' : lama?.status_doc === 'Finish' ? 'Proses' : lama?.status_doc ?? 'Open';
      }

      const resolvedTglFinish = finish ? (tglFinish || new Date().toISOString().slice(0, 10)) : (tglFinish || null);

      const result = await pool.query(
        `INSERT INTO purchasing_document_po (
           no_po, bpb, sj, inv, fp, finish, aktual, status_doc, tgl_finish, keterangan, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CURRENT_TIMESTAMP)
         ON CONFLICT (no_po) DO UPDATE SET
           bpb = EXCLUDED.bpb,
           sj = EXCLUDED.sj,
           inv = EXCLUDED.inv,
           fp = EXCLUDED.fp,
           finish = EXCLUDED.finish,
           aktual = EXCLUDED.aktual,
           status_doc = EXCLUDED.status_doc,
           tgl_finish = EXCLUDED.tgl_finish,
           keterangan = EXCLUDED.keterangan,
           updated_at = CURRENT_TIMESTAMP
         RETURNING *`,
        [
          noPo,
          Boolean(bpb),
          Boolean(sj),
          Boolean(inv),
          Boolean(fp),
          Boolean(finish),
          aktual || null,
          statusDoc || 'Open',
          resolvedTglFinish,
          keterangan || ''
        ]
      );

      const data = result.rows[0];
      // Tanpa nilai manual, Aktual mengikuti status PO yang sudah tampil di layar.
      if (data.aktual === null) delete data.aktual;
      res.json({ data });
    } catch (error) {
      console.error('[purchasing] Gagal update document PO:', error.message);
      res.status(500).json({ error: 'Gagal menyimpan perubahan Document PO.' });
    }
  });

  // ==================== VENDOR DIRECTORY ====================
  router.get('/vendors', async (req, res) => {
    try {
      const { search, status } = req.query;
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 25));
      const offset = (page - 1) * limit;

      const where = [];
      const values = [];
      if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        const i = values.length;
        where.push(`(v.nama_vendor ILIKE $${i} OR COALESCE(v.kode_vendor,'') ILIKE $${i} OR COALESCE(v.kategori,'') ILIKE $${i} OR COALESCE(v.pic_vendor,'') ILIKE $${i})`);
      }
      if (status) {
        values.push(status);
        where.push(`v.status = $${values.length}`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const countRes = await pool.query(`SELECT COUNT(*)::int AS total FROM purchasing_vendors v ${whereSql}`, values);
      const total = countRes.rows[0]?.total || 0;

      const dataRes = await pool.query(
        `WITH selected_vendors AS (
           SELECT v.*
             FROM purchasing_vendors v
             ${whereSql}
            ORDER BY v.nama_vendor ASC
            LIMIT $${values.length + 1} OFFSET $${values.length + 2}
         )
         SELECT v.*,
                COALESCE(po.total_po, 0) AS total_po,
                COALESCE(po.total_nominal, 0) AS total_nominal
           FROM selected_vendors v
           LEFT JOIN LATERAL (
             SELECT COUNT(*)::int AS total_po,
                    COALESCE(SUM(p.jumlah_pesanan), 0)::numeric AS total_nominal
               FROM ${PO_AQPA} p
              WHERE p.vendor_id = v.id
           ) po ON TRUE
          ORDER BY v.nama_vendor ASC`,
        [...values, limit, offset]
      );

      res.json({
        data: dataRes.rows,
        meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) }
      });
    } catch (error) {
      console.error('[purchasing] Gagal memuat vendors:', error.message);
      res.status(500).json({ error: 'Gagal memuat data Vendor Directory.' });
    }
  });

  router.post('/vendors', async (req, res) => {
    try {
      const {
        kode_vendor, nama_vendor, kategori, pic_vendor, telepon, email, alamat, status = 'Aktif', catatan,
        top, ket_top, purchaser, pajak_1, pajak_2, dihentikan = false, sosialisasi = false,
        form_pendaftaran = false, k3l = false, uji_kelayakan = false, form_kuesioner = false,
        pakta_integritas = false, finish = false, vendor_masuk, tgl_mulai_countdown_dokumen
      } = req.body || {};
      if (!nama_vendor || !String(nama_vendor).trim()) {
        return res.status(400).json({ error: 'Nama vendor wajib diisi.' });
      }
      const result = await pool.query(
        `INSERT INTO purchasing_vendors (
           kode_vendor, nama_vendor, kategori, pic_vendor, telepon, email, alamat, status, catatan,
           top, ket_top, purchaser, pajak_1, pajak_2, dihentikan, sosialisasi,
           form_pendaftaran, k3l, uji_kelayakan, form_kuesioner, pakta_integritas, finish, vendor_masuk,
           tgl_mulai_countdown_dokumen
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
         RETURNING *`,
        [
          kode_vendor || null, String(nama_vendor).trim(), kategori || null, pic_vendor || null,
          telepon || null, email || null, alamat || null, status || 'Aktif', catatan || null,
          top || null, ket_top || null, purchaser || null, pajak_1 || null, pajak_2 || null,
          Boolean(dihentikan), Boolean(sosialisasi), Boolean(form_pendaftaran), Boolean(k3l),
          Boolean(uji_kelayakan), Boolean(form_kuesioner), Boolean(pakta_integritas), Boolean(finish),
          vendor_masuk || null, tgl_mulai_countdown_dokumen || null
        ]
      );
      res.status(201).json({ data: result.rows[0] });
    } catch (error) {
      console.error('[purchasing] Gagal tambah vendor:', error.message);
      res.status(500).json({ error: error.code === '23505' ? 'Nama vendor sudah terdaftar.' : 'Gagal menambahkan vendor.' });
    }
  });

  router.patch('/vendors/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const {
        kode_vendor, nama_vendor, kategori, pic_vendor, telepon, email, alamat, status, catatan,
        top, ket_top, purchaser, pajak_1, pajak_2, dihentikan, sosialisasi,
        form_pendaftaran, k3l, uji_kelayakan, form_kuesioner, pakta_integritas, finish, vendor_masuk,
        tgl_mulai_countdown_dokumen
      } = req.body || {};
      const result = await pool.query(
        `UPDATE purchasing_vendors
            SET kode_vendor = COALESCE($1, kode_vendor),
                nama_vendor = COALESCE($2, nama_vendor),
                kategori = COALESCE($3, kategori),
                pic_vendor = COALESCE($4, pic_vendor),
                telepon = COALESCE($5, telepon),
                email = COALESCE($6, email),
                alamat = COALESCE($7, alamat),
                status = COALESCE($8, status),
                catatan = COALESCE($9, catatan),
                top = COALESCE($10, top),
                ket_top = COALESCE($11, ket_top),
                purchaser = COALESCE($12, purchaser),
                pajak_1 = COALESCE($13, pajak_1),
                pajak_2 = COALESCE($14, pajak_2),
                dihentikan = COALESCE($15, dihentikan),
                sosialisasi = COALESCE($16, sosialisasi),
                form_pendaftaran = COALESCE($17, form_pendaftaran),
                k3l = COALESCE($18, k3l),
                uji_kelayakan = COALESCE($19, uji_kelayakan),
                form_kuesioner = COALESCE($20, form_kuesioner),
                pakta_integritas = COALESCE($21, pakta_integritas),
                finish = COALESCE($22, finish),
                vendor_masuk = $23,
                tgl_mulai_countdown_dokumen = $24,
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $25
          RETURNING *`,
        [
          kode_vendor ?? null, nama_vendor ?? null, kategori ?? null, pic_vendor ?? null,
          telepon ?? null, email ?? null, alamat ?? null, status ?? null, catatan ?? null,
          top ?? null, ket_top ?? null, purchaser ?? null, pajak_1 ?? null, pajak_2 ?? null,
          dihentikan ?? null, sosialisasi ?? null, form_pendaftaran ?? null, k3l ?? null,
          uji_kelayakan ?? null, form_kuesioner ?? null, pakta_integritas ?? null, finish ?? null,
          vendor_masuk || null, tgl_mulai_countdown_dokumen || null, id
        ]
      );
      if (!result.rows.length) return res.status(404).json({ error: 'Vendor tidak ditemukan.' });
      res.json({ data: result.rows[0] });
    } catch (error) {
      console.error('[purchasing] Gagal update vendor:', error.message);
      res.status(500).json({ error: 'Gagal memperbarui data vendor.' });
    }
  });

  // ==================== SELEKSI VENDOR ====================
  router.get('/seleksi-vendor', async (req, res) => {
    try {
      const { search, status } = req.query;
      const minNominal = Number(req.query.min_nominal || 10000000);
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 25));
      const offset = (page - 1) * limit;

      const where = [];
      const values = [];
      where.push(`p.no_po ILIKE 'AI-S%'`);
      where.push(`p.nama_pemasok NOT ILIKE '%GRAND TWINS ENGINEERING%'`);
      if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        const i = values.length;
        where.push(`(p.no_po ILIKE $${i} OR p.nama_pemasok ILIKE $${i} OR p.kode ILIKE $${i} OR p.purchaser_asli ILIKE $${i} OR COALESCE(s.ket,'') ILIKE $${i})`);
      }
      if (status) {
        values.push(status);
        where.push(`p.status = $${values.length}`);
      }
      if (Number.isFinite(minNominal)) {
        values.push(minNominal);
        where.push(`p.jumlah_pesanan > $${values.length}`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const countRes = await pool.query(
        `SELECT COUNT(*)::int AS total FROM ${PO_AQPA} p LEFT JOIN purchasing_seleksi_vendor s ON s.no_po = p.no_po ${whereSql}`,
        values
      );
      const total = countRes.rows[0]?.total || 0;

      const dataRes = await pool.query(
        `SELECT p.no_po, p.tgl_po, p.periode, p.kode, p.nama_pemasok, p.purchaser,
                p.status, p.mata_uang, p.revisi, p.jumlah_pesanan, p.top, p.deskripsi_pajak,
                s.seleksi, s.pembanding, s.uji_kelayakan, s.pakta_integritas,
                s.ada_tidak_ada, s.ket, s.pembanding_2, s.updated_at
           FROM ${PO_AQPA} p
           LEFT JOIN purchasing_seleksi_vendor s ON s.no_po = p.no_po
           ${whereSql}
          ORDER BY p.tgl_po DESC NULLS LAST, p.no_po DESC
          LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, offset]
      );

      res.json({
        data: dataRes.rows,
        meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) }
      });
    } catch (error) {
      console.error('[purchasing] Gagal memuat seleksi vendor:', error.message);
      res.status(500).json({ error: 'Gagal memuat data Seleksi Vendor.' });
    }
  });

  router.patch('/seleksi-vendor/:noPo', async (req, res) => {
    try {
      const { noPo } = req.params;
      const { seleksi, pembanding, uji_kelayakan, pakta_integritas, ada_tidak_ada, ket, pembanding_2 } = req.body || {};
      const result = await pool.query(
        `INSERT INTO purchasing_seleksi_vendor (
           no_po, seleksi, pembanding, uji_kelayakan, pakta_integritas, ada_tidak_ada, ket, pembanding_2, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,CURRENT_TIMESTAMP)
         ON CONFLICT (no_po) DO UPDATE SET
           seleksi = EXCLUDED.seleksi,
           pembanding = EXCLUDED.pembanding,
           uji_kelayakan = EXCLUDED.uji_kelayakan,
           pakta_integritas = EXCLUDED.pakta_integritas,
           ada_tidak_ada = EXCLUDED.ada_tidak_ada,
           ket = EXCLUDED.ket,
           pembanding_2 = EXCLUDED.pembanding_2,
           updated_at = CURRENT_TIMESTAMP
         RETURNING *`,
        [noPo, seleksi || null, pembanding || null, uji_kelayakan || null, pakta_integritas || null, ada_tidak_ada || null, ket || null, pembanding_2 || null]
      );
      res.json({ data: result.rows[0] });
    } catch (error) {
      console.error('[purchasing] Gagal update seleksi vendor:', error.message);
      res.status(500).json({ error: 'Gagal menyimpan Seleksi Vendor.' });
    }
  });

  // ==================== KLAIM VENDOR ====================
  router.get('/klaim-vendor', async (req, res) => {
    try {
      const { search, status } = req.query;
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 25));
      const offset = (page - 1) * limit;

      const where = [];
      const values = [];
      if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        const i = values.length;
        where.push(`(COALESCE(k.no_po,'') ILIKE $${i} OR COALESCE(v.nama_vendor, k.nama_vendor, '') ILIKE $${i} OR COALESCE(k.purchaser,'') ILIKE $${i} OR COALESCE(k.keterangan,'') ILIKE $${i})`);
      }
      if (status) {
        values.push(status);
        where.push(`k.status = $${values.length}`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const countRes = await pool.query(
        `SELECT COUNT(*)::int AS total FROM purchasing_klaim_vendor k LEFT JOIN purchasing_vendors v ON v.id = k.vendor_id ${whereSql}`,
        values
      );
      const total = countRes.rows[0]?.total || 0;

      const dataRes = await pool.query(
        `SELECT k.id, k.tanggal, k.no_po, k.vendor_id,
                COALESCE(v.nama_vendor, k.nama_vendor) AS nama_vendor,
                COALESCE(k.purchaser, p.purchaser) AS purchaser,
                k.keterangan, k.evidence, k.solusi, k.keterangan_2, k.tanggal_selesai, k.status, k.updated_at
           FROM purchasing_klaim_vendor k
           LEFT JOIN purchasing_po p ON p.no_po = k.no_po
           LEFT JOIN purchasing_vendors v ON v.id = COALESCE(k.vendor_id, p.vendor_id)
           ${whereSql}
          ORDER BY k.tanggal DESC, k.id DESC
          LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, offset]
      );

      res.json({
        data: dataRes.rows,
        meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) }
      });
    } catch (error) {
      console.error('[purchasing] Gagal memuat klaim vendor:', error.message);
      res.status(500).json({ error: 'Gagal memuat data Klaim Vendor.' });
    }
  });

  router.post('/klaim-vendor', async (req, res) => {
    try {
      const { tanggal, no_po, vendor_id, nama_vendor, purchaser, keterangan, evidence, solusi, keterangan_2, tanggal_selesai, status = 'Open' } = req.body || {};
      let resolvedVendorId = vendor_id || null;
      let resolvedNamaVendor = nama_vendor || null;
      let resolvedPurchaser = purchaser || null;

      if (no_po) {
        const poRes = await pool.query('SELECT vendor_id, nama_pemasok, purchaser FROM purchasing_po WHERE no_po = $1', [no_po]);
        if (poRes.rows.length) {
          resolvedVendorId = resolvedVendorId || poRes.rows[0].vendor_id;
          resolvedNamaVendor = resolvedNamaVendor || poRes.rows[0].nama_pemasok;
          resolvedPurchaser = resolvedPurchaser || poRes.rows[0].purchaser;
        }
      }

      const result = await pool.query(
        `INSERT INTO purchasing_klaim_vendor (
           tanggal, no_po, vendor_id, nama_vendor, purchaser, keterangan, evidence, solusi, keterangan_2, tanggal_selesai, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING *`,
        [
          tanggal || new Date().toISOString().slice(0, 10),
          no_po || null,
          resolvedVendorId,
          resolvedNamaVendor,
          resolvedPurchaser,
          keterangan || null,
          evidence || null,
          solusi || null,
          keterangan_2 || null,
          tanggal_selesai || null,
          status || 'Open'
        ]
      );
      res.status(201).json({ data: result.rows[0] });
    } catch (error) {
      console.error('[purchasing] Gagal tambah klaim vendor:', error.message);
      res.status(500).json({ error: 'Gagal menambahkan Klaim Vendor.' });
    }
  });

  router.patch('/klaim-vendor/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { tanggal, no_po, nama_vendor, purchaser, keterangan, evidence, solusi, keterangan_2, tanggal_selesai, status } = req.body || {};
      const result = await pool.query(
        `UPDATE purchasing_klaim_vendor
            SET tanggal = COALESCE($1, tanggal),
                no_po = COALESCE($2, no_po),
                nama_vendor = COALESCE($3, nama_vendor),
                purchaser = COALESCE($4, purchaser),
                keterangan = COALESCE($5, keterangan),
                evidence = COALESCE($6, evidence),
                solusi = COALESCE($7, solusi),
                keterangan_2 = COALESCE($8, keterangan_2),
                tanggal_selesai = $9,
                status = COALESCE($10, status),
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $11
          RETURNING *`,
        [tanggal ?? null, no_po ?? null, nama_vendor ?? null, purchaser ?? null, keterangan ?? null, evidence ?? null, solusi ?? null, keterangan_2 ?? null, tanggal_selesai || null, status ?? null, id]
      );
      if (!result.rows.length) return res.status(404).json({ error: 'Klaim vendor tidak ditemukan.' });
      res.json({ data: result.rows[0] });
    } catch (error) {
      console.error('[purchasing] Gagal update klaim vendor:', error.message);
      res.status(500).json({ error: 'Gagal memperbarui Klaim Vendor.' });
    }
  });

  // ==================== KUNJUNGAN VENDOR ====================
  router.get('/kunjungan-vendor', async (req, res) => {
    try {
      const { search } = req.query;
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 25));
      const offset = (page - 1) * limit;

      const where = [];
      const values = [];
      if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        const i = values.length;
        where.push(`(COALESCE(v.nama_vendor, k.nama_vendor, '') ILIKE $${i} OR COALESCE(k.evident, '') ILIKE $${i})`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const countRes = await pool.query(
        `SELECT COUNT(*)::int AS total FROM purchasing_kunjungan_vendor k LEFT JOIN purchasing_vendors v ON v.id = k.vendor_id ${whereSql}`,
        values
      );
      const total = countRes.rows[0]?.total || 0;

      const dataRes = await pool.query(
        `SELECT k.id, k.tanggal, k.vendor_id, COALESCE(v.nama_vendor, k.nama_vendor) AS nama_vendor, k.evident, k.updated_at
           FROM purchasing_kunjungan_vendor k
           LEFT JOIN purchasing_vendors v ON v.id = k.vendor_id
           ${whereSql}
          ORDER BY k.tanggal DESC, k.id DESC
          LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, offset]
      );

      res.json({ data: dataRes.rows, meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) } });
    } catch (error) {
      console.error('[purchasing] Gagal memuat kunjungan vendor:', error.message);
      res.status(500).json({ error: 'Gagal memuat data Kunjungan Vendor.' });
    }
  });

  router.post('/kunjungan-vendor', async (req, res) => {
    try {
      const { tanggal, vendor_id, nama_vendor, evident } = req.body || {};
      const result = await pool.query(
        `INSERT INTO purchasing_kunjungan_vendor (tanggal, vendor_id, nama_vendor, evident)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [tanggal || new Date().toISOString().slice(0, 10), vendor_id || null, nama_vendor || null, evident || null]
      );
      res.status(201).json({ data: result.rows[0] });
    } catch (error) {
      console.error('[purchasing] Gagal tambah kunjungan vendor:', error.message);
      res.status(500).json({ error: 'Gagal menambahkan Kunjungan Vendor.' });
    }
  });

  router.patch('/kunjungan-vendor/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { tanggal, nama_vendor, evident } = req.body || {};
      const result = await pool.query(
        `UPDATE purchasing_kunjungan_vendor
            SET tanggal = COALESCE($1, tanggal),
                nama_vendor = COALESCE($2, nama_vendor),
                evident = COALESCE($3, evident),
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $4 RETURNING *`,
        [tanggal ?? null, nama_vendor ?? null, evident ?? null, id]
      );
      if (!result.rows.length) return res.status(404).json({ error: 'Data tidak ditemukan.' });
      res.json({ data: result.rows[0] });
    } catch (error) {
      console.error('[purchasing] Gagal update kunjungan vendor:', error.message);
      res.status(500).json({ error: 'Gagal memperbarui Kunjungan Vendor.' });
    }
  });

  // ==================== REGISTER SMAP ====================
  router.get('/register-smap', async (req, res) => {
    try {
      const { search } = req.query;
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 25));
      const offset = (page - 1) * limit;

      const where = [];
      const values = [];
      if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        const i = values.length;
        where.push(`(COALESCE(v.nama_vendor, s.nama_vendor, '') ILIKE $${i} OR COALESCE(s.barang, '') ILIKE $${i})`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const countRes = await pool.query(
        `SELECT COUNT(*)::int AS total FROM purchasing_register_smap s LEFT JOIN purchasing_vendors v ON v.id = s.vendor_id ${whereSql}`,
        values
      );
      const total = countRes.rows[0]?.total || 0;

      const dataRes = await pool.query(
        `SELECT s.id, s.tanggal, s.vendor_id, COALESCE(v.nama_vendor, s.nama_vendor) AS nama_vendor,
                s.barang, s.qty, s.foto_fkap, s.surat_fakp, s.updated_at
           FROM purchasing_register_smap s
           LEFT JOIN purchasing_vendors v ON v.id = s.vendor_id
           ${whereSql}
          ORDER BY s.tanggal DESC, s.id DESC
          LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, offset]
      );

      res.json({ data: dataRes.rows, meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) } });
    } catch (error) {
      console.error('[purchasing] Gagal memuat register SMAP:', error.message);
      res.status(500).json({ error: 'Gagal memuat data Register SMAP.' });
    }
  });

  router.post('/register-smap', async (req, res) => {
    try {
      const { tanggal, vendor_id, nama_vendor, barang, qty = 0, foto_fkap, surat_fakp } = req.body || {};
      const result = await pool.query(
        `INSERT INTO purchasing_register_smap (tanggal, vendor_id, nama_vendor, barang, qty, foto_fkap, surat_fakp)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [tanggal || new Date().toISOString().slice(0, 10), vendor_id || null, nama_vendor || null, barang || null, Number(qty) || 0, foto_fkap || null, surat_fakp || null]
      );
      res.status(201).json({ data: result.rows[0] });
    } catch (error) {
      console.error('[purchasing] Gagal tambah register SMAP:', error.message);
      res.status(500).json({ error: 'Gagal menambahkan Register SMAP.' });
    }
  });

  router.patch('/register-smap/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { tanggal, nama_vendor, barang, qty, foto_fkap, surat_fakp } = req.body || {};
      const result = await pool.query(
        `UPDATE purchasing_register_smap
            SET tanggal = COALESCE($1, tanggal),
                nama_vendor = COALESCE($2, nama_vendor),
                barang = COALESCE($3, barang),
                qty = COALESCE($4, qty),
                foto_fkap = COALESCE($5, foto_fkap),
                surat_fakp = COALESCE($6, surat_fakp),
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $7 RETURNING *`,
        [tanggal ?? null, nama_vendor ?? null, barang ?? null, qty ?? null, foto_fkap ?? null, surat_fakp ?? null, id]
      );
      if (!result.rows.length) return res.status(404).json({ error: 'Data tidak ditemukan.' });
      res.json({ data: result.rows[0] });
    } catch (error) {
      console.error('[purchasing] Gagal update register SMAP:', error.message);
      res.status(500).json({ error: 'Gagal memperbarui Register SMAP.' });
    }
  });

  // ==================== REGISTER SML ====================
  router.get('/register-sml', async (req, res) => {
    try {
      const { search } = req.query;
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 25));
      const offset = (page - 1) * limit;

      const where = [];
      const values = [];
      if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        const i = values.length;
        where.push(`(COALESCE(s.no_po,'') ILIKE $${i} OR COALESCE(v.nama_vendor, s.nama_vendor, '') ILIKE $${i} OR COALESCE(s.purchaser,'') ILIKE $${i} OR COALESCE(s.keterangan,'') ILIKE $${i})`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const countRes = await pool.query(
        `SELECT COUNT(*)::int AS total FROM purchasing_register_sml s LEFT JOIN purchasing_vendors v ON v.id = s.vendor_id ${whereSql}`,
        values
      );
      const total = countRes.rows[0]?.total || 0;

      const dataRes = await pool.query(
        `SELECT s.id, s.tanggal, s.no_po, s.vendor_id,
                COALESCE(v.nama_vendor, s.nama_vendor) AS nama_vendor,
                COALESCE(s.purchaser, p.purchaser) AS purchaser,
                s.keterangan, s.evidence, s.updated_at
           FROM purchasing_register_sml s
           LEFT JOIN purchasing_po p ON p.no_po = s.no_po
           LEFT JOIN purchasing_vendors v ON v.id = COALESCE(s.vendor_id, p.vendor_id)
           ${whereSql}
          ORDER BY s.tanggal DESC, s.id DESC
          LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, offset]
      );

      res.json({ data: dataRes.rows, meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) } });
    } catch (error) {
      console.error('[purchasing] Gagal memuat register SML:', error.message);
      res.status(500).json({ error: 'Gagal memuat data Register SML.' });
    }
  });

  router.post('/register-sml', async (req, res) => {
    try {
      const { tanggal, no_po, vendor_id, nama_vendor, purchaser, keterangan, evidence } = req.body || {};
      let resolvedVendorId = vendor_id || null;
      let resolvedNamaVendor = nama_vendor || null;
      let resolvedPurchaser = purchaser || null;

      if (no_po) {
        const poRes = await pool.query('SELECT vendor_id, nama_pemasok, purchaser FROM purchasing_po WHERE no_po = $1', [no_po]);
        if (poRes.rows.length) {
          resolvedVendorId = resolvedVendorId || poRes.rows[0].vendor_id;
          resolvedNamaVendor = resolvedNamaVendor || poRes.rows[0].nama_pemasok;
          resolvedPurchaser = resolvedPurchaser || poRes.rows[0].purchaser;
        }
      }

      const result = await pool.query(
        `INSERT INTO purchasing_register_sml (tanggal, no_po, vendor_id, nama_vendor, purchaser, keterangan, evidence)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [tanggal || new Date().toISOString().slice(0, 10), no_po || null, resolvedVendorId, resolvedNamaVendor, resolvedPurchaser, keterangan || null, evidence || null]
      );
      res.status(201).json({ data: result.rows[0] });
    } catch (error) {
      console.error('[purchasing] Gagal tambah register SML:', error.message);
      res.status(500).json({ error: 'Gagal menambahkan Register SML.' });
    }
  });

  router.patch('/register-sml/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { tanggal, no_po, nama_vendor, purchaser, keterangan, evidence } = req.body || {};
      const result = await pool.query(
        `UPDATE purchasing_register_sml
            SET tanggal = COALESCE($1, tanggal),
                no_po = COALESCE($2, no_po),
                nama_vendor = COALESCE($3, nama_vendor),
                purchaser = COALESCE($4, purchaser),
                keterangan = COALESCE($5, keterangan),
                evidence = COALESCE($6, evidence),
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $7 RETURNING *`,
        [tanggal ?? null, no_po ?? null, nama_vendor ?? null, purchaser ?? null, keterangan ?? null, evidence ?? null, id]
      );
      if (!result.rows.length) return res.status(404).json({ error: 'Data tidak ditemukan.' });
      res.json({ data: result.rows[0] });
    } catch (error) {
      console.error('[purchasing] Gagal update register SML:', error.message);
      res.status(500).json({ error: 'Gagal memperbarui Register SML.' });
    }
  });

  // ==================== RENCANA EVALUASI VENDOR ====================
  router.get('/rencana-evaluasi', async (req, res) => {
    try {
      const { search, mode = 'evaluasi' } = req.query;
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 25));
      const offset = (page - 1) * limit;

      const where = [];
      const values = [];
      if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        where.push(`v.nama_vendor ILIKE $${values.length}`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const orderBy =
        mode === 'frekuensi'
          ? 'frekuensi_po DESC, v.nama_vendor ASC'
          : mode === 'nominal'
            ? 'jumlah_po DESC, v.nama_vendor ASC'
            : 'jumlah_po DESC, frekuensi_po DESC, v.nama_vendor ASC';

      const countRes = await pool.query(
        `SELECT COUNT(*)::int AS total FROM purchasing_vendors v ${whereSql}`,
        values
      );
      const total = countRes.rows[0]?.total || 0;

      const dataRes = await pool.query(
        `WITH agg AS (
           SELECT v.id AS vendor_id,
                  v.nama_vendor,
                  COUNT(p.no_po)::int AS frekuensi_po,
                  COALESCE(SUM(p.jumlah_pesanan), 0)::numeric AS jumlah_po,
                  e.pkp,
                  e.non_consumable,
                  e.safety_part,
                  e.kompetitor_gte,
                  e.estimasi_evaluasi,
                  COALESCE(e.purchasing, v.purchaser) AS purchasing
             FROM purchasing_vendors v
             LEFT JOIN ${PO_AQPA} p ON p.vendor_id = v.id
             LEFT JOIN purchasing_rencana_evaluasi e ON e.vendor_id = v.id
            GROUP BY v.id, v.nama_vendor, e.pkp, e.non_consumable, e.safety_part,
                     e.kompetitor_gte, e.estimasi_evaluasi, e.purchasing, v.purchaser
         ),
         totals AS (
           SELECT NULLIF(SUM(frekuensi_po), 0)::numeric AS sum_frek,
                  NULLIF(SUM(jumlah_po), 0)::numeric AS sum_nom
             FROM agg
         )
         SELECT a.*,
                ROUND((a.frekuensi_po * 100.0 / t.sum_frek), 2) AS persentase_frekuensi,
                ROUND((a.jumlah_po * 100.0 / t.sum_nom), 2) AS persentase_nominal
           FROM agg a CROSS JOIN totals t
           ${whereSql.replace(/v\.nama_vendor/g, 'a.nama_vendor')}
          ORDER BY ${orderBy.replace(/v\.nama_vendor/g, 'a.nama_vendor')}
          LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, offset]
      );

      res.json({
        data: dataRes.rows,
        meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) }
      });
    } catch (error) {
      console.error('[purchasing] Gagal memuat rencana evaluasi:', error.message);
      res.status(500).json({ error: 'Gagal memuat data Rencana Evaluasi.' });
    }
  });

  router.patch('/rencana-evaluasi/:vendorId', async (req, res) => {
    try {
      const { vendorId } = req.params;
      const { pkp, non_consumable, safety_part, kompetitor_gte, estimasi_evaluasi, purchasing } = req.body || {};
      const result = await pool.query(
        `INSERT INTO purchasing_rencana_evaluasi (
           vendor_id, pkp, non_consumable, safety_part, kompetitor_gte, estimasi_evaluasi, purchasing, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,CURRENT_TIMESTAMP)
         ON CONFLICT (vendor_id) DO UPDATE SET
           pkp = EXCLUDED.pkp,
           non_consumable = EXCLUDED.non_consumable,
           safety_part = EXCLUDED.safety_part,
           kompetitor_gte = EXCLUDED.kompetitor_gte,
           estimasi_evaluasi = EXCLUDED.estimasi_evaluasi,
           purchasing = EXCLUDED.purchasing,
           updated_at = CURRENT_TIMESTAMP
         RETURNING *`,
        [vendorId, pkp || null, non_consumable || null, safety_part || null, kompetitor_gte || null, estimasi_evaluasi || null, purchasing || null]
      );
      res.json({ data: result.rows[0] });
    } catch (error) {
      console.error('[purchasing] Gagal update rencana evaluasi:', error.message);
      res.status(500).json({ error: 'Gagal menyimpan Rencana Evaluasi.' });
    }
  });

  // ==================== OVERVIEW DASHBOARD ====================
  router.get('/overview', async (_req, res) => {
    try {
      const [
        poSummaryRes,
        docSummaryRes,
        vendorSummaryRes,
        klaimSummaryRes,
        latePicRes,
        seleksiRes,
        kunjunganRes
      ] = await Promise.all([
        pool.query(`
          SELECT
            COUNT(*)::int AS total_po,
            COUNT(*) FILTER (WHERE UPPER(COALESCE(status_r, '')) IN ('ON TIME', 'ONTIME'))::int AS on_time,
            COUNT(*) FILTER (WHERE UPPER(COALESCE(status_r, '')) = 'IN TIME')::int AS in_time,
            COUNT(*) FILTER (WHERE UPPER(COALESCE(status_r, '')) = 'LATE')::int AS late,
            COUNT(*) FILTER (WHERE status = 'Menunggu')::int AS menunggu,
            COUNT(*) FILTER (WHERE status = 'Diproses')::int AS diproses,
            COUNT(*) FILTER (WHERE vendor_id IS NULL)::int AS unlinked_po
          FROM ${PO_AQPA} po
        `),
        pool.query(`
          SELECT
            COUNT(*) FILTER (WHERE d.finish)::int AS finish_done,
            COUNT(*) FILTER (WHERE NOT COALESCE(d.finish, false))::int AS belum_finish
          FROM ${PO_AQPA} p
          LEFT JOIN purchasing_document_po d ON d.no_po = p.no_po
        `),
        pool.query(`
          SELECT COUNT(*)::int AS total_vendors FROM purchasing_vendors
        `),
        pool.query(`
          SELECT COUNT(*) FILTER (WHERE status IN ('Open', 'Proses'))::int AS klaim_open
          FROM purchasing_klaim_vendor
        `),
        pool.query(`
          SELECT COALESCE(NULLIF(TRIM(purchaser), ''), 'Tidak diketahui') AS purchaser,
                 COUNT(*)::int AS total_late
          FROM ${PO_AQPA} po
          WHERE UPPER(COALESCE(status_r, '')) = 'LATE'
          GROUP BY 1
          ORDER BY total_late DESC
          LIMIT 5
        `),
        pool.query(`SELECT COUNT(*)::int AS total_seleksi FROM purchasing_seleksi_vendor`),
        pool.query(`SELECT COUNT(*)::int AS total_kunjungan FROM purchasing_kunjungan_vendor`)
      ]);

      res.json({
        data: {
          po: poSummaryRes.rows[0] || {},
          doc: docSummaryRes.rows[0] || {},
          vendor: vendorSummaryRes.rows[0] || {},
          klaim: klaimSummaryRes.rows[0] || {},
          late_pic: latePicRes.rows || [],
          seleksi: seleksiRes.rows[0] || {},
          kunjungan: kunjunganRes.rows[0] || {}
        }
      });
    } catch (error) {
      console.error('[purchasing] Gagal memuat overview:', error.message);
      res.status(500).json({ error: 'Gagal memuat data Overview Purchasing.' });
    }
  });

  // ==================== LAPORAN BULANAN DASHBOARD ====================
  router.get('/laporan-bulanan', async (req, res) => {
    try {
      const { periode, semester, kode, purchaser, status } = req.query;
      const where = [];
      const values = [];

      if (periode) {
        const list = String(periode).split(',').map((s) => s.trim()).filter(Boolean);
        if (list.length) {
          values.push(list);
          where.push(`p.periode = ANY($${values.length})`);
        }
      }
      if (semester) {
        const list = String(semester).split(',').map((s) => s.trim()).filter(Boolean);
        const semesterParts = list.map((value) => {
          const match = value.match(/^(\d{4})-S([12])$/);
          return match ? { year: match[1], half: match[2] } : null;
        }).filter(Boolean);
        if (semesterParts.length) {
          const clauses = semesterParts.map((part) => {
            values.push(part.year);
            const yearParam = `$${values.length}`;
            values.push(part.half === '1' ? 6 : 12);
            const monthParam = `$${values.length}`;
            const minMonth = part.half === '1' ? 1 : 7;
            values.push(minMonth);
            const minMonthParam = `$${values.length}`;
            return `(split_part(p.periode, '/', 2) = ${yearParam} AND CAST(split_part(p.periode, '/', 1) AS INTEGER) BETWEEN ${minMonthParam} AND ${monthParam})`;
          });
          where.push(`(${clauses.join(' OR ')})`);
        }
      }
      const kodeExpr = `CASE WHEN p.no_po LIKE '%-%-%' THEN split_part(p.no_po, '-', 2) ELSE COALESCE(NULLIF(TRIM(p.kode), ''), '(blank)') END`;
      const purchaserExpr = `CASE
        WHEN UPPER(REGEXP_REPLACE(COALESCE(p.purchaser, ''), '\\s+', '', 'g')) ~ 'ALFI|ALIF|ALF' THEN 'Alfi Fauzi'
        WHEN UPPER(REGEXP_REPLACE(COALESCE(p.purchaser, ''), '\\s+', '', 'g')) ~ 'ARIEF|AARIEF|ARIF' THEN 'Arief Akbar'
        WHEN UPPER(REGEXP_REPLACE(COALESCE(p.purchaser, ''), '\\s+', '', 'g')) ~ 'NURUL' THEN 'Nurul Fauziah'
        WHEN UPPER(REGEXP_REPLACE(COALESCE(p.purchaser, ''), '\\s+', '', 'g')) ~ 'TRIO' THEN 'Trio'
        WHEN UPPER(REGEXP_REPLACE(COALESCE(p.purchaser, ''), '\\s+', '', 'g')) ~ 'BAYU' THEN 'Bayu'
        WHEN UPPER(REGEXP_REPLACE(COALESCE(p.purchaser, ''), '\\s+', '', 'g')) ~ 'ANDARA' THEN 'Andara'
        WHEN UPPER(REGEXP_REPLACE(COALESCE(p.purchaser, ''), '\\s+', '', 'g')) ~ 'ALIKA' THEN 'Alika'
        ELSE INITCAP(TRIM(REGEXP_REPLACE(COALESCE(p.purchaser, ''), '\\s+', ' ', 'g')))
      END`;

      if (kode) {
        const list = String(kode).split(',').map((s) => s.trim()).filter(Boolean);
        if (list.length) {
          values.push(list);
          where.push(`(${kodeExpr}) = ANY($${values.length})`);
        }
      }
      if (purchaser) {
        const list = String(purchaser).split(',').map((s) => s.trim()).filter(Boolean);
        if (list.length) {
          values.push(list);
          where.push(`(${purchaserExpr}) = ANY($${values.length})`);
        }
      }
      if (status) {
        const list = String(status).split(',').map((s) => s.trim()).filter(Boolean);
        if (list.length) {
          values.push(list);
          where.push(`p.status = ANY($${values.length})`);
        }
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const [
        kodeRes,
        pajakRes,
        topRes,
        deliveryRes,
        docRes,
        seleksiRes,
        vendorRes,
        filterOptsRes
      ] = await Promise.all([
        pool.query(
          `SELECT ${kodeExpr} AS kode,
                  COUNT(*)::int AS total_po,
                  COALESCE(SUM(p.jumlah_pesanan), 0)::numeric AS total_nominal
             FROM ${PO_AQPA} p
             ${whereSql}
            GROUP BY 1
            ORDER BY total_nominal DESC`,
          values
        ),
        pool.query(
          `SELECT COALESCE(NULLIF(TRIM(p.deskripsi_pajak), ''), 'Lainnya') AS label,
                  COUNT(*)::int AS total
             FROM ${PO_AQPA} p
             ${whereSql}
            GROUP BY 1
            ORDER BY total DESC
            LIMIT 8`,
          values
        ),
        pool.query(
          `SELECT COALESCE(NULLIF(TRIM(p.top), ''), 'Lainnya') AS label,
                  COUNT(*)::int AS total
             FROM ${PO_AQPA} p
             ${whereSql}
            GROUP BY 1
            ORDER BY total DESC
            LIMIT 8`,
          values
        ),
        pool.query(
          `SELECT COALESCE(NULLIF(UPPER(TRIM(p.status_r)), ''), UPPER(COALESCE(p.status, 'LAINNYA'))) AS label,
                  COUNT(*)::int AS total
             FROM ${PO_AQPA} p
             ${whereSql}
            GROUP BY 1
            ORDER BY total DESC`,
          values
        ),
        pool.query(
          `SELECT
             COUNT(*) FILTER (WHERE d.finish)::int AS lengkap,
             COUNT(*) FILTER (WHERE NOT COALESCE(d.finish, false))::int AS belum_lengkap
           FROM ${PO_AQPA} p
           LEFT JOIN purchasing_document_po d ON d.no_po = p.no_po
           ${whereSql}`,
          values
        ),
        pool.query(
          `SELECT
             COUNT(*) FILTER (WHERE NULLIF(TRIM(s.seleksi), '') IS NOT NULL)::int AS form_seleksi,
             COUNT(*) FILTER (WHERE NULLIF(TRIM(s.pembanding), '') IS NOT NULL)::int AS form_pembanding,
             COUNT(*) FILTER (WHERE NULLIF(TRIM(s.uji_kelayakan), '') IS NOT NULL)::int AS form_uji_kelayakan,
             COUNT(*) FILTER (WHERE NULLIF(TRIM(s.pakta_integritas), '') IS NOT NULL)::int AS form_pakta_integritas
           FROM ${PO_AQPA} p
           LEFT JOIN purchasing_seleksi_vendor s ON s.no_po = p.no_po
           ${whereSql}`,
          values
        ),
        pool.query(`
          SELECT
            COUNT(*) FILTER (WHERE NOT dihentikan AND status = 'Aktif')::int AS aktif,
            COUNT(*) FILTER (WHERE dihentikan OR status <> 'Aktif')::int AS dihentikan
          FROM purchasing_vendors
        `),
        pool.query(`
          SELECT
            ARRAY(SELECT DISTINCT periode FROM ${PO_AQPA} po WHERE periode IS NOT NULL AND TRIM(periode) <> '' ORDER BY periode) AS periodes,
            ARRAY(SELECT DISTINCT CASE WHEN no_po LIKE '%-%-%' THEN split_part(no_po, '-', 2) ELSE COALESCE(NULLIF(TRIM(kode), ''), '(blank)') END FROM ${PO_AQPA} po ORDER BY 1) AS kodes,
            ARRAY(SELECT DISTINCT ${purchaserExpr.replace(/p\.purchaser/g, 'purchaser')} FROM ${PO_AQPA} po WHERE purchaser IS NOT NULL AND TRIM(purchaser) <> '' ORDER BY 1) AS purchasers
        `)
      ]);

      res.json({
        data: {
          by_kode: kodeRes.rows || [],
          by_pajak: pajakRes.rows || [],
          by_top: topRes.rows || [],
          by_delivery: deliveryRes.rows || [],
          dokumen: docRes.rows[0] || { lengkap: 0, belum_lengkap: 0 },
          seleksi: seleksiRes.rows[0] || {},
          vendor_status: vendorRes.rows[0] || { aktif: 0, dihentikan: 0 },
          filters: filterOptsRes.rows[0] || { periodes: [], kodes: [], purchasers: [] }
        }
      });
    } catch (error) {
      console.error('[purchasing] Gagal memuat laporan bulanan:', error.message);
      res.status(500).json({ error: 'Gagal memuat Laporan Bulanan.' });
    }
  });

  // ==================== PURCHASING TREND ====================
  router.get('/overview/trend', async (req, res) => {
    try {
      const filter = String(req.query.filter || 'year');
      if (!['month', 'year', 'semester', 'all'].includes(filter)) {
        return res.status(400).json({ error: 'Filter tidak valid.' });
      }
      const year = Number(req.query.year ?? new Date().getFullYear());
      const month = Number(req.query.month ?? new Date().getMonth() + 1);
      const semester = Number(req.query.semester ?? 1);
      if (!Number.isInteger(year) || year < 1900 || year > 2100 ||
          !Number.isInteger(month) || month < 1 || month > 12 ||
          ![1, 2].includes(semester)) {
        return res.status(400).json({ error: 'Periode tidak valid.' });
      }
      const bounds = await pool.query(`
        SELECT EXTRACT(YEAR FROM MIN(day))::int AS first_year,
               EXTRACT(MONTH FROM MIN(day))::int AS first_month,
               EXTRACT(YEAR FROM MAX(day))::int AS last_year,
               EXTRACT(MONTH FROM MAX(day))::int AS last_month FROM (
          SELECT MIN(tgl_po)::date AS day FROM ${PO_AQPA} po
          UNION ALL
          SELECT MAX(tgl_po)::date AS day FROM ${PO_AQPA} po
          UNION ALL
          SELECT MIN(created_at)::date AS day FROM purchasing_vendors
          UNION ALL
          SELECT MAX(created_at)::date AS day FROM purchasing_vendors
        ) dates
      `);
      const { first_year: firstYear, first_month: firstMonth, last_year: lastYear, last_month: lastMonth } = bounds.rows[0] || {};
      const availableYears = firstYear && lastYear
        ? Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i)
        : [new Date().getFullYear()];
      let start = `${year}-01-01`;
      let end = `${year + 1}-01-01`;
      const daily = filter === 'month';
      if (filter === 'month') {
        start = `${year}-${String(month).padStart(2, '0')}-01`;
        const nextMonth = month === 12 ? [year + 1, 1] : [year, month + 1];
        end = `${nextMonth[0]}-${String(nextMonth[1]).padStart(2, '0')}-01`;
      } else if (filter === 'semester') {
        start = `${year}-${semester === 1 ? '01' : '07'}-01`;
        end = semester === 1 ? `${year}-07-01` : `${year + 1}-01-01`;
      } else if (filter === 'all') {
        if (!firstYear || !lastYear) return res.json({ data: [], availableYears });
        start = `${firstYear}-${String(firstMonth).padStart(2, '0')}-01`;
        end = lastMonth === 12 ? `${lastYear + 1}-01-01` : `${lastYear}-${String(lastMonth + 1).padStart(2, '0')}-01`;
      }
      const bucketUnit = daily ? 'day' : 'month';
      const [result, pajakBreakdown, topBreakdown] = await Promise.all([pool.query(`
        WITH periods AS (
          SELECT generate_series($1::date, $2::date - INTERVAL '1 day', INTERVAL '${daily ? '1 day' : '1 month'}')::date AS bucket
        ), po AS (
          SELECT DATE_TRUNC('${bucketUnit}', tgl_po)::date AS bucket,
                 COUNT(*) FILTER (WHERE NULLIF(TRIM(deskripsi_pajak), '') IS NOT NULL)::int AS pajak,
                 COUNT(*) FILTER (WHERE NULLIF(TRIM(top), '') IS NOT NULL)::int AS top,
                 COUNT(*) FILTER (WHERE UPPER(COALESCE(status_r, '')) IN ('ONTIME','ON TIME','IN TIME'))::int AS delivery
            FROM ${PO_AQPA} po
           WHERE tgl_po >= $1::date AND tgl_po < $2::date
           GROUP BY 1
        ), docs AS (
          SELECT DATE_TRUNC('${bucketUnit}', p.tgl_po)::date AS bucket,
                 COUNT(*) FILTER (WHERE COALESCE(d.finish, false))::int AS dokumen
            FROM ${PO_AQPA} p LEFT JOIN purchasing_document_po d ON d.no_po = p.no_po
           WHERE p.tgl_po >= $1::date AND p.tgl_po < $2::date
           GROUP BY 1
        ), vendors AS (
          SELECT DATE_TRUNC('${bucketUnit}', created_at)::date AS bucket,
                 COUNT(*) FILTER (WHERE NOT COALESCE(dihentikan, false))::int AS vendor_aktif,
                 COUNT(*) FILTER (WHERE COALESCE(dihentikan, false))::int AS vendor_dihentikan
            FROM purchasing_vendors
           WHERE created_at >= $1::date AND created_at < $2::date
           GROUP BY 1
        )
        SELECT TO_CHAR(periods.bucket, 'YYYY-MM-DD') AS date,
               COALESCE(po.pajak, 0)::int AS pajak,
               COALESCE(po.top, 0)::int AS top,
               COALESCE(po.delivery, 0)::int AS delivery,
               COALESCE(docs.dokumen, 0)::int AS dokumen,
               COALESCE(vendors.vendor_aktif, 0)::int AS vendor_aktif,
               COALESCE(vendors.vendor_dihentikan, 0)::int AS vendor_dihentikan
          FROM periods LEFT JOIN po USING (bucket) LEFT JOIN docs USING (bucket) LEFT JOIN vendors USING (bucket)
         ORDER BY periods.bucket`,
        [start, end]
      ), pool.query(`
        SELECT TO_CHAR(DATE_TRUNC('${bucketUnit}', tgl_po), 'YYYY-MM-DD') AS date,
               COALESCE(NULLIF(TRIM(deskripsi_pajak), ''), 'Belum diisi') AS category,
               COUNT(*)::int AS total
          FROM ${PO_AQPA} po
         WHERE tgl_po >= $1::date AND tgl_po < $2::date
         GROUP BY 1, 2
         ORDER BY 1, 2`, [start, end]
      ), pool.query(`
        SELECT TO_CHAR(DATE_TRUNC('${bucketUnit}', tgl_po), 'YYYY-MM-DD') AS date,
               COALESCE(NULLIF(UPPER(TRIM(top)), ''), 'Belum diisi') AS category,
               COUNT(*)::int AS total
          FROM ${PO_AQPA} po
         WHERE tgl_po >= $1::date AND tgl_po < $2::date
         GROUP BY 1, 2
         ORDER BY 1, 2`, [start, end]
      )]);
      res.json({ data: result.rows, availableYears, breakdowns: {
        pajak: pajakBreakdown.rows,
        top: topBreakdown.rows
      } });
    } catch (error) {
      res.status(500).json({ error: `Gagal memuat trend Overview: ${error.message}` });
    }
  });

  // Metadata/file URL terikat ke modul, record, dan field sumber.
  router.get('/attachments', async (req, res) => {
    try {
      const { module, record_id: recordId, field_name: fieldName } = req.query;
      const values = [];
      const where = [];
      if (module) { values.push(module); where.push(`module = $${values.length}`); }
      if (recordId) { values.push(recordId); where.push(`record_id = $${values.length}`); }
      if (fieldName) { values.push(fieldName); where.push(`field_name = $${values.length}`); }
      const result = await pool.query(
        `SELECT id, module, record_id, field_name, original_name, storage_path, mime_type, file_size, uploaded_by, uploaded_at
           FROM purchasing_file_attachments
          ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
          ORDER BY uploaded_at DESC, id DESC`,
        values
      );
      res.json({ data: result.rows });
    } catch (error) {
      res.status(500).json({ error: `Gagal memuat attachment: ${error.message}` });
    }
  });

  router.post('/attachments/upload', async (req, res) => {
    try {
      const { module, record_id: recordId, field_name: fieldName, tanggal, no_po: noPo, files } = req.body || {};
      if (!module || !recordId || !fieldName || !Array.isArray(files) || !files.length) {
        return res.status(400).json({ error: 'module, record_id, field_name, dan files wajib diisi.' });
      }
      if (files.length > 10) return res.status(400).json({ error: 'Maksimal 10 file per field.' });
      const dateFolder = cleanStorageSegment(tanggal || new Date().toISOString().slice(0, 10), 'unknown-date');
      const poFolder = cleanStorageSegment(noPo || `record-${recordId}`, `record-${recordId}`);
      const uploaded = [];
      for (const file of files) {
        const match = String(file.data || '').match(/^data:([^;]+);base64,(.+)$/);
        if (!match || !file.name) continue;
        const mimeType = file.type || match[1] || 'application/octet-stream';
        const extension = cleanStorageSegment((file.name.split('.').pop() || 'bin').toLowerCase(), 'bin');
        const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${cleanStorageSegment(file.name, 'file')}`;
        const key = `purchasing-dept/${cleanStorageSegment(module, 'module')}/${dateFolder}/${poFolder}/${filename}`;
        await purchasingMinio.send(new PutObjectCommand({
          Bucket: PURCHASING_BUCKET,
          Key: key,
          Body: Buffer.from(match[2], 'base64'),
          ContentType: mimeType
        }));
        const storageUrl = `https://bucket.gte.co.id/${PURCHASING_BUCKET}/${key}`;
        const result = await pool.query(
          `INSERT INTO purchasing_file_attachments
             (module, record_id, field_name, original_name, storage_path, mime_type, file_size)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           RETURNING id, module, record_id, field_name, original_name, storage_path, mime_type, file_size, uploaded_at`,
          [String(module), Number(recordId), String(fieldName), String(file.name), storageUrl, mimeType, Number(file.size) || null]
        );
        uploaded.push(result.rows[0]);
      }
      res.status(201).json({ data: uploaded });
    } catch (error) {
      res.status(500).json({ error: `Gagal upload attachment ke MinIO: ${error.message}` });
    }
  });

  router.post('/attachments', async (req, res) => {
    try {
      const { module, record_id: recordId, field_name: fieldName, files } = req.body || {};
      if (!module || !recordId || !fieldName || !Array.isArray(files) || !files.length) {
        return res.status(400).json({ error: 'module, record_id, field_name, dan files wajib diisi.' });
      }
      if (files.length > 10) return res.status(400).json({ error: 'Maksimal 10 file per field.' });
      const inserted = [];
      for (const file of files) {
        if (!file.original_name || !file.storage_path) continue;
        const result = await pool.query(
          `INSERT INTO purchasing_file_attachments
             (module, record_id, field_name, original_name, storage_path, mime_type, file_size)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           RETURNING id, module, record_id, field_name, original_name, storage_path, mime_type, file_size, uploaded_at`,
          [String(module), Number(recordId), String(fieldName), String(file.original_name), String(file.storage_path), file.mime_type || null, Number(file.file_size) || null]
        );
        inserted.push(result.rows[0]);
      }
      res.status(201).json({ data: inserted });
    } catch (error) {
      res.status(500).json({ error: `Gagal menyimpan attachment: ${error.message}` });
    }
  });

  router.delete('/attachments/:id', async (req, res) => {
    try {
      const result = await pool.query('DELETE FROM purchasing_file_attachments WHERE id = $1 RETURNING id', [req.params.id]);
      if (!result.rows.length) return res.status(404).json({ error: 'Attachment tidak ditemukan.' });
      res.json({ success: true, id: result.rows[0].id });
    } catch (error) {
      res.status(500).json({ error: `Gagal menghapus attachment: ${error.message}` });
    }
  });

  return router;
}
