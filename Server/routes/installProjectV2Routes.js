import express from 'express';
import pkg from 'pg';
const { Pool } = pkg;
import dotenv from 'dotenv';
import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getUserPermissionScope } from '../utils/dataScopeHelper.js';
import { syncInstallationProjectPermissionsForUsers } from '../utils/installationPermissions.js';
import { minioClient } from './surveyEngineRoutes.js';

dotenv.config();

const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_DATABASE || 'db_aqpa_indonesia',
  user: process.env.DB_USERNAME || 'postgres',
  password: String(process.env.DB_PASSWORD || 'postgres'),
});

const router = express.Router();

// Semua endpoint modul ini wajib login
router.use((req, res, next) =>
  (req.user?.id ? next() : res.status(401).json({ error: 'Silakan login terlebih dahulu' })));

// getUserPermissionScope selalu mengembalikan scope (minimal 'OWN'), juga untuk user yang tidak punya
// izinnya. Jadi kepemilikan izin dicek langsung, dari sumber yang sama dengan /api/me (dipakai tampilan).
async function hasPerm(req, permName) {
  const { rows } = await pool.query(
    `SELECT 1
       FROM users u
      WHERE u.id = $1
        AND (u.jabatan_id = 1 OR LOWER(COALESCE(u.role, '')) IN ('superadmin', 'super admin')
          OR EXISTS (
            SELECT 1 FROM permissions p
             WHERE p.nama_permission = $2 AND (
               EXISTS (SELECT 1 FROM user_permissions up WHERE up.user_id = u.id AND up.permission_id = p.id)
               OR EXISTS (SELECT 1 FROM divisi_permissions dp WHERE dp.divisi_id = u.divisi_id AND dp.permission_id = p.id)
               OR EXISTS (
                 SELECT 1 FROM jabatan_permissions jp
                  WHERE jp.permission_id = p.id
                    AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
                    AND (jp.jabatan_id = u.jabatan_id
                      OR jp.jabatan_id IN (SELECT jabatan_id FROM user_additional_roles WHERE user_id = u.id))
               )
             )
          ))`,
    [req.user.id, permName]
  );
  return rows.length > 0;
}

async function canAccessProject(req, projectId) {
  const hasProjectView = await hasPerm(req, 'install_project_view');
  const hasDailyAccess = (await hasPerm(req, 'daily_progress_view')) || (await hasPerm(req, 'daily_progress_create')) || (await hasPerm(req, 'daily_progress_edit'));
  if (!hasProjectView && !hasDailyAccess) return false;
  const { scope, isSuperAdmin } = await getUserPermissionScope(pool, req.user, 'install_project_view');
  if (isSuperAdmin || (hasProjectView && scope === 'ALL')) return true;
  // Leaders assigned daily progress permissions are restricted to projects
  // whose leader name matches their account.
  if (hasDailyAccess) {
    const userName = req.user?.name || req.user?.username || '';
    const { rows } = await pool.query(
      `SELECT 1 FROM install_v2_projects WHERE id = $1 AND LOWER(TRIM(COALESCE(leader, ''))) = LOWER(TRIM($2))`,
      [projectId, userName]
    );
    if (rows.length > 0) return true;
  }
  if (!scope) return false;
  if (scope === 'ALL') return true;
  const userName = req.user?.name || req.user?.username || '';
  const { rows } = await pool.query(
    `SELECT 1 FROM install_v2_projects WHERE id = $1 AND LOWER(TRIM(COALESCE(leader, ''))) = LOWER(TRIM($2))`,
    [projectId, userName]
  );
  return rows.length > 0;
}

// Ensure relational audit log table exists on live DB (No JSONB)
pool.query(`
  CREATE TABLE IF NOT EXISTS install_v2_audit_logs (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES install_v2_projects(id) ON DELETE CASCADE,
    day_date DATE,
    rev INTEGER NOT NULL DEFAULT 0,
    category TEXT NOT NULL,
    action TEXT NOT NULL,
    summary TEXT NOT NULL,
    actor_name TEXT DEFAULT 'System',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE install_v2_audit_logs ADD COLUMN IF NOT EXISTS actor_name TEXT DEFAULT 'System';
  CREATE INDEX IF NOT EXISTS idx_install_v2_audit_project ON install_v2_audit_logs(project_id, created_at DESC);
`).catch(() => {});

// Kunci Plan Awal. NULL = ikuti baseline (project lama yang sudah punya baseline dianggap terkunci).
pool.query('ALTER TABLE install_v2_projects ADD COLUMN IF NOT EXISTS plan_locked BOOLEAN')
  .catch((err) => console.error('Gagal menyiapkan kolom plan_locked:', err.message));
const isPlanLocked = (row) => row.plan_locked ?? Boolean(row.baseline_ts);
const isPlanStatusOpen = (row) => row.status === 'registered' || row.status === 'planned';

// Evidence (foto / PDF) per item progres harian dan per pengeluaran. Terpisah dari tabel harian
// karena baris harian dihapus & ditulis ulang setiap kali laporan disimpan.
pool.query(`
  CREATE TABLE IF NOT EXISTS install_v2_evidences (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES install_v2_projects(id) ON DELETE CASCADE,
    day_date DATE NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('progress', 'cost')),
    ref_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    object_key TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    uploaded_by TEXT DEFAULT 'System',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_install_v2_evidence_project ON install_v2_evidences(project_id, day_date);
`).catch((err) => console.error('Gagal menyiapkan tabel install_v2_evidences:', err.message));

const EVIDENCE_BUCKET = 'installation-project';
const EVIDENCE_MAX_BYTES = 10 * 1024 * 1024;
const EVIDENCE_COLS = `id, day_date::text AS date, kind, ref_id, file_name, mime_type, file_size, uploaded_by, created_at`;

// Jenis file ditentukan dari isinya, bukan dari nama atau tipe yang dikirim browser
const sniffEvidence = (b) => {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b.readUInt32BE(0) === 0x89504e47) return { mime: 'image/png', ext: 'png' };
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (b.toString('latin1', 0, 5) === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
  return null;
};
const cleanSegment = (v, fallback) => String(v || fallback).trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60) || fallback;
const canEditDaily = async (req) =>
  (await hasPerm(req, 'daily_progress_create')) || (await hasPerm(req, 'daily_progress_edit')) || (await hasPerm(req, 'install_project_edit'));
const actorOf = (req) => req.body?.actor_name || req.user?.name || req.user?.username || 'System';

const fmtRp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const fmtPct = (f) => ((Number(f) || 0) * 100).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
const logId = () => 'aud_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);

