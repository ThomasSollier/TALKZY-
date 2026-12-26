import { AppError, type Conversation, type Deps, type Incoming, type Target, type VoiceMessage } from './types.ts';

export const MIN_VOICE_MS = 500, MAX_VOICE_MS = 120_000;

/** Messages que « moi » peux voir : reçus ou envoyés, non supprimés, expéditeur non bloqué, groupe encore rejoint. */
const VISIBLE = `FROM messages m
  JOIN message_receipts r ON r.message_id = m.id AND r.user_id = ?1 AND r.hidden_at IS NULL
  WHERE NOT EXISTS (SELECT 1 FROM contacts b WHERE b.owner_id = ?1 AND b.contact_id = m.sender_id AND b.state = 'blocked')
    AND (m.group_id IS NULL OR EXISTS (SELECT 1 FROM group_members g
      WHERE g.group_id = m.group_id AND g.user_id = ?1 AND g.state = 'active'))`;
const DIRECT = `(m.group_id IS NULL AND ((m.sender_id = ?1 AND m.recipient_id = ?2) OR (m.sender_id = ?2 AND m.recipient_id = ?1)))`;
const inTarget = (t: Target) => (t.kind === 'group' ? 'm.group_id = ?2' : DIRECT);

export function messageService(deps: Deps) {
  const { db } = deps;
  const iso = () => deps.now().toISOString();

  async function recipientsOf(me: string, target: Target): Promise<string[]> {
    if (target.kind === 'contact') {
      const ok = await db.get(`SELECT 1 FROM contacts WHERE owner_id=? AND contact_id=? AND state='accepted'`, [me, target.id]);
      if (!ok) throw new AppError('Vous ne pouvez écrire qu’à vos contacts.');
      return [target.id];
    }
    const member = await db.get(`SELECT 1 FROM group_members WHERE group_id=? AND user_id=? AND state='active'`, [target.id, me]);
    if (!member) throw new AppError('Vous n’êtes pas membre de ce groupe.');
    const rows = await db.all<{ user_id: string }>(
      `SELECT g.user_id FROM group_members g WHERE g.group_id = ?2 AND g.state = 'active' AND g.user_id <> ?1
       AND NOT EXISTS (SELECT 1 FROM contacts b WHERE b.state='blocked' AND
         ((b.owner_id = g.user_id AND b.contact_id = ?1) OR (b.owner_id = ?1 AND b.contact_id = g.user_id)))`, [me, target.id]);
    return rows.map((r) => r.user_id);
  }

  return {
    async send(me: string, target: Target, voice: { path: string; durationMs: number }, replyTo: string | null = null) {
      const duration = Math.round(voice.durationMs);
      if (!(duration >= MIN_VOICE_MS && duration <= MAX_VOICE_MS + 1000)) throw new AppError('Durée du message vocal invalide.');
      const recipients = await recipientsOf(me, target);
      if (!recipients.length) throw new AppError('Personne ne peut recevoir ce message.');
      if (replyTo && !(await db.get(`SELECT 1 ${VISIBLE} AND ${inTarget(target)} AND m.id = ?3`, [me, target.id, replyTo])))
        throw new AppError('Le message auquel vous répondez n’est plus disponible.');
      const id = deps.uuid(), t = iso();
      await db.tx(async () => {
        await db.run('INSERT INTO messages (id,sender_id,recipient_id,group_id,reply_to_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)',
          [id, me, target.kind === 'contact' ? target.id : null, target.kind === 'group' ? target.id : null, replyTo, t, t]);
        await db.run('INSERT INTO voice_messages (id,message_id,file_path,duration_ms,created_at,updated_at) VALUES (?,?,?,?,?,?)',
          [deps.uuid(), id, voice.path, duration, t, t]);
        const quiet = new Set((await db.all<{ user_id: string }>(`SELECT user_id FROM user_status WHERE status = 'dnd'`)).map((r) => r.user_id));
        for (const user of [me, ...recipients])
          await db.run('INSERT INTO message_receipts (message_id,user_id,listened_at,announce,created_at,updated_at) VALUES (?,?,?,?,?,?)',
            [id, user, user === me ? t : null, user !== me && !quiet.has(user) ? 1 : 0, t, t]);
        const pseudo = (await db.get<{ pseudo: string }>('SELECT pseudo FROM users WHERE id=?', [me]))!.pseudo;
        const where = target.kind === 'group'
          ? ` dans « ${(await db.get<{ name: string }>('SELECT name FROM "groups" WHERE id=?', [target.id]))!.name} »` : '';
        for (const user of recipients.filter((u) => !quiet.has(u)))
          await db.run(`INSERT INTO notifications (id,user_id,actor_id,kind,body,created_at,updated_at) VALUES (?,?,?,'voice',?,?,?)`,
            [deps.uuid(), user, me, `Nouveau message vocal de ${pseudo}${where}.`, t, t]);
      });
      return id;
    },

    async thread(me: string, target: Target): Promise<VoiceMessage[]> {
      const rows = await db.all<Omit<VoiceMessage, 'listened'> & { listened: number }>(
        `SELECT m.id, m.sender_id AS senderId, u.pseudo, u.photo_path AS photo, v.file_path AS path,
           v.duration_ms AS durationMs, m.created_at AS createdAt, r.listened_at IS NOT NULL AS listened,
           (SELECT COUNT(*) FROM message_receipts x WHERE x.message_id=m.id AND x.user_id<>m.sender_id AND x.listened_at IS NOT NULL) AS heardBy,
           (SELECT COUNT(*) FROM message_receipts x WHERE x.message_id=m.id AND x.user_id<>m.sender_id) AS recipients,
           (SELECT q.pseudo FROM messages p JOIN users q ON q.id=p.sender_id WHERE p.id=m.reply_to_id) AS replyTo
         ${VISIBLE.replace('WHERE', 'JOIN users u ON u.id = m.sender_id JOIN voice_messages v ON v.message_id = m.id WHERE')}
           AND ${inTarget(target)} ORDER BY m.created_at`, [me, target.id]);
      return rows.map((r) => ({ ...r, listened: !!r.listened }));
    },

    /** Une ligne par conversation, la plus récente en premier. */
    async conversations(me: string): Promise<Conversation[]> {
      const rows = await db.all<{ kind: 'contact' | 'group'; id: string; name: string; photo: string | null;
        lastAt: string; lastPseudo: string; senderId: string; unread: number }>(
        `WITH v AS (SELECT m.*, r.listened_at,
            CASE WHEN m.group_id IS NOT NULL THEN m.group_id WHEN m.sender_id = ?1 THEN m.recipient_id ELSE m.sender_id END AS peer
          ${VISIBLE})
         SELECT CASE WHEN v.group_id IS NULL THEN 'contact' ELSE 'group' END AS kind, v.peer AS id,
           COALESCE(g.name, u.pseudo) AS name, CASE WHEN g.id IS NULL THEN u.photo_path ELSE g.photo_path END AS photo,
           v.created_at AS lastAt, s.pseudo AS lastPseudo, v.sender_id AS senderId,
           (SELECT COUNT(*) FROM v x WHERE x.peer = v.peer AND x.sender_id <> ?1 AND x.listened_at IS NULL) AS unread
         FROM v JOIN users s ON s.id = v.sender_id LEFT JOIN users u ON u.id = v.peer LEFT JOIN "groups" g ON g.id = v.peer
         WHERE v.created_at = (SELECT MAX(x.created_at) FROM v x WHERE x.peer = v.peer)
         ORDER BY v.created_at DESC`, [me]);
      return rows.map(({ senderId, ...r }) => ({ ...r, lastMine: senderId === me }));
    },

    /** Voix à faire entendre maintenant (une seule fois). Rien en « Ne pas déranger ». */
    async takeIncoming(me: string): Promise<Incoming[]> {
      if (await db.get(`SELECT 1 FROM user_status WHERE user_id = ? AND status = 'dnd'`, [me])) return [];
      const rows = await db.all<{ id: string; senderId: string; pseudo: string; path: string; durationMs: number;
        groupId: string | null; groupName: string | null }>(
        `SELECT m.id, m.sender_id AS senderId, u.pseudo, v.file_path AS path, v.duration_ms AS durationMs,
           m.group_id AS groupId, g.name AS groupName
         ${VISIBLE.replace('WHERE', 'JOIN users u ON u.id = m.sender_id JOIN voice_messages v ON v.message_id = m.id LEFT JOIN "groups" g ON g.id = m.group_id WHERE')}
           AND r.announce = 1 AND r.listened_at IS NULL ORDER BY m.created_at`, [me]);
      for (const r of rows) await db.run('UPDATE message_receipts SET announce = 0 WHERE message_id = ? AND user_id = ?', [r.id, me]);
      return rows.map((r) => ({ id: r.id, pseudo: r.pseudo, path: r.path, durationMs: r.durationMs,
        target: r.groupId ? { kind: 'group', id: r.groupId, name: r.groupName! } : { kind: 'contact', id: r.senderId, name: r.pseudo } }));
    },

    async markListened(me: string, messageId: string) {
      const t = iso();
      await db.run('UPDATE message_receipts SET listened_at=?, updated_at=? WHERE message_id=? AND user_id=? AND listened_at IS NULL',
        [t, t, messageId, me]);
    },

    /** Supprime la conversation pour moi seulement ; un message que plus personne ne garde est effacé. */
    async deleteConversation(me: string, target: Target) {
      const t = iso();
      await db.tx(async () => {
        await db.run(`UPDATE message_receipts SET hidden_at=?3, updated_at=?3 WHERE user_id=?1 AND hidden_at IS NULL
          AND message_id IN (SELECT m.id FROM messages m WHERE ${inTarget(target)})`, [me, target.id, t]);
        await db.run('DELETE FROM messages WHERE NOT EXISTS (SELECT 1 FROM message_receipts r WHERE r.message_id = messages.id AND r.hidden_at IS NULL)');
      });
    },

    async filePaths() {
      return (await db.all<{ file_path: string }>('SELECT file_path FROM voice_messages')).map((r) => r.file_path);
    },
  };
}
