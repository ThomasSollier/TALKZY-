import { Directory, File, Paths } from 'expo-file-system';
import * as Crypto from 'expo-crypto';

// On enregistre des chemins relatifs : sur iOS, le dossier de l'application change lors des mises à jour.
export const fileUri = (path: string) => (path.includes(':') ? path : new File(Paths.document, path).uri);

export async function keepFile(source: string, folder: 'photos' | 'voices', ext: string) {
  const dir = new Directory(Paths.document, folder);
  dir.create({ intermediates: true, idempotent: true });
  const name = `${Crypto.randomUUID()}.${ext}`;
  await new File(source).copy(new File(dir, name));
  return `${folder}/${name}`;
}
export const storeVoice = (uri: string) => keepFile(uri, 'voices', uri.split('.').pop() || 'm4a');

/** Efface les fichiers audio qui ne correspondent plus à aucun message. */
export function sweepVoices(keep: string[]) {
  const dir = new Directory(Paths.document, 'voices');
  if (!dir.exists) return;
  const names = new Set(keep.map((p) => p.split('/').pop()));
  for (const entry of dir.list()) if (entry instanceof File && !names.has(entry.name)) entry.delete();
}
