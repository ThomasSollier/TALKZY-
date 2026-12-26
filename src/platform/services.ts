import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import { keepFile, sweepVoices } from './files';
import { messageService } from '../core/messages.ts';
import { migrate } from '../core/schema.ts';
import { authService } from '../core/auth.ts';
import { socialService } from '../core/social.ts';
import type { Db, Deps } from '../core/types.ts';

function expoDb(sqlite: SQLite.SQLiteDatabase): Db {
  let queue: Promise<unknown> = Promise.resolve(); // une transaction à la fois
  return {
    exec: (q) => sqlite.execAsync(q),
    run: async (q, p = []) => { await sqlite.runAsync(q, p); },
    get: <T,>(q: string, p: (string | number | null)[] = []) => sqlite.getFirstAsync<T>(q, p),
    all: <T,>(q: string, p: (string | number | null)[] = []) => sqlite.getAllAsync<T>(q, p),
    tx<T>(work: () => Promise<T>) {
      const next = queue.then(async () => {
        let result!: T;
        await sqlite.withTransactionAsync(async () => { result = await work(); });
        return result;
      });
      queue = next.catch(() => {});
      return next;
    },
  };
}

export async function createServices() {
  const db = expoDb(await SQLite.openDatabaseAsync('talkzy.db'));
  await migrate(db);
  const deps: Deps = { db, uuid: Crypto.randomUUID, randomBytes: Crypto.getRandomBytes, now: () => new Date() };
  const voice = messageService(deps);
  sweepVoices(await voice.filePaths());
  return { auth: authService(deps), social: socialService(deps), voice };
}
export type Services = Awaited<ReturnType<typeof createServices>>;

const KEY = 'talkzy.session';
export const session = {
  load: () => SecureStore.getItemAsync(KEY),
  save: (id: string) => SecureStore.setItemAsync(KEY, id),
  clear: () => SecureStore.deleteItemAsync(KEY),
};

/** Copie la photo choisie dans le dossier privé de l'application et renvoie son chemin relatif. */
export async function pickPhoto(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
  if (res.canceled) return null;
  return keepFile(res.assets[0].uri, 'photos', 'jpg');
}
