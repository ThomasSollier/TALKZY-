import { AppError, type Contact, type Deps, type Group, type Member, type Notification, type Person, type Status } from './types.ts';
import { repairGroup } from './auth.ts';

/** Statut vu par un autre utilisateur : rien s'il est masqué. */
const VISIBLE = `CASE WHEN s.hidden = 1 THEN NULL ELSE s.status END`;
export const userIdFromQr = (data: string) => /^talkzy:\/\/user\/([0-9a-f-]{36})$/i.exec(data.trim())?.[1] ?? null;

export function socialService(deps: Deps) {
  const { db } = deps;
  const iso = () => deps.now().toISOString();

  async function notify(userId: string, actorId: string, kind: string, body: string) {
    // « Ne pas déranger » : aucune notification.
    if (await db.get(`SELECT 1 FROM user_status WHERE user_id = ? AND status = 'dnd'`, [userId])) return;
    const t = iso();
    await db.run('INSERT INTO notifications (id,user_id,actor_id,kind,body,created_at,updated_at) VALUES (?,?,?,?,?,?,?)',
      [deps.uuid(), userId, actorId, kind, body, t, t]);
  }
  const pseudoOf = async (id: string) => (await db.get<{ pseudo: string }>('SELECT pseudo FROM users WHERE id = ?', [id]))?.pseudo ?? '?';
  const link = (owner: string, other: string) =>
    db.get<{ state: string }>('SELECT state FROM contacts WHERE owner_id = ? AND contact_id = ?', [owner, other]);
  async function setLink(owner: string, other: string, state: string) {
    const t = iso();
    await db.run(`INSERT INTO contacts (id,owner_id,contact_id,state,created_at,updated_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(owner_id, contact_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
      [deps.uuid(), owner, other, state, t, t]);
  }
  const unlink = (a: string, b: string) => db.run(
    `DELETE FROM contacts WHERE ((owner_id=? AND contact_id=?) OR (owner_id=? AND contact_id=?)) AND state <> 'blocked'`, [a, b, b, a]);

  async function invite(me: string, other: string) {
    if (me === other) throw new AppError('C’est votre propre compte.');
    // Même message si l'on est bloqué, pour ne rien révéler.
    if ((await link(other, me))?.state === 'blocked') throw new AppError('Utilisateur introuvable.');
    const mine = (await link(me, other))?.state;
    if (mine === 'blocked') throw new AppError('Débloquez d’abord cet utilisateur.');
    if (mine === 'accepted') throw new AppError('Déjà dans vos contacts.');
    if (mine === 'sent') throw new AppError('Invitation déjà envoyée.');
    if (mine === 'received') return accept(me, other);
    await db.tx(async () => {
      await setLink(me, other, 'sent');
      await setLink(other, me, 'received');
      await notify(other, me, 'invitation', `${await pseudoOf(me)} vous invite à être contacts.`);
    });
  }
  async function accept(me: string, other: string) {
    if ((await link(me, other))?.state !== 'received') throw new AppError('Aucune invitation à accepter.');
    await db.tx(async () => {
      await setLink(me, other, 'accepted');
      await setLink(other, me, 'accepted');
      await notify(other, me, 'contact', `${await pseudoOf(me)} a accepté votre invitation.`);
    });
  }
  const peopleIn = (me: string, state: string) => db.all<Person>(
    `SELECT u.id, u.pseudo, u.photo_path AS photo FROM contacts c JOIN users u ON u.id = c.contact_id
     WHERE c.owner_id = ? AND c.state = ? ORDER BY u.pseudo_key`, [me, state]);

  async function role(me: string, groupId: string) {
    const m = await db.get<{ role: 'admin' | 'member' }>(
      `SELECT role FROM group_members WHERE group_id=? AND user_id=? AND state='active'`, [groupId, me]);
    if (!m) throw new AppError('Vous n’êtes pas membre de ce groupe.');
    return m.role;
  }
  async function requireAdmin(me: string, groupId: string) {
    if ((await role(me, groupId)) !== 'admin') throw new AppError('Action réservée aux administrateurs.');
  }
  function checkGroup(name: string, description: string) {
    const n = name.trim();
    if (n.length < 2 || n.length > 40) throw new AppError('Nom du groupe : 2 à 40 caractères.');
    return [n, description.trim().slice(0, 200)] as const;
  }

  return {
    // ---- Contacts ----
    async inviteByPseudo(me: string, pseudo: string) {
      const u = await db.get<{ id: string }>('SELECT id FROM users WHERE pseudo_key = ?', [pseudo.trim().toLowerCase()]);
      if (!u) throw new AppError('Utilisateur introuvable.');
      await invite(me, u.id);
    },
    async inviteByQr(me: string, data: string) {
      const id = userIdFromQr(data);
      if (!id) throw new AppError('Ce n’est pas un QR code TALKZY.');
      if (!(await db.get('SELECT 1 FROM users WHERE id = ?', [id])))
        throw new AppError('Ce compte n’existe pas sur cet appareil (version locale).');
      await invite(me, id);
    },
    accept,
    async decline(me: string, other: string) { await unlink(me, other); },
    async remove(me: string, other: string) { await unlink(me, other); },
    async block(me: string, other: string) {
      await db.tx(async () => {
        await unlink(me, other);
        await setLink(me, other, 'blocked');
        await db.run('DELETE FROM notifications WHERE user_id=? AND actor_id=?', [me, other]);
        await db.run(`DELETE FROM group_members WHERE user_id=? AND state='invited' AND group_id IN
          (SELECT group_id FROM group_members WHERE user_id=? AND role='admin')`, [me, other]);
      });
    },
    async unblock(me: string, other: string) {
      await db.run(`DELETE FROM contacts WHERE owner_id=? AND contact_id=? AND state='blocked'`, [me, other]);
    },
    async setFavorite(me: string, other: string, favorite: boolean) {
      await db.run(`UPDATE contacts SET favorite=?, updated_at=? WHERE owner_id=? AND contact_id=? AND state='accepted'`,
        [favorite ? 1 : 0, iso(), me, other]);
    },
    async contacts(me: string): Promise<Contact[]> {
      const rows = await db.all<Omit<Contact, 'favorite'> & { favorite: number }>(
        `SELECT u.id, u.pseudo, u.photo_path AS photo, c.favorite, ${VISIBLE} AS status,
           CASE WHEN s.hidden = 1 THEN '' ELSE s.message END AS statusMessage
         FROM contacts c JOIN users u ON u.id = c.contact_id JOIN user_status s ON s.user_id = u.id
         WHERE c.owner_id = ? AND c.state = 'accepted' ORDER BY u.pseudo_key`, [me]);
      return rows.map((r) => ({ ...r, favorite: !!r.favorite }));
    },
    received: (me: string) => peopleIn(me, 'received'),
    sent: (me: string) => peopleIn(me, 'sent'),
    blocked: (me: string) => peopleIn(me, 'blocked'),

    // ---- Groupes ----
    async createGroup(me: string, name: string, description: string, photo: string | null) {
      const [n, d] = checkGroup(name, description);
      const id = deps.uuid(), t = iso();
      await db.tx(async () => {
        await db.run('INSERT INTO "groups" (id,name,description,photo_path,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?)',
          [id, n, d, photo, me, t, t]);
        await db.run(`INSERT INTO group_members (id,group_id,user_id,role,state,created_at,updated_at) VALUES (?,?,?,'admin','active',?,?)`,
          [deps.uuid(), id, me, t, t]);
      });
      return id;
    },
    async updateGroup(me: string, groupId: string, name: string, description: string, photo: string | null) {
      await requireAdmin(me, groupId);
      const [n, d] = checkGroup(name, description);
      await db.run('UPDATE "groups" SET name=?, description=?, photo_path=?, updated_at=? WHERE id=?', [n, d, photo, iso(), groupId]);
    },
    async deleteGroup(me: string, groupId: string) {
      await requireAdmin(me, groupId);
      await db.run('DELETE FROM "groups" WHERE id=?', [groupId]);
    },
    async inviteToGroup(me: string, groupId: string, other: string) {
      await requireAdmin(me, groupId);
      if ((await link(me, other))?.state !== 'accepted') throw new AppError('Seuls vos contacts peuvent être invités.');
      if (await db.get('SELECT 1 FROM group_members WHERE group_id=? AND user_id=?', [groupId, other]))
        throw new AppError('Déjà membre ou invité.');
      const t = iso();
      await db.tx(async () => {
        await db.run(`INSERT INTO group_members (id,group_id,user_id,role,state,created_at,updated_at) VALUES (?,?,?,'member','invited',?,?)`,
          [deps.uuid(), groupId, other, t, t]);
        const g = await db.get<{ name: string }>('SELECT name FROM "groups" WHERE id=?', [groupId]);
        await notify(other, me, 'group', `${await pseudoOf(me)} vous invite dans « ${g!.name} ».`);
      });
    },
    async answerGroupInvite(me: string, groupId: string, yes: boolean) {
      const where = `WHERE group_id=? AND user_id=? AND state='invited'`;
      if (yes) await db.run(`UPDATE group_members SET state='active', updated_at=? ${where}`, [iso(), groupId, me]);
      else await db.run(`DELETE FROM group_members ${where}`, [groupId, me]);
    },
    groupInvites: (me: string) => db.all<{ id: string; name: string }>(
      `SELECT g.id, g.name FROM group_members m JOIN "groups" g ON g.id=m.group_id WHERE m.user_id=? AND m.state='invited'`, [me]),
    groups: (me: string) => db.all<Group>(
      `SELECT g.id, g.name, g.description, g.photo_path AS photo, g.created_at AS createdAt, m.role,
         (SELECT COUNT(*) FROM group_members x WHERE x.group_id=g.id AND x.state='active') AS memberCount
       FROM group_members m JOIN "groups" g ON g.id=m.group_id
       WHERE m.user_id=? AND m.state='active' ORDER BY g.name`, [me]),
    async members(me: string, groupId: string) {
      await role(me, groupId);
      return db.all<Member>(
        `SELECT u.id, u.pseudo, u.photo_path AS photo, m.role, m.state,
           CASE WHEN u.id = ? THEN s.status
                WHEN EXISTS (SELECT 1 FROM contacts b WHERE b.state='blocked' AND
                  ((b.owner_id=u.id AND b.contact_id=?) OR (b.owner_id=? AND b.contact_id=u.id))) THEN NULL
                ELSE ${VISIBLE} END AS status
         FROM group_members m JOIN users u ON u.id=m.user_id JOIN user_status s ON s.user_id=u.id
         WHERE m.group_id=? ORDER BY m.state, m.role, u.pseudo_key`, [me, me, me, groupId]);
    },
    async setRole(me: string, groupId: string, other: string, next: 'admin' | 'member') {
      await requireAdmin(me, groupId);
      await db.tx(async () => {
        await db.run(`UPDATE group_members SET role=?, updated_at=? WHERE group_id=? AND user_id=? AND state='active'`,
          [next, iso(), groupId, other]);
        const admins = await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM group_members WHERE group_id=? AND role='admin'`, [groupId]);
        if (!admins!.n) throw new AppError('Le groupe doit garder au moins un administrateur.');
      });
    },
    async removeMember(me: string, groupId: string, other: string) {
      await requireAdmin(me, groupId);
      if (me === other) throw new AppError('Utilisez « Quitter le groupe ».');
      await db.run('DELETE FROM group_members WHERE group_id=? AND user_id=?', [groupId, other]);
    },
    async leaveGroup(me: string, groupId: string) {
      await role(me, groupId);
      await db.tx(async () => {
        await db.run('DELETE FROM group_members WHERE group_id=? AND user_id=?', [groupId, me]);
        await repairGroup(deps, groupId);
      });
    },

    // ---- Notifications ----
    async notifications(me: string): Promise<Notification[]> {
      const rows = await db.all<{ id: string; body: string; createdAt: string; read_at: string | null }>(
        'SELECT id, body, created_at AS createdAt, read_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 10', [me]);
      return rows.map((r) => ({ id: r.id, body: r.body, createdAt: r.createdAt, read: !!r.read_at }));
    },
    async markNotificationsRead(me: string) {
      await db.run('UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL', [iso(), me]);
    },
  };
}
export type { Status };
