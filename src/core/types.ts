/** Interface minimale de base de données : SQLite aujourd'hui, PostgreSQL/MySQL (via une API) demain. */
export type Param = string | number | null;
export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: Param[]): Promise<void>;
  get<T>(sql: string, params?: Param[]): Promise<T | null>;
  all<T>(sql: string, params?: Param[]): Promise<T[]>;
  tx<T>(work: () => Promise<T>): Promise<T>;
}
export interface Deps {
  db: Db;
  uuid: () => string;
  randomBytes: (n: number) => Uint8Array;
  now: () => Date;
}
export type Status = 'available' | 'dnd';
export interface User {
  id: string; pseudo: string; email: string; fullName: string; description: string; photo: string | null;
}
export interface MyStatus { status: Status; message: string; hidden: boolean }
export interface Contact {
  id: string; pseudo: string; photo: string | null; favorite: boolean; status: Status | null; statusMessage: string;
}
export interface Person { id: string; pseudo: string; photo: string | null }
export interface Group {
  id: string; name: string; description: string; photo: string | null; createdAt: string;
  role: 'admin' | 'member'; memberCount: number;
}
export interface Member extends Person { role: 'admin' | 'member'; state: 'active' | 'invited'; status: Status | null }
export interface Notification { id: string; body: string; createdAt: string; read: boolean }

export class AppError extends Error {}

export type Target = { kind: 'contact' | 'group'; id: string; name: string };
export interface VoiceMessage {
  id: string; senderId: string; pseudo: string; photo: string | null; path: string; durationMs: number; createdAt: string;
  listened: boolean; heardBy: number; recipients: number; replyTo: string | null;
}
export interface Conversation extends Target { photo: string | null; lastAt: string; lastPseudo: string; lastMine: boolean; unread: number }
export interface Incoming { id: string; target: Target; pseudo: string; path: string; durationMs: number }
