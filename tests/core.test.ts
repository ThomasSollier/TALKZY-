import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID } from 'node:crypto';
import { migrate } from '../src/core/schema.ts';
import { authService } from '../src/core/auth.ts';
import { socialService } from '../src/core/social.ts';
import { messageService } from '../src/core/messages.ts';
import type { Db, Deps } from '../src/core/types.ts';

async function setup() {
  const s = new DatabaseSync(':memory:');
  const db: Db = {
    async exec(q) { s.exec(q); },
    async run(q, p = []) { s.prepare(q).run(...p); },
    async get<T>(q: string, p: any[] = []) { return (s.prepare(q).get(...p) as T) ?? null; },
    async all<T>(q: string, p: any[] = []) { return s.prepare(q).all(...p) as T[]; },
    async tx(work) {
      s.exec('BEGIN');
      try { const r = await work(); s.exec('COMMIT'); return r; } catch (e) { s.exec('ROLLBACK'); throw e; }
    },
  };
  let clock = Date.parse('2026-12-24T12:00:00Z');
  const deps: Deps = { db, uuid: randomUUID, randomBytes: (n) => new Uint8Array(randomBytes(n)), now: () => new Date(clock += 1000) };
  await migrate(db);
  await migrate(db); // relancer ne doit rien casser
  const auth = authService(deps), social = socialService(deps), voice = messageService(deps);
  const reg = (pseudo: string) => auth.register({ pseudo, email: `${pseudo}@ex.fr`, password: 'motdepasse1', confirm: 'motdepasse1', acceptTerms: true });
  return { db, auth, social, voice, reg, advance: (ms: number) => { clock += ms; } };
}

