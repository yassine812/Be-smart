CREATE TABLE uses (student TEXT NOT NULL, kind TEXT NOT NULL, operation TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(student,kind,operation));
--> statement-breakpoint
CREATE TABLE payments (id TEXT PRIMARY KEY, student TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, credits INTEGER NOT NULL, ref TEXT UNIQUE, settled INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE INDEX payments_student ON payments(student,kind,settled);

