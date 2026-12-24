import { useEffect,useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FileText, FileSpreadsheet, Funnel, LayoutDashboard, Database, Files, ClipboardList, ChartColumn, ArrowRight, CalendarDays, ShieldCheck, ClipboardPen, CircleCheck, Send, Grip, Power, Users, BarChart3, Star, TrendingUp, Plus, Trash2, ChevronUp, ChevronDown, Pencil, Info, Download, Link2, Copy, X, RefreshCw, ExternalLink, Check, ArrowLeft } from 'lucide-react';
import { AnswerForm, request } from './form';
import ForbiddenAccess from '../components/layouts/commons/ForbiddenAccess';
import { Outlet } from 'react-router-dom';
import { PaperForm, downloadPaper } from './paper';
import { npsValue, itemName, PRODUCT_NAMES } from './scoring';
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
const columns={no_so:'No. SO',tgl_so:'Tanggal SO',no_pelanggan:'No. pelanggan',nama_pelanggan:'Pelanggan',nama_salesman:'Sales',no_barang:'No. barang',deskripsi_barang:'Barang',category_produk:'Kategori',tgl_estimasi:'Estimasi kirim',no_pengiriman:'No. pengiriman',tgl_pengiriman:'Tanggal kirim'};
const pages=[['Dashboard',LayoutDashboard],['Data master',Database],['Form survei',Files],['Master pertanyaan',ClipboardList],['Laporan',ChartColumn]];
function FilterPop({label,on,chip,value,children}){
  const [pop,setPop]=useState(null);
  const open=e=>{const r=e.currentTarget.getBoundingClientRect();setPop(p=>p?null:{x:Math.max(8,Math.min(r.left,window.innerWidth-300)),y:r.bottom+6})};
  return <>{chip?<button type="button" className={'sk-fbtn'+(on?' on':'')} onClick={open}><span>{label}</span><em>{value||'Semua'}</em><ChevronDown size={14}/></button>:<button type="button" className={'sk-hf'+(on?' on':'')} aria-label={'Filter '+label} onClick={open}><Funnel size={13}/></button>}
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
function Table({heads,rows,orders=false}){
  const lab=h=>h.label||h;
  return <div className={orders ? "sk-scroll sk-orders" : "sk-scroll"}><table><thead><tr>{heads.map(h=><th key={lab(h)}>{h.node?<span className="sk-th">{lab(h)}<FilterPop label={lab(h)} on={h.on}>{h.node}</FilterPop></span>:h}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j} data-label={lab(heads[j])}>{cell??'—'}</td>)}</tr>)}</tbody></table>{!rows.length&&<p className="sk-empty">Belum ada data untuk pilihan ini.</p>}</div>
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
const monthLabel=m=>MONTHS[Number(m.slice(5,7))-1]+' '+m.slice(0,4);
const quarterOf=d=>d.slice(0,4)+' T'+Math.ceil(Number(d.slice(5,7))/3);
const periodLabel=p=>p.replace(/(.*) T(.*)/,'Triwulan $2 · $1');
export default function SurveyKepuasan(){
  const [data,set]=useState(null),[page,nav]=useState('Dashboard'),[period,choose]=useState(''),[error,fail]=useState(''),[busy,working]=useState(false);
  const [search,find]=useState(''),[status,filter]=useState('Semua status'),[editing,edit]=useState(null),[vitems,setVitems]=useState(null),[mrows,setMrows]=useState(null),[cov,setCov]=useState(null),[cm,setCm]=useState(null),[rd,setRd]=useState(null),[cmq,setCmq]=useState(''),[cmf,setCmf]=useState({}),[cms,setCms]=useState({k:'',d:1}),[cmpg,setCmpg]=useState(0),[fopen,setFopen]=useState(false),[ptype,setPtype]=useState('Triwulan'),[pv,setPv]=useState(null),[fs,setFs]=useState(null),[fc,setFc]=useState(null),[fp,setFp]=useState(null),[fst,setFst]=useState(null),[srt,setSrt]=useState({k:'',d:1}),[link,showLink]=useState(''),[draft,write]=useState(null),[preview,setPreview]=useState(false),[copied,setCopied]=useState(false),[vlink,setVlink]=useState(''),[vcheck,setVcheck]=useState(false),[view,setView]=useState(null),[allSales,setAllSales]=useState(false),[follow,setFollow]=useState('Semua'),[mpage,setMpage]=useState(0),[mtab,setMtab]=useState('kirim'),[pmode,setPmode]=useState('cetak'),[kperiod,setKperiod]=useState(''),[cperiod,setCperiod]=useState('');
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
  const prevForms=(data?.forms||[]).filter(f=>previous&&f.period===previous&&inS(fc,[f.customer_no])),sections=report(forms,prevForms),rep=analyze(forms,prevForms);
  const mfilter=(r,withPeriod=true)=>(!withPeriod||inDate(r.tgl_pengiriman))&&inS(fs,[r.nama_salesman])&&inS(fc,[r.no_pelanggan||r.nama_pelanggan])&&inS(fp,[r.category_produk||'Lainnya']);
  const openCov=(title,group,period)=>{setCm({title,group,period,rows:null});setCmq('');setCmf({});setCms({k:'',d:1});setCmpg(0);request('master/coverage/detail?group='+group+(period?'&period='+encodeURIComponent(period):'')+'&f='+encodeURIComponent(JSON.stringify({type:ptype,pv,fs,fc,fp}))).then(r=>setCm(m=>m&&{...m,rows:r.rows})).catch(e=>{setCm(null);fail(e.message)})};
  const urlOf=token=>location.origin+'/survei-pelanggan#'+encodeURIComponent(token);
  const copy=async url=>{try{await navigator.clipboard.writeText(url);setCopied(true)}catch{setCopied(false)}};
  const openView=v=>{nav('Form survei');setVitems(null);setView(v);window.scrollTo?.(0,0);setVlink('');setCopied(false);if(v.f&&!v.f.answers&&can.create)request('forms/'+v.f.id+'/token',{}).then(({token})=>token&&setVlink(urlOf(token))).catch(()=>{})};
  const makeLink=(id,replace,x)=>{if(replace&&!window.confirm('Perpanjang tautan? Alamat tautan tetap sama dan masa berlakunya dihitung ulang 30 hari dari sekarang.'))return;run(async()=>{setCopied(false);if(!id){const made=await request('forms',{customerNo:x.customerNo,period:x.period,items:vitems||undefined});id=made.id;setView(v=>({...v,f:{id}}))}const {token}=await request('forms/'+id+'/link',{});const url=urlOf(token);setVlink(url);await copy(url);await reload()})};
  function go(p){setView(null);nav(p);if(p==='Form survei'&&data?.activePeriod){setPtype('Triwulan');setPv([data.activePeriod])}setMpage(0);find('');filter('Semua status');edit(null);write(null);fail('')}
  const rowsFor=list=>list.map(x=>{
    const f=forms.find(f=>f.customer_no===x.customerNo&&f.period===x.period);
    const inputLink = can.create && f && !f.answers && x.status === 'Menunggu jawaban' && (
      <a className="sk-input-link" href={'/survei-pelanggan?form='+encodeURIComponent(f.id)} target="_blank" rel="noopener noreferrer"
        aria-label={'Buka form input '+x.customerNo+' di tab baru'}>Isi form <ExternalLink size={13} aria-hidden="true"/></a>
    );
    return [<button type="button" className="sk-csr" title="Lihat form" onClick={()=>openView({x,f})}>{x.customerNo}</button>,x.customer,periodLabel(x.period),...(admin?[x.sales.join(', '),<Items list={x.items}/>]:[]),<span className="sk-statuscell"><span className={'sk-tag s'+(x.status==='Sudah diisi'?2:x.status==='Menunggu jawaban'?1:0)}>{x.status}</span><Countdown f={f}/></span>,...(can.create?[f?.answers?f.source:(inputLink || null)]:[])];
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
  const chips=<span className="sk-chipsrow"><FilterPop chip label="Periode" on={pvs!=null} value={pvs==null?'Semua':pvs.length===1?one(pvs[0]).replace(/^Tahun /,''):pvs.length+' dipilih'}>{tN()}</FilterPop>{admin&&<FilterPop chip label="Sales" on={!!fs} value={pick(fs)}>{sN()}</FilterPop>}<FilterPop chip label="Customer" on={!!fc} value={pick(fc,v=>(custList.find(c=>c[0]===v)||[v,v])[1])}>{cN()}</FilterPop><FilterPop chip label="Produk" on={!!fp} value={pick(fp,itemName)}>{pN()}</FilterPop>{(fs||fc||fp||pvs!=null)&&<button type="button" className="sk-freset" onClick={reset}><X size={13}/> Reset</button>}</span>;
  const tableHeads=['No. CSR',fh.cust('Customer','customer'),fh.per('Periode','period'),...(admin?[fh.sales('Sales','sales'),fh.prod('Barang','items')]:[]),{label:'Status',node:stN('status'),on:!!fst},...(can.create?['Jawaban']:[])];
  const ordAcc={customer:x=>x.customer,period:x=>x.period,sales:x=>x.sales.join(', '),items:x=>x.items.map(itemName).join(', '),status:x=>x.status};
  const orderTable=<Table orders heads={tableHeads} rows={rowsFor(sortBy(records.filter(x=>inS(fst,[x.status])&&[x.customer,x.customerNo].join(' ').toLowerCase().includes(search.toLowerCase())),ordAcc[srt.k]))}/>;
  if(editing)return <main className="sk sk-public"><AnswerForm form={editing} onCancel={()=>edit(null)} onSubmit={async answers=>{await request('forms/'+editing.id+'/manual',{answers});edit(null);await run(reload)}}/></main>;
  const customerCount = records.length;
  const progress = records.length ? Math.round(done * 100 / records.length) : 0;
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
    Laporan: 'Tinjau penilaian pelanggan dan masukan yang perlu ditindaklanjuti.',
  };
  return <div className="sk sk-shell">
    <aside>
      <div className="sk-brand"><img src="/logo/driver-apps-icon.png" alt="AQPA" /><span className="sk-label"><b>Survey Kepuasan</b><small>AQPA Indonesia</small></span></div>
      <nav aria-label="Menu Survey Kepuasan">{pages.filter(([p])=>admin||['Dashboard','Form survei'].includes(p)).map(([p,Icon])=>
        <button key={p} aria-current={p===page?'page':undefined} onClick={()=>go(p)}><Icon size={18}/><span className="sk-label">{p}</span></button>)}</nav>
      <div className="sk-bar-right">
        <Link to="/portal" className="sk-side-item" title="Portal"><Grip size={18}/><span className="sk-label">Portal</span></Link>
        <div className="sk-profile">
          <span className="sk-avatar-letter">{userName[0]}</span>
          <span className="sk-label sk-avatar-name"><b>{userName}</b><small>{admin?'Admin':'Staff'}</small></span>
          <button className="sk-logout-btn" title="Keluar" aria-label="Keluar" onClick={signOut}><Power size={16}/></button>
        </div>
      </div>
    </aside>
    <main>
      <header className="sk-pagehead">
        <div className="sk-headtitle">
          {page==='Form survei'&&view&&<button className="sk-back sk-back-i" title="Kembali ke daftar" aria-label="Kembali ke daftar" onClick={()=>setView(null)}><ArrowLeft size={18}/></button>}
          <span className="sk-headicon">{(()=>{const Icon=(pages.find(([p])=>p===page)||pages[0])[1];return <Icon size={22}/>})()}</span>
          <div>
            <small className="sk-eyebrow">Survey Kepuasan</small>
            <h1>{page==='Dashboard'?'Ringkasan survei':page}</h1>
            {page==='Dashboard'
              ?<div className="sk-chips"><span><CalendarDays size={13}/>{plabel}</span><span><Users size={13}/>{admin?'Semua sales':'Data Anda'}</span></div>
              :<p>{descriptions[page]}</p>}
          </div>
        </div>
        <div className="sk-head-actions">
                    
          {page==='Dashboard'&&admin&&<button className="sk-btn-primary" onClick={()=>go('Form survei')}>Buka form survei <ArrowRight size={15}/></button>}
        </div>
      </header>
  {data&&['Dashboard','Laporan'].includes(page)&&<section className="sk-ftool" aria-label="Filter data"><span className="sk-ftl"><Funnel size={15}/> Filter data</span>{chips}{page==='Laporan'&&can.export&&rep.n>0&&<div className="sk-actions sk-ftool-dl">{['PDF','Excel'].map(t=><button key={t} type="button" className="sk-iconbtn" title={'Unduh '+t} aria-label={'Unduh '+t} onClick={()=>run(()=>downloadReport(t,'Report Kepuasan Pelanggan '+plabel,sections,{period:plabel+' · '+prange,filters:[fs?fs.length+' sales':'',fc?fc.length+' customer':'',fp?fp.map(itemName).join(', '):''].filter(Boolean).join(' · '),kpi:rep.kpi,note:NOTE}))}>{t==='PDF'?<FileText size={17}/>:<FileSpreadsheet size={17}/>} Unduh {t}</button>)}</div>}</section>}
  {error&&<div role="alert" className="sk-panel">{error} <button onClick={()=>run(reload)}>Muat ulang</button></div>}
  {!data&&!error&&<p>Memuat data survei…</p>}
  {data&&<>
  {page==='Dashboard'&&admin&&!periods.length&&<section className="sk-panel sk-cutoff"><div className="sk-cutoff-head"><div><h2>Belum ada periode</h2><p>Dashboard terisi setelah admin menutup periode pertama di Data master, tab Daftar terkirim &amp; cut off.</p></div><button className="sk-btn-primary" onClick={()=>{go('Data master');setMtab('kirim')}}>Buka Data master</button></div></section>}
  {page==='Dashboard'&&<>{(() => {
    const salesMap = {};
    records.forEach(r => { (r.sales||[]).forEach(s => { if(!salesMap[s]) salesMap[s]={total:0,done:0}; salesMap[s].total++; if(r.status==='Sudah diisi') salesMap[s].done++; }); });
    const salesList = Object.entries(salesMap).sort((a,b)=>b[1].done-a[1].done||b[1].total-a[1].total||a[0].localeCompare(b[0]));
    const needAction = records.filter(x=>x.status==='Menunggu jawaban');
    const followRows = needAction;
    const summary = Object.fromEntries((sections['Ringkasan']||[]).slice(1));
    const csi = summary['CSI (%)'] != null && summary['CSI (%)'] !== '—' ? summary['CSI (%)']+'%' : '—';
    const nps = summary['NPS'] ?? '—';
    const answered = forms.filter(f=>f.answers);
    const score = f => npsValue(f)??NaN;
    const promotor = answered.filter(f=>score(f)>=9).length;
    const pasif = answered.filter(f=>score(f)>=7&&score(f)<9).length;
    const detraktor = answered.filter(f=>score(f)<7).length; // NaN tidak dihitung
    const npsTotal = promotor+pasif+detraktor;
    const slices = [['Merekomendasikan',promotor,'#6366f1'],['Netral',pasif,'#cbd5e1'],['Tidak merekomendasikan',detraktor,'#ef4444']];
    const expiring=(data.forms||[]).filter(f=>!f.answers&&f.expires_at&&daysLeft(f)<=14).sort((p,q)=>daysLeft(p)-daysLeft(q));
    return <>
    <div className="sk-stats">
      {[[Users,'Target pelanggan',customerCount,'Periode terpilih','purple'],
        [BarChart3,'Tingkat respons',progress+'%',done+' dari '+records.length+' pelanggan','blue'],
        [Star,'Kepuasan · CSI',csi,done+' jawaban masuk','amber'],
        [TrendingUp,'Rekomendasi · NPS',nps,'Skala −100 hingga 100','green'],
      ].map(([Icon,label,value,sub,color])=>
        <section className={'sk-stat sk-stat-'+color} key={label}><div className="sk-stat-icon"><Icon size={18}/></div><p>{label}</p><strong>{value}</strong><small>{sub}</small></section>
      )}
    </div>
    {admin&&cov&&(()=>{const st=cov,n=v=>(v||0).toLocaleString('id-ID');
      return <section className="sk-panel sk-cover"><div className="sk-title"><div><h2>Cakupan data SO · {plabel}</h2><p>{n(st.total)} SO pada filter ini · satu SO yang terkirim bertahap bisa muncul di lebih dari satu kelompok</p></div><button onClick={()=>{go('Data master');setMtab('kirim')}}>Data master ↗</button></div>
        <div className="sk-cv-tiles"><button type="button" className="ok" onClick={()=>openCov('Terkirim & masuk periode · '+plabel,'closed')}><small>Terkirim &amp; masuk periode</small><b>{n(st.closed.so)} SO</b><span>{n(st.closed.rows)} item barang · {n(st.closed.customers)} customer</span></button>
          <button type="button" className={st.pending.so?'warn':''} onClick={()=>openCov('Terkirim, menunggu cut off · '+plabel,'pending')}><small>Terkirim, menunggu cut off</small><b>{n(st.pending.so)} SO</b><span>{n(st.pending.rows)} item barang · belum masuk triwulan mana pun</span></button>
          <button type="button" onClick={()=>openCov('Belum terkirim · '+plabel,'unshipped')}><small>Belum terkirim</small><b>{n(st.unshipped.so)} SO</b><span>{n(st.unshipped.rows)} item barang · belum ada tanggal DO</span></button></div>
        <div className="sk-cv-tabs"><div><h3>Terkirim per periode</h3><Table heads={['Periode','SO','Item barang','Customer']} rows={st.periods.map(x=>[<button type="button" className="sk-csr" title="Lihat daftar SO" onClick={()=>openCov('Terkirim · '+periodLabel(x.period),'closed',x.period)}>{periodLabel(x.period)}</button>,n(x.so),n(x.rows),n(x.customers)])}/></div>
          <div><h3>Sisa belum terkirim · perkiraan periode</h3><Table heads={['Estimasi kirim','SO','Item barang']} rows={st.estimated.map(x=>[<button type="button" className="sk-csr" title="Lihat daftar SO" onClick={()=>openCov('Belum terkirim · estimasi '+(x.period.includes(' T')?periodLabel(x.period):x.period),'unshipped',x.period)}>{x.period.includes(' T')?periodLabel(x.period):x.period}</button>,n(x.so),n(x.rows)])}/>
            {st.pending.so>0&&<p className="sk-note-s">Menunggu cut off: {n(st.pending.so)} SO akan masuk triwulan berjalan saat ditutup.</p>}</div></div></section>})()}
    {expiring.length>0&&<section className="sk-panel sk-warn"><div className="sk-title"><div><h2>⚠ Perhatian khusus · tautan segera berakhir</h2><p>{expiring.length} tautan survei berakhir dalam 14 hari atau sudah kedaluwarsa. Customer belum menjawab.</p></div></div>
      <div className="sk-warnlist">{expiring.slice(0,8).map(f=>{const d=daysLeft(f);return <div className="sk-warnrow" key={f.id}><div><b>{f.customer}</b><small>{f.customer_no} · {f.sales} · {f.period}</small></div><span className={'sk-cd '+(d<=7?'bad':'warn')}>{d<=0?'Kedaluwarsa':d+' hari lagi'}</span><button onClick={()=>{const row=all.find(r=>r.customerNo===f.customer_no&&r.period===f.period);if(row)openView({x:row,f})}}>Buka</button></div>})}</div>
      {expiring.length>8&&<p className="sk-note">+{expiring.length-8} lainnya di menu Form survei.</p>}</section>}
    <section className="sk-panel">
      <div className="sk-title"><div><h2>Tindak lanjut pelanggan</h2><p>{needAction.length ? needAction.length+' pelanggan sudah dikirimi form, belum menjawab' : 'Tidak ada form yang menunggu jawaban'}</p></div>
      </div>
      <Table orders heads={tableHeads} rows={rowsFor(followRows)}/>
    </section>
    <div className="sk-mid">
      <section className="sk-panel sk-sales-chart">
        <div className="sk-title"><h2>Respons per sales</h2><button onClick={()=>go('Laporan')}>Laporan ↗</button></div>
        <p>Pelanggan yang menjawab dari total target</p>
        <div className="sk-bars">{(allSales?salesList:salesList.slice(0,8)).map(([name,v])=>{
          const initials=name.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase(),pct=v.total?Math.round(v.done/v.total*100):0;
          return <div className="sk-bar-row" key={name} title={name+' · '+pct+'%'}>
            <span className="sk-bar-avatar">{initials}</span>
            <span className="sk-bar-name">{name}</span>
            <div className="sk-bar-track"><div className="sk-bar-fill" style={{width:pct+'%'}}/></div>
            <span className="sk-bar-val">{v.done}/{v.total}</span>
          </div>;
        })}{!salesList.length&&<p className="sk-empty">Belum ada data sales.</p>}</div>
        {salesList.length>8&&<button className="sk-more" onClick={()=>setAllSales(!allSales)}>{allSales?'Tampilkan lebih sedikit':'Lihat semua '+salesList.length+' sales'}</button>}
      </section>
      <section className="sk-panel sk-donut-card">
        <div className="sk-title"><h2>Distribusi rekomendasi</h2></div>
        <p>Seberapa mungkin pelanggan merekomendasikan AQPA (skor 0–10). NPS = % yang merekomendasikan − % yang tidak merekomendasikan.</p>
        <div className="sk-donut-wrap">
          <svg className="sk-donut" viewBox="0 0 120 120" role="img" aria-label={'Distribusi rekomendasi, '+npsTotal+' jawaban'}>
            <circle cx="60" cy="60" r="40" fill="none" stroke="#f1f5f9" strokeWidth="18"/>
            {(()=>{let offset=0;return slices.map(([l,v,c])=>{const d=npsTotal?v/npsTotal*251.2:0;const o=offset;offset+=d;return d>0&&<circle key={l} cx="60" cy="60" r="40" fill="none" stroke={c} strokeWidth="18" strokeDasharray={d+' '+(251.2-d)} strokeDashoffset={-o} transform="rotate(-90 60 60)"/>})})()}
            <text x="60" y="58" textAnchor="middle" fontSize="22" fontWeight="700" fill="#1e293b">{npsTotal}</text>
            <text x="60" y="74" textAnchor="middle" fontSize="10" fill="#94a3b8">Jawaban</text>
          </svg>
          <div className="sk-donut-legend">
            {slices.map(([l,v,c])=><div key={l}><span style={{background:c}}/><i>{l}<small>{({'Merekomendasikan':'Memberi skor 9–10','Netral':'Memberi skor 7–8','Tidak merekomendasikan':'Memberi skor 0–6'})[l]}</small></i><b>{v}</b><em>{npsTotal?Math.round(v/npsTotal*100):0}%</em></div>)}
            {!npsTotal&&<small>Belum ada jawaban masuk.</small>}
          </div>
        </div>
      </section>
    </div>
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
      <div className="sk-title"><div><h2>Tarikan penjualan SO</h2><p>{matches.length.toLocaleString('id-ID')} item barang tersimpan · diurutkan dari tanggal SO terbaru</p></div><input aria-label="Cari data master" placeholder="Cari SO, pelanggan, barang…" value={search} onChange={e=>{find(e.target.value);setMpage(0)}}/></div>
      <div className="sk-sync"><span>{when?'Terakhir disinkronkan '+when+' · dari API Akurasi':'Belum pernah disinkronkan dari API Akurasi.'}{sync.running&&' · sedang berjalan…'}</span>
        {can.edit&&<button disabled={busy||sync.running} onClick={()=>run(async()=>{await request('sales/sync',{});await reload()})}>{busy?'Menyinkronkan…':'Sinkronkan sekarang'}</button>}</div>
      {sync.error&&<p role="alert" className="sk-sync-error">Sinkronisasi terakhir gagal: {sync.error}</p>}
      <Table heads={Object.entries(columns).map(([k,l])=>k==='tgl_pengiriman'?fh.per(l,k):k==='nama_pelanggan'?fh.cust(l,k):k==='nama_salesman'?fh.sales(l,k):k==='category_produk'?fh.prod(l,k):l)} rows={matches.slice(from,from+PER).map(x=>Object.keys(columns).map(k=>x[k]||(k==='tgl_pengiriman'?'Belum dikirim':'—')))}/>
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
        return <tr key={name}><td><strong>{name}</strong></td>
          <td><select aria-label={'Akun untuk '+name} disabled={busy||!can.edit} value={value} onChange={e=>run(async()=>{await request('owners',{sales:name,id:e.target.value});await reload()})}>
            <option value="">Belum ditugaskan</option>{(data.accounts||[]).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></td>
          <td><span className={'sk-tag s'+(value?(auto?1:2):0)}>{value?(auto?'Otomatis dari nama':'Manual'):'Belum ditugaskan'}</span></td></tr>})}</tbody></table></div>}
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
      {cutoffs.length>0&&<Table heads={['Triwulan','Cut off ke-','Tanggal cut off','Ditutup oleh','Jumlah SO','Jumlah item barang']} rows={cutoffs.map(c=>[<strong>{periodLabel(c.period)}</strong>,'#'+nth(c),fmt(c.cutoff_at),c.by||'—',c.so_count.toLocaleString('id-ID'),c.row_count.toLocaleString('id-ID')])}/>}
    </section>
    <section className="sk-panel">
      <div className="sk-title"><div><h2>Daftar pelanggan terkirim</h2><p>{list.length.toLocaleString('id-ID')} item barang · hanya pengiriman yang sudah terkirim</p></div>
        <div className="sk-head-actions"><select aria-label="Periode" value={kp} onChange={e=>{setKperiod(e.target.value);setMpage(0)}}>{pendingRows.length>0&&<option value="PENDING">Menunggu cut off ({pendingSo} SO)</option>}{closedPeriods.map(p=><option key={p} value={p}>{periodLabel(p)}</option>)}<option value="ALL">Semua</option></select>
          <input aria-label="Cari daftar terkirim" placeholder="Cari sales, customer, produk…" value={search} onChange={e=>{find(e.target.value);setMpage(0)}}/></div></div>
      <Table heads={[fh.sales('Sales','sales'),'No. Customer',fh.cust('Customer','customer'),fh.prod('Product','product'),'Triwulan']} rows={list.slice(from,from+PER).map(g=>[g.sales,g.no,g.customer,g.product,g.period?periodLabel(g.period):<span className="sk-tag s1">Menunggu cut off</span>])}/>
      <Pager total={list.length} page={mpage} per={PER} onPage={setMpage}/>
    </section></>;
  })()}
  {page==='Form survei'&&!view&&<section className="sk-panel"><div className="sk-ftb"><label className="sk-fsearch"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input placeholder="Cari customer atau no. customer" aria-label="Cari form" value={search} onChange={e=>find(e.target.value)}/>{search&&<button type="button" aria-label="Hapus pencarian" onClick={()=>find('')}><X size={14}/></button>}</label>{chips}</div>{data.activePeriod&&<div className="sk-apnote"><CalendarDays size={14}/><span>Periode aktif <b>{periodLabel(data.activePeriod)}</b> · ubah lewat filter Periode untuk melihat periode lain.</span>{!(pvs&&pvs.length===1&&ptype==='Triwulan'&&pvs[0]===data.activePeriod)&&<button type="button" onClick={()=>{setPtype('Triwulan');setPv([data.activePeriod]);setMpage(0)}}>Kembali ke periode aktif</button>}</div>}{orderTable}</section>}
  {page==='Form survei'&&view&&(()=>{const {x}=view,f=(data.forms||[]).find(g=>g.id===view.f?.id)||view.f,done=!!f?.answers,d=daysLeft(f);
    const qs=f?.questions||data.activeQuestions||data.templates?.[0]?.questions||[];
    const form={period:x.period,customer:x.customer,sales:x.sales.join(', '),version:data.activeVersion,...f,questions:qs,items:vitems||f?.items||x.items||[]};
    const note=done?'Jawaban '+(f.source||'')+(f.submitted_at?' · '+new Date(f.submitted_at).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'}):''):f?'Form menunggu jawaban customer.':'Pratinjau: ini tampilan yang akan diterima customer.';
    const active=f&&!done&&d!=null&&d>0,tone=d!=null&&d<=7?'bad':d!=null&&d<=14?'warn':'ok';
    const fmt=t=>new Date(t).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'});
    const until=f?.expires_at,created=until?new Date(new Date(until).getTime()-30*864e5):null;
    const hasLink=active&&vlink;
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
      <section className="sk-panel sk-prev"><div className="sk-title"><div><h2>Pratinjau form</h2><div className="sk-prevmeta"><span className="sk-chip">{x.customerNo}</span><span className={'sk-tag s'+(done?2:f?1:0)}>{done?'Sudah diisi':f?'Menunggu jawaban':'Belum dibuat'}</span>{!done&&f&&can.create&&<button type="button" disabled={busy} onClick={()=>edit({...form,id:f.id,factors:data.factors})}>Isi manual</button>}</div></div>
        <div className="sk-actions sk-tools">
          <div className="sk-seg2" role="tablist" aria-label="Tampilan pratinjau">{[['cetak','Form cetak'],['input','Form inputan']].map(([k,l])=><button key={k} type="button" role="tab" aria-selected={pmode===k} className={pmode===k?'on':''} onClick={()=>setPmode(k)}>{l}</button>)}</div>
          {!done&&can.create&&<>
            {hasLink&&<>
              <button type="button" className="sk-btn-primary" onClick={()=>run(()=>copy(vlink))}>{copied?<><Check size={14}/> Link tersalin</>:<><Copy size={14}/> Salin link</>}</button>
              <a className="sk-btn" href={vlink} target="_blank" rel="noreferrer"><ExternalLink size={14}/> Buka form</a>
            </>}
            <button type="button" disabled={busy} onClick={()=>makeLink(f?.id,!!active,x)}>
              {active?<RefreshCw size={14}/>:<Link2 size={15}/>} {active||f?.expires_at?'Perpanjang tautan':'Buat tautan'}
            </button>
          </>}
          {['PDF','Word'].map(t=><button key={t} type="button" disabled={busy} title={'Unduh form cetak ('+t+')'} onClick={()=>run(()=>downloadPaper(t,form))}><FileText size={16} className={t==='PDF'?'ic-pdf':'ic-word'}/> {t}</button>)}</div></div>
        {pmode==='input'?<div className="sk sk-public sk-previewbox"><AnswerForm key={(f?.id||'new')+'i'+form.items.join()} form={form} customerView preview readOnly={done} note={note}/></div>
        :done?<div className="sk sk-public sk-previewbox"><AnswerForm key={(f?.id||'new')+'a'+form.items.join()} form={form} readOnly note={note}/></div>
        :<div className="sk-paperwrap"><PaperForm form={form}/></div>}</section>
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
  {cm&&(()=>{const q=cmq.toLowerCase(),R=cm.rows||[],PER=50,tkey=cm.group==='unshipped'?'estimasi':'kirim',inF=(k,v)=>!cmf[k]||cmf[k].includes(v);
      const uniq=(f)=>[...new Set(R.map(f))].filter(Boolean).sort((a,b)=>String(a).localeCompare(String(b),'id',{numeric:true}));
      const d=t=>t?new Date(t+'T00:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}):'—';
      const acc={so:r=>r.so,customer:r=>r.customer,barang:r=>r.barang,jenis:r=>itemName(r.jenis),tgl:r=>r[tkey]||''};
      let all=R.filter(r=>(!q||[r.so,r.customer,r.noCustomer,r.barang,itemName(r.jenis),r.sales].join(' ').toLowerCase().includes(q))&&inF('so',r.so)&&inF('customer',r.customer)&&inF('jenis',r.jenis)&&inF('tgl',r[tkey]||''));
      if(acc[cms.k])all=[...all].sort((a,b)=>cms.d*String(acc[cms.k](a)).localeCompare(String(acc[cms.k](b)),'id',{numeric:true}));
      const last=Math.max(Math.ceil(all.length/PER)-1,0),cur=Math.min(cmpg,last),setF=k=>v=>{setCmf(f=>({...f,[k]:v}));setCmpg(0)};
      const col=(label,k,options)=>({label,on:!!cmf[k],node:<ColFilter options={options} selected={cmf[k]??null} onChange={setF(k)} sortKey={k} srt={cms} setSrt={setCms}/>});
      const heads=[col('No. SO','so',uniq(r=>r.so).map(v=>[v,v])),col('Customer','customer',uniq(r=>r.customer).map(v=>[v,v])),{label:'Barang',on:false,node:<div className="sk-cfsort"><button type="button" className={cms.k==='barang'&&cms.d===1?'on':''} onClick={()=>setCms({k:'barang',d:1})}>↑ A–Z</button><button type="button" className={cms.k==='barang'&&cms.d===-1?'on':''} onClick={()=>setCms({k:'barang',d:-1})}>↓ Z–A</button></div>},col('Jenis barang','jenis',uniq(r=>r.jenis).map(v=>[v,itemName(v)])),col(cm.group==='unshipped'?'Estimasi kirim':'Tanggal kirim','tgl',uniq(r=>r[tkey]||'').map(v=>[v,d(v)]))];
      return <div className="sk-modal" role="dialog" aria-modal="true" onClick={()=>setCm(null)}><div className="sk-modal-box sk-covbox" onClick={e=>e.stopPropagation()}>
        <div className="sk-modal-bar"><b>{cm.title}</b><button onClick={()=>setCm(null)}>Tutup</button></div>
        <div className="sk-covbody"><div className="sk-covtools"><input type="search" aria-label="Cari SO" placeholder="Cari SO, customer, barang, jenis…" value={cmq} onChange={e=>{setCmq(e.target.value);setCmpg(0)}}/><span>{cm.rows?all.length.toLocaleString('id-ID')+' item barang · '+new Set(all.map(r=>r.so)).size.toLocaleString('id-ID')+' SO':'Memuat…'}</span></div>
          {cm.rows&&<><Table heads={heads} rows={all.slice(cur*PER,cur*PER+PER).map(r=>[<strong>{r.so}</strong>,<span>{r.customer}<small className="sk-sub">{r.noCustomer} · {r.sales}</small></span>,r.barang,itemName(r.jenis),d(r[tkey])])}/>
          <Pager total={all.length} page={cur} per={PER} onPage={setCmpg}/></>}</div></div></div>})()}
  {rd&&<div className="sk-modal" role="dialog" aria-modal="true" onClick={()=>setRd(null)}><div className="sk-modal-box sk-covbox" onClick={e=>e.stopPropagation()}><div className="sk-modal-bar"><b>{rd.title}</b><button onClick={()=>setRd(null)}>Tutup</button></div><div className="sk-covbody"><span className="sk-covcount">{rd.rows.length} customer</span><Table heads={rd.heads} rows={rd.rows}/></div></div></div>}
  {page==='Laporan'&&admin&&(()=>{
    const f1=v=>v==null?'–':v.toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1});
    const openRd=(kind,name)=>{const g=n=>n==null?'–':f1(n);
      if(kind==='sales')setRd({title:'Hasil sales · '+name,heads:['Customer','Status','CSI','Rekomendasi'],rows:(rep.sd[name]||[]).map(x=>[x.customer,<span className={'sk-tag s'+(x.status==='Sudah menjawab'?2:0)}>{x.status}</span>,x.csi==null?'–':g(x.csi)+'%',x.rec??'–'])});
      else setRd({title:({prod:'Kepuasan produk',asp:'Kepuasan aspek',fak:'Faktor pemasok'})[kind]+' · '+name,heads:['Customer','Sales','Jawaban'],rows:(rep.who[kind].get(name)||[]).map(x=>[x.customer,x.sales,x.ans])})};
    const hb=(list,max,fmt,kind)=>list.length?list.map(x=>{const v=x.v??x.n,lo=x.v!=null&&x.v<4;return <button type="button" className={'sk-hb sk-hbx'+(lo?' lo':'')} key={x.name} title="Lihat customer dan jawabannya" onClick={()=>openRd(kind,x.name)}><span title={x.name}>{x.name}</span><i><u style={{width:Math.min(100,100*v/max)+'%'}}/></i><b>{fmt(x)}</b></button>}):<p className="sk-note">Belum ada data.</p>;
    const tb=(name,align=[],onRow)=>{const [head,...rows]=sections[name];return rows.length?<div className="sk-scroll"><table className="sk-rt"><thead><tr>{head.map((h,i)=><th key={h} className={align.includes(i)?'c':''}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j} className={align.includes(j)?'c':''}>{onRow&&j===0?<button type="button" className="sk-csr" title="Lihat customer" onClick={()=>onRow(c)}>{c}</button>:c}</td>)}</tr>)}</tbody></table></div>:<p className="sk-note">Tidak ada.</p>};
    if(!rep.n)return <section className="sk-panel"><h2>Belum ada jawaban untuk dilaporkan</h2><p>Report terisi otomatis setelah jawaban customer masuk pada filter ini ({plabel}).</p></section>;
    const ok=rep.csi!=null&&rep.csi>=80;
    return <div className="sk-rp">
    <section className="sk-rbar"><div><b>{plabel}</b><span>{prange} · {fs?fs.length+' sales':'Semua sales'}{fc&&' · '+fc.length+' customer'}{fp&&' · '+fp.map(itemName).join(', ')} · {rep.n} jawaban dari {rep.sent} form</span></div>
    </section>
    <div className="sk-kp">{rep.kpi.map((k,i)=><div key={k[0]} className={i===0?(ok?'main ok':'main'):''}><span>{k[0]}</span><b>{k[1]}</b>
      {i===0&&<><i><u style={{width:Math.min(100,rep.csi||0)+'%'}}/><s title="Target 80%"/></i><em>{ok?'Di atas target':'Di bawah target'}{rep.prev!=null&&' · sebelumnya '+f1(rep.prev)+'%'}</em></>}
      {i===1&&<em>% merekomendasikan − % tidak</em>}{i===2&&<em>Rata-rata penilaian umum</em>}{i===3&&<em>{rep.sent?Math.round(100*rep.cust/rep.sent)+'% tingkat respons':''}</em>}</div>)}</div>
    {rep.txt.length>0&&<section className="sk-panel"><h3>Kesimpulan</h3><ul className="sk-sum">{rep.txt.map(t=><li key={t}>{t}</li>)}</ul></section>}
    <div className="sk-g2"><section className="sk-panel"><h3>Kepuasan per produk</h3>{hb(rep.prod,5,x=>f1(x.v),'prod')}</section><section className="sk-panel"><h3>Kepuasan per aspek</h3>{hb(rep.asp,5,x=>f1(x.v),'asp')}</section></div>
    <p className="sk-note">Skala 1–5. Merah bata menandai nilai di bawah 4,0 (setara CSI 80%).</p>
    <div className="sk-g2"><section className="sk-panel"><h3>Hasil per sales</h3>{tb('Hasil per sales',[1,2,3,4],n=>openRd('sales',n))}</section><section className="sk-panel"><h3>Faktor terpenting saat memilih pemasok</h3>{hb(rep.fak,Math.max(1,...rep.fak.map(x=>x.n)),x=>x.n,'fak')}</section></div>
    <section className="sk-panel"><h3>Perlu ditindaklanjuti <span className={'sk-tag s'+(rep.tl.length?0:2)}>{rep.tl.length}</span></h3>{tb('Perlu ditindaklanjuti',[3])}</section>
    <section className="sk-panel"><h3>Daftar jawaban <span className="sk-tag s2">{rep.det.length}</span></h3>{tb('Daftar jawaban',[2,3,4])}</section>
    <p className="sk-note">{NOTE}</p></div>;
  })()}
  </>}</main></div>
}
