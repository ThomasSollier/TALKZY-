import { scryptAsync } from '@noble/hashes/scrypt.js';
import type { Deps } from './types.ts';

// Paramètres enregistrés dans chaque hash : on peut les renforcer sans invalider les comptes existants.
const N = 2 ** 14, r = 8, p = 1;

export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));

export async function hashSecret(deps: Deps, secret: string) {
  const salt = deps.randomBytes(16);
  const key = await scryptAsync(secret.normalize('NFKC'), salt, { N, r, p, dkLen: 32 });
  return `scrypt$${N}$${r}$${p}$${toHex(salt)}$${toHex(key)}`;
}

export async function verifySecret(secret: string, stored: string) {
  const [, n, rr, pp, salt, hash] = stored.split('$');
  const key = toHex(await scryptAsync(secret.normalize('NFKC'), fromHex(salt), { N: +n, r: +rr, p: +pp, dkLen: 32 }));
  let diff = key.length ^ hash.length;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}
