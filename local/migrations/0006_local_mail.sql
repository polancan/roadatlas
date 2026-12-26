-- Local runtime only. Never applied to the hosted Site.
CREATE TABLE IF NOT EXISTS roadatlas_mail_settings (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS roadatlas_mail_preferences (user_id TEXT PRIMARY KEY, reminders INTEGER NOT NULL DEFAULT 0, owner_email TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS roadatlas_mail_queue (
 id TEXT PRIMARY KEY, event_key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, recipient TEXT NOT NULL,
 payload TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT '', scope TEXT NOT NULL DEFAULT '', ref TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'queued', attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL,
 created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, sent_at INTEGER, error TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS roadatlas_mail_queue_due ON roadatlas_mail_queue(status,next_at);
CREATE TABLE IF NOT EXISTS roadatlas_mail_resets (token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL UNIQUE,expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
