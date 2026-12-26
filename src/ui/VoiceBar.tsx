import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C } from './theme.ts';
import type { Playback } from './usePlayback.ts';

export const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** Bouton lecture/pause, barre de progression et durée. */
export function VoiceBar({ id, uri, durationMs, playback, onPlay }: { id: string; uri: string; durationMs: number; playback: Playback; onPlay?: () => void }) {
  const active = playback.current === id;
  const done = active && playback.finished;
  const ratio = !active ? 0 : done ? 1 : Math.min(1, (playback.position * 1000) / durationMs);
  const playing = active && playback.playing;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Écouter'}
        onPress={() => { playback.toggle(id, uri); if (!playing) onPlay?.(); }}
        style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.turquoise, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={playing ? 'pause' : 'play'} size={22} color={C.night} />
      </Pressable>
      <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' }}>
        <View style={{ width: `${ratio * 100}%`, height: 6, backgroundColor: C.green }} />
      </View>
      <Text style={{ color: C.muted, fontVariant: ['tabular-nums'] }}>{clock(durationMs)}</Text>
    </View>
  );
}
