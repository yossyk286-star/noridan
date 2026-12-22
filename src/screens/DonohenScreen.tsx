import { useEffect, useRef, useState } from 'react';
import { sealHit } from '../lib/tonight';
import type React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { Tap } from '../components/Tap';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { HandWho, IntroCard, LevelBox, ModeCard, Note, Outline, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { Decks, dateOn } from '../lib/game';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, R, STAGE, T, colorOf } from '../theme';
import type { Level, Member, Night } from '../types';
import donohen from '../data/donohen.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'hand' | 'see' | 'guess' | 'result' | 'batsu';
type Pair = [string, string, string, string];
const D = donohen as unknown as { all: Pair[]; jigoku: Pair[] };
const WIN = 10, FAR = 20;

/** 左右のはしに言葉があるメーター。target / guess の針を出す。onPick があれば押した所に針を動かせる */
function Meter({ pair, fg, target, guess, onPick }: { pair: Pair; fg: string; target?: number; guess?: number; onPick?: (v: number) => void }) {
  const [w, setW] = useState(1);
  const pin = (x: number, c: string, top: boolean) => (
    <View pointerEvents="none" style={[s.pin, { left: `${x}%`, backgroundColor: c }]}>
      <Text style={[s.pinN, top ? { bottom: '100%' } : { top: '100%' }, { color: fg }]}>{x}</Text>
    </View>
  );
  return (
    <View style={{ alignSelf: 'stretch' }}>
      <View style={s.ends}><Text style={[s.end, { color: fg }]}>{pair[0]}</Text><Text style={[s.end, { color: fg, textAlign: 'right' }]}>{pair[1]}</Text></View>
      <Pressable disabled={!onPick} onLayout={(e) => setW(e.nativeEvent.layout.width || 1)} onPress={(e) => onPick?.(Math.max(0, Math.min(100, Math.round((e.nativeEvent.locationX / w) * 100))))}
        accessibilityRole={onPick ? 'adjustable' : 'image'} accessibilityLabel={`${target != null ? `的は${target}` : ''}${guess != null ? ` 針は${guess}` : ''}`}
        style={s.meterWrap}>
        <View pointerEvents="none" style={s.meter}><Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 56"><Defs><LinearGradient id="dh" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#5ab8ff" /><Stop offset="0.5" stopColor="#f4f4f5" /><Stop offset="1" stopColor="#ff6a3d" /></LinearGradient></Defs><Rect x="0" y="0" width="100" height="56" rx="0" fill="url(#dh)" /></Svg></View>
        {target != null && <View pointerEvents="none" style={[s.zone, { left: `${Math.max(0, target - WIN)}%`, width: `${Math.min(100, target + WIN) - Math.max(0, target - WIN)}%` }]} />}
        {target != null && pin(target, '#111214', true)}
        {guess != null && pin(guess, '#e21d27', false)}
      </Pressable>
    </View>
  );
}

/** 12/22 どのへん？：出題者だけ的（0〜100）を見て、その場所をあらわす「もの」を1つだけ言う。みんなで相談して針を合わせる
 *  10以内＝出題者に1点・罰なし／20以上ずれ＝出題者が罰／それ以外＝答えた人が罰 */
