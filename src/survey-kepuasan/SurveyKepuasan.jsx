import { useEffect,useRef,useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FileText, FileSpreadsheet, Funnel, LayoutDashboard, Database, Files, ClipboardList, ChartColumn, ArrowRight, CalendarDays, ShieldCheck, ClipboardPen, CircleCheck, Send, Grip, Power, Users, BarChart3, Plus, Trash2, ChevronUp, ChevronDown, Pencil, Info, Download, Copy, X, RefreshCw, Check, ArrowLeft, Sun, Moon, Sparkles, Search, FilePlus, Target, ThumbsUp, Star, TriangleAlert, Package, Layers, Link2, MessageCircle, Trophy, Medal, Clock, CircleX, SquarePen, Printer, Headphones, Heart, Lightbulb, Lock, MoreHorizontal, ChevronLeft, ChevronRight } from 'lucide-react';
import { AnswerForm, request, removeRequest } from './form';
import { apiUrl } from '../api';
import ForbiddenAccess from '../components/layouts/commons/ForbiddenAccess';
import { Outlet } from 'react-router-dom';
import { ThanksCard } from './thanks';
import { downloadPaper } from './paper';
import { PaperView } from './preview';
import { isSurveySuperAdmin, surveyCan } from './access';
import { npsValue, itemName, PRODUCT_NAMES, toMap, ratings, isRated } from './scoring';
import { report,analyze,splitSales,downloadReport,NOTE,laporanSections,laporanKpi,recScores } from './report';

