import { Fragment, useEffect, useState } from 'react';
import { apiUrl } from '../api';
import { na, ratings, LOW, periodLabel, itemName, toMap } from './scoring';
import { PaperForm } from './paper';
import { isContact, mailGhost, completeContact } from './contact';
import './survey.css';

export async function removeRequest(path) {
  const res=await fetch(apiUrl('survey-kepuasan/'+path),{method:'DELETE'});
  if(!res.ok)throw new Error(({401:'Sesi berakhir. Masuk kembali melalui portal.',403:'Anda tidak memiliki hak untuk mencabut link ini.',404:'Link tidak ditemukan.'}[res.status]) || 'Link belum dapat dicabut ('+res.status+').');
  return true;
}
export async function request(path, body) {
  const res=await fetch(apiUrl('survey-kepuasan/'+path),body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await res.json().catch(()=>null);
  if(!res.ok)throw new Error(result?.error || ({401:'Sesi berakhir. Masuk kembali melalui portal.',403:'Akun ini tidak memiliki akses.',410:'Tautan sudah digunakan, tidak aktif, atau masa berlakunya habis.'}[res.status]) || 'Layanan survei belum tersedia ('+res.status+').');
  return result;
}
const blank=(q,items)=>q.type==='choice'&&q.mode==='multi'?[]:(q.type==='scale'||q.type==='desc')&&q.perItem?items.map(()=> ''):'';
export function initialAnswers(questions,items){return Object.fromEntries(questions.filter(q=>q.type!=='section').map(q=>[q.id,blank(q,items)]))}
const filled=v=>Array.isArray(v)?v.length>0&&v.every(x=>x!==''):v!==''&&v!=null;
// Warna per nilai: 5 emas, 4 hijau, 3 orange, 2 kuning, 1 merah.
const RATING_COLORS={5:'#b8860b',4:'#15803d',3:'#d2691e',2:'#eab308',1:'#b91c1c'};
// Emas memakai gradasi logam supaya tidak terbaca sebagai kuning.
const GOLD_STOPS=[['0','#ecc95f'],['.45','#c08a14'],['1','#8a5f0a']];
const GOLD_FILL='linear-gradient(145deg,'+GOLD_STOPS.map(([o,c])=>c+' '+Number(o)*100+'%').join(',')+')';
const tone=(q,v)=>{
  if(q.type==='nps')return RATING_COLORS[Math.max(1,Math.min(5,Math.ceil(Number(v)/2)))];
  const lvl=Math.max(1,Math.min(5,Math.round(Number(v)/q.max*5)));
  return RATING_COLORS[lvl];
};
function Dots({q,value,onChange,name,label,disabled=false,locked=false,wide=false}){
  const vals=q.type==='nps'?Array.from({length:11},(_,i)=>String(i)):Array.from({length:q.max-q.min+1},(_,i)=>String(q.min+i));
  if(q.tt)vals.push('TT');
  const num=value!==''&&value!=='TT'?Number(value):null;
  if(disabled){
    const tt=q.tt,numericCount=vals.length-(tt?1:0),numericWidth=wide?260:numericCount*31,width=q.type==='nps'?800:numericWidth+(tt?54:0),left=15,right=numericWidth-15,step=numericCount>1?(right-left)/(numericCount-1):0,selected=num==null?-1:vals.slice(0,numericCount).findIndex(v=>Number(v)===num),active=num==null?'#2a7a70':tone(q,num),ttX=numericWidth+8;
    return <div className="p qf2-static-dots" role="img" aria-label={label+': '+(na(value)||'belum diisi')}><svg width={width} height="38" viewBox={'0 0 '+width+' 38'} preserveAspectRatio="xMinYMid meet" aria-hidden="true">
      {active===RATING_COLORS[5]&&<defs><linearGradient id="qf-gold" x1="0" y1="0" x2="1" y2="1">{GOLD_STOPS.map(([o,c])=><stop key={o} offset={o} stopColor={c}/>)}</linearGradient></defs>}
      {numericCount>1&&<><line x1={left} y1="19" x2={right} y2="19" stroke="#d7e2de" strokeWidth="3"/>{selected>0&&<line x1={left} y1="19" x2={left+selected*step} y2="19" stroke={active} strokeWidth="3"/>}</>}
      {vals.slice(0,numericCount).map((v,i)=>{const x=left+i*step,on=i===selected,fill=selected>=0&&i<=selected;return <g key={v}>
        {on&&<circle cx={x} cy="19" r="14" fill="#fff" stroke={active} strokeWidth="1.5"/>}
        <circle cx={x} cy="19" r="11.5" fill={fill?(active===RATING_COLORS[5]?'url(#qf-gold)':active):'#fff'} stroke={fill?active:'#b9c9c4'} strokeWidth="1.5"/>
        <text x={x} y="19" textAnchor="middle" dominantBaseline="central" fill={fill?'#fff':'#5d706c'} fontFamily="Plus Jakarta Sans, Arial, sans-serif" fontSize="12" fontWeight="600">{v}</text>
      </g>})}
      {tt&&<g><rect x={ttX} y="7" width="36" height="24" rx="12" fill={value==='TT'?'#73857f':'#fff'} stroke="#b9c9c4" strokeWidth="1.5"/><text x={ttX+18} y="19" textAnchor="middle" dominantBaseline="central" fill={value==='TT'?'#fff':'#5d706c'} fontFamily="Plus Jakarta Sans, Arial, sans-serif" fontSize="11" fontWeight="600">N/A</text></g>}
    </svg></div>;
  }
  return <div className="p" role="radiogroup" aria-label={label} style={{'--c':num!=null?tone(q,num):'#2a7a70',...(num!=null&&tone(q,num)===RATING_COLORS[5]&&{'--cf':GOLD_FILL})}}>{vals.map((v,i)=>{
    const on=value===v,fill=num!=null&&v!=='TT'&&Number(v)<=num;
    const title=i===0?q.minLabel:v===String(q.max)||(q.type==='nps'&&v==='10')?q.maxLabel:undefined;
    return <label key={v} title={title||undefined} className={(v==='TT'?'tt':'')+(fill?' f':'')+(on?' s':'')}><input type="radio" name={name} checked={on} disabled={locked} onChange={()=>onChange?.(v)}/><b>{na(v)}</b></label>})}</div>;
}
function Chips({options,value,onChange,multi,max,name,tt,disabled=false}){
  const list=[...options,...(tt?['TT']:[])];
  return <div className="chips">{list.map(o=>{const on=multi?value.includes(o):value===o;
    return <label key={o}><input type={multi?'checkbox':'radio'} name={name} checked={on} disabled={disabled||(multi&&!on&&value.length>=max)} onChange={e=>onChange?.(multi?(e.target.checked?[...value,o]:value.filter(x=>x!==o)):o)}/><span>{o==='TT'?'N/A · Tidak tahu':o}</span></label>})}</div>;
}
// Bayangan @gmail.com muncul saat mengetik email; ditimpa bila domain lain diketik, dipakai bila dibiarkan.
function ContactInput({q,value,onChange,compact}){
  const ghost=mailGhost(value);
  return <div className="qf2-contact"><input className="x" aria-label={q.title} placeholder={compact?q.title:undefined} maxLength={100} inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={value} onChange={e=>onChange?.(e.target.value)} onBlur={()=>{const v=completeContact(value);if(v!==value)onChange?.(v)}}/>
    {ghost&&<span className="gh" aria-hidden="true"><i>{value}</i>{ghost}</span>}</div>;
}
function Field({q,items,value,onChange,miss,box,compact,solo,readOnly=false}){
  const set=(i,v)=>onChange?.(value.map((x,j)=>j===i?v:x));
  const rated=q.type==='scale'||q.type==='desc';
  const spread=q.type==='nps'||(q.type==='scale'&&q.max-q.min>=6);
  const ends=(q.minLabel||q.maxLabel)&&<div className="ends"><span>{q.minLabel}</span><span>{q.maxLabel}</span></div>;
  const body=(v,on,name,label)=>q.type==='desc'
    ? <Chips options={q.options.map(o=>o.label)} tt={q.tt} value={v} onChange={on} name={name} disabled={readOnly}/>
    : <Dots q={q} value={v} onChange={on} name={name} label={label} disabled={readOnly} wide={box&&!spread}/>;
  if(rated&&q.perItem)return <>
    {q.help&&<div className="qf2-sub"><small>{q.help}</small></div>}
    {items.map((it0,i)=>{const it=itemName(it0);return <fieldset key={it0} data-k={q.id+':'+i} className={(miss.has(q.id+':'+i)?'miss ':'')+(spread||q.type==='desc'?'stack':'')}><div className="q">{it}</div>{body(value[i],v=>set(i,v),q.id+i,it)}{spread&&ends}</fieldset>})}</>;
  const label=solo||compact&&!readOnly?null:<div className="q">{q.title}{q.help&&<small>{q.help}</small>}</div>;
  const blk=box&&rated&&!spread&&q.type==='scale';
  const cls=(miss.has(q.id)?'miss ':'')+(blk?'blk ':(spread||q.type!=='scale')?'stack ':'')+(q.type==='nps'?'nps ':'');
  let ctl;
  if(rated)ctl=<>{body(value,onChange,q.id,q.title)}{(spread||box)&&ends}</>;
  else if(q.type==='nps')ctl=<><Dots q={q} value={value} onChange={onChange} name={q.id} label={q.title} locked={readOnly}/><div className="ends"><span>{q.minLabel||'Tidak mungkin'}</span><span>{q.maxLabel||'Sangat mungkin'}</span></div></>;
  else if(q.type==='choice'){
    if(q.mode==='dropdown')ctl=readOnly?<div className="qf2-static-input" title={value||q.title}>{value||'Belum diisi'}</div>:<select aria-label={q.title} value={value} onChange={e=>onChange?.(e.target.value)}><option value="">{compact?q.title:'Pilih…'}</option>{q.options.map(o=><option key={o}>{o}</option>)}</select>;
    else ctl=<Chips options={q.options} multi={q.mode==='multi'} max={q.max} value={value} onChange={onChange} name={q.id} disabled={readOnly}/>;
  }else if(q.type==='long')ctl=readOnly?<div className="qf2-static-input qf2-static-long">{value||'—'}</div>:<textarea aria-label={q.title} maxLength={2000} value={value} onChange={e=>onChange?.(e.target.value)}/>;
  else if(!readOnly&&isContact(q))ctl=<ContactInput q={q} value={value} onChange={onChange} compact={compact}/>;
  else ctl=readOnly?<div className="qf2-static-input" title={value||q.title}>{value||'Belum diisi'}</div>:<input className="x" aria-label={q.title} placeholder={compact?q.title:undefined} maxLength={100} value={value} onChange={e=>onChange?.(e.target.value)}/>;
  return <fieldset data-k={q.id} className={cls}>{label}{q.type==='choice'&&q.mode==='multi'&&!solo&&<small className="hint">Pilih maksimal {q.max}</small>}{ctl}</fieldset>;
}
// Cincin luar mengikuti warna nilai kepuasan: 5 emas, 4 hijau, 3 orange, 2 kuning, 1 merah.
const RING_METALS={
  5:['#fff1c2','#c08a14','#f0d27a','#8a5f0a'],
  4:['#5fbf82','#15803d','#3fa766','#0b5226'],
  3:['#fbe6d6','#d2691e','#efbf98','#994a12'],
  2:['#fef9e0','#eab308','#fef08a','#a16207'],
  1:['#f8dada','#b91c1c','#e9a3a3','#7f1d1d'],
  0:['#eef3f1','#8fa9a3','#dfe8e5','#76928b'],
};
function metalFor(score){return score==null?0:Math.max(1,Math.min(5,Math.round(score)));}
function Gasket({done,total,score}){
  const n=Math.max(total,1),a=43,z=80,st=(z-a)/n,metal=metalFor(score),[c0,c1,c2,c3]=RING_METALS[metal],gid='qfmt-'+metal;
  return <svg className="qf2-ring" viewBox="0 0 220 220" role="img" aria-label={'Terisi '+done+' dari '+total}><defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c0}/><stop offset=".45" stopColor={c1}/><stop offset=".7" stopColor={c2}/><stop offset="1" stopColor={c3}/></linearGradient></defs>
    <circle cx="110" cy="110" r="94" fill="none" stroke={`url(#${gid})`} strokeWidth="20" style={{transition:'stroke .5s'}}/><circle cx="110" cy="110" r="84" fill="#123532"/>
    {Array.from({length:n},(_,i)=><circle key={i} cx="110" cy="110" r={(a+st*(i+.5)).toFixed(2)} fill="none" strokeWidth={(st*.68).toFixed(2)} stroke={i<done?(i%2?'#dcc79e':'#f0e4c8'):'#2b5a55'} style={{transition:'stroke .5s'}}/>)}
    <circle cx="110" cy="110" r="39" fill="#17413e" stroke={`url(#${gid})`} strokeWidth="7" style={{transition:'stroke .5s'}}/><text x="110" y="117" textAnchor="middle" fill="#fff" fontFamily="Marcellus,Georgia,serif" fontSize="21">{done}/{total}</text></svg>;
}
export function AnswerForm({form,onSubmit,onCancel,preview,readOnly,customerView=false}) {
  const {questions,items}=form;
  const [a,set]=useState(()=>({...initialAnswers(questions,items),...(readOnly&&form.answers?toMap(form.answers):{})}));
  const [busy,working]=useState(false),[error,fail]=useState(''),[miss,setMiss]=useState(()=>new Set());
  const real=questions.filter(q=>q.type!=='section');
  const low=real.some(q=>(q.type==='scale'||q.type==='desc')&&ratings(q,a[q.id],items).some(r=>r.score!==null&&r.score<=LOW));
  const need=q=>q.required||(q.type==='long'&&q.requiredIfLow&&low);
  const units=real.filter(need).flatMap(q=>(q.perItem&&(q.type==='scale'||q.type==='desc'))?items.map((_,i)=>({k:q.id+':'+i,ok:filled(a[q.id]?.[i])})):[{k:q.id,ok:filled(a[q.id])}]);
  const done=units.filter(u=>u.ok).length;
  const ratedScores=real.filter(q=>(q.type==='scale'||q.type==='desc')&&!q.csi&&!q.perItem).flatMap(q=>ratings(q,a[q.id],items).map(x=>x.score)).filter(x=>x!=null);
  const ringScore=ratedScores.length?ratedScores.reduce((x,y)=>x+y,0)/ratedScores.length*5:null;
  const change=(id,v)=>{set(prev=>({...prev,[id]:v}));setMiss(m=>{if(!m.size)return m;const n=new Set([...m].filter(k=>k.split(':')[0]!==id));return n})};
  const groups=[];
  for(const q of questions){if(q.type==='section')groups.push({head:q,list:[]});else{if(!groups.length)groups.push({head:null,list:[]});groups.at(-1).list.push(q)}}
  async function submit(e){
    e.preventDefault();
    const m=units.filter(u=>!u.ok).map(u=>u.k);
    if(m.length){
      setMiss(new Set(m));
      fail('Masih ada '+m.length+' isian wajib yang belum diisi.');
      if(customerView)setTimeout(()=>document.querySelector('.qf2 fieldset.miss')?.scrollIntoView({block:'center',behavior:'smooth'}),30);
      else {
        const field=e.currentTarget.elements.namedItem(m[0].replace(':','-'));
        (field?.[0] || field)?.focus?.();
      }
      return;
    }
    fail('');if(preview)return;
    working(true);try{const ready=customerView?{...a,...Object.fromEntries(real.filter(isContact).map(q=>[q.id,completeContact(a[q.id])]))}:a;await onSubmit({v:2,a:ready})}catch(err){fail(err.message)}finally{working(false)}
  }
  if (!customerView) {
    const paper = <PaperForm form={form} values={a} change={readOnly ? undefined : change}/>;
    return <div className="sk-paperwrap">{readOnly ? paper : <form className="sk-paper-entry" onSubmit={submit}>
      {paper}
      <div className="sk-actions"><span role="alert">{error}</span>{onCancel && <button type="button" onClick={onCancel}>Kembali</button>}
        <button className="sk-btn-primary" disabled={busy}>{busy ? 'Mengirim…' : 'Kirim jawaban'}</button></div>
    </form>}</div>;
  }
  return <div className="qf2">
    <aside><h1>Survei Kepuasan Pelanggan</h1><Gasket done={done} total={units.length} score={ringScore}/>
      <dl><div><dt>Untuk</dt><dd>{form.customer}</dd></div>{form.sales&&<div><dt>Dari</dt><dd>{form.sales}, AQPA Indonesia</dd></div>}<div><dt>Periode</dt><dd>{periodLabel(form.period)}</dd></div></dl>
      <p className="in">Masukan Anda kami pakai untuk memperbaiki mutu produk dan layanan.</p>
      <div className="qf2-authorized-brand">
        <img className="qf2-authorized-logo" src="/logo/authorized-gte-product.png" alt="Authorized distributor GTE Product"/>
        <span className="qf2-authorized-caption">GTE PRODUCT</span>
      </div></aside>
    <form onSubmit={submit} noValidate>
      <div className="two">{groups.map((g,i)=>{
        const box=!!g.head?.box,compact=g.list.length>1&&g.list.every(q=>q.type==='text'||(q.type==='choice'&&q.mode==='dropdown')),solo=g.list.length===1&&['choice','long'].includes(g.list[0].type)&&!!g.head;
        const size=g.list.reduce((n,q)=>n+((q.type==='scale'||q.type==='desc')&&q.perItem?items.length:1),0);
        const cls=(box?'sum full':g.list.some(q=>q.type==='nps')?'full':'')+(size>=8&&!box?' tall':'')+(compact?' idg':'');
        return <Fragment key={g.head?.id||'x'+i}>{box&&<div className="qf2-legend" aria-label="Skala nilai kepuasan">
          <strong>Skala nilai:</strong>
          {['Sangat tidak puas','Tidak puas','Cukup','Puas','Sangat puas'].map((label,i)=><span key={label} className="qf2-legend-item"><b className="qf2-legend-score" style={{background:i===4?GOLD_FILL:RATING_COLORS[i+1]}}>{i+1}</b>{label}</span>)}
          <span className="qf2-legend-item"><b className="qf2-legend-score na">N/A</b>Tidak tahu atau belum pernah mengalami</span>
        </div>}<section className={cls}>
        {g.head&&!box&&<><h2>{g.head.title}</h2>{g.head.help&&<p className="sub">{g.head.help}</p>}</>}
        <div className="body">{g.list.map(q=><Field key={q.id} q={q} items={items} value={a[q.id]} onChange={v=>change(q.id,v)} miss={miss} box={box} compact={compact} solo={solo} readOnly={readOnly}/>)}</div>
        </section></Fragment>})}</div>
      {!readOnly&&<div className="end"><p id="err" role="alert">{error}</p>{onCancel&&<button type="button" className="back" onClick={onCancel}>Kembali</button>}<button id="go" disabled={busy}>{busy?'Mengirim…':'Kirim jawaban'}</button></div>}
    </form></div>;
}
export function PublicSurvey(){
  const [form,set]=useState(null),[msg,message]=useState('Memuat formulir…');
  const token=(()=>{const h=location.hash.slice(1);try{return decodeURIComponent(h)}catch{return h}})();
  const formId=new URLSearchParams(location.search).get('form');
  const staffEntry=!token && !!formId;
  useEffect(()=>{
    let current=true;
    async function load(){
      let survey;
      if(staffEntry){
        const link=await request('forms/'+encodeURIComponent(formId)+'/token',{});
        if(!current)return;
        if(link.token){
          window.location.replace('/survei-pelanggan#'+encodeURIComponent(link.token));
          return;
        }
        const data=await request('master');
        if(!current)return;
        survey=data.forms?.find(f=>f.id===formId);
        if(!survey)throw new Error('Form ini tidak ditemukan di daftar survei Anda.');
      }else{
        survey=await request('public',{token});
      }
      if(!current)return;
      if(Array.isArray(survey?.questions))set(survey);
      else message('Form survei tidak tersedia.');
    }
    load().catch(e=>{if(current)message(e.message)});
    return ()=>{current=false};
  },[staffEntry,formId,token]);
  async function submit(answers){
    if(staffEntry)await request('forms/'+encodeURIComponent(formId)+'/manual',{answers});
    else await request('public',{token,answers});
    set(null);
    message('Terima kasih. Jawaban Anda sudah tersimpan.');
    setDone(true);
  }
  const [done,setDone]=useState(false);
  return <main className="sk sk-public">{form?<AnswerForm form={form} customerView={!staffEntry} onSubmit={submit}/>:<section className="sk-panel sk-msg"><h1>Survei Kepuasan Pelanggan</h1><p>{msg}</p>{done&&<p className="sk-one-time-note">Tautan ini hanya dapat digunakan untuk satu jawaban. Minta tautan baru kepada admin jika ada responden lain.</p>}</section>}</main>;
}
