CREATE TABLE web_scans (id TEXT PRIMARY KEY, student TEXT NOT NULL, digest TEXT NOT NULL, external_id TEXT, created_at INTEGER NOT NULL DEFAULT (unixepoch()), UNIQUE(student,digest));
