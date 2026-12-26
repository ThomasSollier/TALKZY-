import { useState } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Avatar, Button, confirm, Field, IconButton, Muted, Row, Screen, Section, useAction, useLoad } from '../ui/components.tsx';
import { useApp } from '../ui/app-context.ts';
import { C, STATUS } from '../ui/theme.ts';
import type { Contact } from '../core/types.ts';

export function ContactsScreen() {
  const { user, social } = useApp();
  const nav = useNavigation<any>();
  const [query, setQuery] = useState('');
  const [, run] = useAction();
  const [data, reload] = useLoad(async () => ({
    contacts: await social.contacts(user.id), received: await social.received(user.id),
    sent: await social.sent(user.id), blocked: await social.blocked(user.id),
  }));
  const act = (fn: () => Promise<unknown>) => run(async () => { await fn(); reload(); });
  if (!data) return <Screen><Muted>Chargement…</Muted></Screen>;
  const found = data.contacts.filter((c) => c.pseudo.toLowerCase().includes(query.trim().toLowerCase()));

  const manage = (c: Contact) => Alert.alert(c.pseudo, undefined, [
    { text: 'Supprimer', onPress: () => confirm('Supprimer', `Retirer ${c.pseudo} de vos contacts ?`, () => act(() => social.remove(user.id, c.id))) },
    { text: 'Bloquer', style: 'destructive', onPress: () => confirm('Bloquer', `Bloquer ${c.pseudo} ?`, () => act(() => social.block(user.id, c.id))) },
    { text: 'Annuler', style: 'cancel' },
  ]);
  const line = (c: Contact) => (
    <Row key={c.id} title={c.pseudo} subtitle={c.statusMessage || (c.status ? STATUS[c.status].label : 'Statut masqué')}
      left={<Avatar name={c.pseudo} photo={c.photo} status={c.status} />}>
      <IconButton icon={c.favorite ? 'star' : 'star-outline'} label={c.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
        color={C.orange} onPress={() => act(() => social.setFavorite(user.id, c.id, !c.favorite))} />
      <IconButton icon="radio" label={`Parler à ${c.pseudo}`} color={C.green}
        onPress={() => nav.navigate('Talk', { target: { kind: 'contact', id: c.id, name: c.pseudo } })} />
      <IconButton icon="mic" label={`Message vocal à ${c.pseudo}`}
        onPress={() => nav.navigate('Thread', { target: { kind: 'contact', id: c.id, name: c.pseudo } })} />
      <IconButton icon="ellipsis-vertical" label="Plus d’options" color={C.muted} onPress={() => manage(c)} />
    </Row>
  );

  return (
    <Screen>
      <Button title="Ajouter un contact" onPress={() => nav.navigate('AddContact')} />
      <Field label="Rechercher un contact" value={query} onChangeText={setQuery} />
      {data.received.length > 0 && <Section>Invitations reçues</Section>}
      {data.received.map((p) => (
        <Row key={p.id} title={p.pseudo} left={<Avatar name={p.pseudo} photo={p.photo} />}>
          <IconButton icon="checkmark-circle" label="Accepter" color={C.green} onPress={() => act(() => social.accept(user.id, p.id))} />
          <IconButton icon="close-circle" label="Refuser" color={C.red} onPress={() => act(() => social.decline(user.id, p.id))} />
        </Row>
      ))}
      <Section>Favoris</Section>
      {found.filter((c) => c.favorite).map(line)}
      {!found.some((c) => c.favorite) && <Muted>Aucun favori.</Muted>}
      <Section>Autres contacts</Section>
      {found.filter((c) => !c.favorite).map(line)}
      {!data.contacts.length && <Muted>Pas encore de contact.</Muted>}
      {data.sent.length > 0 && <Section>Invitations envoyées</Section>}
      {data.sent.map((p) => (
        <Row key={p.id} title={p.pseudo} left={<Avatar name={p.pseudo} photo={p.photo} />}>
          <IconButton icon="close" label="Annuler l’invitation" color={C.muted} onPress={() => act(() => social.decline(user.id, p.id))} />
        </Row>
      ))}
      {data.blocked.length > 0 && <Section>Bloqués</Section>}
      {data.blocked.map((p) => (
        <Row key={p.id} title={p.pseudo}>
          <IconButton icon="lock-open" label="Débloquer" onPress={() => act(() => social.unblock(user.id, p.id))} />
        </Row>
      ))}
    </Screen>
  );
}
