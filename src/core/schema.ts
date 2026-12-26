import type { Db } from './types.ts';

const stamps = `created_at TEXT NOT NULL, updated_at TEXT NOT NULL`;
const userRef = `TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`;

/** Chaque entrée est une migration : on en ajoute à la fin, on ne modifie jamais les anciennes. */
const MIGRATIONS: string[] = [`
CREATE TABLE users (
  id TEXT PRIMARY KEY, pseudo TEXT NOT NULL, pseudo_key TEXT NOT NULL UNIQUE, email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL, recovery_hash TEXT NOT NULL, full_name TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '', photo_path TEXT, terms_accepted_at TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0, locked_until TEXT, ${stamps});
CREATE TABLE user_status (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','busy','dnd','unavailable')),
  message TEXT NOT NULL DEFAULT '', hidden INTEGER NOT NULL DEFAULT 0, ${stamps});
-- Une ligne par sens : owner -> contact
CREATE TABLE contacts (
  id TEXT PRIMARY KEY, owner_id ${userRef}, contact_id ${userRef},
  state TEXT NOT NULL CHECK (state IN ('sent','received','accepted','blocked')),
  favorite INTEGER NOT NULL DEFAULT 0, ${stamps}, UNIQUE (owner_id, contact_id), CHECK (owner_id <> contact_id));
CREATE TABLE "groups" (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', photo_path TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL, ${stamps});
CREATE TABLE group_members (
  id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES "groups"(id) ON DELETE CASCADE, user_id ${userRef},
  role TEXT NOT NULL CHECK (role IN ('admin','member')),
  state TEXT NOT NULL CHECK (state IN ('active','invited')), ${stamps}, UNIQUE (group_id, user_id));
CREATE TABLE messages (
  id TEXT PRIMARY KEY, sender_id ${userRef},
  recipient_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  group_id TEXT REFERENCES "groups"(id) ON DELETE CASCADE,
  reply_to_id TEXT REFERENCES messages(id) ON DELETE SET NULL, read_at TEXT, ${stamps},
  CHECK ((recipient_id IS NULL) <> (group_id IS NULL)));
CREATE TABLE voice_messages (
  id TEXT PRIMARY KEY, message_id TEXT NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL, duration_ms INTEGER NOT NULL, ${stamps});
CREATE TABLE notifications (
  id TEXT PRIMARY KEY, user_id ${userRef}, kind TEXT NOT NULL, body TEXT NOT NULL,
  actor_id TEXT REFERENCES users(id) ON DELETE CASCADE, read_at TEXT, ${stamps});
CREATE TABLE emergency_alerts (
  id TEXT PRIMARY KEY, sender_id ${userRef},
  recipient_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  group_id TEXT REFERENCES "groups"(id) ON DELETE CASCADE,
  voice_path TEXT, acknowledged_at TEXT, ${stamps});
CREATE INDEX idx_contacts_contact ON contacts(contact_id);
CREATE INDEX idx_members_user ON group_members(user_id, state);
CREATE INDEX idx_messages_recipient ON messages(recipient_id, created_at);
CREATE INDEX idx_messages_group ON messages(group_id, created_at);
CREATE INDEX idx_notifications_user ON notifications(user_id, created_at);
CREATE INDEX idx_alerts_recipient ON emergency_alerts(recipient_id, created_at);
`, `
-- État propre à chaque utilisateur : écouté, supprimé de ses conversations
CREATE TABLE message_receipts (
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE, user_id ${userRef},
  listened_at TEXT, hidden_at TEXT, ${stamps}, PRIMARY KEY (message_id, user_id));
CREATE INDEX idx_receipts_user ON message_receipts(user_id, hidden_at);
`, `
-- Deux statuts seulement ; « announce » = à signaler et faire entendre au destinataire
UPDATE user_status SET status = 'dnd' WHERE status IN ('busy', 'unavailable');
ALTER TABLE message_receipts ADD COLUMN announce INTEGER NOT NULL DEFAULT 0;
`];

export async function migrate(db: Db) {
  await db.exec('PRAGMA foreign_keys = ON');
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  for (let v = row?.user_version ?? 0; v < MIGRATIONS.length; v++) {
    await db.tx(async () => {
      await db.exec(MIGRATIONS[v]);
      await db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
}
