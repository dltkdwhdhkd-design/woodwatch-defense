CREATE TABLE rooms (code TEXT PRIMARY KEY, version INTEGER NOT NULL, touched INTEGER NOT NULL, data TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX room_expiration ON rooms(touched);
