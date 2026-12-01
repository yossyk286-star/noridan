import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { CountCard, CountHint, HandWho, IntroCard, LevelBox, ModeCard, Note, Prog } from '../components/ModeParts';
import { useReady } from '../lib/useReady';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, colorOf, T, R } from '../theme';
import type { Level, Member, Night } from '../types';
import bpassJson from '../data/bpass.json';
import { okList } from '../lib/game';
import { bigBoom } from '../lib/fx';
import { BombArt } from '../components/Fx';
import { Icon } from '../components/Icon';
import { clockRunning, isClockPaused, subscribeClock } from '../lib/useCountdown';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'ready' | 'play' | 'boom' | 'batsu';
const SEC: Record<Level, [number, number]> = { yurume: [15, 30], futsu: [10, 24], jigoku: [6, 16] };
type Tier = 'easy' | 'normal' | 'hard';
const TOPICS = bpassJson as unknown as Record<Tier, string[]>;
const TIERS: Tier[] = ['easy', 'normal', 'hard'];
const TIER_LABEL: Record<Tier, string> = { easy: 'かんたん', normal: 'ふつう', hard: 'むずい' };
const TIER_COLOR: Record<Tier, string> = { easy: T.ok, normal: T.warn, hard: '#e8202a' };
/** パス何回ごとに1段難しくなるか */
const STEP: Record<Level, number> = { yurume: 5, futsu: 4, jigoku: 3 };

