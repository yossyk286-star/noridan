import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { IntroCard, LevelBox, ModeCard, NameTiles, Note, Outline, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { Decks } from '../lib/game';
import { isClockPaused } from '../lib/useCountdown';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, T, colorOf } from '../theme';
import type { Level, Member, Night } from '../types';
import ogiri from '../data/ogiri.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'q' | 'pick' | 'lapSafe' | 'lapLose' | 'batsu';
const QS = ogiri as unknown as Record<Level, string[]>;
const SEC = 60;
const mmss = (x: number) => (x ? `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}` : '時間！');

/** 案33 大喜利：読む人がお題を読む。思いついた人から口で答えて、読む人が一番おもろかった人に★。1周して★0の人が罰 */
export default function OgiriScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'ogiri');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [q, setQ] = useState('');
  const [left, setLeft] = useState(SEC);
  const [tick, setTick] = useState(0);
  const [stars, setStars] = useState<number[]>(() => members.map(() => 0));
  const [lap, setLap] = useState<number[]>(() => members.map(() => 0));
  const [losers, setLosers] = useState<number[]>([]);
  const R0 = round > 0 ? (round - 1) % n : 0;
  const pickQ = () => setQ(deck.take('ogiri_' + level, QS[level]));
  const newRound = (r: number) => { setRound(r); pickQ(); setLeft(SEC); setPhase('q'); };
  useEffect(() => { if (skipIntro) newRound(1); }, []);
  useEffect(() => {
    if (phase !== 'q' || left <= 0) return;
    const t = setTimeout(() => {
      if (isClockPaused()) { setTick((x) => x + 1); return; }
      setLeft(left - 1);
      if (left - 1 === 0) play('buzzer');
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, left, tick]);
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);
  const choose = (i: number) => {
    setStars((x) => x.map((v, k) => (k === i ? v + 1 : v)));
    const l = lap.map((v, k) => (k === i ? v + 1 : v));
    play('pop');
    if (round % n !== 0) { setLap(l); newRound(round + 1); return; }
    const lo = members.map((_, k) => k).filter((k) => l[k] === 0);
    setLap(members.map(() => 0));
    setLosers(lo);
    setPhase(lo.length ? 'lapLose' : 'lapSafe');
    play(lo.length ? 'buzzer' : 'fanfare');
  };

  const pal = STAGE[level];
  const fg = pal.cardFg;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = <IntroCard pal={pal} mode="ogiri" tag={`${n}人`}><LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」：上げるほど恋愛寄りのお題になる`} /></IntroCard>;
      controls = <BigButton onBack={onQuit} pal={pal} label="1問目へ" onPress={() => newRound(1)} />;
      break;
    case 'q':
      card = (
        <ModeCard pal={pal} last10={left > 0 && left <= 10}>
          <Prog fg={fg}>{`第${round}問・${members[R0].name}が読む`}</Prog>
          <View style={{ flex: 1, justifyContent: 'center' }}><Text style={[s.q, { color: fg }]} adjustsFontSizeToFit numberOfLines={5}>{q}</Text></View>
          <Text style={[s.time, { color: left <= 10 ? '#e8202a' : fg }]}>{mmss(left)}</Text>
          <Note fg={fg}>{`思いついた人から手を挙げて言う。${members[R0].name}が一番おもろかった人を選ぶ`}</Note>
          <Outline fg={fg} label="このお題は変える" onPress={() => { pickQ(); play('flip'); }} />
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="言い終わった、選ぶ" onPress={() => setPhase('pick')} />;
      break;
    case 'pick':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${members[R0].name}が選ぶ：一番おもろかったのは？`}</Prog>
          <NameTiles members={members} list={members.map((_, i) => i).filter((i) => i !== R0)} fg={fg} onPress={choose} count={(i) => `★${stars[i]}`} />
          <Note fg={fg}>{round % n === 0 ? '押したら1周おわり。この周で★0の人が罰' : '★を一番集めた人の勝ち。1周して★0の人が罰'}</Note>
        </ModeCard>
      );
      controls = <Outline fg={pal.fg} label="お題に戻る" onPress={() => setPhase('q')} />;
      break;
    case 'lapSafe':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>1周おわり</Prog>
          <Text style={[s.big, { color: fg }]}>全員★あり</Text>
          <Text style={[s.result, { color: T.ok }]}>全員1回は笑わせた！罰なし</Text>
        </ModeCard>
      );
      controls = <RoundEnd pal={pal} next="次の周へ" onNext={() => newRound(round + 1)} onEnd={() => finish()} />;
      break;
    case 'lapLose':
      card = (
        <ModeCard pal={pal} center bg="#1a0606" edge="#e8202a">
          <Prog fg="#f7f3ea">1周おわり・★0の人</Prog>
          <Text style={[s.big, { color: '#f7f3ea' }]} adjustsFontSizeToFit numberOfLines={2}>{losers.map((i) => members[i].name).join('・')}</Text>
        </ModeCard>
      );
      controls = <BigButton pal={pal} danger label="罰ガチャ" onPress={() => { P.draw(losers); setPhase('batsu'); }} />;
      break;
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！次の周へ' : '受け入れて次の周へ'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  return (
    <StageShell pal={pal} members={members} pen={P.pen} doer={phase === 'q' || phase === 'pick' ? R0 : -1} frame={phase === 'q' || phase === 'pick' ? colorOf(R0) : C.muted}
      rules={HELP.ogiri.rules} meta={`大喜利・${LEVEL_LABEL[level]}・${round}問`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls} />
  );
}

const s = StyleSheet.create({
  q: { fontFamily: F.display, fontSize: 30, lineHeight: 42 },
  time: { fontFamily: F.display, fontSize: 28, textAlign: 'center', marginVertical: 6 },
  big: { fontFamily: F.display, fontSize: 44, marginVertical: 12, textAlign: 'center' },
  result: { fontWeight: '900', fontSize: 16, textAlign: 'center' },
});
