import { useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Field, Muted, Screen, Title, useAction } from '../ui/components.tsx';
import { Logo } from '../ui/Logo.tsx';
import { C } from '../ui/theme.ts';
import type { Services } from '../platform/services';
import type { User } from '../core/types.ts';

const TERMS = 'Version de test locale. Vos données restent sur cet appareil et ne sont pas synchronisées. ' +
  'Vous vous engagez à ne pas utiliser TALKZY pour harceler ou nuire. TALKZY ne remplace pas les services d’urgence. ' +
  'Ces conditions sont provisoires et doivent être rédigées par un professionnel avant toute publication.';

export function AuthScreen({ services, onSignedIn }: { services: Services; onSignedIn: (u: User) => void }) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [f, setF] = useState({ pseudo: '', email: '', password: '', confirm: '', code: '' });
  const [accept, setAccept] = useState(false);
  const [recovery, setRecovery] = useState<{ code: string; then: () => void } | null>(null);
  const [busy, run] = useAction();
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const go = (m: typeof mode) => { setMode(m); setF((x) => ({ ...x, password: '', confirm: '', code: '' })); };

  const submit = () => run(async () => {
    if (mode === 'login') onSignedIn(await services.auth.login(f.email, f.password));
    else if (mode === 'register') {
      const { user, recoveryCode } = await services.auth.register({ ...f, acceptTerms: accept });
      setRecovery({ code: recoveryCode, then: () => onSignedIn(user) });
    } else {
      const code = await services.auth.resetPassword(f.email, f.code, f.password, f.confirm);
      setRecovery({ code, then: () => { setRecovery(null); go('login'); } });
    }
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.night }}>
      <Screen>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Logo />
          <Title>TALKZY</Title>
          <Muted>Ta voix. Tes amis. En direct.</Muted>
        </View>
        {recovery ? (
          <Card>
            <Title>Code de secours</Title>
            <Muted>Notez-le maintenant : il ne sera plus affiché. Il permet de changer un mot de passe oublié.</Muted>
            <Text selectable style={{ color: C.turquoise, fontSize: 22, fontWeight: '800', textAlign: 'center' }}>{recovery.code}</Text>
            <Button title="Je l’ai noté" onPress={recovery.then} />
          </Card>
        ) : (
          <>
            <Title>{mode === 'login' ? 'Connexion' : mode === 'register' ? 'Inscription' : 'Mot de passe oublié'}</Title>
            {mode === 'register' && <Field label="Pseudo" value={f.pseudo} onChangeText={set('pseudo')} />}
            <Field label="Adresse e-mail" value={f.email} onChangeText={set('email')} keyboardType="email-address" />
            {mode === 'forgot' && <Field label="Code de secours" value={f.code} onChangeText={set('code')} autoCapitalize="characters" />}
            <Field label={mode === 'forgot' ? 'Nouveau mot de passe' : 'Mot de passe'} value={f.password} onChangeText={set('password')} secureTextEntry />
            {mode !== 'login' && <Field label="Confirmation du mot de passe" value={f.confirm} onChangeText={set('confirm')} secureTextEntry />}
            {mode === 'register' && (
              <Card>
                <Button title="Lire les conditions d’utilisation" color={C.card} onPress={() => Alert.alert('Conditions', TERMS)} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Switch value={accept} onValueChange={setAccept} accessibilityLabel="Accepter les conditions" />
                  <Muted>J’accepte les conditions d’utilisation</Muted>
                </View>
              </Card>
            )}
            <Button disabled={busy} onPress={submit}
              title={busy ? 'Un instant…' : mode === 'login' ? 'Se connecter' : mode === 'register' ? 'Créer mon compte' : 'Réinitialiser'} />
            {mode === 'login' ? (
              <>
                <Button title="Créer un compte" color={C.card} onPress={() => go('register')} />
                <Button title="Mot de passe oublié ?" color={C.card} onPress={() => go('forgot')} />
              </>
            ) : <Button title="Retour à la connexion" color={C.card} onPress={() => go('login')} />}
          </>
        )}
      </Screen>
    </SafeAreaView>
  );
}
