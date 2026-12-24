import express from 'express';
import cors from 'cors';
import pkg from 'pg';
const { Pool, types } = pkg;

// Override pg driver: kembalikan DATE (OID 1082) sebagai string 'YYYY-MM-DD'
// tanpa konversi ke JavaScript Date object (yang menyebabkan timezone shift UTC vs WIB)
types.setTypeParser(1082, (val) => val);
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import userRoutes from './routes/userRoutes.js';
import installationProjectsRoutes from './routes/installationProjectsRoutes.js';
import installProjectV2Routes from './routes/installProjectV2Routes.js';
import manpowerRoutes from './routes/manpowerRoutes.js';
import dailyProgressRoutes from './routes/dailyProgressRoutes.js';
import costProjectRoutes from './routes/costProjectRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import activityLogsRoutes from './routes/activityLogsRoutes.js';
import surveyEngineRoutes from './routes/surveyEngineRoutes.js';
import { surveyRoutes } from './survey-kepuasan/master.js';
import recoveryRoutes from './routes/recoveryRoutes.js';
import industrialMappingRoutes from './routes/industrialMappingRoutes.js';
import purchasingRoutes from './routes/purchasingRoutes.js';
//test
import { createAuthLogMiddleware } from './middleware/authLogMiddleware.js';
import { getUserPermissionScope } from './utils/dataScopeHelper.js';

// Load environment variables from .env
dotenv.config();

const app = express();
const port = process.env.BACKEND_PORT || 8400;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Database configuration
const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_DATABASE || 'db_aqpa_indonesia',
  user: process.env.DB_USERNAME || 'postgres',
  password: String(process.env.DB_PASSWORD || 'postgres'),
});

// Test DB Connection & Ensure Idempotency Key Support
pool.connect(async (err, client, release) => {
  if (err) {
    return console.error('Error acquiring client', err.stack);
  }
  console.log('Berhasil terhubung ke database PostgreSQL!');
  try {
    await client.query(`
      ALTER TABLE daily_activity_sales 
      ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(100);
    `);
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_act_sales_idempotency 
      ON daily_activity_sales (idempotency_key) 
      WHERE idempotency_key IS NOT NULL;
    `);
    console.log('Idempotency schema for daily_activity_sales is verified.');
  } catch (schemaErr) {
    console.warn('Note: Idempotency column/index check:', schemaErr.message);
  } finally {
    release();
  }
});

// Secret for JWT
const JWT_SECRET = process.env.JWT_SECRET || 'rahasia_negara_aqpa';

// Gunakan Middleware Global untuk Auth dan Log Aktivitas
app.use(createAuthLogMiddleware(pool, JWT_SECRET));

// Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/global-logs/page-view', async (req, res) => {
  try {
    const { url, title } = req.body;
    // req.user di set oleh authLogMiddleware jika menggunakan fungsi verify manual
    // namun kita bisa bypass dan pakai middleware langsung atau ambil dari token
    const authHeader = req.headers.authorization;
    let username = 'Unauthenticated';
    let userId = null;
    let token = null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'rahasia');
        userId = decoded.id;
        username = decoded.name || decoded.email || 'User';
      } catch (err) { }
    }

    if (username === 'Unauthenticated') {
      return res.status(200).json({ success: true, message: 'Ignored unauthenticated' });
    }

    const ip = req.headers['x-forwarded-for'] || req.connection.remoteAddress || req.ip;
    let cleanIp = ip === '::1' ? '127.0.0.1' : ip;
    if (cleanIp.includes('::ffff:')) cleanIp = cleanIp.split('::ffff:')[1];

    const action = 'PAGE VIEW';
    let module = 'SYSTEM';
    if (url.includes('/marketing')) module = 'MARKETING';
    else if (url.includes('/install-project')) module = 'INSTALLATION';
    else if (url.includes('/master-admin')) module = 'MASTER DATA';
    else if (url.includes('/portal')) module = 'PORTAL';

    const description = `Membuka halaman: ${title} (${url})`;

    await pool.query(
      `INSERT INTO log_activity_all (user_id, username, action, module, description, ip_address, token_used) 
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [userId, username, action, module, description, cleanIp, token]
    );

    res.status(200).json({ success: true });
  } catch (err) {
    console.error('Failed to log page view:', err);
    res.status(500).json({ error: 'Failed' });
  }
});

