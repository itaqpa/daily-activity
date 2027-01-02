// Listener NATS untuk Sales Order: payload bisa berupa daftar baris lengkap atau
// hanya nomor SO. Kalau hanya nomor, detail diminta lewat request/reply NATS.
// Polanya mengikuti Purchasing (Server/routes/purchasingRoutes.js).
import { connect as connectNats, StringCodec } from 'nats';
import { autoCutoff } from './salesSource.js';
import { cleanSalesRow, upsertSalesRows } from './salesSource.js';

const status = { connected: false, last_message_at: null, last_error: null, last_so: null };
export const salesNatsStatus = () => ({ ...status });

// Terima bermacam-macam bentuk payload. Yang kita pakai: daftar baris SO, atau nomor SO saja.
function normalizeSalesPayload(payload) {
  const body = payload?.data ?? payload?.payload ?? payload?.so ?? payload?.sales_order ?? payload;
  const rows = Array.isArray(body) ? body : Array.isArray(body?.items) ? body.items : null;
  if (rows && rows.length && rows[0]?.no_so) return { rows };
  if (body?.no_so && (body.no_pengiriman || body.tgl_pengiriman || body.deskripsi_barang || body.no_barang)) return { rows: [body] };
  const noSo = body?.no_so || body?.sales_order_no || body?.nomor_so || body?.no;
  return noSo ? { noSo: String(noSo) } : null;
}

async function requestDetail(nc, noSo) {
  const subject = process.env.NATS_SALES_ORDER_REQUEST_SUBJECT;
  if (!subject) throw new Error('NATS_SALES_ORDER_REQUEST_SUBJECT belum diisi');
  const codec = StringCodec();
  const reply = await nc.request(subject, codec.encode(JSON.stringify({ no_so: noSo })), { timeout: 10000 });
  const body = JSON.parse(codec.decode(reply.data));
  const norm = normalizeSalesPayload(body);
  if (!norm?.rows) throw new Error(`Detail SO ${noSo} tidak ditemukan`);
  return norm.rows;
}

async function processMessage(nc, pool, message) {
  const codec = StringCodec();
  let payload;
  try { payload = JSON.parse(codec.decode(message.data)); }
  catch (error) { throw new Error(`Payload NATS SO bukan JSON valid: ${error.message}`); }
  // Debug sementara: dump 3 payload NATS pertama supaya user bisa lihat format Akurasi.
  if (!globalThis.__salesNatsDebug) globalThis.__salesNatsDebug = 0;
  if (globalThis.__salesNatsDebug < 3) {
    globalThis.__salesNatsDebug += 1;
    console.log('[survey-kepuasan] NATS payload #' + globalThis.__salesNatsDebug + ' (subject ' + message.subject + '):', JSON.stringify(payload).slice(0, 3000));
  }
  const norm = normalizeSalesPayload(payload);
  if (!norm) throw new Error('Payload NATS SO tidak memiliki data atau nomor SO yang dikenali');
  let rows = norm.rows;
  if (!rows) {
    let last;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try { rows = await requestDetail(nc, norm.noSo); break; }
      catch (error) { last = error; }
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, attempt * 1500));
    }
    if (!rows) throw last || new Error(`Detail SO ${norm.noSo} tidak ditemukan`);
  }
  const cleaned = rows.map(cleanSalesRow).filter(row => row.no_so);
  const noSos = [...new Set(cleaned.map(r => r.no_so))];
  await upsertSalesRows(pool, noSos, cleaned);
  // Jalankan cut off otomatis setelah data baru masuk, supaya triwulan lewat langsung tertutup.
  await autoCutoff(pool).catch(error => console.error('[survey-kepuasan] auto cutoff:', error.message));
  status.last_message_at = new Date().toISOString();
  status.last_error = null;
  status.last_so = noSos[0] || null;
  console.log(`[survey-kepuasan] NATS memproses ${noSos.length} SO (${cleaned.length} baris)`);
}

export function startSalesNats(pool) {
  const url = process.env.NATS_URL;
  const subjects = [
    process.env.NATS_SALES_ORDER_LIST_SUBJECT,
    process.env.NATS_SALES_ORDER_DETAIL_SUBJECT,
  ].filter(Boolean);
  if (!url || !subjects.length) {
    console.warn('[survey-kepuasan] NATS SO tidak aktif: isi NATS_URL dan NATS_SALES_ORDER_LIST_SUBJECT di environment');
    return;
  }
  let queue = Promise.resolve();
  (async function listen() {
    while (true) {
      try {
        const nc = await connectNats({ servers: url, maxReconnectAttempts: -1, reconnectTimeWait: 3000 });
        status.connected = true;
        status.last_error = null;
        console.log(`[survey-kepuasan] Terhubung ke NATS ${url}; subject ${subjects.join(', ')}`);
        (async () => {
          for await (const update of nc.status()) {
            if (update.type === 'disconnect' || update.type === 'reconnecting') status.connected = false;
            if (update.type === 'reconnect') status.connected = true;
            console.warn(`[survey-kepuasan] NATS ${update.type}`);
          }
        })().catch(error => { status.connected = false; status.last_error = error.message; });
        for (const subject of subjects) {
          const subscription = nc.subscribe(subject);
          (async () => {
            for await (const message of subscription) {
              queue = queue.then(() => processMessage(nc, pool, message)).catch(error => {
                status.last_error = error.message;
                console.error('[survey-kepuasan] Gagal memproses event NATS SO:', error.message);
              });
            }
          })().catch(error => { console.error('[survey-kepuasan] Subscription SO berhenti:', error.message); });
        }
        await nc.closed();
        status.connected = false;
      } catch (error) {
        status.connected = false;
        status.last_error = error.message;
        console.error('[survey-kepuasan] Koneksi NATS SO gagal; mencoba kembali:', error.message);
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    }
  })();
}
