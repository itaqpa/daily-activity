import { toMap, csi, npsValue, ratings, isRated, LOW, itemName } from './scoring';
const avg=values=>{values=values.filter(x=>x!=null);return values.length?values.reduce((sum,x)=>sum+x,0)/values.length:null};
const f1=(v,d=1)=>v==null?'–':v.toLocaleString('id-ID',{minimumFractionDigits:d,maximumFractionDigits:d});
const meanCsi=rows=>avg(rows.map(csi));
const nps=rows=>{const v=rows.map(npsValue).filter(x=>x!==null);return v.length?Math.round(100*(v.filter(x=>x>8).length-v.filter(x=>x<7).length)/v.length):null};
const signed=n=>n==null?'–':(n>0?'+':'')+n;
export const NOTE='CSI = rata-rata nilai pertanyaan CSI ÷ nilai maksimum × 100%. NPS = persentase yang memberi skor rekomendasi 9–10 dikurangi persentase yang memberi skor 0–6. Jawaban TT tidak dihitung.';
const bucket=()=>new Map();
const add=(m,k,v)=>{if(v==null)return;const g=m.get(k)||[];g.push(v);m.set(k,g)};
const rows=m=>[...m].map(([name,v])=>({name,v:avg(v),n:v.length}));
// Analisis laporan: nilai produk/aspek dinormalkan ke skala 5.
export function analyze(forms,previous=[]){
  const done=forms.filter(f=>f.answers),prod=bucket(),asp=bucket(),tot=[],fak=new Map(),tl=[],det=[];
  for(const f of done){
    const map=toMap(f.answers),qs=(f.questions||[]).filter(q=>q.type!=='section'),low=[],words=[];
    for(const q of qs){
      const v=map[q.id];
      if(isRated(q)){
        ratings(q,v,f.items).forEach((r,i)=>{
          if(r.raw==='TT'||r.score==null)return;
          const val=r.score*5;
          if(q.perItem&&q.csi)add(prod,itemName(f.items[i])??q.title,val);else if(q.csi)add(asp,q.title,val);else tot.push(val);
          if(r.score<=LOW)low.push((q.perItem?itemName(f.items[i])??q.title:q.title)+' ('+r.raw+')');
        });
      }else if(q.type==='choice'&&q.mode==='multi')for(const o of Array.isArray(v)?v:[])fak.set(o,(fak.get(o)||0)+1);
      else if(q.type==='long'&&v)words.push(v);
    }
    const rec=npsValue(f),comment=words.join(' | ');
    if(low.length||(rec!=null&&rec<7))tl.push({customer:f.customer,sales:f.sales,low:low.join(', '),rec,comment,csi:csi(f)});
    det.push({customer:f.customer,sales:f.sales,csi:csi(f),total:avg(qs.filter(q=>isRated(q)&&!q.csi&&!q.perItem).flatMap(q=>ratings(q,map[q.id],f.items).map(r=>r.score==null?null:r.score*5))),rec,comment});
  }
  tl.sort((a,b)=>(a.csi??0)-(b.csi??0));
  const r={n:done.length,sent:forms.length,cust:new Set(done.map(f=>f.customer)).size,csi:meanCsi(done),prev:previous.some(f=>f.answers)?meanCsi(previous.filter(f=>f.answers)):null,nps:nps(done),tot:avg(tot),prod:rows(prod),asp:rows(asp),fak:[...fak].map(([name,n])=>({name,n})).sort((a,b)=>b.n-a.n),tl,det};
  r.sl=[...new Set(forms.map(f=>f.sales))].sort((a,b)=>String(a).localeCompare(b,'id')).map(name=>{const g=done.filter(f=>f.sales===name);return{name,sent:forms.filter(f=>f.sales===name).length,cust:new Set(g.map(f=>f.customer)).size,csi:meanCsi(g),nps:nps(g)}});
  const by=[...r.asp].sort((a,b)=>b.v-a.v),T=[];
  if(r.n){
    T.push(r.csi==null?'CSI belum bisa dihitung karena belum ada nilai.':'CSI '+f1(r.csi)+'%, '+(r.csi>=80?'sudah mencapai':'masih di bawah')+' target 80%.'+(r.prev!=null?' Triwulan sebelumnya '+f1(r.prev)+'%.':''));
    if(by.length>1)T.push('Aspek terbaik: '+by[0].name+' ('+f1(by[0].v)+'). Aspek terendah: '+by.at(-1).name+' ('+f1(by.at(-1).v)+').');
    T.push(tl.length?tl.length+' jawaban perlu ditindaklanjuti karena ada nilai rendah atau rekomendasi 0–6.':'Tidak ada jawaban yang perlu ditindaklanjuti.');
    if(r.n<5)T.push('Jumlah jawaban masih sedikit, jadi hasilnya belum bisa mewakili semua customer.');
  }
  r.txt=T;
  r.kpi=[['CSI (target 80%)',r.csi==null?'–':f1(r.csi)+'%'],['NPS',signed(r.nps)],['Kepuasan total (skala 5)',f1(r.tot)],['Customer menjawab',r.sent?r.cust+' dari '+r.sent:''+r.cust]];
  return r;
}
export function report(forms,previous=[]){
  const r=analyze(forms,previous),pct=v=>v==null?'–':f1(v)+'%';
  return {
    'Ringkasan':[['Indikator','Nilai'],['Form dibuat',r.sent],['Jawaban',r.n],['Pelanggan merespons',r.cust],['CSI (%)',v(r.csi)],['Target CSI (%)',80],['CSI triwulan sebelumnya (%)',v(r.prev)],['Kepuasan total (skala 5)',v(r.tot)],['NPS',v(r.nps)]],
    'Kesimpulan':[['Catatan'],...r.txt.map(t=>[t])],
    'Kepuasan per produk (skala 5)':[['Produk','Rata-rata','Jumlah nilai'],...r.prod.map(x=>[x.name,f1(x.v),x.n])],
    'Kepuasan per aspek (skala 5)':[['Aspek','Rata-rata','Jumlah nilai'],...r.asp.map(x=>[x.name,f1(x.v),x.n])],
    'Hasil per sales':[['Sales','Dikirim','Menjawab','CSI','NPS'],...r.sl.map(x=>[x.name,x.sent,x.cust,pct(x.csi),signed(x.nps)])],
    'Faktor terpenting saat memilih pemasok':[['Faktor','Jumlah pemilih'],...r.fak.map(x=>[x.name,x.n])],
    'Perlu ditindaklanjuti':[['Customer','Sales','Nilai rendah','Rekomendasi','Komentar'],...r.tl.map(x=>[x.customer,x.sales,x.low||'–',x.rec??'–',x.comment||'–'])],
    'Daftar jawaban':[['Customer','Sales','CSI','Total','Rekomendasi','Komentar'],...r.det.map(x=>[x.customer,x.sales,pct(x.csi),f1(x.total),x.rec??'–',x.comment||'–'])]
  };
  function v(x){return x==null?'–':Number(x.toFixed(1))}
}
export async function downloadReport(type, title, sections){
  if(type==='Excel'){
    const x=await import('xlsx');const book=x.utils.book_new();
    Object.entries(sections).forEach(([k,v])=>x.utils.book_append_sheet(book,x.utils.aoa_to_sheet(v),k));
    x.writeFile(book,title+'.xlsx');return;
  }
  if(type==='PDF'){
    const {jsPDF}=await import('jspdf');const {autoTable}=await import('jspdf-autotable');
    const doc=new jsPDF({orientation:'landscape'});doc.text(title,14,15);
    for(const [k,[head,...body]] of Object.entries(sections)){
      let y=(doc.lastAutoTable?.finalY||17)+10;if(y>170){doc.addPage();y=16}
      doc.setFontSize(12);doc.text(k,14,y);autoTable(doc,{startY:y+3,head:[head],body,styles:{fontSize:8}});
    }doc.save(title+'.pdf');return;
  }
  const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const html='<html><meta charset="utf-8"><h1>'+esc(title)+'</h1>'+Object.entries(sections).map(([k,rows])=>'<h2>'+esc(k)+'</h2><table border="1">'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</table>').join('')+'</html>';
  const url=URL.createObjectURL(new Blob(['\ufeff',html],{type:'application/msword'}));const a=document.createElement('a');a.href=url;a.download=title+'.doc';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
