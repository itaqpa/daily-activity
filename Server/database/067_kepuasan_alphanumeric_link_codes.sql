ALTER TABLE kepuasan_form_links
  DROP CONSTRAINT IF EXISTS kepuasan_form_link_code_digits;

ALTER TABLE kepuasan_form_links
  ADD CONSTRAINT kepuasan_form_link_code_alphanumeric
  CHECK (link_code ~ '^[A-Z0-9]{4}$');
