import { useRef, useState } from 'react';
import { Alert, Linking, Platform, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useNavigation } from '@react-navigation/native';
import { Button, Field, Muted, Screen, Section, useAction } from '../ui/components.tsx';
import { useApp } from '../ui/app-context.ts';
import { C } from '../ui/theme.ts';

export function AddContactScreen() {
  const { user, social } = useApp();
  const nav = useNavigation();
  const [pseudo, setPseudo] = useState('');
  const [scanning, setScanning] = useState(false);
  const [permission, ask] = useCameraPermissions();
  const [busy, run] = useAction();
  const handled = useRef(false);
  const done = () => { Alert.alert('TALKZY', 'Invitation envoyée ou acceptée.'); nav.goBack(); };

  const scan = () => run(async () => {
    if (Platform.OS === 'web') return Alert.alert('QR code', 'Le scan n’est pas encore disponible dans la version web. Ajoutez la personne par son pseudo.');
    const p = permission?.granted ? permission : await ask();
    if (p.granted) { handled.current = false; setScanning(true); }
    else Alert.alert('Appareil photo', 'Autorisez l’appareil photo pour scanner un QR code.',
      [{ text: 'Annuler', style: 'cancel' }, { text: 'Réglages', onPress: () => Linking.openSettings() }]);
  });

  return (
    <Screen>
      <Section>Ajouter par pseudo</Section>
      <Field label="Pseudo exact" value={pseudo} onChangeText={setPseudo} />
      <Button title="Envoyer l’invitation" disabled={busy || !pseudo.trim()}
        onPress={() => run(async () => { await social.inviteByPseudo(user.id, pseudo); done(); })} />
      <Section>Ajouter par QR code</Section>
      {scanning ? (
        <View style={{ gap: 10 }}>
          <CameraView style={{ height: 300, borderRadius: 20, overflow: 'hidden' }} barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => {
              if (handled.current) return;
              handled.current = true;
              setScanning(false);
              run(async () => { await social.inviteByQr(user.id, data); done(); });
            }} />
          <Button title="Arrêter le scan" color={C.card} onPress={() => setScanning(false)} />
        </View>
      ) : <Button title="Scanner un QR code" onPress={scan} />}
      <Muted>Version locale : seuls les comptes créés sur ce téléphone peuvent être trouvés. L’invitation à distance demandera le serveur (phase 6).</Muted>
    </Screen>
  );
}