async function addAudit(client, pid, dayDate, rev, category, action, summary, actorName = 'System') {
  await client.query(
    `INSERT INTO install_v2_audit_logs (id, project_id, day_date, rev, category, action, summary, actor_name)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [logId(), pid, dayDate || null, parseInt(rev, 10) || 0, category, action, summary, actorName || 'System']
  );
}

const toDateStr = (v) => {
  if (!v) return '';
  if (typeof v === 'string') return v.slice(0, 10);
  if (v instanceof Date) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(v).slice(0, 10);
};

// ============================================================================
// MASTER DATA
// ============================================================================

router.get('/master', async (req, res) => {
  if (!(await hasPerm(req, 'install_project_view'))) {
    return res.status(403).json({ error: 'Akses ditolak: butuh izin install_project_view' });
  }
  try {
    const [products, jobs, levels, codes] = await Promise.all([
      pool.query('SELECT id, code, name FROM install_v2_master_products ORDER BY sort_order, id'),
      pool.query('SELECT id, name, bobot::float FROM install_v2_master_jobs ORDER BY sort_order, id'),
      pool.query('SELECT id, source, level, rate::float, ot_rate::float AS ot FROM install_v2_master_levels ORDER BY source, id'),
      pool.query('SELECT kategori, code FROM install_v2_master_cost_codes')
    ]);
    const codeMap = {};
    codes.rows.forEach(r => { codeMap[r.kategori] = r.code; });
    res.json({
      products: products.rows,
      jobs: jobs.rows,
      levels: levels.rows,
      codes: codeMap
    });
  } catch (err) {
    console.error('GET /master error:', err);
    res.status(500).json({ error: err.message });
  }
});

router.put('/master', async (req, res) => {
  if (!(await hasPerm(req, 'install_project_edit'))) {
    return res.status(403).json({ error: 'Akses ditolak: butuh izin install_project_edit' });
  }
  const client = await pool.connect();
  try {
    const { products = [], jobs = [], levels = [], codes = {} } = req.body || {};
    await client.query('BEGIN');

        await client.query('DELETE FROM install_v2_master_products');
    for (let i = 0; i < products.length; i++) {
      const p = products[i];
      await client.query(
        'INSERT INTO install_v2_master_products (id, code, name, sort_order) VALUES ($1, $2, $3, $4)',
        [p.id, String(p.code || '').toUpperCase(), p.name || '', i + 1]
      );
    }

    await client.query('DELETE FROM install_v2_master_jobs');
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i];
      await client.query(
        'INSERT INTO install_v2_master_jobs (id, name, bobot, sort_order) VALUES ($1, $2, $3, $4)',
        [j.id, j.name || '', Number(j.bobot) || 0, i + 1]
      );
    }

    await client.query('DELETE FROM install_v2_master_levels');
    for (const v of levels) {
      await client.query(
        'INSERT INTO install_v2_master_levels (id, source, level, rate, ot_rate) VALUES ($1, $2, $3, $4, $5)',
        [v.id, v.source === 'External' ? 'External' : 'Internal', v.level || '', Number(v.rate) || 0, Number(v.ot) || 0]
      );
    }

    await client.query('DELETE FROM install_v2_master_cost_codes');
    for (const [kategori, code] of Object.entries(codes)) {
      await client.query(
        'INSERT INTO install_v2_master_cost_codes (kategori, code) VALUES ($1, $2)',
        [kategori, String(code || '').toUpperCase()]
      );
    }

    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('PUT /master error:', err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// ============================================================================
// PROJECTS
// ============================================================================

// ID baris baseline = ID item aslinya. Data lama bisa berawalan `bl_<projectId>_` berulang-ulang,
// karena dulu awalannya ditambahkan lagi setiap project disimpan.
const baselineLineId = (pid, l) => String(l.line_id || l.id).replaceAll(`bl_${pid}_`, '');

async function hydrateProject(client, row) {
  const pid = row.id;
  const [linesRes, jobsRes, baseRes, mpPlanRes, costPlanRes, mpRes, teamsRes, tmRes] = await Promise.all([
    client.query('SELECT id, code, product, area, qty::float, satuan, bobot::float, start_date::text AS start, days FROM install_v2_lines WHERE project_id = $1 ORDER BY sort_order, code', [pid]),
    client.query('SELECT id, line_id, master_job_id, name, bobot::float FROM install_v2_line_jobs WHERE project_id = $1 ORDER BY sort_order, id', [pid]),
    client.query('SELECT id, line_id, code, product, area, qty::float, satuan, bobot::float, start_date::text AS start, days FROM install_v2_baseline_lines WHERE project_id = $1 ORDER BY code', [pid]),
    client.query('SELECT id, source, level, qty, days FROM install_v2_mp_plan WHERE project_id = $1', [pid]),
    client.query('SELECT kategori, amount::float FROM install_v2_cost_plan WHERE project_id = $1', [pid]),
    client.query('SELECT id, name, source, level, active_from::text AS active_from, active_until::text AS active_until FROM install_v2_manpower WHERE project_id = $1', [pid]),
    client.query('SELECT id, name FROM install_v2_teams WHERE project_id = $1', [pid]),
    client.query('SELECT tm.team_id, tm.manpower_id FROM install_v2_team_members tm JOIN install_v2_teams t ON t.id = tm.team_id WHERE t.project_id = $1', [pid])
  ]);

  const jobsByLine = {};
  jobsRes.rows.forEach(j => {
    if (!jobsByLine[j.line_id]) jobsByLine[j.line_id] = [];
    jobsByLine[j.line_id].push({ id: j.master_job_id || j.id, name: j.name, bobot: j.bobot });
  });

  const lines = linesRes.rows.map(l => ({
    ...l,
    jobs: jobsByLine[l.id] || []
  }));

  const costPlan = {};
  costPlanRes.rows.forEach(c => { costPlan[c.kategori] = c.amount; });

  const membersByTeam = {};
  tmRes.rows.forEach(r => {
    if (!membersByTeam[r.team_id]) membersByTeam[r.team_id] = [];
    membersByTeam[r.team_id].push(r.manpower_id);
  });

  const teams = teamsRes.rows.map(t => ({
    id: t.id,
    name: t.name,
    members: membersByTeam[t.id] || []
  }));
  const manpowerById = new Map(mpRes.rows.map(m => [m.id, m]));
  const plannedIds = new Set(mpPlanRes.rows.filter(r => manpowerById.has(r.id)).map(r => r.id));
  if (plannedIds.size === 0 && mpPlanRes.rows.length > 0) {
    // Older projects stored headcount by source/level. Resolve those planned
    // counts to people once in memory, leaving remaining people as runtime adds.
    for (const plan of mpPlanRes.rows) {
      const alreadyPlanned = [...plannedIds].filter(id => {
        const m = manpowerById.get(id);
        return m?.source === plan.source && m?.level === plan.level;
      }).length;
      const needed = Math.max(0, (Number(plan.qty) || 0) - alreadyPlanned);
      const candidates = mpRes.rows.filter(m => m.source === plan.source && m.level === plan.level && !plannedIds.has(m.id) && !m.active_from);
      candidates.slice(0, needed).forEach(m => plannedIds.add(m.id));
    }
  } else if (mpPlanRes.rows.length === 0) {
    mpRes.rows.filter(m => !m.active_from).forEach(m => plannedIds.add(m.id));
  }
  const personPlans = mpRes.rows.filter(m => plannedIds.has(m.id)).map(m => {
    const prior = mpPlanRes.rows.find(r => r.source === m.source && r.level === m.level);
    return {
      id: m.id,
      source: m.source,
      level: m.level,
      qty: 1,
      days: prior?.days || row.est_days || 30
    };
  });

  return {
    id: row.id,
    no: row.no,
    status: row.status,
    reg: {
      sales: row.sales,
      customer: row.customer,
      location: row.location,
      leader: row.leader,
      budget: Number(row.budget) || 0,
      estStart: toDateStr(row.est_start),
      estDays: row.est_days,
      note: row.note
    },
    lines,
    manpower: mpRes.rows,
    teams,
    mpPlan: personPlans,
    costPlan,
    planLocked: isPlanLocked(row),
    baseline: row.baseline_ts
      ? { ts: Number(row.baseline_ts), lines: baseRes.rows.map((l) => ({ ...l, id: baselineLineId(pid, l), line_id: baselineLineId(pid, l) })) }
      : null,
    summary: {
      actual: Number(row.summary_actual) || 0,
      plan: Number(row.summary_plan) || 0,
      cost: Number(row.summary_cost) || 0,
      mh: Number(row.summary_mh) || 0,
      lastDay: toDateStr(row.summary_last_day),
      asOf: toDateStr(row.summary_as_of)
    },
    startedAt: toDateStr(row.started_at),
    closedAt: toDateStr(row.closed_at),
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime()
  };
}

router.get('/projects', async (req, res) => {
  const hasProjectView = await hasPerm(req, 'install_project_view');
  const hasDailyAccess = (await hasPerm(req, 'daily_progress_view')) || (await hasPerm(req, 'daily_progress_create')) || (await hasPerm(req, 'daily_progress_edit'));
  if (!hasProjectView && !hasDailyAccess) {
    return res.status(403).json({ error: 'Akses ditolak: butuh izin install_project_view' });
  }
  try {
    const { scope, isSuperAdmin } = await getUserPermissionScope(pool, req.user, 'install_project_view');

    let result;
    if (isSuperAdmin || (hasProjectView && scope === 'ALL')) {
      result = await pool.query('SELECT * FROM install_v2_projects ORDER BY no DESC');
    } else {
      const userName = req.user?.name || req.user?.username || '';
      result = await pool.query(
        `SELECT * FROM install_v2_projects
         WHERE LOWER(TRIM(COALESCE(leader, ''))) = LOWER(TRIM($1))
         ORDER BY no DESC`,
        [userName]
      );
    }

    const projects = [];
    for (const row of result.rows) {
      projects.push(await hydrateProject(pool, row));
    }
    res.json(projects);
  } catch (err) {
    console.error('GET /projects error:', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/projects', async (req, res) => {
  if (!(await hasPerm(req, 'install_project_create'))) {
    return res.status(403).json({ error: 'Akses ditolak: butuh izin install_project_create' });
  }
  const client = await pool.connect();
  try {
    const p = req.body;
    const reg = p.reg || {};
    const now = new Date();
    const year = now.getFullYear();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yy = String(year).slice(-2);

    await client.query('BEGIN');

    // Atomic project number generation
    const cntRes = await client.query(
      `INSERT INTO install_v2_counter (year, seq) VALUES ($1, 1)
       ON CONFLICT (year) DO UPDATE SET seq = install_v2_counter.seq + 1
       RETURNING seq`,
      [year]
    );
    const seq = cntRes.rows[0].seq;
    const no = p.no || `INS-${dd}${mm}${yy}-${String(seq).padStart(3, '0')}`;

    await client.query(
      `INSERT INTO install_v2_projects (id, no, status, sales, customer, location, leader, budget, est_start, est_days, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        p.id, no, p.status || 'registered',
        reg.sales || '', reg.customer || '', reg.location || '', reg.leader || '',
        Number(reg.budget) || 0, reg.estStart, Math.max(1, parseInt(reg.estDays) || 30), reg.note || ''
      ]
    );

    if (Array.isArray(p.manpower)) {
      for (const m of p.manpower) {
        await client.query(
          'INSERT INTO install_v2_manpower (id, project_id, name, source, level) VALUES ($1, $2, $3, $4, $5)',
          [m.id, p.id, m.name || '', m.source === 'External' ? 'External' : 'Internal', m.level || 'Helper']
        );
      }
    }

    await client.query('COMMIT');
    syncInstallationProjectPermissionsForUsers(pool, [reg.leader]).catch((err) => console.error(err));
    const saved = await pool.query('SELECT * FROM install_v2_projects WHERE id = $1', [p.id]);
    res.status(201).json(await hydrateProject(pool, saved.rows[0]));
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /projects error:', err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.put('/projects/:id', async (req, res) => {
  // Input Harian ikut memperbarui ringkasan project, jadi izin progres harian juga berlaku di sini
  if (!(await hasPerm(req, 'install_project_progress')) && !(await canEditDaily(req))) {
    return res.status(403).json({ error: 'Akses ditolak: butuh izin install_project_edit' });
  }
  if (!(await canAccessProject(req, req.params.id))) {
    return res.status(403).json({ error: 'Akses ditolak: bukan proyek Anda' });
  }
  // Isi plan hanya ditulis bila diminta eksplisit. Simpan lain (status, harian, manpower) mempertahankan plan di DB.
  const planEdit = req.body?.planEdit === true;
  if (planEdit && !(await hasPerm(req, 'install_project_plan'))) {
    return res.status(403).json({ error: 'Akses ditolak: butuh izin install_project_plan' });
  }
  const client = await pool.connect();
  try {
    const pid = req.params.id;
    const p = req.body;
    const actorName = p.actor_name || req.headers['x-actor-name'] || req.user?.name || req.user?.username || 'System';
    const reg = p.reg || {};
    const sum = p.summary || {};

    await client.query('BEGIN');

    // Capture previous project status, baseline & manpower for audit diff
    const [prevProjRes, prevMpRes] = await Promise.all([
      client.query('SELECT * FROM install_v2_projects WHERE id = $1 FOR UPDATE', [pid]),
      client.query('SELECT id, name, source, level FROM install_v2_manpower WHERE project_id = $1', [pid])
    ]);
    const prevProj = prevProjRes.rows[0];
    if (!prevProj) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Project tidak ditemukan' });
    }
    if (planEdit && (isPlanLocked(prevProj) || !isPlanStatusOpen(prevProj))) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Plan Awal terkunci' });
    }
    if (isPlanStatusOpen(prevProj) && ['running', 'closed'].includes(p.status) && !isPlanLocked(prevProj)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Plan Awal harus dikunci terlebih dahulu sebelum project dimulai' });
    }
    if (prevProj.status !== (p.status || 'registered')) {
      await addAudit(client, pid, null, 0, 'status', 'ubah', `Status project: ${prevProj.status} → ${p.status || 'registered'}`, actorName);
    }
    if (planEdit && !prevProj.baseline_ts && p.baseline?.ts) {
      await addAudit(client, pid, null, 0, 'plan', 'tambah', `Plan Awal dikunci sebagai baseline (${(p.lines || []).length} item)`, actorName);
    } else if (planEdit && prevProj.baseline_ts && p.baseline?.ts && Number(prevProj.baseline_ts) !== Number(p.baseline.ts)) {
      await addAudit(client, pid, null, 0, 'plan', 'ubah', `Baseline Plan Awal diperbarui (${(p.lines || []).length} item)`, actorName);
    }
    const oldMpMap = new Map(prevMpRes.rows.map((m) => [m.id, m]));
    const newMpMap = new Map((p.manpower || []).map((m) => [m.id, m]));
    for (const m of (p.manpower || [])) {
      const old = oldMpMap.get(m.id);
      if (!old) {
        await addAudit(client, pid, null, 0, 'manpower', 'tambah', `Tambah manpower: ${m.name} (${m.source} · ${m.level})`, actorName);
      } else if (old.level !== m.level || old.source !== m.source || old.name !== m.name) {
        await addAudit(client, pid, null, 0, 'manpower', 'ubah', `Update manpower ${m.name}: ${old.source} ${old.level} → ${m.source} ${m.level}`, actorName);
      }
    }
    for (const old of prevMpRes.rows) {
      if (!newMpMap.has(old.id)) {
        await addAudit(client, pid, null, 0, 'manpower', 'hapus', `Hapus manpower: ${old.name} (${old.level})`, actorName);
      }
    }

    await client.query(
      `UPDATE install_v2_projects SET
        status = $2, sales = $3, customer = $4, location = $5, leader = $6,
        budget = $7, est_start = $8, est_days = $9, note = $10,
        started_at = $11, closed_at = $12, baseline_ts = $13,
        summary_actual = $14, summary_plan = $15, summary_cost = $16, summary_mh = $17,
        summary_last_day = $18, summary_as_of = $19, updated_at = NOW()
       WHERE id = $1`,
      [
        pid, p.status || 'registered',
        reg.sales || '', reg.customer || '', reg.location || '', reg.leader || '',
        Number(reg.budget) || 0, reg.estStart, Math.max(1, parseInt(reg.estDays) || 30), reg.note || '',
        p.startedAt || null, p.closedAt || null, planEdit ? (p.baseline?.ts ?? null) : prevProj.baseline_ts,
        Number(sum.actual) || 0, Number(sum.plan) || 0, Number(sum.cost) || 0, Number(sum.mh) || 0,
        sum.lastDay || null, sum.asOf || null
      ]
    );

    if (planEdit) {
      await client.query('UPDATE install_v2_projects SET plan_locked = $2 WHERE id = $1', [pid, p.planLocked === true]);

      // Sync lines & line_jobs
      await client.query('DELETE FROM install_v2_lines WHERE project_id = $1', [pid]);
      if (Array.isArray(p.lines)) {
        for (let i = 0; i < p.lines.length; i++) {
          const l = p.lines[i];
          await client.query(
            `INSERT INTO install_v2_lines (id, project_id, code, product, area, qty, satuan, bobot, start_date, days, sort_order)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [l.id, pid, l.code || '', l.product || '', l.area || '', Number(l.qty) || 0, l.satuan || 'unit', Number(l.bobot) || 0, l.start, Math.max(1, parseInt(l.days) || 1), i + 1]
          );
          if (Array.isArray(l.jobs)) {
            for (let j = 0; j < l.jobs.length; j++) {
              const jb = l.jobs[j];
              await client.query(
                `INSERT INTO install_v2_line_jobs (id, line_id, project_id, master_job_id, name, bobot, sort_order)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [`${l.id}_${jb.id}`, l.id, pid, jb.id, jb.name || '', Number(jb.bobot) || 0, j + 1]
              );
            }
          }
        }
      }

      // Sync baseline
      await client.query('DELETE FROM install_v2_baseline_lines WHERE project_id = $1', [pid]);
      if (p.baseline && Array.isArray(p.baseline.lines)) {
        for (const bl of p.baseline.lines) {
          await client.query(
            `INSERT INTO install_v2_baseline_lines (id, project_id, line_id, code, product, area, qty, satuan, bobot, start_date, days)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [`bl_${pid}_${baselineLineId(pid, bl)}`, pid, baselineLineId(pid, bl), bl.code || '', bl.product || '', bl.area || '', Number(bl.qty) || 0, bl.satuan || 'unit', Number(bl.bobot) || 0, bl.start, Math.max(1, parseInt(bl.days) || 1)]
          );
        }
      }

      // Sync mpPlan
      await client.query('DELETE FROM install_v2_mp_plan WHERE project_id = $1', [pid]);
      if (Array.isArray(p.mpPlan)) {
        for (const r of p.mpPlan) {
          await client.query(
            'INSERT INTO install_v2_mp_plan (id, project_id, source, level, qty, days) VALUES ($1, $2, $3, $4, $5, $6)',
            [r.id, pid, r.source === 'External' ? 'External' : 'Internal', r.level || '', parseInt(r.qty) || 0, Math.max(1, parseInt(r.days) || 1)]
          );
        }
      }

      // Sync costPlan
      await client.query('DELETE FROM install_v2_cost_plan WHERE project_id = $1', [pid]);
      if (p.costPlan && typeof p.costPlan === 'object') {
        for (const [kat, amt] of Object.entries(p.costPlan)) {
          await client.query(
            'INSERT INTO install_v2_cost_plan (project_id, kategori, amount) VALUES ($1, $2, $3)',
            [pid, kat, Number(amt) || 0]
          );
        }
      }
    }

    // Sync manpower & teams
    await client.query('DELETE FROM install_v2_teams WHERE project_id = $1', [pid]);
    await client.query('DELETE FROM install_v2_manpower WHERE project_id = $1', [pid]);
    if (Array.isArray(p.manpower)) {
      for (const m of p.manpower) {
        await client.query(
          'INSERT INTO install_v2_manpower (id, project_id, name, source, level, active_from, active_until) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [m.id, pid, m.name || '', m.source === 'External' ? 'External' : 'Internal', m.level || 'Helper', m.active_from || null, m.active_until || null]
        );
      }
    }
    if (Array.isArray(p.teams)) {
      for (const t of p.teams) {
        await client.query('INSERT INTO install_v2_teams (id, project_id, name) VALUES ($1, $2, $3)', [t.id, pid, t.name || 'Team']);
        if (Array.isArray(t.members)) {
          for (const mid of t.members) {
            await client.query(
              'INSERT INTO install_v2_team_members (team_id, manpower_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
              [t.id, mid]
            );
          }
        }
      }
    }

    await client.query('COMMIT');
    if ((prevProj.leader || '') !== (reg.leader || '') || prevProj.status !== (p.status || 'registered')) {
      syncInstallationProjectPermissionsForUsers(pool, [prevProj.leader, reg.leader]).catch((err) => console.error(err));
    }
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('PUT /projects/:id error:', err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.post('/projects/:id/plan-unlock', async (req, res) => {
  if (!(await hasPerm(req, 'install_project_plan'))) {
    return res.status(403).json({ error: 'Akses ditolak: butuh izin install_project_plan' });
  }
  if (!(await canAccessProject(req, req.params.id))) {
    return res.status(403).json({ error: 'Akses ditolak: bukan proyek Anda' });
  }
  try {
    const { rowCount } = await pool.query(
      `UPDATE install_v2_projects SET plan_locked = FALSE, updated_at = NOW()
        WHERE id = $1 AND status IN ('registered', 'planned')`,
      [req.params.id]
    );
    if (!rowCount) return res.status(409).json({ error: 'Plan Awal tidak bisa dibuka saat project Running atau Closed' });
    await addAudit(pool, req.params.id, null, 0, 'plan', 'ubah', 'Kunci Plan Awal dibuka', actorOf(req));
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /projects/:id/plan-unlock error:', err);
    res.status(500).json({ error: err.message });
  }
});

router.delete('/projects/:id', async (req, res) => {
  if (!(await hasPerm(req, 'install_project_delete'))) {
    return res.status(403).json({ error: 'Akses ditolak: butuh izin install_project_delete' });
  }
  if (!(await canAccessProject(req, req.params.id))) {
    return res.status(403).json({ error: 'Akses ditolak: bukan proyek Anda' });
  }
  try {
    const ev = await pool.query('SELECT object_key FROM install_v2_evidences WHERE project_id = $1', [req.params.id]);
    const deleted = await pool.query('DELETE FROM install_v2_projects WHERE id = $1 RETURNING leader', [req.params.id]);
    syncInstallationProjectPermissionsForUsers(pool, deleted.rows.map((r) => r.leader)).catch((err) => console.error(err));
    res.json({ ok: true });
    for (const { object_key: Key } of ev.rows) {
      await minioClient.send(new DeleteObjectCommand({ Bucket: EVIDENCE_BUCKET, Key }))
        .catch((err) => console.warn('Evidence tidak terhapus dari MinIO:', Key, err.message));
    }
  } catch (err) {
    console.error('DELETE /projects/:id error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// DAILY RECORDS
// ============================================================================

router.get('/projects/:id/days', async (req, res) => {
  if (!(await canAccessProject(req, req.params.id))) {
    return res.status(403).json({ error: 'Akses ditolak: tidak memiliki akses ke proyek ini' });
  }
  try {
    const pid = req.params.id;
    const daysRes = await pool.query('SELECT * FROM install_v2_days WHERE project_id = $1 ORDER BY date', [pid]);
    const out = {};

    for (const d of daysRes.rows) {
      const dateStr = toDateStr(d.date);
      const [dtRes, dtmRes, dtlRes, progRes, jpRes, lvRes, hseRes, costRes, revRes, mpStatusRes] = await Promise.all([
        pool.query('SELECT id, team_id, hours::float FROM install_v2_day_teams WHERE day_id = $1', [d.id]),
        pool.query('SELECT dtm.day_team_id, dtm.manpower_id FROM install_v2_day_team_members dtm JOIN install_v2_day_teams dt ON dt.id = dtm.day_team_id WHERE dt.day_id = $1', [d.id]),
        pool.query('SELECT dtl.day_team_id, dtl.line_id FROM install_v2_day_team_lines dtl JOIN install_v2_day_teams dt ON dt.id = dtl.day_team_id WHERE dt.day_id = $1', [d.id]),
        pool.query('SELECT line_id, pct::float FROM install_v2_day_prog WHERE day_id = $1', [d.id]),
        pool.query('SELECT line_id, job_id, pct::float FROM install_v2_day_job_prog WHERE day_id = $1', [d.id]),
        pool.query('SELECT manpower_id, level FROM install_v2_day_level_overrides WHERE day_id = $1', [d.id]),
        pool.query('SELECT manpower_id, scope_type, line_id FROM install_v2_day_hse_scopes WHERE day_id = $1', [d.id]),
        pool.query('SELECT id, no, kategori, deskripsi AS desc, qty::float, price::float FROM install_v2_day_costs WHERE day_id = $1', [d.id]),
        pool.query('SELECT rev, rev_at, cuaca, catatan, kendala, besok FROM install_v2_day_revisions WHERE day_id = $1 ORDER BY rev', [d.id]),
        pool.query('SELECT manpower_id, status FROM install_v2_day_manpower_status WHERE day_id = $1', [d.id])
      ]);

      const memByDt = {}, lineByDt = {};
      dtmRes.rows.forEach(r => { (memByDt[r.day_team_id] = memByDt[r.day_team_id] || []).push(r.manpower_id); });
      dtlRes.rows.forEach(r => { (lineByDt[r.day_team_id] = lineByDt[r.day_team_id] || []).push(r.line_id); });

      const teams = dtRes.rows.map(t => ({
        teamId: t.team_id,
        hours: t.hours,
        members: memByDt[t.id] || [],
        lines: lineByDt[t.id] || []
      }));

      const prog = {};
      progRes.rows.forEach(r => { prog[r.line_id] = r.pct; });

      const jp = {};
      jpRes.rows.forEach(r => {
        if (!jp[r.line_id]) jp[r.line_id] = {};
        jp[r.line_id][r.job_id] = r.pct;
      });

      const lv = {};
      lvRes.rows.forEach(r => { lv[r.manpower_id] = r.level; });

      const hse = {};
      hseRes.rows.forEach(r => {
        if (r.scope_type === 'all') hse[r.manpower_id] = 'all';
        else {
          if (!Array.isArray(hse[r.manpower_id])) hse[r.manpower_id] = [];
          if (r.line_id) hse[r.manpower_id].push(r.line_id);
        }
      });

      const mpStatus = {};
      mpStatusRes.rows.forEach(r => { mpStatus[r.manpower_id] = r.status; });

      const revs = revRes.rows.map(r => ({
        rev: r.rev,
        ts: Number(r.rev_at),
        snap: { cuaca: r.cuaca, catatan: r.catatan, kendala: r.kendala, besok: r.besok }
      }));

      out[dateStr] = {
        date: dateStr,
        teams,
        prog,
        jp,
        act: {},
        lv,
        hse,
        mpStatus,
        costs: costRes.rows,
        cuaca: d.cuaca,
        catatan: d.catatan,
        kendala: d.kendala,
        besok: d.besok,
        rev: d.rev,
        revs,
        savedAt: d.saved_at ? Number(d.saved_at) : undefined,
        revAt: d.rev_at ? Number(d.rev_at) : undefined
      };
    }

    res.json(out);
  } catch (err) {
    console.error('GET /projects/:id/days error:', err);
    res.status(500).json({ error: err.message });
  }
});

router.put('/projects/:id/days/:date', async (req, res) => {
  if (!(await hasPerm(req, 'daily_progress_create')) && !(await hasPerm(req, 'daily_progress_edit')) && !(await hasPerm(req, 'install_project_edit'))) {
    return res.status(403).json({ error: 'Akses ditolak: butuh izin daily_progress_create atau daily_progress_edit' });
  }
  if (!(await canAccessProject(req, req.params.id))) {
    return res.status(403).json({ error: 'Akses ditolak: bukan proyek Anda' });
  }
  const client = await pool.connect();
  try {
    const { id: pid, date } = req.params;
    const d = req.body || {};
    const actorName = d.actor_name || req.headers['x-actor-name'] || req.user?.name || req.user?.username || 'System';
    const dayId = `${pid}_${date}`;

    await client.query('BEGIN');

    // Read previous day state for relational audit diff before replacing
    const prevDayRes = await client.query('SELECT id, cuaca, catatan, kendala, besok, saved_at FROM install_v2_days WHERE project_id = $1 AND date = $2', [pid, date]);
    const prevDayRow = prevDayRes.rows[0];
    let prevLv = {}, prevProg = {}, prevCosts = [], prevTeams = [];
    if (prevDayRow) {
      const [lvR, prR, coR, tmR, memR] = await Promise.all([
        client.query('SELECT manpower_id, level FROM install_v2_day_level_overrides WHERE day_id = $1', [prevDayRow.id]),
        client.query('SELECT line_id, pct::float FROM install_v2_day_prog WHERE day_id = $1', [prevDayRow.id]),
        client.query('SELECT id, kategori, deskripsi, qty::float, price::float FROM install_v2_day_costs WHERE day_id = $1', [prevDayRow.id]),
        client.query('SELECT id, team_id, hours::float FROM install_v2_day_teams WHERE day_id = $1', [prevDayRow.id]),
        client.query('SELECT dtm.day_team_id, dtm.manpower_id FROM install_v2_day_team_members dtm JOIN install_v2_day_teams dt ON dt.id = dtm.day_team_id WHERE dt.day_id = $1', [prevDayRow.id])
      ]);
      lvR.rows.forEach((r) => { prevLv[r.manpower_id] = r.level; });
      prR.rows.forEach((r) => { prevProg[r.line_id] = r.pct; });
      prevCosts = coR.rows;
      const memMap = {};
      memR.rows.forEach((r) => { (memMap[r.day_team_id] = memMap[r.day_team_id] || []).push(r.manpower_id); });
      prevTeams = tmR.rows.map((t) => ({ teamId: t.team_id, hours: t.hours, members: memMap[t.id] || [] }));
    }

    const [mpMetaR, lineMetaR, teamMetaR] = await Promise.all([
      client.query('SELECT id, name, level FROM install_v2_manpower WHERE project_id = $1', [pid]),
      client.query('SELECT id, code, area FROM install_v2_lines WHERE project_id = $1', [pid]),
      client.query('SELECT id, name FROM install_v2_teams WHERE project_id = $1', [pid])
    ]);
    const mpMeta = new Map(mpMetaR.rows.map((m) => [m.id, m]));
    const lineMeta = new Map(lineMetaR.rows.map((l) => [l.id, l]));
    const teamMeta = new Map(teamMetaR.rows.map((t) => [t.id, t]));
    const revNo = parseInt(d.rev, 10) || 0;

    // 1. Manpower daily role changes
    const allLvIds = new Set([...Object.keys(prevLv), ...Object.keys(d.lv || {})]);
    for (const mid of allLvIds) {
      const m = mpMeta.get(mid);
      const oldLv = prevLv[mid] || m?.level || '-';
      const newLv = (d.lv || {})[mid] || m?.level || '-';
      if (oldLv !== newLv) {
        await addAudit(client, pid, date, revNo, 'manpower', 'ubah', `Role ${m?.name || mid} pada ${date}: ${oldLv} → ${newLv}`, actorName);
      }
    }

    // 2. Team attendance / hours changes
    if (Array.isArray(d.teams)) {
      const oldTeamMap = new Map(prevTeams.map((t) => [t.teamId, t]));
      for (const t of d.teams) {
        const ot = oldTeamMap.get(t.teamId);
        const oldMembers = ot ? (ot.members || []) : [];
        const newMembers = t.members || [];
        const oldCnt = oldMembers.length;
        const newCnt = newMembers.length;
        const oldHrs = ot ? Number(ot.hours) : 8;
        const newHrs = Number(t.hours) || 0;
        const addedNames = newMembers.filter((id) => !oldMembers.includes(id)).map((id) => mpMeta.get(id)?.name || id);
        const removedNames = oldMembers.filter((id) => !newMembers.includes(id)).map((id) => mpMeta.get(id)?.name || id);
        const allNames = newMembers.map((id) => mpMeta.get(id)?.name || id);
        if (prevDayRow && (oldCnt !== newCnt || oldHrs !== newHrs || addedNames.length > 0 || removedNames.length > 0)) {
          const tName = teamMeta.get(t.teamId)?.name || 'Team';
          const parts = [];
          if (addedNames.length > 0) parts.push(`+${addedNames.length}: ${addedNames.join(', ')}`);
          if (removedNames.length > 0) parts.push(`-${removedNames.length}: ${removedNames.join(', ')}`);
          if (allNames.length > 0) parts.push(`anggota (${allNames.length}): ${allNames.join(', ')}`);
          const detailStr = parts.length > 0 ? ` [${parts.join(' | ')}]` : '';
          await addAudit(client, pid, date, revNo, 'team', 'ubah', `${tName}: ${oldCnt}→${newCnt} org${detailStr}, jam kerja ${oldHrs}→${newHrs}j`, actorName);
        }
      }
    }

    // 3. Progress changes
    const allLineIds = new Set([...Object.keys(prevProg), ...Object.keys(d.prog || {})]);
    for (const lid of allLineIds) {
      const oP = Number(prevProg[lid]) || 0;
      const nP = Number((d.prog || {})[lid]) || 0;
      if (Math.abs(oP - nP) > 0.0001) {
        const l = lineMeta.get(lid);
        await addAudit(client, pid, date, revNo, 'progress', oP === 0 ? 'tambah' : 'ubah', `Progres ${l?.code || lid}${l?.area ? ' (' + l.area + ')' : ''}: ${fmtPct(oP)} → ${fmtPct(nP)}`, actorName);
      }
    }

    // 4. Cost changes
    const oldCostMap = new Map(prevCosts.map((c) => [c.id, c]));
    const newCostMap = new Map((d.costs || []).map((c) => [c.id, c]));
    for (const c of (d.costs || [])) {
      const oc = oldCostMap.get(c.id);
      const nTot = (Number(c.qty) || 0) * (Number(c.price) || 0);
      if (!oc) {
        await addAudit(client, pid, date, revNo, 'cost', 'tambah', `Tambah biaya ${c.kategori}: ${c.desc || '-'} (${fmtRp(nTot)})`, actorName);
      } else {
        const oTot = (Number(oc.qty) || 0) * (Number(oc.price) || 0);
        if (oc.kategori !== c.kategori || oc.deskripsi !== (c.desc || '') || Math.abs(oTot - nTot) > 1) {
          await addAudit(client, pid, date, revNo, 'cost', 'ubah', `Ubah biaya ${c.kategori}: ${c.desc || '-'} (${fmtRp(oTot)} → ${fmtRp(nTot)})`, actorName);
        }
      }
    }
    for (const oc of prevCosts) {
      if (!newCostMap.has(oc.id)) {
        const oTot = (Number(oc.qty) || 0) * (Number(oc.price) || 0);
        await addAudit(client, pid, date, revNo, 'cost', 'hapus', `Hapus biaya ${oc.kategori}: ${oc.deskripsi || '-'} (${fmtRp(oTot)})`, actorName);
      }
    }

    // 5. Notes / Lock
    if (prevDayRow && (prevDayRow.cuaca !== (d.cuaca || '') || prevDayRow.catatan !== (d.catatan || '') || prevDayRow.kendala !== (d.kendala || '') || prevDayRow.besok !== (d.besok || ''))) {
      await addAudit(client, pid, date, revNo, 'note', 'ubah', `Catatan lapangan ${date} diperbarui`, actorName);
    } else if (!prevDayRow && d.savedAt) {
      await addAudit(client, pid, date, revNo, 'note', 'tambah', `Laporan harian ${date} disimpan`, actorName);
    }

        const dayUpsert = await client.query(
      `INSERT INTO install_v2_days (id, project_id, date, cuaca, catatan, kendala, besok, rev, saved_at, rev_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
       ON CONFLICT (project_id, date) DO UPDATE SET
         cuaca = EXCLUDED.cuaca, catatan = EXCLUDED.catatan, kendala = EXCLUDED.kendala, besok = EXCLUDED.besok,
         rev = EXCLUDED.rev, saved_at = EXCLUDED.saved_at, rev_at = EXCLUDED.rev_at, updated_at = NOW()
       RETURNING id`,
      [dayId, pid, date, d.cuaca || '', d.catatan || '', d.kendala || '', d.besok || '', parseInt(d.rev) || 0, d.savedAt || null, d.revAt || null]
    );
    const actualDayId = dayUpsert.rows[0].id;

    // Clear child tables
    await Promise.all([
      client.query('DELETE FROM install_v2_day_teams WHERE day_id = $1', [actualDayId]),
      client.query('DELETE FROM install_v2_day_prog WHERE day_id = $1', [actualDayId]),
      client.query('DELETE FROM install_v2_day_job_prog WHERE day_id = $1', [actualDayId]),
      client.query('DELETE FROM install_v2_day_level_overrides WHERE day_id = $1', [actualDayId]),
      client.query('DELETE FROM install_v2_day_hse_scopes WHERE day_id = $1', [actualDayId]),
      client.query('DELETE FROM install_v2_day_manpower_status WHERE day_id = $1', [actualDayId]),
      client.query('DELETE FROM install_v2_day_costs WHERE day_id = $1', [actualDayId]),
      client.query('DELETE FROM install_v2_day_revisions WHERE day_id = $1', [actualDayId])
    ]);

    if (Array.isArray(d.teams)) {
      for (const t of d.teams) {
        const dtId = `${actualDayId}_${t.teamId}`;
        await client.query('INSERT INTO install_v2_day_teams (id, day_id, team_id, hours) VALUES ($1, $2, $3, $4)', [dtId, actualDayId, t.teamId, Number(t.hours) || 0]);
        for (const mid of (t.members || [])) {
          await client.query('INSERT INTO install_v2_day_team_members (day_team_id, manpower_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [dtId, mid]);
        }
        for (const lid of (t.lines || [])) {
          await client.query('INSERT INTO install_v2_day_team_lines (day_team_id, line_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [dtId, lid]);
        }
      }
    }

    for (const [lid, pct] of Object.entries(d.prog || {})) {
      if (Number(pct) > 0) {
        await client.query('INSERT INTO install_v2_day_prog (day_id, line_id, pct) VALUES ($1, $2, $3)', [actualDayId, lid, Number(pct)]);
      }
    }

    for (const [lid, jobs] of Object.entries(d.jp || {})) {
      for (const [jid, pct] of Object.entries(jobs || {})) {
        if (Number(pct) > 0) {
          await client.query('INSERT INTO install_v2_day_job_prog (day_id, line_id, job_id, pct) VALUES ($1, $2, $3, $4)', [actualDayId, lid, jid, Number(pct)]);
        }
      }
    }

    for (const [mid, level] of Object.entries(d.lv || {})) {
      if (level) {
        await client.query('INSERT INTO install_v2_day_level_overrides (day_id, manpower_id, level) VALUES ($1, $2, $3)', [actualDayId, mid, level]);
      }
    }

    for (const [mid, status] of Object.entries(d.mpStatus || {})) {
      if (status === 'off' || status === 'finished') {
        await client.query('INSERT INTO install_v2_day_manpower_status (day_id, manpower_id, status) VALUES ($1, $2, $3)', [actualDayId, mid, status]);
      }
    }

    for (const [mid, scope] of Object.entries(d.hse || {})) {
      if (scope === 'all') {
        await client.query('INSERT INTO install_v2_day_hse_scopes (id, day_id, manpower_id, scope_type, line_id) VALUES ($1, $2, $3, $4, NULL)', [`${actualDayId}_${mid}_all`, actualDayId, mid, 'all']);
      } else if (Array.isArray(scope)) {
        for (const lid of scope) {
          await client.query('INSERT INTO install_v2_day_hse_scopes (id, day_id, manpower_id, scope_type, line_id) VALUES ($1, $2, $3, $4, $5)', [`${actualDayId}_${mid}_${lid}`, actualDayId, mid, 'some', lid]);
        }
      }
    }

    for (const c of (d.costs || [])) {
      await client.query(
        'INSERT INTO install_v2_day_costs (id, day_id, no, kategori, deskripsi, qty, price) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [c.id, actualDayId, c.no || '', c.kategori || 'Lain-lain', c.desc || '', Number(c.qty) || 0, Number(c.price) || 0]
      );
    }

    for (const r of (d.revs || [])) {
      const s = r.snap || {};
      await client.query(
        'INSERT INTO install_v2_day_revisions (id, day_id, rev, rev_at, cuaca, catatan, kendala, besok) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
        [`${actualDayId}_rev_${r.rev}`, actualDayId, parseInt(r.rev) || 0, r.ts || Date.now(), s.cuaca || '', s.catatan || '', s.kendala || '', s.besok || '']
      );
    }

    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('PUT /projects/:id/days/:date error:', err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.delete('/projects/:id/days/:date', async (req, res) => {
  if (!(await hasPerm(req, 'daily_progress_delete')) && !(await hasPerm(req, 'install_project_delete'))) {
    return res.status(403).json({ error: 'Akses ditolak: butuh izin daily_progress_delete' });
  }
  if (!(await canAccessProject(req, req.params.id))) {
    return res.status(403).json({ error: 'Akses ditolak: bukan proyek Anda' });
  }
  try {
    await pool.query('DELETE FROM install_v2_days WHERE project_id = $1 AND date = $2', [req.params.id, req.params.date]);
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /projects/:id/days/:date error:', err);
    res.status(500).json({ error: err.message });
  }
});

router.get('/projects/:id/audit-logs', async (req, res) => {
  if (!(await canAccessProject(req, req.params.id))) {
    return res.status(403).json({ error: 'Akses ditolak: tidak memiliki akses ke proyek ini' });
  }
  try {
    const { rows } = await pool.query(
      'SELECT id, project_id, day_date, rev, category, action, summary, actor_name, created_at FROM install_v2_audit_logs WHERE project_id = $1 ORDER BY created_at DESC LIMIT 200',
      [req.params.id]
    );
    res.json(rows.map((r) => ({ ...r, day_date: r.day_date ? toDateStr(r.day_date) : null })));
  } catch (err) {
    console.error('GET /projects/:id/audit-logs error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// EVIDENCE (MinIO bucket: installation-project)
// ============================================================================

router.get('/projects/:id/evidences', async (req, res) => {
  if (!(await canAccessProject(req, req.params.id))) {
    return res.status(403).json({ error: 'Akses ditolak: tidak memiliki akses ke proyek ini' });
  }
  try {
    const { rows } = await pool.query(
      `SELECT ${EVIDENCE_COLS} FROM install_v2_evidences WHERE project_id = $1 ORDER BY created_at, id`,
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    console.error('GET evidences error:', err);
    res.status(500).json({ error: err.message });
  }
});

router.get('/projects/:id/evidences/:evId/file', async (req, res) => {
  if (!(await canAccessProject(req, req.params.id))) {
    return res.status(403).json({ error: 'Akses ditolak: tidak memiliki akses ke proyek ini' });
  }
  try {
    const { rows } = await pool.query(
      'SELECT object_key, mime_type FROM install_v2_evidences WHERE id = $1 AND project_id = $2',
      [req.params.evId, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Evidence tidak ditemukan' });
    const obj = await minioClient.send(new GetObjectCommand({ Bucket: EVIDENCE_BUCKET, Key: rows[0].object_key }));
    const body = Buffer.from(await obj.Body.transformToByteArray());
    res.set({ 'Content-Type': rows[0].mime_type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400' });
    res.send(body);
  } catch (err) {
    console.error('GET evidence file error:', err);
    res.status(502).json({ error: 'Gagal mengambil file dari MinIO: ' + err.message });
  }
});

router.post('/projects/:id/evidences', async (req, res) => {
  const pid = req.params.id;
  if (!(await canEditDaily(req))) {
    return res.status(403).json({ error: 'Akses ditolak: butuh izin daily_progress_create atau daily_progress_edit' });
  }
  if (!(await canAccessProject(req, pid))) {
    return res.status(403).json({ error: 'Akses ditolak: bukan proyek Anda' });
  }
  const { date, kind, ref_id: refId, ref_label: refLabel, file_name: fileName, data } = req.body || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !['progress', 'cost'].includes(kind) || !refId || typeof data !== 'string') {
    return res.status(400).json({ error: 'Data evidence tidak lengkap' });
  }
  const buffer = Buffer.from(data.replace(/^data:[^,]*,/, ''), 'base64');
  if (buffer.length > EVIDENCE_MAX_BYTES) return res.status(413).json({ error: 'Ukuran file maksimal 10 MB' });
  const type = sniffEvidence(buffer);
  if (!type) return res.status(415).json({ error: 'Format file harus JPG, PNG, WEBP, atau PDF' });
  try {
    const proj = await pool.query('SELECT no, status FROM install_v2_projects WHERE id = $1', [pid]);
    if (!proj.rows.length) return res.status(404).json({ error: 'Project tidak ditemukan' });
    if (proj.rows[0].status === 'closed') return res.status(409).json({ error: 'Project sudah Closed, evidence tidak bisa diubah' });

    const id = 'ev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
    const label = String(refLabel || refId).slice(0, 120);
    const name = String(fileName || 'evidence').slice(0, 200);
    const folder = kind === 'progress' ? 'progres' : 'biaya';
    const key = `${cleanSegment(proj.rows[0].no, pid)}/${date}/${folder}/${cleanSegment(label, 'item')}/${id}_${cleanSegment(name.replace(/\.[^.]+$/, ''), 'evidence')}.${type.ext}`;
    const actor = actorOf(req);

    await minioClient.send(new PutObjectCommand({ Bucket: EVIDENCE_BUCKET, Key: key, Body: buffer, ContentType: type.mime }));
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `INSERT INTO install_v2_evidences (id, project_id, day_date, kind, ref_id, file_name, object_key, mime_type, file_size, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING ${EVIDENCE_COLS}`,
        [id, pid, date, kind, String(refId), name, key, type.mime, buffer.length, actor]
      );
      await addAudit(client, pid, date, 0, 'evidence', 'tambah', `Upload evidence ${folder} ${label}: ${name}`, actor);
      await client.query('COMMIT');
      res.status(201).json(rows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      await minioClient.send(new DeleteObjectCommand({ Bucket: EVIDENCE_BUCKET, Key: key })).catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('POST evidence error:', err);
    res.status(500).json({ error: 'Gagal mengunggah evidence: ' + err.message });
  }
});

router.delete('/projects/:id/evidences/:evId', async (req, res) => {
  const pid = req.params.id;
  if (!(await canEditDaily(req))) {
    return res.status(403).json({ error: 'Akses ditolak: butuh izin daily_progress_create atau daily_progress_edit' });
  }
  if (!(await canAccessProject(req, pid))) {
    return res.status(403).json({ error: 'Akses ditolak: bukan proyek Anda' });
  }
  try {
    const { rows } = await pool.query(
      `SELECT e.object_key, e.file_name, e.kind, e.day_date::text AS date, p.status
         FROM install_v2_evidences e JOIN install_v2_projects p ON p.id = e.project_id
        WHERE e.id = $1 AND e.project_id = $2`,
      [req.params.evId, pid]
    );
    if (!rows.length) return res.status(404).json({ error: 'Evidence tidak ditemukan' });
    const ev = rows[0];
    if (ev.status === 'closed') return res.status(409).json({ error: 'Project sudah Closed, evidence tidak bisa diubah' });
    await minioClient.send(new DeleteObjectCommand({ Bucket: EVIDENCE_BUCKET, Key: ev.object_key }));
    await pool.query('DELETE FROM install_v2_evidences WHERE id = $1', [req.params.evId]);
    await addAudit(pool, pid, ev.date, 0, 'evidence', 'hapus', `Hapus evidence ${ev.kind === 'progress' ? 'progres' : 'biaya'}: ${ev.file_name}`, actorOf(req));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE evidence error:', err);
    res.status(500).json({ error: 'Gagal menghapus evidence: ' + err.message });
  }
});

export default router;
