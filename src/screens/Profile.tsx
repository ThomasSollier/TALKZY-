import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import QRCode from 'react-native-qrcode-svg';
import { Avatar, Button, confirm, Field, Muted, Row, Screen, Section, Title, useAction, useLoad } from '../ui/components.tsx';
import { StatusPicker } from './StatusPicker.tsx';
import { useApp } from '../ui/app-context.ts';
import { pickPhoto } from '../platform/services';
import { C } from '../ui/theme.ts';

export function ProfileScreen() {
  const { user, auth, social, logout } = useApp();
  const nav = useNavigation<any>();
  const [, run] = useAction();
  const [data, reload] = useLoad(async () => ({ status: await auth.getStatus(user.id), groups: await social.groups(user.id) }));
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Avatar name={user.pseudo} photo={user.photo} size={104} />
        <Title>{user.pseudo}</Title>
        {!!user.fullName && <Muted>{user.fullName}</Muted>}
        {!!user.description && <Muted>{user.description}</Muted>}
        <Text selectable style={{ color: C.gray, fontSize: 12 }}>ID : {user.id}</Text>
        <View style={{ backgroundColor: '#fff', padding: 12, borderRadius: 16 }} accessibilityLabel="Mon QR code">
          <QRCode value={`talkzy://user/${user.id}`} size={160} />
        </View>
      </View>
      <Button title="Modifier mon profil" onPress={() => nav.navigate('EditProfile')} />
      <Section>Mon statut</Section>
      {data && <StatusPicker full value={data.status} onChange={(s) => run(async () => { await auth.setStatus(user.id, s); reload(); })} />}
      <Section>Mes groupes</Section>
      {data?.groups.map((g) => <Row key={g.id} title={g.name} onPress={() => nav.navigate('Group', { groupId: g.id })} />)}
      {!data?.groups.length && <Muted>Aucun groupe.</Muted>}
      <Section>Paramètres</Section>
      <Button title="Changer mon mot de passe" color={C.card} onPress={() => nav.navigate('Password')} />
      <Button title="Se déconnecter" color={C.card} onPress={() => confirm('Déconnexion', 'Vous déconnecter ?', () => run(logout))} />
      <Button title="Supprimer mon compte" color={C.red} onPress={() => nav.navigate('DeleteAccount')} />
    </Screen>
  );
}

export function EditProfileScreen() {
  const { user, auth, setUser } = useApp();
  const nav = useNavigation();
  const [p, setP] = useState({ pseudo: user.pseudo, fullName: user.fullName, description: user.description, photo: user.photo });
  const [busy, run] = useAction();
  return (
    <Screen>
      <Pressable accessibilityRole="button" accessibilityLabel="Changer ma photo" style={{ alignSelf: 'center', alignItems: 'center', gap: 6 }}
        onPress={() => run(async () => { const photo = await pickPhoto(); if (photo) setP((x) => ({ ...x, photo })); })}>
        <Avatar name={p.pseudo || '?'} photo={p.photo} size={104} />
        <Muted>Changer la photo</Muted>
      </Pressable>
      <Field label="Pseudo" value={p.pseudo} onChangeText={(pseudo) => setP({ ...p, pseudo })} />
      <Field label="Nom" value={p.fullName} onChangeText={(fullName) => setP({ ...p, fullName })} autoCapitalize="words" />
      <Field label="Description" value={p.description} onChangeText={(description) => setP({ ...p, description })} multiline autoCapitalize="sentences" />
      <Button title="Enregistrer" disabled={busy} onPress={() => run(async () => { setUser(await auth.updateProfile(user.id, p)); nav.goBack(); })} />
    </Screen>
  );
}

export function PasswordScreen() {
  const { user, auth } = useApp();
  const nav = useNavigation();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [busy, run] = useAction();
  return (
    <Screen>
      <Field label="Mot de passe actuel" secureTextEntry value={f.current} onChangeText={(current) => setF({ ...f, current })} />
      <Field label="Nouveau mot de passe" secureTextEntry value={f.next} onChangeText={(next) => setF({ ...f, next })} />
      <Field label="Confirmation" secureTextEntry value={f.confirm} onChangeText={(c) => setF({ ...f, confirm: c })} />
      <Button title="Modifier" disabled={busy} onPress={() => run(async () => { await auth.changePassword(user.id, f.current, f.next, f.confirm); nav.goBack(); })} />
    </Screen>
  );
}

export function DeleteAccountScreen() {
  const { user, auth, logout } = useApp();
  const [password, setPassword] = useState('');
  const [busy, run] = useAction();
  return (
    <Screen>
      <Muted>Votre compte, vos contacts et vos données seront définitivement effacés de cet appareil.</Muted>
      <Field label="Mot de passe" secureTextEntry value={password} onChangeText={setPassword} />
      <Button title="Supprimer définitivement" color={C.red} disabled={busy || !password}
        onPress={() => confirm('Supprimer le compte', 'Cette action est irréversible.', () => run(async () => { await auth.deleteAccount(user.id, password); await logout(); }))} />
    </Screen>
  );
}
