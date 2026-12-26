import { AppError, type Deps, type MyStatus, type Status, type User } from './types.ts';
import { hashSecret, toHex, verifySecret } from './security.ts';

const MAX_ATTEMPTS = 5, LOCK_MS = 5 * 60_000;

export function checkPseudo(pseudo: string) {
  const v = pseudo.trim();
  if (!/^[\p{L}\p{N}_.-]{3,20}$/u.test(v)) throw new AppError('Pseudo : 3 à 20 lettres, chiffres, « _ », « . » ou « - ».');
  return v;
}
function checkEmail(email: string) {
  const v = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) throw new AppError('Adresse e-mail invalide.');
  return v;
}
function checkPassword(password: string, confirm: string) {
  if (password.length < 8 || !/\p{L}/u.test(password) || !/\p{N}/u.test(password))
    throw new AppError('Mot de passe : 8 caractères minimum, avec au moins une lettre et un chiffre.');
  if (password !== confirm) throw new AppError('Les deux mots de passe ne correspondent pas.');
}

const newRecoveryCode = (deps: Deps) => toHex(deps.randomBytes(8)).toUpperCase().match(/.{4}/g)!.join('-');
const cleanCode = (c: string) => c.replace(/[^0-9a-f]/gi, '').toUpperCase();

type Row = { id: string; pseudo: string; email: string; full_name: string; description: string; photo_path: string | null;
  password_hash: string; recovery_hash: string; failed_attempts: number; locked_until: string | null };
const toUser = (r: Row): User => ({ id: r.id, pseudo: r.pseudo, email: r.email, fullName: r.full_name,
  description: r.description, photo: r.photo_path });