export default function DonohenScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'donohen');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [pair, setPair] = useState<Pair>(['', '', '', '']);
  const [target, setTarget] = useState(50);
  const [guess, setGuess] = useState(50);
  const H = round > 0 ? (round - 1) % n : 0;
  const hard = level === 'jigoku' && !dateOn(members);
  const pickPair = () => setPair(deck.take('donohen_' + (hard ? 'j' : 'a'), hard ? [...D.all, ...D.jigoku] : D.all, (x) => x[0] + x[1]));
  const newRound = (r: number) => { setRound(r); pickPair(); setTarget(5 + Math.floor(Math.random() * 91)); setGuess(50); setPhase('hand'); };
  useEffect(() => { if (skipIntro) newRound(1); }, []);
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);
  const others = members.map((_, i) => i).filter((i) => i !== H);
  const diff = Math.abs(target - guess), win = diff <= WIN, far = diff >= FAR;
  const losers = win ? [] : far ? [H] : others;
  const names = (l: number[]) => (l.length === n - 1 && n > 2 ? '答えた人みんな' : l.map((i) => members[i].name).join('・'));
  const nudge = (d: number) => { setGuess((g) => Math.max(0, Math.min(100, g + d))); play('tick'); Haptics.selectionAsync().catch(() => {}); };

  const pal = STAGE[level];
  const fg = pal.cardFg;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = <IntroCard pal={pal} mode="donohen" tag={`${n}人`}><LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」：地獄にすると恋愛・本音のメーターが混ざる`} /></IntroCard>;
      controls = <BigButton onBack={onQuit} pal={pal} label="1問目へ" onPress={() => newRound(1)} />;
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`どのへん？・第${round}問`}</Prog>
          <HandWho members={members} i={H} sub="が出題者" fg={fg} />
          <Note fg={fg}>{`スマホを${members[H].name}に渡して。\nほかの人は画面を見たらアカン`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[H].name}です。的を見る`} onPress={() => setPhase('see')} />;
      break;
    case 'see':
      card = (
        <ModeCard pal={pal}>
          <Prog fg={fg}>{`${members[H].name}だけ見て`}</Prog>
          <Meter pair={pair} fg={fg} target={target} />
          <Text style={[s.at, { color: fg }]}>{`的は ${target}`}</Text>
          <Note fg={fg}>{`この場所をあらわす「もの」を1つだけ言うてな。\n例：「${pair[2]}」なら${pair[0]}寄り、「${pair[3]}」なら${pair[1]}寄り`}</Note>
          <View style={{ flex: 1 }} />
          <Outline fg={fg} label="メーターを変える" onPress={() => { pickPair(); play('flip'); }} />
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="言うた → 隠してみんなに渡す" onPress={() => setPhase('guess')} />;
      break;
    case 'guess':
      card = (
        <ModeCard pal={pal}>
          <Prog fg={fg}>{`${members[H].name}のヒントは、どのへん？`}</Prog>
          <Meter pair={pair} fg={fg} guess={guess} onPick={(v) => { setGuess(v); play('tick'); }} />
          <View style={s.step}>
            {[-5, -1].map((d) => <Tap key={d} style={[s.stepBtn, { borderColor: 'rgba(127,127,127,.45)' }]} onPress={() => nudge(d)} accessibilityLabel={`${-d}つ左へ`}><Text style={[s.stepT, { color: fg }]}>{`−${-d}`}</Text></Tap>)}
            <Text style={[s.val, { color: fg }]}>{guess}</Text>
            {[1, 5].map((d) => <Tap key={d} style={[s.stepBtn, { borderColor: 'rgba(127,127,127,.45)' }]} onPress={() => nudge(d)} accessibilityLabel={`${d}つ右へ`}><Text style={[s.stepT, { color: fg }]}>{`+${d}`}</Text></Tap>)}
          </View>
          <Note fg={fg}>{`メーターを押すと針が動く。みんなで相談して合わせてな。${members[H].name}はしゃべったらアカン`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="これで決定" onPress={() => { setPhase('result'); if (diff <= 3) sealHit('donohen'); if (diff <= WIN) { play('fanfare'); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); } else play('buzzer'); }} />;
      break;
    case 'result':
      card = (
        <ModeCard pal={pal} center bg={win ? undefined : '#1a0606'} edge={win ? undefined : '#e21d27'}>
          <Prog fg={win ? fg : '#f4f4f5'}>答え合わせ</Prog>
          <Meter pair={pair} fg={win ? fg : '#f4f4f5'} target={target} guess={guess} />
          <Text style={[s.big, { color: win ? fg : '#f4f4f5' }]}>{`ずれ ${diff}`}</Text>
          <Text style={[s.result, { color: win ? T.ok : '#ff7a7a' }]}>{win ? `ぴったり！${members[H].name}に1点・罰なし` : far ? `ずれすぎ！ヒントを出した${members[H].name}が罰` : `おしい！${names(losers)}が罰`}</Text>
          <Note fg={win ? fg : '#f4f4f5'}>10以内＝出題者に1点／20以上ずれ＝出題者が罰／それ以外＝針を合わせたみんなが罰</Note>
        </ModeCard>
      );
      controls = win
        ? <BigButton pal={pal} label={`次の問題（出題者：${members[round % n].name}）`} onPress={() => newRound(round + 1)} />
        : <BigButton pal={pal} danger label={`${names(losers)}に罰ガチャ`} onPress={() => { P.draw(losers); setPhase('batsu'); }} />;
      break;
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！次の問題' : '受け入れて次の問題'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  const who = phase === 'hand' || phase === 'see' ? H : -1;
  return (
    <StageShell pal={pal} members={members} pen={P.pen} doer={who} frame={who >= 0 ? colorOf(who) : C.muted}
      rules={HELP.donohen.rules} meta={`どのへん？・${LEVEL_LABEL[level]}・${round}問`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls} />
  );
}

const s = StyleSheet.create({
  ends: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 4 },
  end: { fontWeight: '900', fontSize: 15, flex: 1 },
  meterWrap: { height: 56, marginBottom: 20, justifyContent: 'center', borderRadius: 28, overflow: 'visible' },
  meter: { ...StyleSheet.absoluteFillObject, borderRadius: 28, overflow: 'hidden' },
  zone: { position: 'absolute', top: 0, bottom: 0, backgroundColor: 'rgba(255,210,63,.55)', borderLeftWidth: 2, borderRightWidth: 2, borderColor: '#111214', borderStyle: 'dashed' },
  pin: { position: 'absolute', top: -6, bottom: -6, width: 4, marginLeft: -2, borderRadius: 2 },
  pinN: { position: 'absolute', left: -14, width: 32, textAlign: 'center', fontSize: 12, fontWeight: '900' },
  at: { fontFamily: F.display, fontSize: 36, marginVertical: 4 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: { flex: 1, minHeight: 44, borderWidth: 2, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
  stepT: { fontWeight: '900', fontSize: 16 },
  val: { fontFamily: F.display, fontSize: 32, minWidth: 64, textAlign: 'center' },
  big: { fontFamily: F.display, fontSize: 48, marginVertical: 8 },
  result: { fontWeight: '900', fontSize: 16, textAlign: 'center' },
});
