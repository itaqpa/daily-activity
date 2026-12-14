-- Migration: Create relational table for Survey Product LPP & LHP + Approval/Kelayakan Dokumen
-- Date: 2026-12-09

CREATE TABLE IF NOT EXISTS survey_product_lpp_lhp (
  id SERIAL PRIMARY KEY,
  survey_id INTEGER UNIQUE NOT NULL REFERENCES survey_product_data(id) ON DELETE CASCADE,

  -- Nomor Dokumen
  lpp_no VARCHAR(50),
  lhp_no VARCHAR(50),

  -- Metadata tambahan LHP
  engine TEXT,
  model TEXT,
  reported TEXT,

  -- 13 Poin LHP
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

  -- Tanda tangan LHP
  leader_name TEXT,
  marketing_sign TEXT,
  engineer_sign TEXT,

  -- Field Khusus LPP (Admin)
  admin_k3 TEXT,
  lpp_date TEXT,
  prod TEXT,
  log TEXT,
  admmkt TEXT,
  tech_name TEXT,
  log_name TEXT,
  adm_name TEXT,
  mgr_name TEXT,

  -- Approval & Kelayakan Dokumen
  approval_status VARCHAR(50) DEFAULT 'Draft',
  is_eligible BOOLEAN DEFAULT FALSE,
  approved_by TEXT,
  approved_at TIMESTAMP,
  approval_notes TEXT,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_survey_product_lpp_lhp_survey_id ON survey_product_lpp_lhp(survey_id);
CREATE INDEX IF NOT EXISTS idx_survey_product_lpp_lhp_approval_status ON survey_product_lpp_lhp(approval_status);

-- History / Revisi LPP & LHP
CREATE TABLE IF NOT EXISTS survey_product_lpp_lhp_history (
  id SERIAL PRIMARY KEY,
  lpp_lhp_id INTEGER REFERENCES survey_product_lpp_lhp(id) ON DELETE CASCADE,
  survey_id INTEGER NOT NULL REFERENCES survey_product_data(id) ON DELETE CASCADE,
  revision_no INTEGER NOT NULL DEFAULT 1,
  action_type VARCHAR(30) NOT NULL DEFAULT 'update', -- 'create', 'update', 'approve', 'reject'
  changed_by TEXT,
  notes TEXT,
  data_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_lpp_lhp_history_survey_id ON survey_product_lpp_lhp_history(survey_id);
