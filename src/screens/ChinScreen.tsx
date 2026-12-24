import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { DeviceMotion } from 'expo-sensors';
import { useKeepAwake } from 'expo-keep-awake';
import { Text } from '../components/JaText';
import { Vibration } from '../lib/vibe';
import { Die } from '../components/Board';
import { BigButton, DeckStack, GachaCard, RoundEnd, penWho } from '../components/Stage';
import { HandWho, IntroCard, ModeCard, Note, Prog } from '../components/ModeParts';
import { StageShell, pickView, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { sealHit } from '../lib/tonight';
import { isClockPaused } from '../lib/useCountdown';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, T, colorOf } from '../theme';
import type { Level, Member, Night } from '../types';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'roll' | 'rolling' | 'done' | 'rank' | 'batsu';
type Yaku = { t: string; v: number };
const TRY = 3;
/** m/s²（重力ぬき）。これより強く振ったら投げる */
const HI = 13;
/** これより小さい揺れが STILL ミリ秒続いたら、手が止まったとみなす */
const LOW = 4, STILL = 300;
const d6 = () => 1 + Math.floor(Math.random() * 6);

/** 強さ：ピンゾロ 300 ＞ ゾロ目 200+目 ＞ シゴロ 100 ＞ 目 1〜6 ＞ 目なし 0 ＞ ヒフミ -1（Web版の ccJudge と同じ） */
export function judge(d: number[]): Yaku {
  const [a, b, c] = [...d].sort((x, y) => x - y);
  if (a === c) return a === 1 ? { t: 'ピンゾロ', v: 300 } : { t: `${a}のゾロ目`, v: 200 + a };
  if (a === 4 && b === 5 && c === 6) return { t: 'シゴロ', v: 100 };
  if (a === 1 && b === 2 && c === 3) return { t: 'ヒフミ', v: -1 };
  if (a === b) return { t: `目は${c}`, v: c };
  if (b === c) return { t: `目は${a}`, v: a };
  return { t: '目なし', v: 0 };
}

