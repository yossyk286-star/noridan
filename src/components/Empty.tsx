import type React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Text } from './JaText';
import { DrawCheck } from './Motion';
import { C, R } from '../theme';

/** next: 空の画面は4種類（first はじめて／done やり終えた／none 0件／err エラー）。Web版の vEmpty と同じ */
export type EmptyKind = 'first' | 'done' | 'none' | 'err';
const ERR = '#ff6b6b';
const OK = '#3ecf7a';
function Ic({ kind }: { kind: EmptyKind }) {
  if (kind === 'done') return <DrawCheck color={OK} size={32} />;
  const col = kind === 'err' ? ERR : 'rgba(244,244,245,0.7)';
  const p = { stroke: col, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={32} height={32} viewBox="0 0 24 24">
      {kind === 'first' && <Path d="M12 5v14M5 12h14" {...p} />}
      {kind === 'none' && <><Circle cx={11} cy={11} r={6} {...p} /><Path d="M20 20l-4.5-4.5" {...p} /></>}
      {kind === 'err' && <><Path d="M12 7v6M12 17h.01" {...p} /><Circle cx={12} cy={12} r={9} {...p} /></>}
    </Svg>
  );
}
export function Empty({ kind, title, body, children, compact }: { kind: EmptyKind; title: string; body?: string; children?: React.ReactNode; compact?: boolean }) {
  if (compact) {
    return (
      <View style={s.row} accessibilityRole="text">
        {kind === 'done' ? <DrawCheck color={OK} size={20} /> : <Ic kind={kind} />}
        <Text style={s.rowT}>{title}</Text>
      </View>
    );
  }
  return (
    <View style={[s.box, kind === 'first' && { borderStyle: 'dashed' }, kind === 'err' && { borderColor: 'rgba(255,107,107,0.5)' }]} accessibilityRole={kind === 'err' ? 'alert' : 'text'}>
      <View style={{ marginBottom: 8 }}><Ic kind={kind} /></View>
      <Text style={s.t}>{title}</Text>
      {body ? <Text style={s.b}>{body}</Text> : null}
      {children ? <View style={{ marginTop: 12 }}>{children}</View> : null}
    </View>
  );
}
const s = StyleSheet.create({
  box: { alignItems: 'center', gap: 4, paddingVertical: 20, paddingHorizontal: 16, borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)', borderRadius: R.lg },
  t: { color: C.paper, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  b: { color: 'rgba(244,244,245,0.66)', fontSize: 14, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  rowT: { color: C.paper, fontSize: 14, fontWeight: '700' },
});