app.get('/api/global-logs', async (req, res) => {
  try {
    const user = req.user; // populated by authLogMiddleware

    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    let query = `
      SELECT l.*, j.level as user_level, u.divisi_id
      FROM log_activity_all l
      LEFT JOIN users u ON u.id = l.user_id
      LEFT JOIN jabatans j ON j.id = u.jabatan_id
    `;
    const params = [];

    // Jika Admin (27) atau Super Admin (1), bisa lihat semua
    if (user.jabatan_id === 1 || user.jabatan_id === 27 || user.role === 'admin') {
      query += ` ORDER BY l.created_at DESC, l.id DESC LIMIT 1000`;
    } else {
      // Jika user biasa, filter berdasarkan divisi dan level jabatan
      // - Staff (level 1): hanya dirinya sendiri
      // - Leader (level 2): dirinya dan staff (level 1) di divisinya
      // - SPV (level 3): dirinya, leader, staff di divisinya
      // - Manager (level 4): dirinya, SPV, leader, staff di divisinya
      query += ` 
        WHERE l.user_id = $1 
           OR (u.divisi_id = $2 AND j.level < $3)
        ORDER BY l.created_at DESC, l.id DESC 
        LIMIT 1000
      `;
      // We need user.level. Since req.user might not have level, let's fetch it if not available?
      // Actually, we can fetch user's level and divisi from DB directly to be safe.
      const userRes = await pool.query(
        'SELECT u.divisi_id, j.level FROM users u LEFT JOIN jabatans j ON j.id = u.jabatan_id WHERE u.id = $1',
        [user.id]
      );

      const divisiId = userRes.rows[0]?.divisi_id;
      const userLevel = userRes.rows[0]?.level || 1;

      params.push(user.id, divisiId, userLevel);
    }

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch global logs' });
  }
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Email/Username dan Password harus diisi!' });
  }

  try {
    // Check if input is email or username
    const isEmail = email.includes('@');
    let queryText = '';

    if (isEmail) {
      queryText = `
        SELECT u.*, d.kode_divisi, d.nama_divisi as divisi, j.nama_jabatan as jabatan,
               COALESCE(
                 (SELECT json_agg(json_build_object('id', aj.id, 'nama_jabatan', aj.nama_jabatan))
                  FROM user_additional_roles uar
                  JOIN jabatans aj ON uar.jabatan_id = aj.id
                  WHERE uar.user_id = u.id), '[]'::json
               ) as additional_roles_data,
               COALESCE(
                 (SELECT json_agg(DISTINCT p.nama_permission)
                  FROM (
                    SELECT permission_id FROM divisi_permissions WHERE divisi_id = u.divisi_id
                    UNION
                    SELECT permission_id FROM jabatan_permissions WHERE jabatan_id = u.jabatan_id AND (divisi_id = u.divisi_id OR divisi_id IS NULL) AND (divisi_id = u.divisi_id OR divisi_id IS NULL) AND (divisi_id = u.divisi_id OR divisi_id IS NULL)
                    UNION
                    SELECT jp.permission_id FROM user_additional_roles uar 
                      JOIN jabatan_permissions jp ON jp.jabatan_id = uar.jabatan_id 
                      WHERE uar.user_id = u.id AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL) AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
                    UNION
                    SELECT permission_id FROM user_permissions WHERE user_id = u.id
                  ) all_perms
                  JOIN permissions p ON p.id = all_perms.permission_id
                 ), '[]'::json
               ) as permissions,
               COALESCE(
                 (SELECT json_agg(DISTINCT p.nama_permission)
                  FROM user_permissions up
                  JOIN permissions p ON p.id = up.permission_id
                  WHERE up.user_id = u.id
                 ), '[]'::json
               ) as explicit_bypass_permissions,
               COALESCE(
                 (SELECT json_agg(DISTINCT p.nama_permission)
                  FROM divisi_permissions dp
                  JOIN permissions p ON p.id = dp.permission_id
                  WHERE dp.divisi_id = u.divisi_id
                 ), '[]'::json
               ) as divisi_permissions,
               COALESCE(
                 (SELECT json_object_agg(p.nama_permission, scoped.max_scope)
                  FROM (
                    SELECT all_p.permission_id,
                           COALESCE(
                             -- Prioritas 1: User Direct Exception (user_permissions)
                             (SELECT up.data_scope 
                              FROM user_permissions up 
                              WHERE up.user_id = u.id AND up.permission_id = all_p.permission_id 
                              LIMIT 1),
                             -- Prioritas 2: Jabatan & Additional Roles
                             (SELECT CASE 
                                       WHEN bool_or(jp.data_scope = 'ALL') THEN 'ALL'
                                       WHEN bool_or(jp.data_scope = 'DIVISION') THEN 'DIVISION'
                                       ELSE 'OWN'
                                     END
                              FROM jabatan_permissions jp
                              WHERE (jp.jabatan_id = u.jabatan_id OR jp.jabatan_id IN (SELECT jabatan_id FROM user_additional_roles WHERE user_id = u.id))
                                AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
                                AND jp.permission_id = all_p.permission_id),
                             -- Prioritas 3: Default DIVISION jika dari divisi_permissions
                             'DIVISION'
                           ) as max_scope
                    FROM (
                      SELECT permission_id FROM divisi_permissions WHERE divisi_id = u.divisi_id
                      UNION
                      SELECT permission_id FROM jabatan_permissions WHERE jabatan_id = u.jabatan_id AND (divisi_id = u.divisi_id OR divisi_id IS NULL) AND (divisi_id = u.divisi_id OR divisi_id IS NULL)
                      UNION
                      SELECT jp.permission_id FROM user_additional_roles uar JOIN jabatan_permissions jp ON jp.jabatan_id = uar.jabatan_id WHERE uar.user_id = u.id AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
                      UNION
                      SELECT permission_id FROM user_permissions WHERE user_id = u.id
                    ) all_p
                  ) scoped
                  JOIN permissions p ON p.id = scoped.permission_id
                 ), '{}'::json
               ) as permission_scopes
        FROM users u
        LEFT JOIN divisis d ON u.divisi_id = d.id
        LEFT JOIN jabatans j ON u.jabatan_id = j.id
        WHERE u.email = $1
      `;
    } else {
      queryText = `
        SELECT u.*, d.kode_divisi, d.nama_divisi as divisi, j.nama_jabatan as jabatan,
               COALESCE(
                 (SELECT json_agg(json_build_object('id', aj.id, 'nama_jabatan', aj.nama_jabatan))
                  FROM user_additional_roles uar
                  JOIN jabatans aj ON uar.jabatan_id = aj.id
                  WHERE uar.user_id = u.id), '[]'::json
               ) as additional_roles_data,
               COALESCE(
                 (SELECT json_agg(DISTINCT p.nama_permission)
                  FROM (
                    SELECT permission_id FROM divisi_permissions WHERE divisi_id = u.divisi_id
                    UNION
                    SELECT permission_id FROM jabatan_permissions WHERE jabatan_id = u.jabatan_id AND (divisi_id = u.divisi_id OR divisi_id IS NULL) AND (divisi_id = u.divisi_id OR divisi_id IS NULL)
                    UNION
                    SELECT jp.permission_id FROM user_additional_roles uar 
                      JOIN jabatan_permissions jp ON jp.jabatan_id = uar.jabatan_id 
                      WHERE uar.user_id = u.id AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
                    UNION
                    SELECT permission_id FROM user_permissions WHERE user_id = u.id
                  ) all_perms
                  JOIN permissions p ON p.id = all_perms.permission_id
                 ), '[]'::json
               ) as permissions,
               COALESCE(
                 (SELECT json_agg(DISTINCT p.nama_permission)
                  FROM user_permissions up
                  JOIN permissions p ON p.id = up.permission_id
                  WHERE up.user_id = u.id
                 ), '[]'::json
               ) as explicit_bypass_permissions,
               COALESCE(
                 (SELECT json_agg(DISTINCT p.nama_permission)
                  FROM divisi_permissions dp
                  JOIN permissions p ON p.id = dp.permission_id
                  WHERE dp.divisi_id = u.divisi_id
                 ), '[]'::json
               ) as divisi_permissions,
               COALESCE(
                 (SELECT json_object_agg(p.nama_permission, scoped.max_scope)
                  FROM (
                    SELECT all_p.permission_id,
                           COALESCE(
                             -- Prioritas 1: User Direct Exception (user_permissions)
                             (SELECT up.data_scope 
                              FROM user_permissions up 
                              WHERE up.user_id = u.id AND up.permission_id = all_p.permission_id 
                              LIMIT 1),
                             -- Prioritas 2: Jabatan & Additional Roles
                             (SELECT CASE 
                                       WHEN bool_or(jp.data_scope = 'ALL') THEN 'ALL'
                                       WHEN bool_or(jp.data_scope = 'DIVISION') THEN 'DIVISION'
                                       ELSE 'OWN'
                                     END
                              FROM jabatan_permissions jp
                              WHERE (jp.jabatan_id = u.jabatan_id OR jp.jabatan_id IN (SELECT jabatan_id FROM user_additional_roles WHERE user_id = u.id))
                                AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
                                AND jp.permission_id = all_p.permission_id),
                             -- Prioritas 3: Default DIVISION jika dari divisi_permissions
                             'DIVISION'
                           ) as max_scope
                    FROM (
                      SELECT permission_id FROM divisi_permissions WHERE divisi_id = u.divisi_id
                      UNION
                      SELECT permission_id FROM jabatan_permissions WHERE jabatan_id = u.jabatan_id AND (divisi_id = u.divisi_id OR divisi_id IS NULL) AND (divisi_id = u.divisi_id OR divisi_id IS NULL)
                      UNION
                      SELECT jp.permission_id FROM user_additional_roles uar JOIN jabatan_permissions jp ON jp.jabatan_id = uar.jabatan_id WHERE uar.user_id = u.id AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
                      UNION
                      SELECT permission_id FROM user_permissions WHERE user_id = u.id
                    ) all_p
                  ) scoped
                  JOIN permissions p ON p.id = scoped.permission_id
                 ), '{}'::json
               ) as permission_scopes
        FROM users u
        LEFT JOIN divisis d ON u.divisi_id = d.id
        LEFT JOIN jabatans j ON u.jabatan_id = j.id
        WHERE u.username = $1
      `;
    }

    const result = await pool.query(queryText, [email]);

    if (result.rows.length === 0) {
      return res.status(401).json({ message: 'Email/Username tidak ditemukan!' });
    }

    const user = result.rows[0];

    // Cek apakah user aktif
    if (user.is_active === false) {
      return res.status(403).json({ message: 'Akun Anda telah dinonaktifkan. Silakan hubungi admin.' });
    }

    // Verifikasi password (Mendukung hash bcrypt dan plaintext lama)
    let isMatch = false;
    if (user.password && user.password.startsWith('$2')) {
      // Password sudah berupa bcrypt hash
      isMatch = await bcrypt.compare(password, user.password);
    } else {
      // Password masih berupa plain text
      isMatch = (password === user.password);
    }

    if (!isMatch) {
      return res.status(401).json({ message: 'Password salah!' });
    }

    // Generate JWT token
    const token = jwt.sign(
      { id: user.id, name: user.name, email: user.email, jabatan_id: user.jabatan_id },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    // Hilangkan field password sebelum dikirim ke frontend
    const { password: _, ...userData } = user;

    res.json({
      message: 'Login berhasil!',
      token,
      user: userData
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Terjadi kesalahan pada server backend!' });
  }
});

// Endpoint untuk mengambil profil dan permissions terbaru user yang sedang login
app.get('/api/me', async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  try {
    const queryText = `
        SELECT u.*, d.kode_divisi, d.nama_divisi as divisi, j.nama_jabatan as jabatan,
               COALESCE(
                 (SELECT json_agg(json_build_object('id', aj.id, 'nama_jabatan', aj.nama_jabatan))
                  FROM user_additional_roles uar
                  JOIN jabatans aj ON uar.jabatan_id = aj.id
                  WHERE uar.user_id = u.id), '[]'::json
               ) as additional_roles_data,
               COALESCE(
                 (SELECT json_agg(DISTINCT p.nama_permission)
                  FROM (
                    SELECT permission_id FROM divisi_permissions WHERE divisi_id = u.divisi_id
                    UNION
                    SELECT permission_id FROM jabatan_permissions WHERE jabatan_id = u.jabatan_id AND (divisi_id = u.divisi_id OR divisi_id IS NULL) AND (divisi_id = u.divisi_id OR divisi_id IS NULL)
                    UNION
                    SELECT jp.permission_id FROM user_additional_roles uar 
                      JOIN jabatan_permissions jp ON jp.jabatan_id = uar.jabatan_id 
                      WHERE uar.user_id = u.id AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
                    UNION
                    SELECT permission_id FROM user_permissions WHERE user_id = u.id
                  ) all_perms
                  JOIN permissions p ON p.id = all_perms.permission_id
                 ), '[]'::json
               ) as permissions,
               COALESCE(
                 (SELECT json_agg(DISTINCT p.nama_permission)
                  FROM user_permissions up
                  JOIN permissions p ON p.id = up.permission_id
                  WHERE up.user_id = u.id
                 ), '[]'::json
               ) as explicit_bypass_permissions,
               COALESCE(
                 (SELECT json_agg(DISTINCT p.nama_permission)
                  FROM divisi_permissions dp
                  JOIN permissions p ON p.id = dp.permission_id
                  WHERE dp.divisi_id = u.divisi_id
                 ), '[]'::json
               ) as divisi_permissions,
               COALESCE(
                 (SELECT json_object_agg(p.nama_permission, scoped.max_scope)
                  FROM (
                    SELECT all_p.permission_id,
                           COALESCE(
                             -- Prioritas 1: User Direct Exception (user_permissions)
                             (SELECT up.data_scope 
                              FROM user_permissions up 
                              WHERE up.user_id = u.id AND up.permission_id = all_p.permission_id 
                              LIMIT 1),
                             -- Prioritas 2: Jabatan & Additional Roles
                             (SELECT CASE 
                                       WHEN bool_or(jp.data_scope = 'ALL') THEN 'ALL'
                                       WHEN bool_or(jp.data_scope = 'DIVISION') THEN 'DIVISION'
                                       ELSE 'OWN'
                                     END
                              FROM jabatan_permissions jp
                              WHERE (jp.jabatan_id = u.jabatan_id OR jp.jabatan_id IN (SELECT jabatan_id FROM user_additional_roles WHERE user_id = u.id))
                                AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
                                AND jp.permission_id = all_p.permission_id),
                             -- Prioritas 3: Default DIVISION jika dari divisi_permissions
                             'DIVISION'
                           ) as max_scope
                    FROM (
                      SELECT permission_id FROM divisi_permissions WHERE divisi_id = u.divisi_id
                      UNION
                      SELECT permission_id FROM jabatan_permissions WHERE jabatan_id = u.jabatan_id AND (divisi_id = u.divisi_id OR divisi_id IS NULL) AND (divisi_id = u.divisi_id OR divisi_id IS NULL)
                      UNION
                      SELECT jp.permission_id FROM user_additional_roles uar JOIN jabatan_permissions jp ON jp.jabatan_id = uar.jabatan_id WHERE uar.user_id = u.id AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL)
                      UNION
                      SELECT permission_id FROM user_permissions WHERE user_id = u.id
                    ) all_p
                  ) scoped
                  JOIN permissions p ON p.id = scoped.permission_id
                 ), '{}'::json
               ) as permission_scopes
        FROM users u
        LEFT JOIN divisis d ON u.divisi_id = d.id
        LEFT JOIN jabatans j ON u.jabatan_id = j.id
        WHERE u.id = $1
    `;
    const result = await pool.query(queryText, [req.user.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'User tidak ditemukan' });
    }

    const user = result.rows[0];
    const { password: _, ...userData } = user;

    res.json({ user: userData });
  } catch (error) {
    console.error('Fetch me error:', error);
    res.status(500).json({ message: 'Terjadi kesalahan pada server' });
  }
});