export function authService(deps: Deps) {
  const { db } = deps;
  const iso = () => deps.now().toISOString();
  const row = async (id: string) => {
    const r = await db.get<Row>('SELECT * FROM users WHERE id = ?', [id]);
    if (!r) throw new AppError('Compte introuvable.');
    return r;
  };
  /** Vérifie un secret avec blocage temporaire après plusieurs échecs. */
  async function guard(r: Row, secret: string, hash: string, message: string) {
    if (r.locked_until && r.locked_until > iso()) throw new AppError('Trop de tentatives. Réessayez dans quelques minutes.');
    if (await verifySecret(secret, hash)) {
      await db.run('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?', [r.id]);
      return;
    }
    const attempts = r.failed_attempts + 1;
    const lock = attempts >= MAX_ATTEMPTS ? new Date(deps.now().getTime() + LOCK_MS).toISOString() : null;
    await db.run('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?', [lock ? 0 : attempts, lock, r.id]);
    throw new AppError(message);
  }

  return {
    async register(input: { pseudo: string; email: string; password: string; confirm: string; acceptTerms: boolean }) {
      const pseudo = checkPseudo(input.pseudo), email = checkEmail(input.email);
      checkPassword(input.password, input.confirm);
      if (!input.acceptTerms) throw new AppError('Vous devez accepter les conditions d’utilisation.');
      if (await db.get('SELECT 1 FROM users WHERE pseudo_key = ?', [pseudo.toLowerCase()])) throw new AppError('Ce pseudo est déjà pris.');
      if (await db.get('SELECT 1 FROM users WHERE email = ?', [email])) throw new AppError('Un compte existe déjà avec cette adresse.');
      const id = deps.uuid(), recoveryCode = newRecoveryCode(deps), t = iso();
      const passwordHash = await hashSecret(deps, input.password);
      const recoveryHash = await hashSecret(deps, cleanCode(recoveryCode));
      await db.tx(async () => {
        await db.run(`INSERT INTO users (id,pseudo,pseudo_key,email,password_hash,recovery_hash,terms_accepted_at,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?)`, [id, pseudo, pseudo.toLowerCase(), email, passwordHash, recoveryHash, t, t, t]);
        await db.run('INSERT INTO user_status (user_id,created_at,updated_at) VALUES (?,?,?)', [id, t, t]);
      });
      return { user: toUser(await row(id)), recoveryCode };
    },

    async login(email: string, password: string) {
      const message = 'E-mail ou mot de passe incorrect.';
      const r = await db.get<Row>('SELECT * FROM users WHERE email = ?', [email.trim().toLowerCase()]);
      if (!r) throw new AppError(message);
      await guard(r, password, r.password_hash, message);
      return toUser(r);
    },

    /** Version locale sans serveur d'e-mail : le code de secours remplace le lien par e-mail. */
    async resetPassword(email: string, code: string, password: string, confirm: string) {
      checkPassword(password, confirm);
      const message = 'E-mail ou code de secours incorrect.';
      const r = await db.get<Row>('SELECT * FROM users WHERE email = ?', [email.trim().toLowerCase()]);
      if (!r) throw new AppError(message);
      await guard(r, cleanCode(code), r.recovery_hash, message);
      const next = newRecoveryCode(deps);
      await db.run('UPDATE users SET password_hash = ?, recovery_hash = ?, updated_at = ? WHERE id = ?',
        [await hashSecret(deps, password), await hashSecret(deps, cleanCode(next)), iso(), r.id]);
      return next;
    },

    async changePassword(userId: string, current: string, password: string, confirm: string) {
      checkPassword(password, confirm);
      const r = await row(userId);
      await guard(r, current, r.password_hash, 'Mot de passe actuel incorrect.');
      await db.run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', [await hashSecret(deps, password), iso(), userId]);
    },

    async getUser(id: string) {
      const r = await db.get<Row>('SELECT * FROM users WHERE id = ?', [id]);
      return r ? toUser(r) : null;
    },

    async updateProfile(userId: string, p: { pseudo: string; fullName: string; description: string; photo: string | null }) {
      const pseudo = checkPseudo(p.pseudo);
      if (await db.get('SELECT 1 FROM users WHERE pseudo_key = ? AND id <> ?', [pseudo.toLowerCase(), userId]))
        throw new AppError('Ce pseudo est déjà pris.');
      await db.run('UPDATE users SET pseudo=?, pseudo_key=?, full_name=?, description=?, photo_path=?, updated_at=? WHERE id=?',
        [pseudo, pseudo.toLowerCase(), p.fullName.trim().slice(0, 60), p.description.trim().slice(0, 200), p.photo, iso(), userId]);
      return toUser(await row(userId));
    },

    async getStatus(userId: string): Promise<MyStatus> {
      const s = await db.get<{ status: Status; message: string; hidden: number }>('SELECT * FROM user_status WHERE user_id = ?', [userId]);
      return { status: s?.status ?? 'available', message: s?.message ?? '', hidden: !!s?.hidden };
    },
    async setStatus(userId: string, s: MyStatus) {
      await db.run('UPDATE user_status SET status=?, message=?, hidden=?, updated_at=? WHERE user_id=?',
        [s.status, s.message.trim().slice(0, 80), s.hidden ? 1 : 0, iso(), userId]);
    },

    async deleteAccount(userId: string, password: string) {
      const r = await row(userId);
      await guard(r, password, r.password_hash, 'Mot de passe incorrect.');
      await db.tx(async () => {
        // Aucun groupe ne doit rester sans administrateur ou sans membre.
        const groups = await db.all<{ group_id: string }>('SELECT group_id FROM group_members WHERE user_id = ?', [userId]);
        await db.run('DELETE FROM users WHERE id = ?', [userId]);
        for (const { group_id } of groups) await repairGroup(deps, group_id);
      });
    },
  };
}

export async function repairGroup({ db, now }: Deps, groupId: string) {
  const active = await db.all<{ id: string; role: string }>(
    `SELECT id, role FROM group_members WHERE group_id = ? AND state = 'active' ORDER BY created_at, id`, [groupId]);
  if (active.length === 0) await db.run('DELETE FROM "groups" WHERE id = ?', [groupId]);
  else if (!active.some((m) => m.role === 'admin'))
    await db.run(`UPDATE group_members SET role = 'admin', updated_at = ? WHERE id = ?`, [now().toISOString(), active[0].id]);
}
