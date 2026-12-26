import { useCallback, useState, type ReactNode } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { AppError, type Status } from '../core/types.ts';
import { C, STATUS } from './theme.ts';
import { fileUri } from '../platform/files';

export type IconName = keyof typeof Ionicons.glyphMap;

export function showError(e: unknown) {
  if (!(e instanceof AppError)) console.error(e);
  Alert.alert('TALKZY', e instanceof AppError ? e.message : 'Une erreur inattendue est survenue.');
}
export function confirm(title: string, message: string, action: () => void) {
  Alert.alert(title, message, [{ text: 'Annuler', style: 'cancel' }, { text: 'Confirmer', style: 'destructive', onPress: action }]);
}
/** Exécute une action en bloquant le double appui. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e) { showError(e); } finally { setBusy(false); }
  };
  return [busy, run] as const;
}
/** Recharge les données à chaque retour sur l'écran. */
export function useLoad<T>(load: () => Promise<T>, key = '') {
  const [data, setData] = useState<T | null>(null);
  const [version, setVersion] = useState(0);
  useFocusEffect(useCallback(() => {
    let alive = true;
    load().then((d) => alive && setData(d)).catch(showError);
    return () => { alive = false; };
  }, [version, key]));
  return [data, () => setVersion((v) => v + 1)] as const;
}

export const Screen = ({ children }: { children: ReactNode }) => (
  <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled"
    automaticallyAdjustKeyboardInsets>{children}</ScrollView>
);
export const Title = ({ children }: { children: ReactNode }) => <Text style={s.title} accessibilityRole="header">{children}</Text>;
export const Section = ({ children }: { children: ReactNode }) => <Text style={s.section} accessibilityRole="header">{children}</Text>;
export const Muted = ({ children }: { children: ReactNode }) => <Text style={s.muted}>{children}</Text>;
export const Card = ({ children }: { children: ReactNode }) => <View style={s.card}>{children}</View>;

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Muted>{label}</Muted>
      <TextInput style={s.input} placeholderTextColor={C.gray} accessibilityLabel={label} autoCapitalize="none" {...props} />
    </View>
  );
}
export function Button({ title, onPress, color = C.turquoise, disabled }: { title: string; onPress: () => void; color?: string; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [s.button, { backgroundColor: color, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }]}>
      <Text style={[s.buttonText, (color === C.red || color === C.card) && { color: C.text }]}>{title}</Text>
    </Pressable>
  );
}
export function IconButton({ icon, label, onPress, color = C.turquoise }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={s.iconButton}>
      <Ionicons name={icon} size={22} color={color} />
    </Pressable>
  );
}
export function Avatar({ name, photo, size = 48, status }: { name: string; photo: string | null; size?: number; status?: Status | null }) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View accessibilityLabel={status ? `${name}, ${STATUS[status].label}` : name}>
      {photo ? <Image source={{ uri: fileUri(photo) }} style={round} />
        : <View style={[round, s.initial]}><Text style={{ color: C.turquoise, fontSize: size * 0.4, fontWeight: '700' }}>{name.slice(0, 1).toUpperCase()}</Text></View>}
      {status && <View style={[s.dot, { backgroundColor: STATUS[status].color }]} />}
    </View>
  );
}
export function Row({ title, subtitle, left, children, onPress }: { title: string; subtitle?: string; left?: ReactNode; children?: ReactNode; onPress?: () => void }) {
  const text = (
    <>
      {left}
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle} numberOfLines={1}>{title}</Text>
        {!!subtitle && <Text style={s.muted} numberOfLines={2}>{subtitle}</Text>}
      </View>
    </>
  );
  return (
    <View style={s.row}>
      {onPress ? <Pressable onPress={onPress} style={s.rowMain} accessibilityRole="button">{text}</Pressable> : <View style={s.rowMain}>{text}</View>}
      {children}
    </View>
  );
}
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.night },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  title: { color: C.text, fontSize: 26, fontWeight: '800' },
  section: { color: C.turquoise, fontSize: 16, fontWeight: '700', marginTop: 8 },
  muted: { color: C.muted, fontSize: 14 },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 14, gap: 10 },
  input: { backgroundColor: C.card, color: C.text, borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, minHeight: 48, fontSize: 16 },
  button: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { color: C.night, fontWeight: '800', fontSize: 16 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  initial: { backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', right: 0, bottom: 0, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: C.night },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 18, padding: 10, gap: 4 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  rowTitle: { color: C.text, fontSize: 16, fontWeight: '700' },
});