test('les neuf tables demandées existent', async () => {
  const { db } = await setup();
  const names = (await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table'")).map((r) => r.name);
  for (const t of ['users','contacts','groups','group_members','messages','voice_messages','notifications','user_status','emergency_alerts'])
    assert.ok(names.includes(t), t);
});

test('inscription, connexion, blocage temporaire, récupération', async () => {
  const { db, auth, reg, advance } = await setup();
  const { user, recoveryCode } = await reg('alice');
  const stored = await db.get<{ password_hash: string }>('SELECT password_hash FROM users');
  assert.ok(stored!.password_hash.startsWith('scrypt$') && !stored!.password_hash.includes('motdepasse1'));
  await assert.rejects(reg('Alice'), /déjà pris/);
  assert.equal((await auth.login('ALICE@ex.fr', 'motdepasse1')).id, user.id);
  for (let i = 0; i < 5; i++) await assert.rejects(auth.login('alice@ex.fr', 'faux'), /incorrect/);
  await assert.rejects(auth.login('alice@ex.fr', 'motdepasse1'), /Trop de tentatives/);
  advance(6 * 60_000);
  const next = await auth.resetPassword('alice@ex.fr', recoveryCode.toLowerCase(), 'nouveau123', 'nouveau123');
  assert.notEqual(next, recoveryCode);
  await assert.rejects(auth.resetPassword('alice@ex.fr', recoveryCode, 'autre1234', 'autre1234'), /incorrect/);
  await auth.changePassword(user.id, 'nouveau123', 'encore1234', 'encore1234');
  await auth.login('alice@ex.fr', 'encore1234');
});

test('invitations, statut masqué, blocage', async () => {
  const { auth, social, reg } = await setup();
  const a = (await reg('alice')).user.id, b = (await reg('bruno')).user.id;
  await social.inviteByPseudo(a, 'Bruno');
  assert.equal((await social.received(b)).length, 1);
  await assert.rejects(social.accept(a, b), /Aucune invitation/);
  await social.accept(b, a);
  await auth.setStatus(b, { status: 'dnd', message: 'au travail', hidden: false });
  assert.equal((await social.contacts(a))[0].status, 'dnd');
  await auth.setStatus(b, { status: 'dnd', message: 'au travail', hidden: true });
  assert.deepEqual([(await social.contacts(a))[0].status, (await social.contacts(a))[0].statusMessage], [null, '']);
  await social.block(b, a);
  assert.equal((await social.contacts(a)).length, 0);
  await assert.rejects(social.inviteByPseudo(a, 'bruno'), /introuvable/);
  await social.remove(a, b); // ne doit pas lever le blocage
  assert.equal((await social.blocked(b)).length, 1);
  await assert.rejects(social.inviteByQr(a, `talkzy://user/${b}`), /introuvable/);
});

test('groupes : droits, administrateurs, suppression de compte', async () => {
  const { db, auth, social, reg } = await setup();
  const a = (await reg('alice')).user.id, b = (await reg('bruno')).user.id, c = (await reg('chloe')).user.id;
  await social.inviteByPseudo(a, 'bruno'); await social.accept(b, a);
  const g = await social.createGroup(a, 'Famille', '', null);
  await assert.rejects(social.inviteToGroup(a, g, c), /contacts/);
  await assert.rejects(social.members(c, g), /pas membre/);
  await social.inviteToGroup(a, g, b);
  await assert.rejects(social.members(b, g), /pas membre/); // invité ≠ membre
  await social.answerGroupInvite(b, g, true);
  await assert.rejects(social.deleteGroup(b, g), /administrateurs/);
  await assert.rejects(social.setRole(a, g, a, 'member'), /au moins un/);
  await auth.deleteAccount(a, 'motdepasse1');
  assert.equal((await social.groups(b))[0].role, 'admin');
  await social.leaveGroup(b, g);
  assert.equal((await db.all('SELECT * FROM "groups"')).length, 0);
});

test('messages vocaux : envoi, écoute, réponse, droits, suppression', async () => {
  const { social, voice, reg } = await setup();
  const a = (await reg('alice')).user.id, b = (await reg('bruno')).user.id, c = (await reg('chloe')).user.id;
  const toB = { kind: 'contact' as const, id: b, name: 'bruno' }, toA = { kind: 'contact' as const, id: a, name: 'alice' };
  const clip = { path: 'voices/1.m4a', durationMs: 3000 };
  await assert.rejects(voice.send(a, toB, clip), /contacts/);
  await social.inviteByPseudo(a, 'bruno'); await social.accept(b, a);
  await assert.rejects(voice.send(a, toB, { ...clip, durationMs: 100 }), /Durée/);
  const first = await voice.send(a, toB, clip);
  assert.equal((await voice.conversations(b))[0].unread, 1);
  await voice.markListened(b, first);
  assert.equal((await voice.conversations(b))[0].unread, 0);
  assert.equal((await voice.thread(a, toB))[0].heardBy, 1);
  await voice.send(b, toA, { ...clip, path: 'voices/2.m4a' }, first);
  assert.equal((await voice.thread(a, toB))[1].replyTo, 'alice');
  assert.equal((await voice.thread(c, toA)).length, 0);

  await voice.deleteConversation(a, toB);
  assert.equal((await voice.thread(a, toB)).length, 0);
  assert.equal((await voice.thread(b, toA)).length, 2);
  await voice.deleteConversation(b, toA);
  assert.deepEqual(await voice.filePaths(), []);

  await social.inviteByPseudo(a, 'chloe'); await social.accept(c, a);
  const g = await social.createGroup(a, 'Famille', '', null), group = { kind: 'group' as const, id: g, name: 'Famille' };
  await assert.rejects(voice.send(a, group, clip), /Personne/);
  for (const u of [b, c]) { await social.inviteToGroup(a, g, u); await social.answerGroupInvite(u, g, true); }
  await voice.send(a, group, clip);
  assert.equal((await voice.thread(a, group))[0].recipients, 2);
  await social.block(c, a);
  assert.equal((await voice.thread(c, group)).length, 0);
  await voice.send(a, group, clip);
  assert.equal((await voice.thread(a, group))[1].recipients, 1);
  await social.removeMember(a, g, b);
  await assert.rejects(voice.thread(b, group).then((t) => { assert.equal(t.length, 0); return voice.send(b, group, clip); }), /pas membre/);
});

test('disponible : notification et voix ; ne pas déranger : ni l’une ni l’autre', async () => {
  const { auth, social, voice, reg } = await setup();
  const a = (await reg('alice')).user.id, b = (await reg('bruno')).user.id;
  await social.inviteByPseudo(a, 'bruno'); await social.accept(b, a);
  const toB = { kind: 'contact' as const, id: b, name: 'bruno' };
  const before = (await social.notifications(b)).length;
  await voice.send(a, toB, { path: 'voices/1.m4a', durationMs: 2000 });
  assert.equal((await social.notifications(b)).length, before + 1);
  const heard = await voice.takeIncoming(b);
  assert.deepEqual([heard.length, heard[0].pseudo, heard[0].target.kind], [1, 'alice', 'contact']);
  assert.equal((await voice.takeIncoming(b)).length, 0); // une seule fois
  await auth.setStatus(b, { status: 'dnd', message: '', hidden: false });
  await voice.send(a, toB, { path: 'voices/2.m4a', durationMs: 2000 });
  assert.equal((await social.notifications(b)).length, before + 1);
  assert.equal((await voice.takeIncoming(b)).length, 0);
  await auth.setStatus(b, { status: 'available', message: '', hidden: false });
  assert.equal((await voice.takeIncoming(b)).length, 0); // reçu au calme : reste silencieux
  assert.equal((await voice.thread(b, { kind: 'contact', id: a, name: 'alice' })).length, 2);
});