app.get('/api/divisis', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM divisis ORDER BY id ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/jabatans', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM jabatans ORDER BY id ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Users API Route (Modular)
app.use('/api/users', userRoutes(pool));

// Sales Team API
app.get('/api/sales', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT u.id, u.name, u.email, j.nama_jabatan,
             COALESCE(
               json_agg(
                 json_build_object('id', c.id, 'no_akun', c.no_akun, 'nama_customer', c.nama_customer, 'site_kota', c.site_kota)
               ) FILTER (WHERE c.id IS NOT NULL), 
             '[]') AS assigned_customers
      FROM users u
      JOIN divisis d ON u.divisi_id = d.id
      JOIN jabatans j ON u.jabatan_id = j.id
      LEFT JOIN sales_customers sc ON u.id = sc.sales_id
      LEFT JOIN customers c ON sc.customer_id = c.id
      WHERE d.kode_divisi = 'SLS'
      GROUP BY u.id, j.nama_jabatan
      ORDER BY u.name ASC
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users/bulk', async (req, res) => {
  const users = req.body;
  try {
    await pool.query('BEGIN');

    for (const u of users) {
      const { name, username, email, password, is_active, divisi_id, jabatan_id, additional_roles } = u;

      if (!username) continue; // Wajib ada username

      let userId;
      const existingUser = await pool.query('SELECT id FROM users WHERE username = $1 LIMIT 1', [username]);

      if (existingUser.rows.length > 0) {
        // Update user
        const updateParams = [name, email, is_active, divisi_id || null, jabatan_id || null, username];
        let queryStr = 'UPDATE users SET name=$1, email=$2, is_active=$3, divisi_id=$4, jabatan_id=$5';

        if (password) {
          queryStr += ', password=$7 WHERE username=$6 RETURNING id';
          updateParams.push(password); // Catatan: Sebaiknya di-hash jika ada sistem hashing (bcrypt)
        } else {
          queryStr += ' WHERE username=$6 RETURNING id';
        }

        const updated = await pool.query(queryStr, updateParams);
        userId = updated.rows[0].id;
      } else {
        // Insert user
        const inserted = await pool.query(
          'INSERT INTO users (name, username, email, password, is_active, divisi_id, jabatan_id) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
          [name, username, email, password || 'password123', is_active !== undefined ? is_active : true, divisi_id || null, jabatan_id || null]
        );
        userId = inserted.rows[0].id;
      }

      if (additional_roles && Array.isArray(additional_roles) && additional_roles.length > 0) {
        await pool.query('DELETE FROM user_additional_roles WHERE user_id = $1', [userId]);
        for (const roleId of additional_roles) {
          if (!isNaN(roleId)) {
            await pool.query(
              'INSERT INTO user_additional_roles (user_id, jabatan_id) VALUES ($1, $2)',
              [userId, roleId]
            );
          }
        }
      }
    }

    await pool.query('COMMIT');
    res.status(201).json({ message: 'Bulk import users successful' });
  } catch (err) {
    await pool.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

// Customers API
app.get('/api/customers', async (req, res) => {
  try {
    const { sales_id } = req.query;

    let query = `
      SELECT c.*, 
             COALESCE(
               json_agg(
                 json_build_object('id', u.id, 'name', u.name)
               ) FILTER (WHERE u.id IS NOT NULL), 
             '[]') AS assigned_sales
      FROM customers c
      LEFT JOIN sales_customers sc ON c.id = sc.customer_id
      LEFT JOIN users u ON sc.sales_id = u.id
    `;
    let values = [];

    if (sales_id) {
      query += ` WHERE EXISTS (SELECT 1 FROM sales_customers sc2 WHERE sc2.customer_id = c.id AND sc2.sales_id = $1) `;
      values.push(sales_id);
    }

    query += `
      GROUP BY c.id
      ORDER BY c.id DESC
    `;

    const result = await pool.query(query, values);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customers', async (req, res) => {
  const { no_akun, nama_customer, site_kota, sales_ids, status, note } = req.body;
  try {
    await pool.query('BEGIN');

    const custResult = await pool.query(
      'INSERT INTO customers (no_akun, nama_customer, site_kota, status, note) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [no_akun, nama_customer, JSON.stringify(site_kota), status || 'pending', note || null]
    );
    const newCust = custResult.rows[0];

    if (sales_ids && sales_ids.length > 0) {
      for (const salesId of sales_ids) {
        await pool.query(
          'INSERT INTO sales_customers (sales_id, customer_id) VALUES ($1, $2)',
          [salesId, newCust.id]
        );
      }
    }

    await pool.query('COMMIT');
    res.status(201).json(newCust);
  } catch (err) {
    await pool.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customers/bulk', async (req, res) => {
  const customers = req.body;
  try {
    await pool.query('BEGIN');

    for (const cust of customers) {
      const { no_akun, nama_customer, site_kota, sales_ids, status, note } = cust;

      let custId;

      if (no_akun) {
        // Cek apakah no_akun sudah ada
        const existingCust = await pool.query('SELECT id FROM customers WHERE no_akun = $1 LIMIT 1', [no_akun]);

        if (existingCust.rows.length > 0) {
          // Update data jika sudah ada
          const updated = await pool.query(
            'UPDATE customers SET nama_customer=$1, site_kota=$2, status=$3, note=$4, updated_at=CURRENT_TIMESTAMP WHERE no_akun=$5 RETURNING id',
            [nama_customer, JSON.stringify(site_kota || []), status || 'approved', note || null, no_akun]
          );
          custId = updated.rows[0].id;

          // Hapus relasi sales lama sebelum insert yang baru
          await pool.query('DELETE FROM sales_customers WHERE customer_id = $1', [custId]);
        }
      }

      // Jika no_akun tidak ada / customer belum ada, insert baru
      if (!custId) {
        const inserted = await pool.query(
          'INSERT INTO customers (no_akun, nama_customer, site_kota, status, note) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [no_akun, nama_customer, JSON.stringify(site_kota || []), status || 'approved', note || null]
        );
        custId = inserted.rows[0].id;
      }

      // Masukkan relasi sales_customers
      if (sales_ids && sales_ids.length > 0) {
        for (const salesId of sales_ids) {
          await pool.query(
            'INSERT INTO sales_customers (sales_id, customer_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [salesId, custId]
          );
        }
      }
    }

    await pool.query('COMMIT');
    res.status(201).json({ message: 'Bulk insert success' });
  } catch (err) {
    await pool.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/customers/:id', async (req, res) => {
  const { id } = req.params;
  const { no_akun, nama_customer, site_kota, sales_ids, note } = req.body;
  try {
    await pool.query('BEGIN');

    const custResult = await pool.query(
      'UPDATE customers SET no_akun=$1, nama_customer=$2, site_kota=$3, note=$4, updated_at=CURRENT_TIMESTAMP WHERE id=$5 RETURNING *',
      [no_akun, nama_customer, JSON.stringify(site_kota), note || null, id]
    );
    const updatedCust = custResult.rows[0];

    // Reset relations
    await pool.query('DELETE FROM sales_customers WHERE customer_id = $1', [id]);

    if (sales_ids && sales_ids.length > 0) {
      for (const salesId of sales_ids) {
        await pool.query(
          'INSERT INTO sales_customers (sales_id, customer_id) VALUES ($1, $2)',
          [salesId, id]
        );
      }
    }

    await pool.query('COMMIT');
    res.json(updatedCust);
  } catch (err) {
    await pool.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/customers/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query('DELETE FROM customers WHERE id = $1', [id]);
    res.json({ message: 'Customer deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/customers/:id/approve', async (req, res) => {
  const { id } = req.params;
  try {
    const custResult = await pool.query(
      'UPDATE customers SET status = $1 WHERE id = $2 RETURNING *',
      ['approved', id]
    );
    if (custResult.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    res.json(custResult.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- ACTIVITIES API ---
app.get('/api/activities', async (req, res) => {
  try {
    let scopeRes = await getUserPermissionScope(pool, req.user, 'riwayat_aktivitas_view');
    if (scopeRes.scope === 'ALL' && !scopeRes.isSuperAdmin) {
      const altScope = await getUserPermissionScope(pool, req.user, 'aktivitas_view');
      if (altScope.scope === 'OWN' || altScope.scope === 'DIVISION') {
        scopeRes = altScope;
      }
    }
    const { scope, userId, divisiId, isSuperAdmin } = scopeRes;

    let whereClause = '';
    const queryParams = [];

    if (!isSuperAdmin) {
      if (scope === 'OWN') {
        whereClause = 'WHERE a.user_id = $1';
        queryParams.push(userId);
      } else if (scope === 'DIVISION') {
        whereClause = 'WHERE u.divisi_id = $1';
        queryParams.push(divisiId || 0);
      }
      // scope === 'ALL': tidak menambahkan WHERE filter
    }

    const result = await pool.query(`
      SELECT 
        a.*,
        c.nama_customer,
        u.name as user_name,
        u.divisi_id as user_divisi_id,
        j.nama_jabatan as user_jabatan,
        d.nama_divisi as user_divisi
      FROM daily_activity_sales a
      LEFT JOIN customers c ON a.customer_id = c.id
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN jabatans j ON u.jabatan_id = j.id
      LEFT JOIN divisis d ON u.divisi_id = d.id
      ${whereClause}
      ORDER BY a.tanggal DESC, a.created_at DESC
    `, queryParams);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching activities:', error);
    res.status(500).json({ error: 'Gagal mengambil data aktivitas' });
  }
});

app.post('/api/activities', async (req, res) => {
  // 1. Validasi Autentikasi JWT
  if (!req.user || !req.user.id) {
    return res.status(401).json({ error: 'Akses ditolak: Autentikasi diperlukan' });
  }

  // 2. Cek Permission (aktivitas_create)
  const { scope, userId, divisiId, isSuperAdmin } = await getUserPermissionScope(pool, req.user, 'aktivitas_create');

  const {
    user_id,
    customer_id,
    site_kota,
    jenis_aktivitas,
    ditemui,
    ditemui_lainnya,
    tanggal,
    catatan,
    idempotency_key,
    _idempotency_key,
    _local_id
  } = req.body || {};

  // Gunakan ID user dari JWT atau izinkan user_id jika Super Admin / scope ALL
  const targetUserId = isSuperAdmin ? (user_id || req.user.id) : req.user.id;

  if (!jenis_aktivitas || !tanggal) {
    return res.status(400).json({ error: 'Jenis aktivitas dan tanggal wajib diisi' });
  }

  // Idempotency key bisa dikirim dari header 'idempotency-key' atau body
  const finalIdempotencyKey = (
    req.headers['idempotency-key'] ||
    idempotency_key ||
    _idempotency_key ||
    _local_id ||
    null
  );

  try {
    // 3. Pengecekan Idempotency secara atomik jika idempotency_key tersedia
    if (finalIdempotencyKey) {
      const existing = await pool.query(
        'SELECT * FROM daily_activity_sales WHERE idempotency_key = $1',
        [String(finalIdempotencyKey)]
      );
      if (existing.rows.length > 0) {
        // Record sudah pernah dibuat sebelumnya (Idempotent replay)
        return res.status(200).json(existing.rows[0]);
      }
    }

    // 4. Atomic Insert dengan ON CONFLICT (idempotency_key) DO NOTHING atau RETURNING
    const insertSql = finalIdempotencyKey
      ? `INSERT INTO daily_activity_sales 
          (user_id, customer_id, site_kota, jenis_aktivitas, ditemui, ditemui_lainnya, tanggal, catatan, idempotency_key) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) 
         ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL 
         DO UPDATE SET updated_at = daily_activity_sales.updated_at
         RETURNING *`
      : `INSERT INTO daily_activity_sales 
          (user_id, customer_id, site_kota, jenis_aktivitas, ditemui, ditemui_lainnya, tanggal, catatan) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
         RETURNING *`;

    const insertParams = [
      targetUserId,
      customer_id || null,
      site_kota || null,
      jenis_aktivitas,
      ditemui ? JSON.stringify(ditemui) : '[]',
      ditemui_lainnya || null,
      tanggal,
      catatan || null
    ];

    if (finalIdempotencyKey) {
      insertParams.push(String(finalIdempotencyKey));
    }

    const result = await pool.query(insertSql, insertParams);

    // Status 201 Created
    res.status(201).json(result.rows[0]);
  } catch (error) {
    // Jika ada race condition duplicate key
    if (error.code === '23505' && finalIdempotencyKey) {
      try {
        const recheck = await pool.query(
          'SELECT * FROM daily_activity_sales WHERE idempotency_key = $1',
          [String(finalIdempotencyKey)]
        );
        if (recheck.rows.length > 0) {
          return res.status(200).json(recheck.rows[0]);
        }
      } catch (e) {
        console.error('Error rechecking idempotency:', e);
      }
    }

    console.error('Error creating activity:', error);
    res.status(500).json({ error: 'Gagal mencatat aktivitas: ' + (error.message || 'Server error') });
  }
});

app.put('/api/activities/:id', async (req, res) => {
  const { id } = req.params;

  // 1. Validasi Autentikasi JWT
  if (!req.user || !req.user.id) {
    return res.status(401).json({ error: 'Akses ditolak: Autentikasi diperlukan' });
  }

  // Validasi ID numerik (cegah string ID lokal / NaN tembus ke DB)
  const activityId = parseInt(id, 10);
  if (isNaN(activityId) || activityId <= 0) {
    return res.status(400).json({ error: 'ID aktivitas tidak valid' });
  }

  const body = req.body || {};
  const { customer_id, site_kota, jenis_aktivitas, ditemui, ditemui_lainnya, tanggal, catatan, updated_at } = body;

  try {
    // 2. Cek eksistensi data existing beserta creator info
    const existingRes = await pool.query(`
      SELECT a.*, u.divisi_id as user_divisi_id 
      FROM daily_activity_sales a
      LEFT JOIN users u ON a.user_id = u.id
      WHERE a.id = $1
    `, [activityId]);

    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Aktivitas tidak ditemukan' });
    }

    const existing = existingRes.rows[0];

    // 3. Cek Permission & Data Scope / Ownership
    let scopeRes = await getUserPermissionScope(pool, req.user, 'aktivitas_edit');
    if (scopeRes.scope === 'ALL' && !scopeRes.isSuperAdmin) {
      const altScope = await getUserPermissionScope(pool, req.user, 'aktivitas_create');
      if (altScope.scope === 'OWN' || altScope.scope === 'DIVISION') {
        scopeRes = altScope;
      }
    }
    const { scope, userId, divisiId, isSuperAdmin } = scopeRes;

    if (!isSuperAdmin) {
      if (scope === 'OWN' && Number(existing.user_id) !== Number(userId)) {
        return res.status(403).json({ error: 'Akses ditolak: Anda hanya dapat mengubah aktivitas milik Anda sendiri' });
      }
      if (scope === 'DIVISION') {
        const activityDivisiId = existing.user_divisi_id !== null ? Number(existing.user_divisi_id) : null;
        const currentDivisiId = divisiId !== null ? Number(divisiId) : null;
        if (activityDivisiId !== currentDivisiId && Number(existing.user_id) !== Number(userId)) {
          return res.status(403).json({ error: 'Akses ditolak: Anda hanya dapat mengubah aktivitas di divisi Anda' });
        }
      }
    }

    // 4. Optimistic Concurrency Control (Atomic check)
    // Jika client mengirimkan updated_at (misal timestamp saat data di-fetch / di-cache)
    if (updated_at) {
      const serverTime = new Date(existing.updated_at).getTime();
      const clientTime = new Date(updated_at).getTime();
      // Toleransi 1000ms untuk clock skew / rounding
      if (serverTime > clientTime + 1000) {
        return res.status(409).json({
          error: 'Konflik data: record ini telah diubah di server oleh pengguna lain.',
          server_updated_at: existing.updated_at
        });
      }
    }

    // 5. Validasi & Sanitasi Input (Cegah penimpaan field yang tidak dikirim / undefined)
    const newCustomerId = customer_id !== undefined ? (customer_id || null) : existing.customer_id;
    const newSiteKota = site_kota !== undefined ? (site_kota || null) : existing.site_kota;
    const newJenisAktivitas = jenis_aktivitas !== undefined ? jenis_aktivitas : existing.jenis_aktivitas;
    const newDitemui = ditemui !== undefined ? (Array.isArray(ditemui) ? JSON.stringify(ditemui) : (typeof ditemui === 'string' ? ditemui : JSON.stringify(ditemui))) : (existing.ditemui ? JSON.stringify(existing.ditemui) : '[]');
    const newDitemuiLainnya = ditemui_lainnya !== undefined ? (ditemui_lainnya || null) : existing.ditemui_lainnya;
    const newTanggal = tanggal !== undefined ? tanggal : existing.tanggal;
    const newCatatan = catatan !== undefined ? (catatan || null) : existing.catatan;

    // 6. Eksekusi Atomic UPDATE dengan verifikasi updated_at untuk mencegah race condition
    // Menggunakan epoch diff < 0.05 detik agar akurat dan toleran terhadap mikrodetik/driver date serialization
    const updateResult = await pool.query(
      `UPDATE daily_activity_sales 
       SET customer_id = $1, 
           site_kota = $2, 
           jenis_aktivitas = $3, 
           ditemui = $4::jsonb, 
           ditemui_lainnya = $5, 
           tanggal = $6, 
           catatan = $7, 
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $8 AND abs(extract(epoch from (updated_at - $9))) < 0.05
       RETURNING *`,
      [
        newCustomerId,
        newSiteKota,
        newJenisAktivitas,
        newDitemui,
        newDitemuiLainnya,
        newTanggal,
        newCatatan,
        activityId,
        existing.updated_at
      ]
    );

    if (updateResult.rows.length === 0) {
      // Race condition terdeteksi saat UPDATE berlangsung
      const recheck = await pool.query('SELECT updated_at FROM daily_activity_sales WHERE id = $1', [activityId]);
      if (recheck.rows.length > 0) {
        return res.status(409).json({
          error: 'Konflik data: record ini telah diperbarui secara bersamaan oleh proses lain.',
          server_updated_at: recheck.rows[0].updated_at
        });
      }
      return res.status(404).json({ error: 'Aktivitas tidak ditemukan' });
    }

    res.json(updateResult.rows[0]);
  } catch (error) {
    console.error('Error updating activity:', error);
    res.status(500).json({ error: 'Gagal memperbarui aktivitas: ' + (error.message || 'Server error') });
  }
});

app.delete('/api/activities/:id', async (req, res) => {
  const { id } = req.params;

  // 1. Validasi Autentikasi JWT
  if (!req.user || !req.user.id) {
    return res.status(401).json({ error: 'Akses ditolak: Autentikasi diperlukan' });
  }

  const activityId = parseInt(id, 10);
  if (isNaN(activityId) || activityId <= 0) {
    return res.status(400).json({ error: 'ID aktivitas tidak valid' });
  }

  try {
    // 2. Cek eksistensi record
    const existingRes = await pool.query(`
      SELECT a.*, u.divisi_id as user_divisi_id 
      FROM daily_activity_sales a
      LEFT JOIN users u ON a.user_id = u.id
      WHERE a.id = $1
    `, [activityId]);

    if (existingRes.rows.length === 0) {
      // Jika sudah tidak ada di server, anggap deleted (Idempotent 200)
      return res.json({ success: true, message: 'Aktivitas sudah dihapus' });
    }

    const existing = existingRes.rows[0];

    // 3. Cek Permission & Data Scope / Ownership
    let scopeRes = await getUserPermissionScope(pool, req.user, 'aktivitas_delete');
    if (scopeRes.scope === 'ALL' && !scopeRes.isSuperAdmin) {
      const altScope = await getUserPermissionScope(pool, req.user, 'aktivitas_edit');
      if (altScope.scope === 'OWN' || altScope.scope === 'DIVISION') {
        scopeRes = altScope;
      }
    }
    const { scope, userId, divisiId, isSuperAdmin } = scopeRes;

    if (!isSuperAdmin) {
      if (scope === 'OWN' && Number(existing.user_id) !== Number(userId)) {
        return res.status(403).json({ error: 'Akses ditolak: Anda hanya dapat menghapus aktivitas milik Anda sendiri' });
      }
      if (scope === 'DIVISION') {
        const activityDivisiId = existing.user_divisi_id !== null ? Number(existing.user_divisi_id) : null;
        const currentDivisiId = divisiId !== null ? Number(divisiId) : null;
        if (activityDivisiId !== currentDivisiId && Number(existing.user_id) !== Number(userId)) {
          return res.status(403).json({ error: 'Akses ditolak: Anda hanya dapat menghapus aktivitas di divisi Anda' });
        }
      }
    }

    await pool.query('DELETE FROM daily_activity_sales WHERE id = $1', [activityId]);
    res.json({ success: true, message: 'Aktivitas berhasil dihapus' });
  } catch (error) {
    console.error('Error deleting activity:', error);
    res.status(500).json({ error: 'Gagal menghapus aktivitas: ' + (error.message || 'Server error') });
  }
});

// ==========================================
// API MANAJEMEN HAK AKSES (PRIVILEGE)
// ==========================================

// 1. Ambil semua master permissions
app.get('/api/permissions', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM permissions ORDER BY id ASC');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: 'Gagal mengambil data permissions' });
  }
});

// 2. Divisi Permissions (GET & POST)
app.get('/api/debug-user/:email', async (req, res) => { const result = await pool.query('SELECT u.email, u.divisi_id, u.jabatan_id, j.nama_jabatan, d.nama_divisi, (SELECT json_agg(p.nama_permission) FROM (SELECT permission_id FROM divisi_permissions WHERE divisi_id = u.divisi_id UNION SELECT permission_id FROM jabatan_permissions WHERE jabatan_id = u.jabatan_id AND (divisi_id = u.divisi_id OR divisi_id IS NULL) AND (divisi_id = u.divisi_id OR divisi_id IS NULL) UNION SELECT jp.permission_id FROM user_additional_roles uar JOIN jabatan_permissions jp ON jp.jabatan_id = uar.jabatan_id WHERE uar.user_id = u.id AND (jp.divisi_id = u.divisi_id OR jp.divisi_id IS NULL) UNION SELECT permission_id FROM user_permissions WHERE user_id = u.id) all_perms JOIN permissions p ON p.id = all_perms.permission_id) as perms FROM users u LEFT JOIN jabatans j ON u.jabatan_id = j.id LEFT JOIN divisis d ON u.divisi_id = d.id WHERE u.email = ', [req.params.email]); res.json(result.rows[0]); });
app.get('/api/permissions/divisi/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT permission_id FROM divisi_permissions WHERE divisi_id = $1', [id]);
    res.json(result.rows.map(row => row.permission_id));
  } catch (error) {
    res.status(500).json({ error: 'Gagal mengambil permission divisi' });
  }
});

app.post('/api/permissions/divisi/:id', async (req, res) => {
  const { id } = req.params;
  const { permissions } = req.body; // array of permission_id
  try {
    await pool.query('BEGIN');
    await pool.query('DELETE FROM divisi_permissions WHERE divisi_id = $1', [id]);
    for (let perm_id of permissions) {
      await pool.query('INSERT INTO divisi_permissions (divisi_id, permission_id) VALUES ($1, $2)', [id, perm_id]);
    }
    await pool.query('COMMIT');
    res.json({ message: 'Hak akses divisi berhasil diperbarui' });
  } catch (error) {
    await pool.query('ROLLBACK');
    res.status(500).json({ error: 'Gagal memperbarui permission divisi' });
  }
});

// 3. Jabatan Permissions (GET & POST)
app.get('/api/permissions/jabatan/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { divisi_id } = req.query;
    let queryText = 'SELECT permission_id, COALESCE(data_scope, \'ALL\') as data_scope FROM jabatan_permissions WHERE jabatan_id = $1';
    let params = [id];
    if (divisi_id) {
      queryText += ' AND (divisi_id = $2 OR divisi_id IS NULL)';
      params.push(divisi_id);
    }
    const result = await pool.query(queryText, params);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: 'Gagal mengambil permission jabatan' });
  }
});

app.post('/api/permissions/jabatan/:id', async (req, res) => {
  const { id } = req.params;
  const { permissions, items, divisi_id, purchasing_only } = req.body;
  // Mendukung items: [{ permission_id, data_scope }] atau fallback permissions: [id]
  try {
    await pool.query('BEGIN');
    if (purchasing_only) {
      await pool.query(`DELETE FROM jabatan_permissions jp USING permissions p WHERE jp.permission_id = p.id AND jp.jabatan_id = $1 AND jp.divisi_id = $2 AND p.nama_permission LIKE 'purchasing_%'`, [id, divisi_id]);
    } else if (divisi_id) {
      await pool.query('DELETE FROM jabatan_permissions WHERE jabatan_id = $1 AND divisi_id = $2', [id, divisi_id]);
    } else {
      await pool.query('DELETE FROM jabatan_permissions WHERE jabatan_id = $1 AND divisi_id IS NULL', [id]);
    }

    if (Array.isArray(items)) {
      for (let item of items) {
        const permId = typeof item === 'object' ? item.permission_id : item;
        const scope = (typeof item === 'object' && item.data_scope) ? item.data_scope : 'ALL';
        await pool.query(
          'INSERT INTO jabatan_permissions (jabatan_id, permission_id, data_scope, divisi_id) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
          [id, permId, scope, divisi_id || null]
        );
      }
    } else if (Array.isArray(permissions)) {
      for (let perm_id of permissions) {
        await pool.query(
          'INSERT INTO jabatan_permissions (jabatan_id, permission_id, data_scope, divisi_id) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
          [id, perm_id, 'ALL', divisi_id || null]
        );
      }
    }
    await pool.query('COMMIT');
    res.json({ message: 'Hak akses jabatan berhasil diperbarui' });
  } catch (error) {
    await pool.query('ROLLBACK');
    res.status(500).json({ error: 'Gagal memperbarui permission jabatan' });
  }
});

// 4. User Permissions Bypass (GET & POST)
app.get('/api/permissions/user/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Ambil info user (divisi_id, jabatan_id)
    const userRes = await pool.query(
      `SELECT u.id, u.name, u.email, u.divisi_id, u.jabatan_id, d.nama_divisi, j.nama_jabatan 
       FROM users u 
       LEFT JOIN divisis d ON u.divisi_id = d.id 
       LEFT JOIN jabatans j ON u.jabatan_id = j.id 
       WHERE u.id = $1`,
      [id]
    );

    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'User tidak ditemukan' });
    }

    const userData = userRes.rows[0];

    // Ambil permission bawaan Divisi
    const divRes = await pool.query(
      `SELECT dp.permission_id, 'DIVISI' as source, 'ALL' as data_scope 
       FROM divisi_permissions dp 
       WHERE dp.divisi_id = $1`,
      [userData.divisi_id || 0]
    );

    // Ambil permission bawaan Jabatan (termasuk additional roles jika ada, disaring berdasarkan divisi user)
    const jabRes = await pool.query(
      `SELECT jp.permission_id, 'JABATAN' as source, COALESCE(jp.data_scope, 'ALL') as data_scope 
       FROM jabatan_permissions jp 
       WHERE jp.jabatan_id = $1 AND (jp.divisi_id = $3 OR jp.divisi_id IS NULL)
       UNION
       SELECT jp.permission_id, 'ADDITIONAL_ROLE' as source, COALESCE(jp.data_scope, 'ALL') as data_scope
       FROM user_additional_roles uar
       JOIN jabatan_permissions jp ON jp.jabatan_id = uar.jabatan_id
       WHERE uar.user_id = $2 AND (jp.divisi_id = $3 OR jp.divisi_id IS NULL)`,
      [userData.jabatan_id || 0, id, userData.divisi_id || 0]
    );

    // Ambil direct user_permissions (custom bypass yang tersimpan khusus user ini)
    const directRes = await pool.query(
      `SELECT permission_id, COALESCE(data_scope, 'ALL') as data_scope, is_auto_assigned 
       FROM user_permissions 
       WHERE user_id = $1 AND is_auto_assigned = false`,
      [id]
    );

    res.json({
      user: userData,
      direct: directRes.rows, // [{ permission_id, data_scope }]
      inherited_divisi: divRes.rows, // [{ permission_id, data_scope }]
      inherited_jabatan: jabRes.rows // [{ permission_id, data_scope }]
    });
  } catch (error) {
    console.error('Error fetching user permissions:', error);
    res.status(500).json({ error: 'Gagal mengambil permission user' });
  }
});

