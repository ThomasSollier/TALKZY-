import { idbDelete, idbGet, idbKeys, idbSet } from './idb.web';

const urls = new Map<string, string>(); // chemin enregistré -> URL lisible par le lecteur

export const fileUri = (path: string) => urls.get(path) ?? path;

export async function loadVoices() {
  for (const key of await idbKeys())
    if (key.startsWith('voices/')) urls.set(key, URL.createObjectURL((await idbGet<Blob>(key))!));
}

export async function storeVoice(uri: string) {
  const blob = await (await fetch(uri)).blob();
  const path = `voices/${crypto.randomUUID()}`;
  await idbSet(path, blob);
  urls.set(path, URL.createObjectURL(blob));
  return path;
}

export function sweepVoices(keep: string[]) {
  const used = new Set(keep);
  for (const [path, url] of urls) {
    if (used.has(path)) continue;
    URL.revokeObjectURL(url);
    urls.delete(path);
    idbDelete(path).catch(console.error);
  }
}
