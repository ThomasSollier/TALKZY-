import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Avatar, Button, confirm, Field, IconButton, Muted, Row, Screen, Section, useAction, useLoad } from '../ui/components.tsx';
import { useApp } from '../ui/app-context.ts';
import { sweepVoices } from '../platform/files';
import { C } from '../ui/theme.ts';
import type { Target } from '../core/types.ts';

export function MessagesScreen() {
  const { user, voice, social } = useApp();
  const nav = useNavigation<any>();
  const [query, setQuery] = useState('');
  const [picking, setPicking] = useState(false);
  const [, run] = useAction();
  const [data, reload] = useLoad(async () => ({
    conversations: await voice.conversations(user.id), contacts: await social.contacts(user.id), groups: await social.groups(user.id),
  }));
  if (!data) return <Screen><Muted>Chargement…</Muted></Screen>;
  const open = (target: Target) => { setPicking(false); nav.navigate('Thread', { target }); };
  const q = query.trim().toLowerCase();
  const found = data.conversations.filter((c) => c.name.toLowerCase().includes(q));

  return (
    <Screen>
      <Button title={picking ? 'Annuler' : 'Nouveau message'} onPress={() => setPicking(!picking)} />
      {picking && (
        <>
          <Section>Envoyer à</Section>
          {data.contacts.map((c) => <Row key={c.id} title={c.pseudo} left={<Avatar name={c.pseudo} photo={c.photo} />}
            onPress={() => open({ kind: 'contact', id: c.id, name: c.pseudo })} />)}
          {data.groups.map((g) => <Row key={g.id} title={g.name} subtitle="Groupe" left={<Avatar name={g.name} photo={g.photo} />}
            onPress={() => open({ kind: 'group', id: g.id, name: g.name })} />)}
          {!data.contacts.length && !data.groups.length && <Muted>Ajoutez d’abord un contact.</Muted>}
        </>
      )}
      <Field label="Rechercher une conversation" value={query} onChangeText={setQuery} />
      {found.map((c) => (
        <Row key={c.id} title={c.name} left={<Avatar name={c.name} photo={c.photo} />}
          subtitle={`${c.lastMine ? 'Vous' : c.lastPseudo} · ${new Date(c.lastAt).toLocaleString('fr-FR')}${c.unread ? `\n● ${c.unread} non écouté(s)` : ''}`}
          onPress={() => open({ kind: c.kind, id: c.id, name: c.name })}>
          <IconButton icon="trash-outline" label={`Supprimer la conversation ${c.name}`} color={C.muted}
            onPress={() => confirm('Supprimer', `Supprimer votre conversation avec « ${c.name} » ? Les autres la gardent.`, () => run(async () => {
              await voice.deleteConversation(user.id, c);
              sweepVoices(await voice.filePaths());
              reload();
            }))} />
        </Row>
      ))}
      {!data.conversations.length && <Muted>Aucune conversation pour l’instant.</Muted>}
    </Screen>
  );
}
