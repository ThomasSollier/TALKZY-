import { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { Button, Muted, showError } from './components.tsx';
import { clock, VoiceBar } from './VoiceBar.tsx';
import type { Playback } from './usePlayback.ts';
import { MAX_VOICE_MS, MIN_VOICE_MS } from '../core/messages.ts';
import { C } from './theme.ts';

type Clip = { uri: string; durationMs: number };

/** Maintenir pour enregistrer, relâcher, réécouter, puis envoyer ou recommencer. */
export function Recorder({ playback, onSend }: { playback: Playback; onSend: (clip: Clip) => Promise<boolean> }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [clip, setClip] = useState<Clip | null>(null);
  const [sending, setSending] = useState(false);
  const held = useRef(false);
  const startedAt = useRef(0); // 0 = pas d'enregistrement en cours

  async function start() {
    if (startedAt.current) return;
    held.current = true;
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Micro', 'Autorisez le micro pour enregistrer un message vocal.',
          [{ text: 'Annuler', style: 'cancel' }, { text: 'Réglages', onPress: () => Linking.openSettings?.() }]);
        return;
      }
      playback.reset();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (!held.current) return; // relâché avant que le micro soit prêt
      recorder.record();
      startedAt.current = Date.now();
      setElapsed(0);
      setRecording(true);
    } catch (e) {
      console.error(e);
      Alert.alert('Micro', 'Impossible d’utiliser le micro. Vérifiez qu’il est autorisé pour TALKZY.');
    }
  }

  async function stop() {
    held.current = false;
    if (!startedAt.current) return;
    const durationMs = Math.min(Date.now() - startedAt.current, MAX_VOICE_MS);
    startedAt.current = 0;
    setRecording(false);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (durationMs < MIN_VOICE_MS || !recorder.uri) Alert.alert('TALKZY', 'Maintenez le bouton pendant que vous parlez.');
      else setClip({ uri: recorder.uri, durationMs });
    } catch (e) { showError(e); }
  }

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => {
      const ms = Date.now() - startedAt.current;
      setElapsed(ms);
      if (ms >= MAX_VOICE_MS) stop();
    }, 200);
    return () => clearInterval(timer);
  }, [recording]);

  const discard = () => { playback.reset(); setClip(null); };

  if (clip) return (
    <View style={{ gap: 8 }}>
      <Muted>Écoutez avant d’envoyer</Muted>
      <VoiceBar id="preview" uri={clip.uri} durationMs={clip.durationMs} playback={playback} />
      <Button title={sending ? 'Envoi…' : 'Envoyer'} disabled={sending} onPress={async () => {
        setSending(true);
        playback.reset();
        if (await onSend(clip)) setClip(null);
        setSending(false);
      }} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Button title="Réenregistrer" color={C.card} onPress={discard} /></View>
        <View style={{ flex: 1 }}><Button title="Supprimer" color={C.red} onPress={discard} /></View>
      </View>
    </View>
  );

  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <Pressable onPressIn={start} onPressOut={stop} accessibilityRole="button"
        accessibilityLabel={recording ? 'Arrêter l’enregistrement' : 'Maintenir pour enregistrer'}
        // Lecteurs d'écran : un appui démarre, un second arrête.
        onAccessibilityTap={() => (startedAt.current ? stop() : start())}
        style={{ width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center',
          backgroundColor: recording ? C.green : C.turquoise, borderWidth: recording ? 8 : 0, borderColor: C.line }}>
        <Ionicons name="mic" size={40} color={C.night} />
      </Pressable>
      <Text style={{ color: recording ? C.green : C.muted, fontWeight: '700' }}>
        {recording ? `Enregistrement ${clock(elapsed)}` : 'Maintenir pour enregistrer'}
      </Text>
    </View>
  );
}