/** 爆弾パス：お題に合うものを言えたら次の人へ手渡し。いつ爆発するかわからへん。爆発した時に持ってた人が罰 */
export default function BpassScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'bpass');
  const [phase, setPhase] = useState<Phase>('intro');
  const phaseRef = useRef<Phase>('intro');
  const tk = useRef(false); // チクタクの交互
  phaseRef.current = phase;
  const [round, setRound] = useState(1);
  const [topic, setTopic] = useState('');
  const [tier, setTier] = useState<Tier>('easy');
  const [holder, setHolder] = useState(0);
  const [passes, setPasses] = useState(0);
  const [turns, setTurns] = useState(0);
  const used = useRef<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const boomT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const passRef = useRef(0);
  const wob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (skipIntro) newRound(1);
    return () => { if (timer.current) clearTimeout(timer.current); if (boomT.current) clearTimeout(boomT.current); };
  }, []);
  useEffect(() => {
    if (phase !== 'play') return;
    const a = Animated.loop(Animated.sequence([
      Animated.timing(wob, { toValue: 1, duration: 250, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(wob, { toValue: -1, duration: 250, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [phase]);

  // お題はパスするたびに変わる。パスが進むほど かんたん → ふつう → むずい（地獄は最初から1段上）
  const pickTopic = (p: number) => {
    const tr = TIERS[Math.min(2, Math.floor(p / STEP[level]) + (level === 'jigoku' ? 1 : 0))];
    const all = okList(TOPICS[tr]); // 18 お酒なしで「ビールの銘柄」などを外す
    let left = all.filter((t) => !used.current.includes(t));
    if (!left.length) { used.current = used.current.filter((t) => !all.includes(t)); left = all; }
    const t = left[Math.floor(Math.random() * left.length)];
    used.current.push(t);
    setTier(tr);
    setTopic(t);
  };
  const newRound = (r: number) => {
    setRound(r);
    passRef.current = 0;
    pickTopic(0);
    setHolder((r - 1) % n);
    setPasses(0);
    setPhase('ready');
  };
  /** 導火線：いつ爆発するか（裏で決めた時間）。メニューを開いてる間は止めて、閉じたら続きから */
  const fuse = useRef({ start: 0, end: 0, on: false });
  const setFuseOn = (on: boolean) => {
    if (fuse.current.on === on) return;
    fuse.current.on = on;
    clockRunning(on);
  };
  const arm = () => {
    const { end } = fuse.current;
    // 爆発は裏で決めた時間ぴったりに（チクタクの間隔に関係なく）
    if (boomT.current) clearTimeout(boomT.current);
    boomT.current = setTimeout(() => {
      if (phaseRef.current !== 'play') return;
      if (timer.current) clearTimeout(timer.current);
      phaseRef.current = 'boom';
      setFuseOn(false);
      setPhase('boom');
      bigBoom(); // 画面ごと吹っ飛ぶ演出
    }, Math.max(0, end - Date.now()));
    // チクタク：経過時間でだんだん速くなる（残り時間はバレへん）
    const tick = () => {
      if (phaseRef.current !== 'play') return;
      const now = Date.now();
      if (now >= fuse.current.end) return;
      tk.current = !tk.current;
      play(tk.current ? 'tik' : 'tok'); // チクタク
      const el = (now - fuse.current.start) / 1000;
      timer.current = setTimeout(tick, Math.max(140, 650 - el * (level === 'jigoku' ? 45 : 28)));
    };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(tick, 400);
  };
  // メニューを開いたら導火線を止めて、閉じたら止めた分だけ延ばして続きから
  useEffect(() => {
    let at = 0;
    const off = subscribeClock((p, now) => {
      if (phaseRef.current !== 'play') return;
      if (p) {
        at = now;
        if (timer.current) clearTimeout(timer.current);
        if (boomT.current) clearTimeout(boomT.current);
      } else {
        const d = now - at;
        fuse.current.start += d;
        fuse.current.end += d;
        arm();
      }
    });
    return () => {
      off();
      setFuseOn(false);
    };
  }, []);
  const go = () => {
    const [a, b] = SEC[level];
    const start = Date.now();
    fuse.current.start = start;
    fuse.current.end = start + (a + Math.random() * (b - a)) * 1000;
    setPhase('play');
    phaseRef.current = 'play';
    play('coin');
    setFuseOn(true);
    if (!isClockPaused()) arm();
  };
  const pass = () => {
    if (phaseRef.current !== 'play') return;
    setHolder((h) => (h + 1) % n);
    passRef.current++;
    setPasses(passRef.current);
    pickTopic(passRef.current); // 次の人は新しいお題
    setTurns((t) => t + 1);
    play('pop');
  };
  const finish = (p: number[] = P.pen) => {
    if (timer.current) clearTimeout(timer.current);
    if (boomT.current) clearTimeout(boomT.current);
    phaseRef.current = 'intro';
    setFuseOn(false);
    onFinish(p, turns, P.stats);
  };

  const pal = STAGE[level];
  const fg = pal.cardFg;
  const ready = useReady();
  const next = members[(holder + 1) % n].name;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="bpass" tag={`${n}人`}>
          <LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」：爆発まで${SEC[level][0]}〜${SEC[level][1]}秒のどこか`} />
          <View style={s.safe}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="warn" color="#e8780a" size={16} /><Text style={s.safeTitle}>スマホは手渡しで</Text></View>
            <Text style={[s.safeText, { color: fg }]}>投げたらアカン。落とさんように両手で渡す</Text>
          </View>
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="スタート" onPress={() => newRound(1)} />;
      break;
    case 'ready':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`第${round}回戦`}</Prog>
          <Text style={[s.topicL, { color: fg }]}>お題</Text>
          <Text style={[s.topic, { color: fg, opacity: 0.35 }]}>？？？</Text>
          <Note fg={fg}>{`1つ言えたら「パス」を押して次の人（${next}の方）へ手渡し。\nお題はスタートを押したら出る（先に考えるのはナシ）。毎回変わって、だんだん難しくなる`}</Note>
          <HandWho members={members} i={holder} sub="から" fg={fg} />
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="3・2・1でスタート" onPress={() => ready.run(go)} />;
      break;
    case 'play':
      card = (
        <ModeCard pal={pal} center>
          <View style={s.topicRow}>
            <Text style={[s.topicL, { color: fg }]}>お題</Text>
            <Text style={[s.tier, { backgroundColor: TIER_COLOR[tier] }]}>{TIER_LABEL[tier]}</Text>
          </View>
          <Text style={[s.topic, { color: fg }]}>{topic}</Text>
          <Animated.View style={[s.bombBox, { transform: [{ rotate: wob.interpolate({ inputRange: [-1, 1], outputRange: ['-8deg', '8deg'] }) }] }]}><BombArt /></Animated.View>
          <HandWho members={members} i={holder} sub="が持ってる" fg={fg} />
          <Note fg={fg}>{`${passes}回パス`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`言えた！${next}にパス`} onPress={pass} />;
      break;
    case 'boom':
      card = (
        <ModeCard pal={pal} center bg="#1a0d08" edge="#ff4a00">
          <Text style={[s.boom, s.burnt]} numberOfLines={1} adjustsFontSizeToFit>ドカーン！</Text>
          <HandWho members={members} i={holder} sub="が持ってた" fg="#f7f3ea" />
          <Note fg="#f7f3ea">{`${passes}回パスで爆発`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} danger label={`${members[holder].name}に罰ガチャ`} onPress={() => { P.draw([holder]); setPhase('batsu'); }} />;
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
  if (ready.count) {
    card = <CountCard pal={pal} n={ready.count} fg={fg} prog={`${members[holder].name}から、構えて…`} note="0になったらお題が出る" />;
    controls = <CountHint pal={pal}>まだやで…</CountHint>;
  }
  return (
    <StageShell
      pal={pal} members={members} pen={P.pen} doer={phase === 'ready' || phase === 'play' ? holder : -1} frame={phase === 'intro' ? C.muted : phase === 'boom' ? '#ff2a2a' : colorOf(holder)}
      rules={HELP.bpass.rules} meta={`爆弾パス・${LEVEL_LABEL[level]}・${round}回戦`} onEnd={() => finish()} onQuit={() => { phaseRef.current = 'intro'; setFuseOn(false); if (timer.current) clearTimeout(timer.current); if (boomT.current) clearTimeout(boomT.current); onQuit(); }} onSettings={onSettings} card={card} controls={controls}
    />
  );
}

const s = StyleSheet.create({
  burnt: { color: '#ffe14a', textShadowColor: '#ff3a00', textShadowRadius: 18, textShadowOffset: { width: 0, height: 0 }, transform: [{ rotate: '-4deg' }] },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tier: { color: '#fff', fontSize: 13, fontWeight: '900', paddingHorizontal: 8, paddingVertical: 1, borderRadius: 999, overflow: 'hidden' },
  topicL: { fontSize: 13, fontWeight: '800', opacity: 0.6 },
  topic: { fontFamily: F.display, fontSize: 40, lineHeight: 46, textAlign: 'center' },
  bombBox: { alignSelf: 'center', marginVertical: 6 },
  boom: { fontFamily: F.display, fontSize: 56, lineHeight: 64, color: '#ff2a2a' },
  safe: { alignSelf: 'stretch', gap: 4, padding: 12, borderRadius: R.md, borderWidth: 2, borderColor: '#ffb02e', backgroundColor: 'rgba(255,176,46,0.16)' },
  safeTitle: { color: T.warnText, fontSize: 15, fontWeight: '900' },
  safeText: { fontSize: 13, lineHeight: 20, fontWeight: '600' },
});
