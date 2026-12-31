// Kolom "WhatsApp / email": bantu lengkapi @gmail.com tanpa memaksa.
const GMAIL='gmail.com';
export const isContact=q=>q.type==='text'&&(q.id==='contact'||/e-?mail/i.test(q.title||''));
// Sisa teks yang ditampilkan sebagai bayangan. Kosong bila isinya nomor atau memakai domain lain.
export function mailGhost(value){
  const v=String(value||'').trim();
  if(/^[\d+]/.test(v)&&!v.includes('@'))return '';
  const m=/^[a-z0-9][a-z0-9._%+-]*(?:@(.*))?$/i.exec(v);
  if(!m)return '';
  if(m[1]===undefined)return '@'+GMAIL;
  return GMAIL.startsWith(m[1].toLowerCase())?GMAIL.slice(m[1].length):'';
}
export const completeContact=value=>{const v=String(value||'').trim();return v+mailGhost(v)};
