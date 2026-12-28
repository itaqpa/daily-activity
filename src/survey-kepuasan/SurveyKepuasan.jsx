import { useEffect,useRef,useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FileText, FileSpreadsheet, Funnel, LayoutDashboard, Database, Files, ClipboardList, ChartColumn, ArrowRight, CalendarDays, ShieldCheck, ClipboardPen, CircleCheck, Send, Grip, Power, Users, BarChart3, Plus, Trash2, ChevronUp, ChevronDown, Pencil, Info, Download, Copy, X, RefreshCw, Check, ArrowLeft, Sun, Moon, Sparkles, Search, FilePlus, Target, ThumbsUp, Star, TriangleAlert, Package, Layers, MessageCircle, Trophy, Medal, Clock, CircleX, SquarePen, Printer, Headphones, Heart, Lightbulb } from 'lucide-react';
import { AnswerForm, request } from './form';
import ForbiddenAccess from '../components/layouts/commons/ForbiddenAccess';
import { Outlet } from 'react-router-dom';
import { ThanksCard } from './thanks';
import { downloadPaper } from './paper';
import { PaperView, ShareButton } from './preview';
import { npsValue, itemName, PRODUCT_NAMES, toMap, ratings, isRated } from './scoring';
import { report,analyze,downloadReport,NOTE } from './report';

