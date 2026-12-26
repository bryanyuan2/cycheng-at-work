-- One row per photo that has been counted at least once (FR-16).
CREATE TABLE photo (
  id TEXT PRIMARY KEY,
  people INTEGER NOT NULL
) WITHOUT ROWID;
