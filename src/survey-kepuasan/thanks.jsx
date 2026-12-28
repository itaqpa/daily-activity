import { useEffect,useRef,useState } from 'react';
import { Check, Copy, Download, Image as ImageIcon } from 'lucide-react';
import { toMap, ratings, isRated, periodLabel } from './scoring';

// Isi kartu per tingkat nilai; nilai rata-rata dibulatkan ke 1–5.
const CARDS={
  5:['Sangat puas','Terima kasih atas kepercayaan Anda','Kami sangat senang mengetahui bahwa produk dan layanan kami memuaskan Anda. Penilaian Anda menjadi penyemangat bagi seluruh tim kami untuk terus menjaga mutu terbaik.\n\nSemoga kerja sama yang baik ini terus berlanjut.'],
  4:['Puas','Terima kasih atas penilaian baik Anda','Kami senang produk dan layanan kami dapat memenuhi kebutuhan Anda. Masukan Anda membantu kami menyempurnakan hal-hal yang masih bisa ditingkatkan.\n\nKami berharap dapat terus melayani Anda dengan lebih baik.'],
  3:['Cukup','Terima kasih atas masukan Anda','Kami menghargai penilaian jujur yang Anda berikan. Kami menyadari masih ada hal yang perlu kami perbaiki, dan masukan Anda menjadi perhatian kami.\n\nKami berharap dapat memberikan pengalaman yang lebih baik pada kerja sama berikutnya.'],
  2:['Kurang puas','Terima kasih, masukan Anda sangat berarti','Kami mohon maaf karena produk dan layanan kami belum sesuai dengan harapan Anda. Masukan Anda menjadi dasar bagi kami untuk melakukan perbaikan.\n\nKami berharap diberi kesempatan untuk melayani Anda dengan lebih baik.'],
  1:['Tidak puas','Mohon maaf atas pengalaman Anda','Kami mohon maaf yang sebesar-besarnya atas pengalaman yang mengecewakan. Terima kasih telah menyampaikannya secara terbuka. Penilaian Anda menjadi perhatian serius bagi kami.\n\nKami berharap diberi kesempatan untuk memperbaikinya.'],
};
const NEUTRAL=['Belum ada nilai','Terima kasih atas partisipasi Anda','Terima kasih telah meluangkan waktu untuk mengisi survei kepuasan pelanggan kami. Masukan Anda sangat berarti bagi peningkatan mutu produk dan layanan kami.'];
// Rata-rata semua jawaban bernilai (skala 5), di luar skor rekomendasi 0–10.
function averageScore(f){
  const map=toMap(f.answers),v=(f.questions||[]).filter(isRated).flatMap(q=>ratings(q,map[q.id],f.items).map(r=>r.score)).filter(x=>x!=null);
  return v.length?v.reduce((a,b)=>a+b,0)/v.length*5:null;
}
const W=1080,H=1350,M=110,FONT='"Plus Jakarta Sans",Arial,sans-serif';
let logo;
const loadLogo=()=>logo||=new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>{logo=null;ok(null)};i.src='/logo/driver-apps-icon.png'});
function wrap(c,text,width){
  return text.split('\n').flatMap(p=>{const out=[];let line='';for(const w of p.split(' ')){const next=line?line+' '+w:w;if(line&&c.measureText(next).width>width){out.push(line);line=w}else line=next}return [...out,line]});
}
async function draw(canvas,{customer,period,title,body},alive){
  const [img]=await Promise.all([loadLogo(),...[500,700,800].map(w=>document.fonts.load(w+' 40px "Plus Jakarta Sans"').catch(()=>{}))]);
  if(!alive())return;
  const c=canvas.getContext('2d'),text=(s,x,y,size,weight,color)=>{c.font=weight+' '+size+'px '+FONT;c.fillStyle=color;c.fillText(s,x,y)};
  // Perkecil huruf sampai seluruh teks muat di antara kop dan tanda tangan.
  let k=1,lines;
  for(;;){
    c.font='800 '+62*k+'px '+FONT;const t=wrap(c,title,W-2*M);
    c.font='700 '+36*k+'px '+FONT;const n=wrap(c,customer,W-2*M);
    c.font='500 '+33*k+'px '+FONT;const b=wrap(c,body,W-2*M);
    lines={t,n,b};
    if(k<=.5||(t.length*76+n.length*46+b.length*52+180)*k<=H-300-230)break;
    k-=.05;
  }
  const bg=c.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#ffffff');bg.addColorStop(1,'#eceaff');c.fillStyle=bg;c.fillRect(0,0,W,H);
  const top=c.createLinearGradient(0,0,W,0);top.addColorStop(0,'#5b4bea');top.addColorStop(1,'#4338ca');c.fillStyle=top;c.fillRect(0,0,W,220);
  c.fillStyle='#fff';c.beginPath();c.arc(M+60,110,62,0,7);c.fill();if(img)c.drawImage(img,M+4,54,112,112);
  text('AQPA Indonesia',M+150,106,42,800,'#fff');text('Survei Kepuasan Pelanggan',M+150,150,27,500,'#e0e7ff');
  let y=220+100*k;
  for(const l of lines.t){y+=50*k;text(l,M,y,62*k,800,'#312e81');y+=26*k}
  y+=62*k;text('Kepada Yth.',M,y,29*k,500,'#64748b');y+=48*k;
  for(const l of lines.n){text(l,M,y,36*k,700,'#0f172a');y+=46*k}
  y+=24*k;
  for(const l of lines.b){text(l,M,y,33*k,500,'#334155');y+=52*k}
  c.fillStyle='#c7c2f7';c.fillRect(M,H-196,W-2*M,2);
  text('Salam hangat,',M,H-140,29,500,'#64748b');text('AQPA Indonesia',M,H-94,36,700,'#312e81');
  c.textAlign='right';text(period,W-M,H-94,27,500,'#64748b');c.textAlign='left';
}
export function ThanksCard({form,onClose}){
  const score=averageScore(form),[level,title0,body0]=score==null?NEUTRAL:CARDS[Math.min(5,Math.max(1,Math.round(score)))];
  const [title,setTitle]=useState(title0),[body,setBody]=useState(body0),[msg,setMsg]=useState(''),ref=useRef(null);
  const period=periodLabel(form.period),customer=form.customer;
  useEffect(()=>{let live=true;draw(ref.current,{customer,period,title,body},()=>live);return()=>{live=false}},[customer,period,title,body]);
  const blob=()=>new Promise((ok,no)=>ref.current.toBlob(b=>b?ok(b):no(new Error('Gambar gagal dibuat')),'image/png'));
  const save=async()=>{const url=URL.createObjectURL(await blob()),a=document.createElement('a');a.href=url;a.download='Kartu ucapan '+customer.replace(/[\\/:*?"<>|]/g,' ')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  const copyImage=async()=>{try{await navigator.clipboard.write([new ClipboardItem({'image/png':blob()})]);setMsg('gambar')}catch{setMsg('Browser ini tidak bisa menyalin gambar. Pakai Unduh gambar.')}};
  const copyText=async()=>{try{await navigator.clipboard.writeText('Kepada Yth.\n'+customer+'\n\n'+title+'\n\n'+body+'\n\nSalam hangat,\nAQPA Indonesia');setMsg('teks')}catch{setMsg('Browser ini tidak bisa menyalin teks. Blok teksnya, lalu tekan Ctrl+C.')}};
  const edit=set=>e=>{set(e.target.value);setMsg('')};
  return <div className="sk-modal" role="dialog" aria-modal="true" aria-label="Kartu ucapan" onClick={onClose}><div className="sk-modal-box sk-thx" onClick={e=>e.stopPropagation()}>
    <div className="sk-modal-bar"><b>Kartu ucapan</b><button type="button" onClick={onClose}>Tutup</button></div>
    <div className="sk-thx-body"><canvas ref={ref} width={W} height={H} role="img" aria-label={'Kartu ucapan untuk '+customer}/>
      <div className="sk-thx-side">
        <div className="sk-thx-score"><strong>{score==null?'–':score.toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1})}</strong><span><b>{level}</b>Rata-rata nilai customer ini, skala 5. Nilainya tidak tampil di kartu.</span></div>
        <label>Judul<input value={title} onChange={edit(setTitle)}/></label>
        <label>Isi ucapan<textarea rows={9} value={body} onChange={edit(setBody)}/></label>
        <div className="sk-thx-btn"><button type="button" className="sk-btn-primary" onClick={copyImage}>{msg==='gambar'?<><Check size={15}/> Tersalin</>:<><ImageIcon size={15}/> Salin gambar</>}</button>
          <button type="button" onClick={copyText}>{msg==='teks'?<><Check size={15}/> Tersalin</>:<><Copy size={15}/> Salin teks</>}</button>
          <button type="button" onClick={save}><Download size={15}/> Unduh gambar</button></div>
        <p role="status">{msg==='gambar'||msg==='teks'?'Tempel (Ctrl+V) di WhatsApp atau email.':msg}</p>
      </div></div>
  </div></div>;
}
