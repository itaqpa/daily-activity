const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_DATABASE || 'db_aqpa_indonesia',
  user: process.env.DB_USERNAME || 'postgres',
  password: String(process.env.DB_PASSWORD || 'postgres')
});

async function seed() {
  const client = await pool.connect();
  try {
    console.log('1. Running 034_industrial_mapping.sql...');
    const sql = fs.readFileSync(path.join(__dirname, '034_industrial_mapping.sql'), 'utf8');
    await client.query(sql);

    const mapPath = path.resolve(__dirname, '../../public/industrial-mapping/map.json');
    const dataPath = path.resolve(__dirname, '../../public/industrial-mapping/data.json');

    console.log('2. Seeding map.json...');
    const mapJson = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
    await client.query(
      `INSERT INTO industrial_mapping_maps (name, w, h, box, d)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (name) DO UPDATE SET w = EXCLUDED.w, h = EXCLUDED.h, box = EXCLUDED.box, d = EXCLUDED.d, updated_at = CURRENT_TIMESTAMP`,
      ['indonesia', mapJson.W, mapJson.H, JSON.stringify(mapJson.box), mapJson.d]
    );

    console.log('3. Seeding data.json...');
    const dataJson = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
    const { cats, segs, provs, rows } = dataJson;

    const BATCH_SIZE = 500;
    let inserted = 0;

    await client.query('BEGIN');
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const batch = rows.slice(i, i + BATCH_SIZE);
      const values = [];
      const placeholders = [];

      batch.forEach((r, idx) => {
        const base = idx * 19;
        const companyKey = `${r[0]}|${r[7]}`.slice(0, 510);
        placeholders.push(
          `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11}, $${base + 12}, $${base + 13}, $${base + 14}, $${base + 15}, $${base + 16}, $${base + 17}, $${base + 18}, $${base + 19})`
        );
        values.push(
          companyKey,
          r[0] || '',
          r[1] || '',
          String(r[2] || ''),
          Number(r[3] || 0),
          cats[r[3]] || '',
          Number(r[4] || 0),
          Number(r[5] || 0),
          segs[r[5]] || '',
          Number(r[6] || 0),
          provs[r[6]] || '',
          r[7] || '',
          String(r[8] || ''),
          Number(r[9] || 0),
          r[10] != null ? Number(r[10]) : null,
          r[11] != null ? Number(r[11]) : null,
          r[13] || '',
          r[14] || '',
          r[15] || ''
        );
      });

      await client.query(
        `INSERT INTO industrial_mapping_companies (
          company_key, nama_perusahaan, alamat, kbli,
          kategori_idx, kategori_nama, keyakinan,
          segmen_idx, segmen_nama, provinsi_idx, provinsi_nama,
          kab_kota, halaman, is_key_account, lat, lon, telepon, website, sumber
        ) VALUES ${placeholders.join(', ')}
        ON CONFLICT (company_key) DO NOTHING`,
        values
      );
      inserted += batch.length;
    }
    await client.query('COMMIT');
    console.log(`Done! Seeded ${inserted} companies into industrial_mapping_companies.`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Seed error:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
