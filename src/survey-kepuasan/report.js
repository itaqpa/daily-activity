import { toMap, csi, npsValue, ratings, isRated, LOW, itemName } from './scoring';
const avg=values=>{values=values.filter(x=>x!=null);return values.length?values.reduce((sum,x)=>sum+x,0)/values.length:null};
const f1=(v,d=1)=>v==null?'–':v.toLocaleString('id-ID',{minimumFractionDigits:d,maximumFractionDigits:d});
const meanCsi=rows=>avg(rows.map(csi));
// Rekomendasi = rata-rata skor 0–10 dari customer, bukan indeks NPS.
const rec10=rows=>{const v=rows.map(npsValue).filter(x=>x!==null);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null};
// Rincian rekomendasi per skor 10 sampai 1. Skor 0 hanya muncul bila ada yang memilihnya.
export const recScores=recs=>[10,9,8,7,6,5,4,3,2,1,0].map(s=>({s,cat:s>=9?'Promotor':s>=7?'Pasif':'Detraktor',list:recs.filter(x=>Math.round(x.rec)===s)})).filter(x=>x.s>0||x.list.length);
const per10=n=>n==null?'–':f1(n)+'/10';
export const NOTE='CSI = rata-rata nilai pertanyaan CSI ÷ nilai maksimum × 100%. Rekomendasi = rata-rata skor 0–10 dari semua jawaban. Jawaban N/A tidak dihitung.';
const bucket=()=>new Map();
const add=(m,k,v)=>{if(v==null)return;const g=m.get(k)||[];g.push(v);m.set(k,g)};
const rows=m=>[...m].map(([name,v])=>({name,v:avg(v),n:v.length}));
// Customer dengan beberapa sales dihitung terpisah per sales (by_sales disiapkan server).
export const splitSales=f=>f.by_sales?.length?f.by_sales.map(s=>({...f,...s,split:true})):[f];
// Analisis laporan: nilai produk/aspek dinormalkan ke skala 5.
export function analyze(forms,previous=[]){
  const done=forms.filter(f=>f.answers),prod=bucket(),asp=bucket(),tot=[],pv=[],av=[],fak=new Map(),tl=[],det=[],who={prod:new Map,asp:new Map,fak:new Map,tot:new Map};
  const mark=(k,name,item)=>{const m=who[k];if(!m.has(name))m.set(name,[]);m.get(name).push(item)};
  for(const f of done){
    const map=toMap(f.answers),qs=(f.questions||[]).filter(q=>q.type!=='section'),low=[],words=[];
    // Identitas pengisi untuk modal rincian.
    const person={customer:f.customer,sales:f.sales,period:f.period,by:map.name||'',role:map.role||'',contact:map.contact||'',at:f.submitted_at};
    for(const q of qs){
      const v=map[q.id];
      if(isRated(q)){
        ratings(q,v,f.items).forEach((r,i)=>{
          if(r.raw==='TT'||r.score==null)return;
          const val=r.score*5;
          if(q.perItem&&q.csi){pv.push(val);add(prod,itemName(f.items[i])??q.title,val);mark('prod',itemName(f.items[i])??q.title,{...person,ans:String(r.raw)})}else if(q.csi){av.push(val);add(asp,q.title,val);mark('asp',q.title,{...person,ans:String(r.raw)})}else{tot.push(val);mark('tot',Math.max(1,Math.round(val)),{...person,ans:String(r.raw)})}
          if(r.score<=LOW)low.push((q.perItem?itemName(f.items[i])??q.title:q.title)+' ('+r.raw+')');
        });
      }else if(q.type==='choice'&&q.mode==='multi')for(const o of Array.isArray(v)?v:[]){fak.set(o,(fak.get(o)||0)+1);mark('fak',o,{...person,ans:'Memilih faktor ini'})}
      else if(q.type==='long'&&v)words.push(v);
    }
    const rec=npsValue(f),comment=words.join(' | ');
    if(low.length||(rec!=null&&rec<7))tl.push({customer:f.customer,sales:f.sales,low:low.join(', '),rec,comment,csi:csi(f)});
    det.push({...person,csi:csi(f),total:avg(qs.filter(q=>isRated(q)&&!q.csi&&!q.perItem).flatMap(q=>ratings(q,map[q.id],f.items).map(r=>r.score==null?null:r.score*5))),rec,comment});
  }
  tl.sort((a,b)=>(a.csi??0)-(b.csi??0));
  const r={n:done.length,sent:new Set(forms.map(f=>f.id??f)).size,cust:new Set(done.map(f=>f.customer)).size,csi:meanCsi(done),prev:previous.some(f=>f.answers)?meanCsi(previous.filter(f=>f.answers)):null,rec10:rec10(done),tot:avg(tot),pv,av,prod:rows(prod),asp:rows(asp),fak:[...fak].map(([name,n])=>({name,n})).sort((a,b)=>b.n-a.n),tl,det};
  r.sl=[...new Set(forms.map(f=>f.sales))].sort((a,b)=>String(a).localeCompare(b,'id')).map(name=>{const g=done.filter(f=>f.sales===name);return{name,sent:forms.filter(f=>f.sales===name).length,cust:new Set(g.map(f=>f.customer)).size,csi:meanCsi(g),rec10:rec10(g)}});
  const by=[...r.asp].sort((a,b)=>b.v-a.v),T=[];
  if(r.n){
    T.push(r.csi==null?'CSI belum bisa dihitung karena belum ada nilai.':'CSI '+f1(r.csi)+'%, '+(r.csi>=80?'sudah mencapai':'masih di bawah')+' target 80%.'+(r.prev!=null?' Triwulan sebelumnya '+f1(r.prev)+'%.':''));
    if(by.length>1)T.push('Aspek terbaik: '+by[0].name+' ('+f1(by[0].v)+'). Aspek terendah: '+by.at(-1).name+' ('+f1(by.at(-1).v)+').');
    T.push(tl.length?tl.length+' jawaban perlu ditindaklanjuti karena ada nilai rendah atau rekomendasi 0–6.':'Tidak ada jawaban yang perlu ditindaklanjuti.');
    if(r.n<5)T.push('Jumlah jawaban masih sedikit, jadi hasilnya belum bisa mewakili semua customer.');
  }
  r.dist=[1,2,3,4,5].map(s=>tot.filter(v=>Math.max(1,Math.round(v))===s).length);
  r.who=who;
  r.sd=Object.fromEntries([...new Set(forms.map(f=>f.sales))].map(name=>[name,forms.filter(f=>f.sales===name).map(f=>({customer:f.customer,status:f.answers?'Sudah menjawab':'Belum menjawab',csi:f.answers?csi(f):null,rec:f.answers?npsValue(f):null}))]));
  r.txt=T;
  r.kpi=[['CSI (target 80%)',r.csi==null?'–':f1(r.csi)+'%'],['Rekomendasi (skala 10)',per10(r.rec10)],['Kepuasan total (skala 5)',f1(r.tot)],['Customer menjawab',r.sent?r.cust+' dari '+r.sent:''+r.cust]];
  return r;
}
export function report(forms,previous=[]){
  const r=analyze(forms,previous),pct=v=>v==null?'–':f1(v)+'%';
  return {
    'Ringkasan':[['Indikator','Nilai'],['Form dibuat',r.sent],['Jawaban',r.n],['Pelanggan merespons',r.cust],['CSI (%)',v(r.csi)],['Target CSI (%)',80],['CSI triwulan sebelumnya (%)',v(r.prev)],['Kepuasan total (skala 5)',v(r.tot)],['Rekomendasi (skala 10)',v(r.rec10)]],
    'Kesimpulan':[['Catatan'],...r.txt.map(t=>[t])],
    'Kepuasan per produk (skala 5)':[['Produk','Rata-rata','Jumlah nilai'],...r.prod.map(x=>[x.name,f1(x.v),x.n])],
    'Kepuasan per aspek (skala 5)':[['Aspek','Rata-rata','Jumlah nilai'],...r.asp.map(x=>[x.name,f1(x.v),x.n])],
    'Hasil per sales':[['Sales','Dikirim','Menjawab','CSI','Rekomendasi'],...r.sl.map(x=>[x.name,x.sent,x.cust,pct(x.csi),per10(x.rec10)])],
    'Faktor terpenting saat memilih pemasok':[['Faktor','Jumlah pemilih'],...r.fak.map(x=>[x.name,x.n])],
    'Perlu ditindaklanjuti':[['Customer','Sales','Nilai rendah','Rekomendasi','Komentar'],...r.tl.map(x=>[x.customer,x.sales,x.low||'–',x.rec??'–',x.comment||'–'])],
    'Daftar jawaban':[['Customer','Sales','CSI','Total','Rekomendasi','Komentar'],...r.det.map(x=>[x.customer,x.sales,pct(x.csi),f1(x.total),x.rec??'–',x.comment||'–'])]
  };
  function v(x){return x==null?'–':Number(x.toFixed(1))}
}
export async function downloadReport(type, title, sections, meta){
  if(type==='Excel'){
    const x=await import('xlsx');const book=x.utils.book_new();
    // Excel: nama sheet maksimal 31 karakter, tanpa []:*?/\ dan harus unik
    const used=new Set();
    Object.entries(sections).forEach(([k,v])=>{
      let name=String(k).replace(/[\[\]:*?\/\\]/g,' ').replace(/\s+/g,' ').trim().slice(0,31)||'Sheet';
      for(let n=2;used.has(name.toLowerCase());n++)name=(String(k).slice(0,31-String(n).length-3)+' ('+n+')').slice(0,31);
      used.add(name.toLowerCase());
      x.utils.book_append_sheet(book,x.utils.aoa_to_sheet(v),name);
    });
    x.writeFile(book,title+'.xlsx');return;
  }
  if(type==='PDF'){
    const {jsPDF}=await import('jspdf');const {autoTable}=await import('jspdf-autotable');
    const doc=new jsPDF({unit:'pt',format:'a4'}),W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight(),M=40;
    const G=[23,65,62],T=[42,122,112],GOLD=[220,199,158],INK=[15,23,42],MUT=[100,116,139],LINE=[226,232,240],RED=[220,38,38];
    const info=meta||{};
    const band=()=>{doc.setFillColor(...G);doc.rect(0,0,W,96,'F');doc.setFillColor(...GOLD);doc.rect(0,96,W,3,'F')};
    band();
    doc.setTextColor(...GOLD);doc.setFont('helvetica','bold');doc.setFontSize(8.5);doc.text('SURVEY KEPUASAN PELANGGAN  ·  AQPA INDONESIA',M,34);
    doc.setTextColor(255,255,255);doc.setFontSize(22);doc.text('Laporan Kepuasan Pelanggan',M,60);
    doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(210,225,222);
    doc.text([info.period||title,info.filters].filter(Boolean).join('   ·   '),M,80,{maxWidth:W-2*M});
    doc.setFontSize(8);doc.text('Dicetak '+new Date().toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'}),W-M,34,{align:'right'});
    let y=122;
    const kpi=info.kpi||[];
    if(kpi.length){
      const gap=10,w=(W-2*M-gap*(kpi.length-1))/kpi.length;
      kpi.forEach(([label,value],i)=>{
        const x=M+i*(w+gap),main=i===0;
        doc.setFillColor(...(main?G:[248,250,252]));doc.setDrawColor(...(main?G:LINE));doc.roundedRect(x,y,w,64,8,8,'FD');
        doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(...(main?GOLD:MUT));doc.text(String(label),x+12,y+18,{maxWidth:w-20});
        doc.setFont('helvetica','bold');doc.setFontSize(20);doc.setTextColor(...(main?[255,255,255]:INK));doc.text(String(value),x+12,y+46);
      });
      y+=64+22;
    }
    const need=h=>{if(y+h>H-56){doc.addPage();y=M}};
    const heading=t=>{need(60);doc.setFillColor(...T);doc.roundedRect(M,y-10,3.5,14,1.5,1.5,'F');doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(...INK);doc.text(t,M+11,y+1);y+=12};
    const barSection=t=>/skala 5/.test(t);
    for(const [k,[head,...body]] of Object.entries(sections)){
      if(k==='Ringkasan')continue;
      if(!body.length)continue;
      heading(k);
      if(k==='Kesimpulan'){
        doc.setFont('helvetica','normal');doc.setFontSize(9.5);
        for(const [t] of body){
          const lines=doc.splitTextToSize(String(t),W-2*M-24);need(lines.length*13+10);
          doc.setFillColor(...T);doc.circle(M+5,y+5,2.2,'F');doc.setTextColor(...INK);doc.text(lines,M+16,y+8);y+=lines.length*13+7;
        }
        y+=12;continue;
      }
      const bars=barSection(k),num=head.map((h,i)=>/^(Rata-rata|Jumlah|Dikirim|Menjawab|CSI|NPS|Total|Rekomendasi|Nilai rendah)/.test(h)?i:-1).filter(i=>i>=0);
      const cs={};head.forEach((_,i)=>{if(num.includes(i))cs[i]={halign:'center',cellWidth:bars&&i===1?120:undefined}});
      autoTable(doc,{startY:y,head:[head],body:body.map(r=>r.map(c=>String(c??'–'))),theme:'plain',margin:{left:M,right:M,bottom:56},
        styles:{font:'helvetica',fontSize:8.5,cellPadding:{top:5,bottom:5,left:7,right:7},textColor:INK,lineColor:LINE,lineWidth:{bottom:0.5},overflow:'linebreak',valign:'middle'},
        headStyles:{fillColor:G,textColor:[255,255,255],fontStyle:'bold',lineWidth:0},
        alternateRowStyles:{fillColor:[246,249,248]},columnStyles:cs,
        didParseCell:d=>{if(d.section==='head'&&num.includes(d.column.index)&&!(bars&&d.column.index===1))d.cell.styles.halign='center';if(d.section==='body'&&bars&&d.column.index===1){d.cell.text=[d.cell.text[0]]}
          if(d.section==='body'&&bars&&d.column.index===1){const v=parseFloat(String(d.cell.raw).replace(',','.'));if(v<4)d.cell.styles.textColor=RED;d.cell.styles.fontStyle='bold';d.cell.styles.halign='left'}},
        didDrawCell:d=>{if(bars&&d.section==='body'&&d.column.index===1){const v=parseFloat(String(d.cell.raw).replace(',','.'));if(!isNaN(v)){const x=d.cell.x+34,w=d.cell.width-44,yy=d.cell.y+d.cell.height/2-2;doc.setFillColor(...LINE);doc.roundedRect(x,yy,w,4,2,2,'F');doc.setFillColor(...(v<4?RED:T));doc.roundedRect(x,yy,Math.max(3,w*Math.min(v,5)/5),4,2,2,'F')}}}
      });
      y=doc.lastAutoTable.finalY+22;
    }
    need(60);doc.setFont('helvetica','italic');doc.setFontSize(8);doc.setTextColor(...MUT);doc.text(doc.splitTextToSize(info.note||'',W-2*M),M,y);
    const n=doc.getNumberOfPages();
    for(let i=1;i<=n;i++){doc.setPage(i);doc.setDrawColor(...LINE);doc.line(M,H-36,W-M,H-36);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(...MUT);doc.text('AQPA Indonesia · Survey Kepuasan Pelanggan',M,H-22);doc.text('Halaman '+i+' dari '+n,W-M,H-22,{align:'right'})}
    doc.save(title+'.pdf');return;
  }
  const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const html='<html><meta charset="utf-8"><h1>'+esc(title)+'</h1>'+Object.entries(sections).map(([k,rows])=>'<h2>'+esc(k)+'</h2><table border="1">'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</table>').join('')+'</html>';
  const url=URL.createObjectURL(new Blob(['\ufeff',html],{type:'application/msword'}));const a=document.createElement('a');a.href=url;a.download=title+'.doc';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

// Ekspor PDF/Excel mengikuti isi halaman Laporan (KPI, empat kartu detail, resume, dan tabel bawah).
const tierOf=v=>v>=4.5?'Sangat Puas':v>=4?'Puas':v>=3?'Cukup':'Kurang';
export function laporanKpi(rep){
  const mean=l=>l.length?l.reduce((a,x)=>a+x.v,0)/l.length:null;
  return [['Keseluruhan (CSI)',rep.kpi[0][1]],['Nilai Kepuasan',rep.kpi[2][1]],['Nilai Layanan',f1(mean(rep.asp))],['Nilai Product',rep.prod.length?f1(mean(rep.prod)/5*100)+'%':'–'],['Nilai Rekomendasi',rep.kpi[1][1]]];
}
export function laporanSections(rep, base){
  const pct=v=>v==null?'–':f1(v)+'%';
  const avgOf=l=>l.length?l.reduce((a,x)=>a+x.v,0)/l.length:null;
  const pAvg=avgOf(rep.prod), aAvg=avgOf(rep.asp), aHi=rep.asp.filter(x=>x.v>=4).length;
  const dN=rep.dist.reduce((a,b)=>a+b,0);
  const recs=rep.det.filter(x=>x.rec!=null), rN=recs.length;
  const resume=[];
  if(rep.csi!=null)resume.push(['Kepuasan '+(rep.csi>=80?'sangat tinggi':rep.csi>=60?'cukup tinggi':'rendah'),'CSI '+f1(rep.csi)+'% ('+(rep.csi>=80?'mencapai':'di bawah')+' target 80%).']);
  if(rep.rec10!=null)resume.push(['Loyalitas '+(rep.rec10>=9?'sangat kuat':rep.rec10>=7?'positif':'perlu perhatian'),'Rata-rata rekomendasi '+rep.kpi[1][1]+'.']);
  if(rep.tot!=null)resume.push(['Penilaian umum '+(rep.tot>=4?'positif':rep.tot>=3?'cukup':'rendah'),'Rata-rata '+f1(rep.tot)+' dari 5. '+aHi+' dari '+rep.asp.length+' aspek mendapat skor ≥ 4.']);
  return {
    'Ringkasan':[['Indikator','Nilai'],['Keseluruhan (CSI)',rep.kpi[0][1]],['Nilai Kepuasan',rep.kpi[2][1]],['Nilai Layanan',aAvg==null?'–':f1(aAvg)],['Nilai Product',pAvg==null?'–':f1(pAvg/5*100)+'%'],['Nilai Rekomendasi (skala 10)',rep.kpi[1][1]],['Target CSI','80%'],['Jawaban',rep.n],['Customer menjawab',rep.cust]],
    'Kepuasan Terhadap Aqpa':[['Skor','Kategori','Jumlah','Persentase'],...[5,4,3,2,1].map(s=>[s,tierOf(s),rep.dist[s-1],pct(rep.dist[s-1]/(dN||1)*100)])],
    'Kepuasan Terhadap Layanan':[['Aspek (urutan form)','Rata-rata','Jumlah nilai','Kategori'],...rep.asp.map(x=>[x.name,f1(x.v),x.n,tierOf(x.v)])],
    'Kepuasan Terhadap Product':[['Produk','Rata-rata','Jumlah nilai','Kategori'],...[...rep.prod].sort((a,b)=>b.v-a.v).map(x=>[x.name,f1(x.v),x.n,tierOf(x.v)])],
    'Rekomendasi Aqpa':[['Skor','Kategori','Jumlah','Persentase'],...recScores(recs).map(x=>[x.s,x.cat,x.list.length,pct(x.list.length/(rN||1)*100)])],
    'Pemilihan Pemasok':[['Faktor','Jumlah','Persentase'],...rep.fak.map(x=>[x.name,x.n,pct(x.n/(rN||1)*100)])],
    'Resume hasil survey':[['Ringkasan','Keterangan'],...resume],
    'Hasil per sales':base['Hasil per sales'],
    'Perlu ditindaklanjuti':base['Perlu ditindaklanjuti'],
    'Daftar jawaban':base['Daftar jawaban'],
  };
}
