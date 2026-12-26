import { useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { setAudioModeAsync } from 'expo-audio';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, showError } from './components.tsx';
import { usePlayback } from './usePlayback.ts';
import { useApp } from './app-context.ts';
import { fileUri } from '../platform/files';
import { C } from './theme.ts';
import type { Incoming, Target } from '../core/types.ts';

/**
 * Annonce « qui parle et où » et fait entendre la voix, si l'on est Disponible.
 * En version locale, les messages sont détectés à la connexion et au retour dans l'application.
 * Avec le serveur (phase 4), l'arrivée d'une voix appellera la même vérification.
 */
export function IncomingBanner({ onOpen }: { onOpen: (target: Target) => void }) {
  const { user, voice } = useApp();
  const playback = usePlayback();
  const insets = useSafeAreaInsets();
  const [queue, setQueue] = useState<Incoming[]>([]);
  const current = queue[0];

  useEffect(() => {
    const check = () => voice.takeIncoming(user.id).then((found) => found.length && setQueue((q) => [...q, ...found])).catch(showError);
    check();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => sub.remove();
  }, [user.id]);

  useEffect(() => {
    if (!current) return;
    setAudioModeAsync({ allowsRecording: false }).then(() => playback.toggle(current.id, fileUri(current.path))).catch(showError);
  }, [current?.id]);

  // Fin de lecture : marquer comme écouté et passer au suivant.
  useEffect(() => {
    if (!current || playback.current !== current.id || !playback.finished) return;
    voice.markListened(user.id, current.id).catch(showError);
    setQueue((q) => q.slice(1));
  }, [playback.finished]);

  if (!current) return null;
  const where = current.target.kind === 'group' ? `dans « ${current.target.name} »` : 'en privé';
  const close = () => { playback.reset(); setQueue([]); };
  return (
    <View accessibilityLiveRegion="polite" style={{ paddingTop: insets.top + 8, paddingBottom: 8, paddingHorizontal: 12,
      backgroundColor: C.green, flexDirection: 'row', alignItems: 'center' }}>
      <Pressable style={{ flex: 1 }} accessibilityRole="button" onPress={() => { close(); onOpen(current.target); }}>
        <Text style={{ color: C.night, fontWeight: '800', fontSize: 16 }}>{current.pseudo} a parlé {where}</Text>
        <Text style={{ color: C.night }}>Toucher pour ouvrir{queue.length > 1 ? ` · ${queue.length - 1} autre(s)` : ''}</Text>
      </Pressable>
      <IconButton icon={playback.playing ? 'pause' : 'play'} label={playback.playing ? 'Pause' : 'Écouter'} color={C.night}
        onPress={() => playback.toggle(current.id, fileUri(current.path))} />
      <IconButton icon="close" label="Fermer" color={C.night} onPress={close} />
    </View>
  );
}
