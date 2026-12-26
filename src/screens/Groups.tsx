import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useNavigation, type RouteProp, useRoute } from '@react-navigation/native';
import { Avatar, Button, confirm, Field, IconButton, Muted, Row, Screen, Section, showError, Title, useAction, useLoad } from '../ui/components.tsx';
import { useApp, type Routes } from '../ui/app-context.ts';
import { pickPhoto } from '../platform/services';
import { C, STATUS } from '../ui/theme.ts';
import type { Member } from '../core/types.ts';

export function GroupsScreen() {
  const { user, social } = useApp();
  const nav = useNavigation<any>();
  const [, run] = useAction();
  const [data, reload] = useLoad(async () => ({ groups: await social.groups(user.id), invites: await social.groupInvites(user.id) }));
  if (!data) return <Screen><Muted>Chargement…</Muted></Screen>;
  const answer = (id: string, yes: boolean) => run(async () => { await social.answerGroupInvite(user.id, id, yes); reload(); });
  return (
    <Screen>
      <Button title="Créer un groupe" onPress={() => nav.navigate('GroupForm', {})} />
      {data.invites.map((g) => (
        <Row key={g.id} title={g.name} subtitle="Invitation à rejoindre">
          <IconButton icon="checkmark-circle" label="Rejoindre" color={C.green} onPress={() => answer(g.id, true)} />
          <IconButton icon="close-circle" label="Refuser" color={C.red} onPress={() => answer(g.id, false)} />
        </Row>
      ))}
      {data.groups.map((g) => (
        <Row key={g.id} title={g.name} subtitle={`${g.memberCount} membre(s) · privé`} left={<Avatar name={g.name} photo={g.photo} />}
          onPress={() => nav.navigate('Group', { groupId: g.id })} />
      ))}
      {!data.groups.length && <Muted>Aucun groupe pour l’instant.</Muted>}
    </Screen>
  );
}

export function GroupFormScreen() {
  const { groupId } = useRoute<RouteProp<Routes, 'GroupForm'>>().params;
  const { user, social } = useApp();
  const nav = useNavigation<any>();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, run] = useAction();
  useEffect(() => {
    if (!groupId) return;
    social.groups(user.id).then((all) => {
      const g = all.find((x) => x.id === groupId);
      if (g) { setName(g.name); setDescription(g.description); setPhoto(g.photo); }
    }).catch(showError);
  }, [groupId]);
  return (
    <Screen>
      <Pressable accessibilityRole="button" accessibilityLabel="Choisir la photo du groupe" style={{ alignSelf: 'center' }}
        onPress={() => run(async () => { const p = await pickPhoto(); if (p) setPhoto(p); })}>
        <Avatar name={name || '+'} photo={photo} size={96} />
      </Pressable>
      <Field label="Nom" value={name} onChangeText={setName} maxLength={40} autoCapitalize="sentences" />
      <Field label="Description" value={description} onChangeText={setDescription} maxLength={200} multiline autoCapitalize="sentences" />
      <Button title={groupId ? 'Enregistrer' : 'Créer le groupe'} disabled={busy} onPress={() => run(async () => {
        if (groupId) { await social.updateGroup(user.id, groupId, name, description, photo); nav.goBack(); }
        else nav.replace('Group', { groupId: await social.createGroup(user.id, name, description, photo) });
      })} />
    </Screen>
  );
}

export function GroupScreen() {
  const { groupId } = useRoute<RouteProp<Routes, 'Group'>>().params;
  const { user, social } = useApp();
  const nav = useNavigation<any>();
  const [, run] = useAction();
  const [data, reload] = useLoad(async () => {
    const group = (await social.groups(user.id)).find((g) => g.id === groupId) ?? null;
    return { group, members: group ? await social.members(user.id, groupId) : [], contacts: group ? await social.contacts(user.id) : [] };
  }, groupId);
  if (!data) return <Screen><Muted>Chargement…</Muted></Screen>;
  const { group, members, contacts } = data;
  if (!group) return <Screen><Muted>Ce groupe n’est plus accessible.</Muted></Screen>;
  const admin = group.role === 'admin';
  const act = (fn: () => Promise<unknown>) => run(async () => { await fn(); reload(); });
  const manage = (m: Member) => Alert.alert(m.pseudo, undefined, [
    ...(m.state === 'active' ? [{ text: m.role === 'admin' ? 'Retirer le rôle d’admin' : 'Nommer administrateur',
      onPress: () => act(() => social.setRole(user.id, groupId, m.id, m.role === 'admin' ? 'member' : 'admin')) }] : []),
    { text: 'Retirer du groupe', style: 'destructive' as const,
      onPress: () => confirm('Retirer', `Retirer ${m.pseudo} ?`, () => act(() => social.removeMember(user.id, groupId, m.id))) },
    { text: 'Annuler', style: 'cancel' as const },
  ]);
  const invitable = contacts.filter((c) => !members.some((m) => m.id === c.id));
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Avatar name={group.name} photo={group.photo} size={88} />
        <Title>{group.name}</Title>
        <Muted>{group.description}</Muted>
        <Muted>Créé le {new Date(group.createdAt).toLocaleDateString('fr-FR')}</Muted>
      </View>
      <Button title="Talkie-walkie du groupe" color={C.green}
        onPress={() => nav.navigate('Talk', { target: { kind: 'group', id: group.id, name: group.name } })} />
      <Button title="Messages vocaux" onPress={() => nav.navigate('Thread', { target: { kind: 'group', id: group.id, name: group.name } })} />
      <Section>Membres</Section>
      {members.map((m) => (
        <Row key={m.id} title={m.pseudo} left={<Avatar name={m.pseudo} photo={m.photo} status={m.status} />}
          subtitle={m.state === 'invited' ? 'Invitation en attente' : `${m.role === 'admin' ? 'Administrateur' : 'Membre'} · ${m.status ? STATUS[m.status].label : 'Statut masqué'}`}>
          {admin && m.id !== user.id && <IconButton icon="ellipsis-vertical" label={`Gérer ${m.pseudo}`} color={C.muted} onPress={() => manage(m)} />}
        </Row>
      ))}
      {admin && (
        <>
          <Section>Inviter des contacts</Section>
          {invitable.map((c) => (
            <Row key={c.id} title={c.pseudo} left={<Avatar name={c.pseudo} photo={c.photo} />}>
              <IconButton icon="person-add" label={`Inviter ${c.pseudo}`} onPress={() => act(() => social.inviteToGroup(user.id, groupId, c.id))} />
            </Row>
          ))}
          {!invitable.length && <Muted>Aucun autre contact à inviter.</Muted>}
          <Button title="Modifier le groupe" color={C.card} onPress={() => nav.navigate('GroupForm', { groupId })} />
          <Button title="Supprimer le groupe" color={C.red}
            onPress={() => confirm('Supprimer', 'Supprimer définitivement ce groupe ?', () => run(async () => { await social.deleteGroup(user.id, groupId); nav.goBack(); }))} />
        </>
      )}
      <Button title="Quitter le groupe" color={C.card}
        onPress={() => confirm('Quitter', 'Quitter ce groupe ? S’il n’a plus de membre, il sera supprimé.', () => run(async () => { await social.leaveGroup(user.id, groupId); nav.goBack(); }))} />
    </Screen>
  );
}