export function SurveyGuard(){
  const {user,hasPermission}=useAuth();
  return isSurveySuperAdmin(user)||['survey_kepuasan_dashboard_view','survey_kepuasan_form_view','survey_kepuasan_laporan_view'].some(hasPermission)?<Outlet/>:<ForbiddenAccess/>;
}
const columns={no_so:'No. SO',tgl_so:'Tanggal SO',no_pelanggan:'No. pelanggan',nama_pelanggan:'Pelanggan',nama_salesman:'Sales',no_barang:'No. barang',deskripsi_barang:'Barang',category_produk:'Kategori',tgl_estimasi:'Estimasi kirim',no_pengiriman:'No. pengiriman',tgl_pengiriman:'Tanggal kirim',no_invoice:'No. invoice',tgl_invoice:'Tanggal invoice'};
const pages=[['Dashboard',LayoutDashboard],['Form survei',Files],['Master pertanyaan',ClipboardList],['Laporan',ChartColumn],['Data master',Database]];
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const fmtDay=s=>new Date(s+'T00:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'});
const fmtRange=(a,b)=>!b||a===b?fmtDay(a):fmtDay(a)+' – '+fmtDay(b);
const addDays=(s,n)=>{const d=new Date(s+'T00:00:00');d.setDate(d.getDate()+n);return ymd(d)};
const mondayOf=s=>addDays(s,-((new Date(s+'T00:00:00').getDay()+6)%7));
const DR_MODES=['Triwulan','Tahun'];
function DateRangeFilter({value,onChange,all}){
  const [pos,setPos]=useState(null),[draft,setDraft]=useState([]),[mode,setMode]=useState('Triwulan'),[q,setQ]=useState('');
  // Pilihan hanya dari periode yang punya data
  const quarters=[...new Set(all.map(x=>x.period).filter(Boolean))].sort().reverse();
  const items={
    Triwulan:quarters.map(p=>{const [y,t]=p.split(' T');return {key:p,label:'Triwulan '+t+' '+y,from:y+'-'+String((t-1)*3+1).padStart(2,'0')+'-01',to:ymd(new Date(+y,t*3,0))}}),
    Tahun:[...new Set(quarters.map(p=>p.slice(0,4)))].map(y=>({key:y,label:'Tahun '+y,from:y+'-01-01',to:y+'-12-31'})),
  };
  const list=(items[mode]||[]).filter(it=>!q.trim()||it.label.toLowerCase().includes(q.trim().toLowerCase()));
  const open=e=>{const r=e.currentTarget.getBoundingClientRect();setPos({x:Math.max(8,Math.min(r.right-560,window.innerWidth-568)),y:r.bottom+8});setDraft(value?.ranges?value.ranges.map(rg=>({...rg})):[]);setMode('Triwulan');setQ('')};
  const toggle=it=>setDraft(c=>c.some(x=>x.key===it.key)?c.filter(x=>x.key!==it.key):[...c,{key:it.key,label:it.label,from:it.from,to:it.to}]);
  const labelOf=arr=>!arr.length?null:arr.length===1?arr[0].label:arr.length+' periode';
  const apply=()=>{onChange(draft.length?{ranges:draft.map(d=>({key:d.key,label:d.label,from:d.from,to:d.to})),label:labelOf(draft)}:null);setPos(null)};
  const removeChip=k=>setDraft(c=>c.filter(x=>x.key!==k));
  const shown=draft.length?labelOf(draft):'Semua Periode';
  const text=value?(value.label||shown):'Seluruh data';
  return <>
    <button type="button" className={'sk-fbtn sk-dr-trigger'+(value?' on':'')} onClick={open}><CalendarDays size={15}/><span className="sk-filter-label">Periode</span><em>{text}</em><ChevronDown size={14}/></button>
    {pos&&<><div className="sk-fback" onClick={()=>setPos(null)}/><div className="sk-dr-pop" role="dialog" aria-label="Filter periode" style={{position:'fixed',left:pos.x,top:pos.y}}>
      <div className="sk-dr-modes"><button type="button" className={!draft.length?'on':''} onClick={()=>setDraft([])}>Semua Periode</button>{DR_MODES.map(m=><button type="button" key={m} className={mode===m?'cur':''} onClick={()=>{setMode(m);setQ('')}}>{m}</button>)}</div>
      <div className="sk-dr-listbox">
        <input className="sk-dr-search" placeholder={'Cari '+mode.toLowerCase()+'…'} aria-label={'Cari '+mode} value={q} onChange={e=>setQ(e.target.value)}/>
        <div className="sk-dr-list">{list.map(it=><button type="button" key={it.key} className={draft.some(x=>x.key===it.key)?'on':''} onClick={()=>toggle(it)}>{it.label}</button>)}{!list.length&&<p className="sk-dr-empty">{items[mode]?.length?'Tidak ada yang cocok.':'Belum ada data '+mode.toLowerCase()+'.'}</p>}</div>
      </div>
      {draft.length>0&&<div className="sk-dr-chips">{draft.map(d=><button type="button" className="sk-dr-chip" key={d.key} onClick={()=>removeChip(d.key)} title={'Hilangkan '+d.label}>{d.label}<X size={12}/></button>)}</div>}
      <div className="sk-dr-foot"><span>Pilihan: <b>{shown}</b></span><span><button type="button" onClick={()=>{setDraft([]);onChange(null);setPos(null)}}>Reset</button><button type="button" className="sk-btn-primary" onClick={apply}>Terapkan</button></span></div>
    </div></>}
  </>;
}
function FilterPop({label,on,chip,value,icon,shortLabel,children}){
  const [pop,setPop]=useState(null);
  const open=e=>{const r=e.currentTarget.getBoundingClientRect();setPop(p=>p?null:{x:Math.max(8,Math.min(r.left,window.innerWidth-300)),y:r.bottom+6})};
  return <>{chip?<button type="button" className={'sk-fbtn'+(on?' on':'')} onClick={open}>{icon}<span className={shortLabel?'sk-f-label-pair':''}><span className="sk-filter-label">{label}</span>{shortLabel&&<span className="sk-filter-short">{shortLabel}</span>}</span><em>{value||'Semua'}</em><ChevronDown size={14}/></button>:<button type="button" className={'sk-hf'+(on?' on':'')} aria-label={'Filter '+label} onClick={open}><Funnel size={13}/></button>}
    {pop&&<><div className="sk-fback" onClick={()=>setPop(null)}/><div className="sk-fpop sk-colpop" role="dialog" aria-label={'Filter '+label} style={{position:'fixed',left:pop.x,top:pop.y,right:'auto'}}>{children}<div className="sk-fact"><button type="button" className="sk-btn-primary" onClick={()=>setPop(null)}>Selesai</button></div></div></>}</>;
}
function FilterMenu({count,onReset,sections}){
  const [pos,setPos]=useState(null),[tab,setTab]=useState(0);
  const open=e=>{const r=e.currentTarget.getBoundingClientRect();setPos({x:Math.max(8,Math.min(r.left,window.innerWidth-568)),y:r.bottom+6});setTab(0)};
  return <>
    <button type="button" className={'sk-fbtn sk-fm-trigger'+(count?' on':'')} aria-haspopup="dialog" aria-expanded={!!pos} onClick={open}><Funnel size={15}/><span className="sk-filter-label">Filter</span><em>{count?count+' aktif':'Semua'}</em><ChevronDown size={14}/></button>
    {count>0&&<button type="button" className="sk-freset" onClick={onReset}><X size={13}/> Reset</button>}
    {pos&&<><div className="sk-fback" onClick={()=>setPos(null)}/><div className="sk-dr-pop sk-fm-pop" role="dialog" aria-label="Filter laporan" style={{position:'fixed',left:pos.x,top:pos.y}}>
      <div className="sk-dr-modes">{sections.map(([title,,summary],i)=><button type="button" key={title} className={tab===i?'on':''} onClick={()=>setTab(i)}><span>{title}</span><small>{summary}</small></button>)}</div>
      <div className="sk-fm-body"><h4>{sections[tab][0]}</h4>{sections[tab][1]}</div>
      <div className="sk-dr-foot"><span>{count?count+' filter aktif':'Menampilkan semua data'}</span><span><button type="button" onClick={()=>{onReset();setPos(null)}}>Reset</button><button type="button" className="sk-btn-primary" onClick={()=>setPos(null)}>Selesai</button></span></div>
    </div></>}
  </>;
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
// Per triwulan form (bukan tanggal isi), supaya sejalan dengan cut off.
function TrendChart({formsIn}){
  const box=useRef(null),[size,setSize]=useState({w:0,h:0});
  useEffect(()=>{const ro=new ResizeObserver(([e])=>setSize({w:e.contentRect.width,h:e.contentRect.height}));ro.observe(box.current);return()=>ro.disconnect()},[]);
  const now=new Date(),labels=Array.from({length:4},(_,i)=>{const q=now.getFullYear()*4+Math.floor(now.getMonth()/3)-3+i;return Math.floor(q/4)+' T'+(q%4+1)});
  const vals=labels.map(l=>formsIn(l).filter(f=>f.answers).length),mx=Math.max(...vals,1);
  const {w,h}=size,right=w-24,top=38,base=h-28;
  const mag=10**Math.floor(Math.log10(mx/4)),step=Math.max(1,[1,2,5,10].map(k=>k*mag).find(v=>v>=mx/4));
  const max=Math.ceil(mx/step)*step,ticks=Array.from({length:Math.round(max/step)+1},(_,i)=>i*step),left=18+max.toLocaleString('id-ID').length*8;
  const yOf=v=>base-v/max*(base-top);
  const pts=vals.map((v,i)=>[labels.length>1?left+24+i/(labels.length-1)*(right-left-36):(left+right)/2,yOf(v)]);
  const line=pts.map(([x,y],i)=>{if(!i)return 'M'+x+','+y;const [px,py]=pts[i-1],cx=(px+x)/2;return 'C'+cx+','+py+' '+cx+','+y+' '+x+','+y}).join(' ');
  // Triwulan yang ada datanya: titik penuh + angka. Yang kosong: titik kecil berongga.
  const marks=pts.map(([x,y],i)=>{const tip=vals[i].toLocaleString('id-ID');return {x,y,tip,tw:tip.length*8+20,has:vals[i]>0}});
  return <div className="sk-trend-wrap" ref={box}>{w>0&&<svg className="sk-trend-svg" width={w} height={h} role="img" aria-label={'Jumlah respons per triwulan: '+labels.map((l,i)=>periodLabel(l)+' '+vals[i]).join(', ')}>
    <defs><linearGradient id="sk-trend-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6366f1" stopOpacity=".28"/><stop offset="100%" stopColor="#6366f1" stopOpacity="0"/></linearGradient></defs>
    {ticks.map((t,i)=><g key={i}><line className="grid" x1={left} x2={right} y1={yOf(t)} y2={yOf(t)}/><text x={left-10} y={yOf(t)+4} textAnchor="end">{t.toLocaleString('id-ID')}</text></g>)}
    {pts.length>1&&<><path d={line+' L'+pts[pts.length-1][0]+','+base+' L'+pts[0][0]+','+base+' Z'} fill="url(#sk-trend-fill)"/><path className="line" d={line}/></>}
    {marks.map((m,i)=>m.has&&<line key={i} className="guide" x1={m.x} x2={m.x} y1={m.y} y2={base}/>)}
    {marks.map((m,i)=><circle key={i} className={m.has?'peak':''} cx={m.x} cy={m.y} r={m.has?5.5:3.5}><title>{periodLabel(labels[i])}: {m.tip} form terisi</title></circle>)}
    {labels.map((l,i)=><text key={i} x={pts[i][0]} y={h-6} textAnchor="middle">{l.replace(/(.*) (T.*)/,'$2 · $1')}</text>)}
    {marks.map((m,i)=>m.has&&<g key={i} transform={'translate('+Math.min(m.x,w-m.tw/2-1)+','+(m.y-36)+')'}><rect className="tip" x={-m.tw/2} width={m.tw} height="24" rx="8"/><text className="tip-text" y="16.5" textAnchor="middle">{m.tip}</text></g>)}
  </svg>}</div>;
}
const monthKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
// Masa pengumpulan jawaban: bulan terakhir triwulan sampai dua bulan sesudahnya, diperpanjang bila ada jawaban di luar itu.
function collectMonths(period,forms){
  const [year,quarter]=period.split(' T').map(Number),index=key=>Number(key.slice(0,4))*12+Number(key.slice(5))-1;
  const start=year*12+quarter*3-1,filled=forms.filter(f=>f.answers&&f.submitted_at).map(f=>index(monthKey(new Date(f.submitted_at))));
  const from=Math.min(start,...filled),to=Math.max(start+2,...filled);
  return Array.from({length:to-from+1},(_,i)=>monthKey(new Date(Math.floor((from+i)/12),(from+i)%12,1)));
}
function SatisfactionTrendChart({forms,labels}){
  const box=useRef(null),[size,setSize]=useState({w:0,h:0});
  useEffect(()=>{const ro=new ResizeObserver(([e])=>setSize({w:e.contentRect.width,h:e.contentRect.height}));ro.observe(box.current);return()=>ro.disconnect()},[]);
  const values=labels.map(label=>{const group=forms.filter(f=>f.answers&&f.submitted_at&&monthKey(new Date(f.submitted_at))===label);return {score:group.length?analyze(group).tot:null,count:group.length}});
  const {w,h}=size,left=22,right=w-16,top=22,base=h-18,yOf=v=>base-v/5*(base-top);
  const points=values.map((v,i)=>v.score==null?null:[left+i/(labels.length-1)*(right-left),yOf(v.score)]).filter(Boolean);
  const line=points.map(([x,y],i)=>(i?'L':'M')+x+','+y).join(' '),last=points.at(-1),lastValue=values.findLast(v=>v.score!=null);
  const label=ymv=>MONTHS[Number(ymv.slice(5,7))-1].slice(0,3);
  return <div className="sk-trend-wrap sk-satisfaction-trend" ref={box}>{w>0&&<svg className="sk-trend-svg" width={w} height={h} role="img" aria-label={'Rata-rata kepuasan per bulan: '+labels.map((m,i)=>label(m)+' '+(values[i].score==null?'belum ada data':values[i].score.toFixed(2)+' dari 5, '+values[i].count+' jawaban')).join('; ')}>
    {[1,3,5].map(t=><g key={t}><line className="grid" x1={left} x2={right} y1={yOf(t)} y2={yOf(t)}/><text x={left-7} y={yOf(t)+3} textAnchor="end">{t}</text></g>)}
    {!points.length&&<g className="empty"><path className="line" d={'M'+left+','+base+' L'+right+','+base}/>{labels.map((m,i)=><circle key={m} className="peak" cx={left+i/(labels.length-1)*(right-left)} cy={base} r="3.5"><title>{label(m)}: belum ada data</title></circle>)}</g>}
    {points.length>1&&<path className="line" d={line}/>}
    {values.map((v,i)=>{if(v.score==null)return null;const x=left+i/(labels.length-1)*(right-left),y=yOf(v.score),active=i===values.findLastIndex(item=>item.score!=null);return <g key={labels[i]}><circle className={active?'peak':''} cx={x} cy={y} r={active?4.5:3.5}><title>{label(labels[i])}: {v.score.toFixed(2)} dari 5 ({v.count} jawaban)</title></circle></g>})}
    {labels.map((m,i)=><text key={m} x={left+i/(labels.length-1)*(right-left)} y={h-3} textAnchor="middle">{label(m)}</text>)}
    {last&&lastValue&&<g transform={'translate('+Math.min(last[0],w-31)+','+Math.max(0,last[1]-25)+')'}><rect className="tip" width="31" height="19" rx="7"/><text className="tip-text" x="15.5" y="13" textAnchor="middle">{lastValue.score.toFixed(1)}</text></g>}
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
function PrintSummary({forms:all,top,period}){
  const [month,setMonth]=useState('');
  const monthOf=f=>monthKey(new Date(f.submitted_at)),trendMonths=collectMonths(period,all),short=m=>MONTHS[Number(m.slice(5))-1].slice(0,3);
  const months=[...new Set(all.filter(f=>f.answers&&f.submitted_at).map(monthOf))].sort().reverse(),picked=months.includes(month)?month:'';
  const forms=picked?all.filter(f=>f.submitted_at&&monthOf(f)===picked):all;
  const rep=analyze(forms),respondentCount=forms.length;
  const answered=forms.filter(f=>f.answers),mean=values=>{const nums=values.map(x=>x.v).filter(Number.isFinite);return nums.length?nums.reduce((a,b)=>a+b,0)/nums.length:null};
  const recScores=answered.map(npsValue).filter(x=>x!=null),recAverage=recScores.length?recScores.reduce((a,b)=>a+b,0)/recScores.length/2:null;
  const scores=[['Product',Package,'product',mean(rep.prod||[])],['Layanan',Headphones,'layanan',mean(rep.asp||[])],['Kepuasan',ThumbsUp,'kepuasan',rep.tot],['Rekomendasi',Star,'rekomendasi',recAverage]];
  return <aside className="sk-rs">{top}
    <div className="sk-rs-head"><h2><ChartColumn size={17}/> Ringkasan Hasil Survey</h2>
      <label className="sk-rs-pick"><CalendarDays size={12}/><select aria-label="Periode jawaban" value={picked} onChange={e=>setMonth(e.target.value)}><option value="">Semua</option>{months.map(m=><option key={m} value={m}>{MONTHS[Number(m.slice(5))-1].slice(0,3)+' '+m.slice(0,4)}</option>)}</select><ChevronDown size={11}/></label></div>
    <div className="sk-rs-total"><Users size={26}/><div><b>{respondentCount.toLocaleString('id-ID')}</b><small>Total Responden</small></div><ClipboardList className="art" size={52} aria-hidden="true"/></div>
    <h3>Rata-rata Nilai <span title="Rata-rata jawaban responden, skala 1 sampai 5"><Info size={12}/></span></h3>
    <div className="sk-rs-scores">{scores.map(([label,Icon,key,value])=><div className={'sk-rs-score '+key} key={key}><Icon size={16}/><b>{label}</b><strong>{value==null?'—':value.toFixed(2)}<small> / 5</small></strong><i><span style={{width:value==null?'0%':Math.min(100,value/5*100)+'%'}}/></i></div>)}</div>
    <div className="sk-rs-head"><h3>Tren Kepuasan</h3><small className="sk-rs-span">{'T'+period.split(' T')[1]+' · '+short(trendMonths[0])+'–'+short(trendMonths.at(-1))+' '+trendMonths.at(-1).slice(0,4)}</small></div>
    <div className="sk-rs-trend"><SatisfactionTrendChart forms={forms} labels={trendMonths}/></div>
  </aside>;
}
function RespondentPanel({responses=[],summaryForms=[],links=[],total=0,loading=false,selectedId,onSelect,customer,formContext,locked='',onCopyLink,onSendLink,onMarkMessageSent}){
  const [query,setQuery]=useState(''),[page,setPage]=useState(0),[status,setStatus]=useState('filled'),[openLinkId,setOpenLinkId]=useState(null),[sendTarget,setSendTarget]=useState(null),[recipient,setRecipient]=useState('new'),[phone,setPhone]=useState(''),[phoneError,setPhoneError]=useState(''),[feedback,setFeedback]=useState(null),per=6;
  const linkNumbers=new Map([...links].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)||String(a.id).localeCompare(String(b.id))).map((link,index)=>[link.id,index+1]));
  const filledItems=responses.length?responses.map((response,index)=>{const answers=toMap(response.answers);return {...response,index,name:answers.name||answers.nama||'Responden '+(index+1),company:answers.company||answers.perusahaan||customer||'Pelanggan',filled:true}}):summaryForms.map((form,index)=>({id:form.id,index,name:form.customer||'Customer '+(index+1),company:form.sales||'Sales tidak tersedia',submitted_at:form.submitted_at,isForm:true,filled:true}));
  const unfilledItems=links.filter(link=>link.status==='active').map(link=>({id:'link-'+link.id,link,name:'Link '+linkNumbers.get(link.id),company:customer||'Link survei belum diisi',submitted_at:link.created_at,source:'Link survei',filled:false}));
  const items=[...filledItems,...unfilledItems].sort((a,b)=>new Date(b.submitted_at||0)-new Date(a.submitted_at||0));
  const filledCount=filledItems.length,unfilledCount=unfilledItems.length;
  const searched=items.filter(x=>(x.name+' '+x.company+' '+(x.source||'')+' '+(x.link?.link_code||'')+' '+(x.sales||x.link?.sales||'')).toLowerCase().includes(query.trim().toLowerCase()));
  const filtered=searched.filter(x=>status==='all'||(status==='filled'?x.filled:!x.filled));
  const pages=Math.max(1,Math.ceil(filtered.length/per)),current=Math.min(page,pages-1),visible=filtered.slice(current*per,(current+1)*per);
  const format=t=>t?new Date(t).toLocaleString('id-ID',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Tanggal tidak tersedia';
  return <aside className="sk-respondent-panel">
    <div className="sk-respondent-title"><h2><Users size={19}/> Daftar Responden</h2><b>{items.length.toLocaleString('id-ID')} data</b></div>
    <label className="sk-respondent-search"><Search size={15}/><input value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} placeholder="Cari nama, perusahaan, atau email..." aria-label="Cari responden"/></label>
    <div className="sk-respondent-filters" role="group" aria-label="Filter status responden">{[['filled','Terisi',filledCount],['unfilled','Belum',unfilledCount],['all','Semua',items.length]].map(([key,label,count])=><button key={key} type="button" className={status===key?'active':''} aria-pressed={status===key} onClick={()=>{setStatus(key);setPage(0)}}><i className={key==='filled'?'filled':key==='unfilled'?'unfilled':''}/>{label} ({count})</button>)}<span className="sk-respondent-filter-icon"><Funnel size={14}/></span></div>
    {loading?<p className="sk-respondent-empty">Memuat daftar responden...</p>:!filtered.length?<p className="sk-respondent-empty">{items.length?'Tidak ada data yang cocok dengan filter.':'Belum ada responden atau link aktif.'}</p>:<>
      <div className="sk-respondent-list">{visible.map(item=>{const active=item.filled&&item.id===selectedId;const reminder=item.link?.message_reminder_at;const avatar=<span className="sk-respondent-avatar">{item.filled?item.name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase():<Link2 size={15}/>}</span>,copy=<span className="sk-respondent-copy"><b>{item.name}</b><small>{item.company}</small>{(item.sales||item.link?.sales)&&<small>Sales: {item.sales||item.link.sales}</small>}<small>{format(item.submitted_at)}</small>{reminder&&<small className={'sk-respondent-reminder '+(new Date(reminder)<=new Date()?'due':'')}>{new Date(reminder)<=new Date()?'Pengingat perlu dikirim':'Pengingat '+format(reminder)}</small>}</span>,statusTag=<span className={'sk-respondent-status '+(item.filled?'filled':'unfilled')}>{item.filled?'Terisi':'Belum Terisi'}</span>;
        return item.filled?<div className={'sk-respondent-filled-entry'+(active?' active':'')} key={item.id}><button type="button" className="sk-respondent-select" onClick={()=>onSelect(item.id,!!item.isForm)}>{avatar}{copy}{statusTag}</button>{active&&(locked?<button type="button" className="sk-respondent-feedback" disabled title={locked}><Lock size={13}/><span>Terkunci</span></button>:<button type="button" className="sk-respondent-feedback" onClick={()=>setFeedback({...formContext,answers:item.answers||formContext?.answers,customer:item.company||formContext?.customer})} title="Kirim feedback"><MessageCircle size={13}/><span>Kirim Feedback</span></button>)}<span className="sk-respondent-arrow">{active?<CircleCheck size={17}/>:<ArrowRight size={15}/>}</span></div>:<div className="sk-respondent-link-entry" key={item.id}><button type="button" className={'sk-respondent-item unfilled'+(openLinkId===item.link.id?' active':'')} aria-expanded={openLinkId===item.link.id} onClick={()=>setOpenLinkId(openLinkId===item.link.id?null:item.link.id)}>{avatar}{copy}{statusTag}<span className="sk-respondent-arrow"><ArrowRight size={15}/></span></button>{openLinkId===item.link.id&&<div className="sk-respondent-link-menu"><button type="button" onClick={()=>onCopyLink?.(item.link)}><Copy size={14}/> Salin Link</button><button type="button" onClick={()=>{setSendTarget(item.link);setRecipient(item.link.message_phone?'previous':'new');setPhone(item.link.message_phone||'');setPhoneError('')}}><MessageCircle size={14}/> {item.link.message_sent_at?'Kirim pengingat':'Kirim Pesan'}</button></div>}</div>})}</div>
      <div className="sk-respondent-pager"><button type="button" aria-label="Halaman sebelumnya" disabled={current===0} onClick={()=>setPage(current-1)}>&lsaquo;</button>{Array.from({length:pages},(_,i)=>i).slice(Math.max(0,current-1),Math.min(pages,current+2)).map(i=><button type="button" key={i} className={i===current?'active':''} onClick={()=>setPage(i)}>{i+1}</button>)}{pages>3&&<span>... {pages}</span>}<button type="button" aria-label="Halaman berikutnya" disabled={current>=pages-1} onClick={()=>setPage(current+1)}>&rsaquo;</button></div>
    </>}
    {feedback&&<ThanksCard key={feedback.id||feedback.submitted_at||feedback.customer} form={feedback} phoneOptions={links.filter(link=>link.message_phone).map(link=>({id:link.id,label:'Link '+linkNumbers.get(link.id),phone:link.message_phone}))} onClose={()=>setFeedback(null)}/>}
    {sendTarget&&<div className="sk-wa-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setSendTarget(null)}><form className="sk-wa-dialog" onSubmit={async e=>{e.preventDefault();const digits=phone.replace(/\D/g,'');if(digits.length<9||digits.length>15){setPhoneError('Masukkan nomor WhatsApp yang valid (9–15 digit).');return}setPhoneError('');const opened=await onSendLink?.(sendTarget,phone);if(!opened)return;const marked=await onMarkMessageSent?.(sendTarget,phone);if(marked){setSendTarget(null);setOpenLinkId(null)}}}>
      <button type="button" className="sk-wa-close" aria-label="Tutup" onClick={()=>setSendTarget(null)}><X size={17}/></button><h3><MessageCircle size={19}/>Kirim pesan survei</h3>
      <p>Pesan untuk link {sendTarget.link_code} akan terbuka di WhatsApp.</p>{sendTarget.message_phone&&<label htmlFor="sk-history-recipient">Nomor tujuan<select id="sk-history-recipient" value={recipient} onChange={e=>{setRecipient(e.target.value);if(e.target.value==='new'&&recipient==='previous')setPhone('');setPhoneError('')}}><option value="previous">Nomor sebelumnya: {sendTarget.message_phone}</option><option value="new">Nomor baru</option></select></label>}<label htmlFor="sk-history-phone">{sendTarget.message_phone&&recipient==='previous'?'Nomor tersimpan':'Nomor WhatsApp'}</label><input id="sk-history-phone" type="tel" inputMode="tel" autoFocus placeholder="08xxxxxxxxxx atau 62xxxxxxxxxx" value={phone} readOnly={!!sendTarget.message_phone&&recipient==='previous'} onChange={e=>{setPhone(e.target.value);setPhoneError('')}}/>{phoneError&&<small className="sk-wa-error">{phoneError}</small>}<div className="sk-wa-notice">Saat WhatsApp dibuka, nomor ini tersimpan dan pengingat H+7 dijadwalkan.</div><div className="sk-wa-actions"><button type="button" onClick={()=>setSendTarget(null)}>Batal</button><button type="submit" className="sk-btn-primary"><Send size={15}/> Buka WhatsApp</button></div>
    </form></div>}
  </aside>;
}
function ExportMenu({busy=false,onPick}){
  const [open,setOpen]=useState(false);
  const root=useRef(null);
  useEffect(()=>{if(!open)return;const h=e=>{if(root.current&&!root.current.contains(e.target))setOpen(false)};document.addEventListener('mousedown',h);return()=>document.removeEventListener('mousedown',h)},[open]);
  return <div className={'sk-exp'+(open?' open':'')} ref={root}>
    <button type="button" className="sk-exp-btn" disabled={busy} onClick={()=>setOpen(v=>!v)} aria-haspopup="menu" aria-expanded={open}><Download size={14}/> Export <ChevronDown size={13}/></button>
    {open&&<div className="sk-exp-menu" role="menu">{['PDF','Word'].map(t=><button key={t} type="button" role="menuitem" disabled={busy} onClick={()=>{setOpen(false);onPick(t)}}><FileText size={14} className={t==='PDF'?'ic-pdf':'ic-word'}/> {t}</button>)}</div>}
  </div>;
}
function LinkGenerator({links=[],busy=false,locked='',onGenerate,onCopy,onSend,onMarkSent,canDelete=false,onRevoke,sales=[],who='',onWho}){
  // Customer dengan beberapa sales: pilih dulu link ini untuk sales siapa.
  const multi=sales.length>1,chosen=sales.includes(who)?who:'';
  const root=useRef(null),[open,setOpen]=useState(false),[target,setTarget]=useState(null),[recipient,setRecipient]=useState('new'),[phone,setPhone]=useState(''),[error,setError]=useState(''),[page,setPage]=useState(0);
  const ordered=[...links].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)||a.id-b.id),active=links.filter(link=>link.status==='active'),pageSize=10,pages=Math.max(1,Math.ceil(ordered.length/pageSize)),current=Math.min(page,pages-1),visible=ordered.slice(current*pageSize,(current+1)*pageSize),targetLabel='Link '+(ordered.findIndex(link=>link.id===target?.id)+1);
  const reminderFor=link=>{if(!link.message_sent_at)return '';const due=link.message_reminder_at?new Date(link.message_reminder_at):null;if(!due||Number.isNaN(due.getTime()))return 'Pengingat H+7 terjadwal';if(due<=new Date())return 'Pengingat perlu dikirim';return 'Pengingat H+7 · '+Math.ceil((due-Date.now())/864e5)+' hari lagi'};
  useEffect(()=>{setPage(Math.max(0,Math.ceil(links.length/pageSize)-1))},[links.length]);
  useEffect(()=>{if(!open)return;const outside=e=>{if(!root.current?.contains(e.target))setOpen(false)};document.addEventListener('mousedown',outside);document.addEventListener('touchstart',outside);return()=>{document.removeEventListener('mousedown',outside);document.removeEventListener('touchstart',outside)}},[open]);
  const submit=async e=>{e.preventDefault();const digits=phone.replace(/\D/g,'');if(digits.length<9||digits.length>15){setError('Masukkan nomor WhatsApp yang valid (9–15 digit).');return}setError('');const opened=await onSend?.(target,phone);if(!opened)return;const marked=await onMarkSent?.(target,phone);if(marked){setTarget(null);setOpen(false)}};
  return <div className="sk-linkgen" ref={root}><div className="sk-linkgen-trigger"><button type="button" className="sk-pvshare" disabled={busy||!!locked} title={locked||undefined} onClick={()=>{setOpen(true);if(!multi)onGenerate(1)}}>{locked?<Lock size={16}/>:<Link2 size={17}/>} Generate Link</button><button type="button" className="sk-linkgen-toggle" aria-label="Lihat dan kelola link" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><ChevronDown size={15}/></button></div>
    {open&&<div className="sk-linkgen-menu"><div className="sk-linkgen-menu-head"><div><b>Daftar link</b><small>{ordered.length} link dibuat</small></div><span className="sk-linkgen-active-count">{active.length} aktif</span></div>{locked?<p className="sk-linkgen-locked"><Lock size={14}/> {locked}</p>:<section className="sk-linkgen-create">{multi&&<label className="sk-linkgen-sales"><b>By Sales</b><select value={chosen} onChange={e=>onWho?.(e.target.value)}><option value="" disabled>Pilih sales…</option>{sales.map(name=><option key={name} value={name}>{name}</option>)}</select></label>}<div><b>{multi?'Buat link':'Buat link sekaligus'}</b><small>{multi&&!chosen?'Pilih sales dulu. Nilainya dihitung terpisah per sales.':'Satu link untuk satu responden, berlaku 1 bulan.'}</small></div><div className="sk-linkgen-create-actions">{(multi?[1,5,10]:[5,10]).map(count=><button type="button" key={count} disabled={busy||(multi&&!chosen)} onClick={()=>onGenerate(count,chosen||undefined)}><Plus size={13}/><b>{count}</b><span>link</span></button>)}</div></section>}
      {!ordered.length?<p className="sk-linkgen-empty">{locked?'Belum ada link.':multi?'Belum ada link. Pilih sales untuk membuat link pertama.':'Belum ada link. Klik Generate Link untuk membuat link pertama.'}</p>:<><div className="sk-linkgen-list">{visible.map(link=>{const number=ordered.findIndex(item=>item.id===link.id)+1,reminder=reminderFor(link);return <div className={'sk-linkgen-row '+link.status} key={link.id}><span className="sk-linkgen-code">Link {number}</span><span className="sk-linkgen-info"><b>{link.status==='active'?'Aktif':link.status==='used'?'Terisi':link.status==='expired'?'Kedaluwarsa':'Nonaktif'}</b>{link.sales&&<small>Sales: {link.sales}</small>}{link.expires_at&&(link.status==='active'||link.status==='expired')&&<small className={link.status==='expired'||linkDays(link.expires_at)<=7?'due':''}>{link.status==='expired'?'Berakhir ':'Sampai '}{linkDate(link.expires_at)}{link.status==='active'&&' · '+linkDays(link.expires_at)+' hari lagi'}</small>}{reminder&&<small className={reminder==='Pengingat perlu dikirim'?'due':''}>{reminder}</small>}</span>{link.status==='active'&&<span className="sk-linkgen-actions"><button type="button" title="Salin link" onClick={()=>onCopy(link)}><Copy size={13}/></button><button type="button" title={link.message_sent_at?'Kirim pengingat H+7':'Kirim pesan WhatsApp'} onClick={()=>{setTarget(link);setRecipient(link.message_phone?'previous':'new');setPhone(link.message_phone||'');setError('')}}><MessageCircle size={13}/></button>{canDelete&&<button type="button" className="sk-linkgen-revoke" title="Cabut link" aria-label="Cabut link" onClick={()=>onRevoke?.(link)}><Trash2 size={13}/></button>}</span>}</div>})}</div>{pages>1&&<div className="sk-linkgen-pager"><button type="button" disabled={current===0} onClick={()=>setPage(current-1)} aria-label="Halaman sebelumnya">‹</button><span>{current+1} / {pages}</span><button type="button" disabled={current>=pages-1} onClick={()=>setPage(current+1)} aria-label="Halaman berikutnya">›</button></div>}</>}
    </div>}
    {target&&<div className="sk-wa-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setTarget(null)}><form className="sk-wa-dialog" onSubmit={submit}><button type="button" className="sk-wa-close" aria-label="Tutup" onClick={()=>setTarget(null)}><X size={17}/></button><h3><MessageCircle size={19}/>{target.message_sent_at?'Kirim pengingat ':'Kirim pesan '}{targetLabel}</h3><p>Pesan akan terbuka di WhatsApp untuk nomor yang dipilih.</p>{target.message_phone&&<label htmlFor="sk-linkgen-recipient">Nomor tujuan<select id="sk-linkgen-recipient" value={recipient} onChange={e=>{setRecipient(e.target.value);if(e.target.value==='new'&&recipient==='previous')setPhone('');setError('')}}><option value="previous">Nomor sebelumnya: {target.message_phone}</option><option value="new">Nomor baru</option></select></label>}<label htmlFor="sk-linkgen-phone">{target.message_phone&&recipient==='previous'?'Nomor tersimpan':'Nomor WhatsApp'}</label><input id="sk-linkgen-phone" type="tel" inputMode="tel" autoFocus placeholder="08xxxxxxxxxx atau 62xxxxxxxxxx" value={phone} readOnly={!!target.message_phone&&recipient==='previous'} onChange={e=>{setPhone(e.target.value);setError('')}}/>{error&&<small className="sk-wa-error">{error}</small>}<div className="sk-wa-notice">Nomor ini disimpan otomatis dan pengingat H+7 dijadwalkan saat WhatsApp dibuka.</div><div className="sk-wa-actions"><button type="button" onClick={()=>setTarget(null)}>Batal</button><button type="submit" className="sk-btn-primary"><Send size={15}/> Buka WhatsApp</button></div></form></div>}
  </div>;
}
const quarterOf=d=>d.slice(0,4)+' T'+Math.ceil(Number(d.slice(5,7))/3);
const periodLabel=p=>p.replace(/(.*) T(.*)/,'Triwulan $2 · $1');
function NumPager({total,page,per,onPage,onPer}){
  const last=Math.max(Math.ceil(total/per)-1,0),cur=Math.min(page,last),n=v=>v.toLocaleString('id-ID');
  const start=Math.max(0,Math.min(cur-2,last-4)),nums=Array.from({length:Math.min(5,last+1)},(_,i)=>start+i);
  const go=(p,label,text)=><button type="button" aria-label={label} disabled={p<0||p>last||p===cur} onClick={()=>onPage(p)}>{text}</button>;
  return <div className="sk-npager"><span>{total?'Menampilkan '+n(cur*per+1)+'–'+n(Math.min(cur*per+per,total))+' dari '+n(total)+' data':'0 data'}</span>
    <div><label>Tampilkan <select value={per} onChange={e=>onPer(Number(e.target.value))}>{[25,50,100].map(v=><option key={v}>{v}</option>)}</select></label>
      {go(cur?0:-1,'Halaman pertama','«')}{go(cur-1,'Halaman sebelumnya','‹')}
      {nums.map(p=><button key={p} type="button" aria-current={p===cur?'page':undefined} onClick={()=>onPage(p)}>{n(p+1)}</button>)}
      {last>nums.at(-1)&&<>{last>nums.at(-1)+1&&<i>…</i>}<button type="button" onClick={()=>onPage(last)}>{n(last+1)}</button></>}
      {go(cur+1,'Halaman berikutnya','›')}{go(cur<last?last:last+1,'Halaman terakhir','»')}</div></div>;
}
const STATUSES=[['Sudah diisi','ok'],['Menunggu jawaban','wait'],['Belum dibuat','none']];
const formKey=x=>x.customerNo+'/'+x.period;
// Kirim link: link aktif yang belum pernah dikirim. Kirim pengingat: sudah dikirim, lewat 7 hari, belum diisi.
// Link survei berlaku 1 bulan sejak dibuat; tanggalnya dikirim server.
const linkDate=v=>new Date(v).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'});
const linkDays=v=>Math.ceil((new Date(v)-Date.now())/864e5);
const linkTerm=v=>v?' dan berlaku sampai '+linkDate(v):'';
const linkUnsent=l=>l.status==='active'&&!!l.token&&!l.message_sent_at;
const linkDue=l=>l.status==='active'&&!!l.token&&!!l.message_sent_at&&!!l.message_reminder_at&&new Date(l.message_reminder_at).getTime()<=Date.now();
const summarizeLinks=(links=[],responses=0)=>{
  const now=Date.now(),active=links.filter(x=>x.status==='active'),filledLinks=links.filter(x=>x.status==='used').length;
  const link_unsent=active.filter(x=>!x.message_sent_at).length;
  const link_reminder=active.filter(x=>x.message_reminder_at&&new Date(x.message_reminder_at).getTime()<=now).length;
  const link_waiting=active.length-link_unsent-link_reminder;
  const link_inactive=links.filter(x=>x.status==='revoked'||x.status==='expired').length;
  return {link_total:links.length,link_unsent,link_waiting,link_reminder,link_filled:Math.max(filledLinks,Number(responses)||0),link_inactive};
};
const savedLinkPhones=(links=[])=>[...links].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)||String(a.id).localeCompare(String(b.id))).flatMap((link,index)=>link.message_phone?[{id:link.id,label:'Link '+(index+1),phone:link.message_phone}]:[]);
function RowActionMenu({options=[],disabled=false}){
  const [pos,setPos]=useState(null);
  useEffect(()=>{if(!pos)return;const close=e=>{if(e.key==='Escape')setPos(null)};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close)},[pos]);
  const toggle=e=>{if(pos){setPos(null);return}const r=e.currentTarget.getBoundingClientRect(),width=210;setPos({left:Math.max(8,Math.min(r.right-width,window.innerWidth-width-8)),top:Math.max(8,Math.min(r.bottom+5,window.innerHeight-230))})};
  return <><button type="button" className="sk-row-action-trigger" aria-label="Buka aksi" aria-expanded={!!pos} disabled={disabled} onClick={toggle}><MoreHorizontal size={19}/></button>{pos&&<div className="sk-row-action-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setPos(null)}><div className="sk-row-action-menu" role="menu" aria-label="Aksi form" style={{left:pos.left,top:pos.top}}><div className="sk-row-action-title">Aksi form</div>{options.map((item,i)=>{const Icon=item.icon;return <button type="button" role="menuitem" key={item.label+i} disabled={item.disabled} className={item.danger?'danger':''} onClick={()=>{setPos(null);item.onClick?.()}}><span className="sk-row-action-icon"><Icon size={15}/></span><span>{item.label}</span><ArrowRight size={13} className="sk-row-action-next"/></button>})}</div></div>}</>;
}
function FormList({records,forms,admin,can,lockOf,busy,run,reload,search,find,chips,heads,rowsFor,sort,page,setPage,urlOf,openView}){
  const [per,setPer]=useState(25),[sel,setSel]=useState(()=>new Set()),[remind,setRemind]=useState(null),[thanks,setThanks]=useState(null),[feedbackChoices,setFeedbackChoices]=useState(null),[copied,setCopied]=useState(false),[linkStats,setLinkStats]=useState({}),[sendForm,setSendForm]=useState(null),[sendLinks,setSendLinks]=useState([]),[sendLoading,setSendLoading]=useState(false),[sendLinkId,setSendLinkId]=useState(''),[sendPhone,setSendPhone]=useState(''),[sendRecipient,setSendRecipient]=useState('new'),[sendError,setSendError]=useState(''),[sendBusy,setSendBusy]=useState(false);
  const n=v=>v.toLocaleString('id-ID'),q=search.trim().toLowerCase();
  const formOf=x=>forms.find(f=>f.customer_no===x.customerNo&&f.period===x.period);
  const rank=x=>x.open?STATUSES.length:STATUSES.findIndex(([s])=>s===x.status);
  const list=sort(records.filter(x=>[x.customer,x.customerNo,...(admin?[...x.sales,...x.items,...x.items.map(itemName)]:[])].join(' ').toLowerCase().includes(q)).sort((a,b)=>rank(a)-rank(b)));
  const cur=Math.min(page,Math.max(Math.ceil(list.length/per)-1,0)),rows=list.slice(cur*per,cur*per+per);
  const missingForms=rows.map(formOf).filter(f=>f?.id&&f.link_total==null&&!linkStats[f.id]),missingIds=missingForms.map(f=>f.id).join('|');
  useEffect(()=>{if(!missingIds)return;let live=true;Promise.all(missingForms.map(async f=>{try{const result=await request('forms/'+f.id+'/links');return [f.id,summarizeLinks(result.links||[],f.response_count)]}catch{return [f.id,null]}})).then(entries=>{if(live)setLinkStats(current=>({...current,...Object.fromEntries(entries)}))});return()=>{live=false}},[missingIds,forms]);
  const picked=list.filter(x=>sel.has(formKey(x))),fresh=picked.filter(x=>x.status==='Belum dibuat'&&!lockOf(x.period)),statsOf=f=>f?(f.link_total!=null?f:linkStats[f.id])||f:null,waiting=picked.filter(x=>Number(statsOf(formOf(x))?.link_reminder||0)>0);
  const allOn=rows.length>0&&rows.every(x=>sel.has(formKey(x))),someOn=rows.some(x=>sel.has(formKey(x)));
  const mark=(xs,on)=>setSel(s=>{const t=new Set(s);xs.forEach(x=>on?t.add(formKey(x)):t.delete(formKey(x)));return t});
  const openFeedback=async(x,f)=>{try{const [result,linkResult]=await Promise.all([request('forms/'+f.id+'/responses'),request('forms/'+f.id+'/links')]),responses=result.responses||[],phoneOptions=savedLinkPhones(linkResult.links||[]);if(!responses.length){setFeedbackChoices({x,f,responses:[],phoneOptions,error:'Jawaban responden belum tersedia.'});return}if(responses.length===1){const response=responses[0];setThanks({...f,answers:response.answers,submitted_at:response.submitted_at,feedbackResponseId:response.id,phoneOptions});return}setFeedbackChoices({x,f,responses,phoneOptions})}catch(error){setFeedbackChoices({x,f,responses:[],error:error.message||'Jawaban responden gagal dimuat.'})}};
  const chooseFeedbackResponse=response=>{const {f,phoneOptions=[]}=feedbackChoices;setFeedbackChoices(null);setThanks({...f,answers:response.answers,submitted_at:response.submitted_at,feedbackResponseId:response.id,phoneOptions})};
  const openFormMessenger=async(x,f,mode)=>{setSendForm({x,f,mode});setSendPhone('');setSendRecipient('new');setSendLinks([]);setSendLoading(true);setSendError('');setSendLinkId('');try{const result=await request('forms/'+f.id+'/links'),ordered=(result.links||[]).sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||Number(a.id)-Number(b.id));setSendLinks(ordered);const active=ordered.find(mode==='remind'?linkDue:linkUnsent);if(active){setSendLinkId(String(active.id));setSendPhone(active.message_phone||'');setSendRecipient(active.message_phone?'previous':'new')}}catch(error){setSendError(error.message||'Daftar link gagal dimuat.')}finally{setSendLoading(false)}};
  const chosenLink=sendLinks.find(link=>String(link.id)===sendLinkId),reminding=sendForm?.mode==='remind',canSend=reminding?linkDue:linkUnsent,activeSendLinks=sendLinks.filter(canSend);
  const closeFormMessenger=()=>{if(!sendBusy)setSendForm(null)};
  const submitFormMessage=async event=>{event.preventDefault();if(!sendForm||!chosenLink)return;const digits=sendPhone.replace(/\D/g,'');if(digits.length<9||digits.length>15){setSendError('Masukkan nomor WhatsApp yang valid (9–15 digit).');return}const tab=window.open('about:blank','_blank');if(!tab){setSendError('Izinkan pop-up browser untuk membuka WhatsApp.');return}setSendBusy(true);setSendError('');try{const latest=(await request('forms/'+sendForm.f.id+'/links')).links?.find(link=>link.id===chosenLink.id&&canSend(link));if(!latest){tab.close();throw new Error(reminding?'Link ini tidak perlu diingatkan lagi. Tutup lalu buka kembali daftarnya.':'Link ini sudah dikirim atau tidak aktif. Tutup lalu buka kembali daftarnya.')}const reminder=reminding,linkUrl=urlOf(latest.token),message=reminder?`Yth. ${sendForm.x.customer},\n\nKami ingin mengingatkan kembali untuk mengisi Survei Kepuasan Pelanggan periode ${periodLabel(sendForm.x.period)} melalui tautan berikut:\n${linkUrl}\n\nTautan ini hanya dapat digunakan satu kali${linkTerm(latest.expires_at)}. Jika Bapak/Ibu sudah mengisi, pesan ini dapat diabaikan.\n\nTerima kasih.\nAQPA Indonesia`:`Yth. ${sendForm.x.customer},\n\nKami mengundang Bapak/Ibu untuk mengisi Survei Kepuasan Pelanggan periode ${periodLabel(sendForm.x.period)} melalui tautan berikut:\n${linkUrl}\n\nTautan ini hanya dapat digunakan satu kali oleh satu responden${linkTerm(latest.expires_at)}.\n\nTerima kasih atas waktu dan masukannya.\nAQPA Indonesia`,phoneDigits=sendPhone.replace(/\D/g,'').replace(/^0/,'62');tab.location.href='https://wa.me/'+phoneDigits+'?text='+encodeURIComponent(message);await request('forms/'+sendForm.f.id+'/links/'+latest.id+'/message-sent',{phone:sendPhone});const refreshed=await request('forms/'+sendForm.f.id+'/links');setSendLinks(refreshed.links||[]);setSendForm(null);setLinkStats(current=>({...current,[sendForm.f.id]:summarizeLinks(refreshed.links||[],sendForm.f.response_count)}));await reload()}catch(error){setSendError(error.message||'WhatsApp gagal dibuka.')}finally{setSendBusy(false)}};
  const create=list=>{if(!window.confirm(list.length===1?'Buat form untuk '+list[0].customer+'?':'Buat '+n(list.length)+' form untuk customer yang dipilih?'))return;
    run(async()=>{try{for(const x of list)await request('forms',{customerNo:x.customerNo,period:x.period})}finally{await reload()}setSel(new Set())})};
  const prepare=list=>run(async()=>{
    const ready=[],missing=[];
    for(const x of list){const due=((await request('forms/'+formOf(x).id+'/links')).links||[]).filter(linkDue);if(!due.length)missing.push(x.customer);for(const {token} of due)ready.push('Yth. '+x.customer+',\nKami mengingatkan kembali untuk mengisi survei kepuasan pelanggan AQPA Indonesia periode '+periodLabel(x.period)+' melalui tautan berikut:\n'+urlOf(token)+'\nTerima kasih.')}
    setCopied(false);setRemind({text:ready.join('\n\n----------\n\n'),count:ready.length,missing});
  });
  const exportRows=()=>run(()=>downloadReport('Excel','Form Survei Kepuasan',{'Form survei':[['No. CSR','Customer','Periode',...(admin?['Sales','Barang']:[]),'Status','Sumber jawaban'],...picked.map(x=>[x.customerNo,x.customer,periodLabel(x.period),...(admin?[x.sales.join(', '),x.items.map(itemName).join(', ')]:[]),x.status,formOf(x)?.answers?formOf(x).source:''])]}));
  const actions=x=>{if(x.open)return null;const f=formOf(x),stats=statsOf(f),hasStats=!!f&&(f.link_total!=null||!!linkStats[f.id]),activeLinks=!f?0:hasStats?Number(stats.link_unsent||0)+Number(stats.link_waiting||0)+Number(stats.link_reminder||0):(f.token&&!f.link_used_at&&!f.link_revoked_at&&!(f.link_expires_at&&new Date(f.link_expires_at)<=new Date())?1:0),options=[];
    if(f?.answers)options.push(lockOf(x.period)?{label:'Kirim feedback (terkunci)',icon:Lock,disabled:true}:{label:'Kirim feedback',icon:MessageCircle,onClick:()=>openFeedback(x,f)});
    if(can?.form?.create&&f){options.push(!activeLinks&&lockOf(x.period)?{label:'Generate link (terkunci)',icon:Lock,disabled:true}:{label:activeLinks?'Kelola link':'Generate link',icon:Link2,onClick:()=>openView({x,f})});if(can?.form?.edit&&Number(stats.link_unsent||0)>0)options.push({label:'Kirim link',icon:Send,onClick:()=>openFormMessenger(x,f,'send')});if(can?.form?.edit&&Number(stats.link_reminder||0)>0)options.push({label:'Kirim pengingat',icon:Clock,onClick:()=>openFormMessenger(x,f,'remind')});if(activeLinks>0)options.push({label:'Isi form',icon:SquarePen,onClick:()=>window.open('/survei-pelanggan?form='+encodeURIComponent(f.id),'_blank','noopener,noreferrer')})}
    if(can?.form?.create&&!f)options.push(lockOf(x.period)?{label:'Buat form (terkunci)',icon:Lock,disabled:true}:{label:'Buat form',icon:Plus,onClick:()=>create([x])});
    return <RowActionMenu options={options} disabled={busy||!options.length}/>};
  const pickAll=<input type="checkbox" aria-label="Pilih semua di halaman ini" checked={allOn} ref={el=>{if(el)el.indeterminate=!allOn&&someOn}} onChange={()=>mark(rows.filter(r=>!r.open),!allOn)}/>;
  const cells=rowsFor(rows,linkStats).map((r,i)=>[<input type="checkbox" aria-label={'Pilih '+rows[i].customerNo} disabled={!!rows[i].open} checked={sel.has(formKey(rows[i]))} onChange={e=>mark([rows[i]],e.target.checked)}/>,...r,actions(rows[i])]);
  return <div className="sk-form">
    <section className="sk-panel sk-ftb"><label className="sk-fsearch"><Search size={17}/><input placeholder={admin?'Cari customer atau No. CSR…':'Cari nomor CSR atau customer…'} aria-label="Cari form" value={search} onChange={e=>{find(e.target.value);setPage(0)}}/>{search&&<button type="button" aria-label="Hapus pencarian" onClick={()=>{find('');setPage(0)}}><X size={14}/></button>}</label>{chips}</section>
    {picked.length>0&&<div className="sk-bulk"><label><input type="checkbox" checked aria-label="Batalkan pilihan" title="Batalkan pilihan" onChange={()=>setSel(new Set())}/><b>{n(picked.length)} dipilih</b></label>
      {can?.form?.edit&&<button type="button" className="main" disabled={busy||!waiting.length} title={waiting.length?'':'Pilih form yang sudah perlu pengingat'} onClick={()=>prepare(waiting)}><Send size={15}/> Kirim pengingat{waiting.length>0&&' ('+n(waiting.length)+')'}</button>}
      {can?.form?.create&&<button type="button" disabled={busy||!fresh.length} title={fresh.length?'':'Pilih customer yang formnya belum dibuat dan triwulannya tidak terkunci'} onClick={()=>create(fresh)}><FilePlus size={15}/> Buat form{fresh.length>0&&' ('+n(fresh.length)+')'}</button>}
      {can?.form?.export&&<button type="button" className="exp" disabled={busy} onClick={exportRows}><Download size={15}/> Export Excel</button>}</div>}
    <section className="sk-panel sk-flist">
      <Table orders heads={[{label:'Pilih',cell:pickAll},...heads,'Aksi']} rows={cells}/>
      <NumPager total={list.length} page={cur} per={per} onPage={setPage} onPer={v=>{setPer(v);setPage(0)}}/>
    </section>
    {feedbackChoices&&<div className="sk-modal" role="dialog" aria-modal="true" aria-label="Pilih jawaban untuk feedback" onClick={()=>setFeedbackChoices(null)}><div className="sk-modal-box sk-feedback-picker" onClick={event=>event.stopPropagation()}><div className="sk-modal-bar"><b>Pilih jawaban responden</b><button type="button" onClick={()=>setFeedbackChoices(null)}>Tutup</button></div><p className="sk-feedback-picker-note">Pilih jawaban {feedbackChoices.x.customer} yang ingin dikirim sebagai PNG.</p><div className="sk-feedback-picker-list">{feedbackChoices.responses.length?feedbackChoices.responses.map((response,index)=>{const answers=toMap(response.answers),name=answers.name||answers.nama||'Responden '+(index+1),contact=answers.contact||answers.email||'';return <button type="button" key={response.id} onClick={()=>chooseFeedbackResponse(response)}><span className="sk-feedback-picker-avatar">{name.split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()}</span><span><b>{name}</b><small>{contact||feedbackChoices.x.customer}{response.sales&&' · Sales '+response.sales} · {response.submitted_at?new Date(response.submitted_at).toLocaleString('id-ID'):'Tanggal tidak tersedia'}</small></span><ArrowRight size={16}/></button>}):<p className="sk-feedback-picker-empty">{feedbackChoices.error||'Belum ada jawaban yang bisa dipilih.'}</p>}</div></div></div>}
    {thanks&&<ThanksCard key={thanks.id+':'+(thanks.feedbackResponseId||'summary')} form={thanks} phoneOptions={thanks.phoneOptions||[]} onClose={()=>setThanks(null)}/>}
    {sendForm&&<div className="sk-wa-backdrop" onMouseDown={e=>e.target===e.currentTarget&&closeFormMessenger()}><form className="sk-wa-dialog" onSubmit={submitFormMessage}><button type="button" className="sk-wa-close" aria-label="Tutup" onClick={closeFormMessenger}><X size={17}/></button><h3><MessageCircle size={19}/>{reminding?'Kirim pengingat':'Kirim link'}</h3><p>{reminding?'Link untuk '+sendForm.x.customer+' yang sudah lewat 7 hari dan belum diisi.':'Link untuk '+sendForm.x.customer+' yang belum pernah dikirim.'}</p>{sendLoading?<div className="sk-wa-notice">Memuat daftar link…</div>:activeSendLinks.length===0?<div className="sk-wa-notice">{reminding?'Tidak ada link yang perlu diingatkan.':'Tidak ada link yang belum dikirim. Buat link baru dari menu Kelola link.'}</div>:<><label htmlFor="sk-form-send-link">Pilih link</label><select id="sk-form-send-link" value={sendLinkId} onChange={event=>{const link=sendLinks.find(item=>String(item.id)===event.target.value);setSendLinkId(event.target.value);setSendPhone(link?.message_phone||'');setSendRecipient(link?.message_phone?'previous':'new');setSendError('')}}>{sendLinks.map((link,index)=>canSend(link)?<option key={link.id} value={link.id}>Link {index+1}{link.sales&&' · '+link.sales} · {reminding?'Perlu pengingat':'Belum dikirim'}</option>:null)}</select>{chosenLink?.message_phone&&<><label htmlFor="sk-form-send-recipient">Nomor tujuan</label><select id="sk-form-send-recipient" value={sendRecipient} onChange={event=>{setSendRecipient(event.target.value);setSendPhone(event.target.value==='previous'?chosenLink.message_phone:'');setSendError('')}}><option value="previous">Nomor sebelumnya: {chosenLink.message_phone}</option><option value="new">Nomor baru</option></select></>}<label htmlFor="sk-form-send-phone">{chosenLink?.message_phone&&sendRecipient==='previous'?'Nomor tersimpan':'Nomor WhatsApp'}</label><input id="sk-form-send-phone" type="tel" inputMode="tel" autoFocus placeholder="08xxxxxxxxxx atau 62xxxxxxxxxx" value={sendPhone} readOnly={!!chosenLink?.message_phone&&sendRecipient==='previous'} onChange={event=>{setSendPhone(event.target.value);setSendError('')}}/><div className="sk-wa-notice">{reminding?'Saat WhatsApp dibuka, hitungan 7 hari dimulai lagi untuk link ini.':'Saat WhatsApp dibuka, nomor tersimpan dan pengingat H+7 dijadwalkan otomatis.'}</div></>}{sendError&&<small className="sk-wa-error">{sendError}</small>}<div className="sk-wa-actions"><button type="button" disabled={sendBusy} onClick={closeFormMessenger}>Batal</button><button type="submit" className="sk-btn-primary" disabled={sendBusy||sendLoading||!activeSendLinks.length}><Send size={15}/>{sendBusy?'Membuka WhatsApp…':'Buka WhatsApp'}</button></div></form></div>}
    {remind&&<div className="sk-modal" role="dialog" aria-modal="true" aria-label="Pesan pengingat" onClick={()=>setRemind(null)}><div className="sk-modal-box sk-remind" onClick={e=>e.stopPropagation()}>
      <div className="sk-modal-bar"><b>Pesan pengingat</b><button type="button" onClick={()=>setRemind(null)}>Tutup</button></div>
      <div className="sk-remind-body">{remind.count>0&&<><p>{n(remind.count)} pesan siap. Salin, lalu kirim ke customer lewat WhatsApp atau email.</p><textarea readOnly rows={12} aria-label="Isi pesan" value={remind.text}/><button type="button" className="sk-btn-primary" onClick={()=>navigator.clipboard.writeText(remind.text).then(()=>setCopied(true),()=>setCopied(false))}>{copied?<><Check size={15}/> Tersalin</>:<><Copy size={15}/> Salin semua</>}</button></>}
        {remind.missing.length>0&&<p className="sk-remind-miss">{n(remind.missing.length)} form tidak punya link yang perlu diingatkan: {remind.missing.join(', ')}.</p>}</div>
    </div></div>}
  </div>;
}
export default function SurveyKepuasan(){
  const [data,set]=useState(null),[page,nav]=useState('Dashboard'),[dr,setDr]=useState(null),[period,choose]=useState(''),[error,fail]=useState(''),[busy,working]=useState(false);
  const [search,find]=useState(''),[status,filter]=useState('Semua status'),[vitems,setVitems]=useState(null),[mrows,setMrows]=useState(null),[cov,setCov]=useState(null),[cm,setCm]=useState(null),[rd,setRd]=useState(null),[cmq,setCmq]=useState(''),[cmf,setCmf]=useState({}),[cms,setCms]=useState({k:'',d:1}),[cmpg,setCmpg]=useState(0),[fopen,setFopen]=useState(false),[ptype,setPtype]=useState('Triwulan'),[pv,setPv]=useState(null),[fs,setFs]=useState(null),[fc,setFc]=useState(null),[fp,setFp]=useState(null),[fst,setFst]=useState(null),[srt,setSrt]=useState({k:'',d:1}),[link,showLink]=useState(''),[draft,write]=useState(null),[preview,setPreview]=useState(false),[copied,setCopied]=useState(false),[vlink,setVlink]=useState(''),[vcheck,setVcheck]=useState(false),[view,setView]=useState(null),[allSales,setAllSales]=useState(false),[follow,setFollow]=useState('Semua'),[mpage,setMpage]=useState(0),[mtab,setMtab]=useState('kirim'),[pmode,setPmode]=useState('cetak'),[kperiod,setKperiod]=useState(''),[cperiod,setCperiod]=useState(''),[resp,setResp]=useState(null);
  const [linkHistory,setLinkHistory]=useState([]),[bySel,setBySel]=useState('');
  const [dark,setDark]=useState(()=>{try{const v=localStorage.getItem('sk-dark');return v===null?true:v==='1'}catch{return true}});
  const toggleDark=()=>setDark(d=>{const v=!d;try{localStorage.setItem('sk-dark',v?'1':'0')}catch{};return v});
  const {user:authUser,logout}=useAuth(),navigate=useNavigate();
  const userName=authUser?.name||data?.user?.name||'User';
  function signOut(){if(window.confirm('Keluar dari akun ini?')){logout();navigate('/')}}
  async function reload(){set(await request('master'));setMrows(null)}
  async function run(fn){working(true);fail('');try{await fn()}catch(e){fail(e.message)}finally{working(false)}}
  useEffect(()=>{run(reload)},[]);
  // Realtime: dengar event SSE dari server; begitu ada perubahan, langsung tarik data baru (tanpa refresh manual).
  const silentRef=useRef(false);silentRef.current=busy;
  useEffect(()=>{let live=true,t=null;
    const refresh=()=>{if(!live||silentRef.current||document.hidden)return;request('master').then(d=>{if(live&&!silentRef.current)set(d)}).catch(()=>{})};
    const debounced=()=>{clearTimeout(t);t=setTimeout(refresh,250)};
    const onVis=()=>{if(!document.hidden)refresh()};
    let es=null;
    const connect=()=>{
      const token=localStorage.getItem('token');if(!token||!live)return;
      es=new EventSource(apiUrl('survey-kepuasan/stream?token='+encodeURIComponent(token)));
      es.addEventListener('change',debounced);
      es.onerror=()=>{es?.close();es=null;if(live)setTimeout(connect,5000)};
    };
    connect();
    const timer=setInterval(refresh,60000); // cadangan bila SSE terputus
    window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',onVis);
    return()=>{live=false;clearTimeout(t);clearInterval(timer);es?.close();window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',onVis)};
  },[]);
  useEffect(()=>{if(page!=='Dashboard'||!(data?.admin||data?.can?.dashboard?.view))return;let live=true;const q=encodeURIComponent(JSON.stringify({type:ptype,pv,fs,fc,fp}));request('master/coverage?f='+q).then(r=>live&&setCov(r.soStats)).catch(()=>{});return()=>{live=false}},[page,data,ptype,pv,fs,fc,fp]);
  useEffect(()=>{if(page==='Data master'&&(data?.admin||can?.data_survey?.view)&&!mrows)request('master/rows').then(r=>setMrows(r.rows.map(x=>({...x,_h:Object.values(x).join(' ').toLowerCase()})))).catch(e=>fail(e.message))},[page,data,mrows]);
  const dmTab=data?.admin?mtab:'so';
  const admin=data?.admin,can=surveyCan(authUser,data),all=data?.summary||[],periods=[...new Set(all.map(x=>x.period))].sort().reverse();
  useEffect(()=>{if(page!=='Form survei'||!view?.f?.id||!can?.form?.create)return;const id=view.f.id;let live=true;const check=async()=>{try{const {token}=await request('forms/'+id+'/token',{}),latest=token?urlOf(token):'';if(live){if(latest!==vlink){setVlink(latest);setCopied(false)}await refreshLinks(id)}}catch{}};const timer=setInterval(check,15000);return()=>{live=false;clearInterval(timer)}},[page,view?.f?.id,vlink,can?.form?.create]);
  // Form survei juga menampilkan data yang belum cut off, jadi periodenya ikut bisa dipilih.
  const optRows=page==='Form survei'?[...all,...(data?.open||[])]:all,optPeriods=[...new Set(optRows.map(x=>x.period).filter(Boolean))].sort().reverse();
  const opts=ptype==='Triwulan'?optPeriods:ptype==='Tahunan'?[...new Set(optPeriods.map(p=>p.slice(0,4)))]:[...new Set(optRows.flatMap(x=>x.months||[]))].sort().reverse();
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
  // Ringkasan: filter tanggal (dr) menggantikan filter triwulan. Data tanpa tanggal memakai bulan.
  const inRange=x=>!dr||dr.ranges.some(rg=>x.dates?x.dates.some(d=>d>=rg.from&&d<=rg.to):(x.months||[]).some(m=>m>=rg.from.slice(0,7)&&m<=rg.to.slice(0,7)));
  const records=all.filter(x=>(page==='Dashboard'?inRange(x):inP(x.period,x.months))&&inS(fs,x.sales||[])&&inS(fc,[x.customerNo])&&inS(fp,x.items||[]));
  const keys=new Set(records.map(x=>x.customerNo+'/'+x.period)),forms=(data?.forms||[]).filter(x=>keys.has(x.customer_no+'/'+x.period));
  const done=records.filter(x=>x.status==='Sudah diisi').length;
  const pending=records.filter(x=>x.status==='Menunggu jawaban').length;
  const [year,q]=(selected||'0 T1').split(' T').map(Number);
  const previous=!selected?'':q===1?(year-1)+' T4':year+' T'+(q-1);
  const formsIn=p=>{const k=new Set(all.filter(x=>x.period===p&&inS(fs,x.sales||[])&&inS(fc,[x.customerNo])&&inS(fp,x.items||[])).map(x=>x.customerNo));return (data?.forms||[]).filter(f=>f.period===p&&k.has(f.customer_no))};
  const prevForms=previous?formsIn(previous):[],bySales=list=>list.flatMap(splitSales).filter(f=>!f.split||inS(fs,f.sales.split(', '))),repForms=bySales(forms),repPrev=bySales(prevForms),sections=report(repForms,repPrev),rep=analyze(repForms,repPrev);
  const mfilter=(r,withPeriod=true)=>(!withPeriod||inDate(r.tgl_pengiriman))&&inS(fs,[r.nama_salesman])&&inS(fc,[r.no_pelanggan||r.nama_pelanggan])&&inS(fp,[r.category_produk||'Lainnya']);
  const openCov=(title,group,period)=>{setCm({title,group,period,rows:null});setCmq('');setCmf({});setCms({k:'',d:1});setCmpg(0);request('master/coverage/detail?group='+group+(period?'&period='+encodeURIComponent(period):'')+'&f='+encodeURIComponent(JSON.stringify({type:ptype,pv,fs,fc,fp}))).then(r=>setCm(m=>m&&{...m,rows:r.rows})).catch(e=>{setCm(null);fail(e.message)})};
  const urlOf=token=>location.origin+'/survei-pelanggan#'+encodeURIComponent(token);
  const copy=async url=>{try{await navigator.clipboard.writeText(url);setCopied(true);setTimeout(()=>setCopied(false),2500)}catch{setCopied(false);fail('Browser ini tidak bisa menyalin otomatis. Salin tautan ini: '+url)}};
  const refreshLinks=async id=>{if(!id)return;const result=await request('forms/'+id+'/links');setLinkHistory(result.links||[])};
  const openView=v=>{nav('Form survei');setVitems(null);setView(v);setBySel('');window.scrollTo?.(0,0);setVlink('');setCopied(false);setResp(null);setLinkHistory([]);if(v.f){if(can?.form?.create){request('forms/'+v.f.id+'/token',{}).then(({token})=>token&&setVlink(urlOf(token))).catch(()=>{});refreshLinks(v.f.id).catch(()=>{})}if(v.f.answers)request('forms/'+v.f.id+'/responses').then(r=>setResp({...r,selectedId:r.responses?.[0]?.id??null})).catch(()=>{const qs=v.f.questions||data.activeQuestions||[];setResp({responses:[{id:0,answers:v.f.answers,source:v.f.source||'Manual',submitted_at:v.f.submitted_at}],questions:qs,items:v.f.items,selectedId:0})})}};
  const copyHistoryLink=async(id,link)=>{const {links=[]}=await request('forms/'+id+'/links');const live=links.find(item=>item.id===link.id&&item.status==='active'&&item.token);await refreshLinks(id);if(!live)throw new Error('Link ini sudah tidak aktif dan tidak bisa disalin.');await copy(urlOf(live.token))};
  const sendWhatsApp=async(id,link,phone)=>{const tab=window.open('about:blank','_blank');const {links=[]}=await request('forms/'+id+'/links');const live=links.find(item=>item.id===link.id&&item.status==='active'&&item.token);await refreshLinks(id);if(!live){tab?.close();throw new Error('Link ini sudah tidak aktif dan tidak bisa dikirim.')};const latest=urlOf(live.token),message=live.message_sent_at?`Yth. ${view?.x?.customer||'Bapak/Ibu'},\n\nKami ingin mengingatkan kembali untuk mengisi Survei Kepuasan Pelanggan periode ${periodLabel(view?.x?.period)} melalui tautan berikut:\n${latest}\n\nTautan ini hanya dapat digunakan satu kali${linkTerm(live.expires_at)}. Jika Bapak/Ibu sudah mengisi, pesan ini dapat diabaikan.\n\nTerima kasih.\nAQPA Indonesia`:`Yth. ${view?.x?.customer||'Bapak/Ibu'},\n\nKami mengundang Bapak/Ibu untuk mengisi Survei Kepuasan Pelanggan periode ${periodLabel(view?.x?.period)} melalui tautan berikut:\n${latest}\n\nTautan ini hanya dapat digunakan satu kali oleh satu responden${linkTerm(live.expires_at)}.\n\nTerima kasih atas waktu dan masukannya.\nAQPA Indonesia`;const digits=phone.replace(/\D/g,'').replace(/^0/,'62');if(tab)tab.location.href='https://wa.me/'+digits+'?text='+encodeURIComponent(message);return !!tab};
  const markMessageSent=async(id,link,phone)=>{await request('forms/'+id+'/links/'+link.id+'/message-sent',{phone});await refreshLinks(id);return true};
  const revokeLink=async(id,link)=>{if(!window.confirm('Cabut link ini? Link tidak bisa dipakai lagi setelah dicabut.'))return;await removeRequest('forms/'+id+'/links/'+link.id);await refreshLinks(id)};
  // Triwulan sebelum cut off terbaru terkunci (server juga menolaknya).
  const lockOf=p=>data?.lockedBefore&&p&&p<data.lockedBefore?periodLabel(p)+' terkunci karena '+periodLabel(data.lockedBefore)+' sudah cut off.':'';
  // Sales yang bisa dipilih untuk link; hanya dipakai bila customer punya lebih dari satu.
  const linkSales=(x,f)=>{const mine=x.sales||[],all=f?.sales?f.sales.split(', '):mine,own=all.filter(n=>mine.includes(n));return own.length?own:all};
  const makeLink=(id,x,count=1,sales)=>{run(async()=>{let formId=id;if(!formId){const made=await request('forms',{customerNo:x.customerNo,period:x.period,items:vitems||undefined});formId=made.id}let latest=null;for(let i=0;i<count;i++)latest=await request('forms/'+formId+'/link',{sales});const url=urlOf(latest.token);setView(v=>v&&({...v,f:{...v.f,id:formId,link_used_at:null,link_revoked_at:null,link_expires_at:null}}));setVlink(url);setCopied(false);await refreshLinks(formId);await reload()})};
  function go(p){setView(null);nav(p);if(p==='Form survei'&&data?.activePeriod){setPtype('Triwulan');setPv([data.activePeriod])}setMpage(0);find('');filter('Semua status');write(null);fail('')}
  const statusCell=(f,x,stats)=>{
    if(!f)return <span className="sk-tag s0"><CircleX size={13}/>Belum dibuat</span>;
    if(f.link_total==null&&stats===undefined)return <span className="sk-form-status-pill draft">Memuat link...</span>;
    if(f.link_total==null&&stats===null)return <span className="sk-form-status-pill draft" title="Daftar link belum berhasil dimuat">Status link belum termuat</span>;
    const source=f.link_total==null?stats:f,unsent=Number(source.link_unsent||0),waiting=Number(source.link_waiting||0),reminder=Number(source.link_reminder||0),filled=Math.max(Number(source.link_filled||0),Number(f.response_count||(f.answers?1:0))),inactive=Number(source.link_inactive||0),linkTotal=Number(source.link_total||0),total=unsent+waiting+reminder+filled+inactive;
    const active=unsent+waiting+reminder,headline=active?'Form aktif':filled?'Selesai':linkTotal?'Link nonaktif':'Form dibuat';
    if(!linkTotal&&!filled)return <details className="sk-form-status-details"><summary><span className="sk-form-status-pill draft">Belum ada link</span><ChevronDown size={13}/></summary><div className="sk-form-status-empty"><span>{lockOf(x.period)||'Form sudah dibuat, tetapi belum memiliki tautan untuk dibagikan.'}</span>{can?.form?.create&&!lockOf(x.period)&&(linkSales(x,f).length>1?linkSales(x,f):[undefined]).map(name=><button type="button" key={name||'link'} disabled={busy} onClick={()=>makeLink(f.id,x,1,name)}><Link2 size={13}/> Generate Link{name&&' · '+name}</button>)}</div></details>;
    const metrics=[['Belum dikirim',unsent,'unsent'],['Menunggu jawaban',waiting,'waiting'],['Perlu pengingat',reminder,'reminder'],['Sudah diisi',filled,'filled'],...(inactive?[['Nonaktif/kedaluwarsa',inactive,'inactive']]:[])];
    return <details className="sk-form-status-details"><summary><span className={'sk-form-status-pill '+(active?'active':filled?'done':'draft')}>{headline}</span><small>{linkTotal?linkTotal+' link dibuat':f.response_count?f.response_count+' respons':'Belum ada link'}</small><ChevronDown size={13}/></summary><div className="sk-form-status-breakdown">{metrics.map(([label,count,key])=><span className={'sk-form-status-metric '+key} key={key}><i>{count}/{total||linkTotal||1}</i>{label}</span>)}{f.by_sales?.map(s=><span className="sk-form-status-sales" key={s.sales}><b>{s.sales}</b>{s.response_count?s.response_count+' jawaban':'Belum ada jawaban'}</span>)}</div></details>;
  };
  const rowsFor=(list,linkStats={})=>list.map(x=>{
    if(x.open)return [<Duo top={<span className="sk-csr-plain">{x.customerNo}</span>} sub="Belum cut off"/>,<b className="sk-cust">{x.customer}</b>,...(admin?[x.sales.join(', '),<Items list={x.items}/>]:[]),<span className="sk-tag s0">Belum cut off</span>];
    const f=forms.find(f=>f.customer_no===x.customerNo&&f.period===x.period);
    return [<Duo top={<button type="button" className="sk-csr" title="Lihat form" onClick={()=>openView({x,f})}>{x.customerNo}</button>} sub={selected?null:x.period?periodLabel(x.period):null}/>,<b className="sk-cust">{x.customer}</b>,...(admin?[x.sales.join(', '),<Items list={x.items}/>]:[]),<span className="sk-statuscell">{statusCell(f,x,linkStats[f?.id])}</span>];
  });
  const cmp=(x,y)=>String(x??'').localeCompare(String(y??''),'id',{numeric:true});
  const sortBy=(list,acc)=>acc&&srt.k?[...list].sort((a,b)=>srt.d*cmp(acc(a),acc(b))):list;
  const cN=k=><ColFilter options={custList.map(([no,n])=>[no,no+' · '+n])} selected={fc} onChange={v=>{setFc(v);setMpage(0)}} sortKey={k} srt={srt} setSrt={setSrt}/>;
  const sN=k=><ColFilter options={salesList.map(n=>[n,n])} selected={fs} onChange={v=>{setFs(v);setMpage(0)}} sortKey={k} srt={srt} setSrt={setSrt}/>;
  const pN=k=><ColFilter options={prodList.map(c=>[c,itemName(c)])} selected={fp} onChange={v=>{setFp(v);setMpage(0)}} sortKey={k} srt={srt} setSrt={setSrt}/>;
  const tN=k=><ColFilter options={opts.map(o=>[o,one(o).replace(/^Tahun /,'')])} selected={pvs} onChange={v=>{setPv(v);setMpage(0)}} sortKey={k} srt={srt} setSrt={setSrt} extra={<label className="sk-cfty"><span>Jenis periode</span><select aria-label="Jenis periode" value={ptype} onChange={e=>{setPtype(e.target.value);setPv(null);setMpage(0)}}>{['Bulanan','Triwulan','Tahunan'].map(t=><option key={t}>{t}</option>)}</select></label>}/>;
  const stN=k=><ColFilter options={['Belum dibuat','Menunggu jawaban','Sudah diisi'].map(x=>[x,x])} selected={fst} onChange={v=>{setFst(v);setMpage(0)}} sortKey={k} srt={srt} setSrt={setSrt}/>;
  const fh={cust:(l,k)=>({label:l,node:cN(k),on:!!fc}),sales:(l,k)=>({label:l,node:sN(k),on:!!fs}),prod:(l,k)=>({label:l,node:pN(k),on:!!fp}),per:(l,k)=>({label:l,node:tN(k),on:pvs!=null}),status:(l,k)=>({label:l,node:stN(k),on:!!fst})};
  const reset=()=>{setFs(null);setFc(null);setFp(null);setFst(null);setPv(null);setSrt({k:'',d:1});setMpage(0)};
  const pick=(sel,f=v=>v)=>sel==null?'Semua':sel.length===1?f(sel[0]):sel.length+' dipilih';
  const chips=<span className="sk-chipsrow"><FilterPop chip label="Periode" on={pvs!=null} value={pvs==null?'Semua':pvs.length===1?one(pvs[0]).replace(/^Tahun /,''):pvs.length+' dipilih'}>{tN()}</FilterPop>{admin&&<FilterPop chip label="Sales" on={!!fs} value={pick(fs)}>{sN()}</FilterPop>}<FilterPop chip label="Customer" shortLabel="Cust." on={!!fc} value={pick(fc,v=>(custList.find(c=>c[0]===v)||[v,v])[1])}>{cN()}</FilterPop><FilterPop chip label="Produk" on={!!fp} value={pick(fp,itemName)}>{pN()}</FilterPop>{(fs||fc||fp||pvs!=null)&&<button type="button" className="sk-freset" onClick={reset}><X size={13}/> Reset</button>}</span>;
  const resetForm=()=>{reset();find('');if(data?.activePeriod){setPtype('Triwulan');setPv([data.activePeriod])}};
  const formChips=<span className="sk-chipsrow"><FilterPop chip icon={<CalendarDays size={16}/>} label="Periode" on={pvs!=null} value={pick(pvs,v=>one(v).replace(/^Tahun /,''))}>{tN()}</FilterPop><button type="button" className="sk-freset" aria-label="Reset filter" title="Reset filter" onClick={resetForm}><RefreshCw size={16}/><span>Reset filter</span></button></span>;
  const tableHeads=['No. CSR',fh.cust('Customer','customer'),...(admin?[fh.sales('Sales','sales'),fh.prod('Produk','items')]:[]),fh.status('Status','status')];
  const ordAcc={customer:x=>x.customer,period:x=>x.period,sales:x=>x.sales.join(', '),items:x=>x.items.map(itemName).join(', '),status:x=>x.status};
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
  return <div className={'sk sk-shell'+(dark?' dark':'')+(page==='Form survei'&&view&&pmode==='cetak'?' sk-print-preview':'')}>
    <header className="sk-topbar">
      <div className="sk-topbar-brand"><img className="sk-logo-img" src="/logo/driver-apps-icon.png" alt="AQPA"/><span className="sk-logo-text">Survey Kepuasan<small>AQPA Indonesia</small></span></div>
      <nav className="sk-topbar-nav" aria-label="Menu Survey Kepuasan">{pages.filter(([p])=>{const m={Dashboard:'dashboard','Form survei':'form',Laporan:'laporan','Data master':'data_survey','Master pertanyaan':'master_pertanyaan'}[p];return !!can[m]?.view&&(m==='master_pertanyaan'?isSurveySuperAdmin(authUser):true)}).map(([p,Icon])=>
        <button key={p} aria-current={p===page?'page':undefined} onClick={()=>go(p)}><Icon size={15}/><span>{p==='Dashboard'?'Ringkasan':p==='Data master'?'Data master':p==='Laporan'?'Laporan':p==='Master pertanyaan'?'Pertanyaan':p}</span></button>)}</nav>
      <div className="sk-topbar-right">
        <button className="sk-topbar-icon" title={dark?'Mode terang':'Mode gelap'} aria-label={dark?'Mode terang':'Mode gelap'} onClick={toggleDark}>{dark?<Sun size={16}/>:<Moon size={16}/>}</button>
        <Link to="/portal" className="sk-topbar-portal" title="Portal"><Grip size={15}/> Portal</Link>
        <button type="button" className="sk-topbar-icon sk-topbar-avatar" title={userName+' · Keluar'} aria-label={'Keluar dari akun '+userName} onClick={signOut}>{userName[0]}</button>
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
          {page==='Dashboard'&&<DateRangeFilter value={dr} onChange={setDr} all={all}/>}
          {page==='Dashboard'&&can?.dashboard?.export&&<button className="sk-btn-primary" onClick={()=>go('Laporan')}><span className="sk-report-full">Unduh laporan</span><span className="sk-report-short">Laporan</span> <Download size={15}/></button>}
        </div>
      </header>}
  {data&&page==='Laporan'&&<section className="sk-ftool" aria-label="Filter data"><FilterMenu count={[pvs!=null,fs,fc,fp].filter(Boolean).length} onReset={reset} sections={[['Periode',tN(),pvs==null?'Semua':pvs.length+' dipilih'],...(admin?[['Sales',sN(),pick(fs)]]:[]),['Customer',cN(),pick(fc,v=>(custList.find(c=>c[0]===v)||[v,v])[1])],['Produk',pN(),pick(fp,itemName)]]}/>{page==='Laporan'&&can?.laporan?.export&&rep.n>0&&<div className="sk-actions sk-ftool-dl">{['PDF','Excel'].map(t=><button key={t} type="button" className="sk-iconbtn" title={'Unduh '+t} aria-label={'Unduh '+t} onClick={()=>run(()=>downloadReport(t,'Report Kepuasan Pelanggan '+plabel,laporanSections(rep,sections),{period:plabel+' · '+prange,filters:[fs?fs.length+' sales':'',fc?fc.length+' customer':'',fp?fp.map(itemName).join(', '):''].filter(Boolean).join(' · '),kpi:laporanKpi(rep),note:NOTE}))}>{t==='PDF'?<FileText size={17}/>:<FileSpreadsheet size={17}/>} Unduh {t}</button>)}</div>}</section>}
  {error&&<div role="alert" className="sk-panel">{error} <button onClick={()=>run(reload)}>Muat ulang</button></div>}
  {!data&&!error&&<p>Memuat data survei…</p>}
  {data&&<>
  {page==='Dashboard'&&admin&&(can?.data_survey?.edit||can?.data_survey?.import)&&!periods.length&&<section className="sk-panel sk-cutoff"><div className="sk-cutoff-head"><div><h2>Belum ada periode</h2><p>Dashboard terisi setelah admin menutup periode pertama di Data master, tab Daftar terkirim &amp; cut off.</p></div><button className="sk-btn-primary" onClick={()=>{go('Data master');setMtab('kirim')}}>Buka Data master</button></div></section>}
  {page==='Dashboard'&&<>{(() => {
    const summary = Object.fromEntries((sections['Ringkasan']||[]).slice(1));
    const known = v => v!=null&&v!==''&&Number.isFinite(Number(v));
    const csi = known(summary['CSI (%)']) ? summary['CSI (%)']+'%' : '—';
    const avgSat = known(summary['Kepuasan total (skala 5)']) ? Number(summary['Kepuasan total (skala 5)']) : null;
    const answered = forms.filter(f=>f.answers);
    // Kartu Product: persen dan sebarannya dihitung dari nilai produk, sama seperti halaman Laporan.
    const prodPct=rep.prod?.length?rep.prod.reduce((a,x)=>a+x.v,0)/rep.prod.length/5*100:null;
    const prodDist=(rep.pv||[]).reduce((a,v)=>{const n=Math.round(v);a[n>=5?0:n===4?1:n===3?2:3]++;return a},[0,0,0,0]),prodN=prodDist.reduce((a,b)=>a+b,0);
    const prodStop=k=>prodDist.slice(0,k).reduce((a,b)=>a+b,0)/(prodN||1)*100+'%';
    const formsSent = forms.length;
    const waiting = forms.filter(f=>!f.answers&&f.token&&!f.link_used_at&&!f.link_revoked_at&&!(f.link_expires_at&&new Date(f.link_expires_at)<=new Date())).length;
    const unanswered = formsSent-done, noLink = unanswered-waiting;
    const share = (v,t) => t?Math.round(v/t*100):0;
    const csiNum = csi!=='—'?parseFloat(csi):null;
    const recAvg=rep.rec10,recText=recAvg==null?'—':recAvg.toFixed(1);
    const topProducts=[...(rep.prod||[])].sort((a,b)=>b.v-a.v).slice(0,5);
    const topAspects=[...(rep.asp||[])].sort((a,b)=>b.v-a.v).slice(0,7);
    const scoreDist=rep.dist||[],scoreMax=Math.max(...scoreDist,1);
    const npsGroups=answered.reduce((g,f)=>{const score=npsValue(f);if(score!=null){if(score>=9)g[0]++;else if(score>=7)g[1]++;else g[2]++}return g},[0,0,0]);
    return <>
    {/* ── KPI row: 5 cards full width ── */}
    <div className="sk-kpi-grid sk-kpi-grid-ref">
      {[[Users,'Data Customer',done.toLocaleString('id-ID')+' / '+records.length.toLocaleString('id-ID'),'cakupan survey '+share(done,records.length)+'%','#6366f1'],
        [Star,'Rata-rata Kepuasan',avgSat==null?'—':avgSat.toFixed(2),'/ 5','#22c55e'],
        [ThumbsUp,'Tingkat Kepuasan',avgSat==null?'—':Math.round(avgSat/5*100)+'%','berdasarkan skor rata-rata','#f59e0b'],
        [BarChart3,'Rekomendasi',recText,'/ 10','#3b82f6'],
      ].map(([Icon,label,value,note,accent],index)=><section className={'sk-kpi sk-kpi-tone-'+index} key={label}>
          <div className="sk-kpi-head"><div className="sk-kpi-ic" style={{'--kpi-accent':accent}}><Icon size={14}/></div><span>{label}</span></div>
          <div className="sk-kpi-val"><strong>{typeof value==='number'?value.toLocaleString('id-ID'):value}</strong><small>{note}</small></div>
          <span className={'sk-kpi-art sk-kpi-art-'+index} aria-hidden="true">
            {index===0?null:index===1||index===3?<><i/><i/><i/></>:index===2?<svg viewBox="0 0 44 28"><path d="M2 23 12 17 19 19 29 10 35 12 42 4"/><path d="m35 4 7 0 0 7"/></svg>:null}
          </span>
        </section>)}
    </div>

    {/* ── Ringkasan visual: tren, cakupan SO, dan insight ── */}
    <div className="sk-dash-row2b">
      <section className="sk-panel sk-trend-card">
        <div className="sk-title"><h2>Tren Respons Survey</h2></div>
        <TrendChart formsIn={formsIn}/>
      </section>
      {cov&&(()=>{const n=v=>v.toLocaleString('id-ID'),now=new Date(),current=now.getFullYear()+' T'+Math.ceil((now.getMonth()+1)/3);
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
          <li><CircleCheck size={14}/><span>{csiNum!=null?<>Indeks kepuasan (CSI) <b>{csi}</b>, {csiNum>=80?'sudah mencapai':'masih di bawah'} target 80%.</>:'Belum ada cukup jawaban untuk menghitung kepuasan pelanggan.'}</span></li>
          <li><CircleCheck size={14}/><span>{recAvg!=null?<>Rata-rata rekomendasi <b>{recText}/10</b> menunjukkan loyalitas pelanggan {recAvg>=9?'sangat baik':recAvg>=7?'baik':'perlu ditingkatkan'}.</>:'Rekomendasi akan tampil setelah ada jawaban survei.'}</span></li>
          <li><CircleCheck size={14}/><span>{rep.asp?.length?<>Kepuasan tertinggi pada <b>{[...rep.asp].sort((a,b)=>b.v-a.v)[0].name}</b> ({[...rep.asp].sort((a,b)=>b.v-a.v)[0].v.toFixed(2)}).</>:'Aspek tertinggi tampil setelah data penilaian tersedia.'}</span></li>
        </ul>
        <div className="sk-insight-art" aria-hidden="true"><i/><i/><i/><i/><i/><ArrowRight size={18}/></div>
      </section>
    </div>

    {/* ── Empat kartu laporan ── */}
    <div className="sk-dash-reports">
      <section className="sk-panel sk-dash-report-card sk-satisfaction-report">
        <ReportCardHead icon={Heart} title="Kepuasan Terhadap Aqpa" onClick={()=>go('Laporan')}/>
        <p className="sk-dash-report-sub">Tingkat kepuasan pelanggan secara keseluruhan.</p>
        <div className="sk-satisfaction-summary sk-csi-single"><div className="sk-csi-stars"><div className="sk-stars" role="img" aria-label={csiNum==null?'Belum ada nilai':(csiNum/20).toFixed(2)+' dari 5 bintang'}><span className="sk-stars-base">★★★★★</span><span className="sk-stars-fill" style={{width:(csiNum==null?0:Math.min(100,csiNum))+'%'}}>★★★★★</span></div><b>{csiNum==null?'—':(csiNum/20).toFixed(2)}<em> / 5</em></b><small>Customer Satisfaction Index · Indeks kepuasan pelanggan</small></div></div>
        <div className="sk-report-mini-title">Distribusi Kepuasan</div>
        <div className="sk-score-bars">{scoreDist.map((count,i)=><div className="sk-score-bar" key={i}><b>{share(count,scoreDist.reduce((a,b)=>a+b,0))}%</b><i><span style={{height:Math.max(3,count/scoreMax*100)+'%'}}/></i><small>{i+1}</small></div>)}</div>
      </section>

      <section className="sk-panel sk-dash-report-card sk-service-report">
        <ReportCardHead icon={Headphones} title="Kepuasan Terhadap Layanan" onClick={()=>go('Laporan')}/>
        <p className="sk-dash-report-sub">Evaluasi kualitas layanan.</p>
        {(()=>{const aAvg=rep.asp?.length?rep.asp.reduce((a,x)=>a+x.v,0)/rep.asp.length:null;return <div className="sk-service-resume"><div className="sk-service-resume-main"><b>{aAvg==null?'—':Math.round(aAvg/5*100)+'%'}</b><small>Kepuasan layanan</small></div><div className="sk-service-resume-side"><span>{aAvg==null?'—':aAvg.toFixed(2)}<em>/ 5</em></span><span>{rep.asp?.length||0} aspek</span></div></div>;})()}
        <div className="sk-service-list-title">Rincian aspek</div>
        <div className="sk-report-rank-list sk-service-ranks">{topAspects.map(x=><div className="sk-report-rank" key={x.name}><span title={x.name}>{x.name}</span><i><b style={{width:Math.max(4,x.v/5*100)+'%'}}/></i><strong>{x.v.toFixed(2)}</strong></div>)}{!topAspects.length&&<small className="sk-empty-sm">Belum ada penilaian layanan.</small>}</div>
      </section>

      <section className="sk-panel sk-dash-report-card sk-product-report">
        <ReportCardHead icon={Package} title="Kepuasan Terhadap Product" onClick={()=>go('Laporan')}/>
        <p className="sk-dash-report-sub">Kepuasan terhadap produk (EJM, EJF, SWG, dll).</p>
        <div className="sk-product-summary">
          <div className={'sk-score-ring'+(prodN?'':' empty')} style={{'--s1':prodStop(1),'--s2':prodStop(2),'--s3':prodStop(3)}}><div><b>{prodPct==null?'—':prodPct.toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1})+'%'}</b><small>Kepuasan</small></div></div>
          <div className="sk-score-legend">{[['Sangat Puas',prodDist[0],'#5556ec'],['Puas',prodDist[1],'#51a4f5'],['Cukup Puas',prodDist[2],'#ffc13d'],['Tidak Puas',prodDist[3],'#ef4444']].map(([label,count,color])=><div key={label}><i style={{background:color}}/><span>{label}</span><b>{share(count,prodN)}%</b></div>)}</div>
        </div>
        <div className="sk-report-mini-title">Top Produk</div>
        <div className="sk-report-rank-list">{topProducts.map(x=><div className="sk-report-rank" key={x.name}><span title={x.name}>{x.name}</span><i><b style={{width:Math.max(4,x.v/5*100)+'%'}}/></i><strong>{x.v.toFixed(2)}</strong></div>)}{!topProducts.length&&<small className="sk-empty-sm">Belum ada nilai produk.</small>}</div>
      </section>

      <div className="sk-dash-stack">
      <section className="sk-panel sk-dash-report-card sk-recommend-report">
        <ReportCardHead icon={Lightbulb} title="Rekomendasi Aqpa" onClick={()=>go('Laporan')}/>
        <p className="sk-dash-report-sub">Kesediaan pelanggan merekomendasikan AQPA.</p>
        <div className="sk-nps-head"><div className="sk-report-mini-title">Distribusi Rekomendasi</div><b className="sk-nps-value">Rata-rata {recText}/10</b></div>
        <div className="sk-nps-stacked">{npsGroups.map((v,i)=>{const total=npsGroups.reduce((a,b)=>a+b,0),name=['Promoter (9–10)','Passive (7–8)','Detractor (0–6)'][i];return <span key={i} style={{flexGrow:v}} className={'tone-'+i} data-tip={name+': '+v.toLocaleString('id-ID')+' responden ('+share(v,total)+'%)'}>{share(v,total)}%</span>})}</div>
        <div className="sk-nps-legend"><span>Promoter {share(npsGroups[0],npsGroups.reduce((a,b)=>a+b,0))}%</span><span>Passive + Detractor {share(npsGroups[1]+npsGroups[2],npsGroups.reduce((a,b)=>a+b,0))}%</span></div>
      </section>
      <section className="sk-panel sk-dash-report-card sk-supplier-report">
        <ReportCardHead icon={ClipboardList} title="Pemilihan Pemasok" onClick={()=>go('Laporan')}/>
        <p className="sk-dash-report-sub">Faktor penentu pelanggan memilih pemasok.</p>
        <div className="sk-factor-bars">{(rep.fak||[]).slice(0,4).map(x=><div className="sk-factor-bar" key={x.name}><b>{share(x.n,done)}%</b><i style={{height:Math.max(4,share(x.n,done))+'%'}}/><small title={x.name}>{x.name}</small></div>)}{!rep.fak?.length&&<small className="sk-empty-sm">Belum ada faktor pilihan.</small>}</div>
      </section>
      </div>
    </div>

    </>;
  })()}</>}
  {false&&page==='Data master'&&admin&&<section className="sk-panel sk-cutoff"><div className="sk-cutoff-head"><div><h2>Periode aktif <span className={'sk-tag s'+(data.activePeriod?2:0)}>{data.activePeriod?periodLabel(data.activePeriod):'Belum dipilih'}</span></h2><p>Periode ini otomatis tampil di tabel Form survei. Pengguna tetap bebas mengganti periode lewat filter.</p></div>
  </div>
    <div className="sk-ap" role="radiogroup" aria-label="Periode aktif">{[...new Set([...periods,...Array.from({length:4},(_,i)=>{const t=new Date().getFullYear()*4+Math.floor(new Date().getMonth()/3)-i;return Math.floor(t/4)+' T'+(t%4+1)})])].sort().reverse().map(p=>{const on=data.activePeriod===p;return <button key={p} type="button" role="radio" aria-checked={on} disabled={busy||!can?.data_survey?.edit} className={on?'on':''} title={on?'Klik untuk menonaktifkan':'Jadikan periode aktif'} onClick={()=>run(async()=>{await request('active-period',{period:on?null:p});await reload()})}><i>{on&&<Check size={14} strokeWidth={3}/>}</i><span><b>{periodLabel(p)}</b><small>{periodRange(p)}</small></span>{on&&<em>Aktif</em>}</button>})}</div>
    {!can?.data_survey?.edit&&<p className="sk-note">Hanya pengguna dengan hak edit yang dapat mengubah.</p>}</section>}
  {page==='Data master'&&admin&&<div className="sk-tabs" role="tablist" aria-label="Data master">
    {[['kirim','Daftar terkirim & cut off'],['so','Tarikan SO']].map(([k,l])=><button key={k} role="tab" aria-selected={mtab===k} className={mtab===k?'on':''} onClick={()=>{setMtab(k);find('');setMpage(0)}}>{l}</button>)}
  </div>}
  {page==='Data master'&&(admin||can?.data_survey?.view)&&!mrows&&<section className="sk-panel"><p>Memuat data master…</p></section>}
  {page==='Data master'&&(admin||can?.data_survey?.view)&&mrows&&dmTab==='so'&&(()=>{
    const matches=sortBy(mrows.filter(x=>mfilter(x)).filter(x=>x._h.includes(search.toLowerCase())),columns[srt.k]?(x=>x[srt.k]):null);
    const PER=100,sync=data.sync||{},from=Math.min(mpage,Math.max(Math.ceil(matches.length/PER)-1,0))*PER;
    const when=sync.syncedAt?new Date(sync.syncedAt).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'}):null;
    return <section className="sk-panel">
      <div className="sk-title sk-wide-search"><div><h2>Tarikan penjualan SO</h2><p>{matches.length.toLocaleString('id-ID')} item barang tersimpan · diurutkan dari tanggal SO terbaru</p></div><input aria-label="Cari data master" placeholder="Cari SO, pelanggan, barang…" value={search} onChange={e=>{find(e.target.value);setMpage(0)}}/></div>
      <div className="sk-sync"><span>{when?'Terakhir disinkronkan '+when+' · dari API Akurasi':'Belum pernah disinkronkan dari API Akurasi.'}{sync.running&&' · sedang berjalan…'}</span>
        {can?.data_survey?.import&&<button disabled={busy||sync.running} onClick={()=>run(async()=>{await request('sales/sync',{});await reload()})}>{busy?'Menyinkronkan…':'Sinkronkan sekarang'}</button>}</div>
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
          <td data-label="Akun staff"><select aria-label={'Akun untuk '+name} disabled={busy||!can?.data_survey?.edit} value={value} onChange={e=>run(async()=>{await request('owners',{sales:name,id:e.target.value});await reload()})}>
            <option value="">Belum ditugaskan</option>{(data.accounts||[]).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></td>
          <td data-label="Penugasan"><span className={'sk-tag s'+(value?(auto?1:2):0)}>{value?(auto?'Otomatis dari nama':'Manual'):'Belum ditugaskan'}</span></td></tr>})}</tbody></table></div>}
    </section>;
  })()}
  {page==='Data master'&&admin&&mrows&&dmTab==='kirim'&&(()=>{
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
        <div className="sk-actions">{can?.data_survey?.edit?<><select aria-label="Triwulan tujuan" value={target} onChange={e=>{setCperiod(e.target.value);setKperiod(e.target.value);setMpage(0)}}>{quarters.map(p=><option key={p} value={p}>{periodLabel(p)}</option>)}</select>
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
  {page==='Form survei'&&!view&&<FormList {...{records:[...(fst?records.filter(x=>fst.includes(x.status)):records),...(!fst?(data?.open||[]).filter(x=>(x.period?inP(x.period,x.months):pvs==null)&&inS(fs,x.sales||[])&&inS(fc,[x.customerNo])&&inS(fp,x.items||[])):[])],forms,admin,can,lockOf,busy,run,reload,search,find,rowsFor,urlOf,openView}} chips={formChips} heads={tableHeads} sort={l=>sortBy(l,ordAcc[srt.k])} page={mpage} setPage={setMpage}/>}
  {page==='Form survei'&&view&&(()=>{const {x}=view,f=(data.forms||[]).find(g=>g.id===view.f?.id)||view.f,done=!!f?.answers;
    const qs=f?.questions||data.activeQuestions||data.templates?.[0]?.questions||[];
    const form={period:x.period,customer:x.customer,sales:x.sales.join(', '),version:data.activeVersion,...f,questions:qs,items:vitems||f?.items||x.items||[]};
    const note=done?'Jawaban '+(f.source||'')+(f.submitted_at?' · '+new Date(f.submitted_at).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'}):''):f?'Form menunggu jawaban customer.':'Pratinjau: ini tampilan yang akan diterima customer.';
    const mode=pmode;
    const selectedResponse=resp?.responses?.find(r=>r.id===resp.selectedId);
    // Customer dengan beberapa sales: tampilan, unduhan, dan link mengikuti satu sales yang dipilih.
    const names=linkSales(x,f),multi=names.length>1,cur=!multi?form.sales:selectedResponse?selectedResponse.sales||form.sales:names.includes(bySel)?bySel:names[0];
    const pickSales=name=>{setBySel(name);setResp(r=>r&&{...r,selectedId:r.responses?.find(a=>a.sales===name)?.id??null})};
    const byPicker=multi&&<label className="sk-pvsales"><b>By Sales</b><select aria-label="Tampilkan form by sales" title={cur} value={names.includes(cur)?cur:''} onChange={e=>pickSales(e.target.value)}>{!names.includes(cur)&&<option value="" disabled>Gabungan (jawaban lama)</option>}{names.map(name=><option key={name} value={name}>{name}</option>)}</select></label>;
    const printForm=selectedResponse?{...form,answers:selectedResponse.answers,sales:cur}:multi?{...form,sales:cur,answers:null,submitted_at:null}:form;
    const formAnswers=resp?.responses?.length?resp.responses.map(r=>({...form,answers:r.answers,submitted_at:r.submitted_at,sales:r.sales||form.sales})).filter(r=>!multi||r.sales===cur):done?[form]:[];
    const respondentNode=<RespondentPanel responses={resp?.responses||[]} summaryForms={f?.answers?[f]:[]} links={linkHistory} total={formAnswers.length} loading={done&&!resp} selectedId={resp?.selectedId} onSelect={(id,isForm)=>{if(isForm){const target=forms.find(item=>item.id===id),row=target&&records.find(item=>item.customerNo===target.customer_no&&item.period===target.period);if(target&&row)openView({x:row,f:target});return}setResp(current=>({...current,selectedId:id}))}} customer={form.customer} formContext={form} locked={lockOf(form.period)} onCopyLink={link=>run(()=>copyHistoryLink(f?.id,link))} onSendLink={(link,phone)=>sendWhatsApp(f?.id,link,phone).catch(e=>{fail(e.message);return false})} onMarkMessageSent={(link,phone)=>markMessageSent(f?.id,link,phone).catch(e=>{fail(e.message);return false})}/>;
    const railNode=<div className="sk-pvrail">
      <div className="sk-pvrail-head">
        <button type="button" className="sk-pvback" title="Kembali ke daftar" aria-label="Kembali ke daftar" onClick={()=>setView(null)}><ArrowLeft size={18}/></button>
        <div className="sk-pvrail-title"><h1>Pratinjau<span> form</span></h1><div className="sk-pvmeta"><span className="sk-chip">{x.customerNo}</span><span className={'sk-tag s'+(done?2:f?1:0)}>{done?'Sudah diisi':f?'Menunggu':'Belum dibuat'}</span></div></div>
      </div>
      <div className="sk-pvtabs sk-pvrail-tabs" role="tablist" aria-label="Tampilan pratinjau">{[['cetak','Form cetak',Printer],['input','Form inputan',SquarePen]]
        .map(([k,l,Icon])=><button key={k} type="button" role="tab" aria-selected={mode===k} onClick={()=>setPmode(k)}><Icon size={16}/> {l}</button>)}</div>
      <div className="sk-pvacts sk-pvrail-acts">
        {can?.form?.create&&<LinkGenerator links={linkHistory} busy={busy} locked={lockOf(x.period)} canDelete={can?.form?.delete} onRevoke={lnk=>run(()=>revokeLink(f?.id,lnk))}sales={names} who={names.includes(cur)?cur:''} onWho={pickSales} onGenerate={(count,name)=>makeLink(f?.id,x,count,name)} onCopy={lnk=>run(()=>copyHistoryLink(f?.id,lnk))} onSend={(lnk,phone)=>sendWhatsApp(f?.id,lnk,phone).catch(e=>{fail(e.message);return false})} onMarkSent={(lnk,phone)=>markMessageSent(f?.id,lnk,phone).catch(e=>{fail(e.message);return false})}/>}
        {mode==='cetak'&&<button type="button" className="sk-pvprint" onClick={()=>window.print()}><Printer size={16}/> Cetak</button>}
        {can?.form?.export&&<ExportMenu busy={busy} onPick={t=>run(()=>downloadPaper(t,multi?printForm:form))}/>}
      </div>
    </div>;
    const leftCol=<div className="sk-pvleft">{railNode}<PrintSummary forms={formAnswers} top={byPicker} period={form.period}/>{respondentNode}</div>;
    return <div className="sk-detail">
      {mode==='input'?<div className="sk-print-layout">{leftCol}<div className="sk sk-public sk-previewbox sk-pvinput"><AnswerForm key={(f?.id||'new')+'i'+form.items.join()+(selectedResponse?.id||cur)} form={printForm} customerView preview readOnly note={note}/></div></div>
        :<div className="sk-print-layout">{leftCol}<div className="sk-print-sheet"><PaperView form={printForm} id={(f?.id||'new')+form.items.join()+(selectedResponse?.id||(multi?cur:f?.submitted_at)||'')}/></div></div>}
    </div>})()}
  {page==='Master pertanyaan'&&isSurveySuperAdmin(authUser)&&data.templates[0]&&(()=>{
    const active=data.templates[0],archive=data.templates.slice(1);
    const changed=!!draft&&JSON.stringify(draft)!==JSON.stringify(active.questions);
    const upd=(i,patch)=>write(draft.map((x,j)=>j===i?{...x,...patch}:x));
    const move=(i,d)=>{const j=i+d;if(j<0||j>=draft.length)return;const n=[...draft];[n[i],n[j]]=[n[j],n[i]];write(n)};
    const make=type=>({id:'q'+Math.random().toString(36).slice(2,9),type,title:'',help:'',...(type!=='section'&&{required:true}),...(type==='scale'&&{min:1,max:5,minLabel:'Sangat tidak puas',maxLabel:'Sangat puas',tt:false,csi:true,perItem:false}),...(type==='desc'&&{options:[{label:'Buruk',score:1},{label:'Cukup',score:2},{label:'Baik',score:3}],tt:false,csi:true,perItem:false}),...(type==='choice'&&{mode:'single',options:['Pilihan 1','Pilihan 2'],max:3}),...(type==='long'&&{requiredIfLow:false}),...(type==='section'&&{box:false})});
    const typeName={section:'Judul bagian',scale:'Skala angka',desc:'Pilihan deskriptif',nps:'Rekomendasi 0–10',choice:'Pilihan',text:'Jawaban singkat',long:'Jawaban panjang'};
    const valid=!!draft&&draft.some(q=>q.type!=='section')&&draft.every(q=>q.title.trim()&&(q.type!=='choice'||q.options.length>=2&&q.options.every(o=>o.trim()))&&(q.type!=='desc'||q.options.length>=2&&q.options.every(o=>o.label.trim())));
    const summaryOf=q=>q.type==='scale'?q.min+'–'+q.max+(q.tt?' + N/A':''):q.type==='desc'?q.options.length+' pilihan bernilai':q.type==='choice'?({single:'Satu pilihan',multi:'Banyak pilihan (maks '+q.max+')',dropdown:'Dropdown'}[q.mode]):'';
    const sample={period:selected||'2026 T4',customer:'Nama Customer',sales:'Sales',items:['SWG','EJM'],version:'pratinjau',questions:draft||active.questions};
    return <>
    <section className="sk-panel">
      <div className="sk-title"><div><h2>Pertanyaan aktif <span className="sk-tag s2">Versi {active.version}</span></h2><p>{active.questions.filter(q=>q.type!=='section').length} pertanyaan · dipakai untuk semua form baru</p></div>
        {draft===null&&<div className="sk-actions"><button onClick={()=>setPreview(true)}>Pratinjau form</button>{can?.master_pertanyaan?.edit&&<button className="sk-btn-primary" onClick={()=>write(JSON.parse(JSON.stringify(active.questions)))}><Pencil size={15}/> Ubah pertanyaan</button>}</div>}</div>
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
              {(q.type==='scale'||q.type==='desc')&&<><label><input type="checkbox" checked={!!q.tt} onChange={e=>upd(i,{tt:e.target.checked})}/> Boleh “N/A”</label><label><input type="checkbox" checked={!!q.csi} onChange={e=>upd(i,{csi:e.target.checked})}/> Masuk hitungan CSI</label><label><input type="checkbox" checked={!!q.perItem} onChange={e=>upd(i,{perItem:e.target.checked})}/> Ulangi per jenis barang</label></>}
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
  {rd&&<div className="sk-modal" role="dialog" aria-modal="true" onClick={()=>setRd(null)}><div className="sk-modal-box sk-covbox" onClick={e=>e.stopPropagation()}><div className="sk-modal-bar"><b>{rd.title}</b><button onClick={()=>setRd(null)}>Tutup</button></div><div className="sk-covbody"><span className="sk-covcount">{rd.rows.length} {rd.unit||'data'}</span><Table heads={rd.heads} rows={rd.rows}/></div></div></div>}
  {page==='Laporan'&&can.laporan?.view&&(()=>{
    const f1=v=>v==null?'–':v.toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1});
    // Modal rincian: siapa saja yang mengisi dan jawabannya.
    const openWho=(title,list,head='Jawaban')=>setRd({title,unit:'jawaban',heads:['Customer','Pengisi','Kontak','Sales','Tanggal isi',head],rows:list.map(x=>[<strong>{x.customer}</strong>,<Duo top={x.by||'Nama tidak diisi'} sub={x.role}/>,x.contact||'—',x.sales,<Duo top={x.at?new Date(x.at).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}):'—'} sub={x.period&&periodLabel(x.period)}/>,<strong>{x.ans??x.rec}</strong>])});
    const openRd=(kind,name)=>{const g=n=>n==null?'–':f1(n);
      if(kind==='sales')setRd({title:'Hasil sales · '+name,unit:'customer',heads:['Customer','Status','CSI','Rekomendasi'],rows:(rep.sd[name]||[]).map(x=>[x.customer,<span className={'sk-tag s'+(x.status==='Sudah menjawab'?2:0)}>{x.status}</span>,x.csi==null?'–':g(x.csi)+'%',x.rec??'–'])});
      else openWho(({prod:'Kepuasan produk',asp:'Kepuasan layanan',fak:'Pemilihan pemasok',tot:'Kepuasan terhadap Aqpa'})[kind]+' · '+(kind==='tot'?'Skor '+name:name),rep.who[kind].get(name)||[],kind==='prod'||kind==='asp'||kind==='tot'?'Nilai':'Jawaban')};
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
      rep.rec10!=null&&[ThumbsUp,rep.rec10>=7?'':'bad','Loyalitas '+(rep.rec10>=9?'sangat kuat':rep.rec10>=7?'positif':'perlu perhatian'),'Rata-rata rekomendasi '+rep.kpi[1][1]+'.'],
      rep.tot!=null&&[Star,rep.tot>=3?'':'bad','Penilaian umum '+(rep.tot>=4?'positif':rep.tot>=3?'cukup':'rendah'),'Rata-rata '+f1(rep.tot)+' dari 5. '+high+' dari '+asp.length+' aspek mendapat skor ≥ 4,5.'],
    ].filter(Boolean);
    const distN=rep.dist.reduce((a,b)=>a+b,0),circ=2*Math.PI*46;let turn=0;
    const dist=[['Sangat Puas','#4338ca'],['Puas','#8b7cf6'],['Cukup','#34d399'],['Kurang','#fbbf24'],['Sangat Kurang','#f87171']].map(([l,c],i)=>{const v=rep.dist[4-i],len=distN?v/distN*circ:0,at=turn;turn+=len;return {l:'Skor '+(5-i)+' ('+l+')',c,v,len,at}});
    const avgOf=l=>l.length?l.reduce((a,x)=>a+x.v,0)/l.length:null;
    const pAvg=avgOf(rep.prod),aAvg=avgOf(rep.asp),aHi=rep.asp.filter(x=>x.v>=4).length,prodTop=[...rep.prod].sort((a,b)=>b.v-a.v).slice(0,6);
    const recs=rep.det.filter(x=>x.rec!=null),recN=recs.length||1;
    const recRows=recScores(recs),recTone={Promotor:'#10b981',Pasif:'#f59e0b',Detraktor:'#ef4444'};
    const pct=(n,t)=>t?Math.round(100*n/t):0;
    const prodVals=rep.pv||[],pvN=prodVals.length||1,dN=rep.dist.reduce((a,b)=>a+b,0)||1;
    const pCats=[['Sangat Puas',prodVals.filter(v=>Math.round(v)===5),'#5b4bea'],['Puas',prodVals.filter(v=>Math.round(v)===4),'#4da3f7'],['Cukup Puas',prodVals.filter(v=>Math.round(v)===3),'#fbbf24'],['Tidak Puas',prodVals.filter(v=>Math.round(v)<=2),'#ef4444']];
    const topP=[...rep.prod].sort((a,b)=>b.v-a.v),topA=[...rep.asp].sort((a,b)=>b.v-a.v)[0];
    const topFak=rep.fak.slice(0,4);
    const tier=v=>v>=4.5?{l:'Sangat Puas',c:'#10b981'}:v>=4?{l:'Puas',c:'#3b82f6'}:v>=3?{l:'Cukup',c:'#f59e0b'}:{l:'Kurang',c:'#ef4444'};
    const openRec=(label,list)=>openWho('Rekomendasi · '+label,list,'Skor');
    const rc=(cls,Icon,title,sub,onDetail,body)=><section className={'sk-rcard '+cls} key={title}><header><span className="ic"><Icon size={19}/></span><div className="tt"><h3>{title}</h3><p>{sub}</p></div><button type="button" className="lnk" onClick={onDetail}>Lihat Detail<ArrowRight size={14}/></button></header>{body}</section>;
    return <div className="sk-rp">
    <div className="sk-lkpi">
      {kpi(Star,'Nilai Kepuasan',rep.kpi[2][1],'Rata-rata penilaian umum (skala 5)',r=>r.tot,'',1,'k-star',<div className="stars" aria-hidden="true"><span>★★★★★</span><b style={{'--f':Math.max(0,Math.min(100,(rep.tot||0)/5*100))+'%'}}>★★★★★</b></div>)}
      {kpi(Layers,'Nilai Layanan',aAvg==null?'–':f1(aAvg),aHi+' dari '+rep.asp.length+' aspek skor ≥ 4',r=>avgOf(r.asp),'',1,'k-layan',<div className="split" aria-hidden="true"><i className="hi" style={{flexGrow:aHi}}/><i className="lo" style={{flexGrow:rep.asp.length-aHi}}/></div>)}
      {kpi(Package,'Nilai Product',pAvg==null?'–':f1(pAvg/5*100)+'%',rep.prod.length+' produk dinilai',r=>{const v=avgOf(r.prod);return v==null?null:v/5*100},'%',1,'k-prod',<div className="cols" aria-hidden="true">{prodTop.map(x=><i key={x.name} title={x.name+' · '+f1(x.v)} style={{height:Math.max(10,x.v/5*100)+'%'}}/>)}</div>)}
      {kpi(ThumbsUp,'Nilai Rekomendasi',rep.kpi[1][1],'Rata-rata skor rekomendasi (skala 10)',r=>r.rec10,'',1,'k-nps',<div className="scale" aria-hidden="true"><i style={{left:Math.max(0,Math.min(100,(rep.rec10||0)*10))+'%'}}/></div>)}
    </div>
    <div className="sk-ldet">
      {rc('',ThumbsUp,'Kepuasan Terhadap Aqpa','Tingkat kepuasan pelanggan secara keseluruhan.',()=>setRd({title:'Distribusi kepuasan',heads:['Skor','Jumlah','Persentase'],rows:rep.dist.map((v,i)=>[String(i+1),v,pct(v,dN)+'%'])}),
        <>
          <p className="sk-note">CSI {rep.kpi[0][1]} · target 80% · {rep.n} jawaban</p>
          <div className="dl" style={{'--cols':'minmax(0,1fr) 84px 40px'}}><div className="dl-h"><span>Skor</span><span>Persentase</span><span>Jumlah</span></div>{[5,4,3,2,1].map(s=><div className="dl-r" key={s} style={{'--t':tier(s).c}}><div className="dl-nm"><button type="button" className="dl-name" title="Lihat siapa yang mengisi" onClick={()=>openRd('tot',s)}>Skor {s}</button><small><em className="tg">{tier(s).l}</em></small></div><i className="dl-bar"><u style={{width:pct(rep.dist[s-1],dN)+'%'}}/></i><b>{rep.dist[s-1]}</b></div>)}</div>
        </>)}
      {rc('',Headphones,'Kepuasan Terhadap Layanan','Evaluasi kualitas layanan.',()=>setRd({title:'Detail layanan',heads:['Aspek','Rata-rata','Jumlah nilai'],rows:rep.asp.map(x=>[x.name,f1(x.v),x.n])}),
        rep.asp.length?<div className="dl" style={{'--cols':'minmax(0,1fr) 84px 40px'}}><div className="dl-h"><span>Aspek (urutan form)</span><span>Skor</span><span>Rata-rata</span></div>{rep.asp.map(x=><div className="dl-r" key={x.name} style={{'--t':tier(x.v).c}}><div className="dl-nm"><button type="button" className="dl-name" title="Lihat customer" onClick={()=>openRd('asp',x.name)}>{x.name}</button><small>{x.n} jawaban · <em className="tg">{tier(x.v).l}</em></small></div><i className="dl-bar"><u style={{width:Math.max(0,Math.min(100,x.v/5*100))+'%'}}/><s/></i><b>{f1(x.v)}</b></div>)}</div>:<p className="sk-note">Belum ada data.</p>)}
      {rc('',Package,'Kepuasan Terhadap Product','Kepuasan terhadap produk ('+(topP.map(x=>x.name).slice(0,3).join(', ')||'–')+').',()=>setRd({title:'Detail produk',heads:['Produk','Rata-rata','Jumlah nilai'],rows:topP.map(x=>[x.name,f1(x.v),x.n])}),
        <>
          <div className="dl long" style={{'--cols':'minmax(0,1fr) 84px 40px'}}><div className="dl-h"><span>Produk</span><span>Skor</span><span>Rata-rata</span></div>{topP.map(x=><div className="dl-r" key={x.name} style={{'--t':tier(x.v).c}}><div className="dl-nm"><button type="button" className="dl-name" title="Lihat customer" onClick={()=>openRd('prod',x.name)}>{x.name}</button><small>{x.n} jawaban · <em className="tg">{tier(x.v).l}</em></small></div><i className="dl-bar"><u style={{width:Math.max(0,Math.min(100,x.v/5*100))+'%'}}/></i><b>{f1(x.v)}</b></div>)}</div>
        </>)}
      <div className="sk-rstack">
      {rc('',Star,'Rekomendasi Aqpa','Kesediaan pelanggan merekomendasikan AQPA.',()=>openRec('Semua skor',[...recs].sort((a,b)=>b.rec-a.rec)),
        <>
          <p className="sk-note">Rata-rata {rep.kpi[1][1]} · {recs.length} customer menjawab</p>
          <div className="dl dense" style={{'--cols':'minmax(0,1fr) 84px 40px'}}><div className="dl-h"><span>Skor</span><span>Persentase</span><span>Jumlah</span></div>{recRows.map(g=><div className="dl-r" key={g.s} style={{'--t':recTone[g.cat]}}><div className="dl-nm"><button type="button" className="dl-name" title="Lihat customer" onClick={()=>openRec('Skor '+g.s,g.list)}>Skor {g.s}</button><em className="tg">{g.cat}</em></div><i className="dl-bar" title={pct(g.list.length,recN)+'% dari customer'}><u style={{width:pct(g.list.length,recN)+'%'}}/></i><b>{g.list.length}</b></div>)}</div>
        </>)}
      {rc('',ClipboardList,'Pemilihan Pemasok','Faktor penentu pelanggan memilih pemasok.',()=>setRd({title:'Detail pemilihan pemasok',heads:['Faktor','Jumlah','Persentase'],rows:rep.fak.map(x=>[x.name,x.n,pct(x.n,rep.n)+'%'])}),
        <>
          <p className="sk-note">{rep.n} jawaban · maksimal 3 pilihan per customer</p>
          <div className="dl" style={{'--cols':'minmax(0,1fr) 84px 40px'}}><div className="dl-h"><span>Faktor pemilih</span><span>Persentase</span><span>Jumlah</span></div>{rep.fak.map(x=><div className="dl-r" key={x.name}><div className="dl-nm"><button type="button" className="dl-name" title="Lihat siapa yang mengisi" onClick={()=>openRd('fak',x.name)}>{x.name}</button><small>{pct(x.n,rep.n)}% dari responden</small></div><i className="dl-bar"><u style={{width:pct(x.n,rep.n)+'%'}}/></i><b>{x.n}</b></div>)}</div>
        </>)}
      </div>
    </div>
    <div className="sk-l3">
      {card(ClipboardList,'Resume hasil survey','',<div className="sk-lres">{resume.map(([Icon,tone,t,d])=><div key={t} className={tone}><Icon size={20}/><p><b>{t}</b>{d}</p></div>)}{limited&&<div className="warn"><TriangleAlert size={20}/><p><b>Data terbatas</b>{rate<50?'Hanya ':''}{rep.cust} dari {rep.sent} customer ({rate}%) yang sudah menjawab, jadi hasilnya belum mewakili semua customer.</p></div>}</div>)}
      {card(Users,'Hasil per sales','',tb('Hasil per sales',[1,2,3,4],n=>openRd('sales',n)))}
    </div>
    {fold(Package,'Kepuasan per produk',rep.prod.length,2,hb(rep.prod,5,x=>f1(x.v),'prod'))}
    {fold(ClipboardList,'Perlu ditindaklanjuti',rep.tl.length,rep.tl.length?1:2,tb('Perlu ditindaklanjuti',[3]))}
    {fold(MessageCircle,'Daftar jawaban',rep.det.length,2,tb('Daftar jawaban',[2,3,4]))}
    <p className="sk-note">{NOTE}</p></div>;
  })()}
  </>}</main></div>
}

