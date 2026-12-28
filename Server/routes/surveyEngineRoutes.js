import express from 'express';
import { S3Client, PutObjectCommand, PutBucketPolicyCommand } from '@aws-sdk/client-s3';
import { syncSurveyPermissionsForUsers } from '../utils/surveyPermissions.js';
import { getUserPermissionScope } from '../utils/dataScopeHelper.js';

export const minioClient = new S3Client({
  region: 'us-east-1',
  endpoint: 'http://bucket.gte.co.id',
  forcePathStyle: true,
  credentials: {
    accessKeyId: 'gtefileadmin',
    secretAccessKey: 'gte1122@2026',
  }
});
const BUCKET_NAME = 'survey-product';

// Pastikan bucket memiliki policy public-read agar foto dapat diakses publik oleh browser
async function ensureBucketPublicRead() {
  try {
    const policy = {
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'PublicReadGetObject',
          Effect: 'Allow',
          Principal: '*',
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${BUCKET_NAME}/*`]
        }
      ]
    };
    await minioClient.send(new PutBucketPolicyCommand({
      Bucket: BUCKET_NAME,
      Policy: JSON.stringify(policy)
    }));
  } catch (err) {
    console.warn('[MinIO] Warning checking/setting bucket policy:', err.message);
  }
}
ensureBucketPublicRead();

export default function (pool) {
  const router = express.Router();
  const finalSurveyStatuses = new Set(['completed', 'complited', 'selesai', 'closed', 'batal']);
  const isFinalSurveyStatus = (status) => finalSurveyStatuses.has(String(status || '').toLowerCase().trim());
  const isAdminUser = async (user) => {
    if (!user?.id) return false;
    const result = await pool.query(
      `SELECT j.nama_jabatan, u.role
       FROM users u
       LEFT JOIN jabatans j ON u.jabatan_id = j.id
       WHERE u.id = $1`,
      [user.id]
    );
    if (result.rows.length === 0) return false;
    const jabatan = (result.rows[0].nama_jabatan || '').toLowerCase();
    const role = (result.rows[0].role || '').toLowerCase();
    return jabatan.includes('super admin')
      || jabatan.includes('admin')
      || ['admin', 'superadmin', 'super admin', 'super-admin'].includes(role);
  };

  const generateSurveyProductNo = async (client) => {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      month: '2-digit',
      year: '2-digit'
    }).formatToParts(new Date());
    const month = parts.find(part => part.type === 'month')?.value || '01';
    const year = parts.find(part => part.type === 'year')?.value || '00';
    const prefix = `SVY-${month}${year}-`;

    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [prefix]);

    const result = await client.query(
      `SELECT COALESCE(MAX(RIGHT(no_survey, 5)::int), 0) AS last_no
       FROM survey_product_data
       WHERE no_survey LIKE $1
         AND no_survey ~ '^SVY-[0-9]{4}-[0-9]{5}$'`,
      [`${prefix}%`]
    );
    const nextNo = Number(result.rows[0]?.last_no || 0) + 1;
    return `${prefix}${String(nextNo).padStart(5, '0')}`;
  };

  // ─── POST /upload-photo (MinIO S3 Upload) ─────────────────────────────────
  router.post('/upload-photo', async (req, res) => {
    try {
      const { data, filename, category, noSurvey, user: userParam, productCode } = req.body;
      if (!data) {
        return res.status(400).json({ error: 'Tidak ada data gambar yang dikirim' });
      }

      // Deteksi format data URL (base64)
      const matches = data.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      const contentType = matches ? matches[1] : 'image/jpeg';
      const base64Content = matches ? matches[2] : data;
      const buffer = Buffer.from(base64Content, 'base64');

      // Sanitasi path segments
      const cleanNoSurvey = (noSurvey || 'general-survey').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const cleanUser = (userParam || 'user').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const cleanProduct = (productCode || 'product').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const cleanName = (filename || 'photo').toString().replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');

      const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
      const timestamp = Date.now();
      const randomStr = Math.random().toString(36).substring(2, 8);

      // Format Key: survey-photos/<No Survey>/<user>_<product/code product>/<timestamp>_<random>_<filename>.<ext>
      const key = `survey-photos/${cleanNoSurvey}/${cleanUser}_${cleanProduct}/${timestamp}_${randomStr}_${cleanName}.${ext}`;

      try {
        await minioClient.send(new PutObjectCommand({
          Bucket: BUCKET_NAME,
          Key: key,
          Body: buffer,
          ContentType: contentType,
        }));

        // URL publik MinIO (forcePathStyle: true -> endpoint/BUCKET_NAME/key)
        const fileUrl = `https://bucket.gte.co.id/${BUCKET_NAME}/${key}`;
        return res.json({
          success: true,
          url: fileUrl,
          key: key
        });
      } catch (uploadErr) {
        console.warn('MinIO upload failed, fallback to direct data URL for robustness:', uploadErr.message);
        // Fallback: Jika MinIO gagal atau tidak bisa dijangkau, kembalikan base64 data URL agar foto tetap tersimpan & tampil
        return res.json({
          success: true,
          url: data,
          key: key,
          fallback: true
        });
      }
    } catch (error) {
      console.error('Error uploading photo to MinIO:', error);
      return res.status(500).json({
        error: 'Gagal mengunggah foto ke MinIO: ' + error.message
      });
    }
  });

  // ─── GET /template/:productCode ───────────────────────────────────────────
  // Kembalikan seluruh konfigurasi template yang dibutuhkan frontend:
  // sections, questions, options, checklist items, unit, visibility rule, dll.
  router.get('/template/:productCode', async (req, res) => {
    try {
      const { productCode } = req.params;

      const queryTemplate = `
        SELECT
          tp.id                          AS template_product_id,
          v.id                           AS version_id,
          v.version_no,
          tpq.id                         AS template_product_question_id,
          tq.id                          AS question_id,
          tq.section_code_snapshot       AS section_code,
          tq.section_label_snapshot      AS section_name,
          tq.question_no,
          tq.question_key,
          tq.label_snapshot              AS label,
          tq.input_type,
          tq.unit_snapshot               AS unit,
          tq.is_required,
          tq.is_visible_default,
          tq.helper_instruction,
          tq.visibility_rule,
          tq.validation_rule,
          tq.note_config,
          tq.photo_config,
          tq.sort_order,
          COALESCE(tpq.is_required_override, tq.is_required)              AS effective_required,
          COALESCE(tpq.visibility_rule_override, tq.visibility_rule)      AS effective_visibility_rule,
          (
            SELECT json_agg(
              json_build_object(
                'key',   tqo.option_key,
                'label', tqo.option_label,
                'value', tqo.option_value
              ) ORDER BY tqo.sort_order
            )
            FROM survey_engine.template_question_options tqo
            WHERE tqo.template_question_id = tq.id
          ) AS options,
          (
            SELECT json_agg(
              json_build_object(
                'key',                  tci.item_key,
                'label',                tci.item_label,
                'sort_order',           tci.sort_order,
                'is_required',          tci.is_required,
                'condition_options',    tci.condition_options,
                'has_visibility_field', tci.has_visibility_field,
                'note_config',          tci.note_config,
                'photo_config',         tci.photo_config
              ) ORDER BY tci.sort_order
            )
            FROM survey_engine.template_checklist_items tci
            WHERE tci.template_question_id = tq.id
          ) AS checklist_items
        FROM survey_engine.template_products tp
        JOIN survey_engine.products p                ON p.id  = tp.product_id
        JOIN survey_engine.survey_template_versions v ON v.id = tp.version_id
        JOIN survey_engine.survey_templates st        ON st.id = v.template_id
        JOIN survey_engine.template_product_questions tpq ON tpq.template_product_id = tp.id
        JOIN survey_engine.template_questions tq      ON tq.id = tpq.template_question_id
        WHERE p.code  = $1
          AND st.code = 'GTE_PRODUCT_SURVEY'
          AND v.status = 'published'
          AND COALESCE(tq.is_active, true) = true
          AND COALESCE(tpq.is_active, true) = true
          AND tq.deleted_at IS NULL
          AND tpq.deleted_at IS NULL
        ORDER BY tq.sort_order, tq.id;
      `;

      const result = await pool.query(queryTemplate, [productCode]);

      if (result.rows.length === 0) {
        return res.status(404).json({
          error: `Template tidak ditemukan untuk produk ${productCode}`
        });
      }

      // Build section map — preserve insertion order for sort
      const sectionsMap = new Map();

      result.rows.forEach(row => {
        const sectionCode = row.section_code || 'general';
        if (!sectionsMap.has(sectionCode)) {
          sectionsMap.set(sectionCode, {
            id:        sectionCode,
            name:      row.section_name || 'General',
            questions: []
          });
        }

        // Parse options (label-only array, or key-label objects)
        let options = [];
        if (row.options) {
          options = row.options.map(o => ({ key: o.key, label: o.label }));
        }

        // Checklist items — return full config, not merged into options
        let checklistItems = null;
        if (row.input_type === 'checklist' && row.checklist_items) {
          checklistItems = row.checklist_items;
        }

        const instructionImg = (row.note_config && row.note_config.instruction_image_url) || null;
        const instructionNote = (row.note_config && row.note_config.instruction_note) || null;
        const isRepeater = row.input_type === 'multi_input' || !!row.note_config?.is_repeater || row.note_config?.input_type_override === 'multi_input';
        const effectiveType = isRepeater ? 'multi_input' : row.input_type;
        const repeaterCfg = row.note_config?.repeater_config || (isRepeater ? { item_type: 'number' } : null);

        sectionsMap.get(sectionCode).questions.push({
          template_product_question_id: row.template_product_question_id,
          id:               row.question_id,
          question_key:     row.question_key,
          question_no:      row.question_no,
          label:            row.label,
          type:             effectiveType,
          unit:             row.unit || null,
          required:         row.effective_required,
          is_visible_default: row.is_visible_default,
          helper_instruction: row.helper_instruction || null,
          instruction_image_url: instructionImg,
          instruction_note: instructionNote,
          repeater_config:  repeaterCfg,
          visibility_rule:  row.effective_visibility_rule || {},
          validation_rule:  row.validation_rule || {},
          note_config:      row.note_config || { enabled: true, required: false },
          photo_config:     row.photo_config || { enabled: false, required: false, max_files: 0 },
          options:          options,
          checklist_items:  checklistItems
        });
      });

      const firstRow = result.rows[0];
      const templateData = {
        template_product_id: firstRow.template_product_id,
        version_id:          firstRow.version_id,
        version_no:          firstRow.version_no,
        product_code:        productCode,
        sections:            Array.from(sectionsMap.values())
      };

      res.json(templateData);

    } catch (error) {
      console.error('Error fetching survey template:', error);
      res.status(500).json({ error: 'Terjadi kesalahan pada server' });
    }
  });

  // ─── POST /surveys ─────────────────────────────────────────────────────────
  // Buat survei baru. Menggantikan dummy SURVEY-001.
  router.post('/surveys', async (req, res) => {
    const client = await pool.connect();
    try {
      const { client_name, project_info, created_by } = req.body;

      await client.query('BEGIN');

      // Generate survey_no unik
      const surveyNo = `GTE-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

      const result = await client.query(
        `INSERT INTO survey_engine.surveys
           (survey_no, created_by, status)
         VALUES ($1, $2, 'in_progress')
         RETURNING id, survey_no, created_at`,
        [surveyNo, created_by || 'system']
      );

      await client.query('COMMIT');
      res.status(201).json(result.rows[0]);
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error creating survey:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat membuat survei' });
    } finally {
      client.release();
    }
  });

  // Simpan Step Data sebagai draft di tabel utama survey product.
  router.post('/product-drafts', async (req, res) => {
    const client = await pool.connect();
    try {
      const {
        survey_id,
        data = {},
        selected_products = [],
        schedules = [],
        status = 'Draft'
      } = req.body;

      await client.query('BEGIN');

      const normalizedStatus = status === 'draft' ? 'Draft' : status;
      const allowedStatuses = new Set(['Draft', 'Open', 'On Progress', 'Persiapan', 'Lapangan', 'Completed', 'Complited', 'Selesai', 'Closed', 'Batal']);
      if (!allowedStatuses.has(normalizedStatus)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Status survey product tidak valid' });
      }

      let surveyId = survey_id || null;
      let surveyNo = data.no_survey || null;
      let oldAffectedUsers = [];

      if (surveyId) {
        const existing = await client.query(
          'SELECT no_survey, status, leader_surveyor_id, leader_surveyor, anggota_surveyor FROM survey_product_data WHERE id = $1',
          [surveyId]
        );
        if (existing.rows.length === 0) {
          throw new Error(`Draft survey product dengan id ${surveyId} tidak ditemukan`);
        }
        if (isFinalSurveyStatus(existing.rows[0].status)) {
          await client.query('ROLLBACK');
          return res.json({
            survey_id: Number(surveyId),
            no_survey: existing.rows[0].no_survey,
            status: existing.rows[0].status
          });
        }
        surveyNo = surveyNo || existing.rows[0].no_survey;
        
        const eRow = existing.rows[0];
        if (eRow.leader_surveyor_id) oldAffectedUsers.push(eRow.leader_surveyor_id);
        if (Array.isArray(eRow.leader_surveyor)) eRow.leader_surveyor.forEach(u => (u.id || u.value) && oldAffectedUsers.push(u.id || u.value));
        if (Array.isArray(eRow.anggota_surveyor)) eRow.anggota_surveyor.forEach(u => (u.id || u.value) && oldAffectedUsers.push(u.id || u.value));

        await client.query(
          `UPDATE survey_product_data
           SET nama_client = $1,
               plant_area = $2,
               alamat_lokasi = $3,
               tanggal_mulai = $4,
               nama_surveyor = $5,
               leader_surveyor_id = $6,
               leader_surveyor_name = $7,
               anggota_surveyor = $8,
               leader_surveyor = $9,
               nama_marketing = $10,
               pic_client = $11,
               kontak_pic = $12,
               no_inquiry = $13,
               tujuan_survey = $14,
               status = $15,
               created_by = COALESCE(survey_product_data.created_by, $16),
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $17`,
          [
            data.nama_client || null,
            data.plant_area || null,
            data.alamat_lokasi || null,
            data.tanggal_mulai || null,
            data.nama_surveyor || null,
            data.leader_surveyor_id || null,
            data.leader_surveyor_name || null,
            JSON.stringify(data.anggota_surveyor || []),
            JSON.stringify(data.leader_surveyor || []),
            data.nama_marketing || null,
            data.pic_client || null,
            data.kontak_pic || null,
            data.no_inquiry || null,
            data.tujuan_survey || null,
            normalizedStatus,
            data.created_by || req.user?.id || req.user?.name || null,
            surveyId
          ]
        );
      } else {
        surveyNo = await generateSurveyProductNo(client);
          const inserted = await client.query(
            `INSERT INTO survey_product_data
               (no_survey, nama_client, plant_area, alamat_lokasi, tanggal_mulai,
                nama_surveyor, leader_surveyor_id, leader_surveyor_name, anggota_surveyor,
                leader_surveyor, nama_marketing, pic_client, kontak_pic, no_inquiry,
                tujuan_survey, status, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
             RETURNING id, no_survey`,
            [
              surveyNo,
              data.nama_client || null,
              data.plant_area || null,
              data.alamat_lokasi || null,
              data.tanggal_mulai || null,
              data.nama_surveyor || null,
              data.leader_surveyor_id || null,
              data.leader_surveyor_name || null,
              JSON.stringify(data.anggota_surveyor || []),
              JSON.stringify(data.leader_surveyor || []),
              data.nama_marketing || null,
              data.pic_client || null,
              data.kontak_pic || null,
              data.no_inquiry || null,
              data.tujuan_survey || null,
              normalizedStatus,
              data.created_by || req.user?.id || req.user?.name || null
            ]
          );
        surveyId = inserted.rows[0].id;
        surveyNo = inserted.rows[0].no_survey;
      }

      await client.query('DELETE FROM survey_product_planned_items WHERE survey_id = $1', [surveyId]);
      for (const product of selected_products) {
        await client.query(
          `INSERT INTO survey_product_planned_items
             (survey_id, nama_produk, deskripsi, jumlah)
           VALUES ($1, $2, $3, $4)`,
          [
            surveyId,
            product.name || product.code || product.nama_produk || '',
            product.code || product.deskripsi || null,
            product.jumlah || 1
          ]
        );
      }

      await client.query('DELETE FROM survey_product_schedules WHERE survey_id = $1', [surveyId]);
      for (const schedule of schedules) {
        const hasValue = schedule.hari || schedule.tanggal || schedule.rencana_area || schedule.target_item;
        if (!hasValue) continue;
        await client.query(
          `INSERT INTO survey_product_schedules
             (survey_id, hari, tanggal, rencana_area, target_item)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            surveyId,
            schedule.hari || null,
            schedule.tanggal || null,
            schedule.rencana_area || null,
            schedule.target_item || null
          ]
        );
      }

      await client.query('COMMIT');
      
      try {
        const currentAffected = [];
        if (data.leader_surveyor_id) currentAffected.push(data.leader_surveyor_id);
        if (Array.isArray(data.leader_surveyor)) data.leader_surveyor.forEach(u => (u.id || u.value) && currentAffected.push(u.id || u.value));
        if (Array.isArray(data.anggota_surveyor)) data.anggota_surveyor.forEach(u => (u.id || u.value) && currentAffected.push(u.id || u.value));
        
        const allAffected = [...new Set([...oldAffectedUsers, ...currentAffected])];
        syncSurveyPermissionsForUsers(pool, allAffected).catch(console.error);
      } catch (e) {
        console.error('Error syncing permissions:', e);
      }

      res.json({
        survey_id: surveyId,
        no_survey: surveyNo,
        status: normalizedStatus
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error saving survey product draft:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat menyimpan draft survey product' });
    } finally {
      client.release();
    }
  });

  router.get('/product-drafts', async (req, res) => {
    try {
      const { scope, userId, divisiId, isSuperAdmin } = await getUserPermissionScope(pool, req.user, 'survey_product_view');

      let whereClause = '';
      const queryParams = [];
      const userName = req.user?.name || '';

      if (!isSuperAdmin && scope !== 'ALL') {
        if (scope === 'DIVISION') {
          whereClause = `
            WHERE (
               creator.divisi_id = $1
               OR spd.leader_surveyor_id = $2
               OR (spd.leader_surveyor::jsonb @> $3::jsonb)
               OR (spd.anggota_surveyor::jsonb @> $3::jsonb)
               OR (spd.leader_surveyor::jsonb @> $4::jsonb)
               OR (spd.anggota_surveyor::jsonb @> $4::jsonb)
               OR (spd.created_by::text = $5::text)
               OR (spd.created_by::text = $6::text)
            )
          `;
          queryParams.push(
            divisiId || 0,
            userId,
            JSON.stringify([{ value: userId }]),
            JSON.stringify([{ id: userId }]),
            String(userId),
            userName
          );
        } else {
          whereClause = `
            WHERE (
               spd.leader_surveyor_id = $1
               OR (spd.leader_surveyor::jsonb @> $2::jsonb)
               OR (spd.anggota_surveyor::jsonb @> $2::jsonb)
               OR (spd.leader_surveyor::jsonb @> $3::jsonb)
               OR (spd.anggota_surveyor::jsonb @> $3::jsonb)
               OR (spd.created_by::text = $4::text)
               OR (spd.created_by::text = $5::text)
            )
          `;
          queryParams.push(
            userId,
            JSON.stringify([{ value: userId }]),
            JSON.stringify([{ id: userId }]),
            String(userId),
            userName
          );
        }
      } else {
        whereClause = '';
      }

      const result = await pool.query(`
        SELECT
          spd.id,
          spd.no_survey,
          spd.nama_client,
          spd.plant_area,
          spd.alamat_lokasi,
          spd.tanggal_mulai,
          spd.status,
          spd.nama_marketing,
          spd.leader_surveyor_name,
          spd.nama_surveyor,
          COALESCE(progress.jumlah_item, 0)::int AS jumlah_item,
          COALESCE(progress.jumlah_jenis_product, 0)::int AS jumlah_jenis_product,
          COALESCE(progress.percent_kelengkapan, 0)::int AS percent_kelengkapan,
          COALESCE(progress.products, '[]'::json) AS product_progress
        FROM survey_product_data spd
        LEFT JOIN LATERAL (
          SELECT divisi_id
          FROM users u
          WHERE spd.created_by::text = u.name
             OR spd.created_by::text = u.username
             OR (spd.created_by::text ~ '^[0-9]+$' AND spd.created_by::text::bigint = u.id)
          LIMIT 1
        ) creator ON true
        LEFT JOIN (
          SELECT
            survey_id,
            COUNT(*)::int AS jumlah_item,
            COUNT(DISTINCT product_code)::int AS jumlah_jenis_product,
            COALESCE(ROUND(AVG(percent)), 0)::int AS percent_kelengkapan,
            COALESCE(json_agg(json_build_object('code', product_code, 'percent', percent)) FILTER (WHERE product_code IS NOT NULL), '[]'::json) AS products
          FROM survey_product_progress
          GROUP BY survey_id
        ) progress ON progress.survey_id = spd.id
        ${whereClause}
        ORDER BY spd.updated_at DESC, spd.created_at DESC, spd.id DESC
      `, queryParams);

      res.json({
        data: result.rows.map(row => ({
          id: row.id,
          no_survey: row.no_survey,
          lokasi: row.plant_area || [row.nama_client, row.plant_area, row.alamat_lokasi].filter(Boolean).join(' - '),
          customer: row.nama_client,
          marketing: row.nama_marketing,
          leader_surveyor: row.leader_surveyor_name || row.nama_surveyor,
          tanggal: row.tanggal_mulai,
          status: row.status,
          jumlah_item: Number(row.jumlah_item || 0),
          jumlah_jenis_product: Number(row.jumlah_jenis_product || 0),
          percent_kelengkapan: Number(row.percent_kelengkapan || 0),
          product_progress: row.product_progress
        }))
      });
    } catch (error) {
      console.error('Error fetching survey product drafts:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat mengambil daftar survey product' });
    }
  });

  router.get('/product-drafts/:id', async (req, res) => {
    try {
      const { id } = req.params;
      if (!/^\d+$/.test(id)) {
        return res.status(404).json({ error: 'Survey product tidak ditemukan' });
      }
      await pool.query(
        `CREATE TABLE IF NOT EXISTS survey_product_lpp_lhp (
           id SERIAL PRIMARY KEY,
           survey_id INTEGER UNIQUE NOT NULL REFERENCES survey_product_data(id) ON DELETE CASCADE,
           engine TEXT,
           model TEXT,
           reported TEXT,
           drawing VARCHAR(50),
           drawing_ref TEXT,
           size_change VARCHAR(50),
           size_note TEXT,
           condition TEXT,
           measurement TEXT,
           utilities TEXT,
           transport TEXT,
           risk TEXT,
           manpower TEXT,
           duration TEXT,
           tools TEXT,
           safety TEXT,
           working VARCHAR(50),
           working_note TEXT,
           homebase TEXT,
           leader_name TEXT,
           marketing_sign TEXT,
           engineer_sign TEXT,
           admin_k3 TEXT,
           lpp_date TEXT,
           prod TEXT,
           log TEXT,
           admmkt TEXT,
           tech_name TEXT,
           log_name TEXT,
           adm_name TEXT,
           mgr_name TEXT,
           lpp_no VARCHAR(50),
           lhp_no VARCHAR(50),
           approval_status VARCHAR(50) DEFAULT 'Draft',
           is_eligible BOOLEAN DEFAULT FALSE,
           approved_by TEXT,
           approved_at TIMESTAMP,
           approval_notes TEXT,
           created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
           updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
         )`
      ).catch(() => {});
      const surveyResult = await pool.query(
        `SELECT
           id,
           no_survey,
           nama_client,
           plant_area,
           alamat_lokasi,
           to_char(tanggal_mulai, 'YYYY-MM-DD') AS tanggal_mulai,
           nama_surveyor,
           leader_surveyor_id,
           leader_surveyor_name,
           leader_surveyor,
           anggota_surveyor,
           nama_marketing,
           pic_client,
           kontak_pic,
           no_inquiry,
           tujuan_survey,
           status
         FROM survey_product_data
         WHERE id = $1`,
        [id]
      );

      if (surveyResult.rows.length > 0) {
        const lppLhpResult = await pool.query(
          `SELECT * FROM survey_product_lpp_lhp WHERE survey_id = $1`,
          [id]
        ).catch(() => ({ rows: [] }));
        const row = lppLhpResult.rows[0] || {};
        surveyResult.rows[0].lpp_lhp_data = {
          engine: row.engine || '',
          model: row.model || '',
          reported: row.reported || '',
          drawing: row.drawing || '',
          drawingRef: row.drawing_ref || '',
          sizeChange: row.size_change || '',
          sizeNote: row.size_note || '',
          condition: row.condition || '',
          measurement: row.measurement || '',
          utilities: row.utilities || '',
          transport: row.transport || '',
          risk: row.risk || '',
          manpower: row.manpower || '',
          duration: row.duration || '',
          tools: row.tools || '',
          safety: row.safety || '',
          working: row.working || '',
          workingNote: row.working_note || '',
          homebase: row.homebase || '',
          leaderName: row.leader_name || '',
          marketingSign: row.marketing_sign || '',
          engineerSign: row.engineer_sign || '',
          admin: row.admin_k3 || '',
          lppDate: row.lpp_date || '',
          prod: row.prod || '',
          log: row.log || '',
          admmkt: row.admmkt || '',
          techName: row.tech_name || '',
          logName: row.log_name || '',
          admName: row.adm_name || '',
          mgrName: row.mgr_name || '',
        };
      }

      if (surveyResult.rows.length === 0) {
        return res.status(404).json({ error: 'Survey product tidak ditemukan' });
      }

      const productsResult = await pool.query(
        `SELECT nama_produk, deskripsi, jumlah
         FROM survey_product_planned_items
         WHERE survey_id = $1
         ORDER BY id`,
        [id]
      );

      const schedulesResult = await pool.query(
        `SELECT id, hari, to_char(tanggal, 'YYYY-MM-DD') AS tanggal, rencana_area, target_item
         FROM survey_product_schedules
         WHERE survey_id = $1
         ORDER BY id`,
        [id]
      );

      const persiapanResult = await pool.query(
        `SELECT sp.master_persiapan_id, sp.digunakan, sp.qty, 
                mp.label, mp.jenis, mp.ket_tambahan
         FROM survey_product_persiapan sp
         JOIN master_survey_persiapan mp ON mp.id = sp.master_persiapan_id
         WHERE sp.survey_id = $1`,
        [id]
      );

      const actualSchedulesResult = await pool.query(
        `SELECT id, hari_ke, to_char(tanggal, 'YYYY-MM-DD') AS tanggal, kegiatan
         FROM survey_product_actual_schedules
         WHERE survey_id = $1
         ORDER BY id`,
        [id]
      );

      const productProgressResult = await pool.query(
        `SELECT id, product_name, product_code, percent, form_data, hari_ke, display_id, lokasi
         FROM survey_product_progress
         WHERE survey_id = $1
         ORDER BY id`,
        [id]
      );

      const row = surveyResult.rows[0];
      res.json({
        survey_id: row.id,
        data: {
          no_survey: row.no_survey || '',
          nama_client: row.nama_client || '',
          plant_area: row.plant_area || '',
          alamat_lokasi: row.alamat_lokasi || '',
          tanggal_mulai: row.tanggal_mulai || '',
          nama_surveyor: row.nama_surveyor || '',
          leader_surveyor_id: row.leader_surveyor_id || '',
          leader_surveyor_name: row.leader_surveyor_name || '',
          leader_surveyor: row.leader_surveyor || [],
          anggota_surveyor: row.anggota_surveyor || [],
          nama_marketing: row.nama_marketing || '',
          no_inquiry: row.no_inquiry || '',
          pic_client: row.pic_client || '',
          kontak_pic: row.kontak_pic || '',
          tujuan_survey: row.tujuan_survey || '',
          status: row.status || 'Draft',
          lpp_lhp_data: row.lpp_lhp_data || {},
          selectedProducts: productsResult.rows
            .map(product => product.deskripsi || product.nama_produk)
            .filter(Boolean),
          schedules: schedulesResult.rows.length
            ? schedulesResult.rows.map(schedule => ({
                id: schedule.id,
                hari: schedule.hari || '',
                tanggal: schedule.tanggal || '',
                rencana_area: schedule.rencana_area || '',
                target_item: schedule.target_item || ''
              }))
            : [{ id: 1, hari: '', tanggal: '', rencana_area: '', target_item: '' }]
        },
        persiapan: {
          items: persiapanResult.rows.map(item => ({
            id: item.master_persiapan_id,
            label: item.label,
            jenis: item.jenis,
            ket_tambahan: item.ket_tambahan
          })),
          state: persiapanResult.rows.reduce((acc, item) => {
            acc[item.master_persiapan_id] = {
              digunakan: item.digunakan,
              qty: item.qty || 1
            };
            return acc;
          }, {})
        },
        lapangan: {
          actualSchedules: actualSchedulesResult.rows.length
            ? actualSchedulesResult.rows.map(schedule => ({
                id: schedule.id,
                hari_ke: schedule.hari_ke || '',
                tanggal: schedule.tanggal || '',
                kegiatan: schedule.kegiatan || ''
              }))
            : [{ id: 1, hari_ke: '', tanggal: '', kegiatan: '' }],
          productProgress: productProgressResult.rows.map(product => ({
            id: product.id,
            code: product.product_code || '',
            name: product.product_name || '',
            displayId: product.display_id || product.product_code || '',
            lokasi: product.lokasi || '',
            hari_ke: product.hari_ke || 1,
            percent: Number(product.percent || 0),
            formData: product.form_data || {}
          }))
        }
      });
    } catch (error) {
      console.error('Error fetching survey product draft:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat mengambil data survey product' });
    }
  });

  router.post('/product-drafts/:id/persiapan', async (req, res) => {
    const client = await pool.connect();
    try {
      const { id } = req.params;
      const { items = [], status = 'Draft' } = req.body;
      const normalizedStatus = status === 'draft' ? 'Draft' : status;

      await client.query('BEGIN');

      const existing = await client.query(
        'SELECT id, status FROM survey_product_data WHERE id = $1',
        [id]
      );
      if (existing.rows.length === 0) {
        throw new Error(`Draft survey product dengan id ${id} tidak ditemukan`);
      }
      if (isFinalSurveyStatus(existing.rows[0].status)) {
        await client.query('ROLLBACK');
        return res.json({ survey_id: Number(id), status: existing.rows[0].status });
      }

      await client.query('DELETE FROM survey_product_persiapan WHERE survey_id = $1', [id]);

      for (const item of items) {
        if (!item.master_persiapan_id) continue;
        
        let actualMasterId = item.master_persiapan_id;
        
        // If it's a custom item created on the frontend
        if (item.is_custom) {
          const insertMaster = await client.query(
            `INSERT INTO master_survey_persiapan (jenis, label, ket_tambahan)
             VALUES ($1, $2, $3)
             RETURNING id`,
            [item.jenis, item.label, item.ket_tambahan]
          );
          actualMasterId = insertMaster.rows[0].id;
        }

        await client.query(
          `INSERT INTO survey_product_persiapan
             (survey_id, master_persiapan_id, digunakan, qty)
           VALUES ($1, $2, $3, $4)`,
          [
            id,
            actualMasterId,
            Boolean(item.digunakan),
            item.qty || 0
          ]
        );
      }

      await client.query(
        `UPDATE survey_product_data
         SET status = $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [normalizedStatus, id]
      );

      await client.query('COMMIT');
      
      try {
        const surveyRes = await pool.query('SELECT leader_surveyor_id, leader_surveyor, anggota_surveyor FROM survey_product_data WHERE id = $1', [id]);
        if (surveyRes.rows.length > 0) {
          const sData = surveyRes.rows[0];
          const affectedUsers = [];
          if (sData.leader_surveyor_id) affectedUsers.push(sData.leader_surveyor_id);
          if (Array.isArray(sData.leader_surveyor)) sData.leader_surveyor.forEach(u => (u.id || u.value) && affectedUsers.push(u.id || u.value));
          if (Array.isArray(sData.anggota_surveyor)) sData.anggota_surveyor.forEach(u => (u.id || u.value) && affectedUsers.push(u.id || u.value));
          syncSurveyPermissionsForUsers(pool, affectedUsers).catch(console.error);
        }
      } catch (e) {
        console.error('Error syncing permissions:', e);
      }

      res.json({ survey_id: Number(id), status: normalizedStatus });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error saving survey product persiapan:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat menyimpan draft persiapan' });
    } finally {
      client.release();
    }
  });

  // ─── DELETE /product-drafts/:id ──────────────────────────────────────────
  router.delete('/product-drafts/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const existing = await pool.query('SELECT id FROM survey_product_data WHERE id = $1', [id]);
      
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: 'Data tidak ditemukan' });
      }

      await pool.query('DELETE FROM survey_product_data WHERE id = $1', [id]);
      res.json({ success: true, message: 'Data berhasil dihapus' });
    } catch (error) {
      console.error('Error deleting survey product:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat menghapus data' });
    }
  });

  router.patch('/product-drafts/:id/lpp-lhp', async (req, res) => {
    try {
      const { id } = req.params;
      const d = req.body?.lpp_lhp_data || {};
      if (!/^\d+$/.test(id)) {
        return res.status(404).json({ error: 'Survey product tidak ditemukan' });
      }
      await pool.query(
        `CREATE TABLE IF NOT EXISTS survey_product_lpp_lhp (
           id SERIAL PRIMARY KEY,
           survey_id INTEGER UNIQUE NOT NULL REFERENCES survey_product_data(id) ON DELETE CASCADE,
           engine TEXT, model TEXT, reported TEXT, drawing VARCHAR(50), drawing_ref TEXT,
           size_change VARCHAR(50), size_note TEXT, condition TEXT, measurement TEXT,
           utilities TEXT, transport TEXT, risk TEXT, manpower TEXT, duration TEXT,
           tools TEXT, safety TEXT, working VARCHAR(50), working_note TEXT, homebase TEXT,
           leader_name TEXT, marketing_sign TEXT, engineer_sign TEXT,
           admin_k3 TEXT, lpp_date TEXT, prod TEXT, log TEXT, admmkt TEXT,
           tech_name TEXT, log_name TEXT, adm_name TEXT, mgr_name TEXT,
           lpp_no VARCHAR(50), lhp_no VARCHAR(50),
           approval_status VARCHAR(50) DEFAULT 'Draft',
           is_eligible BOOLEAN DEFAULT FALSE,
           approved_by TEXT, approved_at TIMESTAMP, approval_notes TEXT,
           created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
           updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
         )`
      ).catch(() => {});
      await pool.query(
        `INSERT INTO survey_product_lpp_lhp (
           survey_id, engine, model, reported, drawing, drawing_ref,
           size_change, size_note, condition, measurement, utilities,
           transport, risk, manpower, duration, tools, safety,
           working, working_note, homebase, leader_name, marketing_sign, engineer_sign,
           admin_k3, lpp_date, prod, log, admmkt, tech_name, log_name, adm_name, mgr_name
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11,
           $12, $13, $14, $15, $16, $17,
           $18, $19, $20, $21, $22, $23,
           $24, $25, $26, $27, $28, $29, $30, $31, $32
         )
         ON CONFLICT (survey_id) DO UPDATE SET
           engine = EXCLUDED.engine, model = EXCLUDED.model, reported = EXCLUDED.reported,
           drawing = EXCLUDED.drawing, drawing_ref = EXCLUDED.drawing_ref,
           size_change = EXCLUDED.size_change, size_note = EXCLUDED.size_note,
           condition = EXCLUDED.condition, measurement = EXCLUDED.measurement,
           utilities = EXCLUDED.utilities, transport = EXCLUDED.transport,
           risk = EXCLUDED.risk, manpower = EXCLUDED.manpower, duration = EXCLUDED.duration,
           tools = EXCLUDED.tools, safety = EXCLUDED.safety,
           working = EXCLUDED.working, working_note = EXCLUDED.working_note,
           homebase = EXCLUDED.homebase, leader_name = EXCLUDED.leader_name,
           marketing_sign = EXCLUDED.marketing_sign, engineer_sign = EXCLUDED.engineer_sign,
           admin_k3 = EXCLUDED.admin_k3, lpp_date = EXCLUDED.lpp_date,
           prod = EXCLUDED.prod, log = EXCLUDED.log, admmkt = EXCLUDED.admmkt,
           tech_name = EXCLUDED.tech_name, log_name = EXCLUDED.log_name,
           adm_name = EXCLUDED.adm_name, mgr_name = EXCLUDED.mgr_name,
           updated_at = CURRENT_TIMESTAMP`,
        [
          id, d.engine || '', d.model || '', d.reported || '', d.drawing || '', d.drawingRef || '',
          d.sizeChange || '', d.sizeNote || '', d.condition || '', d.measurement || '', d.utilities || '',
          d.transport || '', d.risk || '', d.manpower || '', d.duration || '', d.tools || '', d.safety || '',
          d.working || '', d.workingNote || '', d.homebase || '', d.leaderName || '', d.marketingSign || '', d.engineerSign || '',
          d.admin || '', d.lppDate || '', d.prod || '', d.log || '', d.admmkt || '',
          d.techName || '', d.logName || '', d.admName || '', d.mgrName || '',
        ]
      );

      await pool.query(
        `CREATE TABLE IF NOT EXISTS survey_product_lpp_lhp_history (
           id SERIAL PRIMARY KEY,
           lpp_lhp_id INTEGER REFERENCES survey_product_lpp_lhp(id) ON DELETE CASCADE,
           survey_id INTEGER NOT NULL REFERENCES survey_product_data(id) ON DELETE CASCADE,
           revision_no INTEGER NOT NULL DEFAULT 1,
           action_type VARCHAR(30) NOT NULL DEFAULT 'update',
           changed_by TEXT,
           notes TEXT,
           data_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
           created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
         )`
      ).catch(() => {});

      const lppRow = await pool.query('SELECT id FROM survey_product_lpp_lhp WHERE survey_id = $1', [id]);
      const lppLhpId = lppRow.rows[0]?.id || null;
      const revRes = await pool.query(
        'SELECT COALESCE(MAX(revision_no), 0) + 1 AS next_rev FROM survey_product_lpp_lhp_history WHERE survey_id = $1',
        [id]
      );
      const nextRev = revRes.rows[0]?.next_rev || 1;
      const changedBy = req.user?.name || req.user?.username || req.user?.email || 'System';

      await pool.query(
        `INSERT INTO survey_product_lpp_lhp_history (
           lpp_lhp_id, survey_id, revision_no, action_type, changed_by, data_snapshot
         ) VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
        [lppLhpId, id, nextRev, nextRev === 1 ? 'create' : 'update', changedBy, JSON.stringify(d)]
      ).catch(() => {});

      res.json({ success: true, lpp_lhp_data: d, revision_no: nextRev });
    } catch (err) {
      res.status(500).json({ error: 'Gagal menyimpan data LPP/LHP', details: err.message });
    }
  });

  router.get('/product-drafts/:id/lpp-lhp/history', async (req, res) => {
    try {
      const { id } = req.params;
      if (!/^\d+$/.test(id)) {
        return res.status(404).json({ error: 'Survey product tidak ditemukan' });
      }
      const result = await pool.query(
        `SELECT id, revision_no, action_type, changed_by, notes, data_snapshot, created_at
         FROM survey_product_lpp_lhp_history
         WHERE survey_id = $1
         ORDER BY revision_no DESC, created_at DESC`,
        [id]
      ).catch(() => ({ rows: [] }));
      res.json({ history: result.rows });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mengambil riwayat revisi LPP/LHP', details: err.message });
    }
  });

  router.patch('/product-drafts/:id/status', async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;

      if (!(await isAdminUser(req.user))) {
        return res.status(403).json({ error: 'Hanya admin yang dapat mengubah status survey product' });
      }

      const normalizedStatus = status === 'draft' ? 'Draft' : status;
      const allowedStatuses = new Set(['Draft', 'Open', 'On Progress', 'Persiapan', 'Lapangan', 'Completed', 'Complited', 'Selesai', 'Closed', 'Batal']);
      if (!allowedStatuses.has(normalizedStatus)) {
        return res.status(400).json({ error: 'Status survey product tidak valid' });
      }

      const result = await pool.query(
        `UPDATE survey_product_data
         SET status = $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2
         RETURNING id, status`,
        [normalizedStatus, id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Survey product tidak ditemukan' });
      }

      res.json({ survey_id: Number(result.rows[0].id), status: result.rows[0].status });
    } catch (error) {
      console.error('Error updating survey product status:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat mengubah status survey product' });
    }
  });

  // ─── GET /product-drafts/:id/tokens ────────────────────────────────────────
  router.get('/product-drafts/:id/tokens', async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `SELECT user_id, user_name as name, role, token
         FROM survey_product_tokens
         WHERE survey_id = $1
         ORDER BY id ASC`,
        [id]
      );
      res.json({ tokens: result.rows });
    } catch (error) {
      console.error('Error fetching survey tokens:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat mengambil token survey' });
    }
  });

  // ─── POST /product-drafts/:id/tokens/generate ──────────────────────────────
  router.post('/product-drafts/:id/tokens/generate', async (req, res) => {
    const client = await pool.connect();
    try {
      const { id } = req.params;
      await client.query('BEGIN');

      const survey = await client.query(
        `SELECT leader_surveyor, anggota_surveyor
         FROM survey_product_data
         WHERE id = $1`,
        [id]
      );

      if (survey.rows.length === 0) {
        throw new Error(`Survey dengan id ${id} tidak ditemukan`);
      }

      const leaderSurveyor = survey.rows[0].leader_surveyor || [];
      const anggotaSurveyor = survey.rows[0].anggota_surveyor || [];

      // Combine users
      const users = [];
      leaderSurveyor.forEach(u => {
        if (u.id || u.name) users.push({ ...u, role: 'Leader Surveyor' });
      });
      anggotaSurveyor.forEach(u => {
        if (u.id || u.name) users.push({ ...u, role: 'Surveyor' });
      });

      const generateToken = () => Math.floor(100000 + Math.random() * 900000).toString();

      await client.query('DELETE FROM survey_product_tokens WHERE survey_id = $1', [id]);

      const tokens = [];
      for (const u of users) {
        const token = generateToken();
        const userId = u.id || u.name;
        const userName = u.name || u.email || userId;
        await client.query(
          `INSERT INTO survey_product_tokens (survey_id, user_id, user_name, role, token)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, userId, userName, u.role, token]
        );
        tokens.push({ user_id: userId, name: userName, role: u.role, token });
      }

      await client.query('COMMIT');
      res.json({ tokens });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error generating tokens:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat membuat token' });
    } finally {
      client.release();
    }
  });

  // ─── GET /surveys/:surveyId/items ──────────────────────────────────────────
  // Ambil semua item dan jawaban untuk reload survei yang sudah ada.
  router.get('/surveys/:surveyId/items', async (req, res) => {
    try {
      const { surveyId } = req.params;

      const itemsResult = await pool.query(`
        SELECT
          si.id                  AS survey_item_id,
          si.item_no,
          si.status,
          p.code                 AS product_code,
          p.name                 AS product_name,
          tp.id                  AS template_product_id,
          v.version_no
        FROM survey_engine.survey_items si
        JOIN survey_engine.template_products tp ON tp.id = si.template_product_id
        JOIN survey_engine.products p           ON p.id  = tp.product_id
        JOIN survey_engine.survey_template_versions v ON v.id = tp.version_id
        WHERE si.survey_id = $1
        ORDER BY si.item_no
      `, [surveyId]);

      const items = [];
      for (const item of itemsResult.rows) {
        const answersResult = await pool.query(`
          SELECT
            tq.question_key,
            sa.answer_json
          FROM survey_engine.survey_answers sa
          JOIN survey_engine.template_product_questions tpq ON tpq.id = sa.template_product_question_id
          JOIN survey_engine.template_questions tq          ON tq.id  = tpq.template_question_id
          WHERE sa.survey_item_id = $1
        `, [item.survey_item_id]);

        const answers = {};
        answersResult.rows.forEach(row => {
          try { answers[row.question_key] = JSON.parse(row.answer_json); }
          catch { answers[row.question_key] = row.answer_json; }
        });

        items.push({
          survey_item_id:      item.survey_item_id,
          item_no:             item.item_no,
          status:              item.status,
          product_code:        item.product_code,
          product_name:        item.product_name,
          template_product_id: item.template_product_id,
          version_no:          item.version_no,
          answers
        });
      }

      res.json({ survey_id: parseInt(surveyId), items });
    } catch (error) {
      console.error('Error fetching survey items:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat mengambil data survei' });
    }
  });

  // Endpoint untuk menyimpan data Step 3 (Lapangan)
  router.post('/submit-lapangan', async (req, res) => {

    const client = await pool.connect();
    try {
      const { survey_id, schedules = [], products = [], status = 'Draft' } = req.body;
      
      if (!survey_id) {
        return res.status(400).json({ error: 'survey_id diperlukan' });
      }

      await client.query('BEGIN');

      const hasProducts = products && products.length > 0;
      let finalStatus = status === 'draft' ? 'Draft' : status;

      // Allow backend to intelligently set Open vs On Progress
      // Allow backend to intelligently set Open vs On Progress
      if (!['Completed', 'Selesai', 'Closed', 'Batal'].includes(finalStatus)) {
        finalStatus = hasProducts ? 'On Progress' : 'Open';
      }

      const allowedStatuses = new Set(['Draft', 'Open', 'On Progress', 'Persiapan', 'Lapangan', 'Completed', 'Complited', 'Selesai', 'Closed', 'Batal']);
      if (!allowedStatuses.has(finalStatus)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Status survey product tidak valid' });
      }

      const existing = await client.query(
        'SELECT id, status FROM survey_product_data WHERE id = $1',
        [survey_id]
      );
      if (existing.rows.length === 0) {
        throw new Error(`Draft survey product dengan id ${survey_id} tidak ditemukan`);
      }
      if (isFinalSurveyStatus(existing.rows[0].status)) {
        await client.query('ROLLBACK');
        return res.json({
          message: 'Survey sudah selesai, data lapangan tidak diubah',
          survey_id: Number(survey_id),
          status: existing.rows[0].status
        });
      }

      // 1. Simpan schedules
      // Hapus data lama agar tergantikan
      await client.query('DELETE FROM survey_product_actual_schedules WHERE survey_id = $1', [survey_id]);
      
      if (schedules.length > 0) {
        for (const s of schedules) {
          const hasValue = s.hari_ke || s.tanggal || s.kegiatan;
          if (!hasValue) continue;
          await client.query(
            `INSERT INTO survey_product_actual_schedules (survey_id, hari_ke, tanggal, kegiatan) 
             VALUES ($1, $2, $3, $4)`,
            [survey_id, s.hari_ke || null, s.tanggal || null, s.kegiatan || '']
          );
        }
      }

      // 2. Simpan produk (progress & data form dinamis)
      await client.query('DELETE FROM survey_product_progress WHERE survey_id = $1', [survey_id]);

      if (products.length > 0) {
        for (const p of products) {
          if (!p.code && !p.name) continue;
          await client.query(
            `INSERT INTO survey_product_progress 
             (survey_id, product_name, product_code, percent, form_data, hari_ke, display_id, lokasi, filled_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
              survey_id, 
              p.name, 
              p.code, 
              p.percent || 0, 
              p.formData ? JSON.stringify(p.formData) : '{}',
              p.hari_ke || 1,
              p.displayId || p.code,
              p.lokasi || '',
              p.filled_by || null
            ]
          );
        }
      }

      await client.query(
        `UPDATE survey_product_data
         SET status = $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [finalStatus, survey_id]
      );

      await client.query('COMMIT');
      
      try {
        const surveyRes = await pool.query('SELECT leader_surveyor_id, leader_surveyor, anggota_surveyor FROM survey_product_data WHERE id = $1', [survey_id]);
        if (surveyRes.rows.length > 0) {
          const sData = surveyRes.rows[0];
          const affectedUsers = [];
          if (sData.leader_surveyor_id) affectedUsers.push(sData.leader_surveyor_id);
          if (Array.isArray(sData.leader_surveyor)) sData.leader_surveyor.forEach(u => (u.id || u.value) && affectedUsers.push(u.id || u.value));
          if (Array.isArray(sData.anggota_surveyor)) sData.anggota_surveyor.forEach(u => (u.id || u.value) && affectedUsers.push(u.id || u.value));
          syncSurveyPermissionsForUsers(pool, affectedUsers).catch(console.error);
        }
      } catch (e) {
        console.error('Error syncing permissions:', e);
      }

      res.json({
        message: 'Data lapangan berhasil disimpan',
        survey_id: Number(survey_id),
        status: finalStatus
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error saving lapangan:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat menyimpan data lapangan' });
    } finally {
      client.release();
    }
  });

  // Endpoint untuk menyimpan jawaban dinamis per produk (tabel relasional, bukan JSONB)
  router.post('/submit-dynamic', async (req, res) => {
    const client = await pool.connect();
    try {
      const {
        survey_id,
        product_code,
        item_no,
        template_product_id: tpIdFromClient, // opsional — untuk mengunci versi
        answers,
        custom_refs
      } = req.body;

      if (!survey_id || !product_code) {
        return res.status(400).json({ error: 'survey_id dan product_code diperlukan' });
      }

      await client.query('BEGIN');

      // 1. Verifikasi survey ada
      const surveyCheck = await client.query(
        `SELECT id FROM survey_engine.surveys WHERE id = $1`,
        [survey_id]
      );
      if (surveyCheck.rows.length === 0) {
        throw new Error(`Survei dengan id ${survey_id} tidak ditemukan`);
      }

      // 2. Dapatkan template_product_id dari product_code (published)
      let templateProductId = tpIdFromClient;
      if (!templateProductId) {
        const checkProduct = await client.query(`
          SELECT tp.id
          FROM survey_engine.template_products tp
          JOIN survey_engine.products p ON p.id = tp.product_id
          JOIN survey_engine.survey_template_versions v ON v.id = tp.version_id
          JOIN survey_engine.survey_templates st ON st.id = v.template_id
          WHERE p.code = $1
            AND st.code = 'GTE_PRODUCT_SURVEY'
            AND v.status = 'published'
          LIMIT 1
        `, [product_code]);

        if (checkProduct.rows.length === 0) {
          throw new Error(`Template product tidak ditemukan untuk ${product_code}`);
        }
        templateProductId = checkProduct.rows[0].id;
      }

      // 3. Dapatkan atau buat survey_items
      let surveyItemId;
      const checkItem = await client.query(
        `SELECT id FROM survey_engine.survey_items
         WHERE survey_id = $1 AND template_product_id = $2 AND item_no = $3`,
        [survey_id, templateProductId, item_no || 1]
      );
      if (checkItem.rows.length === 0) {
        const newItem = await client.query(
          `INSERT INTO survey_engine.survey_items
             (survey_id, template_product_id, item_no, status)
           VALUES ($1, $2, $3, 'in_progress')
           RETURNING id`,
          [survey_id, templateProductId, item_no || 1]
        );
        surveyItemId = newItem.rows[0].id;
      } else {
        surveyItemId = checkItem.rows[0].id;
        // Bersihkan jawaban lama (full replace per save)
        await client.query(`DELETE FROM survey_engine.survey_answers WHERE survey_item_id = $1`, [surveyItemId]);
        await client.query(`DELETE FROM survey_engine.survey_parameter_values WHERE survey_item_id = $1`, [surveyItemId]);
      }

      // 4. Pre-fetch semua question_key → tpq_id mapping dalam 1 query (efisien)
      if (answers && typeof answers === 'object') {
        const tpqMap = await client.query(`
          SELECT tpq.id, tq.question_key
          FROM survey_engine.template_product_questions tpq
          JOIN survey_engine.template_questions tq ON tq.id = tpq.template_question_id
          WHERE tpq.template_product_id = $1
        `, [templateProductId]);

        const keyToTpqId = {};
        tpqMap.rows.forEach(r => { keyToTpqId[r.question_key] = r.id; });

        const processedKeys = new Set();
        for (const [key, val] of Object.entries(answers)) {
          if (key.endsWith('_lainnya') || key === 'custom_refs') continue;
          if (processedKeys.has(key)) continue;
          processedKeys.add(key);
          if (val === undefined || val === null || val === '') continue;

          // Gabungkan nilai "Lainnya" / "Custom" jika ada
          let finalVal = val;
          const lainnyaKey = `${key}_lainnya`;
          if (
            answers[lainnyaKey] !== undefined &&
            answers[lainnyaKey] !== '' &&
            typeof val === 'string' &&
            (val.toLowerCase().includes('lainnya') || val.toLowerCase().includes('custom'))
          ) {
            finalVal = answers[lainnyaKey];
          }

          const tpqId = keyToTpqId[key];
          if (!tpqId) continue; // Pertanyaan tidak ada di template ini

          await client.query(
            `INSERT INTO survey_engine.survey_answers
               (survey_item_id, template_product_question_id, answer_json)
             VALUES ($1, $2, $3)`,
            [surveyItemId, tpqId, JSON.stringify(finalVal)]
          );
        }
      }

      // 5. Simpan custom_refs ke survey_parameter_values
      if (custom_refs && Array.isArray(custom_refs)) {
        for (const ref of custom_refs) {
          if (ref.parameter && ref.value !== undefined && ref.value !== '') {
            await client.query(`
              INSERT INTO survey_engine.survey_parameter_values
                (survey_item_id, parameter_name, value_text, tolerance_text)
              VALUES ($1, $2, $3, $4)
            `, [surveyItemId, ref.parameter, String(ref.value), ref.tolerance || null]);
          }
        }
      }

      await client.query('COMMIT');
      res.json({
        message:        'Data produk berhasil disimpan',
        survey_item_id: surveyItemId,
        survey_id
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error saving dynamic survey:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat menyimpan data dinamis' });
    } finally {
      client.release();
    }
  });

  // ─── POST /product-drafts/:id/tokens/verify ────────────────────────────────
  router.post('/product-drafts/:id/tokens/verify', async (req, res) => {
    const { id } = req.params;
    const { token, userId } = req.body;
    
    try {
      const result = await pool.query(
        'SELECT * FROM survey_product_tokens WHERE survey_id = $1 AND token = $2 AND user_id = $3',
        [id, token, userId]
      );
      if (result.rows.length > 0) {
        res.json({ success: true });
      } else {
        res.status(401).json({ success: false, error: 'Token tidak valid atau bukan token untuk akun Anda' });
      }
    } catch (error) {
      console.error('Error verifying token:', error);
      res.status(500).json({ error: 'Terjadi kesalahan saat verifikasi token' });
    }
  });

  // ─── ADMIN: SURVEY QUESTIONS MANAGEMENT ─────────────────────────────────────
  // 1. GET /admin/products - List all active survey products
  router.get('/admin/products', async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT id, code, name, is_active
        FROM survey_engine.products
        WHERE is_active = true
        ORDER BY code ASC
      `);
      res.json(result.rows);
    } catch (error) {
      console.error('Error fetching admin products:', error);
      res.status(500).json({ error: 'Gagal mengambil daftar produk' });
    }
  });

  // 1b. POST /admin/products - Create a new survey product and link to template
  router.post('/admin/products', async (req, res) => {
    const client = await pool.connect();
    try {
      const { code, name } = req.body;
      const cleanCode = (code || '').trim().toUpperCase();
      const cleanName = (name || '').trim();

      if (!cleanCode || !cleanName) {
        return res.status(400).json({ error: 'Kode produk dan nama produk wajib diisi' });
      }

      await client.query('BEGIN');
      await client.query('SET search_path TO survey_engine, public');
      await client.query("SET LOCAL survey_engine.allow_admin_override = 'on'");

      // 1. Insert or activate product in survey_engine.products
      const prodResult = await client.query(`
        INSERT INTO survey_engine.products (code, name, is_active, updated_at)
        VALUES ($1, $2, true, NOW())
        ON CONFLICT (code) DO UPDATE
          SET name = EXCLUDED.name,
              is_active = true,
              updated_at = NOW()
        RETURNING id, code, name, is_active
      `, [cleanCode, cleanName]);

      const product = prodResult.rows[0];

      // 2. Link to active template_products for published version of GTE_PRODUCT_SURVEY
      await client.query(`
        INSERT INTO survey_engine.template_products (version_id, product_id)
        SELECT v.id, $1
        FROM survey_engine.survey_template_versions v
        JOIN survey_engine.survey_templates t ON v.template_id = t.id
        WHERE t.code = 'GTE_PRODUCT_SURVEY' AND v.status = 'published'
        ON CONFLICT DO NOTHING
      `, [product.id]);

      await client.query('COMMIT');
      res.status(201).json(product);
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error creating admin product:', error);
      res.status(500).json({ error: error.message || 'Gagal menyimpan produk baru' });
    } finally {
      client.release();
    }
  });

  // 1c. PUT /admin/products/:code - Update a survey product
  router.put('/admin/products/:code', async (req, res) => {
    try {
      const { code } = req.params;
      const { name } = req.body;
      const cleanCode = (code || '').trim().toUpperCase();
      const cleanName = (name || '').trim();

      if (!cleanName) {
        return res.status(400).json({ error: 'Nama produk wajib diisi' });
      }

      const result = await pool.query(`
        UPDATE survey_engine.products
        SET name = $1, updated_at = NOW()
        WHERE code = $2
        RETURNING id, code, name, is_active
      `, [cleanName, cleanCode]);

      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Produk tidak ditemukan' });
      }

      res.json(result.rows[0]);
    } catch (error) {
      console.error('Error updating admin product:', error);
      res.status(500).json({ error: error.message || 'Gagal mengubah produk' });
    }
  });

  // 1d. DELETE /admin/products/:code - Deactivate a survey product
  router.delete('/admin/products/:code', async (req, res) => {
    try {
      const { code } = req.params;
      const cleanCode = (code || '').trim().toUpperCase();

      const result = await pool.query(`
        UPDATE survey_engine.products
        SET is_active = false, updated_at = NOW()
        WHERE code = $1
        RETURNING id, code, name, is_active
      `, [cleanCode]);

      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Produk tidak ditemukan' });
      }

      res.json({ message: 'Produk berhasil dinonaktifkan', product: result.rows[0] });
    } catch (error) {
      console.error('Error deleting admin product:', error);
      res.status(500).json({ error: error.message || 'Gagal menghapus produk' });
    }
  });

  // 2. GET /admin/sections - List all distinct sections grouped by name (optionally filtered by product_code)
  router.get('/admin/sections', async (req, res) => {
    try {
      const { product_code } = req.query;
      let query = `
        SELECT
          MIN(COALESCE(tq.section_code_snapshot, s.code, 'general')) AS code,
          COALESCE(tq.section_label_snapshot, s.name, 'General') AS name,
          COUNT(tq.id)::int AS total_questions
        FROM survey_engine.template_questions tq
        LEFT JOIN survey_engine.sections s ON s.id = tq.section_id
        WHERE tq.deleted_at IS NULL
      `;
      const params = [];
      if (product_code && product_code !== 'ALL') {
        query += `
          AND EXISTS (
            SELECT 1 FROM survey_engine.template_product_questions tpq
            JOIN survey_engine.template_products tp ON tp.id = tpq.template_product_id
            JOIN survey_engine.products p ON p.id = tp.product_id
            WHERE tpq.template_question_id = tq.id
              AND p.code = $1
              AND tpq.deleted_at IS NULL
          )
        `;
        params.push(product_code);
      }
      query += `
        GROUP BY COALESCE(tq.section_label_snapshot, s.name, 'General')
        ORDER BY name ASC
      `;
      const result = await pool.query(query, params);
      res.json(result.rows);
    } catch (error) {
      console.error('Error fetching admin sections:', error);
      res.status(500).json({ error: 'Gagal mengambil daftar section' });
    }
  });

  // 3. GET /admin/questions - List dynamic questions with filter & search
  router.get('/admin/questions', async (req, res) => {
    try {
      const { product_code, section, section_code, search, is_active } = req.query;
      const targetSection = section || section_code;

      let query = `
        SELECT
          tq.id,
          tq.question_id,
          tq.question_key,
          tq.question_no,
          tq.label_snapshot              AS label,
          COALESCE(tq.note_config->>'input_type_override', tq.input_type) AS input_type,
          tq.unit_snapshot               AS unit,
          tq.section_code_snapshot       AS section_code,
          tq.section_label_snapshot      AS section_name,
          tq.is_required,
          COALESCE(tq.is_active, true)   AS is_active,
          tq.sort_order,
          tq.helper_instruction,
          COALESCE(tq.note_config->>'instruction_image_url', '') AS instruction_image_url,
          COALESCE(tq.note_config->>'instruction_note', '')      AS instruction_note,
          tq.note_config->'repeater_config' AS repeater_config,
          COALESCE(tq.visibility_rule, '{}'::jsonb) AS visibility_rule,
          (
            SELECT json_agg(
              json_build_object(
                'id', tqo.id,
                'key', tqo.option_key,
                'label', tqo.option_label,
                'value', tqo.option_value,
                'sort_order', tqo.sort_order
              ) ORDER BY tqo.sort_order, tqo.id
            )
            FROM survey_engine.template_question_options tqo
            WHERE tqo.template_question_id = tq.id
          ) AS options,
          (
            SELECT json_agg(
              json_build_object(
                'id', tp.id,
                'code', p.code,
                'name', p.name,
                'is_required_override', tpq.is_required_override,
                'is_active', COALESCE(tpq.is_active, true)
              ) ORDER BY p.code
            )
            FROM survey_engine.template_product_questions tpq
            JOIN survey_engine.template_products tp ON tp.id = tpq.template_product_id
            JOIN survey_engine.products p ON p.id = tp.product_id
            WHERE tpq.template_question_id = tq.id
              AND tpq.deleted_at IS NULL
              AND COALESCE(tpq.is_active, true) = true
          ) AS products
        FROM survey_engine.template_questions tq
        JOIN survey_engine.survey_template_versions v ON v.id = tq.version_id
        JOIN survey_engine.survey_templates st ON st.id = v.template_id
        WHERE st.code = 'GTE_PRODUCT_SURVEY'
          AND v.status = 'published'
          AND tq.deleted_at IS NULL
      `;

      const params = [];
      let paramIndex = 1;

      if (product_code && product_code !== 'ALL') {
        query += `
          AND EXISTS (
            SELECT 1 FROM survey_engine.template_product_questions tpq2
            JOIN survey_engine.template_products tp2 ON tp2.id = tpq2.template_product_id
            JOIN survey_engine.products p2 ON p2.id = tp2.product_id
            WHERE tpq2.template_question_id = tq.id
              AND p2.code = $${paramIndex}
              AND tpq2.deleted_at IS NULL
              AND COALESCE(tpq2.is_active, true) = true
          )
        `;
        params.push(product_code);
        paramIndex++;
      }

      if (targetSection && targetSection !== 'ALL') {
        query += ` AND (
          tq.section_label_snapshot = $${paramIndex}
          OR tq.section_code_snapshot = $${paramIndex}
          OR tq.section_code_snapshot ILIKE '%' || $${paramIndex} || '%'
          OR tq.section_label_snapshot ILIKE '%' || $${paramIndex} || '%'
        )`;
        params.push(targetSection);
        paramIndex++;
      }

      if (search && search.trim()) {
        query += ` AND (tq.label_snapshot ILIKE $${paramIndex} OR tq.question_key ILIKE $${paramIndex})`;
        params.push(`%${search.trim()}%`);
        paramIndex++;
      }

      if (is_active !== undefined && is_active !== 'ALL') {
        const activeBool = String(is_active) === 'true';
        query += ` AND COALESCE(tq.is_active, true) = $${paramIndex}`;
        params.push(activeBool);
        paramIndex++;
      }

      query += ` ORDER BY tq.sort_order ASC, tq.id ASC`;

      const result = await pool.query(query, params);
      res.json(result.rows);
    } catch (error) {
      console.error('Error fetching admin questions:', error);
      res.status(500).json({ error: 'Gagal mengambil data pertanyaan' });
    }
  });

  // 4. POST /admin/questions - Tambah pertanyaan dinamis baru
  router.post('/admin/questions', async (req, res) => {
    const client = await pool.connect();
    try {
      const {
        label,
        question_key,
        section_code,
        section_name,
        input_type = 'text',
        unit = '',
        helper_instruction = '',
        instruction_image_url = '',
        instruction_note = '',
        is_required = false,
        is_active = true,
        sort_order = 100,
        product_codes = [],
        options = [],
        visibility_rule = {}
      } = req.body;

      if (!label || !label.trim()) {
        return res.status(400).json({ error: 'Label pertanyaan wajib diisi' });
      }

      const isRepeater = input_type === 'multi_input';
      const dbInputType = isRepeater ? 'text' : input_type;
      const repeaterConfig = req.body.repeater_config || (isRepeater ? { item_type: 'number' } : null);

      await client.query('BEGIN');
      await client.query('SET search_path TO survey_engine, public');
      await client.query("SET LOCAL survey_engine.allow_admin_override = 'on'");

      // Dapatkan active published version
      const verRes = await client.query(`
        SELECT v.id AS version_id
        FROM survey_engine.survey_template_versions v
        JOIN survey_engine.survey_templates st ON st.id = v.template_id
        WHERE st.code = 'GTE_PRODUCT_SURVEY' AND v.status = 'published'
        LIMIT 1
      `);
      if (verRes.rows.length === 0) {
        throw new Error('Template versi published tidak ditemukan');
      }
      const versionId = verRes.rows[0].version_id;

      // Generate key unik
      const cleanSlug = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 30);
      const generatedKey = question_key && question_key.trim()
        ? question_key.trim()
        : `custom_${cleanSlug}_${Date.now().toString(36)}`;

      // Dapatkan atau buat section
      let sectionId = null;
      const sCode = section_code || 'gte.custom.general';
      const sName = section_name || 'General';
      const secRes = await client.query(`
        INSERT INTO survey_engine.sections (code, name, is_active)
        VALUES ($1, $2, true)
        ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
        RETURNING id
      `, [sCode, sName]);
      sectionId = secRes.rows[0].id;

      // Simpan di questions catalog
      const qCatalogCode = `custom.${generatedKey}`;
      const qRes = await client.query(`
        INSERT INTO survey_engine.questions (code, default_label, default_input_type, is_active)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (code) DO UPDATE SET default_label = EXCLUDED.default_label
        RETURNING id
      `, [qCatalogCode, label.trim(), dbInputType, is_active]);
      const catalogQuestionId = qRes.rows[0].id;

      // Hitung sort order jika tidak diisi
      let finalSort = Number(sort_order);
      if (isNaN(finalSort) || finalSort <= 0) {
        const maxSort = await client.query(`
          SELECT COALESCE(MAX(sort_order), 0) + 10 as next_sort
          FROM survey_engine.template_questions
          WHERE version_id = $1
        `, [versionId]);
        finalSort = maxSort.rows[0].next_sort;
      }

      // Simpan di template_questions
      const tqRes = await client.query(`
        INSERT INTO survey_engine.template_questions (
          version_id, question_id, section_id,
          section_code_snapshot, section_label_snapshot,
          question_no, question_key, label_snapshot,
          input_type, unit_snapshot, is_required,
          is_visible_default, helper_instruction,
          note_config,
          sort_order, is_active, visibility_rule
        ) VALUES (
          $1, $2, $3,
          $4, $5,
          $6, $7, $8,
          $9, $10, $11,
          true, $12,
          $13,
          $14, $15, $16
        )
        RETURNING id
      `, [
        versionId, catalogQuestionId, sectionId,
        sCode, sName,
        'custom', generatedKey, label.trim(),
        dbInputType, unit ? unit.trim() : null, !!is_required,
        helper_instruction || null,
        JSON.stringify({
          enabled: true,
          required: false,
          instruction_image_url: instruction_image_url ? instruction_image_url.trim() : null,
          instruction_note: instruction_note ? instruction_note.trim() : null,
          is_repeater: isRepeater,
          input_type_override: isRepeater ? 'multi_input' : null,
          repeater_config: repeaterConfig
        }),
        finalSort, !!is_active,
        JSON.stringify(visibility_rule || {})
      ]);
      const templateQuestionId = tqRes.rows[0].id;

      // Relasikan ke template_products
      const isAllProducts = !product_codes || product_codes.length === 0 || product_codes.includes('ALL');
      const allTpRows = await client.query(`
        SELECT tp.id, p.code
        FROM survey_engine.template_products tp
        JOIN survey_engine.products p ON p.id = tp.product_id
        WHERE tp.version_id = $1
      `, [versionId]);

      for (const tp of allTpRows.rows) {
        const shouldEnable = isAllProducts || product_codes.includes(tp.code);
        if (shouldEnable) {
          await client.query(`
            INSERT INTO survey_engine.template_product_questions (
              template_product_id, template_question_id, is_active, deleted_at
            ) VALUES ($1, $2, $3, NULL)
            ON CONFLICT (template_product_id, template_question_id)
            DO UPDATE SET is_active = $3, deleted_at = NULL
          `, [tp.id, templateQuestionId, !!is_active]);
        } else {
          await client.query(`
            INSERT INTO survey_engine.template_product_questions (
              template_product_id, template_question_id, is_active, deleted_at
            ) VALUES ($1, $2, false, NOW())
            ON CONFLICT (template_product_id, template_question_id)
            DO UPDATE SET is_active = false, deleted_at = NOW()
          `, [tp.id, templateQuestionId]);
        }
      }

      // Tambahkan opsi jika ada
      if (['select', 'radio', 'multi_select'].includes(input_type) && Array.isArray(options)) {
        for (let i = 0; i < options.length; i++) {
          const opt = options[i];
          if (!opt || !opt.label) continue;
          const optKey = opt.key || `opt_${i + 1}`;
          const optLabel = opt.label;
          const optVal = JSON.stringify(opt.value || optLabel);
          await client.query(`
            INSERT INTO survey_engine.template_question_options (
              template_question_id, option_key, option_label, option_value, sort_order
            ) VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (template_question_id, option_key) DO UPDATE
            SET option_label = EXCLUDED.option_label, option_value = EXCLUDED.option_value
          `, [templateQuestionId, optKey, optLabel, optVal, i + 1]);
        }
      }

      await client.query('COMMIT');
      res.status(201).json({
        message: 'Pertanyaan berhasil dibuat',
        id: templateQuestionId,
        question_key: generatedKey
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error creating question:', error);
      res.status(500).json({ error: error.message || 'Gagal membuat pertanyaan' });
    } finally {
      client.release();
    }
  });

  // 5. PUT /admin/questions/:id - Update pertanyaan
  router.put('/admin/questions/:id', async (req, res) => {
    const client = await pool.connect();
    try {
      const { id } = req.params;
      const {
        label,
        section_code,
        section_name,
        input_type = 'text',
        unit = '',
        helper_instruction = '',
        instruction_image_url = '',
        instruction_note = '',
        is_required = false,
        is_active = true,
        sort_order = 100,
        product_codes = [],
        options = [],
        visibility_rule
      } = req.body;

      if (!label || !label.trim()) {
        return res.status(400).json({ error: 'Label pertanyaan wajib diisi' });
      }

      const isRepeater = input_type === 'multi_input';
      const dbInputType = isRepeater ? 'text' : input_type;
      const repeaterConfig = req.body.repeater_config || (isRepeater ? { item_type: 'number' } : null);

      await client.query('BEGIN');
      await client.query('SET search_path TO survey_engine, public');
      await client.query("SET LOCAL survey_engine.allow_admin_override = 'on'");

      // Update template_questions
      await client.query(`
        UPDATE survey_engine.template_questions
        SET
          label_snapshot = $1,
          input_type = $2,
          unit_snapshot = $3,
          section_code_snapshot = COALESCE($4, section_code_snapshot),
          section_label_snapshot = COALESCE($5, section_label_snapshot),
          is_required = $6,
          is_active = $7,
          helper_instruction = $8,
          sort_order = $9,
          note_config = COALESCE(note_config, '{"enabled":true,"required":false}'::jsonb) || jsonb_build_object(
            'instruction_image_url', $10::text,
            'instruction_note', $11::text,
            'is_repeater', $12::boolean,
            'input_type_override', $13::text,
            'repeater_config', $14::jsonb
          ),
          visibility_rule = CASE 
            WHEN $15::jsonb IS NOT NULL THEN $15::jsonb 
            ELSE visibility_rule 
          END
        WHERE id = $16
      `, [
        label.trim(),
        dbInputType,
        unit ? unit.trim() : null,
        section_code || null,
        section_name || null,
        !!is_required,
        !!is_active,
        helper_instruction || null,
        Number(sort_order) || 100,
        instruction_image_url ? instruction_image_url.trim() : null,
        instruction_note ? instruction_note.trim() : null,
        isRepeater,
        isRepeater ? 'multi_input' : null,
        repeaterConfig ? JSON.stringify(repeaterConfig) : null,
        visibility_rule !== undefined ? JSON.stringify(visibility_rule || {}) : null,
        id
      ]);

      // Ambil version_id
      const vRes = await client.query('SELECT version_id, section_code_snapshot FROM survey_engine.template_questions WHERE id = $1', [id]);
      if (vRes.rows.length === 0) {
        throw new Error('Pertanyaan tidak ditemukan');
      }
      const versionId = vRes.rows[0].version_id;
      const effectiveSectionCode = section_code || vRes.rows[0].section_code_snapshot;

      // Jika user memilih untuk menerapkan pemicu ke seluruh pertanyaan di section ini
      if (req.body.apply_to_section && effectiveSectionCode) {
        await client.query(`
          UPDATE survey_engine.template_questions
          SET visibility_rule = $1::jsonb
          WHERE section_code_snapshot = $2 AND version_id = $3
        `, [
          visibility_rule !== undefined ? JSON.stringify(visibility_rule || {}) : null,
          effectiveSectionCode,
          versionId
        ]);
      }

      // Update produk relasi
      const isAllProducts = !product_codes || product_codes.length === 0 || product_codes.includes('ALL');
      const allTpRows = await client.query(`
        SELECT tp.id, p.code
        FROM survey_engine.template_products tp
        JOIN survey_engine.products p ON p.id = tp.product_id
        WHERE tp.version_id = $1
      `, [versionId]);

      for (const tp of allTpRows.rows) {
        const shouldEnable = isAllProducts || product_codes.includes(tp.code);
        if (shouldEnable) {
          await client.query(`
            INSERT INTO survey_engine.template_product_questions (
              template_product_id, template_question_id, is_active, deleted_at
            ) VALUES ($1, $2, $3, NULL)
            ON CONFLICT (template_product_id, template_question_id)
            DO UPDATE SET is_active = $3, deleted_at = NULL
          `, [tp.id, id, !!is_active]);
        } else {
          await client.query(`
            INSERT INTO survey_engine.template_product_questions (
              template_product_id, template_question_id, is_active, deleted_at
            ) VALUES ($1, $2, false, NOW())
            ON CONFLICT (template_product_id, template_question_id)
            DO UPDATE SET is_active = false, deleted_at = NOW()
          `, [tp.id, id]);
        }
      }

      // Update opsi jika input_type mendukung opsi
      if (['select', 'radio', 'multi_select'].includes(input_type)) {
        await client.query('DELETE FROM survey_engine.template_question_options WHERE template_question_id = $1', [id]);
        if (Array.isArray(options)) {
          for (let i = 0; i < options.length; i++) {
            const opt = options[i];
            if (!opt || !opt.label) continue;
            const optKey = opt.key || `opt_${i + 1}`;
            const optLabel = opt.label;
            const optVal = JSON.stringify(opt.value || optLabel);
            await client.query(`
              INSERT INTO survey_engine.template_question_options (
                template_question_id, option_key, option_label, option_value, sort_order
              ) VALUES ($1, $2, $3, $4, $5)
            `, [id, optKey, optLabel, optVal, i + 1]);
          }
        }
      }

      await client.query('COMMIT');
      res.json({ message: 'Pertanyaan berhasil diperbarui' });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error updating question:', error);
      res.status(500).json({ error: error.message || 'Gagal memperbarui pertanyaan' });
    } finally {
      client.release();
    }
  });

  // 6. PATCH /admin/questions/:id/toggle-active - Toggle status aktif
  router.patch('/admin/questions/:id/toggle-active', async (req, res) => {
    const client = await pool.connect();
    try {
      const { id } = req.params;
      await client.query('BEGIN');
      await client.query("SET LOCAL survey_engine.allow_admin_override = 'on'");

      const updateRes = await client.query(`
        UPDATE survey_engine.template_questions
        SET is_active = NOT COALESCE(is_active, true)
        WHERE id = $1
        RETURNING id, is_active
      `, [id]);

      if (updateRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Pertanyaan tidak ditemukan' });
      }

      const newStatus = updateRes.rows[0].is_active;

      // Update juga di template_product_questions (hanya yang tidak terhapus)
      await client.query(`
        UPDATE survey_engine.template_product_questions
        SET is_active = $1
        WHERE template_question_id = $2 AND deleted_at IS NULL
      `, [newStatus, id]);

      await client.query('COMMIT');
      res.json({ success: true, is_active: newStatus });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error toggling active:', error);
      res.status(500).json({ error: 'Gagal mengubah status aktif' });
    } finally {
      client.release();
    }
  });

  // 7. PATCH /admin/questions/:id/toggle-required - Toggle status required
  router.patch('/admin/questions/:id/toggle-required', async (req, res) => {
    const client = await pool.connect();
    try {
      const { id } = req.params;
      await client.query('BEGIN');
      await client.query("SET LOCAL survey_engine.allow_admin_override = 'on'");

      const updateRes = await client.query(`
        UPDATE survey_engine.template_questions
        SET is_required = NOT COALESCE(is_required, false)
        WHERE id = $1
        RETURNING id, is_required
      `, [id]);

      if (updateRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Pertanyaan tidak ditemukan' });
      }

      const newRequired = updateRes.rows[0].is_required;

      await client.query('COMMIT');
      res.json({ success: true, is_required: newRequired });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error toggling required:', error);
      res.status(500).json({ error: 'Gagal mengubah status required' });
    } finally {
      client.release();
    }
  });

  // 8. DELETE /admin/questions/:id - Soft delete pertanyaan
  router.delete('/admin/questions/:id', async (req, res) => {
    const client = await pool.connect();
    try {
      const { id } = req.params;
      await client.query('BEGIN');
      await client.query("SET LOCAL survey_engine.allow_admin_override = 'on'");

      await client.query(`
        UPDATE survey_engine.template_questions
        SET is_active = false, deleted_at = NOW()
        WHERE id = $1
      `, [id]);

      await client.query(`
        UPDATE survey_engine.template_product_questions
        SET is_active = false, deleted_at = NOW()
        WHERE template_question_id = $1
      `, [id]);

      await client.query('COMMIT');
      res.json({ message: 'Pertanyaan berhasil dihapus' });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error deleting question:', error);
      res.status(500).json({ error: 'Gagal menghapus pertanyaan' });
    } finally {
      client.release();
    }
  });

  return router;
}

