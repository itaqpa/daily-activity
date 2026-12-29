ALTER TABLE kepuasan_form_links
  ADD COLUMN IF NOT EXISTS message_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS message_reminder_at timestamptz;
