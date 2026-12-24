import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Users,
  UserPlus,
  Trash2,
  ShieldCheck,
  Plus
} from 'lucide-react';
import { fmtDate } from '../utils/calc';

const SOURCES = ['Internal', 'External'];
const rid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clone = (o) => JSON.parse(JSON.stringify(o));
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const addDays = (s, n) => {
  if (!isDate(s)) return todayStr();
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * 86400000).toISOString().slice(0, 10);
};
const isHSE = (lv) => /^hse$/i.test(String(lv || '').trim());

export default function ManpowerView({ dark, project, master, days, onUpdateProject, onSaveDay }) {
  const { user } = useAuth();
  const actorName = user?.nama || user?.name || user?.username || user?.email || 'User';
  const [p, setP] = useState(() => clone(project));
  const [date, setDate] = useState(() => todayStr());
  const [userNames, setUserNames] = useState([]);
  const [mpForm, setMpForm] = useState({ name: '', source: 'Internal', level: 'Leader' });
  const [teamName, setTeamName] = useState('');
  const [saving, setSaving] = useState(false);
  const selectedDateRef = useRef(null);

  const masterLevels = master?.levels || [];
  const levelNames = (src) => [...new Set(masterLevels.filter((v) => !src || v.source === src).map((v) => v.level))];

  const calendar = useMemo(() => {
    const start = isDate(p.reg?.estStart) ? p.reg.estStart : (Object.keys(days || {}).sort()[0] || date);
    const planEnd = isDate(p.reg?.estStart)
      ? addDays(p.reg.estStart, Math.max(1, parseInt(p.reg?.estDays, 10) || 1) - 1)
      : start;
    const savedEnd = Object.keys(days || {}).sort().pop() || '';
    const end = [planEnd, savedEnd, date].filter(isDate).sort().pop() || date;
    const dates = [];
    for (let current = start; current <= end && dates.length < 366; current = addDays(current, 1)) dates.push(current);
    if (!dates.includes(date)) dates.push(date);
    const selectedIndex = Math.max(0, dates.indexOf(date));
    const startIndex = Math.max(0, Math.min(Math.max(0, dates.length - 5), selectedIndex - 2));
    return { dates, end, startIndex, visibleDates: dates.slice(startIndex, startIndex + 5) };
  }, [p.reg?.estStart, p.reg?.estDays, days, date]);

  useEffect(() => {
    selectedDateRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [date]);

  useEffect(() => {
    setP(clone(project));
  }, [project?.id]);

  useEffect(() => {
    fetch('/api/users')
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        const arr = Array.isArray(d) ? d : (d.data || []);
        setUserNames([...new Set(arr.map((u) => u.name || u.nama || u.username).filter(Boolean))]);
      })
      .catch(() => {});
  }, []);

  const isClosed = project?.status === 'closed';

  const persistProject = async (nextP) => {
    if (isClosed) return;
    setP(nextP);
    setSaving(true);
    try {
      const res = await fetch(`/api/install-project-v2/projects/${encodeURIComponent(nextP.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...nextP, actor_name: actorName })
      });
      if (res.ok) onUpdateProject(nextP);
    } finally {
      setSaving(false);
    }
  };

  // Current day record (or auto-copied from previous day)
  const prevDayKey = useMemo(() => {
    return Object.keys(days || {})
      .filter((k) => k < date)
      .sort()
      .pop() || '';
  }, [days, date]);

  const currentDay = useMemo(() => {
    if (days && days[date]) return clone(days[date]);
    const prev = prevDayKey ? days[prevDayKey] : null;
    const prevFinished = new Set(Object.entries(prev?.mpStatus || {}).filter(([, status]) => status === 'finished').map(([mid]) => mid));
    const teams = prev
      ? clone(prev.teams || []).filter((t) => (p.teams || []).some((pt) => pt.id === t.teamId)).map((t) => ({ ...t, members: (t.members || []).filter((mid) => !prevFinished.has(mid)) }))
      : (p.teams || []).map((t) => ({ teamId: t.id, members: [...(t.members || [])], lines: [], hours: 8 }));
    (p.teams || []).forEach((t) => {
      if (!teams.some((x) => x.teamId === t.id)) teams.push({ teamId: t.id, members: [], lines: [], hours: 8 });
    });
    return {
      date,
      teams,
      prog: {},
      jp: {},
      act: {},
      lv: prev ? clone(prev.lv || {}) : {},
      hse: prev ? clone(prev.hse || {}) : {},
      mpStatus: prev ? Object.fromEntries(Object.entries(prev.mpStatus || {}).filter(([, status]) => status === 'finished')) : {},
      costs: [],
      cuaca: '',
      catatan: '',
      kendala: '',
      besok: '',
      rev: 0,
      revs: []
    };
  }, [days, date, prevDayKey, p.teams]);

  const levelOn = (d, mid) => {
    const m = (p.manpower || []).find((x) => x.id === mid);
    return (d?.lv && d.lv[mid]) || (m ? m.level : '');
  };

  const inTeam = useMemo(() => {
    const map = {};
    (currentDay.teams || []).forEach((t) => (t.members || []).forEach((m) => { map[m] = t.teamId; }));
    return map;
  }, [currentDay]);

  const levelCounts = useMemo(() => {
    const cnt = {};
    (p.manpower || []).filter((m) => (!m.active_from || m.active_from <= date) && currentDay.mpStatus?.[m.id] !== 'finished' && (!m.active_until || date <= m.active_until)).forEach((m) => {
      const k = `${m.source} · ${levelOn(currentDay, m.id)}`;
      cnt[k] = (cnt[k] || 0) + 1;
    });
    return cnt;
  }, [p.manpower, currentDay]);

  const handleAddMp = () => {
    const name = mpForm.name.trim();
    if (!name) return;
    const existing = (p.manpower || []).find((m) => m.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (currentDay.mpStatus?.[existing.id] !== 'finished' && !(existing.active_until && date > existing.active_until)) return;
      const nextDay = clone(currentDay);
      nextDay.mpStatus = { ...(nextDay.mpStatus || {}) };
      delete nextDay.mpStatus[existing.id];
      updateDayAndSave(nextDay);
      persistProject({ ...p, manpower: (p.manpower || []).map((m) => m.id === existing.id ? { ...m, active_until: null } : m) });
      setMpForm({ ...mpForm, name: '' });
      return;
    }
    const lv = levelNames(mpForm.source).includes(mpForm.level) ? mpForm.level : (levelNames(mpForm.source)[0] || 'Helper');
    const nextP = {
      ...p,
      manpower: [...(p.manpower || []), { id: rid('m'), name, source: mpForm.source, level: lv, active_from: date, active_until: null }]
    };
    setMpForm({ ...mpForm, name: '' });
    persistProject(nextP);
  };

  const handleAddTeam = () => {
    const name = teamName.trim() || `Team ${String.fromCharCode(65 + (p.teams || []).length)}`;
    const nextP = { ...p, teams: [...(p.teams || []), { id: rid('t'), name, members: [] }] };
    setTeamName('');
    persistProject(nextP);
  };

  const handleDeleteTeam = (tid) => {
    persistProject({ ...p, teams: (p.teams || []).filter((t) => t.id !== tid) });
  };

  const updateDayAndSave = async (nextDay) => {
    if (isClosed) return;
    await onSaveDay(p.id, date, nextDay);
  };

  const handleDayLevelChange = (mid, newLv) => {
    const nextDay = clone(currentDay);
    nextDay.lv = nextDay.lv || {};
    nextDay.lv[mid] = newLv;
    updateDayAndSave(nextDay);
  };

  const handleDayTeamChange = (mid, tid) => {
    const nextDay = clone(currentDay);
    nextDay.teams = (nextDay.teams || []).map((t) => ({
      ...t,
      members: tid === '__finished__' ? (t.members || []) : (t.members || []).filter((x) => x !== mid)
    }));
    nextDay.mpStatus = { ...(nextDay.mpStatus || {}) };
    if (tid === '__off__' || tid === '__finished__') {
      nextDay.mpStatus[mid] = tid === '__off__' ? 'off' : 'finished';
      if (tid === '__finished__') {
        persistProject({ ...p, manpower: (p.manpower || []).map((m) => m.id === mid ? { ...m, active_until: date } : m) });
      }
    } else {
      delete nextDay.mpStatus[mid];
    }
    if (tid && tid !== '__off__' && tid !== '__finished__') {
      let target = nextDay.teams.find((t) => t.teamId === tid);
      if (!target) {
        target = { teamId: tid, members: [], lines: [], hours: 8 };
        nextDay.teams.push(target);
      }
      target.members.push(mid);
    }
    updateDayAndSave(nextDay);
  };

  const handleReactivateMp = (mid) => {
    const nextDay = clone(currentDay);
    nextDay.mpStatus = { ...(nextDay.mpStatus || {}) };
    delete nextDay.mpStatus[mid];
    updateDayAndSave(nextDay);
    persistProject({ ...p, manpower: (p.manpower || []).map((m) => m.id === mid ? { ...m, active_until: null } : m) });
  };

  const handleHseScopeChange = (mid, scopeType, lid) => {
    const nextDay = clone(currentDay);
    nextDay.hse = nextDay.hse || {};
    if (scopeType === 'all') {
      nextDay.hse[mid] = 'all';
    } else if (scopeType === 'some') {
      nextDay.hse[mid] = Array.isArray(nextDay.hse[mid]) ? nextDay.hse[mid] : [];
    } else if ((scopeType === 'toggle' || lid) && lid) {
      let arr = Array.isArray(nextDay.hse[mid]) ? nextDay.hse[mid] : [];
      arr = arr.includes(lid) ? arr.filter((x) => x !== lid) : [...arr, lid];
      nextDay.hse[mid] = arr;
    }
    updateDayAndSave(nextDay);
  };

  const cardCls = dark
    ? 'bg-[#0b1222]/85 border-cyan-500/25 backdrop-blur-xl'
    : 'bg-white/95 border-slate-200 shadow-sm';
  const inputCls = dark
    ? 'bg-slate-950/70 border-slate-700/80 text-slate-100 focus:border-cyan-400'
    : 'bg-white border-slate-300 text-slate-900 focus:border-sky-500';

  if (!project) {
    return (
      <div className={`rounded-2xl border p-8 text-center ${cardCls}`}>
        <p className="text-sm text-slate-400">Pilih project terlebih dahulu di menu Project.</p>
      </div>
    );
  }

  return (
    <div className={`stack ${isClosed ? 'aqpa-readonly-lock' : ''}`}>
      {isClosed && (
        <div className={`rounded-xl border px-4 py-2.5 flex items-center gap-2 text-xs font-medium ${
          dark ? 'bg-amber-500/10 border-amber-500/30 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-800'
        }`}>
          <span>🔒 Project berstatus Closed. Data Manpower &amp; Tim terkunci (read-only).</span>
        </div>
      )}
      {/* Header */}
      <div className="ph">
        <div>
          <h1>Resume manpower &amp; team</h1>
          <p className="note">
            Roster awal hanya dikelola di Plan Awal. Tambahkan personel di luar rencana, atau ketik nama yang sudah selesai untuk mengaktifkannya kembali mulai tanggal terpilih.
          </p>
        </div>
      </div>

      {/* Manpower tambahan saat proyek berjalan */}
      <div className="panel">
        <h2>Tambah manpower saat proyek berjalan</h2>

        <div className="grid" style={{ marginTop: 10 }}>
          <label className="f">
            Nama manpower
            <input
              type="text"
              list="dl-users"
              placeholder="Nama lengkap..."
              value={mpForm.name}
              onChange={(e) => setMpForm({ ...mpForm, name: e.target.value })}
            />
            <datalist id="dl-users">
              {userNames.map((u) => <option key={u} value={u} />)}
              {(p.manpower || []).filter((m) => currentDay.mpStatus?.[m.id] === 'finished' || (m.active_until && date > m.active_until)).map((m) => <option key={m.id} value={m.name} />)}
            </datalist>
          </label>
          <label className="f">
            Source
            <select
              value={mpForm.source}
              onChange={(e) => {
                const src = e.target.value;
                setMpForm({ ...mpForm, source: src, level: levelNames(src)[0] || 'Helper' });
              }}
            >
              {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="f">
            Level
            <select
              value={mpForm.level}
              onChange={(e) => setMpForm({ ...mpForm, level: e.target.value })}
            >
              {levelNames(mpForm.source).map((lv) => <option key={lv} value={lv}>{lv}</option>)}
            </select>
          </label>
          <div className="f" style={{ justifyContent: 'flex-end' }}>
            <button type="button" onClick={handleAddMp} className="btn pri">
              + Tambah / aktifkan kembali
            </button>
          </div>
        </div>
        <p className="note small" style={{ marginTop: 6 }}>
          Internal = manpower AQPA Indonesia · External = daily manpower khusus project ini. Manpower tambahan mulai aktif pada tanggal yang dipilih di tabel tanggal.
        </p>
      </div>

      {/* 2. Level & Komposisi Team per Tanggal */}
      <div className="panel">
        <div className="ph">
          <div>
            <h2>Level &amp; komposisi team per tanggal</h2>
            <p className="note">
              {days && days[date] ? 'Tersimpan di database' : prevDayKey ? `Disalin dari ${prevDayKey}` : 'Mengikuti team default'}. Level &amp; team boleh berbeda dari hari sebelumnya.
            </p>
          </div>
        </div>

        <div className={`rounded-xl border px-2 py-2 ${dark ? 'border-slate-700 bg-slate-950/35' : 'border-slate-200 bg-slate-50/70'}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-auto hidden text-[10px] opacity-60 sm:block">{fmtDate(calendar.dates[0] || date)} – {fmtDate(calendar.end)}</span>
            <div className="ml-auto flex items-center gap-1.5">
            {date > (calendar.dates[0] || date) && <button type="button" className="btn sm h-11 w-9 shrink-0 px-0 text-lg" aria-label="Tanggal sebelumnya" onClick={() => setDate(addDays(date, -1))}>‹</button>}
            {calendar.visibleDates.map((day) => {
              const weekday = new Intl.DateTimeFormat('id-ID', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
              const month = new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
              const selected = day === date;
              const saved = Boolean(days?.[day]);
              return (
                <button key={day} ref={selected ? selectedDateRef : null} type="button" onClick={() => setDate(day)} aria-current={selected ? 'date' : undefined}
                  className={`relative h-11 w-[58px] shrink-0 rounded-lg border px-1.5 text-center transition ${selected ? 'border-sky-500 bg-sky-600 text-white shadow-sm' : dark ? 'border-slate-700 bg-slate-900 hover:border-cyan-500/60' : 'border-slate-200 bg-white hover:border-sky-400'}`}>
                  <span className="block text-[9px] font-semibold uppercase opacity-70">{weekday}</span>
                  <span className="block text-base font-bold leading-4">{Number(day.slice(8, 10))}</span>
                  <span className="block text-[9px] opacity-70">{month}</span>
                  {saved && <span className={`absolute right-1 top-1 h-1 w-1 rounded-full ${selected ? 'bg-white' : 'bg-emerald-500'}`} />}
                </button>
              );
            })}
            {date < calendar.end && <button type="button" className="btn sm h-11 w-9 shrink-0 px-0 text-lg" aria-label="Tanggal berikutnya" onClick={() => setDate(addDays(date, 1))}>›</button>}
            <button type="button" onClick={() => setDate(addDays(calendar.end, 1))} className={`h-11 w-11 shrink-0 rounded-lg border border-dashed text-lg font-bold ${dark ? 'border-cyan-500/50 text-cyan-300 hover:bg-cyan-500/10' : 'border-sky-400 text-sky-700 hover:bg-sky-50'}`} aria-label="Tambah tanggal">+</button>
            </div>
          </div>
        </div>
        <div className="chips" style={{ marginBottom: 10 }}>
          {Object.entries(levelCounts).sort().map(([k, v]) => (
            <span key={k} className="chip">
              {k} <small>{v}</small>
            </span>
          ))}
        </div>

        <div className="scroll">
          <table className="aqpa-tbl ed">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Level pada tanggal ini</th>
                <th>Team</th>
                <th>Tanggung jawab (khusus HSE)</th>
                <th>Status tanggal ini</th>
              </tr>
            </thead>
            <tbody>
              {(p.manpower || []).filter((m) => !m.active_from || m.active_from <= date).map((m) => {
                const lv = levelOn(currentDay, m.id);
                const tid = inTeam[m.id] || '';
                const status = currentDay.mpStatus?.[m.id] || '';
                const isFinished = status === 'finished' || Boolean(m.active_until && date > m.active_until);
                const hadir = Object.values(days || {}).filter((d) => (d.teams || []).some((t) => (t.members || []).includes(m.id))).length;
                const hseScope = (currentDay.hse || {})[m.id];
                const isAll = !Array.isArray(hseScope);
                return (
                  <tr key={m.id} style={isFinished ? { opacity: 0.5, filter: 'grayscale(1)' } : undefined}>
                    <td>
                      <b>{m.name}</b> <span className="note small">({m.source})</span><div className="note small">Hadir {hadir} hari</div>
                    </td>
                    <td>
                      <select
                        value={lv}
                        disabled={isFinished}
                        onChange={(e) => handleDayLevelChange(m.id, e.target.value)}
                      >
                        {[...new Set([...levelNames(m.source), lv])].map((x) => (
                          <option key={x} value={x}>{x}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        value={tid}
                        disabled={isFinished}
                        onChange={(e) => handleDayTeamChange(m.id, e.target.value)}
                      >
                        <option value="">– Tidak hadir / belum ditugaskan –</option>
                        {(p.teams || []).map((t) => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {isHSE(lv) ? (
                        <div className="space-y-1.5">
                          <select
                            value={isAll ? 'all' : 'some'}
                            onChange={(e) => handleHseScopeChange(m.id, e.target.value)}
                          >
                            <option value="all">Semua area</option>
                            <option value="some">Item / area tertentu</option>
                          </select>
                          {!isAll && (
                            <div className="chips" style={{ marginTop: 6 }}>
                              {(p.lines || []).map((l) => {
                                const on = hseScope.includes(l.id);
                                return (
                                  <button
                                    key={l.id}
                                    type="button"
                                    onClick={() => handleHseScopeChange(m.id, 'toggle', l.id)}
                                    className={`chip ${on ? 'on' : ''}`}
                                  >
                                    {l.code}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="note small">–</span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`btn sm ${isFinished ? 'pri' : ''}`}
                        aria-pressed={isFinished}
                        onClick={() => isFinished ? handleReactivateMp(m.id) : handleDayTeamChange(m.id, '__finished__')}
                      >
                        {isFinished ? 'Aktifkan kembali' : 'Selesai tugas'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Daftar Team */}
      <div className="panel">
        <div className="ph">
          <div>
            <h2>Team</h2>
            <p className="note">Kelompok kerja harian. Tanggung jawab area untuk HSE diatur per orang di tabel di atas.</p>
          </div>
          <div className="row">
            <input
              type="text"
              placeholder="Nama team baru..."
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              style={{ width: 200 }}
            />
            <button type="button" onClick={handleAddTeam} className="btn pri">
              + Team
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {(p.teams || []).map((t) => {
            const dt = (currentDay.teams || []).find((x) => x.teamId === t.id) || { members: [] };
            const memberNames = dt.members
              .map((mid) => (p.manpower || []).find((m) => m.id === mid))
              .filter(Boolean);
            return (
              <div key={t.id} className="team flex flex-col justify-between gap-2.5">
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <input
                      type="text"
                      value={t.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        persistProject({
                          ...p,
                          teams: (p.teams || []).map((x) => (x.id === t.id ? { ...x, name: val } : x))
                        });
                      }}
                      style={{ fontWeight: 600, maxWidth: 200 }}
                    />
                    <span className="pill info">{memberNames.length} org</span>
                  </div>
                  <button type="button" onClick={() => handleDeleteTeam(t.id)} className="x" aria-label="Hapus team">
                    ✕
                  </button>
                </div>
                <div className="chips">
                  {memberNames.length > 0 ? (
                    memberNames.map((m) => (
                      <span key={m.id} className="chip">
                        {m.name} <small>{m.level}</small>
                      </span>
                    ))
                  ) : (
                    <span className="note small">Belum ada anggota ({fmtDate(date)})</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
