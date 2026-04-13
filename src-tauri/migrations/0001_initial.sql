PRAGMA foreign_keys = ON;

CREATE TABLE books (
  id              TEXT PRIMARY KEY,
  file_path       TEXT NOT NULL UNIQUE,
  file_hash       TEXT NOT NULL,
  format          TEXT NOT NULL,
  title           TEXT NOT NULL,
  author          TEXT,
  cover_path      TEXT,
  added_at        INTEGER NOT NULL,
  last_opened_at  INTEGER
);
CREATE INDEX idx_books_last_opened ON books(last_opened_at DESC);

CREATE TABLE reading_positions (
  book_id         TEXT PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
  location        TEXT NOT NULL,
  progress        REAL NOT NULL,
  updated_at      INTEGER NOT NULL
);

CREATE TABLE reading_sessions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id         TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  day             TEXT NOT NULL,
  seconds_read    INTEGER NOT NULL,
  UNIQUE(book_id, day)
);

CREATE TABLE notes (
  id              TEXT PRIMARY KEY,
  book_id         TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  content_json    TEXT NOT NULL,
  content_md      TEXT NOT NULL,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX idx_notes_book ON notes(book_id, updated_at);

CREATE TABLE highlights (
  id              TEXT PRIMARY KEY,
  book_id         TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  location        TEXT NOT NULL,
  text            TEXT NOT NULL,
  color           TEXT NOT NULL,
  note_id         TEXT REFERENCES notes(id) ON DELETE SET NULL,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX idx_highlights_book ON highlights(book_id, created_at);

CREATE TABLE settings (
  book_id         TEXT,
  key             TEXT NOT NULL,
  value           TEXT NOT NULL,
  PRIMARY KEY (book_id, key)
);

CREATE TABLE schema_version (
  version INTEGER PRIMARY KEY
);
INSERT INTO schema_version (version) VALUES (1);