app.post('/api/permissions/user/:id', async (req, res) => {
  const { id } = req.params;
  const { permissions, items, purchasing_only } = req.body;
  try {
    if (purchasing_only) {
      const actor = await pool.query(`SELECT u.jabatan_id, u.role, j.nama_jabatan, d.nama_divisi FROM users u LEFT JOIN jabatans j ON j.id = u.jabatan_id LEFT JOIN divisis d ON d.id = u.divisi_id WHERE u.id = $1`, [req.user?.id || 0]);
      const actorRow = actor.rows[0];
      const actorRole = String(actorRow?.role || '').trim().toLowerCase();
      const isSuperAdmin = Number(actorRow?.jabatan_id) === 1 || /super\s*admin/i.test(actorRow?.nama_jabatan || '') || ['admin', 'superadmin', 'super admin', 'super-admin'].includes(actorRole);
      const isPurchasingAdmin = /admin/i.test(actorRow?.nama_jabatan || '') && /purchasing/i.test(actorRow?.nama_divisi || '');
      if (!actorRow || (!isSuperAdmin && !isPurchasingAdmin)) {
        return res.status(403).json({ error: 'Hanya Admin Purchasing yang dapat mengatur User Privilege Purchasing.' });
      }
    }
    await pool.query('BEGIN');
    if (purchasing_only) {
      await pool.query(`DELETE FROM user_permissions up USING permissions p WHERE up.permission_id = p.id AND up.user_id = $1 AND up.is_auto_assigned = false AND p.nama_permission LIKE 'purchasing_%'`, [id]);
    } else {
      await pool.query('DELETE FROM user_permissions WHERE user_id = $1 AND is_auto_assigned = false', [id]);
    }
    if (Array.isArray(items)) {
      for (let item of items) {
        const permId = typeof item === 'object' ? item.permission_id : item;
        const scope = (typeof item === 'object' && item.data_scope) ? item.data_scope : 'ALL';
        await pool.query(
          `INSERT INTO user_permissions (user_id, permission_id, data_scope, is_auto_assigned)
           VALUES ($1, $2, $3, false)
           ON CONFLICT (user_id, permission_id) DO UPDATE SET data_scope = $3`,
          [id, permId, scope]
        );
      }
    } else if (Array.isArray(permissions)) {
      for (let perm_id of permissions) {
        await pool.query(
          `INSERT INTO user_permissions (user_id, permission_id, data_scope, is_auto_assigned)
           VALUES ($1, $2, 'ALL', false)
           ON CONFLICT (user_id, permission_id) DO UPDATE SET data_scope = 'ALL'`,
          [id, perm_id]
        );
      }
    }
    await pool.query('COMMIT');
    res.json({ message: 'Hak akses user bypass berhasil diperbarui' });
  } catch (error) {
    await pool.query('ROLLBACK');
    res.status(500).json({ error: 'Gagal memperbarui permission user' });
  }
});
app.use('/api/install-projects', installationProjectsRoutes);
app.use('/api/install-project-v2', installProjectV2Routes);
app.use('/api/manpower', manpowerRoutes(pool));
app.use('/api/install-projects/manpower', manpowerRoutes(pool));
app.use('/api/daily-progress', dailyProgressRoutes(pool));
app.use('/api/cost-project', costProjectRoutes(pool));
app.use('/api/report', reportRoutes(pool));
app.use('/api/activity-logs', activityLogsRoutes);
app.use('/api/survey-engine', surveyEngineRoutes(pool));
app.use('/api/industrial-mapping', industrialMappingRoutes(pool));
app.use('/api/recovery', recoveryRoutes(pool));
app.use('/api/purchasing', purchasingRoutes(pool));
app.use('/api/survey-kepuasan', surveyRoutes(pool));

// Start Server
app.listen(port, () => {
  console.log(`Backend API berjalan dengan lancar di http://localhost:${port}`);
});
