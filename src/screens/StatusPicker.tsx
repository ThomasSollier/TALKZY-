import { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Button, Card, Field, Muted } from '../ui/components.tsx';
import { C, STATUS } from '../ui/theme.ts';
import type { MyStatus, Status } from '../core/types.ts';

export function StatusPicker({ value, onChange, full }: { value: MyStatus; onChange: (s: MyStatus) => void; full?: boolean }) {
  const [message, setMessage] = useState(value.message);
  useEffect(() => setMessage(value.message), [value.message]);
  return (
    <Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(Object.keys(STATUS) as Status[]).map((k) => (
          <Pressable key={k} onPress={() => onChange({ ...value, status: k })} accessibilityRole="button"
            accessibilityState={{ selected: value.status === k }}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, borderWidth: 2,
              borderColor: STATUS[k].color, backgroundColor: value.status === k ? STATUS[k].color : 'transparent' }}>
            <Text style={{ color: value.status === k ? C.night : C.text, fontWeight: '700' }}>{STATUS[k].label}</Text>
          </Pressable>
        ))}
      </View>
      {full && (
        <>
          <Field label="Message de statut" value={message} onChangeText={setMessage} maxLength={80} autoCapitalize="sentences" />
          <Button title="Enregistrer le message" onPress={() => onChange({ ...value, message })} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Switch value={value.hidden} onValueChange={(hidden) => onChange({ ...value, hidden })} accessibilityLabel="Masquer mon statut" />
            <Muted>Masquer mon statut aux autres</Muted>
          </View>
        </>
      )}
    </Card>
  );
}
