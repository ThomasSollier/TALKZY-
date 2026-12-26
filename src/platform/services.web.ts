// Version web installable : même logique métier, SQLite (sql.js) enregistrée dans le navigateur.
import './alert.web';
import initSqlJs from 'sql.js/dist/sql-asm.js';
import { migrate } from '../core/schema.ts';
import { authService } from '../core/auth.ts';
import { socialService } from '../core/social.ts';
import { messageService } from '../core/messages.ts';
import type { Db, Deps, Param } from '../core/types.ts';
import { idbGet, idbSet } from './idb.web';
import { loadVoices, sweepVoices } from './files.web';

async function openDb(): Promise<Db> {
  const SQL = await initSqlJs();
  const sqlite = new SQL.Database(await idbGet<Uint8Array>('database'));
  let inTx = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queue: Promise<unknown> = Promise.resolve();

  async function save() {
    clearTimeout(timer);
    timer = undefined;
    if (inTx) return;
    const bytes = sqlite.export();
    sqlite.exec('PRAGMA foreign_keys = ON'); // export() rouvre la base et perd ce réglage
    await idbSet('database', bytes);
  }
  const changed = () => { if (!inTx && !timer) timer = setTimeout(() => save().catch(console.error), 100); };
  addEventListener('pagehide', () => { if (timer) save().catch(console.error); });

  const query = (sql: string, params: Param[]) => {
    const statement = sqlite.prepare(sql);
    try {
      statement.bind(params);
      const rows: unknown[] = [];
      while (statement.step()) rows.push(statement.getAsObject());
      return rows;
    } finally { statement.free(); }
  };

  return {
    async exec(sql) { sqlite.exec(sql); changed(); },
    async run(sql, params = []) { query(sql, params); changed(); },
    async get<T>(sql: string, params: Param[] = []) { return (query(sql, params)[0] as T) ?? null; },
    async all<T>(sql: string, params: Param[] = []) { return query(sql, params) as T[]; },
    tx<T>(work: () => Promise<T>) {
      const next = queue.then(async () => {
        sqlite.exec('BEGIN');
        inTx = true;
        try {
          const result = await work();
          sqlite.exec('COMMIT');
          inTx = false;
          await save();
          return result;
        } catch (e) {
          sqlite.exec('ROLLBACK');
          inTx = false;
          throw e;
        }
      });
      queue = next.catch(() => {});
      return next;
    },
  };
}

export async function createServices() {
  navigator.storage?.persist?.().catch(() => {}); // demande au navigateur de ne pas effacer les données
  const db = await openDb();
  await db.exec('PRAGMA foreign_keys = ON');
  await migrate(db);
  const deps: Deps = { db, uuid: () => crypto.randomUUID(), randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)), now: () => new Date() };
  const voice = messageService(deps);
  await loadVoices();
  sweepVoices(await voice.filePaths());
  return { auth: authService(deps), social: socialService(deps), voice };
}
export type Services = Awaited<ReturnType<typeof createServices>>;

const KEY = 'talkzy.session';
export const session = {
  load: async () => localStorage.getItem(KEY),
  save: async (id: string) => localStorage.setItem(KEY, id),
  clear: async () => localStorage.removeItem(KEY),
};

/** La photo est réduite puis gardée dans la base (data URL). */
export function pickPhoto(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.oncancel = () => resolve(null);
    input.onchange = async () => {
      try {
        const file = input.files?.[0];
        if (!file) return resolve(null);
        const image = await createImageBitmap(file);
        const side = Math.min(image.width, image.height);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 400;
        canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 400, 400);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      } catch (e) { reject(e); }
    };
    input.click();
  });
}
