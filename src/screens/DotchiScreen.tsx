import { useEffect, useRef, useState } from 'react';
import { sealHit } from '../lib/tonight';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { Tap } from '../components/Tap';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { CountHint, HandWho, IntroCard, LevelBox, ModeCard, Note, Outline, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { isClockPaused } from '../lib/useCountdown';
import { Decks, dateOn } from '../lib/game';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, R, STAGE, T, colorOf } from '../theme';
import type { Level, Member, Night } from '../types';
import dotchi from '../data/dotchi.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'hand' | 'pick' | 'reveal' | 'talk' | 'safe' | 'batsu';
type Q = [string, string, string];
const QS = dotchi as unknown as Record<Level | 'date', Q[]>;
const TALK = 30;

/** 12/22 どっち派？：2択を1人ずつこっそり選ぶ。少ない方が罰。罰の前に30秒「なんでそっち？」を話して、説得できたら罰なし。2人の時は罰なし */
export default function DotchiScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'dotchi');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [q, setQ] = useState<Q>(['', '', '']);
  const [k, setK] = useState(0);
  const [ans, setAns] = useState<number[]>([]);
  const [left, setLeft] = useState(TALK);
  const [tick, setTick] = useState(0);
  const key = dateOn(members) ? 'date' : level;
  const start = round > 0 ? (round - 1) % n : 0;
  const W = (start + k) % n;
  const newRound = (r: number) => { setRound(r); setQ(deck.take('dotchi_' + key, QS[key] || QS.futsu, (x) => x[0])); setK(0); setAns(members.map(() => -1)); setPhase('hand'); };
  useEffect(() => { if (skipIntro) newRound(1); }, []);
  useEffect(() => {
    if (phase !== 'talk' || left <= 0) return;
    const t = setTimeout(() => {
      if (isClockPaused()) { setTick((x) => x + 1); return; }
      setLeft(left - 1);
      if (left - 1 === 0) { play('buzzer'); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); }
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, left, tick]);
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);
  const cnt = [0, 1].map((v) => ans.filter((x) => x === v).length);
  const lo = cnt[0] === cnt[1] || !cnt[0] || !cnt[1] ? [] : ans.map((x, i) => (x === (cnt[0] < cnt[1] ? 0 : 1) ? i : -1)).filter((i) => i >= 0);
  const pick = (v: number) => {
    const a = ans.map((x, i) => (i === W ? v : x));
    setAns(a);
    play('pop');
    Haptics.selectionAsync().catch(() => {});
    if (k + 1 >= n) { setPhase('reveal'); const c0 = a.filter((x) => x === 0).length; play(c0 * 2 === n || !c0 || c0 === n ? 'pinpon' : 'buzzer'); }
    else { setK(k + 1); setPhase('hand'); }
  };

  const pal = STAGE[level];
  const fg = pal.cardFg;
  const bars = (
    <View style={{ alignSelf: 'stretch', gap: 8 }}>
      {[0, 1].map((v) => {
        const isLo = lo.length > 0 && ans[lo[0]] === v;
        return (
          <View key={v} style={[s.bar, { backgroundColor: 'rgba(127,127,127,.12)', borderColor: isLo ? '#e21d27' : 'transparent' }]}>
            <View style={s.barHead}><Text style={[s.barLbl, { color: fg }]} numberOfLines={2}>{q[v + 1]}</Text><Text style={[s.barN, { color: isLo ? '#ff5a5a' : fg }]}>{`${cnt[v]}人`}</Text></View>
            <View style={[s.track, { backgroundColor: 'rgba(127,127,127,.2)' }]}><View style={[s.fill, { width: `${Math.round((cnt[v] / n) * 100)}%`, backgroundColor: fg }]} /></View>
            <Text style={[s.barWho, { color: fg }]}>{members.filter((_, i) => ans[i] === v).map((m) => m.name).join('・')}</Text>
          </View>
        );
      })}
    </View>
  );
  const decide = (
    <View style={s.row}>
      <View style={{ flex: 1 }}><BigButton pal={pal} label="説得された！" onPress={() => { setPhase('safe'); play('fanfare'); sealHit('dotchi'); }} /></View>
      <View style={{ flex: 1 }}><BigButton pal={pal} danger label="罰ガチャへ" onPress={() => { P.draw(lo); setPhase('batsu'); }} /></View>
    </View>
  );
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="dotchi" tag={`${n}人`}>
          <LevelBox pal={pal} text={key === 'date' ? '2人用のお題になる' : `地獄度は「${LEVEL_LABEL[level]}」：上げるほど恋愛・本音のお題が混ざる。夜でも下ネタはなし`} note={n === 2 ? '2人の時は罰なし。ちがったら「なんでそっち？」を話すだけ' : undefined} />
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="1問目へ" onPress={() => newRound(1)} />;
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`どっち派？・第${round}問　${k + 1}/${n}人目`}</Prog>
          <HandWho members={members} i={W} sub="の番" fg={fg} />
          <Note fg={fg}>{`スマホを${members[W].name}に渡して。\nほかの人は画面を見たらアカン`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[W].name}です。選ぶ`} onPress={() => setPhase('pick')} />;
      break;
    case 'pick':
      card = (
        <ModeCard pal={pal}>
          <Prog fg={fg}>{`どっち派？・第${round}問　${members[W].name}の番`}</Prog>
          <View style={{ flex: 1, justifyContent: 'center' }}><Text style={[s.q, { color: fg }]} adjustsFontSizeToFit numberOfLines={3}>{q[0]}</Text></View>
          <View style={s.row}>
            {[1, 2].map((v) => (
              <Tap key={v} style={[s.opt, { borderColor: fg }]} onPress={() => pick(v - 1)} accessibilityLabel={q[v]}>
                <Text style={[s.optText, { color: fg }]} adjustsFontSizeToFit minimumFontScale={0.5} numberOfLines={2}>{q[v]}</Text>
              </Tap>
            ))}
          </View>
          <Note fg={fg}>{`こっそり押してな。押したらすぐ次の人の画面になる\n${n === 2 ? '2人の時は罰なし' : '少ない方が罰。同じ数・全員同じならみんなセーフ'}`}</Note>
        </ModeCard>
      );
      controls = <CountHint pal={pal}>押したら次の人へ</CountHint>;
      break;
    case 'reveal':
      if (n === 2 || !lo.length) {
        card = (
          <ModeCard pal={pal} center>
            <Prog fg={fg}>どっち派？・結果</Prog>
            <Text style={[s.qs, { color: fg }]}>{q[0]}</Text>
            {bars}
            <Text style={[s.result, { color: T.ok }]}>{n === 2 ? (cnt[0] === 1 ? '分かれた！「なんでそっち？」を話してな' : '息ぴったり！') : cnt[0] === cnt[1] ? '同じ数！みんなセーフ' : '全員同じ！みんなセーフ'}</Text>
            {n === 2 && <Note fg={fg}>2人の時は罰なし</Note>}
          </ModeCard>
        );
        controls = <RoundEnd pal={pal} next="次のお題" onNext={() => newRound(round + 1)} onEnd={() => finish()} />;
      } else {
        card = (
          <ModeCard pal={pal} center bg="#1a0606" edge="#e21d27">
            <Prog fg="#f4f4f5">どっち派？・結果</Prog>
            <Text style={[s.qs, { color: '#f4f4f5' }]}>{q[0]}</Text>
            {bars}
            <Text style={[s.result, { color: '#ff7a7a' }]}>{`少ない方は ${lo.map((i) => members[i].name).join('・')}`}</Text>
            <Note fg="#f4f4f5">{`${lo.map((i) => members[i].name).join('・')}は、罰の前に「なんでそっち？」を${TALK}秒で話して。\n多い方の誰か1人でも説得されたら罰なし`}</Note>
            <Outline fg="#f4f4f5" label={`${TALK}秒はかる`} onPress={() => { setLeft(TALK); setPhase('talk'); }} />
          </ModeCard>
        );
        controls = decide;
      }
      break;
    case 'talk':
      card = (
        <ModeCard pal={pal} center last10={left > 0 && left <= 10}>
          <Prog fg={fg}>「なんでそっち？」</Prog>
          <Text style={[s.time, { color: left <= 10 ? '#e21d27' : fg }]}>{left ? `0:${String(left).padStart(2, '0')}` : '時間！'}</Text>
          <Note fg={fg}>{`${lo.map((i) => members[i].name).join('・')}がしゃべる番。\n多い方は黙って聞く`}</Note>
        </ModeCard>
      );
      controls = decide;
      break;
    case 'safe':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`どっち派？・第${round}問`}</Prog>
          <Text style={[s.time, { color: fg }]}>セーフ</Text>
          <Text style={[s.result, { color: T.ok }]}>説得成功！罰なし</Text>
        </ModeCard>
      );
      controls = <RoundEnd pal={pal} next="次のお題" onNext={() => newRound(round + 1)} onEnd={() => finish()} />;
      break;
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！次のお題' : '受け入れて次のお題'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  const who = phase === 'hand' || phase === 'pick' ? W : -1;
  return (
    <StageShell pal={pal} members={members} pen={P.pen} doer={who} frame={who >= 0 ? colorOf(who) : C.muted}
      rules={HELP.dotchi.rules} meta={`どっち派？・${LEVEL_LABEL[level]}・${round}問`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls} />
  );
}

const s = StyleSheet.create({
  q: { fontFamily: F.display, fontSize: 36, lineHeight: 46, textAlign: 'center' },
  qs: { fontWeight: '900', fontSize: 16, textAlign: 'center', marginVertical: 8 },
  row: { flexDirection: 'row', gap: 8 },
  opt: { flex: 1, minHeight: 96, borderWidth: 3, borderRadius: R.lg, alignItems: 'center', justifyContent: 'center', padding: 8 },
  optText: { fontFamily: F.display, fontSize: 24, textAlign: 'center' },
  bar: { borderRadius: R.md, padding: 8, borderWidth: 2, gap: 4 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  barLbl: { fontWeight: '900', fontSize: 15, flex: 1 },
  barN: { fontFamily: F.display, fontSize: 22 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5 },
  barWho: { fontSize: 12, opacity: 0.75 },
  result: { fontWeight: '900', fontSize: 16, textAlign: 'center', marginTop: 8 },
  time: { fontFamily: F.display, fontSize: 56, marginVertical: 12 },
});
