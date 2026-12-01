import React, { useEffect, useMemo, useState } from 'react';
import TopBar from '../components/layouts/TopBar';
import IndustrialMap from './IndustrialMap';
import CompanyDetailModal from './CompanyDetailModal';
import ImportModal from './ImportModal';
import { PROD, REC, STATUS_LIST, fmt, shortSrc } from './constants';
import { apiUrl } from '../api';
import { useAuth } from '../context/AuthContext';

const PER_PAGE = 50;
const STORAGE_KEY = 'aqpa-ims';

export default function IndustrialMappingPage() {
  const { user, hasPermission } = useAuth();
  const roleStr = `${user?.role || ''} ${user?.jabatan || ''} ${user?.nama_jabatan || ''}`.toLowerCase();
  const isSuperAdmin = roleStr.includes('super admin') || roleStr.includes('super_admin');
  const canCreate = isSuperAdmin || hasPermission('industrial_mapping_create');
  const canEdit = isSuperAdmin || hasPermission('industrial_mapping_edit') || hasPermission('industrial_mapping_edit_all');
  const canExport = isSuperAdmin || hasPermission('industrial_mapping_export');

  const [data, setData] = useState(null);
  const [mapData, setMapData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters & UI state
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState('');
  const [prov, setProv] = useState('');
  const [conf, setConf] = useState('');
  const [stat, setStat] = useState('');
  const [src, setSrc] = useState('');
  const [kaOnly, setKaOnly] = useState(false);
  const [kab, setKab] = useState('');
  const [sortBy, setSortBy] = useState('d');
  const [page, setPage] = useState(0);
  const [activeTab, setActiveTab] = useState('list');
  const [selectedRow, setSelectedRow] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [bulkStatus, setBulkStatus] = useState(STATUS_LIST[1]);
  const [bulkNote, setBulkNote] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [store, setStore] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  });

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2200);
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    fetch(apiUrl('/industrial-mapping/init'))
      .then((r) => {
        if (!r.ok) throw new Error('API belum siap');
        return r.json();
      })
      .then((res) => {
        if (cancelled) return;
        if (res.map && res.data && res.data.rows?.length > 0) {
          setMapData(res.map);
          setData(res.data);
          if (res.notes) setStore(res.notes);
          setLoading(false);
          return;
        }
        throw new Error('Data database kosong');
      })
      .catch(() => {
        // Fallback ke file statis jika database belum di-seed
        Promise.all([
          fetch('/industrial-mapping/map.json').then((r) => r.json()),
          fetch('/industrial-mapping/data.json').then((r) => r.json())
        ])
          .then(([m, d]) => {
            if (cancelled) return;
            setMapData(m);
            setData(d);
            setLoading(false);
          })
          .catch((err) => {
            if (cancelled) return;
            setError(err.message || 'Gagal memuat data pemetaan');
            setLoading(false);
          });
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const keyOf = (r) => `${r[0]}|${r[7]}`;

  const sourcesList = useMemo(() => {
    if (!data) return [];
    return [...new Set(data.rows.map((r) => r[15]))].sort();
  }, [data]);

  const matchRow = (r, skipCat = false) => {
    if (!skipCat && cats.length > 0 && !cats.includes(r[3])) return false;
    if (prov !== '' && r[6] !== Number(prov)) return false;
    if (conf !== '' && r[4] !== Number(conf)) return false;
    if (kaOnly && !r[9]) return false;
    if (src && r[15] !== src) return false;
    if (kab && r[7] !== kab) return false;
    if (stat) {
      const s = (store[keyOf(r)] || {}).s || STATUS_LIST[0];
      if (s !== stat) return false;
    }
    if (q.trim()) {
      const haystack = `${r[0]} ${r[1]} ${r[7]} ${data.segs[r[5]]}`.toLowerCase();
      const words = q.trim().toLowerCase().split(/\s+/);
      if (!words.every((w) => haystack.includes(w))) return false;
    }
    return true;
  };

  const filteredRows = useMemo(() => {
    if (!data) return [];
    const list = data.rows.filter((r) => matchRow(r, false));
    if (sortBy === 'n') {
      list.sort((a, b) => a[0].localeCompare(b[0]));
    } else if (sortBy === 'p') {
      list.sort(
        (a, b) =>
          data.provs[a[6]].localeCompare(data.provs[b[6]]) ||
          a[7].localeCompare(b[7])
      );
    }
    return list;
  }, [data, cats, prov, conf, kaOnly, src, kab, stat, q, sortBy, store]);

  const chipCounts = useMemo(() => {
    if (!data) return [];
    const cc = new Array(data.cats.length).fill(0);
    data.rows.forEach((r) => {
      if (matchRow(r, true)) cc[r[3]]++;
    });
    return cc;
  }, [data, prov, conf, kaOnly, src, kab, stat, q, store]);

  const kpis = useMemo(() => {
    const hi = filteredRows.filter((r) => r[4]).length;
    const ka = filteredRows.filter((r) => r[9]).length;
    const pv = new Set(filteredRows.map((r) => r[6])).size;
    const kb = new Set(filteredRows.map((r) => r[7])).size;
    return [
      { v: fmt(filteredRows.length), l: 'Perusahaan prospek' },
      { v: fmt(hi), l: 'Keyakinan tinggi' },
      { v: fmt(ka), l: 'Key account' },
      { v: `${fmt(pv)} / ${fmt(kb)}`, l: 'Provinsi / kab-kota' }
    ];
  }, [filteredRows]);

  const provRanking = useMemo(() => {
    const pc = {};
    filteredRows.forEach((r) => {
      pc[r[6]] = (pc[r[6]] || 0) + 1;
    });
    return Object.entries(pc).sort((a, b) => b[1] - a[1]);
  }, [filteredRows]);

  const segSummary = useMemo(() => {
    const g = {};
    filteredRows.forEach((r) => {
      const k = `${r[3]}|${r[5]}`;
      if (!g[k]) g[k] = [r[3], r[5], 0, 0, 0];
      g[k][2]++;
      g[k][3] += r[4];
      g[k][4] += r[9];
    });
    return Object.values(g).sort((a, b) => a[0] - b[0] || b[2] - a[2]);
  }, [filteredRows]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedRows = filteredRows.slice(safePage * PER_PAGE, safePage * PER_PAGE + PER_PAGE);

  const toggleCat = (idx) => {
    setPage(0);
    if (idx < 0) {
      setCats([]);
      return;
    }
    setCats((prev) =>
      prev.includes(idx) ? prev.filter((c) => c !== idx) : [...prev, idx]
    );
  };

  const resetFilters = () => {
    setCats([]);
    setQ('');
    setProv('');
    setConf('');
    setStat('');
    setSrc('');
    setKaOnly(false);
    setKab('');
    setPage(0);
  };

  const handleSaveDetail = async (statusVal, noteVal) => {
    if (!selectedRow) return;
    const k = keyOf(selectedRow);
    const nextStore = {
      ...store,
      [k]: { s: statusVal, n: noteVal, t: Date.now() }
    };
    setStore(nextStore);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextStore));
    } catch {
      // ignore storage quota errors
    }

    try {
      const res = await fetch(apiUrl('/industrial-mapping/notes'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_key: k,
          status_prospek: statusVal,
          catatan_sales: noteVal
        })
      });
      if (res.ok) {
        showToast('Tersimpan ke database');
      } else {
        showToast('Tersimpan lokal (API gagal)');
      }
    } catch {
      showToast('Tersimpan lokal (offline)');
    }
    setSelectedRow(null);
  };

  const toggleSelectKey = (k) => {
    setSelectedKeys((prev) =>
      prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
    );
  };

  const handleBulkUpdate = async () => {
    if (selectedKeys.length === 0) return;
    if (!bulkNote.trim()) {
      showToast('Catatan Sales wajib diisi');
      return;
    }
    setBulkSaving(true);
    const noteText = bulkNote.trim();
    const nextStore = { ...store };
    selectedKeys.forEach((k) => {
      nextStore[k] = {
        s: bulkStatus,
        n: noteText,
        t: Date.now()
      };
    });
    setStore(nextStore);

    try {
      const res = await fetch(apiUrl('/industrial-mapping/notes/bulk'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_keys: selectedKeys,
          status_prospek: bulkStatus,
          catatan_sales: noteText
        })
      });
      if (res.ok) {
        showToast(`Bulk update ${selectedKeys.length} perusahaan berhasil`);
      } else {
        showToast('Bulk update tersimpan lokal');
      }
    } catch {
      showToast('Bulk update tersimpan lokal');
    } finally {
      setBulkSaving(false);
      setSelectedKeys([]);
      setBulkNote('');
    }
  };

  const handleCopyCsv = () => {
    if (!data) return;
    const header = [
      'Perusahaan',
      'Alamat',
      'KBLI',
      'Industri',
      'Segmen',
      'KabKota',
      'Provinsi',
      'Keyakinan',
      'KeyAccount',
      'Telepon',
      'Website',
      'Sumber',
      'Status',
      'Catatan'
    ];
    const csvRows = [
      header.join(','),
      ...filteredRows.map((r) => {
        const st = store[keyOf(r)] || {};
        const cols = [
          r[0],
          r[1],
          r[2],
          data.cats[r[3]],
          data.segs[r[5]],
          r[7],
          data.provs[r[6]],
          r[4] ? 'Tinggi' : 'Sedang',
          r[9] ? 'Ya' : 'Tidak',
          r[13] || '',
          r[14] || '',
          r[15] || '',
          st.s || STATUS_LIST[0],
          st.n || ''
        ];
        return cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',');
      })
    ].join('\n');

    navigator.clipboard
      .writeText(csvRows)
      .then(() => showToast(`CSV disalin (${fmt(filteredRows.length)} baris)`))
      .catch(() => showToast('Browser menolak akses clipboard'));
  };

  const headline = useMemo(() => {
    if (!data) return 'AQPA Industrial Mapping System';
    if (!filteredRows.length) return 'Tidak ada perusahaan yang cocok dengan filter';
    const scope =
      cats.length === 1
        ? data.cats[cats[0]]
        : cats.length > 1
        ? `${cats.length} industri terpilih`
        : '12 industri sasaran GTE';
    const topProv = provRanking[0] ? `, terbanyak di ${data.provs[provRanking[0][0]]}` : '';
    return `${fmt(filteredRows.length)} perusahaan ${cats.length ? '' : 'di '}${scope}${topProv}`;
  }, [data, filteredRows.length, cats, provRanking]);

  const maxProvCount = provRanking.length ? provRanking[0][1] : 1;

  return (
    <div className="min-h-screen flex flex-col bg-[#e7e4df] text-[#1a1817]">
      <TopBar currentModule="AQPA Industrial Mapping System" showOnMobile={true} />

      <main className="flex-1 w-full max-w-[1240px] mx-auto px-3 sm:px-6 py-5 sm:py-8">
        {/* Header & KPIs */}
        <header>
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-[#5f5a54] mb-3">
            <span className="bg-[#1a1817] text-[#e7e4df] px-2.5 py-1 rounded">
              AQPA Industrial Mapping System
            </span>
            <span>AQPA Indonesia · Distributor Resmi Tunggal produk GTE</span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight mb-2">
            {headline}
          </h1>
          <p className="text-sm sm:text-base text-[#5f5a54] max-w-[70ch]">
            Peta prospek GTE dari BPS (Direktori Industri Manufaktur 2025), direktori anggota
            ASPINDO &amp; IMA, dan WRI Global Power Plant Database.
            {data && provRanking.length > 2 && (
              <>
                {' '}
                Tiga provinsi teratas:{' '}
                {provRanking
                  .slice(0, 3)
                  .map(([p, n]) => `${data.provs[p]} (${fmt(n)})`)
                  .join(', ')}
                .
              </>
            )}
          </p>

          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#cfcac2] border border-[#cfcac2] mt-5 rounded-lg overflow-hidden">
            {kpis.map((item) => (
              <div key={item.l} className="bg-white p-3.5 sm:p-4">
                <div className="text-2xl sm:text-3xl font-extrabold tabular-nums leading-tight">
                  {item.v}
                </div>
                <div className="text-xs sm:text-sm text-[#5f5a54] mt-0.5">{item.l}</div>
              </div>
            ))}
          </div>

          {/* Industry Chips */}
          {data && (
            <div
              className="flex flex-nowrap sm:flex-wrap overflow-x-auto sm:overflow-visible gap-2 mt-4 pb-1.5 sm:pb-0"
              role="group"
              aria-label="Jenis industri"
            >
              <button
                type="button"
                onClick={() => toggleCat(-1)}
                className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs sm:text-sm font-medium cursor-pointer transition ${
                  cats.length === 0
                    ? 'bg-[#1a1817] text-white border-[#1a1817]'
                    : 'bg-white text-[#1a1817] border-[#cfcac2] hover:bg-stone-50'
                }`}
              >
                Semua industri{' '}
                <span className="opacity-75 tabular-nums">
                  {fmt(chipCounts.reduce((a, b) => a + b, 0))}
                </span>
              </button>
              {data.cats.map((c, idx) => {
                const active = cats.includes(idx);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleCat(idx)}
                    className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs sm:text-sm font-medium cursor-pointer transition ${
                      active
                        ? 'bg-[#1a1817] text-white border-[#1a1817]'
                        : 'bg-white text-[#1a1817] border-[#cfcac2] hover:bg-stone-50'
                    }`}
                  >
                    {c} <span className="opacity-75 tabular-nums">{fmt(chipCounts[idx])}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Filters */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 mt-3.5">
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
              placeholder="Cari nama perusahaan, alamat, kabupaten…"
              aria-label="Cari"
              className="col-span-2 sm:flex-1 sm:min-w-[220px] w-full sm:w-auto bg-white border border-[#cfcac2] rounded-lg px-3 py-2 text-sm min-h-[40px]"
            />
            <select
              value={prov}
              onChange={(e) => {
                setProv(e.target.value);
                setPage(0);
              }}
              aria-label="Provinsi"
              className="w-full sm:w-auto bg-white border border-[#cfcac2] rounded-lg px-2.5 py-2 text-xs sm:text-sm min-h-[40px]"
            >
              <option value="">Semua provinsi</option>
              {data?.provs.map((p, idx) => (
                <option key={p} value={idx}>
                  {p}
                </option>
              ))}
            </select>
            <select
              value={conf}
              onChange={(e) => {
                setConf(e.target.value);
                setPage(0);
              }}
              aria-label="Keyakinan"
              className="w-full sm:w-auto bg-white border border-[#cfcac2] rounded-lg px-2.5 py-2 text-xs sm:text-sm min-h-[40px]"
            >
              <option value="">Semua keyakinan</option>
              <option value="1">Keyakinan tinggi</option>
              <option value="0">Keyakinan sedang</option>
            </select>
            <select
              value={stat}
              onChange={(e) => {
                setStat(e.target.value);
                setPage(0);
              }}
              aria-label="Status"
              className="w-full sm:w-auto bg-white border border-[#cfcac2] rounded-lg px-2.5 py-2 text-xs sm:text-sm min-h-[40px]"
            >
              <option value="">Semua status</option>
              {STATUS_LIST.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              value={src}
              onChange={(e) => {
                setSrc(e.target.value);
                setPage(0);
              }}
              aria-label="Sumber data"
              className="w-full sm:w-auto bg-white border border-[#cfcac2] rounded-lg px-2.5 py-2 text-xs sm:text-sm min-h-[40px]"
            >
              <option value="">Semua sumber</option>
              {sourcesList.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <div className="col-span-2 sm:col-span-1 flex items-center justify-between sm:justify-start gap-3">
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm min-h-[40px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={kaOnly}
                  onChange={(e) => {
                    setKaOnly(e.target.checked);
                    setPage(0);
                  }}
                />
                Key account saja
              </label>
              <button
                type="button"
                onClick={resetFilters}
                className="bg-white border border-[#1a1817] rounded-lg px-4 py-1.5 text-xs sm:text-sm font-semibold min-h-[40px] hover:bg-stone-100 cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Active Filter Tags */}
          {kab && (
            <div className="flex flex-wrap gap-2 mt-2.5">
              <span className="inline-flex items-center gap-1.5 bg-[#f6ddd5] rounded px-2.5 py-1 text-xs font-medium">
                Kab/Kota: {kab}
                <button
                  type="button"
                  onClick={() => {
                    setKab('');
                    setPage(0);
                  }}
                  aria-label="Hapus filter"
                  className="font-bold hover:text-[#c8371e] cursor-pointer"
                >
                  ×
                </button>
              </span>
            </div>
          )}
        </header>

        {error && (
          <div className="mt-6 p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {/* Map + Province Ranking */}
        <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)] gap-4 mt-5">
          <IndustrialMap
            mapData={mapData}
            data={data}
            rows={filteredRows}
            selectedKab={kab}
            onSelectKab={(k) => {
              setKab(k);
              setPage(0);
            }}
          />

          <div className="bg-white border border-[#cfcac2] rounded-lg p-4 flex flex-col">
            <h2 className="text-lg font-bold mb-2.5">Ranking provinsi</h2>
            <ul className="divide-y divide-[#cfcac2] overflow-y-auto max-h-[320px] lg:max-h-[430px] pr-1">
              {provRanking.length === 0 && (
                <li className="py-3 text-sm text-[#5f5a54]">Tidak ada data</li>
              )}
              {provRanking.map(([pIdx, count]) => (
                <li
                  key={pIdx}
                  onClick={() => {
                    setProv(prov === String(pIdx) ? '' : String(pIdx));
                    setPage(0);
                  }}
                  className="py-2 cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-sm">
                    <b className="group-hover:underline">{data?.provs[pIdx]}</b>
                    <span className="tabular-nums font-medium">{fmt(count)}</span>
                  </div>
                  <div className="h-1.5 bg-[#f6ddd5] rounded-full mt-1 overflow-hidden">
                    <div
                      className="h-full bg-[#c8371e] rounded-full"
                      style={{ width: `${((count / maxProvCount) * 100).toFixed(1)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Tabs */}
        <div
          className="grid grid-cols-2 gap-1.5 sm:flex sm:gap-1 sm:border-b-2 sm:border-[#1a1817] mt-7"
          role="tablist"
        >
          {[
            { id: 'list', label: 'Daftar perusahaan' },
            { id: 'seg', label: 'Ringkasan segmen' },
            { id: 'prod', label: 'Matriks produk GTE' },
            { id: 'note', label: 'Metode & catatan' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-bold rounded-lg sm:rounded-b-none sm:rounded-t-lg text-center cursor-pointer transition ${
                activeTab === t.id
                  ? 'bg-[#1a1817] text-white'
                  : 'bg-white sm:bg-transparent text-[#1a1817] border border-[#cfcac2] sm:border-0 hover:bg-stone-200/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Daftar Perusahaan */}
        {activeTab === 'list' && (
          <section className="pt-4">
            {/* Bulk Action Bar */}
            {canEdit && selectedKeys.length > 0 && (
              <div className="mb-3 p-3 rounded-xl bg-[#1a1817] text-white flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="font-semibold">
                  {selectedKeys.length} perusahaan dipilih
                </span>
                <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
                  <select
                    value={bulkStatus}
                    onChange={(e) => setBulkStatus(e.target.value)}
                    className="bg-white text-[#1a1817] rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-medium"
                  >
                    {STATUS_LIST.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={bulkNote}
                    onChange={(e) => setBulkNote(e.target.value)}
                    placeholder="Catatan Sales (wajib)..."
                    className="bg-white text-[#1a1817] rounded-lg px-2.5 py-1.5 text-xs sm:text-sm min-w-[180px] flex-1 sm:flex-initial"
                  />
                  <button
                    type="button"
                    disabled={bulkSaving}
                    onClick={handleBulkUpdate}
                    className="bg-[#c8371e] hover:bg-[#b02f19] text-white px-3 py-1.5 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {bulkSaving ? 'Menyimpan...' : 'Update Bulk'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedKeys([])}
                    className="bg-stone-700 hover:bg-stone-600 text-white px-2.5 py-1.5 rounded-lg cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm mb-3">
              <span className="font-medium">{fmt(filteredRows.length)} perusahaan</span>
              <div className="flex flex-wrap items-center gap-2">
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="bg-[#c8371e] text-white rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold hover:bg-[#b02f19] cursor-pointer"
                  >
                    + Import Data
                  </button>
                )}
                {canExport && (
                  <button
                    type="button"
                    onClick={handleCopyCsv}
                    className="bg-white border border-[#1a1817] rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold hover:bg-stone-100 cursor-pointer"
                  >
                    Salin CSV (hasil filter)
                  </button>
                )}
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Urutkan"
                  className="bg-white border border-[#1a1817] rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold"
                >
                  <option value="d">Urut: prioritas</option>
                  <option value="n">Urut: nama A–Z</option>
                  <option value="p">Urut: provinsi</option>
                </select>
              </div>
            </div>

            {/* Mobile Card List */}
            <div className="sm:hidden space-y-3">
              {loading ? (
                <div className="bg-white border border-[#cfcac2] rounded-xl p-6 text-center text-sm text-[#5f5a54]">
                  Memuat data…
                </div>
              ) : pagedRows.length === 0 ? (
                <div className="bg-white border border-[#cfcac2] rounded-xl p-6 text-center text-sm text-[#5f5a54]">
                  Tidak ada perusahaan yang cocok. Coba hapus beberapa filter.
                </div>
              ) : (
                pagedRows.map((r, idx) => {
                  const st = (store[keyOf(r)] || {}).s;
                  return (
                    <div
                      key={`m-${r[0]}-${idx}`}
                      onClick={() => setSelectedRow(r)}
                      className="bg-white border border-[#cfcac2] rounded-xl p-4 shadow-xs active:scale-[0.99] transition cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-sm leading-snug text-[#1a1817]">
                            {r[0]}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {r[9] ? (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#f6ddd5] text-[#c8371e]">
                                KEY ACCOUNT
                              </span>
                            ) : null}
                            <span className="text-[11px] text-[#5f5a54] font-medium">
                              {shortSrc(r[15])}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded border ${
                            r[4]
                              ? 'bg-[#1a1817] text-white border-[#1a1817]'
                              : 'border-[#cfcac2] text-[#5f5a54]'
                          }`}
                        >
                          {r[4] ? 'Tinggi' : 'Sedang'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-stone-100 text-xs">
                        <div>
                          <div className="text-[#5f5a54] text-[11px]">Industri</div>
                          <div className="font-medium text-[#1a1817]">{data.cats[r[3]]}</div>
                          <div className="text-[11px] text-[#5f5a54] truncate">
                            {data.segs[r[5]]}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#5f5a54] text-[11px]">Lokasi</div>
                          <div className="font-medium text-[#1a1817]">{r[7]}</div>
                          <div className="text-[11px] text-[#5f5a54]">{data.provs[r[6]]}</div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between mt-3 pt-2 border-t border-stone-100 text-xs">
                        {st ? (
                          <span className="px-2 py-0.5 rounded bg-[#f6ddd5] text-[#1a1817] font-medium">
                            {st}
                          </span>
                        ) : (
                          <span className="text-[#5f5a54]">Belum ada status</span>
                        )}
                        <span className="font-semibold text-[#c8371e]">Detail →</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop/Tablet Table */}
            <div className="hidden sm:block overflow-x-auto bg-white border border-[#cfcac2] rounded-lg">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-[#1a1817] text-left text-xs text-[#5f5a54]">
                    {canEdit && (
                      <th className="p-3 w-10">
                        <input
                          type="checkbox"
                          checked={
                            pagedRows.length > 0 &&
                            pagedRows.every((r) => selectedKeys.includes(keyOf(r)))
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              const pageKeys = pagedRows.map((r) => keyOf(r));
                              setSelectedKeys((prev) => [...new Set([...prev, ...pageKeys])]);
                            } else {
                              const pageSet = new Set(pagedRows.map((r) => keyOf(r)));
                              setSelectedKeys((prev) => prev.filter((k) => !pageSet.has(k)));
                            }
                          }}
                        />
                      </th>
                    )}
                    <th className="p-3 font-semibold">Perusahaan</th>
                    <th className="p-3 font-semibold">Industri / segmen</th>
                    <th className="p-3 font-semibold">Lokasi</th>
                    <th className="p-3 font-semibold">Keyakinan</th>
                    <th className="p-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#cfcac2]">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-[#5f5a54]">
                        Memuat data…
                      </td>
                    </tr>
                  ) : pagedRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-[#5f5a54]">
                        Tidak ada perusahaan yang cocok. Coba hapus beberapa filter.
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((r, idx) => {
                      const k = keyOf(r);
                      const st = (store[k] || {}).s;
                      const isChecked = selectedKeys.includes(k);
                      return (
                        <tr
                          key={`${r[0]}-${idx}`}
                          onClick={() => setSelectedRow(r)}
                          className="cursor-pointer hover:bg-[#f6ddd5]/60"
                        >
                          {canEdit && (
                            <td className="p-3" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSelectKey(k)}
                              />
                            </td>
                          )}
                          <td className="p-3">
                            <div className="font-bold">{r[0]}</div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              {r[9] ? (
                                <span className="text-[11px] font-bold text-[#c8371e]">
                                  KEY ACCOUNT
                                </span>
                              ) : null}
                              <span className="text-xs text-[#5f5a54]">{shortSrc(r[15])}</span>
                            </div>
                          </td>
                          <td className="p-3">
                            <div>{data.cats[r[3]]}</div>
                            <div className="text-xs text-[#5f5a54]">{data.segs[r[5]]}</div>
                          </td>
                          <td className="p-3">
                            <div>{r[7]}</div>
                            <div className="text-xs text-[#5f5a54]">{data.provs[r[6]]}</div>
                          </td>
                          <td className="p-3">
                            <span
                              className={`inline-block text-xs px-2 py-0.5 rounded border ${
                                r[4]
                                  ? 'bg-[#1a1817] text-white border-[#1a1817]'
                                  : 'border-[#cfcac2] text-[#1a1817]'
                              }`}
                            >
                              {r[4] ? 'Tinggi' : 'Sedang'}
                            </span>
                          </td>
                          <td className="p-3">
                            {st ? (
                              <span className="inline-block text-xs px-2 py-0.5 rounded bg-[#f6ddd5]">
                                {st}
                              </span>
                            ) : (
                              <span className="text-xs text-[#5f5a54]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 mt-3 text-sm">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="bg-white border border-[#1a1817] rounded-lg px-3.5 py-2 font-semibold disabled:opacity-40 cursor-pointer"
              >
                ← Sebelumnya
              </button>
              <span>
                Halaman {safePage + 1} dari {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="bg-white border border-[#1a1817] rounded-lg px-3.5 py-2 font-semibold disabled:opacity-40 cursor-pointer"
              >
                Berikutnya →
              </button>
            </div>
          </section>
        )}

        {/* Tab 2: Ringkasan Segmen */}
        {activeTab === 'seg' && data && (
          <section className="pt-4">
            <div className="overflow-x-auto bg-white border border-[#cfcac2] rounded-lg">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-[#1a1817] text-left text-xs text-[#5f5a54]">
                    <th className="p-3 font-semibold">Industri</th>
                    <th className="p-3 font-semibold">Segmen</th>
                    <th className="p-3 font-semibold text-right">Perusahaan</th>
                    <th className="p-3 font-semibold text-right">Keyakinan tinggi</th>
                    <th className="p-3 font-semibold text-right">Key account</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#cfcac2]">
                  {segSummary.map((x) => (
                    <tr key={`${x[0]}-${x[1]}`} className="hover:bg-stone-50">
                      <td className="p-3 font-medium">{data.cats[x[0]]}</td>
                      <td className="p-3">{data.segs[x[1]]}</td>
                      <td className="p-3 text-right tabular-nums">{fmt(x[2])}</td>
                      <td className="p-3 text-right tabular-nums">{fmt(x[3])}</td>
                      <td className="p-3 text-right tabular-nums">{fmt(x[4])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab 3: Matriks Produk GTE */}
        {activeTab === 'prod' && data && (
          <section className="pt-4">
            <p className="text-sm text-[#5f5a54] mb-3">
              Kesesuaian produk GTE per industri sasaran. Sel berwarna menandai produk yang relevan
              untuk aplikasi utama di industri tersebut.
            </p>
            <div className="overflow-x-auto bg-white border border-[#cfcac2] rounded-lg">
              <table className="w-full border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b-2 border-[#1a1817] text-left text-[#5f5a54]">
                    <th className="p-2.5 sticky left-0 bg-white z-10 font-semibold">Industri</th>
                    {Object.keys(PROD).map((k) => (
                      <th key={k} className="p-2.5 text-center font-semibold" title={PROD[k]}>
                        {k}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#cfcac2]">
                  {data.cats.map((c) => {
                    const codes = new Set((REC[c] || []).map((x) => x[0]));
                    return (
                      <tr key={c}>
                        <td className="p-2.5 font-bold sticky left-0 bg-white z-10">{c}</td>
                        {Object.keys(PROD).map((k) => (
                          <td
                            key={k}
                            className={`p-2.5 text-center ${
                              codes.has(k) ? 'bg-[#c8371e] text-white font-bold' : ''
                            }`}
                          >
                            {codes.has(k) ? '●' : ''}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
              {data.cats.map((c) => (
                <div key={c} className="bg-white border border-[#cfcac2] rounded-lg p-4">
                  <h3 className="font-bold text-base mb-1.5">{c}</h3>
                  <ul className="list-disc pl-4 space-y-1 text-xs sm:text-sm">
                    {(REC[c] || []).map(([code, app]) => (
                      <li key={code}>
                        <b>{code}</b> ({PROD[code]}): {app}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tab 4: Metode & Catatan Data */}
        {activeTab === 'note' && (
          <section className="pt-4">
            <div className="bg-white border border-[#cfcac2] rounded-lg p-5 max-w-[75ch]">
              <h2 className="text-lg font-bold mb-3">Metode &amp; catatan data</h2>
              <ul className="list-disc pl-5 space-y-2 text-sm leading-relaxed">
                <li>
                  <b>Sumber 1 – BPS:</b> Direktori Industri Manufaktur Indonesia 2025, Vol. 14
                  (Katalog 1305027): 35.134 industri manufaktur menengah &amp; besar, hanya nama dan
                  alamat. Dibaca 11 divisi KBLI (10, 11, 17, 19, 20, 22, 23, 24, 25, 28, 33); entri
                  ganda dibuang.
                </li>
                <li>
                  <b>Sumber 2 – ASPINDO:</b> direktori anggota Asosiasi Jasa Pertambangan Indonesia
                  (aspindo-imsa.or.id), diakses 1 Des 2026: kontraktor tambang,
                  eksplorasi/pengeboran, konstruksi tambang, alat berat, transportasi, pelumas,
                  konsultan. Lengkap dengan telepon &amp; website bila tercantum. Alamat umumnya
                  kantor pusat.
                </li>
                <li>
                  <b>Sumber 3 – IMA:</b> anggota Indonesian Mining Association (ima-api.org),
                  diakses 1 Des 2026: perusahaan tambang batubara, nikel, emas, tembaga, timah.
                  Alamat = kantor pusat; titik peta = provinsi/kabupaten lokasi tambang.
                </li>
                <li>
                  <b>Sumber 4 – WRI:</b> Global Power Plant Database v1.3 (World Resources
                  Institute, data ±2019–2021): 178 pembangkit di Indonesia dengan koordinat,
                  kapasitas &amp; pemilik. Pembangkit baru sesudahnya dan PLTU captive smelter belum
                  tercakup.
                </li>
                <li>
                  <b>Industri Mining</b> (dulu &quot;Coal Mining&quot;) kini mencakup pemilik tambang
                  (IMA), kontraktor &amp; jasa pertambangan (ASPINDO) serta perusahaan terkait
                  tambang dari direktori BPS.
                </li>
                <li>
                  <b>Klasifikasi BPS</b> memakai divisi KBLI + kata kunci nama + lokasi.{' '}
                  <b>Keyakinan tinggi</b> = jelas sesuai industri. <b>Sedang</b> = indikasi,
                  verifikasi sebelum kunjungan.
                </li>
                <li>
                  <b>Titik peta</b> = titik tengah kabupaten/kota alamat pabrik (bukan koordinat
                  pabrik). Bila kabupaten tidak dikenali, dipakai titik tengah provinsi.
                </li>
                <li>
                  <b>Status &amp; catatan prospek</b> tersimpan di browser perangkat ini saja (tidak
                  terbagi ke tim). Gunakan “Salin CSV” untuk memindahkan ke Excel/CRM.
                </li>
                <li>
                  <b>Key account</b> = nama grup besar yang dikenal di industri tersebut (Pertamina,
                  Krakatau, grup semen, pupuk, pulp, sawit, smelter, dll.).
                </li>
              </ul>
            </div>
          </section>
        )}

        <footer className="mt-7 text-xs text-[#5f5a54]">
          Diolah oleh tim Marketing AQPA Indonesia dari data publik BPS. Produk GTE — PT Grand
          Twins Engineering, Bekasi. www.aqpa-indonesia.com
        </footer>
      </main>

      <CompanyDetailModal
        row={selectedRow}
        data={data}
        savedEntry={selectedRow ? store[keyOf(selectedRow)] : null}
        onSave={handleSaveDetail}
        onClose={() => setSelectedRow(null)}
        onToast={showToast}
      />

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onSuccess={() => setReloadKey((k) => k + 1)}
        onToast={showToast}
      />

      {toastMsg && (
        <div className="fixed left-1/2 bottom-5 -translate-x-1/2 bg-[#1a1817] text-white px-4 py-2.5 rounded-lg text-sm shadow-lg z-50">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
