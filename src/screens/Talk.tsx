import { useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { Avatar, Button, Card, Muted, Row, Screen, Section, Title, useLoad } from '../ui/components.tsx';
import { useApp, type Routes, type Target } from '../ui/app-context.ts';
import { C } from '../ui/theme.ts';

/** Sélection du destinataire. La transmission (WebRTC + serveur) se branchera ici en phase 4. */
export function TalkScreen() {
  const route = useRoute<RouteProp<Routes, 'Talk'>>();
  const nav = useNavigation<any>();
  const { user, social } = useApp();
  const [target, setTarget] = useState<Target | undefined>(route.params?.target);
  const [data] = useLoad(async () => ({ contacts: await social.contacts(user.id), groups: await social.groups(user.id) }));
  if (target) return (
    <Screen>
      <Title>{target.name}</Title>
      <Card>
        <Muted>La voix en direct n’est pas encore active. Elle nécessite un serveur temps réel, prévu en phase 4. Rien n’est enregistré ni transmis.</Muted>
      </Card>
      <Button title="Choisir un autre destinataire" color={C.card} onPress={() => setTarget(undefined)} />
    </Screen>
  );
  return (
    <Screen>
      <Section>Contacts</Section>
      {data?.contacts.map((c) => <Row key={c.id} title={c.pseudo} left={<Avatar name={c.pseudo} photo={c.photo} status={c.status} />}
        onPress={() => setTarget({ kind: 'contact', id: c.id, name: c.pseudo })} />)}
      {data && !data.contacts.length && <Button title="Ajouter un contact" onPress={() => nav.navigate('AddContact')} />}
      <Section>Groupes</Section>
      {data?.groups.map((g) => <Row key={g.id} title={g.name} left={<Avatar name={g.name} photo={g.photo} />}
        onPress={() => setTarget({ kind: 'group', id: g.id, name: g.name })} />)}
      {data && !data.groups.length && <Button title="Créer un groupe" color={C.card} onPress={() => nav.navigate('GroupForm', {})} />}
    </Screen>
  );
}
