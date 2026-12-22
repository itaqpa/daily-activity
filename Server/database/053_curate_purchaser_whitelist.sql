-- Rebuild the PO visibility list from clear purchaser groups. All other imported
-- raw names remain in PO storage but are hidden until explicitly reviewed.
UPDATE purchasing_purchasers SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP;
DELETE FROM purchasing_purchaser_aliases;

UPDATE purchasing_purchasers p
   SET is_active = TRUE, updated_at = CURRENT_TIMESTAMP
 WHERE LOWER(TRIM(p.nama)) IN (
   'alfi fauzi', 'andara', 'arief akbar anugerah', 'audi', 'bayu',
   'ely fitriani', 'fajri n', 'haerani rahmatika', 'imam maulana', 'nisa',
   'nurul fauziah', 'purwono', 'putri utami', 'ridwan pratama', 'rikza hanief',
   'sirly nur wafiqoh', 'siska apriyanti', 'trio', 'muhammad sodikin'
 );

WITH alias_map(canonical, alias) AS (VALUES
  ('Alfi Fauzi', 'Alfi Fauzi'), ('Alfi Fauzi', 'ALFI'), ('Alfi Fauzi', 'Alf Fauzi'),
  ('Alfi Fauzi', 'Alfi  Fauzi'), ('Alfi Fauzi', 'Alfi F auzi'), ('Alfi Fauzi', 'Alfi fauzi'),
  ('Alfi Fauzi', 'Alfi FauzI'), ('Alfi Fauzi', 'Alfi FAuzi'), ('Alfi Fauzi', 'AlfI Fauzi'),
  ('Alfi Fauzi', 'ALfi Fauzi'), ('Alfi Fauzi', 'ALFI FAUZI'), ('Alfi Fauzi', 'Alfi Fauzi Alfi Fauzi'),
  ('Alfi Fauzi', 'Alfi Fauzi' || E'\r\n' || 'Alfi Fauzi'), ('Alfi Fauzi', 'Alfi Fauzy'),
  ('Alfi Fauzi', 'Alfio Fauzi'), ('Alfi Fauzi', 'Alif Fauzi'), ('Alfi Fauzi', 'alfi fauzi'),
  ('Andara', 'Andara'),
  ('Arief Akbar Anugerah', 'Arief Akbar Anugerah'), ('Arief Akbar Anugerah', 'ARIEF AKBAR ANUGERAH'),
  ('Arief Akbar Anugerah', 'Aarief Akbar'), ('Arief Akbar Anugerah', 'Areif Akbar'),
  ('Arief Akbar Anugerah', 'Arief Akbar'), ('Arief Akbar Anugerah', 'ARIEF AKBAR'),
  ('Arief Akbar Anugerah', 'Arief  Akbar'), ('Arief Akbar Anugerah', 'Arief Akbar A'),
  ('Arief Akbar Anugerah', 'Arief Akbar Anugherah'), ('Arief Akbar Anugerah', 'Arief Akbar Anugrah'),
  ('Arief Akbar Anugerah', 'Arif Akbar Anugerah'), ('Arief Akbar Anugerah', 'ARIF'),
  ('Arief Akbar Anugerah', 'Arief'), ('Arief Akbar Anugerah', 'ARIEF'),
  ('Audi', 'Audi'), ('Audi', 'audi'), ('Audi', 'AUdi'), ('Audi', 'AUDI'), ('Audi', 'Audi Adha'),
  ('Bayu', 'Bayu'), ('Bayu', 'BAYU'),
  ('Ely Fitriani', 'Ely Fitriani'), ('Ely Fitriani', 'ELY FITRIANI'), ('Ely Fitriani', 'ELY'),
  ('Ely Fitriani', 'Elly Fitriani'), ('Ely Fitriani', 'Ely Fitiani'), ('Ely Fitriani', 'Ely Fitraini'),
  ('Ely Fitriani', 'Ely Fitrani'), ('Ely Fitriani', 'Ely Fitriaini'), ('Ely Fitriani', 'Ely fitriani'),
  ('Ely Fitriani', 'Ely fItriani'), ('Ely Fitriani', 'Ely Fitriani (Ms)'), ('Ely Fitriani', 'Ely Fitrianni'),
  ('Fajri N', 'Fajri N'), ('Fajri N', 'Fajri  N'), ('Fajri N', 'Fajri'), ('Fajri N', 'FAJRI'),
  ('Haerani Rahmatika', 'Haerani Rahmatika'), ('Haerani Rahmatika', 'Haerani R'), ('Haerani Rahmatika', 'HAERANI R'),
  ('Imam Maulana', 'Imam Maulana'), ('Imam Maulana', 'IMAM'),
  ('Nisa', 'Nisa'), ('Nisa', 'nisa'), ('Nisa', 'NISA'),
  ('Nurul Fauziah', 'Nurul Fauziah'), ('Nurul Fauziah', 'NURUL'), ('Nurul Fauziah', 'Nurul'),
  ('Nurul Fauziah', 'Nuruk Fauziah'), ('Nurul Fauziah', 'Nurul Fauiah'), ('Nurul Fauziah', 'Nurul Fauzaih'),
  ('Nurul Fauziah', 'Nurul fauziah'), ('Nurul Fauziah', 'Nurul Fauzih'), ('Nurul Fauziah', 'Nuurl Fauziah'),
  ('Purwono', 'Purwono'), ('Purwono', 'PURWONO'),
  ('Putri Utami', 'Putri Utami'), ('Putri Utami', 'Putri utami'), ('Putri Utami', 'PUTRI UTAMI'), ('Putri Utami', 'PUTRI'),
  ('Ridwan Pratama', 'Ridwan Pratama'), ('Ridwan Pratama', 'RIDWAN'),
  ('Rikza Hanief', 'Rikza Hanief'), ('Rikza Hanief', 'RIKZA HANIEF'),
  ('Sirly Nur Wafiqoh', 'Sirly Nur Wafiqoh'), ('Sirly Nur Wafiqoh', 'Sirly Nur W'),
  ('Sirly Nur Wafiqoh', 'Sirly'), ('Sirly Nur Wafiqoh', 'Sirlyt'),
  ('Siska Apriyanti', 'Siska Apriyanti'), ('Siska Apriyanti', 'Siska Apriynati'),
  ('Trio', 'Trio'), ('Trio', 'TRIO'), ('Trio', 'TIO'), ('Trio', 'TIRO'), ('Trio', 'TRIIO'),
  ('Trio', 'Trio Alamsyah'), ('Trio', 'Trio Alamyah'),
  ('Muhammad Sodikin', 'Muhammad Sodikin')
)
INSERT INTO purchasing_purchaser_aliases (purchaser_id, alias)
SELECT p.id, a.alias
  FROM alias_map a
  JOIN purchasing_purchasers p ON LOWER(TRIM(p.nama)) = LOWER(TRIM(a.canonical))
ON CONFLICT DO NOTHING;
