import { useEffect, useReducer } from 'react';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './JaText';
import { Tap } from './Tap';
import { AIR, MC, PACK_NAME, PACK_SUB, RYUKO, SEAL, SEALS, TN, airAnswer, mcSay, setPack, setTonight } from '../lib/tonight';
import { needsPick } from '../lib/game';
import { play } from '../lib/sound';
import { R } from '../theme';
import type { Card } from '../types';

const TALK_RE = /話(して|せ|そう)|発表|語(れ|って)|言え|言うて|答え(ろ|て)|白状|教えて|暴露|告白|説明|エピソード|思い出/;

/** 札の下：空気を読む（「地獄をまぜる？」・ひと言）と、司会へのひと言 */
export function TonightLines({ card, fg, air }: { card: Card; fg: string; /** アホお題・すごろくの時だけ空気を読む */ air?: boolean }) {
  const [, re] = useReducer((x: number) => x + 1, 0);
  useEffect(() => { AIR.fns.add(re); return () => { AIR.fns.delete(re); }; }, []);
  const tpl = card.tpl || '';
  const bg = 'rgba(127,127,127,.12)';
  return (
    <>
      {air && TN.air && AIR.ask && (
        <View style={[s.box, { backgroundColor: bg }]}>
          <Text style={[s.b, { color: fg }]}>盛り上がってるな！地獄の札を半分まぜる？</Text>
          <Text style={[s.sm, { color: fg }]}>2回パスした人の番は上げへん</Text>
          <View style={s.row}>
            <Tap style={[s.btn, { borderColor: fg }]} onPress={() => { airAnswer(false); play('pop'); }}><Text style={[s.bt, { color: fg }]}>今のまま</Text></Tap>
            <Tap style={[s.btn, { borderColor: fg, backgroundColor: fg }]} onPress={() => { airAnswer(true); play('pop'); }}><Text style={[s.bt, { color: '#111214' }]}>まぜる</Text></Tap>
          </View>
        </View>
      )}
      {air && TN.air && !AIR.ask && !!AIR.note && <Text style={[s.note, { color: fg }]}>{AIR.note}</Text>}
      {!!MC.name && (
        <View style={[s.mc, { backgroundColor: bg }]}>
          <Text style={s.dot}>司</Text>
          <View style={{ flex: 1 }}>
            <Text style={[s.sm, { color: fg }]}>{`${MC.name}（司会）へ`}</Text>
            <Text style={[s.mcT, { color: fg }]}>{mcSay(tpl, { tendon: card.tendon, pick: needsPick(tpl), talk: TALK_RE.test(tpl), rule: card.ruleCard })}</Text>
          </View>
        </View>
      )}
    </>
  );
}

/** 結果発表の「新しいシール！」 */
export function SealNew() {
  const list = SEAL.fresh.map((id) => SEALS.find((x) => x[0] === id)).filter((x): x is [string, string, string] => !!x);
  if (!list.length) return null;
  return (
    <View style={{ alignItems: 'center', gap: 8, marginVertical: 12 }}>
      <Text style={s.h}>新しいシール！</Text>
      <View style={s.grid}>{list.map(([id, t, d]) => <Seal key={id} on title={t} sub={d} />)}</View>
    </View>
  );
}
export function Seal({ on, title, sub, k = 0 }: { on: boolean; title: string; sub: string; k?: number }) {
  return (
    <View style={[s.seal, on && s.sealOn, on && { backgroundColor: k % 2 ? '#8fe3ff' : '#ffd23f', transform: [{ rotate: k % 2 ? '2deg' : '-2deg' }] }]}>
      <Text style={[s.sealT, { color: on ? '#111214' : '#f4f4f5' }]}>{on ? title : '？？？'}</Text>
      <Text style={[s.sealS, { color: on ? '#111214' : '#f4f4f5' }]}>{sub}</Text>
    </View>
  );
}
/** 設定のシール帳 */
export function SealBook() {
  const n = SEALS.filter((x) => SEAL.got[x[0]]).length;
  return (
    <View style={{ gap: 8 }}>
      <Text style={[s.sm, { color: '#f4f4f5' }]}>{`シール ${n} / ${SEALS.length}枚。遊ぶと増える。このスマホの中だけ`}</Text>
      <View style={s.grid}>{SEALS.map(([id, t, d], k) => <Seal key={id} k={k} on={!!SEAL.got[id]} title={t} sub={d} />)}</View>
    </View>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: R.md, padding: 12, gap: 6 },
  b: { fontWeight: '900', fontSize: 15 },
  sm: { fontSize: 12, fontWeight: '700', opacity: 0.75 },
  row: { flexDirection: 'row', gap: 8 },
  btn: { flex: 1, minHeight: 44, borderWidth: 2, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
  bt: { fontWeight: '900', fontSize: 15 },
  note: { fontWeight: '900', fontSize: 12, opacity: 0.8 },
  mc: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', borderRadius: R.md, padding: 8 },
  dot: { width: 24, height: 24, borderRadius: 12, overflow: 'hidden', backgroundColor: '#ffd23f', color: '#111214', textAlign: 'center', lineHeight: 24, fontWeight: '900', fontSize: 13 },
  mcT: { fontSize: 14, fontWeight: '700' },
  h: { fontWeight: '900', fontSize: 18, color: '#f4f4f5' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  seal: { width: '47%', padding: 12, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(244,244,245,.35)', alignItems: 'center', gap: 2, opacity: 0.55 },
  sealOn: { opacity: 1, borderStyle: 'solid', borderWidth: 3, borderColor: '#111214' },
  sealT: { fontWeight: '900', fontSize: 15, textAlign: 'center' },
  sealS: { fontSize: 11, fontWeight: '700', textAlign: 'center', opacity: 0.8 },
});

type ToggleT = (p: { label: string; sub: string; on: boolean; onPress: () => void }) => React.JSX.Element;
const useTN = () => { const [, re] = useReducer((x: number) => x + 1, 0); useEffect(() => { TN.fns.add(re); return () => { TN.fns.delete(re); }; }, []); };
/** 設定：遊びのルールに足す2つ（天丼・空気を読む） */
export function TonightRules({ Toggle }: { Toggle: ToggleT }) {
  useTN();
  return (
    <>
      <Toggle label="天丼（さっきのネタがまた来る）" sub="投票で選ばれた人・王様の命令・罰を覚えといて、あとのお題でまた出す。その夜だけ" on={TN.tendon} onPress={() => setTonight('tendon', !TN.tendon)} />
      <Toggle label="空気を読む" sub="パスが続いたらお題をゆるく、盛り上がってたら「地獄をまぜる？」と聞く" on={TN.air} onPress={() => setTonight('air', !TN.air)} />
    </>
  );
}
/** 設定：お題と罰の札に足す4つ（平成パック3つ・流行語） */
export function TonightPacks({ Toggle }: { Toggle: ToggleT }) {
  useTN();
  return (
    <>
      {(Object.keys(PACK_NAME) as (keyof typeof PACK_NAME)[]).map((k) => (
        <Toggle key={k} label={`お題パック：${PACK_NAME[k]}`} sub={PACK_SUB[k]} on={TN.packs[k]} onPress={() => setPack(k, !TN.packs[k])} />
      ))}
      <Toggle label={`NGワードに${RYUKO.year}年の流行語`} sub={`NGワードに、${RYUKO.year}年の流行語をまぜる。言葉の下にひと言説明つき`} on={TN.ryuko} onPress={() => setTonight('ryuko', !TN.ryuko)} />
    </>
  );
}
