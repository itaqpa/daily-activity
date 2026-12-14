CREATE TABLE IF NOT EXISTS purchasing_file_attachments (
  id BIGSERIAL PRIMARY KEY,
  module VARCHAR(50) NOT NULL,
  record_id BIGINT NOT NULL,
  field_name VARCHAR(50) NOT NULL,
  original_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type VARCHAR(150),
  file_size BIGINT,
  uploaded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_purchasing_file_attachments_record
  ON purchasing_file_attachments (module, record_id, field_name);

CREATE INDEX IF NOT EXISTS idx_purchasing_file_attachments_uploaded_at
  ON purchasing_file_attachments (uploaded_at);
