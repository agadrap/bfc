-- Watch-along ratings for bayleyfilmclub.com. One row per film per browser (and per email, when one is given).
CREATE TABLE IF NOT EXISTS ratings (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at     TEXT,
  director_slug  TEXT    NOT NULL,
  film_slug      TEXT    NOT NULL,
  a              INTEGER NOT NULL CHECK (a BETWEEN 1 AND 5),   -- Anticipation
  e              INTEGER NOT NULL CHECK (e BETWEEN 1 AND 5),   -- Enjoyment
  r              INTEGER NOT NULL CHECK (r BETWEEN 1 AND 5),   -- Retrospect
  comment        TEXT,                                         -- never shown publicly
  email          TEXT,                                         -- optional, never shown publicly
  dispatch_optin INTEGER NOT NULL DEFAULT 0,
  voter          TEXT    NOT NULL                              -- random id kept in the rater's browser
);
CREATE UNIQUE INDEX IF NOT EXISTS one_per_browser ON ratings (director_slug, film_slug, voter);
CREATE UNIQUE INDEX IF NOT EXISTS one_per_email   ON ratings (director_slug, film_slug, email) WHERE email IS NOT NULL;
