import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, Card, IconButton, Muted, s, showError, useLoad } from '../ui/components.tsx';
import { Recorder } from '../ui/Recorder.tsx';
import { VoiceBar } from '../ui/VoiceBar.tsx';
import { usePlayback } from '../ui/usePlayback.ts';
import { useApp, type Routes } from '../ui/app-context.ts';
import { fileUri, storeVoice } from '../platform/files';
import { C } from '../ui/theme.ts';
import type { VoiceMessage } from '../core/types.ts';

export function ThreadScreen() {
  const { target } = useRoute<RouteProp<Routes, 'Thread'>>().params;
  const { user, voice } = useApp();
  const playback = usePlayback();
  const [replyTo, setReplyTo] = useState<VoiceMessage | null>(null);
  const [messages, reload] = useLoad(() => voice.thread(user.id, target), target.id);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const count = useRef(0);
  useFocusEffect(useCallback(() => () => { playback.pause(); }, []));

  const statusOf = (m: VoiceMessage) => {
    if (m.senderId !== user.id) return m.listened ? 'Écouté' : '● Non écouté';
    if (target.kind === 'group') return `Écouté par ${m.heardBy}/${m.recipients}`;
    return m.heardBy ? 'Écouté' : 'Envoyé';
  };

  return (
    <SafeAreaView edges={['bottom']} style={s.screen}>
      <ScrollView ref={list} contentContainerStyle={s.content}
        onContentSizeChange={() => { // défile seulement quand un message s'ajoute
          if ((messages?.length ?? 0) > count.current) list.current?.scrollToEnd({ animated: count.current > 0 });
          count.current = messages?.length ?? 0;
        }}>
        {messages && !messages.length && <Muted>Aucun message. Maintenez le micro pour envoyer le premier.</Muted>}
        {messages?.map((m) => (
          <Card key={m.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar name={m.pseudo} photo={m.photo} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{m.senderId === user.id ? 'Vous' : m.pseudo}</Text>
                <Muted>{new Date(m.createdAt).toLocaleString('fr-FR')}</Muted>
              </View>
              <IconButton icon="arrow-undo" label={`Répondre à ${m.pseudo}`} onPress={() => setReplyTo(m)} />
            </View>
            {!!m.replyTo && <Muted>En réponse à {m.replyTo}</Muted>}
            <VoiceBar id={m.id} uri={fileUri(m.path)} durationMs={m.durationMs} playback={playback}
              onPlay={() => { if (!m.listened) voice.markListened(user.id, m.id).then(reload).catch(showError); }} />
            <Muted>{statusOf(m)}</Muted>
          </Card>
        ))}
      </ScrollView>
      <View style={{ padding: 12, gap: 10, borderTopWidth: 1, borderColor: C.line }}>
        {replyTo && (
          <Pressable onPress={() => setReplyTo(null)} accessibilityRole="button" accessibilityLabel="Annuler la réponse">
            <Muted>Réponse à {replyTo.pseudo} · toucher pour annuler</Muted>
          </Pressable>
        )}
        <Recorder playback={playback} onSend={async (clip) => {
          try {
            const path = await storeVoice(clip.uri);
            await voice.send(user.id, target, { path, durationMs: clip.durationMs }, replyTo?.id ?? null);
            setReplyTo(null);
            reload();
            return true;
          } catch (e) { showError(e); return false; }
        }} />
      </View>
    </SafeAreaView>
  );
}
