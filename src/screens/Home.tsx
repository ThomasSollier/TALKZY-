import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Avatar, Button, Card, Muted, Row, Screen, Section, useAction, useLoad } from '../ui/components.tsx';
import { StatusPicker } from './StatusPicker.tsx';
import { useApp } from '../ui/app-context.ts';
import { C, STATUS } from '../ui/theme.ts';

export function HomeScreen() {
  const { user, social, auth, voice } = useApp();
  const nav = useNavigation<any>();
  const [, run] = useAction();
  const [data, reload] = useLoad(async () => ({
    status: await auth.getStatus(user.id), contacts: await social.contacts(user.id),
    groups: await social.groups(user.id), notifications: await social.notifications(user.id),
    conversations: await voice.conversations(user.id),
  }));
  if (!data) return <Screen><Muted>Chargement…</Muted></Screen>;
  const online = data.contacts.filter((c) => c.status === 'available').length;
  return (
    <Screen>
      <Row title={user.pseudo} subtitle={`${STATUS[data.status.status].label}${data.status.message ? ' · ' + data.status.message : ''}`}
        left={<Avatar name={user.pseudo} photo={user.photo} status={data.status.status} />} onPress={() => nav.navigate('Profil')} />
      <StatusPicker value={data.status} onChange={(s) => run(async () => { await auth.setStatus(user.id, s); reload(); })} />
      <Muted>{online} contact(s) disponible(s) sur cet appareil</Muted>

      <Pressable onPress={() => nav.navigate('Talk')} accessibilityRole="button" accessibilityLabel="TALKZY, choisir à qui parler"
        style={({ pressed }) => ({ alignSelf: 'center', width: 200, height: 200, borderRadius: 100, backgroundColor: C.green,
          borderWidth: 10, borderColor: C.card, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.95 : 1 }] })}>
        <Text style={{ color: C.night, fontSize: 30, fontWeight: '900' }}>TALKZY</Text>
        <Text style={{ color: C.night }}>Choisir à qui parler</Text>
      </Pressable>

      <Section>Mes groupes</Section>
      {data.groups.slice(0, 3).map((g) => (
        <Row key={g.id} title={g.name} subtitle={`${g.memberCount} membre(s)`} left={<Avatar name={g.name} photo={g.photo} />}
          onPress={() => nav.navigate('Group', { groupId: g.id })} />
      ))}
      {!data.groups.length && <Button title="Créer un groupe" color={C.card} onPress={() => nav.navigate('GroupForm', {})} />}

      <Section>Derniers messages vocaux</Section>
      {data.conversations.slice(0, 3).map((c) => (
        <Row key={c.id} title={c.name} subtitle={`${c.lastMine ? 'Vous' : c.lastPseudo} · ${new Date(c.lastAt).toLocaleString('fr-FR')}${c.unread ? ` · ${c.unread} non écouté(s)` : ''}`}
          left={<Avatar name={c.name} photo={c.photo} />} onPress={() => nav.navigate('Thread', { target: { kind: c.kind, id: c.id, name: c.name } })} />
      ))}
      {!data.conversations.length && <Muted>Aucun message vocal.</Muted>}

      <Section>Notifications récentes</Section>
      {data.notifications.map((n) => (
        <Card key={n.id}>
          <Text style={{ color: C.text, fontSize: 15, fontWeight: n.read ? '400' : '700' }}>{n.body}</Text>
          <Muted>{new Date(n.createdAt).toLocaleString('fr-FR')}</Muted>
        </Card>
      ))}
      <View>
        {data.notifications.some((n) => !n.read)
          ? <Button title="Tout marquer comme lu" color={C.card} onPress={() => run(async () => { await social.markNotificationsRead(user.id); reload(); })} />
          : !data.notifications.length && <Muted>Aucune notification.</Muted>}
      </View>
    </Screen>
  );
}
