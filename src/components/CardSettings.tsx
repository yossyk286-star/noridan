import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Text } from './JaText';
import { Empty } from './Empty';
import { Tap } from './Tap';
import { C, R, bodyFont } from '../theme';
import { CARDS, clearUsed, setMine, setMyMix, unblockCard, usedCount, type MyMix } from '../lib/game';

/** 改善06・07・08 設定の「お題と罰の札」：マイお題・マイ罰・混ぜ方・もう出さん札・出たお題の記録（Web版の vCardSettings と同じ中身） */
const show = (t: string) => t.replace(/\{P\}/g, '〈番の人〉').replace(/\{[XY]\}/g, '〈誰か〉');

function MyList({ kind, onChange }: { kind: 'odai' | 'batsu'; onChange: () => void }) {
  const list = kind === 'odai' ? CARDS.myOdai : CARDS.myBatsu;
  const [text, setText] = useState('');
  const add = () => {
    const t = text.trim().slice(0, 120);
    if (!t || list.length >= 200) return;
    if (!list.includes(t)) setMine(kind, [...list, t]);
    setText('');
    onChange();
  };
  return (
    <View style={s.box}>
      <Text style={s.h}>{kind === 'odai' ? 'マイお題' : 'マイ罰'}<Text style={s.count}>{`  ${list.length}枚`}</Text></Text>
      {list.length ? (
        list.map((t, k) => (
          <View key={k} style={s.li}>
            <Text style={s.liText}>{show(t)}</Text>
            <Tap style={s.del} onPress={() => { setMine(kind, list.filter((_, j) => j !== k)); onChange(); }} accessibilityLabel="消す">
              <Text style={s.delText}>×</Text>
            </Tap>
          </View>
        ))
      ) : (
        <Empty kind="first" title={kind === 'odai' ? 'まだ0枚。身内ネタを1つ書いてみよ' : 'まだ0枚。オリジナルの罰を1つ'} body={kind === 'odai' ? '例：部長のモノマネで乾杯の音頭' : '例：次の乾杯の音頭をとる'} />
      )}
      <View style={s.addRow}>
        <TextInput value={text} onChangeText={setText} maxLength={120} placeholder={kind === 'odai' ? 'お題を書く' : '罰を書く'} placeholderTextColor={C.muted} style={[s.input, bodyFont()]} onSubmitEditing={add} returnKeyType="done" />
        <Tap style={s.addBtn} onPress={add}><Text style={s.addText}>足す</Text></Tap>
      </View>
      <Tap style={s.xBtn} onPress={() => setText((t) => (t + '{X}').slice(0, 120))}>
        <Text style={s.xText}>＋〈誰か〉を入れる</Text>
        <Text style={s.xSub}>遊ぶ時にほかの人の名前に変わる</Text>
      </Tap>
    </View>
  );
}

export function CardSettings() {
  const [, setV] = useState(0);
  const bump = () => setV((v) => v + 1);
  const n = usedCount();
  const mix = (m: MyMix) => { setMyMix(m); bump(); };
  return (
    <View style={{ gap: 8 }}>
      <MyList kind="odai" onChange={bump} />
      <MyList kind="batsu" onChange={bump} />
      <View style={s.mixRow} accessibilityLabel="マイお題の混ぜ方">
        <Text style={s.mixLabel}>混ぜ方</Text>
        {([['some', 'ときどき'], ['more', '多め'], ['only', 'マイだけ']] as const).map(([v, t]) => (
          <Tap key={v} onPress={() => mix(v)} accessibilityState={{ selected: CARDS.myMix === v }} style={[s.mixBtn, CARDS.myMix === v && s.mixOn]}>
            <Text style={[s.mixText, CARDS.myMix === v && { color: C.ink }]}>{t}</Text>
          </Tap>
        ))}
      </View>
      <Text style={s.note}>マイお題はアホお題・すごろくに、マイ罰は罰ガチャに混ざる。このスマホの中だけに残って、外には送らへん</Text>
      <View style={s.box}>
        <Text style={s.h}>もう出さん札<Text style={s.count}>{`  ${CARDS.blocked.length}枚`}</Text></Text>
        {CARDS.blocked.length ? (
          CARDS.blocked.map((x) => (
            <View key={x.id} style={s.li}>
              <Text style={s.liText}>{x.t}</Text>
              <Tap style={s.back} onPress={() => { unblockCard(x.id); bump(); }}><Text style={s.backText}>戻す</Text></Tap>
            </View>
          ))
        ) : (
          <Text style={s.note}>ゲーム中の「⋯」から「この札はもう出さん」で外せる</Text>
        )}
      </View>
      <View style={s.box}>
        <Text style={s.h}>出たお題の記録<Text style={s.count}>{`  ${n}枚`}</Text></Text>
        <Text style={s.note}>まだ出てへんお題から先に出す。全部出たら最初から</Text>
        {n > 0 && (
          <Tap style={s.back} onPress={() => { clearUsed(); bump(); }}><Text style={s.backText}>記録を消す</Text></Tap>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: { gap: 8, padding: 12, borderRadius: R.md, borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)' },
  h: { color: C.paper, fontSize: 14, fontWeight: '900' },
  count: { color: C.muted, fontSize: 12, fontWeight: '800' },
  li: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, borderRadius: R.sm, backgroundColor: 'rgba(244,244,245,0.06)' },
  liText: { flex: 1, color: C.paper, fontSize: 14, lineHeight: 20, paddingVertical: 8 },
  del: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  delText: { color: C.paper, fontSize: 18, fontWeight: '900', opacity: 0.8 },
  back: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: R.sm, borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)' },
  backText: { color: C.paper, fontSize: 12, fontWeight: '900' },
  addRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: R.md, borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)', color: C.paper, fontSize: 16, backgroundColor: 'rgba(0,0,0,0.25)' },
  addBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: R.md, backgroundColor: C.yuru, justifyContent: 'center' },
  addText: { color: C.ink, fontSize: 14, fontWeight: '900' },
  xBtn: { alignSelf: 'flex-start', minHeight: 44, paddingVertical: 4, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(244,244,245,0.3)', justifyContent: 'center' },
  xText: { color: C.paper, fontSize: 12, fontWeight: '900' },
  xSub: { color: C.muted, fontSize: 12, fontWeight: '700' },
  note: { color: C.muted, fontSize: 12, fontWeight: '700', lineHeight: 19 },
  mixRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mixLabel: { color: C.muted, fontSize: 12, fontWeight: '800', paddingHorizontal: 4 },
  mixBtn: { flex: 1, paddingVertical: 8, borderRadius: R.md, borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)', alignItems: 'center' },
  mixOn: { backgroundColor: C.cream, borderColor: 'transparent' },
  mixText: { color: C.paper, fontSize: 14, fontWeight: '900' },
});
