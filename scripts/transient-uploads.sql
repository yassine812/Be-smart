CREATE TABLE IF NOT EXISTS transient_uploads(student TEXT NOT NULL, upload TEXT NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(student,upload,part));
CREATE INDEX IF NOT EXISTS transient_uploads_expiry ON transient_uploads(expires);