/** チンチロ：1人ずつサイコロ3つ、役が出るまで3回まで。一番弱い人が罰（ヒフミは2倍）。お金やお酒の量は賭けへん */
export default function ChinScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const small = useWindowDimensions().width < 360;
  const P = usePenalty(members, level, night, 'chin');
  const [phase, setPhase] = useState<Phase>('intro');
  const phaseRef = useRef<Phase>('intro');
  phaseRef.current = phase;
  const [round, setRound] = useState(0);
  const [k, setK] = useState(0);
  const [dice, setDice] = useState<number[] | null>(null);
  const [tries, setTries] = useState(0);
  const [res, setRes] = useState<(Yaku | null)[]>([]);
  const [losers, setLosers] = useState<number[]>([]);
  const [sensor, setSensor] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 投げたあとは、いっぺん手が止まるまで次を投げへん（振り続けてると勝手に2投目が始まるから）
  const hot = useRef(false);
  const moved = useRef(0);
  const who = (k + Math.max(1, round) - 1) % n;

  const newRound = (r: number) => { setRound(r); setK(0); setRes(members.map(() => null)); setLosers([]); setDice(null); setTries(0); setPhase('roll'); };
  useEffect(() => {
    if (skipIntro) newRound(1);
    let sub: { remove: () => void } | null = null;
    let gone = false;
    (async () => {
      try {
        if (!(await DeviceMotion.isAvailableAsync())) return;
        const perm = await DeviceMotion.requestPermissionsAsync?.();
        if (gone || (perm && perm.granted === false)) return;
        DeviceMotion.setUpdateInterval(50);
        sub = DeviceMotion.addListener((e: { acceleration?: { x: number; y: number; z: number } | null }) => {
          const a = e.acceleration;
          if (!a) return;
          const m = Math.hypot(a.x, a.y, a.z), t = Date.now();
          if (m > LOW) moved.current = t; else if (hot.current && t - moved.current > STILL) hot.current = false;
          if (!hot.current && m > HI) throwRef.current();
        });
        setSensor(true);
      } catch {}
    })();
    return () => { gone = true; sub?.remove(); if (timer.current) clearTimeout(timer.current); };
  }, []);

  const throwRef = useRef(() => {});
  throwRef.current = () => {
    if (phaseRef.current !== 'roll' || isClockPaused()) return;
    phaseRef.current = 'rolling';
    hot.current = true;
    moved.current = Date.now();
    setPhase('rolling');
    const t = tries + 1;
    setTries(t);
    Vibration.vibrate(30);
    let c = 0;
    const step = () => {
      if (isClockPaused()) { timer.current = setTimeout(step, 200); return; }
      const d = [d6(), d6(), d6()];
      setDice(d);
      if (++c < 10) { play('clack'); timer.current = setTimeout(step, 90); return; }
      const r = judge(d);
      if (r.v === 0 && t < TRY) { play('tick'); setPhase('roll'); return; }
      setRes((x) => x.map((y, i) => (i === who ? r : y)));
      play(r.v >= 100 ? 'fanfare' : r.v < 0 ? 'buzzer' : 'pinpon');
      setPhase('done');
    };
    step();
  };
  const next = () => {
    if (k + 1 < n) { setK(k + 1); setDice(null); setTries(0); play('flip'); setPhase('roll'); return; }
    const v = res.map((r) => r?.v ?? 0), min = Math.min(...v);
    const l = min === Math.max(...v) ? [] : v.map((_, i) => i).filter((i) => v[i] === min);
    if (v.includes(300)) sealHit('chin');
    setLosers(l);
    play(l.length ? 'buzzer' : 'fanfare');
    setPhase('rank');
  };
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);

  const pal = STAGE[level];
  const fg = pal.cardFg;
  const now = res[who];
  const x2 = losers.some((i) => (res[i]?.v ?? 0) < 0);
  const diceRow = (
    <View style={[s.dice, small && { transform: [{ scale: 0.8 }], marginVertical: 0 }]}>
      {[0, 1, 2].map((j) => <Die key={j} value={dice ? dice[j] : null} rolling={phase === 'rolling'} disabled={phase !== 'roll'} onPress={() => throwRef.current()} />)}
    </View>
  );
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = <IntroCard pal={pal} mode="chin" tag={`${n}人`}><Note fg={fg}>強い順：ピンゾロ、ゾロ目、シゴロ、目、目なし、ヒフミ</Note></IntroCard>;
      controls = <BigButton onBack={onQuit} pal={pal} label="サイコロを持つ" onPress={() => newRound(1)} />;
      break;
    case 'roll':
    case 'rolling':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`第${round}回戦・${k + 1}/${n}人目`}</Prog>
          <HandWho members={members} i={who} sub="の番" fg={fg} />
          {diceRow}
          <Note fg={fg}>{phase === 'rolling' ? 'コロコロ…' : tries ? `目なし！あと${TRY - tries}回投げられる` : sensor ? 'スマホを軽く振るか、下を押して投げる' : '下を押して投げる'}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} disabled={phase === 'rolling'} label={phase === 'rolling' ? 'コロコロ…' : tries ? 'もう1回投げる' : '投げる'} onPress={() => throwRef.current()} />;
      break;
    case 'done':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`第${round}回戦・${k + 1}/${n}人目`}</Prog>
          <Text style={[s.lead, { color: fg }]}>{members[who].name}</Text>
          {diceRow}
          <Text style={[s.big, { color: fg }]} adjustsFontSizeToFit numberOfLines={1}>{now?.t}</Text>
          {now && (now.v === 300 || now.v <= 0) && <Note fg={fg}>{now.v === 300 ? '一番強い役！' : now.v < 0 ? '一番弱い役…負けたら罰2倍' : `${TRY}回とも役なし`}</Note>}
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={k + 1 < n ? `次は${members[(k + round) % n].name}` : '結果を見る'} onPress={next} />;
      break;
    case 'rank': {
      const bad = losers.length > 0;
      const c = bad ? '#f4f4f5' : fg;
      card = (
        <ModeCard pal={pal} center bg={bad ? '#1a0606' : undefined} edge={bad ? '#e21d27' : undefined}>
          <Prog fg={c}>{`第${round}回戦の結果`}</Prog>
          <ScrollView style={s.scroll} contentContainerStyle={{ gap: 8 }}>
            {members.map((_, i) => i).sort((a, b) => (res[b]?.v ?? 0) - (res[a]?.v ?? 0)).map((i, r) => (
              <View key={i} style={s.row}>
                <Text style={[s.rk, { color: c }]}>{r + 1}</Text>
                <Text style={[s.nm, { color: losers.includes(i) ? T.dangerBright : c }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{members[i].name}</Text>
                <Text style={[s.v, { color: losers.includes(i) ? T.dangerBright : c }]}>{res[i]?.t}</Text>
              </View>
            ))}
          </ScrollView>
          <Text style={[s.lead, { color: bad ? '#ff7a7a' : T.ok }]}>{bad ? `一番弱いのは ${losers.map((i) => members[i].name).join('・')}${x2 ? '（ヒフミで罰2倍）' : ''}` : '全員同じ強さ！罰なし'}</Text>
        </ModeCard>
      );
      controls = bad
        ? <BigButton pal={pal} danger {...penWho(losers.map((i) => members[i].name), '罰ガチャ')} onPress={() => { P.draw(losers, x2 ? 2 : 1); setPhase('batsu'); }} />
        : <RoundEnd pal={pal} next="もう1回戦" onNext={() => newRound(round + 1)} onEnd={() => finish()} />;
      break;
    }
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！もう1回戦' : '受け入れてもう1回戦'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  const pv = phase === 'batsu' ? pickView(pal, members, P.pick, P.choose) : null;
  if (pv) { card = pv.card; controls = pv.controls; }
  const on = phase === 'roll' || phase === 'rolling' || phase === 'done';
  return (
    <StageShell
      pal={pal} members={members} pen={P.pen} doer={on ? who : -1} frame={on ? colorOf(who) : phase === 'rank' && losers.length ? '#ff2a2a' : C.muted}
      rules={HELP.chin.rules} meta={`チンチロ・${LEVEL_LABEL[level]}・${round}回戦`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls}
    />
  );
}

const s = StyleSheet.create({
  dice: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginVertical: 16 },
  lead: { fontWeight: '900', fontSize: 20, textAlign: 'center', marginTop: 8 },
  big: { fontFamily: F.display, fontSize: 48, lineHeight: 58, textAlign: 'center' },
  scroll: { alignSelf: 'stretch', flexGrow: 0, flexShrink: 1, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rk: { width: 20, textAlign: 'center', fontFamily: F.display, opacity: 0.55 },
  nm: { flex: 1, fontSize: 16, fontWeight: '800' },
  v: { fontFamily: F.display, fontSize: 16 },
});
