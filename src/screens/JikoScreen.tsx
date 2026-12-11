import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics, Vibration } from '../lib/vibe';
import { Tap } from '../components/Tap';
import { Icon } from '../components/Icon';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { HandWho, IntroCard, LevelBox, ModeCard, NameTiles, Note, Outline, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { Decks } from '../lib/game';
import { isClockPaused } from '../lib/useCountdown';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, T, alpha, colorOf, R } from '../theme';
import type { Level, Member, Night } from '../types';
import jiko from '../data/jiko.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'talk' | 'check' | 'who' | 'miss' | 'safe' | 'batsu';
const TOPICS = jiko as unknown as Record<Level, string[]>;
const SEC = 30;
const shuffle = <X,>(a: X[]) => a.map((x) => [Math.random(), x] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

/** 案13 自己紹介ルーレット：1人30秒、名前＋お題。2人目からは前の人の名前を呼んでから。最後に「この人はだれ？」で名前チェック */
export default function JikoScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'jiko');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [k, setK] = useState(0);
  const [topic, setTopic] = useState('');
  const [left, setLeft] = useState(SEC);
  const [tick, setTick] = useState(0);
  const [miss, setMiss] = useState<number[]>([]);
  const [ck, setCk] = useState<number[]>([]);
  const [ci, setCi] = useState(0);
  const [sel, setSel] = useState<number[]>([]);
  const s0 = round > 0 ? (round - 1) % n : 0;
  const order = members.map((_, j) => (s0 + j) % n);

  const pickTopic = () => setTopic(deck.take('jiko_' + level, TOPICS[level]));
  const newRound = (r: number) => {
    setRound(r);
    setK(0);
    setMiss([]);
    pickTopic();
    setLeft(SEC);
    setPhase('talk');
  };
  useEffect(() => {
    if (skipIntro) newRound(1);
  }, []);
  // 30秒の時計（メニューを開いてる間は止まる）。0で「時間！」の音だけ（罰はなし）
  useEffect(() => {
    if (phase !== 'talk' || left <= 0) return;
    const t = setTimeout(() => {
      if (isClockPaused()) { setTick((x) => x + 1); return; }
      const nx = left - 1;
      setLeft(nx);
      if (nx === 0) { play('buzzer'); Vibration.vibrate(60); }
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, left, k, tick]);
  const next = (missed = false) => {
    if (missed) { setMiss((m) => [...m, order[k]]); play('buzzer'); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); }
    if (k + 1 < n) { setK(k + 1); pickTopic(); setLeft(SEC); if (!missed) play('flip'); return; }
    setCk(shuffle(members.map((_, i) => i)));
    setCi(0);
    setPhase('check');
    play('fanfare');
  };
  const ckNext = (add: number[] = []) => {
    const m = [...miss, ...add];
    setMiss(m);
    setSel([]);
    if (ci + 1 < n) { setCi(ci + 1); setPhase('check'); return; }
    setPhase(m.length ? 'miss' : 'safe');
  };
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);
  const losers = [...new Set(miss)];

  const pal = STAGE[level];
  const short = useWindowDimensions().height < 720; // 案6 SE くらいの高さでは札の中身を詰める
  const fg = pal.cardFg;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="jiko" tag={`${n}人`}>
          <LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」：上げるほど踏み込んだお題になる`} />
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="1人目から" onPress={() => newRound(1)} />;
      break;
    case 'talk': {
      const v = order[k], prev = k ? order[k - 1] : -1;
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`自己紹介 ${k + 1} / ${n}`}</Prog>
          <HandWho members={members} i={v} sub="の番" fg={fg} compact={short} />
          <View style={[s.topic, short && { paddingVertical: 8, marginTop: 8 }]}>
            <Text style={s.topicSmall}>お題</Text>
            <Text style={[s.topicText, short && { fontSize: 20 }]} adjustsFontSizeToFit numberOfLines={3}>{topic}</Text>
          </View>
          {prev < 0 && (
            <Tap onPress={() => { pickTopic(); play('flip'); }} style={[s.swap, { borderColor: alpha(fg.length === 7 ? fg : '#f7f3ea', 0.3) }]}>
              <Icon name="flip" color={fg} size={18} />
              <Text style={[s.swapText, { color: fg }]}>お題を変える</Text>
            </Tap>
          )}
          <Text style={[s.time, short && { fontSize: 36, marginTop: 6 }, { color: left <= 5 ? T.dangerBright : fg }]}>{left > 0 ? left : '時間！'}</Text>
          <Note fg={fg}>{prev >= 0 ? `まず「${members[prev].name}の次の、〇〇です」と、前の人の名前を呼んでから` : '名前とお題について、30秒で話して'}</Note>
        </ModeCard>
      );
      controls = (
        <View style={{ gap: 8 }}>
          {prev >= 0 && <Outline fg={pal.fg} label={`${members[prev].name}の名前を呼べへんかった`} onPress={() => next(true)} />}
          <BigButton pal={pal} label={k + 1 < n ? `話し終わった。次は${members[order[k + 1]].name}` : '全員終わった。名前チェックへ'} onPress={() => next()} />
        </View>
      );
      break;
    }
    case 'check': {
      const v = ck[ci];
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`名前チェック ${ci + 1} / ${n}`}</Prog>
          <Text style={[s.lead, { color: fg }]}>{`「${members[v].name}」はだれ？`}</Text>
          <Text style={[s.go, { color: fg }]}>せーので指さして！</Text>
          <Note fg={fg}>{`${members[v].name}本人は、自分を指さす`}</Note>
        </ModeCard>
      );
      controls = (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Outline fg={pal.fg} label="間違えた人がいた" style={{ flex: 1 }} onPress={() => { setSel([]); setPhase('who'); }} />
          <View style={{ flex: 1 }}><BigButton pal={pal} label="全員あってた" onPress={() => { play('tick'); ckNext(); }} /></View>
        </View>
      );
      break;
    }
    case 'who':
      card = (
        <ModeCard pal={pal} center bg="#1a0606" edge="#e8202a">
          <Prog fg="#f7f3ea">{`「${members[ck[ci]].name}」を間違えたのは？`}</Prog>
          <NameTiles members={members} list={members.map((_, i) => i)} fg="#f7f3ea" onPress={(i) => setSel((x) => (x.includes(i) ? x.filter((y) => y !== i) : [...x, i]))} count={(i) => (sel.includes(i) ? '← 罰' : '')} />
          <Note fg="#f7f3ea">何人でも選べる</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} danger disabled={!sel.length} label={sel.length ? `${sel.length}人が罰` : '間違えた人を押して'} onPress={() => ckNext(sel)} />;
      break;
    case 'miss':
      card = (
        <ModeCard pal={pal} center bg="#1a0606" edge="#e8202a">
          <Prog fg="#f7f3ea">名前チェック おしまい</Prog>
          <Text style={[s.lead, { color: '#f7f3ea' }]}>名前を間違えた・呼べへんかった人</Text>
          <View style={s.chips}>
            {losers.map((i) => (
              <Text key={i} style={[s.chip, { backgroundColor: colorOf(i) }]}>{members[i].name}{miss.filter((x) => x === i).length > 1 ? ` ×${miss.filter((x) => x === i).length}` : ''}</Text>
            ))}
          </View>
        </ModeCard>
      );
      controls = <BigButton pal={pal} danger label="罰ガチャ" onPress={() => { P.draw(losers); setPhase('batsu'); }} />;
      break;
    case 'safe':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>名前チェック おしまい</Prog>
          <Text style={[s.big, { color: fg }]}>全員セーフ</Text>
          <Text style={[s.lead, { color: T.ok }]}>全員の名前、バッチリ覚えた！</Text>
        </ModeCard>
      );
      controls = <RoundEnd pal={pal} next="もう1回戦" onNext={() => newRound(round + 1)} onEnd={() => finish()} />;
      break;
    case 'batsu':
      card = (
        <DeckStack pal={pal} minHeight={0}>
          <GachaCard pal={pal} members={members} items={P.gacha} />
        </DeckStack>
      );
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！もう1回戦' : '受け入れてもう1回戦'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  return (
    <StageShell
      pal={pal} members={members} pen={P.pen} doer={phase === 'talk' ? order[k] : -1}
      frame={phase === 'talk' ? colorOf(order[k]) : phase === 'who' || phase === 'miss' ? '#ff2a2a' : C.muted}
      rules={HELP.jiko.rules} meta={`自己紹介ルーレット・${LEVEL_LABEL[level]}・${round}回戦`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls}
    />
  );
}

const s = StyleSheet.create({
  topic: { alignSelf: 'stretch', backgroundColor: '#4dd4ff', borderRadius: R.lg, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', marginTop: 12 },
  topicSmall: { fontSize: 13, fontWeight: '900', color: '#141210' },
  topicText: { fontFamily: F.display, fontSize: 26, color: '#141210', textAlign: 'center' },
  swap: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, marginTop: 12 },
  swapText: { fontWeight: '900', fontSize: 15 },
  time: { fontFamily: F.display, fontSize: 48, marginTop: 12, fontVariant: ['tabular-nums'] },
  lead: { fontWeight: '900', fontSize: 22, textAlign: 'center', marginTop: 8 },
  go: { fontFamily: F.display, fontSize: 30, marginVertical: 12, textAlign: 'center' },
  big: { fontFamily: F.display, fontSize: 52, marginVertical: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 12 },
  chip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, overflow: 'hidden', fontWeight: '900', fontSize: 16, color: C.ink },
});
