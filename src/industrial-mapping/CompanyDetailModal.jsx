import React, { useState, useEffect, useCallback } from 'react';
import { X, ExternalLink, Copy, Save, MapPin, Building2, ShieldCheck, Phone, Globe, FileText, Pencil, Trash2, Users } from 'lucide-react';
import { PROD, REC, STATUS_LIST } from './constants';
import { apiUrl } from '../api';
import { useAuth } from '../context/AuthContext';

export default function CompanyDetailModal({ row, data, savedEntry, onSave, onClose, onToast }) {
  const { user, hasPermission } = useAuth();
  const [status, setStatus] = useState(savedEntry?.s || STATUS_LIST[0]);
  const [note, setNote] = useState(savedEntry?.n || '');
  const [manpowerNotes, setManpowerNotes] = useState([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editStatus, setEditStatus] = useState('');
  const [editText, setEditText] = useState('');

  const companyKey = row ? `${row[0]}|${row[7]}` : '';

  const fetchCompanyNotes = useCallback(() => {
    if (!companyKey) return;
    setLoadingNotes(true);
    fetch(apiUrl(`/industrial-mapping/company-notes?company_key=${encodeURIComponent(companyKey)}`))
      .then((r) => (r.ok ? r.json() : { notes: [] }))
      .then((res) => setManpowerNotes(res.notes || []))
      .catch(() => setManpowerNotes([]))
      .finally(() => setLoadingNotes(false));
  }, [companyKey]);

  useEffect(() => {
    setStatus(savedEntry?.s || STATUS_LIST[0]);
    setNote(savedEntry?.n || '');
    setEditingNoteId(null);
    fetchCompanyNotes();
  }, [row, savedEntry, fetchCompanyNotes]);

  const roleStr = `${user?.role || ''} ${user?.jabatan || ''} ${user?.nama_jabatan || ''}`.toLowerCase();
  const isSuperAdmin = roleStr.includes('super admin') || roleStr.includes('super_admin');
  const canEditOwn = isSuperAdmin || hasPermission('industrial_mapping_edit');
  const canEditAll = isSuperAdmin || hasPermission('industrial_mapping_edit_all');
  const canSaveForm = canEditOwn || canEditAll;
  const canDelete = isSuperAdmin || hasPermission('industrial_mapping_delete');

  const handleUpdateNote = async (noteId) => {
    try {
      const res = await fetch(apiUrl(`/industrial-mapping/notes/${noteId}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status_prospek: editStatus, catatan_sales: editText })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal mengubah catatan');
      onToast('Catatan diperbarui');
      setEditingNoteId(null);
      fetchCompanyNotes();
    } catch (err) {
      onToast(err.message || 'Gagal mengubah catatan');
    }
  };

  const handleDeleteNote = async (noteId) => {
    try {
      const res = await fetch(apiUrl(`/industrial-mapping/notes/${noteId}`), {
        method: 'DELETE'
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menghapus catatan');
      onToast('Catatan dihapus');
      fetchCompanyNotes();
    } catch (err) {
      onToast(err.message || 'Gagal menghapus catatan');
    }
  };

  if (!row || !data) return null;

  const catName = data.cats[row[3]];
  const segName = data.segs[row[5]];
  const provName = data.provs[row[6]];
  const rec = REC[catName] || [];

  const handleCopy = () => {
    const text = `${row[0]}\n${row[1]}\nIndustri: ${catName} (${segName})\nProduk GTE: ${rec
      .map((x) => `${x[0]} ${PROD[x[0]]}`)
      .join(', ')}`;
    navigator.clipboard
      .writeText(text)
      .then(() => onToast('Ringkasan disalin'))
      .catch(() => onToast('Browser menolak akses clipboard'));
  };

  const mapsQuery = encodeURIComponent(`${row[0].replace(/,?\s*PT\.?$/, '')} ${row[7]}`);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white text-stone-900 rounded-t-2xl sm:rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-stone-200 px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-xs font-medium text-stone-500 bg-stone-100 px-2 py-0.5 rounded">
                {catName} · KBLI {row[2]}
              </span>
              {row[9] ? (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#f6ddd5] text-[#c8371e] tracking-wide">
                  KEY ACCOUNT
                </span>
              ) : null}
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold leading-snug text-stone-900">
              {row[0]}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="shrink-0 w-9 h-9 rounded-full border border-stone-200 bg-stone-50 flex items-center justify-center text-stone-600 hover:bg-stone-200 hover:text-stone-900 cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
            <div className="sm:col-span-2 bg-stone-50 border border-stone-200/80 rounded-xl p-3 flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#c8371e] shrink-0 mt-0.5" />
              <div>
                <div className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                  Alamat &amp; Lokasi
                </div>
                <div className="text-stone-800 mt-0.5">{row[1]}</div>
                <div className="text-xs font-medium text-stone-600 mt-0.5">
                  {row[7]}, {provName}
                </div>
              </div>
            </div>

            <div className="bg-stone-50 border border-stone-200/80 rounded-xl p-3 flex items-start gap-2.5">
              <Building2 className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
              <div>
                <div className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                  Segmen
                </div>
                <div className="text-stone-800 font-medium mt-0.5">{segName}</div>
              </div>
            </div>

            <div className="bg-stone-50 border border-stone-200/80 rounded-xl p-3 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
              <div>
                <div className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                  Keyakinan Data
                </div>
                <div className="text-stone-800 font-medium mt-0.5">
                  {row[4] ? 'Tinggi' : 'Sedang — verifikasi lapangan'}
                </div>
              </div>
            </div>

            {row[13] && (
              <div className="bg-stone-50 border border-stone-200/80 rounded-xl p-3 flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                    Telepon
                  </div>
                  <div className="text-stone-800 font-medium mt-0.5">{row[13]}</div>
                </div>
              </div>
            )}

            {row[14] && (
              <div className="bg-stone-50 border border-stone-200/80 rounded-xl p-3 flex items-start gap-2.5">
                <Globe className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                    Website
                  </div>
                  <a
                    href={`https://${row[14].replace(/^https?:\/\//, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#c8371e] underline break-all text-xs sm:text-sm mt-0.5 block"
                  >
                    {row[14]}
                  </a>
                </div>
              </div>
            )}

            <div className="sm:col-span-2 bg-stone-50 border border-stone-200/80 rounded-xl p-3 flex items-start gap-2.5">
              <FileText className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
              <div>
                <div className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                  Sumber Data
                </div>
                <div className="text-stone-700 text-xs sm:text-sm mt-0.5">
                  {row[15]}
                  {row[8] ? `, hal. ${row[8]}` : ''}
                </div>
              </div>
            </div>
          </div>

          {/* Rekomendasi Produk GTE */}
          <div>
            <h4 className="text-sm font-bold text-stone-900 uppercase tracking-wider mb-2.5">
              Rekomendasi Produk GTE
            </h4>
            <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl overflow-hidden">
              {rec.map(([code, app]) => (
                <div key={code} className="p-3 bg-white flex items-start gap-3 text-sm">
                  <span className="shrink-0 px-2 py-0.5 rounded bg-[#f6ddd5] text-[#c8371e] font-bold text-xs mt-0.5">
                    {code}
                  </span>
                  <div>
                    <div className="font-semibold text-stone-900">{PROD[code]}</div>
                    <div className="text-xs text-stone-500 mt-0.5">{app}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Status & Catatan Sales */}
          {canSaveForm && (
            <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                <label htmlFor="dst" className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  Status Prospek
                </label>
                <select
                  id="dst"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm min-h-[40px]"
                >
                  {STATUS_LIST.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="dnote" className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1.5">
                  Catatan Sales <span className="font-normal normal-case text-stone-500">(PIC, nomor, hasil kunjungan)</span>
                </label>
                <textarea
                  id="dnote"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder="Tulis catatan hasil follow-up di sini..."
                  className="w-full p-2.5 rounded-lg border border-stone-300 bg-white text-sm"
                />
              </div>
            </div>
          )}

          {/* Riwayat Catatan Manpower */}
          <div>
            <h4 className="text-sm font-bold text-stone-900 uppercase tracking-wider mb-2.5 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#c8371e]" />
              Catatan Sales ({manpowerNotes.length})
            </h4>

            {loadingNotes ? (
              <div className="text-xs text-stone-500 py-3">Memuat catatan manpower...</div>
            ) : manpowerNotes.length === 0 ? (
              <div className="text-xs text-stone-500 bg-stone-50 border border-stone-200 rounded-xl p-3">
                Belum ada catatan dari manpower untuk perusahaan ini.
              </div>
            ) : (
              <div className="space-y-2.5">
                {manpowerNotes.map((n) => {
                  const isOwner = Number(n.user_id) === Number(user?.id_user || user?.id);
                  const allowEdit = isOwner || canEditAll;
                  const isEditing = editingNoteId === n.id;

                  return (
                    <div
                      key={n.id}
                      className="bg-white border border-stone-200 rounded-xl p-3 text-sm space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-stone-900 text-xs sm:text-sm">
                            {n.user_name}
                            {isOwner && (
                              <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">
                                Anda
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-stone-400">
                            {new Date(n.updated_at).toLocaleString('id-ID')}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#f6ddd5] text-[#c8371e]">
                            {n.status_prospek}
                          </span>
                          {allowEdit && !isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(n.id);
                                setEditStatus(n.status_prospek);
                                setEditText(n.catatan_sales || '');
                              }}
                              title="Edit catatan"
                              className="p-1.5 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && !isEditing && (
                            <button
                              type="button"
                              onClick={() => handleDeleteNote(n.id)}
                              title="Hapus catatan"
                              className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="space-y-2 pt-1 border-t border-stone-100">
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-stone-50 text-xs"
                          >
                            {STATUS_LIST.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          <textarea
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            rows={2}
                            className="w-full p-2 rounded-lg border border-stone-300 bg-stone-50 text-xs"
                          />
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs font-semibold cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateNote(n.id)}
                              className="px-2.5 py-1 rounded-lg bg-[#c8371e] text-white text-xs font-semibold cursor-pointer"
                            >
                              Simpan Perubahan
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs sm:text-sm text-stone-700 whitespace-pre-line">
                          {n.catatan_sales || <span className="italic text-stone-400">Tidak ada catatan</span>}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="sticky bottom-0 z-10 bg-stone-50 border-t border-stone-200 px-5 py-3 flex flex-wrap items-center gap-2">
          {canSaveForm && (
            <button
              type="button"
              onClick={() => onSave(status, note)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#c8371e] text-white text-sm font-semibold hover:bg-[#b02f19] cursor-pointer transition"
            >
              <Save className="w-4 h-4" />
              Simpan
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-stone-300 bg-white text-stone-800 text-sm font-semibold hover:bg-stone-100 cursor-pointer transition"
          >
            <Copy className="w-4 h-4" />
            Salin
          </button>
          <a
            href={`https://www.google.com/maps/search/${mapsQuery}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto sm:ml-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-stone-300 bg-white text-stone-800 text-sm font-semibold hover:bg-stone-100 transition"
          >
            Google Maps
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
