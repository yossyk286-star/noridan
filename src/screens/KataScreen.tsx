import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics, Vibration } from '../lib/vibe';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { HandWho, IntroCard, ModeCard, Note, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { Decks } from '../lib/game';
import { isClockPaused } from '../lib/useCountdown';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, T, colorOf, R } from '../theme';
import type { Level, Member, Night } from '../types';
import kata from '../data/katakana.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'hand' | 'play' | 'done' | 'lap' | 'batsu';
const WORDS = (kata as { list: string[] }).list;
const SEC = 60;
const mmss = (x: number) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;

/** 案34 カタカナ禁止：説明する人が60秒で、カタカナの言葉をカタカナを使わずに説明。1周して当ててもらえた数が一番少ない人が罰 */
export default function KataScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'kata');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [word, setWord] = useState('');
  const [left, setLeft] = useState(SEC);
  const [tick, setTick] = useState(0);
  const [log, setLog] = useState<{ w: string; ok: boolean }[]>([]);
  const [got, setGot] = useState<number[]>(() => members.map(() => 0));
  const [losers, setLosers] = useState<number[]>([]);
  const W = round > 0 ? (round - 1) % n : 0;
  const pick = () => setWord(deck.take('kata_words', WORDS));
  const newRound = (r: number) => { setRound(r); setLog([]); setPhase('hand'); };
  useEffect(() => { if (skipIntro) newRound(1); }, []);
  useEffect(() => {
    if (phase !== 'play' || left <= 0) return;
    const t = setTimeout(() => {
      if (isClockPaused()) { setTick((x) => x + 1); return; }
      setLeft(left - 1);
      if (left - 1 === 0) { play('buzzer'); Vibration.vibrate(80); setPhase('done'); }
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, left, tick]);
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);
  const mark = (ok: boolean) => {
    setLog((l) => [...l, { w: word, ok }]);
    if (ok) { setGot((g) => g.map((v, k) => (k === W ? v + 1 : v))); play('pinpon'); Haptics.selectionAsync().catch(() => {}); }
    else { play('buzzer'); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); }
    pick();
  };
  const endTurn = () => {
    if (round % n !== 0) { newRound(round + 1); return; }
    // 1周ごとに数え直す（got は周ごとにリセット）
    const min = Math.min(...got), max = Math.max(...got);
    setLosers(min === max ? [] : members.map((_, k) => k).filter((k) => got[k] === min));
    setPhase('lap');
    play(min === max ? 'fanfare' : 'buzzer');
  };
  const nextLap = () => { setGot(members.map(() => 0)); newRound(round + 1); };
  const hits = log.filter((x) => x.ok).length;

  const pal = STAGE[level];
  const fg = pal.cardFg;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = <IntroCard pal={pal} mode="kata" tag={`${n}人`} />;
      controls = <BigButton onBack={onQuit} pal={pal} label="1人目から" onPress={() => newRound(1)} />;
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${((round - 1) % n) + 1} / ${n}人目`}</Prog>
          <HandWho members={members} i={W} sub="が説明する" fg={fg} />
          <Note fg={fg}>{`${members[W].name}だけ画面を見て、ほかの人は当てる。\n60秒で何問当ててもらえるか`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[W].name}です。スタート`} onPress={() => { pick(); setLeft(SEC); setPhase('play'); play('flip'); }} />;
      break;
    case 'play':
      card = (
        <ModeCard pal={pal} center last10={left <= 10}>
          <Prog fg={fg}>{`説明する人：${members[W].name}（ほかの人は当てる）`}</Prog>
          <Text style={[s.lbl, { color: fg }]}>お題</Text>
          <Text style={[s.word, { color: fg }]} adjustsFontSizeToFit minimumFontScale={0.45} numberOfLines={[...word].length <= 10 ? 1 : 2}>{word}</Text>{/* 12/22 1つの言葉は1行に縮める（「マッチングアプ／リ」にならんように） */}
          <Text style={s.rule}>カタカナを言うたらアウト</Text>
          <Text style={[s.time, { color: left <= 10 ? '#e21d27' : fg }]}>{mmss(left)}</Text>
          <Note fg={fg}>{`当たったら「当たった」。カタカナを言うたら、聞いてた人が「言うた！」を押す\nいま ${hits}問`}</Note>
        </ModeCard>
      );
      controls = (
        <View style={s.row}>
          <View style={{ flex: 1 }}><BigButton pal={pal} label="当たった +1" onPress={() => mark(true)} /></View>
          <View style={{ flex: 1 }}><BigButton pal={pal} danger label="言うた！" onPress={() => mark(false)} /></View>
        </View>
      );
      break;
    case 'done':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`60秒おわり・${members[W].name}の結果`}</Prog>
          <Text style={[s.big, { color: fg }]}>{`${hits}問`}</Text>
          {log.map((x, k) => <Text key={k} style={[s.logLine, { color: fg, opacity: x.ok ? 1 : 0.75 }]}>{`${x.ok ? '○' : '×'} ${x.w}${x.ok ? '' : '（言うた）'}`}</Text>)}
          <Note fg={fg}>1周して一番少なかった人が罰</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={round % n === 0 ? '1周おわり・結果を見る' : `次は${members[round % n].name}`} onPress={endTurn} />;
      break;
    case 'lap':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>1周おわり</Prog>
          {members.map((m, i) => ({ m, i })).sort((a, b) => got[b.i] - got[a.i]).map(({ m, i }) => (
            <View key={i} style={[s.rank, { borderLeftColor: colorOf(i) }]}><Text style={[s.rankName, { color: fg }]}>{m.name}</Text><Text style={[s.rankName, { color: fg }]}>{`${got[i]}問`}</Text></View>
          ))}
          <Text style={[s.result, { color: losers.length ? '#e21d27' : T.ok }]}>{losers.length ? `一番少なかった ${losers.map((i) => members[i].name).join('・')} が罰` : '全員同じ！罰なし'}</Text>
        </ModeCard>
      );
      controls = losers.length
        ? <BigButton pal={pal} danger label="罰ガチャ" onPress={() => { P.draw(losers); setPhase('batsu'); }} />
        : <RoundEnd pal={pal} next="もう1周" onNext={nextLap} onEnd={() => finish()} />;
      break;
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！もう1周' : '受け入れてもう1周'} onNext={() => { P.apply(); nextLap(); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  return (
    <StageShell pal={pal} members={members} pen={P.pen} doer={phase === 'hand' || phase === 'play' || phase === 'done' ? W : -1} frame={phase === 'hand' || phase === 'play' || phase === 'done' ? colorOf(W) : C.muted}
      rules={HELP.kata.rules} meta={`カタカナ禁止・${LEVEL_LABEL[level]}・${round}人目`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls} />
  );
}

const s = StyleSheet.create({
  lbl: { fontWeight: '900', fontSize: 12, opacity: 0.7, marginTop: 8 },
  word: { fontFamily: F.display, fontSize: 40, marginVertical: 8, textAlign: 'center' },
  rule: { color: '#e21d27', fontWeight: '900', fontSize: 14, marginVertical: 4 },
  time: { fontFamily: F.display, fontSize: 32, marginVertical: 4 },
  row: { flexDirection: 'row', gap: 8 },
  big: { fontFamily: F.display, fontSize: 56, marginVertical: 8 },
  logLine: { fontWeight: '900', fontSize: 14 },
  rank: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch', paddingVertical: 8, paddingHorizontal: 12, borderLeftWidth: 4, marginBottom: 4, borderRadius: R.sm, backgroundColor: 'rgba(17,18,20,.06)' },
  rankName: { fontWeight: '900', fontSize: 16 },
  result: { fontWeight: '900', fontSize: 16, textAlign: 'center', marginTop: 8 },
});