export function SurveyGuard(){
  const {user,hasPermission}=useAuth();
  return user?.jabatan==='Super Admin'||hasPermission('survey_kepuasan_view')?<Outlet/>:<ForbiddenAccess/>;
}
const daysLeft=f=>f?.expires_at?Math.ceil((new Date(f.expires_at)-Date.now())/864e5):null;
function Countdown({f}){
  if(!f||f.answers)return null;const d=daysLeft(f);if(d==null)return null;
  return <small className={'sk-cd '+(d<=7?'bad':d<=14?'warn':'ok')}>{d<=0?'Tautan kedaluwarsa':'Sisa '+d+' hari'}</small>;
}
const columns={no_so:'No. SO',tgl_so:'Tanggal SO',no_pelanggan:'No. pelanggan',nama_pelanggan:'Pelanggan',nama_salesman:'Sales',no_barang:'No. barang',deskripsi_barang:'Barang',category_produk:'Kategori',tgl_estimasi:'Estimasi kirim',no_pengiriman:'No. pengiriman',tgl_pengiriman:'Tanggal kirim',no_invoice:'No. invoice',tgl_invoice:'Tanggal invoice'};
const pages=[['Dashboard',LayoutDashboard],['Form survei',Files],['Master pertanyaan',ClipboardList],['Laporan',ChartColumn],['Data master',Database]];
function FilterPop({label,on,chip,value,icon,shortLabel,children}){
  const [pop,setPop]=useState(null);
  const open=e=>{const r=e.currentTarget.getBoundingClientRect();setPop(p=>p?null:{x:Math.max(8,Math.min(r.left,window.innerWidth-300)),y:r.bottom+6})};
  return <>{chip?<button type="button" className={'sk-fbtn'+(on?' on':'')} onClick={open}>{icon}<span className={shortLabel?'sk-f-label-pair':''}><span className="sk-filter-label">{label}</span>{shortLabel&&<span className="sk-filter-short">{shortLabel}</span>}</span><em>{value||'Semua'}</em><ChevronDown size={14}/></button>:<button type="button" className={'sk-hf'+(on?' on':'')} aria-label={'Filter '+label} onClick={open}><Funnel size={13}/></button>}
    {pop&&<><div className="sk-fback" onClick={()=>setPop(null)}/><div className="sk-fpop sk-colpop" role="dialog" aria-label={'Filter '+label} style={{position:'fixed',left:pop.x,top:pop.y,right:'auto'}}>{children}<div className="sk-fact"><button type="button" className="sk-btn-primary" onClick={()=>setPop(null)}>Selesai</button></div></div></>}</>;
}
function ColFilter({options,selected,onChange,sortKey,srt,setSrt,extra}){
  const [q,setQ]=useState('');
  const vis=options.filter(([,l])=>String(l).toLowerCase().includes(q.toLowerCase()));
  const all=options.map(o=>o[0]),set=new Set(selected??all);
  const allVis=vis.length>0&&vis.every(([v])=>set.has(v)),someVis=vis.some(([v])=>set.has(v));
  const emit=n=>onChange(all.every(v=>n.has(v))?null:[...n]);
  const toggle=v=>{const n=new Set(set);n.has(v)?n.delete(v):n.add(v);emit(n)};
  const toggleAll=()=>{const n=new Set(set);vis.forEach(([v])=>allVis?n.delete(v):n.add(v));emit(n)};
  return <div className="sk-cf">{extra}
    {sortKey&&<div className="sk-cfsort"><button type="button" className={srt.k===sortKey&&srt.d===1?'on':''} onClick={()=>setSrt({k:sortKey,d:1})}>↑ Terkecil → terbesar (A–Z)</button><button type="button" className={srt.k===sortKey&&srt.d===-1?'on':''} onClick={()=>setSrt({k:sortKey,d:-1})}>↓ Terbesar → terkecil (Z–A)</button></div>}
    <input type="search" placeholder="Cari…" aria-label="Cari pilihan" value={q} onChange={e=>setQ(e.target.value)}/>
    <div className="sk-cflist"><label className="all"><input type="checkbox" checked={allVis} ref={el=>{if(el)el.indeterminate=!allVis&&someVis}} onChange={toggleAll}/> (Pilih semua)</label>{vis.map(([v,l])=><label key={v}><input type="checkbox" checked={set.has(v)} onChange={()=>toggle(v)}/> {l}</label>)}{!vis.length&&<p className="sk-empty">Tidak ditemukan.</p>}</div>
  </div>;
}
function Table({heads,rows,orders=false,mobileCards=false}){
  const lab=h=>h.label||h;
  return <div className={'sk-scroll'+(orders?' sk-orders':'')+(mobileCards?' sk-mobile-cards':'')}><table><thead><tr>{heads.map(h=><th key={lab(h)}>{h.cell||(h.node?<span className="sk-th">{lab(h)}<FilterPop label={lab(h)} on={h.on}>{h.node}</FilterPop></span>:h)}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j} data-label={lab(heads[j])}>{cell??'—'}</td>)}</tr>)}</tbody></table>{!rows.length&&<p className="sk-empty">Belum ada data untuk pilihan ini.</p>}</div>
}
function Pager({total,page,per,onPage}){
  const last=Math.max(Math.ceil(total/per)-1,0),cur=Math.min(page,last),from=cur*per;
  if(total<=per)return null;
  const n=v=>v.toLocaleString('id-ID');
  return <div className="sk-pager"><span>Menampilkan {n(from+1)}–{n(Math.min(from+per,total))} dari {n(total)}</span>
    <div className="sk-actions"><button disabled={cur===0} onClick={()=>onPage(0)}>« Awal</button><button disabled={cur===0} onClick={()=>onPage(cur-1)}>‹ Sebelumnya</button><b>Hal. {cur+1} / {last+1}</b><button disabled={cur===last} onClick={()=>onPage(cur+1)}>Berikutnya ›</button><button disabled={cur===last} onClick={()=>onPage(last)}>Akhir »</button></div></div>;
}
function Items({list=[]}){
  const shown=list.slice(0,3),more=list.length-shown.length;
  return <span className="sk-items" title={list.join(', ')}><span>{shown.join(', ')||'—'}</span>{more>0&&<b>+{more}</b>}</span>;
}
const periodRange=p=>{const m=/^(\d{4}) T([1-4])$/.exec(p||'');if(!m)return '';const n=['Januari','Maret','April','Juni','Juli','September','Oktober','Desember'],q=m[2]-1;return n[q*2]+' – '+n[q*2+1]+' '+m[1]};
const MONTHS=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const dmy=v=>v?new Date(v+'T00:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}):'';
const Duo=({top,sub,strong})=><span className="sk-duo"><span className={strong?'strong':''} title={typeof top==='string'?top:undefined}>{top||'—'}</span>{sub&&<small title={sub}>{sub}</small>}</span>;
const soRow=x=>[
  <Duo strong top={x.no_so} sub={dmy(x.tgl_so)}/>,
  <Duo top={x.nama_pelanggan} sub={x.no_pelanggan}/>,
  <Duo top={x.deskripsi_barang} sub={x.no_barang}/>,
  <span className="sk-cat">{x.category_produk||'Lainnya'}</span>,
  <Duo top={x.nama_salesman}/>,
  dmy(x.tgl_estimasi)||'—',
  <Duo top={x.tgl_pengiriman?dmy(x.tgl_pengiriman):<span className="sk-tag s1">Belum dikirim</span>} sub={x.no_pengiriman}/>,
  <Duo top={x.no_invoice||dmy(x.tgl_invoice)} sub={x.no_invoice&&dmy(x.tgl_invoice)}/>,
];
const monthLabel=m=>MONTHS[Number(m.slice(5,7))-1]+' '+m.slice(0,4);
function TrendChart({forms}){
  const box=useRef(null),[size,setSize]=useState({w:0,h:0});
  useEffect(()=>{const ro=new ResizeObserver(([e])=>setSize({w:e.contentRect.width,h:e.contentRect.height}));ro.observe(box.current);return()=>ro.disconnect()},[]);
  const ym=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),now=new Date(),done={};
  forms.forEach(f=>{if(f.answers&&f.submitted_at){const m=ym(new Date(f.submitted_at));done[m]=(done[m]||0)+1}});
  const labels=Array.from({length:8},(_,i)=>ym(new Date(now.getFullYear(),now.getMonth()-7+i,1))),vals=labels.map(l=>done[l]||0),mx=Math.max(...vals,1);
  const {w,h}=size,right=w-24,top=38,base=h-28;
  const mag=10**Math.floor(Math.log10(mx/4)),step=Math.max(1,[1,2,5,10].map(k=>k*mag).find(v=>v>=mx/4));
  const max=Math.ceil(mx/step)*step,ticks=Array.from({length:Math.round(max/step)+1},(_,i)=>i*step),left=18+max.toLocaleString('id-ID').length*8;
  const yOf=v=>base-v/max*(base-top);
  const pts=vals.map((v,i)=>[labels.length>1?left+12+i/(labels.length-1)*(right-left-12):(left+right)/2,yOf(v)]);
  const line=pts.map(([x,y],i)=>{if(!i)return 'M'+x+','+y;const [px,py]=pts[i-1],cx=(px+x)/2;return 'C'+cx+','+py+' '+cx+','+y+' '+x+','+y}).join(' ');
  const peak=vals.lastIndexOf(mx),p=pts[peak],tip=p&&vals[peak].toLocaleString('id-ID'),tw=tip?tip.length*8+20:0;
  return <div className="sk-trend-wrap" ref={box}>{w>0&&<svg className="sk-trend-svg" width={w} height={h} role="img" aria-label={'Jumlah respons per bulan: '+labels.map((l,i)=>monthLabel(l)+' '+vals[i]).join(', ')}>
    <defs><linearGradient id="sk-trend-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6366f1" stopOpacity=".28"/><stop offset="100%" stopColor="#6366f1" stopOpacity="0"/></linearGradient></defs>
    {ticks.map((t,i)=><g key={i}><line className="grid" x1={left} x2={right} y1={yOf(t)} y2={yOf(t)}/><text x={left-10} y={yOf(t)+4} textAnchor="end">{t.toLocaleString('id-ID')}</text></g>)}
    {pts.length>1&&<><path d={line+' L'+pts[pts.length-1][0]+','+base+' L'+pts[0][0]+','+base+' Z'} fill="url(#sk-trend-fill)"/><path className="line" d={line}/></>}
    {p&&<line className="guide" x1={p[0]} x2={p[0]} y1={p[1]} y2={base}/>}
    {pts.map(([x,y],i)=><circle key={i} className={i===peak?'peak':''} cx={x} cy={y} r={i===peak?5.5:3.5}/>)}
    {labels.map((l,i)=><text key={i} x={pts[i][0]} y={h-6} textAnchor="middle">{MONTHS[Number(l.slice(5,7))-1].slice(0,3)}</text>)}
    {p&&<g transform={'translate('+Math.min(p[0],w-tw/2-1)+','+(p[1]-36)+')'}><rect className="tip" x={-tw/2} width={tw} height="24" rx="8"/><text className="tip-text" y="16.5" textAnchor="middle">{tip}</text></g>}
  </svg>}</div>;
}
function Spark({values,label}){
  const v=values.filter(x=>x!=null);if(v.length<2)return <span/>;
  const lo=Math.min(...v),span=Math.max(...v)-lo,pts=v.map((x,i)=>[4+i/(v.length-1)*76,span?27-(x-lo)/span*22:16]);
  return <svg className="sk-spark" viewBox="0 0 84 32" role="img" aria-label={label}><polyline points={pts.join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>{pts.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="2.5" fill="currentColor"/>)}</svg>;
}
function ReportCardHead({icon:Icon,title,onClick}){
  return <div className="sk-dash-report-head"><h2><Icon size={20}/>{title}</h2><button type="button" onClick={onClick}>Lihat Detail <ArrowRight size={13}/></button></div>;
}
const quarterOf=d=>d.slice(0,4)+' T'+Math.ceil(Number(d.slice(5,7))/3);
const periodLabel=p=>p.replace(/(.*) T(.*)/,'Triwulan $2 · $1');
function NumPager({total,page,per,onPage,onPer}){
  const last=Math.max(Math.ceil(total/per)-1,0),cur=Math.min(page,last),n=v=>v.toLocaleString('id-ID');
  const start=Math.max(0,Math.min(cur-2,last-4)),nums=Array.from({length:Math.min(5,last+1)},(_,i)=>start+i);
  const go=(p,label,text)=><button type="button" aria-label={label} disabled={p<0||p>last||p===cur} onClick={()=>onPage(p)}>{text}</button>;
  return <div className="sk-npager"><span>{total?'Menampilkan '+n(cur*per+1)+'–'+n(Math.min(cur*per+per,total))+' dari '+n(total)+' data':'0 data'}</span>
    <div><label>Tampilkan <select value={per} onChange={e=>onPer(Number(e.target.value))}>{[10,25,50,100].map(v=><option key={v}>{v}</option>)}</select></label>
      {go(cur?0:-1,'Halaman pertama','«')}{go(cur-1,'Halaman sebelumnya','‹')}
      {nums.map(p=><button key={p} type="button" aria-current={p===cur?'page':undefined} onClick={()=>onPage(p)}>{n(p+1)}</button>)}
      {last>nums.at(-1)&&<>{last>nums.at(-1)+1&&<i>…</i>}<button type="button" onClick={()=>onPage(last)}>{n(last+1)}</button></>}
      {go(cur+1,'Halaman berikutnya','›')}{go(cur<last?last:last+1,'Halaman terakhir','»')}</div></div>;
}
const STATUSES=[['Sudah diisi','ok'],['Menunggu jawaban','wait'],['Belum dibuat','none']];
const formKey=x=>x.customerNo+'/'+x.period;
function FormList({records,forms,admin,can,busy,run,reload,search,find,chips,heads,rowsFor,sort,page,setPage,urlOf}){
  const [per,setPer]=useState(10),[sel,setSel]=useState(()=>new Set()),[remind,setRemind]=useState(null),[thanks,setThanks]=useState(null),[copied,setCopied]=useState(false);
  const n=v=>v.toLocaleString('id-ID'),q=search.trim().toLowerCase();
  const formOf=x=>forms.find(f=>f.customer_no===x.customerNo&&f.period===x.period);
  const rank=x=>STATUSES.findIndex(([s])=>s===x.status);
  const list=sort(records.filter(x=>[x.customer,x.customerNo,...(admin?[...x.sales,...x.items,...x.items.map(itemName)]:[])].join(' ').toLowerCase().includes(q)).sort((a,b)=>rank(a)-rank(b)));
  const cur=Math.min(page,Math.max(Math.ceil(list.length/per)-1,0)),rows=list.slice(cur*per,cur*per+per);
  const picked=list.filter(x=>sel.has(formKey(x))),fresh=picked.filter(x=>x.status==='Belum dibuat'),waiting=picked.filter(x=>x.status==='Menunggu jawaban');
  const allOn=rows.length>0&&rows.every(x=>sel.has(formKey(x))),someOn=rows.some(x=>sel.has(formKey(x)));
  const mark=(xs,on)=>setSel(s=>{const t=new Set(s);xs.forEach(x=>on?t.add(formKey(x)):t.delete(formKey(x)));return t});
  const create=list=>{if(!window.confirm(list.length===1?'Buat form untuk '+list[0].customer+'?':'Buat '+n(list.length)+' form untuk customer yang dipilih?'))return;
    run(async()=>{try{for(const x of list)await request('forms',{customerNo:x.customerNo,period:x.period})}finally{await reload()}setSel(new Set())})};
  const prepare=list=>run(async()=>{
    const ready=[],missing=[];
    for(const x of list){const {token}=await request('forms/'+formOf(x).id+'/token',{});if(token)ready.push('Yth. '+x.customer+',\nKami mengingatkan kembali untuk mengisi survei kepuasan pelanggan AQPA Indonesia periode '+periodLabel(x.period)+' melalui tautan berikut:\n'+urlOf(token)+'\nTerima kasih.');else missing.push(x.customer)}
    setCopied(false);setRemind({text:ready.join('\n\n----------\n\n'),count:ready.length,missing});
  });
  const exportRows=()=>run(()=>downloadReport('Excel','Form Survei Kepuasan',{'Form survei':[['No. CSR','Customer','Periode',...(admin?['Sales','Barang']:[]),'Status','Sumber jawaban'],...picked.map(x=>[x.customerNo,x.customer,periodLabel(x.period),...(admin?[x.sales.join(', '),x.items.map(itemName).join(', ')]:[]),x.status,formOf(x)?.answers?formOf(x).source:''])]}));
  const actions=x=>{const f=formOf(x);return <span className="sk-acts">
    {f?.answers&&<button type="button" className="sk-act" onClick={()=>setThanks(f)}><Send size={14}/> Kirim feedback</button>}
    {can.create&&f&&x.status==='Menunggu jawaban'&&<><button type="button" className="sk-act" disabled={busy} onClick={()=>prepare([x])}><Send size={14}/> Kirim pengingat</button><a className="sk-act soft" href={'/survei-pelanggan?form='+encodeURIComponent(f.id)} target="_blank" rel="noopener noreferrer" aria-label={'Isi form '+x.customerNo+' di tab baru'}><SquarePen size={14}/> Isi form</a></>}
    {can.create&&x.status==='Belum dibuat'&&<button type="button" className="sk-act" disabled={busy} onClick={()=>create([x])}><Plus size={14}/> Buat form</button>}</span>};
  const pickAll=<input type="checkbox" aria-label="Pilih semua di halaman ini" checked={allOn} ref={el=>{if(el)el.indeterminate=!allOn&&someOn}} onChange={()=>mark(rows,!allOn)}/>;
  const cells=rowsFor(rows).map((r,i)=>[<input type="checkbox" aria-label={'Pilih '+rows[i].customerNo} checked={sel.has(formKey(rows[i]))} onChange={e=>mark([rows[i]],e.target.checked)}/>,...r,actions(rows[i])]);
  return <div className="sk-form">
    <section className="sk-panel sk-ftb"><label className="sk-fsearch"><Search size={17}/><input placeholder={admin?'Cari customer atau No. CSR…':'Cari nomor CSR atau customer…'} aria-label="Cari form" value={search} onChange={e=>{find(e.target.value);setPage(0)}}/>{search&&<button type="button" aria-label="Hapus pencarian" onClick={()=>{find('');setPage(0)}}><X size={14}/></button>}</label>{chips}</section>
    {picked.length>0&&<div className="sk-bulk"><label><input type="checkbox" checked aria-label="Batalkan pilihan" title="Batalkan pilihan" onChange={()=>setSel(new Set())}/><b>{n(picked.length)} dipilih</b></label>
      {can.create&&<button type="button" className="main" disabled={busy||!waiting.length} title={waiting.length?'':'Pilih form yang menunggu jawaban'} onClick={()=>prepare(waiting)}><Send size={15}/> Kirim pengingat{waiting.length>0&&' ('+n(waiting.length)+')'}</button>}
      {can.create&&<button type="button" disabled={busy||!fresh.length} title={fresh.length?'':'Pilih customer yang formnya belum dibuat'} onClick={()=>create(fresh)}><FilePlus size={15}/> Buat form{fresh.length>0&&' ('+n(fresh.length)+')'}</button>}
      {can.export&&<button type="button" className="exp" disabled={busy} onClick={exportRows}><Download size={15}/> Export Excel</button>}</div>}
    <section className="sk-panel sk-flist">
      <Table orders heads={[{label:'Pilih',cell:pickAll},...heads,'Aksi']} rows={cells}/>
      <NumPager total={list.length} page={cur} per={per} onPage={setPage} onPer={v=>{setPer(v);setPage(0)}}/>
    </section>
    {thanks&&<ThanksCard key={thanks.id} form={thanks} onClose={()=>setThanks(null)}/>}
    {remind&&<div className="sk-modal" role="dialog" aria-modal="true" aria-label="Pesan pengingat" onClick={()=>setRemind(null)}><div className="sk-modal-box sk-remind" onClick={e=>e.stopPropagation()}>
      <div className="sk-modal-bar"><b>Pesan pengingat</b><button type="button" onClick={()=>setRemind(null)}>Tutup</button></div>
      <div className="sk-remind-body">{remind.count>0&&<><p>{n(remind.count)} pesan siap. Salin, lalu kirim ke customer lewat WhatsApp atau email.</p><textarea readOnly rows={12} aria-label="Isi pesan" value={remind.text}/><button type="button" className="sk-btn-primary" onClick={()=>navigator.clipboard.writeText(remind.text).then(()=>setCopied(true),()=>setCopied(false))}>{copied?<><Check size={15}/> Tersalin</>:<><Copy size={15}/> Salin semua</>}</button></>}
        {remind.missing.length>0&&<p className="sk-remind-miss">{n(remind.missing.length)} form tidak punya tautan aktif: {remind.missing.join(', ')}. Buka formnya untuk membuat atau memperpanjang tautan.</p>}</div>
    </div></div>}
  </div>;
}
export default function SurveyKepuasan(){
  const [data,set]=useState(null),[page,nav]=useState('Dashboard'),[period,choose]=useState(''),[error,fail]=useState(''),[busy,working]=useState(false);
  const [search,find]=useState(''),[status,filter]=useState('Semua status'),[editing,edit]=useState(null),[vitems,setVitems]=useState(null),[mrows,setMrows]=useState(null),[cov,setCov]=useState(null),[cm,setCm]=useState(null),[rd,setRd]=useState(null),[cmq,setCmq]=useState(''),[cmf,setCmf]=useState({}),[cms,setCms]=useState({k:'',d:1}),[cmpg,setCmpg]=useState(0),[fopen,setFopen]=useState(false),[ptype,setPtype]=useState('Triwulan'),[pv,setPv]=useState(null),[fs,setFs]=useState(null),[fc,setFc]=useState(null),[fp,setFp]=useState(null),[fst,setFst]=useState(null),[srt,setSrt]=useState({k:'',d:1}),[link,showLink]=useState(''),[draft,write]=useState(null),[preview,setPreview]=useState(false),[copied,setCopied]=useState(false),[vlink,setVlink]=useState(''),[vcheck,setVcheck]=useState(false),[view,setView]=useState(null),[allSales,setAllSales]=useState(false),[follow,setFollow]=useState('Semua'),[mpage,setMpage]=useState(0),[mtab,setMtab]=useState('kirim'),[pmode,setPmode]=useState('cetak'),[kperiod,setKperiod]=useState(''),[cperiod,setCperiod]=useState(''),[resp,setResp]=useState(null);
  const [dark,setDark]=useState(()=>{try{const v=localStorage.getItem('sk-dark');return v===null?true:v==='1'}catch{return true}});
  const toggleDark=()=>setDark(d=>{const v=!d;try{localStorage.setItem('sk-dark',v?'1':'0')}catch{};return v});
  const {user:authUser,logout}=useAuth(),navigate=useNavigate();
  const userName=authUser?.name||data?.user?.name||'User';
  function signOut(){if(window.confirm('Keluar dari akun ini?')){logout();navigate('/')}}
  async function reload(){set(await request('master'));setMrows(null)}
  async function run(fn){working(true);fail('');try{await fn()}catch(e){fail(e.message)}finally{working(false)}}
  useEffect(()=>{run(reload)},[]);
  useEffect(()=>{if(page!=='Dashboard'||!data?.admin)return;let live=true;const q=encodeURIComponent(JSON.stringify({type:ptype,pv,fs,fc,fp}));request('master/coverage?f='+q).then(r=>live&&setCov(r.soStats)).catch(()=>{});return()=>{live=false}},[page,data,ptype,pv,fs,fc,fp]);
  useEffect(()=>{if(page==='Data master'&&data?.admin&&!mrows)request('master/rows').then(r=>setMrows(r.rows.map(x=>({...x,_h:Object.values(x).join(' ').toLowerCase()})))).catch(e=>fail(e.message))},[page,data,mrows]);
  const admin=data?.admin,can=data?.can||(data?.admin?{view:true,viewAll:true,create:true,edit:true,export:true}:{}),all=data?.summary||[],periods=[...new Set(all.map(x=>x.period))].sort().reverse();
  const opts=ptype==='Triwulan'?periods:ptype==='Tahunan'?[...new Set(periods.map(p=>p.slice(0,4)))]:[...new Set(all.flatMap(x=>x.months||[]))].sort().reverse();
  const pvs=pv,selected=ptype==='Triwulan'&&pvs?.length===1?pvs[0]:'';
  const inS=(sel,vals)=>!sel||vals.some(v=>sel.includes(v));
  const inP=(period,months)=>pvs==null||(ptype==='Triwulan'?pvs.includes(period):ptype==='Tahunan'?pvs.includes(period.slice(0,4)):(months||[]).some(m=>pvs.includes(m)));
  const inDate=d=>pvs==null||!!d&&(ptype==='Triwulan'?pvs.includes(quarterOf(d)):pvs.some(v=>d.startsWith(v)));
  const mr=mrows||[],uniq=l=>[...new Set(l.filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'id'));
  const salesList=uniq([...all.flatMap(x=>x.sales||[]),...mr.map(r=>r.nama_salesman)]),prodList=uniq([...all.flatMap(x=>x.items||[]),...mr.map(r=>r.category_produk||'Lainnya')]);
  const custList=[...new Map([...all.map(x=>[x.customerNo,x.customer]),...mr.map(r=>[r.no_pelanggan||r.nama_pelanggan,r.nama_pelanggan])]).entries()].filter(c=>c[0]).sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'id'));
  const one=v=>ptype==='Triwulan'?periodLabel(v):ptype==='Tahunan'?'Tahun '+v:monthLabel(v);
  const plabel=pvs==null?'Semua periode':!pvs.length?'Tidak ada periode':pvs.length===1?one(pvs[0]):pvs.length+' '+(ptype==='Bulanan'?'bulan':ptype==='Tahunan'?'tahun':'triwulan')+' dipilih';
  const prange=pvs==null?'Seluruh data':pvs.length===1?(ptype==='Triwulan'?periodRange(pvs[0]):ptype==='Tahunan'?'Januari – Desember '+pvs[0]:monthLabel(pvs[0])):plabel;
  const records=all.filter(x=>inP(x.period,x.months)&&inS(fs,x.sales||[])&&inS(fc,[x.customerNo])&&inS(fp,x.items||[]));
  const keys=new Set(records.map(x=>x.customerNo+'/'+x.period)),forms=(data?.forms||[]).filter(x=>keys.has(x.customer_no+'/'+x.period));
  const done=records.filter(x=>x.status==='Sudah diisi').length;
  const pending=records.filter(x=>x.status==='Menunggu jawaban').length;
  const [year,q]=(selected||'0 T1').split(' T').map(Number);
  const previous=!selected?'':q===1?(year-1)+' T4':year+' T'+(q-1);
  const formsIn=p=>{const k=new Set(all.filter(x=>x.period===p&&inS(fs,x.sales||[])&&inS(fc,[x.customerNo])&&inS(fp,x.items||[])).map(x=>x.customerNo));return (data?.forms||[]).filter(f=>f.period===p&&k.has(f.customer_no))};
  const prevForms=previous?formsIn(previous):[],sections=report(forms,prevForms),rep=analyze(forms,prevForms);
  const mfilter=(r,withPeriod=true)=>(!withPeriod||inDate(r.tgl_pengiriman))&&inS(fs,[r.nama_salesman])&&inS(fc,[r.no_pelanggan||r.nama_pelanggan])&&inS(fp,[r.category_produk||'Lainnya']);
  const openCov=(title,group,period)=>{setCm({title,group,period,rows:null});setCmq('');setCmf({});setCms({k:'',d:1});setCmpg(0);request('master/coverage/detail?group='+group+(period?'&period='+encodeURIComponent(period):'')+'&f='+encodeURIComponent(JSON.stringify({type:ptype,pv,fs,fc,fp}))).then(r=>setCm(m=>m&&{...m,rows:r.rows})).catch(e=>{setCm(null);fail(e.message)})};
  const urlOf=token=>location.origin+'/survei-pelanggan#'+encodeURIComponent(token);
  const copy=async url=>{try{await navigator.clipboard.writeText(url);setCopied(true);setTimeout(()=>setCopied(false),2500)}catch{setCopied(false);fail('Browser ini tidak bisa menyalin otomatis. Salin tautan ini: '+url)}};
  const openView=v=>{nav('Form survei');setVitems(null);setView(v);window.scrollTo?.(0,0);setVlink('');setCopied(false);setResp(null);if(v.f){if(can.create)request('forms/'+v.f.id+'/token',{}).then(({token})=>token&&setVlink(urlOf(token))).catch(()=>{});if(v.f.answers)request('forms/'+v.f.id+'/responses').then(r=>setResp(r)).catch(()=>{const qs=v.f.questions||data.activeQuestions||[];setResp({responses:[{id:0,answers:v.f.answers,source:v.f.source||'Manual',submitted_at:v.f.submitted_at}],questions:qs,items:v.f.items})})}};
  const makeLink=(id,replace,x)=>{if(replace&&!window.confirm('Generate ulang tautan? Alamat tautan tetap sama dan masa berlakunya dihitung ulang 30 hari dari sekarang.'))return;run(async()=>{setCopied(false);if(!id){const made=await request('forms',{customerNo:x.customerNo,period:x.period,items:vitems||undefined});id=made.id;setView(v=>({...v,f:{id}}))}const {token}=await request('forms/'+id+'/link',{});const url=urlOf(token);setVlink(url);await copy(url);await reload()})};
  function go(p){setView(null);nav(p);if(p==='Form survei'&&data?.activePeriod){setPtype('Triwulan');setPv([data.activePeriod])}setMpage(0);find('');filter('Semua status');edit(null);write(null);fail('')}
  const rowsFor=list=>list.map(x=>{
    const f=forms.find(f=>f.customer_no===x.customerNo&&f.period===x.period);
    const rc=f?.response_count||0;
    const d=daysLeft(f),Icon=x.status==='Sudah diisi'?CircleCheck:x.status==='Menunggu jawaban'?Clock:CircleX,tip=f?.answers?'Sumber jawaban: '+f.source:f&&d!=null?(d<=0?'Tautan kedaluwarsa':'Tautan berlaku '+d+' hari lagi'):undefined;
    return [<Duo top={<button type="button" className="sk-csr" title="Lihat form" onClick={()=>openView({x,f})}>{x.customerNo}</button>} sub={selected?null:periodLabel(x.period)}/>,<b className="sk-cust">{x.customer}</b>,...(admin?[x.sales.join(', '),<Items list={x.items}/>]:[]),<span className="sk-statuscell"><span title={tip} className={'sk-tag s'+(x.status==='Sudah diisi'?2:x.status==='Menunggu jawaban'?1:0)}><Icon size={13}/>{x.status}{rc>1&&' ('+rc+' responden)'}</span>{d!=null&&d<=14&&<Countdown f={f}/>}</span>];
  });
  const cmp=(x,y)=>String(x??'').localeCompare(String(y??''),'id',{numeric:true});
  const sortBy=(list,acc)=>acc&&srt.k?[...list].sort((a,b)=>srt.d*cmp(acc(a),acc(b))):list;
  const cN=k=><ColFilter options={custList.map(([no,n])=>[no,no+' · '+n])} selected={fc} onChange={v=>{setFc(v);setMpage(0)}} sortKey={k} srt={srt} setSrt={setSrt}/>;
  const sN=k=><ColFilter options={salesList.map(n=>[n,n])} selected={fs} onChange={v=>{setFs(v);setMpage(0)}} sortKey={k} srt={srt} setSrt={setSrt}/>;
  const pN=k=><ColFilter options={prodList.map(c=>[c,itemName(c)])} selected={fp} onChange={v=>{setFp(v);setMpage(0)}} sortKey={k} srt={srt} setSrt={setSrt}/>;
  const tN=k=><ColFilter options={opts.map(o=>[o,one(o).replace(/^Tahun /,'')])} selected={pvs} onChange={v=>{setPv(v);setMpage(0)}} sortKey={k} srt={srt} setSrt={setSrt} extra={<label className="sk-cfty"><span>Jenis periode</span><select aria-label="Jenis periode" value={ptype} onChange={e=>{setPtype(e.target.value);setPv(null);setMpage(0)}}>{['Bulanan','Triwulan','Tahunan'].map(t=><option key={t}>{t}</option>)}</select></label>}/>;
  const stN=k=><ColFilter options={['Belum dibuat','Menunggu jawaban','Sudah diisi'].map(x=>[x,x])} selected={fst} onChange={v=>{setFst(v);setMpage(0)}} sortKey={k} srt={srt} setSrt={setSrt}/>;
  const fh={cust:(l,k)=>({label:l,node:cN(k),on:!!fc}),sales:(l,k)=>({label:l,node:sN(k),on:!!fs}),prod:(l,k)=>({label:l,node:pN(k),on:!!fp}),per:(l,k)=>({label:l,node:tN(k),on:pvs!=null})};
  const reset=()=>{setFs(null);setFc(null);setFp(null);setFst(null);setPv(null);setSrt({k:'',d:1});setMpage(0)};
  const pick=(sel,f=v=>v)=>sel==null?'Semua':sel.length===1?f(sel[0]):sel.length+' dipilih';
  const chips=<span className="sk-chipsrow"><FilterPop chip label="Periode" on={pvs!=null} value={pvs==null?'Semua':pvs.length===1?one(pvs[0]).replace(/^Tahun /,''):pvs.length+' dipilih'}>{tN()}</FilterPop>{admin&&<FilterPop chip label="Sales" on={!!fs} value={pick(fs)}>{sN()}</FilterPop>}<FilterPop chip label="Customer" shortLabel="Cust." on={!!fc} value={pick(fc,v=>(custList.find(c=>c[0]===v)||[v,v])[1])}>{cN()}</FilterPop><FilterPop chip label="Produk" on={!!fp} value={pick(fp,itemName)}>{pN()}</FilterPop>{(fs||fc||fp||pvs!=null)&&<button type="button" className="sk-freset" onClick={reset}><X size={13}/> Reset</button>}</span>;
  const resetForm=()=>{reset();find('');if(data?.activePeriod){setPtype('Triwulan');setPv([data.activePeriod])}};
  const formChips=<span className="sk-chipsrow"><FilterPop chip icon={<CalendarDays size={16}/>} label="Periode" on={pvs!=null} value={pick(pvs,v=>one(v).replace(/^Tahun /,''))}>{tN()}</FilterPop><FilterPop chip icon={<Layers size={16}/>} label="Status" on={!!fst} value={pick(fst)}>{stN()}</FilterPop><button type="button" className="sk-freset" aria-label="Reset filter" title="Reset filter" onClick={resetForm}><RefreshCw size={16}/><span>Reset filter</span></button></span>;
  const tableHeads=['No. CSR',fh.cust('Customer','customer'),...(admin?[fh.sales('Sales','sales'),fh.prod('Produk','items')]:[]),'Status'];
  const ordAcc={customer:x=>x.customer,period:x=>x.period,sales:x=>x.sales.join(', '),items:x=>x.items.map(itemName).join(', '),status:x=>x.status};
  if(editing)return <main className="sk sk-public"><AnswerForm form={editing} onCancel={()=>edit(null)} onSubmit={async answers=>{await request('forms/'+editing.id+'/manual',{answers});edit(null);await run(reload)}}/></main>;
  const stages = [
    ['Belum dibuat', records.length - done - pending, ClipboardPen],
    ['Menunggu jawaban', pending, Send],
    ['Sudah diisi', done, CircleCheck],
  ];
  const descriptions = {
    Dashboard: 'Ringkasan pengiriman dan respons pelanggan per triwulan.',
    'Data master': 'Telusuri barang, sales, dan tanggal pengiriman setiap SO.',
    'Form survei': 'Temukan formulir berdasarkan pelanggan dan status pengisian.',
    'Master pertanyaan': 'Atur pertanyaan yang digunakan untuk form baru.',
  };
  return <div className={'sk sk-shell'+(dark?' dark':'')}>
    <header className="sk-topbar">
      <div className="sk-topbar-brand"><img className="sk-logo-img" src="/logo/driver-apps-icon.png" alt="AQPA"/><span className="sk-logo-text">Survey Kepuasan<small>AQPA Indonesia</small></span></div>
      <nav className="sk-topbar-nav" aria-label="Menu Survey Kepuasan">{pages.filter(([p])=>admin||['Dashboard','Form survei'].includes(p)).map(([p,Icon])=>
        <button key={p} aria-current={p===page?'page':undefined} onClick={()=>go(p)}><Icon size={15}/><span>{p==='Dashboard'?'Ringkasan':p==='Data master'?'Data Survey':p==='Laporan'?'Laporan':p==='Master pertanyaan'?'Pertanyaan':p}</span></button>)}</nav>
      <div className="sk-topbar-right">
        <button className="sk-topbar-icon" title={dark?'Mode terang':'Mode gelap'} aria-label={dark?'Mode terang':'Mode gelap'} onClick={toggleDark}>{dark?<Sun size={16}/>:<Moon size={16}/>}</button>
        <Link to="/portal" className="sk-topbar-portal" title="Portal"><Grip size={15}/> Portal</Link>
        <button className="sk-topbar-icon sk-topbar-avatar" title={userName} aria-label={userName}>{userName[0]}</button>
      </div>
    </header>
    <main className={page==='Form survei'&&!view?'sk-main-form':page==='Laporan'?'sk-main-report':''}>
      {!(page==='Form survei'&&view)&&<header className={'sk-pagehead'+(page==='Dashboard'?' sk-dashhead':'')+(page==='Form survei'&&!view?' sk-formhead':'')+(page==='Laporan'?' sk-reporthead':'')}>
        <div className="sk-headtitle">
          {page==='Form survei'&&!view&&<span className="sk-headic"><Files size={22}/></span>}
          {page==='Laporan'&&<span className="sk-headic"><ChartColumn size={22}/></span>}
          <div>
            <h1>{page==='Dashboard'?'Survey Kepuasan Pelanggan':page==='Laporan'?'Laporan Survey Kepuasan':page}</h1>
            {page!=='Dashboard'&&page!=='Laporan'&&page!=='Form survei'&&<p>{descriptions[page]}</p>}
          </div>
        </div>
        <div className="sk-head-actions">
          {page==='Dashboard'&&<span className="sk-period-label"><CalendarDays size={14}/> <span className="sk-period-prefix">Periode: </span><span className="sk-period-value">{prange||plabel}</span></span>}
          {page==='Dashboard'&&admin&&<button className="sk-btn-primary" onClick={()=>go('Form survei')}><span className="sk-report-full">Unduh laporan</span><span className="sk-report-short">Laporan</span> <Download size={15}/></button>}
        </div>
      </header>}
  {data&&page==='Laporan'&&<section className="sk-ftool" aria-label="Filter data"><span className="sk-ftl"><Funnel size={15}/> Filter data</span>{chips}{page==='Laporan'&&can.export&&rep.n>0&&<div className="sk-actions sk-ftool-dl">{['PDF','Excel'].map(t=><button key={t} type="button" className="sk-iconbtn" title={'Unduh '+t} aria-label={'Unduh '+t} onClick={()=>run(()=>downloadReport(t,'Report Kepuasan Pelanggan '+plabel,sections,{period:plabel+' · '+prange,filters:[fs?fs.length+' sales':'',fc?fc.length+' customer':'',fp?fp.map(itemName).join(', '):''].filter(Boolean).join(' · '),kpi:rep.kpi,note:NOTE}))}>{t==='PDF'?<FileText size={17}/>:<FileSpreadsheet size={17}/>} Unduh {t}</button>)}</div>}</section>}
  {error&&<div role="alert" className="sk-panel">{error} <button onClick={()=>run(reload)}>Muat ulang</button></div>}
  {!data&&!error&&<p>Memuat data survei…</p>}
  {data&&<>
  {page==='Dashboard'&&admin&&!periods.length&&<section className="sk-panel sk-cutoff"><div className="sk-cutoff-head"><div><h2>Belum ada periode</h2><p>Dashboard terisi setelah admin menutup periode pertama di Data master, tab Daftar terkirim &amp; cut off.</p></div><button className="sk-btn-primary" onClick={()=>{go('Data master');setMtab('kirim')}}>Buka Data master</button></div></section>}
  {page==='Dashboard'&&<>{(() => {
    const summary = Object.fromEntries((sections['Ringkasan']||[]).slice(1));
    const known = v => v!=null&&v!==''&&Number.isFinite(Number(v));
    const csi = known(summary['CSI (%)']) ? summary['CSI (%)']+'%' : '—';
    const nps = known(summary['NPS']) ? summary['NPS'] : '—';
    const avgSat = known(summary['Kepuasan total (skala 5)']) ? Number(summary['Kepuasan total (skala 5)']) : null;
    const answered = forms.filter(f=>f.answers);
    const satisf=answered.reduce((a,f)=>{const s=npsValue(f);if(s!=null){if(s>=9)a[0]++;else if(s>=7)a[1]++;else if(s>=5)a[2]++;else a[3]++}return a},[0,0,0,0]);
    const slices = [['Sangat Puas',satisf[0],dark?'#818cf8':'#4f46e5'],['Puas',satisf[1],dark?'#6366f1':'#6366f1'],['Cukup Puas',satisf[2],dark?'#475569':'#94a3b8'],['Tidak Puas',satisf[3],dark?'#f87171':'#dc2626']];
    const expiring=(data.forms||[]).filter(f=>!f.answers&&f.expires_at&&daysLeft(f)<=14).sort((p,q)=>daysLeft(p)-daysLeft(q));
    const formsSent = forms.length;
    const waiting = forms.filter(f=>!f.answers&&f.expires_at&&new Date(f.expires_at)>new Date()).length;
    const unanswered = formsSent-done, noLink = unanswered-waiting;
    const share = (v,t) => t?Math.round(v/t*100):0;
    const csiNum = csi!=='—'?parseFloat(csi):null;
    const npsNum = nps!=='—'?parseFloat(nps):null;
    const topProducts=[...(rep.prod||[])].sort((a,b)=>b.v-a.v).slice(0,5);
    const topAspects=[...(rep.asp||[])].sort((a,b)=>b.v-a.v).slice(0,7);
    const scoreDist=rep.dist||[],scoreMax=Math.max(...scoreDist,1);
    const npsGroups=answered.reduce((g,f)=>{const score=npsValue(f);if(score!=null){if(score>=9)g[0]++;else if(score>=7)g[1]++;else g[2]++}return g},[0,0,0]);
    return <>
    {/* ── KPI row: 5 cards full width ── */}
    <div className="sk-kpi-grid sk-kpi-grid-ref">
      {[[Users,'Total Responden',done,records.length.toLocaleString('id-ID')+' target form','#6366f1'],
        [Star,'Rata-rata Kepuasan',avgSat==null?'â€”':avgSat.toFixed(2),'/ 5','#22c55e'],
        [ThumbsUp,'Tingkat Kepuasan',avgSat==null?'â€”':Math.round(avgSat/5*100)+'%','berdasarkan skor rata-rata','#f59e0b'],
        [BarChart3,'NPS',nps==='â€”'?'â€”':(nps>=0?'+':'')+nps,'Indeks rekomendasi','#3b82f6'],
        [CircleCheck,'Cakupan Survey',share(done,records.length)+'%',done.toLocaleString('id-ID')+' / '+records.length.toLocaleString('id-ID')+' target','#10b981'],
      ].map(([Icon,label,value,note,accent],index)=><section className={'sk-kpi sk-kpi-tone-'+index} key={label}>
          <div className="sk-kpi-head"><div className="sk-kpi-ic" style={{'--kpi-accent':accent}}><Icon size={14}/></div><span>{label}</span></div>
          <div className="sk-kpi-val"><strong>{typeof value==='number'?value.toLocaleString('id-ID'):value}</strong><small>{note}</small></div>
          <span className={'sk-kpi-art sk-kpi-art-'+index} aria-hidden="true">
            {index===0?<><b>↑</b> +12%</>:index===1||index===3?<><i/><i/><i/></>:index===2?<svg viewBox="0 0 44 28"><path d="M2 23 12 17 19 19 29 10 35 12 42 4"/><path d="m35 4 7 0 0 7"/></svg>:null}
          </span>
        </section>)}
    </div>

    {/* ── Ringkasan visual: tren, cakupan SO, dan insight ── */}
    <div className="sk-dash-row2b">
      <section className="sk-panel sk-trend-card">
        <div className="sk-title"><h2>Tren Respons Survey</h2></div>
        <TrendChart forms={forms}/>
      </section>
      {admin&&cov&&(()=>{const n=v=>v.toLocaleString('id-ID'),now=new Date(),current=now.getFullYear()+' T'+Math.ceil((now.getMonth()+1)/3);
        const stale=cov.periods.some(x=>x.masuk==null),covPeriods=cov.periods.filter(x=>!stale&&/^\d{4} T\d$/.test(x.period)&&(x.period<=current||pv)).slice(0,4),noEst=cov.periods.find(x=>x.period==='Tanpa estimasi');
        return <section className="sk-panel sk-cov-card sk-dash-coverage">
          <div className="sk-title"><h2>Cakupan Data SO per Periode</h2></div>
          <div className="sk-cov-legend-top"><span><i className="ok"/>Sesuai</span><span><i className="warn"/>Belum sesuai</span></div>
          <div className="sk-cov-hbars">{covPeriods.map(x=>{const name=x.period.replace(/(\d+) T(\d)/,'Triwulan $2 $1');
            return <div className="sk-cov-hrow" key={x.period}>
              <div className="sk-cov-hhead"><b>{name}</b><small>{n(x.so)} SO</small>
                <button type="button" title="Lihat SO yang sudah masuk triwulan" aria-label={n(x.masuk)+' SO sesuai, '+name} disabled={!x.masuk} onClick={()=>openCov('SO sesuai · '+name,'masuk',x.period)}><i className="ok"/>{n(x.masuk)}</button>
                <button type="button" title="Lihat SO yang belum masuk triwulan" aria-label={n(x.belum)+' SO belum sesuai, '+name} disabled={!x.belum} onClick={()=>openCov('SO belum sesuai · '+name,'belum',x.period)}><i className="warn"/>{n(x.belum)}</button>
              </div>
              <div className="sk-cov-htrack">
                {x.masuk>0&&<div className="ok" style={{flexGrow:x.masuk}}/>}
                {x.belum>0&&<div className="warn" style={{flexGrow:x.belum}}/>}
              </div>
            </div>})}{!covPeriods.length&&<p className="sk-empty-sm">{stale?'Server belum diperbarui. Restart server backend, lalu muat ulang halaman.':'Belum ada data periode.'}</p>}</div>
          {noEst&&<button type="button" className="sk-cov-noest" onClick={()=>openCov('SO tanpa tanggal kirim dan estimasi','belum',noEst.period)}>{n(noEst.so)} SO belum punya tanggal kirim maupun estimasi</button>}
        </section>})()}
      <section className="sk-panel sk-insight-card sk-insight-overview">
        <div className="sk-insight-heading"><span className="sk-insight-bulb"><Sparkles size={16}/></span><h2>Insight Keseluruhan</h2></div>
        <ul className="sk-insight-points">
          <li><CircleCheck size={14}/><span>{csiNum!=null?<><b>{csi}</b> pelanggan merasa puas hingga sangat puas terhadap produk AQPA Indonesia.</>:'Belum ada cukup jawaban untuk menghitung kepuasan pelanggan.'}</span></li>
          <li><CircleCheck size={14}/><span>{npsNum!=null?<>NPS sebesar <b>{nps>=0?'+':''}{nps}</b> menunjukkan loyalitas pelanggan {npsNum>=50?'sangat baik':npsNum>=0?'baik':'perlu ditingkatkan'}.</>:'NPS akan tampil setelah ada jawaban survei.'}</span></li>
          <li><CircleCheck size={14}/><span>{rep.asp?.length?<>Kepuasan tertinggi pada <b>{[...rep.asp].sort((a,b)=>b.v-a.v)[0].name}</b> ({[...rep.asp].sort((a,b)=>b.v-a.v)[0].v.toFixed(2)}).</>:'Aspek tertinggi tampil setelah data penilaian tersedia.'}</span></li>
        </ul>
        <div className="sk-insight-art" aria-hidden="true"><i/><i/><i/><i/><i/><ArrowRight size={18}/></div>
      </section>
    </div>

    {/* ── Empat kartu laporan ── */}
    <div className="sk-dash-reports">
      <section className="sk-panel sk-dash-report-card sk-product-report">
        <ReportCardHead icon={Package} title="Report Product" onClick={()=>go('Laporan')}/>
        <p className="sk-dash-report-sub">Kepuasan terhadap produk (EJM, EJF, SWG, dll).</p>
        <div className="sk-product-summary">
          <div className="sk-score-ring" style={{'--score':avgSat==null?0:Math.min(100,avgSat/5*100)}}><div><b>{avgSat==null?'—':avgSat.toFixed(2)}</b><small>/ 5</small></div></div>
          <div className="sk-score-legend">{[['Sangat Puas',satisf[0],'#5556ec'],['Puas',satisf[1],'#51a4f5'],['Cukup Puas',satisf[2],'#ffc13d'],['Tidak Puas',satisf[3],'#ef4444']].map(([label,count,color])=><div key={label}><i style={{background:color}}/><span>{label}</span><b>{share(count,satisf.reduce((a,b)=>a+b,0))}%</b></div>)}</div>
        </div>
        <div className="sk-report-mini-title">Top Produk</div>
        <div className="sk-report-rank-list">{topProducts.map(x=><div className="sk-report-rank" key={x.name}><span title={x.name}>{x.name}</span><i><b style={{width:Math.max(4,x.v/5*100)+'%'}}/></i><strong>{x.v.toFixed(2)}</strong></div>)}{!topProducts.length&&<small className="sk-empty-sm">Belum ada nilai produk.</small>}</div>
      </section>

      <section className="sk-panel sk-dash-report-card sk-service-report">
        <ReportCardHead icon={Headphones} title="Report Layanan" onClick={()=>go('Laporan')}/>
        <p className="sk-dash-report-sub">Evaluasi kualitas layanan.</p>
        <div className="sk-report-rank-list sk-service-ranks">{topAspects.map(x=><div className="sk-report-rank" key={x.name}><span title={x.name}>{x.name}</span><i><b style={{width:Math.max(4,x.v/5*100)+'%'}}/></i><strong>{x.v.toFixed(2)}</strong></div>)}{!topAspects.length&&<small className="sk-empty-sm">Belum ada penilaian layanan.</small>}</div>
      </section>

      <section className="sk-panel sk-dash-report-card sk-satisfaction-report">
        <ReportCardHead icon={Heart} title="Report Kepuasan" onClick={()=>go('Laporan')}/>
        <p className="sk-dash-report-sub">Tingkat kepuasan pelanggan secara keseluruhan.</p>
        <div className="sk-satisfaction-summary"><div className="sk-satisfaction-gauge"><div><b>{csiNum==null?'—':csiNum.toFixed(1)+'%'}</b><small>Customer Satisfaction Index</small></div></div><div className="sk-satisfaction-kpis"><div><small>CSI</small><b>{csiNum==null?'—':csiNum.toFixed(1)+'%'}</b></div><small className="sk-csi-caption">Indeks kepuasan pelanggan</small></div></div>
        <div className="sk-report-mini-title">Distribusi Kepuasan</div>
        <div className="sk-score-bars">{scoreDist.map((count,i)=><div className="sk-score-bar" key={i}><b>{share(count,scoreDist.reduce((a,b)=>a+b,0))}%</b><i><span style={{height:Math.max(3,count/scoreMax*100)+'%'}}/></i><small>{i+1}</small></div>)}</div>
      </section>

      <section className="sk-panel sk-dash-report-card sk-recommend-report">
        <ReportCardHead icon={Lightbulb} title="Report Rekomendasi" onClick={()=>go('Laporan')}/>
        <p className="sk-dash-report-sub">Faktor utama memilih AQPA.</p>
        <div className="sk-factor-bars">{(rep.fak||[]).slice(0,4).map(x=><div className="sk-factor-bar" key={x.name}><b>{share(x.n,done)}%</b><i style={{height:Math.max(4,share(x.n,done))+'%'}}/><small title={x.name}>{x.name}</small></div>)}{!rep.fak?.length&&<small className="sk-empty-sm">Belum ada faktor pilihan.</small>}</div>
        <div className="sk-nps-head"><div className="sk-report-mini-title">NPS Distribution</div><b className="sk-nps-value">NPS {npsNum==null?'—':(npsNum>=0?'+':'')+npsNum}</b></div>
        <div className="sk-nps-stacked">{npsGroups.map((v,i)=><span key={i} style={{flexGrow:v}} className={'tone-'+i}>{share(v,npsGroups.reduce((a,b)=>a+b,0))}%</span>)}</div>
        <div className="sk-nps-legend"><span>Promoter {share(npsGroups[0],npsGroups.reduce((a,b)=>a+b,0))}%</span><span>Passive + Detractor {share(npsGroups[1]+npsGroups[2],npsGroups.reduce((a,b)=>a+b,0))}%</span></div>
      </section>
    </div>

    {expiring.length>0&&<section className="sk-panel sk-warn"><div className="sk-title"><div><h2>⚠ Tautan segera berakhir</h2><p>{expiring.length} tautan dalam 14 hari atau sudah kedaluwarsa.</p></div></div>
      <div className="sk-warnlist">{expiring.slice(0,8).map(f=>{const d=daysLeft(f);return <div className="sk-warnrow" key={f.id}><div><b>{f.customer}</b><small>{f.customer_no} · {f.sales} · {f.period}</small></div><span className={'sk-cd '+(d<=7?'bad':'warn')}>{d<=0?'Kedaluwarsa':d+' hari lagi'}</span><button onClick={()=>{const row=all.find(r=>r.customerNo===f.customer_no&&r.period===f.period);if(row)openView({x:row,f})}}>Buka</button></div>})}</div>
      {expiring.length>8&&<p className="sk-note">+{expiring.length-8} lainnya di Form survei.</p>}</section>}
    </>;
  })()}</>}
  {page==='Data master'&&admin&&<section className="sk-panel sk-cutoff"><div className="sk-cutoff-head"><div><h2>Periode aktif <span className={'sk-tag s'+(data.activePeriod?2:0)}>{data.activePeriod?periodLabel(data.activePeriod):'Belum dipilih'}</span></h2><p>Periode ini otomatis tampil di tabel Form survei. Pengguna tetap bebas mengganti periode lewat filter.</p></div>
  </div>
    <div className="sk-ap" role="radiogroup" aria-label="Periode aktif">{[...new Set([...periods,...Array.from({length:4},(_,i)=>{const t=new Date().getFullYear()*4+Math.floor(new Date().getMonth()/3)-i;return Math.floor(t/4)+' T'+(t%4+1)})])].sort().reverse().map(p=>{const on=data.activePeriod===p;return <button key={p} type="button" role="radio" aria-checked={on} disabled={busy||!can.edit} className={on?'on':''} title={on?'Klik untuk menonaktifkan':'Jadikan periode aktif'} onClick={()=>run(async()=>{await request('active-period',{period:on?null:p});await reload()})}><i>{on&&<Check size={14} strokeWidth={3}/>}</i><span><b>{periodLabel(p)}</b><small>{periodRange(p)}</small></span>{on&&<em>Aktif</em>}</button>})}</div>
    {!can.edit&&<p className="sk-note">Hanya pengguna dengan hak edit yang dapat mengubah.</p>}</section>}
  {page==='Data master'&&admin&&<div className="sk-tabs" role="tablist" aria-label="Data master">
    {[['kirim','Daftar terkirim & cut off'],['so','Tarikan SO']].map(([k,l])=><button key={k} role="tab" aria-selected={mtab===k} className={mtab===k?'on':''} onClick={()=>{setMtab(k);find('');setMpage(0)}}>{l}</button>)}
  </div>}
  {page==='Data master'&&admin&&!mrows&&<section className="sk-panel"><p>Memuat data master…</p></section>}
  {page==='Data master'&&admin&&mrows&&mtab==='so'&&(()=>{
    const matches=sortBy(mrows.filter(x=>mfilter(x)).filter(x=>x._h.includes(search.toLowerCase())),columns[srt.k]?(x=>x[srt.k]):null);
    const PER=100,sync=data.sync||{},from=Math.min(mpage,Math.max(Math.ceil(matches.length/PER)-1,0))*PER;
    const when=sync.syncedAt?new Date(sync.syncedAt).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'}):null;
    return <section className="sk-panel">
      <div className="sk-title sk-wide-search"><div><h2>Tarikan penjualan SO</h2><p>{matches.length.toLocaleString('id-ID')} item barang tersimpan · diurutkan dari tanggal SO terbaru</p></div><input aria-label="Cari data master" placeholder="Cari SO, pelanggan, barang…" value={search} onChange={e=>{find(e.target.value);setMpage(0)}}/></div>
      <div className="sk-sync"><span>{when?'Terakhir disinkronkan '+when+' · dari API Akurasi':'Belum pernah disinkronkan dari API Akurasi.'}{sync.running&&' · sedang berjalan…'}</span>
        {can.edit&&<button disabled={busy||sync.running} onClick={()=>run(async()=>{await request('sales/sync',{});await reload()})}>{busy?'Menyinkronkan…':'Sinkronkan sekarang'}</button>}</div>
      {sync.error&&<p role="alert" className="sk-sync-error">Sinkronisasi terakhir gagal: {sync.error}</p>}
      <div className="sk-so"><Table heads={['No. SO',fh.cust('Pelanggan','nama_pelanggan'),'Barang',fh.prod('Kategori','category_produk'),fh.sales('Sales','nama_salesman'),'Estimasi kirim',fh.per('Pengiriman','tgl_pengiriman'),'Invoice']} rows={matches.slice(from,from+PER).map(soRow)}/></div>
      <Pager total={matches.length} page={mpage} per={PER} onPage={setMpage}/>
    </section>;
  })()}
  {page==='Data master'&&admin&&mtab==='so'&&(()=>{
    const names=data.salesNames||[],autos=data.autoOwners||{},owners=data.owners||{};
    return <section className="sk-panel">
      <div className="sk-title"><div><h2>Penugasan akun sales</h2><p>Tentukan akun staff yang boleh melihat ringkasan SO tiap sales. Jika nama akun sama dengan nama sales, penugasan terisi otomatis.</p></div></div>
      {!names.length?<p className="sk-empty">Belum ada data sales. Sinkronkan data SO terlebih dahulu.</p>
      :<div className="sk-scroll sk-assign"><table><thead><tr><th>Sales (dari Akurasi)</th><th>Akun staff</th><th>Penugasan</th></tr></thead><tbody>{names.map(name=>{
        const value=owners[name]??autos[name]??'',auto=owners[name]===undefined&&autos[name]!==undefined;
        return <tr key={name}><td data-label="Sales (dari Akurasi)"><strong>{name}</strong></td>
          <td data-label="Akun staff"><select aria-label={'Akun untuk '+name} disabled={busy||!can.edit} value={value} onChange={e=>run(async()=>{await request('owners',{sales:name,id:e.target.value});await reload()})}>
            <option value="">Belum ditugaskan</option>{(data.accounts||[]).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></td>
          <td data-label="Penugasan"><span className={'sk-tag s'+(value?(auto?1:2):0)}>{value?(auto?'Otomatis dari nama':'Manual'):'Belum ditugaskan'}</span></td></tr>})}</tbody></table></div>}
    </section>;
  })()}
  {page==='Data master'&&admin&&mrows&&mtab==='kirim'&&(()=>{
    const cutoffs=data.cutoffs||[];
    const shipped=mrows.filter(x=>x.terkirim);
    const pendingRows=shipped.filter(x=>!x.period);
    const pendingSo=new Set(pendingRows.map(x=>x.no_so)).size;
    const closedPeriods=[...new Set(cutoffs.map(c=>c.period))].sort().reverse();
    const kp=kperiod||(pendingRows.length?'PENDING':closedPeriods[0])||'ALL';
    const now=new Date(),quarters=Array.from({length:4},(_,i)=>{const t=now.getFullYear()*4+Math.floor(now.getMonth()/3)-i;return Math.floor(t/4)+' T'+(t%4+1)});
    const target=cperiod||quarters[0];
    const source=(kp==='PENDING'?pendingRows:kp==='ALL'?shipped:shipped.filter(x=>x.period===kp)).filter(x=>mfilter(x,false));
    const groups=new Map();
    for(const x of source){
      const key=[x.nama_salesman,x.no_pelanggan,x.category_produk,x.period||'-'].join('|');
      if(!groups.has(key))groups.set(key,{sales:x.nama_salesman,no:x.no_pelanggan,customer:x.nama_pelanggan,product:x.category_produk||'—',period:x.period});
    }
    const q=search.toLowerCase();
    const list0=[...groups.values()].filter(g=>[g.sales,g.no,g.customer,g.product].join(' ').toLowerCase().includes(q)).sort((a,b)=>(b.period||'9').localeCompare(a.period||'9')||(a.customer||'').localeCompare(b.customer||'')||(a.product||'').localeCompare(b.product||''));
    const list=['sales','customer','product','period'].includes(srt.k)?sortBy(list0,g=>g[srt.k]):list0;
    const PER=100,from=Math.min(mpage,Math.max(Math.ceil(list.length/PER)-1,0))*PER;
    const fmt=d=>new Date(d).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'});
    const order=[...cutoffs].sort((a,b)=>a.id-b.id),nth=c=>order.filter(o=>o.period===c.period&&o.id<=c.id).length;
    return <>
    <section className="sk-panel sk-cutoff">
      <div className="sk-cutoff-head"><div><h2>Tutup periode <span className={'sk-tag s'+(pendingSo?1:2)}>{pendingSo?pendingSo+' SO menunggu cut off':'Semua data sudah masuk periode'}</span></h2>
        <p>Pengiriman yang sudah terkirim terkumpul di satu daftar. Saat admin menekan <b>Tutup Periode</b>, seluruh data baru yang menunggu masuk ke daftar triwulan yang dipilih dan tercatat di riwayat cut off.</p></div>
        <div className="sk-actions">{can.edit?<><select aria-label="Triwulan tujuan" value={target} onChange={e=>{setCperiod(e.target.value);setKperiod(e.target.value);setMpage(0)}}>{quarters.map(p=><option key={p} value={p}>{periodLabel(p)}</option>)}</select>
          <button className="sk-btn-primary" disabled={busy||!pendingSo} onClick={()=>{if(window.confirm('Tutup periode untuk '+periodLabel(target)+'?\n\n'+pendingSo+' SO ('+pendingRows.length+' item barang) yang menunggu akan masuk ke '+periodLabel(target)+'. Tindakan ini tercatat dan tidak dapat dibatalkan.'))run(async()=>{await request('cutoff',{period:target});setKperiod(target);setMpage(0);await reload()})}}>Tutup Periode</button></>:<span className="sk-note">Hanya pengguna dengan hak edit yang dapat menutup periode.</span>}</div></div>
    </section>
    <section className="sk-panel">
      <div className="sk-title"><div><h2>Riwayat cut off</h2><p>{cutoffs.length?cutoffs.length+' kali cut off tercatat':'Belum ada cut off.'}</p></div></div>
      {cutoffs.length>0&&<Table mobileCards heads={['Triwulan','Cut off ke-','Tanggal cut off','Ditutup oleh','Jumlah SO','Jumlah item barang']} rows={cutoffs.map(c=>[<strong>{periodLabel(c.period)}</strong>,'#'+nth(c),fmt(c.cutoff_at),c.by||'—',c.so_count.toLocaleString('id-ID'),c.row_count.toLocaleString('id-ID')])}/>}
    </section>
    <section className="sk-panel">
      <div className="sk-title"><div><h2>Daftar pelanggan terkirim</h2><p>{list.length.toLocaleString('id-ID')} baris customer dan produk · hanya pengiriman yang sudah terkirim</p></div>
        <div className="sk-head-actions"><select aria-label="Periode" value={kp} onChange={e=>{setKperiod(e.target.value);setMpage(0)}}>{pendingRows.length>0&&<option value="PENDING">Menunggu cut off ({pendingSo} SO)</option>}{closedPeriods.map(p=><option key={p} value={p}>{periodLabel(p)}</option>)}<option value="ALL">Semua</option></select>
          <input aria-label="Cari daftar terkirim" placeholder="Cari sales, customer, produk…" value={search} onChange={e=>{find(e.target.value);setMpage(0)}}/></div></div>
      <div className="sk-kirim"><Table heads={[fh.cust('Customer','customer'),fh.sales('Sales','sales'),fh.prod('Produk','product'),'Triwulan']} rows={list.slice(from,from+PER).map(g=>[<Duo strong top={g.customer} sub={g.no}/>,g.sales,<span className="sk-cat">{g.product}</span>,<span className={'sk-tag s'+(g.period?2:1)}>{g.period?periodLabel(g.period):'Menunggu cut off'}</span>])}/></div>
      <Pager total={list.length} page={mpage} per={PER} onPage={setMpage}/>
    </section></>;
  })()}
  {page==='Form survei'&&!view&&<FormList {...{records:fst?records.filter(x=>fst.includes(x.status)):records,forms,admin,can,busy,run,reload,search,find,rowsFor,urlOf}} chips={formChips} heads={tableHeads} sort={l=>sortBy(l,ordAcc[srt.k])} page={mpage} setPage={setMpage}/>}
  {page==='Form survei'&&view&&(()=>{const {x}=view,f=(data.forms||[]).find(g=>g.id===view.f?.id)||view.f,done=!!f?.answers,d=daysLeft(f);
    const qs=f?.questions||data.activeQuestions||data.templates?.[0]?.questions||[];
    const form={period:x.period,customer:x.customer,sales:x.sales.join(', '),version:data.activeVersion,...f,questions:qs,items:vitems||f?.items||x.items||[]};
    const note=done?'Jawaban '+(f.source||'')+(f.submitted_at?' · '+new Date(f.submitted_at).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'}):''):f?'Form menunggu jawaban customer.':'Pratinjau: ini tampilan yang akan diterima customer.';
    const active=f&&d!=null&&d>0,tone=d!=null&&d<=7?'bad':d!=null&&d<=14?'warn':'ok';
    const mode=pmode==='jawaban'&&!done?'cetak':pmode;
    const fmt=t=>new Date(t).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'});
    const until=f?.expires_at,created=until?new Date(new Date(until).getTime()-30*864e5):null;
    return <div className="sk-detail">
      {/* Kartu hero lama dinonaktifkan: chip No. CSR, status, dan Isi manual pindah ke header Pratinjau form. */}
      {false&&<section className={'sk-panel sk-hero '+(!done&&can.create?(f&&!active?'bad':tone):'ok')}>
        <div className="sk-dhead">
        <div className="sk-dtitle"><span className="sk-chip">{x.customerNo}</span>{/* DISEMBUNYIKAN: nama customer dan info sales/periode/barang <div><h2>{x.customer}</h2><p>{f?.sales||x.sales.join(', ')} · {periodLabel(x.period)} · {(form.items||[]).map(itemName).join(', ')}</p></div> */}</div>
        <div className="sk-dright"><span className={'sk-tag s'+(done?2:f?1:0)}>{done?'Sudah diisi':f?'Menunggu jawaban':'Belum dibuat'}</span>
          {!done&&f&&can.create&&<button disabled={busy} onClick={()=>edit({...form,id:f.id,factors:data.factors})}>Isi manual</button>}
        </div>
        </div>
        {/* DISEMBUNYIKAN: baris "Produk" (chip produk dan tombol Tambah produk).
        {!done&&can.create&&(()=>{const cur=form.items,opts=[...new Set([...Object.keys(PRODUCT_NAMES),'NON GTE','OTHER'])].filter(k=>!cur.includes(k));
          const setItems=async l=>{if(!l.length)return;if(f)await run(async()=>{await request('forms/'+f.id+'/items',{items:l});await reload()});else setVitems(l)};
          return <div className="sk-prodrow"><span>Produk:</span>{cur.map(k=><span className="sk-pchip" key={k}>{itemName(k)}<button type="button" aria-label={'Hapus '+k} disabled={busy||cur.length<2} onClick={()=>setItems(cur.filter(v=>v!==k))}>×</button></span>)}
            <select aria-label="Tambah produk" value="" disabled={busy} onChange={e=>e.target.value&&setItems([...cur,e.target.value])}><option value="">+ Tambah produk</option>{opts.map(k=><option key={k} value={k}>{itemName(k)}</option>)}</select></div>})()}
        */}
        {/* DISEMBUNYIKAN: kartu "Tautan survei customer" (alamat tautan, masa berlaku, sisa hari).
        {!done&&can.create&&<div className="sk-linkcard">
        <div className="sk-lc-title"><h3><Link2 size={16}/> Tautan survei customer</h3>{active&&<span className={'sk-cd '+tone}>{d<=14&&'⚠ '}Sisa {d} hari</span>}</div>
        {active?<>
          {vlink?<div className="sk-lp-row"><input aria-label="Tautan publik" readOnly value={vlink} onFocus={e=>e.target.select()}/></div>
          :<p className="sk-lp-warn">Alamat tautan lama tidak tersimpan. Buat tautan baru untuk menyalinnya (tautan lama tidak berlaku lagi).</p>}
          <div className="sk-lc-grid"><div><small>Dibuat</small><b>{fmt(created)}</b></div><div><small>Berlaku sampai</small><b>{fmt(until)}</b></div><div><small>Masa berlaku</small><b>30 hari · sisa {d} hari</b></div><div><small>Pemakaian</small><b>Sekali pakai</b></div></div>
          <div className="sk-lc-bar"><u style={{width:Math.max(3,Math.min(100,d/30*100))+'%'}}/></div>
          {d<=14&&<p className="sk-lp-warn">Tautan akan berakhir {d<=7?'sangat ':''}segera. Ingatkan customer atau ganti tautan agar berlaku 30 hari lagi.</p>}
        </>:<>
          <p className="sk-lc-empty">{f?.expires_at?'Tautan sebelumnya sudah kedaluwarsa. ':'Tautan belum dibuat. '}Periksa pratinjau form di bawah. Jika sudah sesuai, buat tautan (berlaku 30 hari, sekali pakai) lalu kirim ke customer.</p>
        </>}
      </div>}
        */}
      </section>}
      <header className="sk-pvbar">
        <button type="button" className="sk-pvback" title="Kembali ke daftar" aria-label="Kembali ke daftar" onClick={()=>setView(null)}><ArrowLeft size={18}/></button>
        <h1>Pratinjau form</h1>
        <div className="sk-pvmeta"><span className="sk-chip">{x.customerNo}</span><span className={'sk-tag s'+(done?2:f?1:0)}>{done?'Sudah diisi'+(f?.response_count>1?' ('+f.response_count+' responden)':''):f?'Menunggu jawaban':'Belum dibuat'}</span>{f&&can.create&&<button type="button" disabled={busy} onClick={()=>edit({...form,id:f.id,factors:data.factors})}>{done?'Tambah responden':'Isi manual'}</button>}</div>
        <div className="sk-pvtabs" role="tablist" aria-label="Tampilan pratinjau">{[['cetak','Form cetak',Printer],['input','Form inputan',SquarePen],...(done?[['jawaban','Jawaban'+(resp?' ('+resp.responses.length+')':''),MessageCircle]]:[])]
        .map(([k,l,Icon])=><button key={k} type="button" role="tab" aria-selected={mode===k} onClick={()=>setPmode(k)}><Icon size={17}/> {l}</button>)}</div>
        <div className="sk-pvacts">
          {can.create&&<ShareButton url={vlink} busy={busy} copied={copied} onCopy={()=>run(()=>copy(vlink))} onGenerate={()=>makeLink(f?.id,!!active,x)}/>}
          {['PDF','Word'].map(t=><button key={t} type="button" disabled={busy} title={'Unduh form cetak ('+t+')'} onClick={()=>run(()=>downloadPaper(t,form))}><FileText size={17} className={t==='PDF'?'ic-pdf':'ic-word'}/> {t}</button>)}
        </div>
      </header>
        {mode==='jawaban'&&resp?<div className="sk-resp-list">{resp.responses.map((r,idx)=>{
          const map=toMap(r.answers),qs=(resp.questions||[]).filter(q=>q.type!=='section'),items=typeof resp.items==='string'?JSON.parse(resp.items):resp.items||[];
          const points=qs.map(q=>{
            const v=map[q.id];
            if(v===''||v==null)return null;
            let answer;
            if(q.type==='nps')answer=<span>{v}</span>;
            else if(isRated(q)&&q.perItem)answer=<div className="sk-resp-itemlist">{(Array.isArray(v)?v:[]).map((x,i)=><span key={i}>{itemName(items[i])||'Item '+(i+1)}<b>{x||'—'}{q.type==='scale'?' / '+q.max:''}</b></span>)}</div>;
            else if(isRated(q))answer=<strong>{v}{q.type==='scale'?' / '+q.max:''}</strong>;
            else if(q.type==='choice'&&q.mode==='multi')answer=<span>{(Array.isArray(v)?v:[v]).join(', ')}</span>;
            else answer=<span>{String(v)}</span>;
            return <details key={q.id} className="sk-resp-point"><summary><span>{q.title}</span><ChevronDown size={16}/></summary><div className="sk-resp-answer">{answer}</div></details>;
          }).filter(Boolean);
          return <details key={r.id} className="sk-resp-card">
            <summary className="sk-resp-head"><span className="sk-resp-headcopy"><strong>Responden {idx+1}</strong><span className="sk-resp-meta">{r.source} · {new Date(r.submitted_at).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'})} · {points.length} poin</span></span><ChevronDown size={18} className="sk-resp-arrow"/></summary>
            <div className="sk-resp-body">{points.length?points:<p className="sk-empty">Belum ada poin jawaban.</p>}</div>
          </details>})}{!resp.responses.length&&<p className="sk-empty">Belum ada jawaban.</p>}</div>
        :mode==='jawaban'?<p className="sk-empty">Memuat jawaban…</p>
        :mode==='input'?<div className="sk sk-public sk-previewbox sk-pvinput"><AnswerForm key={(f?.id||'new')+'i'+form.items.join()} form={form} customerView preview readOnly={done} note={note}/></div>
        :<PaperView form={form} id={(f?.id||'new')+form.items.join()+(f?.submitted_at||'')}/>}
    </div>})()}
  {page==='Master pertanyaan'&&admin&&data.templates[0]&&(()=>{
    const active=data.templates[0],archive=data.templates.slice(1);
    const changed=!!draft&&JSON.stringify(draft)!==JSON.stringify(active.questions);
    const upd=(i,patch)=>write(draft.map((x,j)=>j===i?{...x,...patch}:x));
    const move=(i,d)=>{const j=i+d;if(j<0||j>=draft.length)return;const n=[...draft];[n[i],n[j]]=[n[j],n[i]];write(n)};
    const make=type=>({id:'q'+Math.random().toString(36).slice(2,9),type,title:'',help:'',...(type!=='section'&&{required:true}),...(type==='scale'&&{min:1,max:5,minLabel:'Sangat tidak puas',maxLabel:'Sangat puas',tt:false,csi:true,perItem:false}),...(type==='desc'&&{options:[{label:'Buruk',score:1},{label:'Cukup',score:2},{label:'Baik',score:3}],tt:false,csi:true,perItem:false}),...(type==='choice'&&{mode:'single',options:['Pilihan 1','Pilihan 2'],max:3}),...(type==='long'&&{requiredIfLow:false}),...(type==='section'&&{box:false})});
    const typeName={section:'Judul bagian',scale:'Skala angka',desc:'Pilihan deskriptif',nps:'Rekomendasi 0–10',choice:'Pilihan',text:'Jawaban singkat',long:'Jawaban panjang'};
    const valid=!!draft&&draft.some(q=>q.type!=='section')&&draft.every(q=>q.title.trim()&&(q.type!=='choice'||q.options.length>=2&&q.options.every(o=>o.trim()))&&(q.type!=='desc'||q.options.length>=2&&q.options.every(o=>o.label.trim())));
    const summaryOf=q=>q.type==='scale'?q.min+'–'+q.max+(q.tt?' + TT':''):q.type==='desc'?q.options.length+' pilihan bernilai':q.type==='choice'?({single:'Satu pilihan',multi:'Banyak pilihan (maks '+q.max+')',dropdown:'Dropdown'}[q.mode]):'';
    const sample={period:selected||'2026 T4',customer:'Nama Customer',sales:'Sales',items:['SWG','EJM'],version:'pratinjau',questions:draft||active.questions};
    return <>
    <section className="sk-panel">
      <div className="sk-title"><div><h2>Pertanyaan aktif <span className="sk-tag s2">Versi {active.version}</span></h2><p>{active.questions.filter(q=>q.type!=='section').length} pertanyaan · dipakai untuk semua form baru</p></div>
        {draft===null&&<div className="sk-actions"><button onClick={()=>setPreview(true)}>Pratinjau form</button>{can.edit&&<button className="sk-btn-primary" onClick={()=>write(JSON.parse(JSON.stringify(active.questions)))}><Pencil size={15}/> Ubah pertanyaan</button>}</div>}</div>
      {draft===null?<ol className="sk-qlist">{active.questions.map((q,i)=>q.type==='section'?<li key={q.id} className="sk-qsec">{q.title}</li>:<li key={q.id}><span>{i+1}</span><div className="sk-qbody"><b>{q.title}</b><small>{typeName[q.type]}{summaryOf(q)&&' · '+summaryOf(q)}{q.perItem&&' · per jenis barang'}{q.csi&&' · masuk CSI'}</small></div></li>)}</ol>
      :<form onSubmit={e=>{e.preventDefault();run(async()=>{await request('templates',{questions:draft.map(q=>({...q,title:q.title.trim()}))});write(null);await reload()})}}>
        <div className="sk-qnote"><Info size={16}/><span>Perubahan disimpan sebagai versi baru dan hanya berlaku untuk form yang dibuat setelahnya. Form yang sudah ada dan jawabannya tidak berubah.</span></div>
        <div className="sk-qedit">{draft.map((q,i)=><div className={'sk-qcard'+(q.type==='section'?' sec':'')} key={q.id}>
          <div className="sk-qhead"><span className="sk-qnum">{q.type==='section'?'§':draft.slice(0,i+1).filter(x=>x.type!=='section').length}</span>
            <input aria-label={'Judul '+(i+1)} value={q.title} placeholder={q.type==='section'?'Judul bagian…':'Tulis pertanyaan…'} onChange={e=>upd(i,{title:e.target.value})}/>
            <select aria-label="Tipe" value={q.type} onChange={e=>{const n=make(e.target.value);write(draft.map((x,j)=>j===i?{...n,id:x.id,title:x.title,help:x.help}:x))}}>{Object.entries(typeName).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
            <div className="sk-qtools">
              <button type="button" title="Naikkan" aria-label="Naikkan" disabled={i===0} onClick={()=>move(i,-1)}><ChevronUp size={16}/></button>
              <button type="button" title="Turunkan" aria-label="Turunkan" disabled={i===draft.length-1} onClick={()=>move(i,1)}><ChevronDown size={16}/></button>
              <button type="button" className="sk-qdel" title="Hapus" aria-label="Hapus" disabled={draft.length===1} onClick={()=>write(draft.filter((_,j)=>j!==i))}><Trash2 size={15}/></button></div></div>
          <div className="sk-qopts">
            <input aria-label="Keterangan" placeholder="Keterangan (opsional)" value={q.help||''} onChange={e=>upd(i,{help:e.target.value})}/>
            {q.type==='scale'&&<div className="sk-qrowopt"><label>Dari <select value={q.min} onChange={e=>upd(i,{min:+e.target.value})}>{[0,1].map(n=><option key={n}>{n}</option>)}</select></label><label>Sampai <select value={q.max} onChange={e=>upd(i,{max:+e.target.value})}>{[2,3,4,5,6,7,8,9,10].map(n=><option key={n}>{n}</option>)}</select></label>
              <input aria-label="Label awal" placeholder={'Label '+q.min} value={q.minLabel||''} onChange={e=>upd(i,{minLabel:e.target.value})}/><input aria-label="Label akhir" placeholder={'Label '+q.max} value={q.maxLabel||''} onChange={e=>upd(i,{maxLabel:e.target.value})}/></div>}
            {q.type==='desc'&&<div className="sk-qlistopt">{q.options.map((o,k)=><div key={k} className="sk-qrowopt"><input aria-label="Pilihan" placeholder={'Pilihan '+(k+1)} value={o.label} onChange={e=>upd(i,{options:q.options.map((x,j)=>j===k?{...x,label:e.target.value}:x)})}/><label>Skor <input type="number" min="0" max="100" value={o.score} onChange={e=>upd(i,{options:q.options.map((x,j)=>j===k?{...x,score:+e.target.value}:x)})}/></label><button type="button" className="sk-x" aria-label="Hapus pilihan" disabled={q.options.length<=2} onClick={()=>upd(i,{options:q.options.filter((_,j)=>j!==k)})}><Trash2 size={14}/></button></div>)}<button type="button" className="sk-qmini" onClick={()=>upd(i,{options:[...q.options,{label:'',score:q.options.length+1}]})}><Plus size={14}/> Tambah pilihan</button><small>Skor tertinggi dianggap 100% saat dihitung CSI.</small></div>}
            {q.type==='choice'&&<div className="sk-qlistopt"><div className="sk-qrowopt"><label>Bentuk <select value={q.mode} onChange={e=>upd(i,{mode:e.target.value})}><option value="single">Satu pilihan</option><option value="multi">Banyak pilihan</option><option value="dropdown">Dropdown</option></select></label>{q.mode==='multi'&&<label>Maksimal <input type="number" min="1" max={q.options.length} value={q.max} onChange={e=>upd(i,{max:+e.target.value})}/></label>}</div>
              {q.options.map((o,k)=><div key={k} className="sk-qrowopt"><input aria-label="Pilihan" placeholder={'Pilihan '+(k+1)} value={o} onChange={e=>upd(i,{options:q.options.map((x,j)=>j===k?e.target.value:x)})}/><button type="button" className="sk-x" aria-label="Hapus pilihan" disabled={q.options.length<=2} onClick={()=>upd(i,{options:q.options.filter((_,j)=>j!==k)})}><Trash2 size={14}/></button></div>)}<button type="button" className="sk-qmini" onClick={()=>upd(i,{options:[...q.options,'']})}><Plus size={14}/> Tambah pilihan</button></div>}
            {q.type==='section'&&<div className="sk-qflags"><label><input type="checkbox" checked={!!q.box} onChange={e=>upd(i,{box:e.target.checked})}/> Tampilkan sebagai kotak ringkasan (tanpa judul, lebar penuh)</label></div>}
            {q.type!=='section'&&<div className="sk-qflags">
              <label><input type="checkbox" checked={!!q.required} onChange={e=>upd(i,{required:e.target.checked})}/> Wajib diisi</label>
              {(q.type==='scale'||q.type==='desc')&&<><label><input type="checkbox" checked={!!q.tt} onChange={e=>upd(i,{tt:e.target.checked})}/> Boleh “TT”</label><label><input type="checkbox" checked={!!q.csi} onChange={e=>upd(i,{csi:e.target.checked})}/> Masuk hitungan CSI</label><label><input type="checkbox" checked={!!q.perItem} onChange={e=>upd(i,{perItem:e.target.checked})}/> Ulangi per jenis barang</label></>}
              {q.type==='long'&&<label><input type="checkbox" checked={!!q.requiredIfLow} onChange={e=>upd(i,{requiredIfLow:e.target.checked})}/> Wajib bila ada nilai rendah</label>}</div>}
          </div></div>)}</div>
        <div className="sk-qaddrow">{[['scale','Skala angka'],['desc','Pilihan deskriptif'],['nps','Rekomendasi 0–10'],['choice','Pilihan'],['text','Jawaban singkat'],['long','Jawaban panjang'],['section','Judul bagian']].map(([t,l])=><button type="button" className="sk-qadd" key={t} onClick={()=>write([...draft,make(t)])}><Plus size={15}/> {l}</button>)}</div>
        <div className="sk-qfoot"><span>{draft.filter(q=>q.type!=='section').length} pertanyaan{!changed&&' · belum ada perubahan'}{changed&&!valid&&' · lengkapi judul dan pilihan'}</span>
          <div className="sk-actions"><button type="button" onClick={()=>setPreview(true)}>Pratinjau</button><button type="button" onClick={()=>write(null)}>Batal</button><button className="sk-btn-primary" disabled={busy||!changed||!valid}>Terbitkan versi {active.version+1}</button></div></div>
      </form>}
    </section>
    {preview&&<div className="sk-modal" role="dialog" aria-modal="true" onClick={()=>setPreview(false)}><div className="sk-modal-box" onClick={e=>e.stopPropagation()}><div className="sk-modal-bar"><b>Pratinjau form pelanggan</b><button onClick={()=>setPreview(false)}>Tutup</button></div><div className="sk sk-public sk-previewbox"><AnswerForm key={JSON.stringify(sample.questions)} form={sample} preview onSubmit={async()=>{}}/></div></div></div>}
    {archive.length>0&&<section className="sk-panel"><h2>Riwayat versi</h2>{archive.map(t=><details key={t.version}><summary>Versi {t.version} · {t.questions.filter(q=>q.type!=='section').length} pertanyaan · arsip</summary><ol className="sk-qlist sk-qold">{t.questions.filter(q=>q.type!=='section').map((q,i)=><li key={q.id}><span>{i+1}</span>{q.title}</li>)}</ol></details>)}</section>}
    </>;
  })()}
  {cm&&(()=>{const q=cmq.toLowerCase(),R=cm.rows||[],PER=50,tkey='tgl',inF=(k,v)=>!cmf[k]||cmf[k].includes(v);
      const uniq=(f)=>[...new Set(R.map(f))].filter(Boolean).sort((a,b)=>String(a).localeCompare(String(b),'id',{numeric:true}));
      const d=t=>t?new Date(t+'T00:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}):'—';
      const acc={so:r=>r.so,customer:r=>r.customer,barang:r=>r.barang,jenis:r=>itemName(r.jenis),tgl:r=>r[tkey]||''};
      let all=R.filter(r=>(!q||[r.so,r.customer,r.noCustomer,r.barang,itemName(r.jenis),r.sales].join(' ').toLowerCase().includes(q))&&inF('so',r.so)&&inF('customer',r.customer)&&inF('jenis',r.jenis)&&inF('tgl',r[tkey]||''));
      if(acc[cms.k])all=[...all].sort((a,b)=>cms.d*String(acc[cms.k](a)).localeCompare(String(acc[cms.k](b)),'id',{numeric:true}));
      const last=Math.max(Math.ceil(all.length/PER)-1,0),cur=Math.min(cmpg,last),setF=k=>v=>{setCmf(f=>({...f,[k]:v}));setCmpg(0)};
      const col=(label,k,options)=>({label,on:!!cmf[k],node:<ColFilter options={options} selected={cmf[k]??null} onChange={setF(k)} sortKey={k} srt={cms} setSrt={setCms}/>});
      const heads=[col('No. SO','so',uniq(r=>r.so).map(v=>[v,v])),col('Customer','customer',uniq(r=>r.customer).map(v=>[v,v])),{label:'Barang',on:false,node:<div className="sk-cfsort"><button type="button" className={cms.k==='barang'&&cms.d===1?'on':''} onClick={()=>setCms({k:'barang',d:1})}>↑ A–Z</button><button type="button" className={cms.k==='barang'&&cms.d===-1?'on':''} onClick={()=>setCms({k:'barang',d:-1})}>↓ Z–A</button></div>},col('Jenis barang','jenis',uniq(r=>r.jenis).map(v=>[v,itemName(v)])),col('Tanggal kirim / estimasi','tgl',uniq(r=>r[tkey]||'').map(v=>[v,d(v)]))];
      return <div className="sk-modal" role="dialog" aria-modal="true" onClick={()=>setCm(null)}><div className="sk-modal-box sk-covbox" onClick={e=>e.stopPropagation()}>
        <div className="sk-modal-bar"><b>{cm.title}</b><button onClick={()=>setCm(null)}>Tutup</button></div>
        <div className="sk-covbody"><div className="sk-covtools"><input type="search" aria-label="Cari SO" placeholder="Cari SO, customer, barang, jenis…" value={cmq} onChange={e=>{setCmq(e.target.value);setCmpg(0)}}/><span>{cm.rows?all.length.toLocaleString('id-ID')+' item barang · '+new Set(all.map(r=>r.so)).size.toLocaleString('id-ID')+' SO':'Memuat…'}</span></div>
          {cm.rows&&<><Table heads={heads} rows={all.slice(cur*PER,cur*PER+PER).map(r=>[<strong>{r.so}</strong>,<span>{r.customer}<small className="sk-sub">{r.noCustomer} · {r.sales}</small></span>,r.barang,itemName(r.jenis),<span>{d(r.tgl)}{!r.terkirim&&r.tgl&&<small className="sk-sub">Estimasi, belum dikirim</small>}</span>])}/>
          <Pager total={all.length} page={cur} per={PER} onPage={setCmpg}/></>}</div></div></div>})()}
  {rd&&<div className="sk-modal" role="dialog" aria-modal="true" onClick={()=>setRd(null)}><div className="sk-modal-box sk-covbox" onClick={e=>e.stopPropagation()}><div className="sk-modal-bar"><b>{rd.title}</b><button onClick={()=>setRd(null)}>Tutup</button></div><div className="sk-covbody"><span className="sk-covcount">{rd.rows.length} customer</span><Table heads={rd.heads} rows={rd.rows}/></div></div></div>}
  {page==='Laporan'&&admin&&(()=>{
    const f1=v=>v==null?'–':v.toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1});
    const openRd=(kind,name)=>{const g=n=>n==null?'–':f1(n);
      if(kind==='sales')setRd({title:'Hasil sales · '+name,heads:['Customer','Status','CSI','Rekomendasi'],rows:(rep.sd[name]||[]).map(x=>[x.customer,<span className={'sk-tag s'+(x.status==='Sudah menjawab'?2:0)}>{x.status}</span>,x.csi==null?'–':g(x.csi)+'%',x.rec??'–'])});
      else setRd({title:({prod:'Kepuasan produk',asp:'Kepuasan aspek',fak:'Faktor pemasok'})[kind]+' · '+name,heads:['Customer','Sales','Jawaban'],rows:(rep.who[kind].get(name)||[]).map(x=>[x.customer,x.sales,x.ans])})};
    const hb=(list,max,fmt,kind)=>list.length?list.map(x=>{const v=x.v??x.n,lo=x.v!=null&&x.v<4;return <button type="button" className={'sk-hb sk-hbx'+(lo?' lo':'')} key={x.name} title="Lihat customer dan jawabannya" onClick={()=>openRd(kind,x.name)}><span title={x.name}>{x.name}</span><i><u style={{width:Math.min(100,100*v/max)+'%'}}/></i><b>{fmt(x)}</b></button>}):<p className="sk-note">Belum ada data.</p>;
    const tb=(name,align=[],onRow)=>{const [head,...rows]=sections[name];return rows.length?<div className="sk-scroll sk-report-table"><table className="sk-rt"><thead><tr>{head.map((h,i)=><th key={h} className={align.includes(i)?'c':''}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j} data-label={head[j]} className={align.includes(j)?'c':''}>{onRow&&j===0?<button type="button" className="sk-csr" title="Lihat customer" onClick={()=>onRow(c)}>{c}</button>:c}</td>)}</tr>)}</tbody></table></div>:<p className="sk-note">Tidak ada.</p>};
    if(!rep.n)return <section className="sk-panel"><h2>Belum ada jawaban untuk dilaporkan</h2><p>Report terisi otomatis setelah jawaban customer masuk pada filter ini ({plabel}).</p></section>;
    const rateOf=r=>r.sent?100*r.cust/r.sent:null,rate=Math.round(rateOf(rep)||0),limited=rate<50||rep.n<5;
    const lastP=pvs?.length?[...pvs].sort().at(-1):null,endQ=!lastP?'9999':ptype==='Triwulan'?lastP:ptype==='Tahunan'?lastP+' T4':quarterOf(lastP);
    const hist=periods.filter(p=>p<=endQ).slice(0,6).reverse().map(p=>analyze(formsIn(p))),was=prevForms.length?analyze(prevForms):null;
    const card=(Icon,title,hint,body,cls='')=><section className={'sk-panel sk-lcard '+cls}><header><Icon size={19}/><h3>{title}</h3>{hint&&<small>{hint}</small>}</header>{body}</section>;
    const fold=(Icon,title,count,tone,body)=><details className="sk-panel sk-lfold"><summary><Icon size={19}/><b>{title}</b><span className={'sk-tag s'+tone}>{count}</span><ChevronDown size={18}/></summary>{body}</details>;
    const kpi=(Icon,label,value,note,get,unit,digits,cls='',bar=null)=>{
      const a=get(rep),b=was&&get(was),d=a==null||b==null?null:Number((a-b).toFixed(digits));
      return <section className={cls}><span className="lab">{label}</span><Icon className="ic" size={19}/><strong>{value}</strong><Spark values={hist.map(get)} label={label+' per triwulan'}/>{bar}
        <div className="foot"><small>{note}</small>{d!=null&&<em className={d>0?'up':d<0?'down':''}>{d>0?'↑ +':d<0?'↓ −':'± '}{Math.abs(d).toLocaleString('id-ID',{minimumFractionDigits:digits,maximumFractionDigits:digits})}{unit} <i>vs. triwulan lalu</i></em>}</div></section>};
    const row=(kind,x,pct,text,lead)=><button type="button" key={x.name} className={'sk-lrow'+(x.v!=null&&x.v<4?' lo':'')} title={x.name+' · lihat customer dan jawabannya'} onClick={()=>openRd(kind,x.name)}>{lead}<span>{x.name}</span><i style={{'--p':Math.max(0,Math.min(100,pct))+'%'}}><u/><s/></i><b>{text}</b></button>;
    const asp=[...rep.asp].sort((a,b)=>b.v-a.v),high=asp.filter(x=>x.v>=4.5).length;
    const groups=[['hi',Trophy,'Skor tinggi','≥ 4,5',x=>x.v>=4.5],['mid',Medal,'Skor menengah','4,0 – 4,4',x=>x.v>=4&&x.v<4.5],['low',TriangleAlert,'Skor rendah','< 4,0',x=>x.v<4]].map(g=>[...g.slice(0,4),asp.filter(g[4])]).filter(g=>g[4].length);
    const resume=[
      rep.csi!=null&&[CircleCheck,rep.csi>=80?'good':'bad','Kepuasan '+(rep.csi>=80?'sangat tinggi':rep.csi>=60?'cukup tinggi':'rendah'),'CSI '+f1(rep.csi)+'% ('+(rep.csi>=80?'mencapai':'di bawah')+' target 80%).'],
      rep.nps!=null&&[ThumbsUp,rep.nps>=0?'':'bad','Loyalitas '+(rep.nps>=50?'sangat kuat':rep.nps>=0?'positif':'perlu perhatian'),'NPS '+rep.kpi[1][1]+(rep.nps===100?' (semua responden merekomendasikan).':'.')],
      rep.tot!=null&&[Star,rep.tot>=3?'':'bad','Penilaian umum '+(rep.tot>=4?'positif':rep.tot>=3?'cukup':'rendah'),'Rata-rata '+f1(rep.tot)+' dari 5. '+high+' dari '+asp.length+' aspek mendapat skor ≥ 4,5.'],
    ].filter(Boolean);
    const distN=rep.dist.reduce((a,b)=>a+b,0),circ=2*Math.PI*46;let turn=0;
    const dist=[['Sangat Puas','#4338ca'],['Puas','#8b7cf6'],['Cukup','#34d399'],['Kurang','#fbbf24'],['Sangat Kurang','#f87171']].map(([l,c],i)=>{const v=rep.dist[4-i],len=distN?v/distN*circ:0,at=turn;turn+=len;return {l:'Skor '+(5-i)+' ('+l+')',c,v,len,at}});
    return <div className="sk-rp">
    <div className="sk-lkpi">
      {kpi(Target,'CSI',rep.kpi[0][1],rep.csi==null?'Belum ada nilai':(rep.csi>=80?'Mencapai':'Di bawah')+' target 80%',r=>r.csi,' p.p.',1,'main',<div className="bar"><u style={{width:Math.min(100,rep.csi||0)+'%'}}/><s title="Target 80%"/></div>)}
      {kpi(ThumbsUp,'NPS',rep.kpi[1][1],'% merekomendasikan − % tidak',r=>r.nps,'',0)}
      {kpi(Star,'Kepuasan rata-rata',rep.kpi[2][1],'Rata-rata penilaian umum (skala 5)',r=>r.tot,'',1)}
      {kpi(Users,'Tingkat respons',rep.kpi[3][1],rate+'% customer sudah menjawab',rateOf,' p.p.',0,rate<50?'low':'')}
    </div>
    <div className="sk-l3">
      {card(ClipboardList,'Resume hasil survey','',<div className="sk-lres">{resume.map(([Icon,tone,t,d])=><div key={t} className={tone}><Icon size={20}/><p><b>{t}</b>{d}</p></div>)}{limited&&<div className="warn"><TriangleAlert size={20}/><p><b>Data terbatas</b>{rate<50?'Hanya ':''}{rep.cust} dari {rep.sent} customer ({rate}%) yang sudah menjawab, jadi hasilnya belum mewakili semua customer.</p></div>}</div>)}
      {card(Layers,'Kepuasan per aspek','Skala 1–5',asp.length?<div className="sk-lasp"><div className="axis"><i><em>Target 4,0</em></i></div>{groups.map(([k,Icon,t,range,list])=><div key={k}><div className={'grp '+k}><Icon size={16}/><b>{t}</b><small>{list.length} aspek, skor {range}</small><em>Rata-rata {f1(list.reduce((a,x)=>a+x.v,0)/list.length)}</em></div>{list.map(x=>row('asp',x,(x.v-1)/4*100,f1(x.v)))}</div>)}</div>:<p className="sk-note">Belum ada data.</p>)}
      {card(BarChart3,'Distribusi kepuasan','',<div className="sk-ldist"><svg viewBox="0 0 120 120" role="img" aria-label={'Rata-rata kepuasan '+f1(rep.tot)+' dari 5'}><circle className="bg" cx="60" cy="60" r="46"/>{dist.map(x=>x.v>0&&<circle key={x.l} cx="60" cy="60" r="46" stroke={x.c} strokeDasharray={x.len+' '+(circ-x.len)} strokeDashoffset={-x.at} transform="rotate(-90 60 60)"/>)}<text x="60" y="63" className="n">{f1(rep.tot)}</text><text x="60" y="78">Rata-rata</text></svg>
        <ul>{dist.map(x=><li key={x.l}><i style={{background:x.c}}/>{x.l}<b>{distN?Math.round(100*x.v/distN):0}%</b></li>)}</ul><span className="cnt"><Users size={16}/> {rep.n} responden</span></div>)}
    </div>
    <div className="sk-g2">{card(Users,'Hasil per sales','',tb('Hasil per sales',[1,2,3,4],n=>openRd('sales',n)))}{card(BarChart3,'Faktor pemilihan pemasok','Jumlah pemilih dari '+rep.n+' jawaban',rep.fak.length?<div className="sk-lfak">{rep.fak.map((x,i)=>row('fak',x,100*x.n/rep.n,x.n,<em>{i+1}</em>))}</div>:<p className="sk-note">Belum ada data.</p>)}</div>
    {fold(Package,'Kepuasan per produk',rep.prod.length,2,hb(rep.prod,5,x=>f1(x.v),'prod'))}
    {fold(ClipboardList,'Perlu ditindaklanjuti',rep.tl.length,rep.tl.length?1:2,tb('Perlu ditindaklanjuti',[3]))}
    {fold(MessageCircle,'Daftar jawaban',rep.det.length,2,tb('Daftar jawaban',[2,3,4]))}
    <p className="sk-note">{NOTE}</p></div>;
  })()}
  </>}</main></div>
}
