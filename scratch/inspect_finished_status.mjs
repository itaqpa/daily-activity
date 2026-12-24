import dotenv from 'dotenv';
import pg from 'pg';
dotenv.config();
const pool = new pg.Pool({ host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 5432), database: process.env.DB_DATABASE || 'db_aqpa_indonesia', user: process.env.DB_USERNAME || 'postgres', password: String(process.env.DB_PASSWORD || 'postgres') });
try {
  const result = await pool.query(`SELECT p.no, p.status AS project_status, d.date::text AS date, s.manpower_id, m.name, s.status AS daily_status FROM install_v2_day_manpower_status s JOIN install_v2_days d ON d.id = s.day_id JOIN install_v2_projects p ON p.id = d.project_id LEFT JOIN install_v2_manpower m ON m.id = s.manpower_id ORDER BY d.date DESC LIMIT 30`);
  console.log(JSON.stringify(result.rows));
} finally { await pool.end(); }
