import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { EventEmitter } from 'node:events';
import jwt from 'jsonwebtoken';
import {JWT_SECRET} from '../utils/jwtSecret.js';
import { Router } from 'express';
import { randomBytes, randomUUID, randomInt, createHash } from 'node:crypto';

// Bus perubahan data survei untuk realtime (SSE). Semua tab yang terhubung diberi tahu saat ada perubahan.
const surveyBus = new EventEmitter();
surveyBus.setMaxListeners(0);
const notifyChange = () => surveyBus.emit('change', Date.now());
import { legacyQuestions, cleanQuestions, validateAnswers, withQuestions, FACTORS } from './questions.js';
import { surveyAccess } from './access.js';
import { loadSales, syncSales, salesSyncInfo, closePeriod, startAutoCutoff } from './salesSource.js';
import { startSalesNats, salesNatsStatus } from './salesNats.js';

const hash = value => createHash('sha256').update(value).digest('hex');
const LINK_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomLinkCode = () => {
  let code='';
  do { code=Array.from({length:4},()=>LINK_CODE_CHARS[randomInt(LINK_CODE_CHARS.length)]).join('') }
  while(!/[A-Z]/.test(code)||!/[2-9]/.test(code));
  return code;
};
const factors = FACTORS;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function shortToken(length = 10) {
  let out = '';
  while (out.length < length) for (const b of randomBytes(32)) if (b < 248 && out.length < length) out += ALPHABET[b % 62];
  return out;
}
const norm = name => String(name||'').toLowerCase().replace(/\s+/g,' ').trim();
// Data yang belum ditutup periodenya: hanya untuk daftar Form survei (tanpa aksi), tidak ikut ringkasan.
// Triwulan belum cut off mengikuti tanggal kirim aktual saja (tanpa estimasi), seperti penutupan.
function openGroups(rows) {
  // Semua SO belum cut off milik customer sama digabung jadi 1 baris "Belum cut off",
  // apapun tanggal pengirimannya. Begitu cut off, baru dipecah per triwulan.
  const today = new Date().toISOString().slice(0, 10);
  // Hanya SO yang sudah DO (tgl_pengiriman terisi dan sudah lewat) yang muncul. Belum DO = customer belum terima, belum bisa dinilai.
  return grouped(rows.filter(r => !r.period && r.tgl_pengiriman && String(r.tgl_pengiriman).slice(0,10) <= today).map(r => ({ ...r, period: 'OPEN' }))).map(g => ({ ...g, period: null, open: true, status: 'Belum cut off' }));
}
function grouped(rows) {
  const groups = new Map();
  for (const row of rows.filter(row => row.period)) {
    const customerNo = row.no_pelanggan || row.nama_pelanggan;
    const key = customerNo + '/' + row.period;
    if (!groups.has(key)) groups.set(key,{ customerNo, period:row.period, customer:row.nama_pelanggan, sos:[], sales:[], items:[], months:[], dates:[] });
    const group = groups.get(key);
    if (!group.sos.includes(row.no_so)) group.sos.push(row.no_so);
    if (!group.sales.includes(row.nama_salesman)) group.sales.push(row.nama_salesman);
    const month = row.tgl_pengiriman && row.tgl_pengiriman.slice(0,7);
    if (month && !group.months.includes(month)) group.months.push(month);
    const day = String(row.tgl_pengiriman || row.tgl_estimasi || '').slice(0,10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && !group.dates.includes(day)) group.dates.push(day);
    const type = row.category_produk || 'Lainnya';
    if (!group.items.includes(type)) group.items.push(type);
  }
  return [...groups.values()];
}
const gz = promisify(gzip);
async function sendJson(req, res, body) {
  const json = JSON.stringify(body);
  if (json.length > 4096 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
    return res.send(await gz(json));
  }
  res.type('json').send(json);
}
const cleanItems=l=>[...new Set((Array.isArray(l)?l:[]).map(v=>String(v).trim()).filter(v=>v&&v.length<=20))].slice(0,30);
const quarterOf = d => (d ? d.slice(0,4) + ' T' + Math.ceil(Number(d.slice(5,7)) / 3) : null);
const rowQuarter = r => r.period || quarterOf(r.terkirim ? r.tgl_pengiriman : r.tgl_estimasi) || 'Tanpa estimasi';
// SO dihitung sekali per triwulan: "masuk" bila minimal satu pengirimannya sudah masuk cut-off triwulan itu.
const periodName=p=>String(p).replace(/(.*) T(.*)/,'Triwulan $2 · $1');
export function soCoverage(rows) {
  const periods = new Map();
  for (const r of rows) {
    const key = rowQuarter(r);
    if (!periods.has(key)) periods.set(key, new Map());
    const sos = periods.get(key);
    sos.set(r.no_so, !!r.period || !!sos.get(r.no_so));
  }
  return periods;
}
function soStats(rows) {
  const periods = [...soCoverage(rows)].map(([period, sos]) => {
    const masuk = [...sos.values()].filter(Boolean).length;
    return { period, so:sos.size, masuk, belum:sos.size - masuk };
  });
  return { periods:periods.sort((a, b) => b.period.localeCompare(a.period)) };
}
function averageAnswers(questions, allResponses) {
  if (!allResponses.length) return null;
  if (allResponses.length === 1) return allResponses[0];
  const avg = arr => { const nums = arr.filter(x => x !== '' && x !== null && x !== 'TT').map(Number).filter(Number.isFinite); return nums.length ? String(Math.round(nums.reduce((a, b) => a + b, 0) / nums.length * 10) / 10) : arr.at(-1) ?? ''; };
  const merged = {};
  for (const q of questions) {
    if (q.type === 'section') continue;
    const vals = allResponses.map(r => (r.v === 2 ? r.a : r)[q.id]);
    if ((q.type === 'scale' || q.type === 'nps') && !q.perItem) {
      merged[q.id] = avg(vals);
    } else if ((q.type === 'scale') && q.perItem) {
      const len = (vals.find(v => Array.isArray(v)) || []).length;
      merged[q.id] = Array.from({ length: len }, (_, i) => avg(vals.map(v => Array.isArray(v) ? v[i] : '')));
    } else {
      merged[q.id] = vals.at(-1) ?? '';
    }
  }
  return { v: 2, a: merged };
}
async function addResponse(pool, formId, answers, source, questions, db=pool, sales=null) {
  await db.query('INSERT INTO kepuasan_responses(form_id,answers,source,sales) VALUES($1,$2,$3,$4)', [formId, answers, source, sales]);
  const { rows } = await db.query('SELECT answers FROM kepuasan_responses WHERE form_id=$1 ORDER BY id', [formId]);
  const all = rows.map(r => typeof r.answers === 'string' ? JSON.parse(r.answers) : r.answers);
  const averaged = averageAnswers(questions, all);
  await db.query('UPDATE kepuasan_forms SET answers=$1,source=$2,submitted_at=now(),response_count=$3 WHERE id=$4', [averaged, source, all.length, formId]);
  return all.length;
}
// Satu customer bisa punya beberapa sales: form tetap satu, tetapi link dan jawabannya dicatat per sales.
const salesOf=f=>[...new Set(String(f?.sales||'').split(', ').filter(Boolean))];
// Hanya baris milik sales yang boleh dilihat; tanpa sales = berlaku untuk seluruh form. null = semua.
const bySales=n=>'($'+n+'::text[] IS NULL OR sales IS NULL OR sales=ANY($'+n+'::text[]))';
// Hasil per sales untuk laporan. Form lama yang jawabannya belum dicatat per sales dibiarkan utuh.
function splitSales(f,responses,vis){
  const names=salesOf(f);
  if(names.length<2)return f;
  const rows=responses.filter(r=>!r.sales||!vis||vis.has(r.sales)),shared=rows.filter(r=>!r.sales);
  const part=(sales,list)=>({sales,answers:averageAnswers(f.questions,list.map(r=>r.answers)),submitted_at:list.at(-1)?.submitted_at||null,response_count:list.length});
  const out=rows.length<responses.length?{...f,...part(f.sales,rows)}:{...f};
  if(shared.length&&!f.link_tagged&&!rows.some(r=>r.sales))return out;
  out.by_sales=names.filter(n=>!vis||vis.has(n)).map(n=>part(n,rows.filter(r=>r.sales===n)));
  if(shared.length)out.by_sales.push(part(f.sales,shared));
  return out;
}
// Satu link berlaku 1 bulan sejak dibuat. LEAST juga membatasi link lama yang tersimpan tanpa batas waktu.
const linkExpiry=(a='')=>"LEAST("+a+"expires_at,"+a+"created_at+interval '1 month')";
const LIVE='used_at IS NULL AND revoked_at IS NULL AND '+linkExpiry()+'>now()';
export function surveyRoutes(pool) {
  startAutoCutoff(pool);
  startSalesNats(pool);
  const r=Router();
  r.use((req,res,next)=>{res.set('Cache-Control','private, no-store');next()});
  const fields='f.id,f.so,f.customer_no,f.period,f.customer,f.items,f.version,f.sales,f.response_count,t.aspects,t.questions';
  const tables=' FROM kepuasan_forms f JOIN kepuasan_templates t ON t.version=f.version ';
  r.post('/public',async(req,res)=>{
    const {token,answers}=req.body;
    if(typeof token!=='string'|| !/^[A-Za-z0-9 _.\-]{3,100}$/.test(token)) return res.sendStatus(404);
    const digests=[...new Set([hash(token),hash(token.toUpperCase())])];
    const {rows:[f]}=await pool.query('SELECT '+fields+',l.id AS link_id,l.sales AS link_sales,'+linkExpiry('l.')+'<=now() AS link_expired FROM kepuasan_form_links l JOIN kepuasan_forms f ON f.id=l.form_id JOIN kepuasan_templates t ON t.version=f.version WHERE l.token_hash=ANY($1) AND l.used_at IS NULL AND l.revoked_at IS NULL',[digests]);
    if(!f) return res.status(410).json({error:'Tautan sudah digunakan atau tidak aktif.'});
    if(f.link_expired) return res.status(410).json({error:'Masa berlaku tautan ini (1 bulan) sudah habis. Silakan minta tautan baru kepada AQPA Indonesia.'});
    const form=withQuestions(f);
    if(answers===undefined) return res.json({period:f.period,customer:f.customer,sales:f.link_sales||f.sales,items:f.items,version:f.version,questions:form.questions});
    const clean=validateAnswers(form.questions,f.items,answers);
    if(!clean) return res.status(400).json({error:'Periksa kembali kelengkapan jawaban.'});
    const client=await pool.connect();
    try{
      await client.query('BEGIN');
      const claimed=await client.query('UPDATE kepuasan_form_links SET used_at=now() WHERE id=$1 AND '+LIVE+' RETURNING id',[f.link_id]);
      if(!claimed.rowCount){await client.query('ROLLBACK');return res.status(410).json({error:'Tautan ini sudah digunakan, tidak aktif, atau masa berlakunya habis. Minta tautan baru kepada admin.'})}
      const count=await addResponse(pool,f.id,clean,'Publik',form.questions,client,f.link_sales);
      await client.query('COMMIT');
      notifyChange();
      return res.json({ok:true,responseCount:count});
    }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}
    finally{client.release()}
  });
  // Realtime: kirim event saat data berubah. Auth lewat token query karena EventSource tak bisa kirim header.
  r.get('/stream',(req,res)=>{
    try{jwt.verify(String(req.query.token||''),JWT_SECRET)}catch{return res.sendStatus(401)}
    res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
    res.flushHeaders?.();
    res.write('retry: 5000\n\n');
    const send=ts=>res.write('event: change\ndata: '+ts+'\n\n');
    const ping=setInterval(()=>res.write(': ping\n\n'),25000);
    surveyBus.on('change',send);
    req.on('close',()=>{clearInterval(ping);surveyBus.off('change',send)});
  });
  // Gambar feedback: publik tanpa login, tetapi hanya bisa dibuka dengan id acak yang tidak bisa ditebak.
  r.get('/share/:file',async(req,res)=>{
    const raw=String(req.params.file||''),isPng=/\.png$/i.test(raw),id=raw.replace(/\.png$/i,'');
    if(!/^[A-Za-z0-9_-]{20,64}$/.test(id))return res.sendStatus(404);
    if(isPng){
      const {rows:[img]}=await pool.query('SELECT content_type,data FROM kepuasan_feedback_images WHERE id=$1',[id]);
      if(!img)return res.sendStatus(404);
      res.set({'Content-Type':img.content_type||'image/png','Cache-Control':'public, max-age=86400'});
      return res.send(img.data);
    }
    // Halaman HTML dengan Open Graph agar WhatsApp menampilkan pratinjau gambar.
    const {rows:[meta]}=await pool.query('SELECT 1 FROM kepuasan_feedback_images WHERE id=$1',[id]);
    if(!meta)return res.sendStatus(404);
    const origin='https://'+req.get('host'),img=origin+req.baseUrl+'/share/'+id+'.png';
    res.set({'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=86400'});
    res.send(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hasil Survei Kepuasan — AQPA Indonesia</title><meta property="og:type" content="website"><meta property="og:title" content="Hasil Survei Kepuasan Pelanggan"><meta property="og:description" content="Ringkasan jawaban Survei Kepuasan Pelanggan AQPA Indonesia."><meta property="og:image" content="${img}"><meta property="og:image:type" content="image/png"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${img}"><style>html,body{margin:0;background:#17413e}img{display:block;max-width:100%;height:auto;margin:0 auto}</style></head><body><img src="${img}" alt="Hasil Survei Kepuasan"></body></html>`);
  });
  r.use(async(req,res,next)=>{
    if(!req.user?.id) return res.sendStatus(401);
    let access;
    try{access=await surveyAccess(pool,req.user.id)}catch(e){console.error('survey access:',e.message);return res.status(500).json({error:'Hak akses belum dapat diperiksa. Pastikan migrasi 070 sudah dijalankan.'})}
    if(!access||!access.canOpen) return res.status(403).json({error:'Akun ini tidak memiliki akses Survey Kepuasan.'});
    req.surveyUser={name:access.name};
    req.survey=access;
    req.surveyAdmin=access.viewAll;
    next();
  });
  // Form survei (buat, tautan, jawaban, pengisian manual): hanya Super Admin
  const superOnly=(req,res,next)=>req.survey?.superAdmin?next():res.status(403).json({error:'Menu Form survei hanya untuk Super Admin.'});
  const need=(menu,action)=>(req,res,next)=>req.survey.can[menu]?.[action]?next():res.status(403).json({error:'Anda tidak memiliki hak akses untuk tindakan ini.'});
  // Nama sales yang boleh dilihat pengguna sesuai lingkup view:
  // OWN = sales milik sendiri; DIVISION = sales yang dipegang user divisi yang sama; ALL = null (semua).
  // Pemilik sales: pemetaan manual, atau akun SLS dengan nama yang sama.
  async function visibleSales(req,scope=req.survey.viewAll?'ALL':req.survey.scope){
    if(scope==='ALL'&&req.survey.viewAll)return null;
    const [owners,accounts]=await Promise.all([
      pool.query('SELECT sales,user_id FROM kepuasan_demo_owners'),
      pool.query("SELECT u.id,u.name,u.divisi_id FROM users u JOIN divisis d ON d.id=u.divisi_id WHERE d.kode_divisi='SLS'"),
    ]);
    const ownerOf=new Map(owners.rows.map(o=>[o.sales,String(o.user_id)]));
    const byName=new Map(accounts.rows.map(a=>[norm(a.name),a]));
    const divOf=new Map(accounts.rows.map(a=>[String(a.id),a.divisi_id==null?null:String(a.divisi_id)]));
    const me=req.survey.userId,myDiv=req.survey.divisiId,division=scope==='DIVISION'&&!!myDiv;
    const allowed=uid=>!!uid&&(uid===me||(division&&divOf.get(uid)===myDiv));
    const names=new Set();
    for(const row of await loadSales(pool)){
      const n=row.nama_salesman;
      const uid=ownerOf.get(n)??(byName.get(norm(n))?String(byName.get(norm(n)).id):undefined);
      if(allowed(uid))names.add(n);
    }
    return names;
  }
  // Form boleh disentuh bila salah satu sales-nya terlihat oleh pengguna (atau lingkup ALL / pembuat ALL)
  const canTouchForm=async(req,f)=>{
    if(!f)return false;
    if(req.survey.createAll)return true;
    const vis=await visibleSales(req);
    if(vis===null)return true;
    return String(f.sales||'').split(', ').some(n=>vis.has(n));
  };
  // Sales yang link dan jawabannya boleh dilihat pengguna (null = semua)
  const salesScope=async req=>{
    if(req.surveyAdmin||req.survey.createAll)return null;
    const vis=await visibleSales(req);
    return vis&&[...vis];
  };
  // Middleware untuk route /forms/:id/...: form harus ada dan terlihat oleh pengguna
  const formVisible=async(req,res,next)=>{
    try{
      const {rows:[g]}=await pool.query('SELECT sales FROM kepuasan_forms WHERE id=$1',[req.params.id]);
      if(!g)return res.sendStatus(404);
      if(!(await canTouchForm(req,g)))return res.sendStatus(403);
      next();
    }catch(e){next(e)}
  };
  const sourceError=res=>res.status(502).json({error:'Data SO belum dapat dimuat dari database. Pastikan migrasi 055 sudah dijalankan, lalu coba lagi.'});
  // Triwulan yang lebih lama dari cut off terbaru terkunci: tidak bisa buat form atau link baru.
  const lastCutoff=async()=>(await pool.query('SELECT max(period) AS period FROM kepuasan_cutoffs')).rows[0]?.period||null;
  const lockedError=async period=>{const last=await lastCutoff();return last&&period<last?periodName(period)+' sudah terkunci karena '+periodName(last)+' sudah cut off. Form dan link baru tidak bisa dibuat.':null};
  const ensureSettings=pool.query('CREATE TABLE IF NOT EXISTS kepuasan_settings(key text PRIMARY KEY,value text)').catch(e=>console.error('kepuasan_settings:',e.message));
  r.get('/master',async(req,res)=>{
    await ensureSettings;
    const admin=req.surveyAdmin;
    let vis,master,owners={},accounts,forms,templates=[],activePeriod,sync,cutoffs,lockedBefore;
    try{
      vis=admin?null:await visibleSales(req);
      const promises=[
        loadSales(pool),
        pool.query('SELECT sales,user_id FROM kepuasan_demo_owners'),
        pool.query("SELECT u.id,u.name FROM users u JOIN divisis d ON d.id=u.divisi_id WHERE d.kode_divisi='SLS' ORDER BY u.name"),
        pool.query("SELECT "+fields+",f.answers,f.source,f.submitted_at,l.token,l.used_at AS link_used_at,l.revoked_at AS link_revoked_at,l.link_expires_at,COALESCE(lc.link_total,0)::int AS link_total,COALESCE(lc.link_unsent,0)::int AS link_unsent,COALESCE(lc.link_waiting,0)::int AS link_waiting,COALESCE(lc.link_reminder,0)::int AS link_reminder,COALESCE(lc.link_filled,0)::int AS link_filled,COALESCE(lc.link_inactive,0)::int AS link_inactive,COALESCE(lc.link_tagged,0)::int AS link_tagged FROM kepuasan_forms f JOIN kepuasan_templates t ON t.version=f.version LEFT JOIN LATERAL (SELECT COUNT(*) AS link_total,COUNT(*) FILTER (WHERE "+LIVE+" AND message_sent_at IS NULL) AS link_unsent,COUNT(*) FILTER (WHERE "+LIVE+" AND message_sent_at IS NOT NULL AND (message_reminder_at IS NULL OR message_reminder_at>now())) AS link_waiting,COUNT(*) FILTER (WHERE "+LIVE+" AND message_reminder_at<=now()) AS link_reminder,COUNT(*) FILTER (WHERE used_at IS NOT NULL) AS link_filled,COUNT(*) FILTER (WHERE used_at IS NULL AND NOT ("+LIVE+")) AS link_inactive,COUNT(*) FILTER (WHERE sales IS NOT NULL) AS link_tagged FROM kepuasan_form_links WHERE form_id=f.id AND "+bySales(1)+") lc ON true LEFT JOIN LATERAL (SELECT token,used_at,revoked_at,"+linkExpiry()+" AS link_expires_at FROM kepuasan_form_links WHERE form_id=f.id AND "+bySales(1)+" ORDER BY created_at DESC,id DESC LIMIT 1) l ON true ORDER BY f.so,f.period",[vis&&[...vis]]),
        pool.query("SELECT value FROM kepuasan_settings WHERE key='active_period'"),
        ...(admin?[
          pool.query('SELECT * FROM kepuasan_templates ORDER BY version DESC'),
          salesSyncInfo(pool),
          pool.query('SELECT c.id,c.period,c.cutoff_at,c.so_count,c.row_count,u.name AS by FROM kepuasan_cutoffs c LEFT JOIN users u ON u.id=c.cutoff_by ORDER BY c.cutoff_at DESC,c.id DESC'),
        ]:[
          pool.query('SELECT * FROM kepuasan_templates ORDER BY version DESC LIMIT 1'),
        ]),
      ];
      const [locked,[masterResult,ownersResult,accountsResult,formsResult,settingsResult,...extra]]=await Promise.all([lastCutoff(),Promise.all(promises)]);
      lockedBefore=locked;
      master=masterResult;
      for(const a of ownersResult.rows)owners[a.sales]=String(a.user_id);
      accounts=accountsResult.rows;
      forms=formsResult.rows.map(withQuestions);
      const shared=forms.filter(f=>salesOf(f).length>1).map(f=>f.id);
      if(shared.length){
        const {rows}=await pool.query('SELECT form_id,sales,answers,submitted_at FROM kepuasan_responses WHERE form_id=ANY($1::uuid[]) ORDER BY id',[shared]);
        const byForm=new Map();
        for(const x of rows){if(!byForm.has(x.form_id))byForm.set(x.form_id,[]);byForm.get(x.form_id).push(x)}
        forms=forms.map(f=>splitSales(f,byForm.get(f.id)||[],vis));
      }
      activePeriod=settingsResult.rows[0]?.value||null;
      if(admin){templates=extra[0].rows.map(withQuestions);sync=extra[1];cutoffs=extra[2].rows}
      else{const r=extra[0]?.rows[0];templates=r?[withQuestions(r)]:[]}
    }catch(e){console.error('survey master:',e.message);return sourceError(res)}
    const salesNames=[...new Set(master.map(x=>x.nama_salesman).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    const autoOwners={};
    const accountMap=new Map(accounts.map(a=>[norm(a.name),String(a.id)]));
    for(const name of salesNames){const id=accountMap.get(norm(name));if(id)autoOwners[name]=id}
    const ownerOf=name=>owners[name]??autoOwners[name];
    const summary=grouped(admin?master:master.filter(x=>vis.has(x.nama_salesman)));
    const formMap=new Map(forms.map(f=>[f.customer_no+'/'+f.period,f]));
    for(const row of summary){
      const f=formMap.get(row.customerNo+'/'+row.period);
      row.status=f?.answers?'Sudah diisi':f?'Menunggu jawaban':'Belum dibuat';
    }
    const summaryKeys=admin?null:new Set(summary.map(r=>r.customerNo+'/'+r.period));
    const ownForms=admin?forms:forms.filter(f=>summaryKeys.has(f.customer_no+'/'+f.period));
    const activeTemplate=templates[0]||null;
    const open=openGroups(admin?master:master.filter(x=>vis.has(x.nama_salesman)));
    await sendJson(req,res,{open,admin,can:req.survey.can,scope:req.survey.scope,activePeriod,lockedBefore,activeVersion:activeTemplate?.version,activeQuestions:activeTemplate?.questions||[],user:req.surveyUser,summary,forms:ownForms,source:'akurasi',...(admin&&{templates,factors,accounts,owners,autoOwners,salesNames,sync:{...sync,nats:salesNatsStatus()},cutoffs})});
  });
  async function coverageRows(req){
    let f={};try{f=JSON.parse(req.query.f||'{}')}catch{}
    const list=v=>Array.isArray(v)?v.map(String):null,pv=list(f.pv),fs=list(f.fs),fc=list(f.fc),fp=list(f.fp);
    const inPeriod=d=>!pv||(!!d&&(f.type==='Tahunan'?pv.includes(d.slice(0,4)):f.type==='Bulanan'?pv.includes(d.slice(0,7)):pv.includes(d.slice(0,4)+' T'+Math.ceil(Number(d.slice(5,7))/3))));
    const vis=req.survey.viewAll?null:await visibleSales(req);
    const rows=(await loadSales(pool)).filter(x=>!vis||vis.has(x.nama_salesman));
    return rows.filter(x=>inPeriod(x.terkirim?x.tgl_pengiriman:x.tgl_estimasi)&&(!fs||fs.includes(x.nama_salesman))&&(!fc||fc.includes(String(x.no_pelanggan||x.nama_pelanggan)))&&(!fp||fp.includes(x.category_produk||'Lainnya')));
  }
  r.get('/master/coverage',need('dashboard','view'),async(req,res)=>{
    try{res.json({soStats:soStats(await coverageRows(req))})}catch(e){console.error('survey sales source:',e.message);sourceError(res)}
  });
  r.get('/master/coverage/detail',need('dashboard','view'),async(req,res)=>{
    const {group,period}=req.query;
    let rows;try{rows=await coverageRows(req)}catch(e){console.error('survey sales source:',e.message);return sourceError(res)}
    const sos=soCoverage(rows).get(period)||new Map();
    rows=rows.filter(x=>rowQuarter(x)===period&&sos.get(x.no_so)===(group==='masuk'));
    await sendJson(req,res,{rows:rows.map(x=>({so:x.no_so,tglSo:x.tgl_so,noCustomer:x.no_pelanggan,customer:x.nama_pelanggan,sales:x.nama_salesman,barang:x.deskripsi_barang,jenis:x.category_produk||'Lainnya',tgl:x.terkirim?x.tgl_pengiriman:x.tgl_estimasi,terkirim:x.terkirim,invoice:x.no_invoice,tglInvoice:x.tgl_invoice,period:x.period}))});
  });
  r.get('/master/rows',need('data_survey','view'),async(req,res)=>{
    try{const vis=await visibleSales(req,req.survey.dataSurveyScope),rows=await loadSales(pool);await sendJson(req,res,{rows:vis?rows.filter(x=>vis.has(x.nama_salesman)):rows})}catch(e){console.error('survey sales source:',e.message);sourceError(res)}
  });
  r.delete('/forms/:id/links/:linkId',need('form','delete'),formVisible,async(req,res)=>{
    const result=await pool.query('UPDATE kepuasan_form_links SET revoked_at=now() WHERE id=$1 AND form_id=$2 AND used_at IS NULL AND revoked_at IS NULL AND '+bySales(3)+' RETURNING id',[req.params.linkId,req.params.id,await salesScope(req)]);
    if(result.rowCount)notifyChange();
    res.sendStatus(result.rowCount?200:404);
  });
  r.post('/owners',need('data_survey','edit'),async(req,res)=>{
    let names;
    try{names=new Set((await loadSales(pool)).map(x=>x.nama_salesman))}catch(e){return sourceError(res)}
    if(!names.has(req.body.sales))return res.sendStatus(400);
    if(!req.body.id){await pool.query('DELETE FROM kepuasan_demo_owners WHERE sales=$1',[req.body.sales]);return res.sendStatus(200)}
    const result=await pool.query("INSERT INTO kepuasan_demo_owners(sales,user_id) SELECT $1,u.id FROM users u JOIN divisis d ON d.id=u.divisi_id WHERE u.id=$2 AND d.kode_divisi='SLS' ON CONFLICT(sales) DO UPDATE SET user_id=excluded.user_id",[req.body.sales,req.body.id]);
    res.sendStatus(result.rowCount?200:400);
  });
  r.post('/sales/sync',need('data_survey','import'),async(req,res)=>{
    try{res.json({rows:await syncSales(pool)})}catch(e){console.error('survey sales sync:',e.message);res.status(502).json({error:'Sinkronisasi dari Akurasi gagal: '+e.message})}
  });
  r.post('/active-period',need('data_survey','edit'),async(req,res)=>{
    const period=req.body.period;
    if(period!==null&&(typeof period!=='string'||!/^\d{4} T[1-4]$/.test(period)))return res.sendStatus(400);
    await ensureSettings;
    if(period===null)await pool.query("DELETE FROM kepuasan_settings WHERE key='active_period'");
    else await pool.query("INSERT INTO kepuasan_settings(key,value) VALUES('active_period',$1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",[period]);
    res.json({activePeriod:period});
  });
  r.post('/cutoff',need('data_survey','edit'),async(req,res)=>{
    const period=req.body.period;
    if(typeof period!=='string'||!/^\d{4} T[1-4]$/.test(period))return res.sendStatus(400);
    const now=new Date(),current=now.getFullYear()*10+Math.ceil((now.getMonth()+1)/3),[y,q]=period.split(' T').map(Number);
    if(y*10+q>current)return res.status(400).json({error:'Triwulan yang belum berjalan tidak dapat ditutup.'});
    let result;
    // Hanya SO yang tanggal kirimnya (tgl_pengiriman) masuk triwulan yang dipilih
    const last=new Date(Date.UTC(y,q*3,0)).getUTCDate(),range={from:`${y}-${String((q-1)*3+1).padStart(2,'0')}-01`,to:`${y}-${String(q*3).padStart(2,'0')}-${String(last).padStart(2,'0')}`};
    try{result=await closePeriod(pool,period,req.user.id,range)}catch(e){console.error('survey cutoff:',e.message);return res.status(500).json({error:'Tutup periode gagal. Pastikan migrasi 057 sudah dijalankan.'})}
    if(!result)return res.status(409).json({error:'Belum ada pengiriman baru yang perlu ditutup.'});
    notifyChange();
    res.json(result);
  });
  r.post('/templates',superOnly,need('master_pertanyaan','edit'),async(req,res)=>{
    const questions=cleanQuestions(req.body.questions);
    if(!questions)return res.status(400).json({error:'Pertanyaan belum valid. Periksa judul, skala, dan pilihan.'});
    const aspects=questions.filter(q=>q.type==='scale'&&q.csi&&!q.perItem).map(q=>q.title);
    const {rows:[v]}=await pool.query('INSERT INTO kepuasan_templates(aspects,questions,version) VALUES ($1,$2,nextval(pg_get_serial_sequence(\'kepuasan_templates\',\'version\'))+1) RETURNING version',[JSON.stringify(aspects),JSON.stringify(questions)]);
    res.json(v);
  });
  r.post('/forms',need('form','create'),async(req,res)=>{
    let sales;
    try{sales=await loadSales(pool)}catch(e){console.error('survey sales source:',e.message);return sourceError(res)}
    const f=grouped(sales).find(x=>x.customerNo===req.body.customerNo&&x.period===req.body.period);
    if(!f)return res.sendStatus(404);
    if(!(await canTouchForm(req,{sales:f.sales.join(', ')})))return res.status(403).json({error:'Customer ini bukan milik Anda.'});
    {const error=await lockedError(f.period);if(error)return res.status(409).json({error})}
    await pool.query('INSERT INTO kepuasan_forms(id,so,customer_no,period,customer,sales,items,version) SELECT $1,$2,$3,$4,$5,$6,$7,max(version) FROM kepuasan_templates ON CONFLICT(customer_no,period) DO NOTHING',[randomUUID(),f.sos.join(', '),f.customerNo,f.period,f.customer,f.sales.join(', '),JSON.stringify(Array.isArray(req.body.items)&&req.body.items.length?cleanItems(req.body.items):f.items)]);
    const {rows:[g]}=await pool.query('SELECT id FROM kepuasan_forms WHERE customer_no=$1 AND period=$2',[f.customerNo,f.period]);
    notifyChange();
    res.json({ok:true,id:g?.id});
  });
  r.post('/forms/:id/items',need('form','edit'),async(req,res)=>{
    {const {rows:[g]}=await pool.query('SELECT sales FROM kepuasan_forms WHERE id=$1',[req.params.id]);if(!g)return res.sendStatus(404);if(!(await canTouchForm(req,g)))return res.sendStatus(403)}
    const items=cleanItems(req.body.items);
    if(!items.length)return res.status(400).json({error:'Minimal satu produk.'});
    const result=await pool.query('UPDATE kepuasan_forms SET items=$1 WHERE id=$2 AND answers IS NULL',[JSON.stringify(items),req.params.id]);
    if(result.rowCount)notifyChange();
    res.sendStatus(result.rowCount?200:409);
  });
  r.post('/forms/:id/link',need('form','create'),async(req,res)=>{
    const {rows:[g]}=await pool.query('SELECT sales,customer_no,period FROM kepuasan_forms WHERE id=$1',[req.params.id]);
    if(!g)return res.sendStatus(404);
    if(!(await canTouchForm(req,g)))return res.sendStatus(403);
    {const error=await lockedError(g.period);if(error)return res.status(409).json({error})}
    // Customer dengan beberapa sales: link harus jelas untuk sales yang mana.
    let sales=null;
    if(salesOf(g).length>1){
      const scope=await salesScope(req),names=salesOf(g).filter(n=>!scope||scope.includes(n));
      sales=req.body?.sales||(names.length===1?names[0]:null);
      if(!sales)return res.status(400).json({error:'Customer ini punya beberapa sales. Pilih dulu link ini untuk sales siapa.'});
      if(!names.includes(sales))return res.status(400).json({error:'Sales yang dipilih tidak ada di form ini.'});
    }
    for(let attempt=0;attempt<30;attempt++){
      const code=randomLinkCode();
      const token=String(g.customer_no).trim().toUpperCase()+'-'+String(g.period).slice(2,4)+String(g.period).slice(-1)+'-'+code;
      const client=await pool.connect();
      try{
        await client.query('BEGIN');
        await client.query("INSERT INTO kepuasan_form_links(form_id,token_hash,token,link_code,expires_at,created_by,sales) VALUES($1,$2,$3,$4,now()+interval '1 month',$5,$6)",[req.params.id,hash(token),token,code,req.user.id,sales]);
        await client.query('COMMIT');
        notifyChange();
        return res.json({token,code,sales});
      }catch(e){await client.query('ROLLBACK').catch(()=>{});if(e.code!=='23505')throw e}
      finally{client.release()}
    }
    return res.status(503).json({error:'Nomor link belum berhasil dibuat. Coba lagi.'});
  });
  r.post('/forms/:id/token',need('form','create'),async(req,res)=>{
    {const {rows:[g]}=await pool.query('SELECT sales FROM kepuasan_forms WHERE id=$1',[req.params.id]);if(!(await canTouchForm(req,g)))return res.sendStatus(403)}
    const {rows:[f]}=await pool.query('SELECT token FROM kepuasan_form_links WHERE form_id=$1 AND '+LIVE+' AND '+bySales(2)+' ORDER BY created_at DESC,id DESC LIMIT 1',[req.params.id,await salesScope(req)]);
    res.json({token:f?.token||null});
  });
  r.get('/forms/:id/links',formVisible,async(req,res)=>{
    const {rows:[g]}=await pool.query('SELECT sales FROM kepuasan_forms WHERE id=$1',[req.params.id]);
    if(!g)return res.sendStatus(404);
    if(!req.surveyAdmin&&!(await canTouchForm(req,g)))return res.sendStatus(403);
    const {rows}=await pool.query("SELECT id,token,link_code,sales,created_at,"+linkExpiry()+" AS expires_at,used_at,revoked_at,message_sent_at,message_reminder_at,message_phone,CASE WHEN used_at IS NOT NULL THEN 'used' WHEN revoked_at IS NOT NULL THEN 'revoked' WHEN "+linkExpiry()+"<=now() THEN 'expired' ELSE 'active' END AS status FROM kepuasan_form_links WHERE form_id=$1 AND "+bySales(2)+" ORDER BY created_at DESC,id DESC",[req.params.id,await salesScope(req)]);
    res.json({links:rows});
  });
  r.post('/forms/:id/links/:linkId/message-sent',need('form','edit'),formVisible,async(req,res)=>{
    const {rows:[form]}=await pool.query('SELECT sales FROM kepuasan_forms WHERE id=$1',[req.params.id]);
    if(!form)return res.sendStatus(404);
    if(!(await canTouchForm(req,form)))return res.sendStatus(403);
    const digits=String(req.body?.phone||'').replace(/\D/g,'');
    if(digits&&(digits.length<9||digits.length>15))return res.status(400).json({error:'Nomor WhatsApp tidak valid.'});
    const phone=digits?digits.replace(/^0/,'62'):null;
    const {rows:[link]}=await pool.query("UPDATE kepuasan_form_links SET message_sent_at=now(),message_reminder_at=now()+interval '7 days',message_phone=COALESCE($3,message_phone) WHERE id=$1 AND form_id=$2 AND "+LIVE+" AND "+bySales(4)+" RETURNING id,message_sent_at,message_reminder_at,message_phone",[req.params.linkId,req.params.id,phone,await salesScope(req)]);
    if(!link)return res.status(409).json({error:'Link sudah tidak aktif. Pengingat tidak dapat dijadwalkan.'});
    notifyChange();
    res.json({ok:true,...link});
  });
  r.get('/forms/:id/input',need('form','create'),async(req,res)=>{
    const {rows:[f]}=await pool.query('SELECT '+fields+',l.token'+tables+'LEFT JOIN LATERAL (SELECT token FROM kepuasan_form_links WHERE form_id=f.id AND '+LIVE+' AND '+bySales(2)+' ORDER BY created_at DESC,id DESC LIMIT 1) l ON true WHERE f.id=$1',[req.params.id,await salesScope(req)]);
    if(!f)return res.sendStatus(404);
    if(!(await canTouchForm(req,f)))return res.sendStatus(403);
    if(f.token)return res.json({token:f.token});
    const {period,customer,sales,items,version,questions}=withQuestions(f);
    res.json({form:{period,customer,sales,items,version,questions}});
  });
  r.get('/forms/:id/responses',formVisible,async(req,res)=>{
    const {rows:[f]}=await pool.query('SELECT '+fields+tables+'WHERE f.id=$1',[req.params.id]);
    if(!f)return res.sendStatus(404);
    if(!req.surveyAdmin&&!(await canTouchForm(req,f)))return res.sendStatus(403);
    const {rows}=await pool.query('SELECT id,answers,source,submitted_at,sales FROM kepuasan_responses WHERE form_id=$1 AND '+bySales(2)+' ORDER BY id',[req.params.id,await salesScope(req)]);
    res.json({responses:rows,questions:withQuestions(f).questions,items:f.items});
  });
  r.post('/forms/:id/share',formVisible,async(req,res)=>{
    const {rows:[fp]}=await pool.query('SELECT period FROM kepuasan_forms WHERE id=$1',[req.params.id]);
    const locked=fp&&await lockedError(fp.period);
    if(locked)return res.status(409).json({error:locked});
    const match=String(req.body?.data||'').match(/^data:image\/png;base64,(.+)$/);
    if(!match)return res.status(400).json({error:'Gambar PNG tidak valid.'});
    const buffer=Buffer.from(match[1],'base64');
    if(!buffer.length||buffer.length>15*1024*1024)return res.status(413).json({error:'Ukuran gambar tidak sesuai.'});
    const responseId=req.body?.responseId?Number(req.body.responseId):null;
    if(responseId){const {rows:[ok]}=await pool.query('SELECT 1 FROM kepuasan_responses WHERE id=$1 AND form_id=$2 AND '+bySales(3),[responseId,req.params.id,await salesScope(req)]);if(!ok)return res.sendStatus(404)}
    // Satu gambar per form dan responden: dibuka ulang tidak menambah baris baru.
    const {rows:[existing]}=await pool.query('SELECT id FROM kepuasan_feedback_images WHERE form_id=$1 AND response_id IS NOT DISTINCT FROM $2 ORDER BY created_at DESC LIMIT 1',[req.params.id,responseId]);
    const id=existing?.id||randomBytes(18).toString('base64url');
    if(!existing)await pool.query('INSERT INTO kepuasan_feedback_images(id,form_id,response_id,data) VALUES($1,$2,$3,$4)',[id,req.params.id,responseId,buffer]);
    res.json({id,path:'survey-kepuasan/share/'+id});
  });
  r.post('/forms/:id/manual',need('form','create'),async(req,res)=>{
    const {rows:[f]}=await pool.query('SELECT '+fields+tables+'WHERE f.id=$1',[req.params.id]);
    const form=withQuestions(f),clean=f&&validateAnswers(form.questions,f.items,req.body.answers);
    if(!clean)return res.sendStatus(400);
    if(!(await canTouchForm(req,f)))return res.sendStatus(403);
    const scope=await salesScope(req),names=salesOf(f).filter(n=>!scope||scope.includes(n));
    const count=await addResponse(pool,f.id,clean,'Manual',form.questions,pool,salesOf(f).length>1&&names.length===1?names[0]:null);
    notifyChange();
    res.json({ok:true,responseCount:count});
  });
  return r;
}
