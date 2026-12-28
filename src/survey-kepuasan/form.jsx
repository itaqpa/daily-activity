import { useEffect, useState } from 'react';
import { apiUrl } from '../api';
import { ratings, LOW, periodLabel, itemName, toMap } from './scoring';
import { PaperForm } from './paper';
import './survey.css';

export async function request(path, body) {
  const res=await fetch(apiUrl('survey-kepuasan/'+path),body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await res.json().catch(()=>null);
  if(!res.ok)throw new Error(result?.error || ({401:'Sesi berakhir. Masuk kembali melalui portal.',403:'Akun ini tidak memiliki akses.',410:'Tautan sudah digunakan atau kedaluwarsa.'}[res.status]) || 'Layanan survei belum tersedia ('+res.status+').');
  return result;
}
const blank=(q,items)=>q.type==='choice'&&q.mode==='multi'?[]:(q.type==='scale'||q.type==='desc')&&q.perItem?items.map(()=> ''):'';
export function initialAnswers(questions,items){return Object.fromEntries(questions.filter(q=>q.type!=='section').map(q=>[q.id,blank(q,items)]))}
const filled=v=>Array.isArray(v)?v.length>0&&v.every(x=>x!==''):v!==''&&v!=null;
const tone=(q,v)=>{
  if(q.type==='nps')return v<7?'#bf6444':v<9?'#b08a3e':'#2a7a70';
  const r=Number(v)/q.max;return r<=.41?'#bf6444':r<=.61?'#b08a3e':'#2a7a70';
};
function Dots({q,value,onChange,name,label}){
  const vals=q.type==='nps'?Array.from({length:11},(_,i)=>String(i)):Array.from({length:q.max-q.min+1},(_,i)=>String(q.min+i));
  if(q.tt)vals.push('TT');
  const num=value!==''&&value!=='TT'?Number(value):null;
  return <div className="p" role="radiogroup" aria-label={label} style={{'--c':num!=null?tone(q,num):'#2a7a70'}}>{vals.map((v,i)=>{
    const on=value===v,fill=num!=null&&v!=='TT'&&Number(v)<=num;
    const title=i===0?q.minLabel:v===String(q.max)||(q.type==='nps'&&v==='10')?q.maxLabel:undefined;
    return <label key={v} title={title||undefined} className={(v==='TT'?'tt':'')+(fill?' f':'')+(on?' s':'')}><input type="radio" name={name} checked={on} onChange={()=>onChange(v)}/><b>{v}</b></label>})}</div>;
}
function Chips({options,value,onChange,multi,max,name,tt}){
  const list=[...options,...(tt?['TT']:[])];
  return <div className="chips">{list.map(o=>{const on=multi?value.includes(o):value===o;
    return <label key={o}><input type={multi?'checkbox':'radio'} name={name} checked={on} disabled={multi&&!on&&value.length>=max} onChange={e=>onChange(multi?(e.target.checked?[...value,o]:value.filter(x=>x!==o)):o)}/><span>{o==='TT'?'TT · Tidak tahu':o}</span></label>})}</div>;
}
function Field({q,items,value,onChange,miss,box,compact,solo}){
  const set=(i,v)=>onChange(value.map((x,j)=>j===i?v:x));
  const rated=q.type==='scale'||q.type==='desc';
  const spread=q.type==='nps'||(q.type==='scale'&&q.max-q.min>=6);
  const dots=q.type==='scale'?q.max-q.min+1+(q.tt?1:0):0;
  const ends=(q.minLabel||q.maxLabel)&&<div className="ends" style={box&&!spread&&dots?{width:dots*31+'px'}:undefined}><span>{q.minLabel}</span><span>{q.maxLabel}</span></div>;
  const body=(v,on,name,label)=>q.type==='desc'
    ? <Chips options={q.options.map(o=>o.label)} tt={q.tt} value={v} onChange={on} name={name}/>
    : <Dots q={q} value={v} onChange={on} name={name} label={label}/>;
  if(rated&&q.perItem)return <>
    {q.help&&<div className="qf2-sub"><small>{q.help}</small></div>}
    {items.map((it0,i)=>{const it=itemName(it0);return <fieldset key={it0} data-k={q.id+':'+i} className={(miss.has(q.id+':'+i)?'miss ':'')+(spread||q.type==='desc'?'stack':'')}><div className="q">{it}</div>{body(value[i],v=>set(i,v),q.id+i,it)}{spread&&ends}</fieldset>})}</>;
  const label=compact||solo?null:<div className="q">{q.title}{q.help&&<small>{q.help}</small>}</div>;
  const blk=box&&rated&&!spread&&q.type==='scale';
  const cls=(miss.has(q.id)?'miss ':'')+(blk?'blk ':(spread||q.type!=='scale')?'stack ':'')+(q.type==='nps'?'nps ':'');
  let ctl;
  if(rated)ctl=<>{body(value,onChange,q.id,q.title)}{(spread||box)&&ends}</>;
  else if(q.type==='nps')ctl=<><Dots q={q} value={value} onChange={onChange} name={q.id} label={q.title}/><div className="ends"><span>{q.minLabel||'Tidak mungkin'}</span><span>{q.maxLabel||'Sangat mungkin'}</span></div></>;
  else if(q.type==='choice'){
    if(q.mode==='dropdown')ctl=<select aria-label={q.title} value={value} onChange={e=>onChange(e.target.value)}><option value="">{compact?q.title:'Pilih…'}</option>{q.options.map(o=><option key={o}>{o}</option>)}</select>;
    else ctl=<Chips options={q.options} multi={q.mode==='multi'} max={q.max} value={value} onChange={onChange} name={q.id}/>;
  }else if(q.type==='long')ctl=<textarea aria-label={q.title} maxLength={2000} value={value} onChange={e=>onChange(e.target.value)}/>;
  else ctl=<input className="x" aria-label={q.title} placeholder={compact?q.title:undefined} maxLength={100} value={value} onChange={e=>onChange(e.target.value)}/>;
  return <fieldset data-k={q.id} className={cls}>{label}{q.type==='choice'&&q.mode==='multi'&&!solo&&<small className="hint">Pilih maksimal {q.max}</small>}{ctl}</fieldset>;
}
function Gasket({done,total}){
  const n=Math.max(total,1),a=43,z=80,st=(z-a)/n;
  return <svg className="qf2-ring" viewBox="0 0 220 220" role="img" aria-label={'Terisi '+done+' dari '+total}><defs><linearGradient id="qfmt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#eef3f1"/><stop offset=".45" stopColor="#8fa9a3"/><stop offset=".7" stopColor="#dfe8e5"/><stop offset="1" stopColor="#76928b"/></linearGradient></defs>
    <circle cx="110" cy="110" r="94" fill="none" stroke="url(#qfmt)" strokeWidth="20"/><circle cx="110" cy="110" r="84" fill="#123532"/>
    {Array.from({length:n},(_,i)=><circle key={i} cx="110" cy="110" r={(a+st*(i+.5)).toFixed(2)} fill="none" strokeWidth={(st*.68).toFixed(2)} stroke={i<done?(i%2?'#dcc79e':'#f0e4c8'):'#2b5a55'} style={{transition:'stroke .5s'}}/>)}
    <circle cx="110" cy="110" r="39" fill="#17413e" stroke="url(#qfmt)" strokeWidth="7"/><text x="110" y="117" textAnchor="middle" fill="#fff" fontFamily="Marcellus,Georgia,serif" fontSize="21">{done}/{total}</text></svg>;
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
    working(true);try{await onSubmit({v:2,a})}catch(err){fail(err.message)}finally{working(false)}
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
    <aside><h1>Survei Kepuasan Pelanggan</h1><Gasket done={done} total={units.length}/>
      <dl><div><dt>Untuk</dt><dd>{form.customer}</dd></div>{form.sales&&<div><dt>Dari</dt><dd>{form.sales}, AQPA Indonesia</dd></div>}<div><dt>Periode</dt><dd>{periodLabel(form.period)}</dd></div></dl>
      <p className="in">Masukan Anda kami pakai untuk memperbaiki mutu produk dan layanan.</p>
      <p className="lg">Pilih nilai pada jalur titik. TT berarti tidak tahu atau belum pernah mengalami.</p></aside>
    <form onSubmit={submit} noValidate>
      <div className="two">{groups.map((g,i)=>{
        const box=!!g.head?.box,compact=g.list.length>1&&g.list.every(q=>q.type==='text'||(q.type==='choice'&&q.mode==='dropdown')),solo=g.list.length===1&&['choice','long'].includes(g.list[0].type)&&!!g.head;
        const size=g.list.reduce((n,q)=>n+((q.type==='scale'||q.type==='desc')&&q.perItem?items.length:1),0);
        const cls=(box?'sum full':g.list.some(q=>q.type==='nps')?'full':'')+(size>=8&&!box?' tall':'')+(compact?' idg':'');
        return <section key={g.head?.id||'x'+i} className={cls}>
        {g.head&&!box&&<><h2>{g.head.title}</h2>{g.head.help&&<p className="sub">{g.head.help}</p>}</>}
        <div className="body">{g.list.map(q=><Field key={q.id} q={q} items={items} value={a[q.id]} onChange={v=>change(q.id,v)} miss={miss} box={box} compact={compact} solo={solo}/>)}</div></section>})}</div>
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
  const reload=()=>{setDone(false);message('');if(staffEntry){request('forms/'+encodeURIComponent(formId)+'/input',{}).then(d=>d.form&&set(d.form)).catch(e=>message(e.message))}else{request('public',{token}).then(s=>Array.isArray(s?.questions)?set(s):message('Form survei tidak tersedia.')).catch(e=>message(e.message))}};
  return <main className="sk sk-public">{form?<AnswerForm form={form} customerView={!staffEntry} onSubmit={submit}/>:<section className="sk-panel sk-msg"><h1>Survei Kepuasan Pelanggan</h1><p>{msg}</p>{done&&<button className="sk-btn-primary" style={{marginTop:16}} onClick={reload}>Isi lagi (responden lain)</button>}</section>}</main>;
}
