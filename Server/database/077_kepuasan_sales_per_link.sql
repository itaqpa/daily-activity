-- Satu customer bisa ditangani lebih dari satu sales pada triwulan yang sama.
-- Formnya tetap satu, tetapi setiap link dan jawaban mencatat sales yang dinilai.
-- Kosong = berlaku untuk form secara keseluruhan (data lama, atau form dengan satu sales).
ALTER TABLE kepuasan_form_links ADD COLUMN IF NOT EXISTS sales text;
ALTER TABLE kepuasan_responses ADD COLUMN IF NOT EXISTS sales text;
