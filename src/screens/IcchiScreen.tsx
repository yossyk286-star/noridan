import { useEffect, useRef, useState } from 'react';
import { sealHit } from '../lib/tonight';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { IntroCard, LevelBox, ModeCard, NameTiles, Note, Outline, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { Decks, dateOn } from '../lib/game';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, T } from '../theme';
import type { Level, Member, Night } from '../types';
import icchi from '../data/icchi.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'q' | 'who' | 'batsu' | 'over';
const QS = icchi as unknown as Record<Level | 'date', string[]>;
const LIFE = 3;

/** 案31 全員一致ゲーム：「〇〇といえば？」にせーので口で答える。全員そろったら1点。ずれた人が罰・ライフ −1（3つ） */
export default function IcchiScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'icchi');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [q, setQ] = useState('');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [life, setLife] = useState(LIFE);
  const [sel, setSel] = useState<number[]>([]);
  const key = dateOn(members) ? 'date' : level;
  const pickQ = () => setQ(deck.take('icchi_' + key, QS[key] || QS.futsu));
  const newRound = (r: number) => { setRound(r); pickQ(); setSel([]); setPhase('q'); };
  useEffect(() => { if (skipIntro) newRound(1); }, []);
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);

  const pal = STAGE[level];
  const fg = pal.cardFg;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = <IntroCard pal={pal} mode="icchi" tag={`${n}人`}><LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」：上げるほど「この中で一番〜」みたいなお題が混ざる`} /></IntroCard>;
      controls = <BigButton onBack={onQuit} pal={pal} label="1問目へ" onPress={() => newRound(1)} />;
      break;
    case 'q':
      card = (
        <ModeCard pal={pal}>
          <View style={s.head}><Prog fg={fg}>{`全員一致・第${round}問`}</Prog><Text style={s.life} accessibilityLabel={`ライフ${life}`}>{'♥'.repeat(life)}<Text style={{ opacity: 0.35 }}>{'♡'.repeat(LIFE - life)}</Text></Text></View>
          <Note fg={fg}>せーので言うてな。全員そろったら1点</Note>
          <View style={{ flex: 1, justifyContent: 'center' }}><Text style={[s.q, { color: fg }]} adjustsFontSizeToFit numberOfLines={5}>{q}</Text></View>
          <Note fg={fg}>{`みんなが言いそうな答えを読み合う協力ゲーム。ずれた人が罰\nいまの点数 ${score}`}</Note>
          <Outline fg={fg} label="このお題は変える" onPress={() => { pickQ(); play('flip'); }} />
        </ModeCard>
      );
      controls = (
        <View style={s.row}>
          <View style={{ flex: 1 }}><BigButton pal={pal} danger label="ずれた" onPress={() => { setSel([]); setPhase('who'); play('buzzer'); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); }} /></View>
          <View style={{ flex: 1 }}><BigButton pal={pal} label="全員そろった！" onPress={() => { const sc = score + 1; setScore(sc); sealHit('icchi'); if (sc >= 5) sealHit('icchi5'); setBest(Math.max(best, sc)); play('pinpon'); newRound(round + 1); }} /></View>
        </View>
      );
      break;
    case 'who':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{q}</Prog>
          <Text style={[s.lead, { color: fg }]}>ずれたのは誰？</Text>
          <NameTiles members={members} list={members.map((_, i) => i)} fg={fg} onPress={(i) => setSel((x) => (x.includes(i) ? x.filter((y) => y !== i) : [...x, i]))} count={(i) => (sel.includes(i) ? '✓ 罰' : '')} />
          <Note fg={fg}>何人でも選べる。バラバラやったら全員でもOK</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} danger disabled={!sel.length} label={sel.length ? `${sel.length}人が罰・ライフ −1` : 'ずれた人を押して'} onPress={() => { setLife(life - 1); P.draw(sel); setPhase('batsu'); }} />;
      break;
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = life > 0
        ? <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！次のお題' : '受け入れて次のお題'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />
        : <RoundEnd pal={pal} next="受け入れて結果を見る" onNext={() => { P.apply(); setPhase('over'); play('fanfare'); }} onEnd={() => finish(P.apply())} />;
      break;
    case 'over':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>ライフがなくなった</Prog>
          <Text style={[s.big, { color: fg }]}>{`${score}問`}</Text>
          <Text style={[s.result, { color: T.ok }]}>{`${score >= 5 ? '息ぴったり！' : score >= 2 ? 'なかなかの一致' : 'バラバラやった…'}${best ? `（今日の最高 ${best}問）` : ''}`}</Text>
        </ModeCard>
      );
      controls = <RoundEnd pal={pal} next="もう1回" onNext={() => { setScore(0); setLife(LIFE); newRound(round + 1); }} onEnd={() => finish()} />;
      break;
  }
  return (
    <StageShell pal={pal} members={members} pen={P.pen} doer={-1} frame={C.muted}
      rules={HELP.icchi.rules} meta={`全員一致ゲーム・${LEVEL_LABEL[level]}・${round}問`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls} />
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  life: { color: '#e21d27', fontSize: 16, letterSpacing: 2 },
  q: { fontFamily: F.display, fontSize: 32, lineHeight: 42 },
  lead: { fontWeight: '900', fontSize: 18, marginVertical: 8 },
  row: { flexDirection: 'row', gap: 8 },
  big: { fontFamily: F.display, fontSize: 56, marginVertical: 12 },
  result: { fontWeight: '900', fontSize: 16, textAlign: 'center' },
});
