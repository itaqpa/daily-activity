DROP TABLE IF EXISTS kepuasan_so_periods;
DROP TABLE IF EXISTS kepuasan_cutoffs CASCADE;
CREATE TABLE kepuasan_cutoffs (
 id serial PRIMARY KEY,
 period text NOT NULL,
 cutoff_at timestamptz NOT NULL DEFAULT now(),
 cutoff_by integer REFERENCES users(id) ON DELETE SET NULL,
 so_count integer NOT NULL DEFAULT 0,
 row_count integer NOT NULL DEFAULT 0
);
CREATE TABLE kepuasan_cutoff_items (
 no_so text NOT NULL,
 shipment text NOT NULL,
 cutoff_id integer NOT NULL REFERENCES kepuasan_cutoffs(id) ON DELETE CASCADE,
 PRIMARY KEY (no_so, shipment)
);
