import React, { useState } from 'react';
import { X, Upload, Download, CheckCircle2 } from 'lucide-react';
import { apiUrl } from '../api';

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export default function ImportModal({ open, onClose, onSuccess, onToast }) {
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);

  if (!open) return null;

  const handleDownloadTemplate = () => {
    const header =
      'nama_perusahaan,alamat,kbli,kategori,segmen,provinsi,kab_kota,keyakinan,key_account,telepon,website,sumber';
    const sample =
      '"PT CONTOH INDUSTRI, PT","Jl. Raya Industri No. 1","20111","Chemical","Kimia dasar","Jawa Barat","Kab. Bekasi","Tinggi","Tidak","021-8901234","www.contoh.co.id","Import Manual"';
    const blob = new Blob([`${header}\n${sample}\n`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template_import_industrial_mapping.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) {
        onToast('File CSV kosong atau tidak memiliki data');
        setRows([]);
        return;
      }
      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const parsed = lines.slice(1).map((line) => {
        const cols = parseCsvLine(line);
        const obj = {};
        headers.forEach((h, idx) => {
          obj[h] = cols[idx] || '';
        });
        return obj;
      });
      setRows(parsed.filter((r) => r.nama_perusahaan));
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (rows.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch(apiUrl('/industrial-mapping/import'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal import');
      onToast(`Berhasil import ${json.inserted} perusahaan baru`);
      setRows([]);
      setFileName('');
      onSuccess();
      onClose();
    } catch (err) {
      onToast(err.message || 'Gagal mengimport data');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white text-stone-900 rounded-t-2xl sm:rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-stone-200 px-5 py-4 flex items-center justify-between">
          <h3 className="text-lg font-extrabold">Import Data Perusahaan Tambahan</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center hover:bg-stone-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm">
          <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold">1. Download Template CSV</div>
              <div className="text-xs text-stone-500">Gunakan format kolom yang sesuai.</div>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold hover:bg-stone-100 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Template
            </button>
          </div>

          <div className="border-2 border-dashed border-stone-300 rounded-xl p-5 text-center">
            <Upload className="w-7 h-7 text-stone-400 mx-auto mb-2" />
            <label className="inline-block px-4 py-2 rounded-lg bg-[#1a1817] text-white text-xs font-semibold cursor-pointer hover:bg-stone-800">
              Pilih File CSV
              <input type="file" accept=".csv" onChange={handleFileChange} className="hidden" />
            </label>
            {fileName && (
              <div className="mt-2.5 text-xs text-stone-700 flex items-center justify-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>
                  <b>{fileName}</b> ({rows.length} baris siap diimport)
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="bg-stone-50 border-t border-stone-200 px-5 py-3 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-stone-300 bg-white text-sm font-semibold hover:bg-stone-100 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={rows.length === 0 || importing}
            onClick={handleImport}
            className="px-4 py-2 rounded-lg bg-[#c8371e] text-white text-sm font-semibold hover:bg-[#b02f19] disabled:opacity-40 cursor-pointer"
          >
            {importing ? 'Mengimport...' : `Import ${rows.length} Data`}
          </button>
        </div>
      </div>
    </div>
  );
}
