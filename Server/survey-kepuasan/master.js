import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { Router } from 'express';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { legacyQuestions, cleanQuestions, validateAnswers, withQuestions, FACTORS } from './questions.js';
import { surveyAccess } from './access.js';
import { loadSales, syncSales, salesSyncInfo, closePeriod, startAutoCutoff } from './salesSource.js';

const hash = value => createHash('sha256').update(value).digest('hex');
const factors = FACTORS;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function shortToken(length = 10) {
  let out = '';
  while (out.length < length) for (const b of randomBytes(32)) if (b < 248 && out.length < length) out += ALPHABET[b % 62];
  return out;
}
const norm = name => String(name||'').toLowerCase().replace(/\s+/g,' ').trim();
function grouped(rows) {
  const groups = new Map();
  for (const row of rows.filter(row => row.period)) {
    const customerNo = row.no_pelanggan || row.nama_pelanggan;
    const key = customerNo + '/' + row.period;
    if (!groups.has(key)) groups.set(key,{ customerNo, period:row.period, customer:row.nama_pelanggan, sos:[], sales:[], items:[], months:[] });
    const group = groups.get(key);
    if (!group.sos.includes(row.no_so)) group.sos.push(row.no_so);
    if (!group.sales.includes(row.nama_salesman)) group.sales.push(row.nama_salesman);
    const month = row.tgl_pengiriman && row.tgl_pengiriman.slice(0,7);
    if (month && !group.months.includes(month)) group.months.push(month);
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
async function addResponse(pool, formId, answers, source, questions) {
  await pool.query('INSERT INTO kepuasan_responses(form_id,answers,source) VALUES($1,$2,$3)', [formId, answers, source]);
  const { rows } = await pool.query('SELECT answers FROM kepuasan_responses WHERE form_id=$1 ORDER BY id', [formId]);
  const all = rows.map(r => typeof r.answers === 'string' ? JSON.parse(r.answers) : r.answers);
  const averaged = averageAnswers(questions, all);
  await pool.query('UPDATE kepuasan_forms SET answers=$1,source=$2,submitted_at=now(),response_count=$3 WHERE id=$4', [averaged, source, all.length, formId]);
  return all.length;
}
export function surveyRoutes(pool) {
  startAutoCutoff(pool);
  const r=Router();
  r.use((req,res,next)=>{res.set('Cache-Control','private, no-store');next()});
  const fields='f.id,f.so,f.customer_no,f.period,f.customer,f.items,f.version,f.sales,f.response_count,t.aspects,t.questions';
  const tables=' FROM kepuasan_forms f JOIN kepuasan_templates t ON t.version=f.version ';
  r.post('/public',async(req,res)=>{
    const {token,answers}=req.body;
    if(typeof token!=='string'|| !/^[A-Za-z0-9 _.\-]{3,100}$/.test(token)) return res.sendStatus(404);
    const digests=[...new Set([hash(token),hash(token.toUpperCase())])];
    const {rows:[f]}=await pool.query('SELECT '+fields+tables+'WHERE token_hash=ANY($1) AND expires_at>now()',[digests]);
    if(!f) return res.status(410).json({error:'Tautan sudah digunakan, diganti, atau kedaluwarsa.'});
    const form=withQuestions(f);
    if(answers===undefined) return res.json({period:f.period,customer:f.customer,sales:f.sales,items:f.items,version:f.version,questions:form.questions});
    const clean=validateAnswers(form.questions,f.items,answers);
    if(!clean) return res.status(400).json({error:'Periksa kembali kelengkapan jawaban.'});
    const count=await addResponse(pool,f.id,clean,'Publik',form.questions);
    return res.json({ok:true,responseCount:count});
  });
  r.use(async(req,res,next)=>{
    if(!req.user?.id) return res.sendStatus(401);
    let access;
    try{access=await surveyAccess(pool,req.user.id)}catch(e){console.error('survey access:',e.message);return res.status(500).json({error:'Hak akses belum dapat diperiksa. Pastikan migrasi 061 sudah dijalankan.'})}
    if(!access||!access.can.view) return res.status(403).json({error:'Akun ini tidak memiliki akses Survey Kepuasan.'});
    req.surveyUser={name:access.name};
    req.survey=access;
    req.surveyAdmin=access.can.viewAll;
    next();
  });
  const need=flag=>(req,res,next)=>req.survey.can[flag]?next():res.status(403).json({error:'Anda tidak memiliki hak akses untuk tindakan ini.'});
  // Nama sales milik pengguna (pemetaan manual atau kecocokan nama akun)
  async function myNames(req){
    const names=new Set((await pool.query('SELECT sales FROM kepuasan_demo_owners WHERE user_id=$1',[req.user.id])).rows.map(x=>x.sales));
    const me=norm(req.surveyUser.name);
    for(const row of await loadSales(pool))if(norm(row.nama_salesman)===me)names.add(row.nama_salesman);
    return names;
  }
  const canTouchForm=async(req,f)=>{
    if(!f)return false;
    if(req.survey.createAll)return true;
    const mine=await myNames(req);
    return String(f.sales||'').split(', ').some(n=>mine.has(n));
  };
  const sourceError=res=>res.status(502).json({error:'Data SO belum dapat dimuat dari database. Pastikan migrasi 055 sudah dijalankan, lalu coba lagi.'});
  const ensureSettings=pool.query('CREATE TABLE IF NOT EXISTS kepuasan_settings(key text PRIMARY KEY,value text)').catch(e=>console.error('kepuasan_settings:',e.message));
  r.get('/master',async(req,res)=>{
    await ensureSettings;
    const admin=req.surveyAdmin;
    let master,owners={},accounts,forms,templates=[],activePeriod,sync,cutoffs;
    try{
      const promises=[
        loadSales(pool),
        pool.query('SELECT sales,user_id FROM kepuasan_demo_owners'),
        pool.query("SELECT u.id,u.name FROM users u JOIN divisis d ON d.id=u.divisi_id WHERE d.kode_divisi='SLS' ORDER BY u.name"),
        pool.query('SELECT '+fields+',f.answers,f.source,f.submitted_at,f.expires_at'+tables+'ORDER BY so,period'),
        pool.query("SELECT value FROM kepuasan_settings WHERE key='active_period'"),
        ...(admin?[
          pool.query('SELECT * FROM kepuasan_templates ORDER BY version DESC'),
          salesSyncInfo(pool),
          pool.query('SELECT c.id,c.period,c.cutoff_at,c.so_count,c.row_count,u.name AS by FROM kepuasan_cutoffs c LEFT JOIN users u ON u.id=c.cutoff_by ORDER BY c.cutoff_at DESC,c.id DESC'),
        ]:[
          pool.query('SELECT * FROM kepuasan_templates ORDER BY version DESC LIMIT 1'),
        ]),
      ];
      const [masterResult,ownersResult,accountsResult,formsResult,settingsResult,...extra]=await Promise.all(promises);
      master=masterResult;
      for(const a of ownersResult.rows)owners[a.sales]=String(a.user_id);
      accounts=accountsResult.rows;
      forms=formsResult.rows.map(withQuestions);
      activePeriod=settingsResult.rows[0]?.value||null;
      if(admin){templates=extra[0].rows.map(withQuestions);sync=extra[1];cutoffs=extra[2].rows}
      else{const r=extra[0]?.rows[0];templates=r?[withQuestions(r)]:[]}
    }catch(e){console.error('survey master:',e.message);return sourceError(res)}
    const salesNames=[...new Set(master.map(x=>x.nama_salesman).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    const autoOwners={};
    const accountMap=new Map(accounts.map(a=>[norm(a.name),String(a.id)]));
    for(const name of salesNames){const id=accountMap.get(norm(name));if(id)autoOwners[name]=id}
    const ownerOf=name=>owners[name]??autoOwners[name];
    const summary=grouped(admin?master:master.filter(x=>ownerOf(x.nama_salesman)===String(req.user.id)));
    const formMap=new Map(forms.map(f=>[f.customer_no+'/'+f.period,f]));
    for(const row of summary){
      const f=formMap.get(row.customerNo+'/'+row.period);
      row.status=f?.answers?'Sudah diisi':f?'Menunggu jawaban':'Belum dibuat';
    }
    const summaryKeys=admin?null:new Set(summary.map(r=>r.customerNo+'/'+r.period));
    const ownForms=admin?forms:forms.filter(f=>summaryKeys.has(f.customer_no+'/'+f.period));
    const activeTemplate=templates[0]||null;
    await sendJson(req,res,{admin,can:req.survey.can,activePeriod,activeVersion:activeTemplate?.version,activeQuestions:activeTemplate?.questions||[],user:req.surveyUser,summary,forms:ownForms,source:'akurasi',...(admin&&{templates,factors,accounts,owners,autoOwners,salesNames,sync,cutoffs})});
  });
  async function coverageRows(req){
    let f={};try{f=JSON.parse(req.query.f||'{}')}catch{}
    const list=v=>Array.isArray(v)?v.map(String):null,pv=list(f.pv),fs=list(f.fs),fc=list(f.fc),fp=list(f.fp);
    const inPeriod=d=>!pv||(!!d&&(f.type==='Tahunan'?pv.includes(d.slice(0,4)):f.type==='Bulanan'?pv.includes(d.slice(0,7)):pv.includes(d.slice(0,4)+' T'+Math.ceil(Number(d.slice(5,7))/3))));
    const rows=await loadSales(pool);
    return rows.filter(x=>inPeriod(x.terkirim?x.tgl_pengiriman:x.tgl_estimasi)&&(!fs||fs.includes(x.nama_salesman))&&(!fc||fc.includes(String(x.no_pelanggan||x.nama_pelanggan)))&&(!fp||fp.includes(x.category_produk||'Lainnya')));
  }
  r.get('/master/coverage',async(req,res)=>{
    if(!req.surveyAdmin)return res.sendStatus(403);
    try{res.json({soStats:soStats(await coverageRows(req))})}catch(e){console.error('survey sales source:',e.message);sourceError(res)}
  });
  r.get('/master/coverage/detail',async(req,res)=>{
    if(!req.surveyAdmin)return res.sendStatus(403);
    const {group,period}=req.query;
    let rows;try{rows=await coverageRows(req)}catch(e){console.error('survey sales source:',e.message);return sourceError(res)}
    const sos=soCoverage(rows).get(period)||new Map();
    rows=rows.filter(x=>rowQuarter(x)===period&&sos.get(x.no_so)===(group==='masuk'));
    await sendJson(req,res,{rows:rows.map(x=>({so:x.no_so,tglSo:x.tgl_so,noCustomer:x.no_pelanggan,customer:x.nama_pelanggan,sales:x.nama_salesman,barang:x.deskripsi_barang,jenis:x.category_produk||'Lainnya',tgl:x.terkirim?x.tgl_pengiriman:x.tgl_estimasi,terkirim:x.terkirim,invoice:x.no_invoice,tglInvoice:x.tgl_invoice,period:x.period}))});
  });
  r.get('/master/rows',async(req,res)=>{
    if(!req.surveyAdmin)return res.sendStatus(403);
    try{await sendJson(req,res,{rows:await loadSales(pool)})}catch(e){console.error('survey sales source:',e.message);sourceError(res)}
  });
  r.post('/owners',need('edit'),async(req,res)=>{
    let names;
    try{names=new Set((await loadSales(pool)).map(x=>x.nama_salesman))}catch(e){return sourceError(res)}
    if(!names.has(req.body.sales))return res.sendStatus(400);
    if(!req.body.id){await pool.query('DELETE FROM kepuasan_demo_owners WHERE sales=$1',[req.body.sales]);return res.sendStatus(200)}
    const result=await pool.query("INSERT INTO kepuasan_demo_owners(sales,user_id) SELECT $1,u.id FROM users u JOIN divisis d ON d.id=u.divisi_id WHERE u.id=$2 AND d.kode_divisi='SLS' ON CONFLICT(sales) DO UPDATE SET user_id=excluded.user_id",[req.body.sales,req.body.id]);
    res.sendStatus(result.rowCount?200:400);
  });
  r.post('/sales/sync',need('edit'),async(req,res)=>{
    try{res.json({rows:await syncSales(pool)})}catch(e){console.error('survey sales sync:',e.message);res.status(502).json({error:'Sinkronisasi dari Akurasi gagal: '+e.message})}
  });
  r.post('/active-period',need('edit'),async(req,res)=>{
    const period=req.body.period;
    if(period!==null&&(typeof period!=='string'||!/^\d{4} T[1-4]$/.test(period)))return res.sendStatus(400);
    await ensureSettings;
    if(period===null)await pool.query("DELETE FROM kepuasan_settings WHERE key='active_period'");
    else await pool.query("INSERT INTO kepuasan_settings(key,value) VALUES('active_period',$1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",[period]);
    res.json({activePeriod:period});
  });
  r.post('/cutoff',need('edit'),async(req,res)=>{
    const period=req.body.period;
    if(typeof period!=='string'||!/^\d{4} T[1-4]$/.test(period))return res.sendStatus(400);
    const now=new Date(),current=now.getFullYear()*10+Math.ceil((now.getMonth()+1)/3),[y,q]=period.split(' T').map(Number);
    if(y*10+q>current)return res.status(400).json({error:'Triwulan yang belum berjalan tidak dapat ditutup.'});
    let result;
    try{result=await closePeriod(pool,period,req.user.id)}catch(e){console.error('survey cutoff:',e.message);return res.status(500).json({error:'Tutup periode gagal. Pastikan migrasi 057 sudah dijalankan.'})}
    if(!result)return res.status(409).json({error:'Belum ada pengiriman baru yang perlu ditutup.'});
    res.json(result);
  });
  r.post('/templates',need('edit'),async(req,res)=>{
    const questions=cleanQuestions(req.body.questions);
    if(!questions)return res.status(400).json({error:'Pertanyaan belum valid. Periksa judul, skala, dan pilihan.'});
    const aspects=questions.filter(q=>q.type==='scale'&&q.csi&&!q.perItem).map(q=>q.title);
    const {rows:[v]}=await pool.query('INSERT INTO kepuasan_templates(aspects,questions,version) VALUES ($1,$2,nextval(pg_get_serial_sequence(\'kepuasan_templates\',\'version\'))+1) RETURNING version',[JSON.stringify(aspects),JSON.stringify(questions)]);
    res.json(v);
  });
  r.post('/forms',need('create'),async(req,res)=>{
    let sales;
    try{sales=await loadSales(pool)}catch(e){console.error('survey sales source:',e.message);return sourceError(res)}
    const f=grouped(sales).find(x=>x.customerNo===req.body.customerNo&&x.period===req.body.period);
    if(!f)return res.sendStatus(404);
    if(!(await canTouchForm(req,{sales:f.sales.join(', ')})))return res.status(403).json({error:'Customer ini bukan milik Anda.'});
    await pool.query('INSERT INTO kepuasan_forms(id,so,customer_no,period,customer,sales,items,version) SELECT $1,$2,$3,$4,$5,$6,$7,max(version) FROM kepuasan_templates ON CONFLICT(customer_no,period) DO NOTHING',[randomUUID(),f.sos.join(', '),f.customerNo,f.period,f.customer,f.sales.join(', '),JSON.stringify(Array.isArray(req.body.items)&&req.body.items.length?cleanItems(req.body.items):f.items)]);
    const {rows:[g]}=await pool.query('SELECT id FROM kepuasan_forms WHERE customer_no=$1 AND period=$2',[f.customerNo,f.period]);
    res.json({ok:true,id:g?.id});
  });
  r.post('/forms/:id/items',need('create'),async(req,res)=>{
    {const {rows:[g]}=await pool.query('SELECT sales FROM kepuasan_forms WHERE id=$1',[req.params.id]);if(!g)return res.sendStatus(404);if(!(await canTouchForm(req,g)))return res.sendStatus(403)}
    const items=cleanItems(req.body.items);
    if(!items.length)return res.status(400).json({error:'Minimal satu produk.'});
    const result=await pool.query('UPDATE kepuasan_forms SET items=$1 WHERE id=$2 AND answers IS NULL',[JSON.stringify(items),req.params.id]);
    res.sendStatus(result.rowCount?200:409);
  });
  r.post('/forms/:id/link',need('create'),async(req,res)=>{
    const {rows:[g]}=await pool.query('SELECT sales,customer_no,period FROM kepuasan_forms WHERE id=$1',[req.params.id]);
    if(!g)return res.sendStatus(404);
    if(!(await canTouchForm(req,g)))return res.sendStatus(403);
    // Format tautan: NO.CSR-KODEPERIODE, mis. CSR-029-BSSR-264 (26 = tahun 2026, 4 = triwulan 4)
    const token=String(g.customer_no).trim().toUpperCase()+'-'+String(g.period).slice(2,4)+String(g.period).slice(-1);
    const result=await pool.query("UPDATE kepuasan_forms SET token_hash=$1,token=$3,expires_at=now()+interval '30 days' WHERE id=$2",[hash(token),req.params.id,token]);
    if(!result.rowCount)return res.sendStatus(409);
    res.json({token});
  });
  r.post('/forms/:id/token',need('create'),async(req,res)=>{
    {const {rows:[g]}=await pool.query('SELECT sales FROM kepuasan_forms WHERE id=$1',[req.params.id]);if(!(await canTouchForm(req,g)))return res.sendStatus(403)}
    const {rows:[f]}=await pool.query('SELECT token FROM kepuasan_forms WHERE id=$1 AND token IS NOT NULL AND expires_at>now()',[req.params.id]);
    res.json({token:f?.token||null});
  });
  r.get('/forms/:id/input',need('create'),async(req,res)=>{
    const {rows:[f]}=await pool.query('SELECT '+fields+', CASE WHEN f.expires_at>now() THEN f.token END AS token'+tables+'WHERE f.id=$1',[req.params.id]);
    if(!f)return res.sendStatus(404);
    if(!(await canTouchForm(req,f)))return res.sendStatus(403);
    if(f.token)return res.json({token:f.token});
    const {period,customer,sales,items,version,questions}=withQuestions(f);
    res.json({form:{period,customer,sales,items,version,questions}});
  });
  r.get('/forms/:id/responses',async(req,res)=>{
    const {rows:[f]}=await pool.query('SELECT '+fields+tables+'WHERE f.id=$1',[req.params.id]);
    if(!f)return res.sendStatus(404);
    if(!req.surveyAdmin&&!(await canTouchForm(req,f)))return res.sendStatus(403);
    const {rows}=await pool.query('SELECT id,answers,source,submitted_at FROM kepuasan_responses WHERE form_id=$1 ORDER BY id',[req.params.id]);
    res.json({responses:rows,questions:withQuestions(f).questions,items:f.items});
  });
  r.post('/forms/:id/manual',need('create'),async(req,res)=>{
    const {rows:[f]}=await pool.query('SELECT '+fields+tables+'WHERE f.id=$1',[req.params.id]);
    const form=withQuestions(f),clean=f&&validateAnswers(form.questions,f.items,req.body.answers);
    if(!clean)return res.sendStatus(400);
    if(!(await canTouchForm(req,f)))return res.sendStatus(403);
    const count=await addResponse(pool,f.id,clean,'Manual',form.questions);
    res.json({ok:true,responseCount:count});
  });
  return r;
}
