import { useCallback, useEffect, useMemo, useState } from 'react';

const base = (pid) => `/api/install-project-v2/projects/${encodeURIComponent(pid)}/evidences`;
const EMPTY = [];
const MAX_SIDE = 2000;
const MAX_BYTES = 10 * 1024 * 1024;
export const EVIDENCE_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';

const errorOf = async (res) => (await res.json().catch(() => null))?.error || `Server membalas ${res.status}`;

const readDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('File tidak bisa dibaca'));
    r.readAsDataURL(blob);
  });

// Foto dari HP biasanya 4–10 MB; diperkecil dulu supaya upload dari lapangan tetap ringan
async function prepareFile(file) {
  if (file.type === 'application/pdf') {
    if (file.size > MAX_BYTES) throw new Error('ukuran PDF maksimal 10 MB');
    return file;
  }
  if (!EVIDENCE_ACCEPT.split(',').includes(file.type)) throw new Error('format harus JPG, PNG, WEBP, atau PDF');
  let bmp;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error('foto rusak atau tidak bisa dibaca');
  }
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size <= 1.5 * 1024 * 1024) {
    bmp.close();
    return file;
  }
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * k);
  cv.height = Math.round(bmp.height * k);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close();
  const blob = await new Promise((resolve) => cv.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) throw new Error('foto gagal diproses');
  return blob;
}

// File disajikan lewat server (bucket tetap privat), jadi diambil dengan fetch lalu dijadikan object URL
export async function fetchEvidenceUrl(pid, id) {
  const res = await fetch(`${base(pid)}/${encodeURIComponent(id)}/file`);
  if (!res.ok) throw new Error(await errorOf(res));
  return URL.createObjectURL(await res.blob());
}

export function useEvidence(projectId, actorName) {
  const [state, setState] = useState({ pid: null, items: EMPTY });
  const items = state.pid === projectId ? state.items : EMPTY;

  useEffect(() => {
    if (!projectId) return undefined;
    let alive = true;
    fetch(base(projectId))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((rows) => { if (alive) setState({ pid: projectId, items: rows }); })
      .catch((err) => console.error('Gagal memuat evidence:', err));
    return () => { alive = false; };
  }, [projectId]);

  const update = useCallback((fn) => {
    setState((s) => ({ pid: projectId, items: fn(s.pid === projectId ? s.items : EMPTY) }));
  }, [projectId]);

  // Mengembalikan daftar pesan gagal; file lain tetap terunggah
  const upload = useCallback(async ({ kind, date, refId, refLabel }, files) => {
    const failed = [];
    for (const file of files) {
      try {
        const data = await readDataUrl(await prepareFile(file));
        const res = await fetch(base(projectId), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind, date, ref_id: refId, ref_label: refLabel, file_name: file.name, data, actor_name: actorName })
        });
        if (!res.ok) throw new Error(await errorOf(res));
        const row = await res.json();
        update((list) => [...list, row]);
      } catch (err) {
        failed.push(`${file.name}: ${err.message}`);
      }
    }
    return failed;
  }, [projectId, actorName, update]);

  const remove = useCallback(async (id) => {
    const res = await fetch(`${base(projectId)}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor_name: actorName })
    });
    if (!res.ok && res.status !== 404) throw new Error(await errorOf(res));
    update((list) => list.filter((e) => e.id !== id));
  }, [projectId, actorName, update]);

  return useMemo(() => {
    const map = {};
    items.forEach((e) => {
      const k = `${e.kind}|${e.date}|${e.ref_id}`;
      (map[k] = map[k] || []).push(e);
    });
    return {
      projectId,
      items,
      upload,
      remove,
      listOf: (kind, date, refId) => map[`${kind}|${date}|${refId}`] || EMPTY
    };
  }, [items, projectId, upload, remove]);
}
