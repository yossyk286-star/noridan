import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { useKeepAwake } from 'expo-keep-awake';
import { DeviceMotion } from 'expo-sensors';
import Svg, { Line, Rect } from 'react-native-svg';
import { BigButton, RoundEnd, Frame, GachaCard, RulesSheet, ScoreBar, DeckStack, AcceptButton } from '../components/Stage';
import { HandWho, IntroCard, Lead, LevelBox, ModeCard, Note, Outline, Prog } from '../components/ModeParts';
import { HELP } from '../lib/help';
import { useHold } from '../components/Reveal';
import GameMenu from '../components/GameMenu';
import { CONTENT, Decks, sexPrefer } from '../lib/game';
import { play } from '../lib/sound';
import { newStats, type Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, alpha, colorOf, T, textOn, R } from '../theme';
import type { GachaItem, Level, Member, Night } from '../types';
import { batsuCue } from '../lib/fx';
import { Tap } from '../components/Tap';

type Props = {
  members: Member[];
  level: Level;
  night: Night;
  onQuit: () => void;
  onSettings: () => void;
  onFinish: (pen: number[], turns: number, stats: Stats) => void;
  skipIntro?: boolean;
};
type Phase = 'intro' | 'hand' | 'count' | 'play' | 'out' | 'safe' | 'total' | 'batsu';

const SEC = 10;
const LIMIT: Record<Level, number> = { yurume: 5, futsu: 3, jigoku: 1 };
type Vec = [number, number, number];
/** 端末の傾き（ラジアン）から「画面の向き」のベクトル */
const vecOf = (b: number, g: number): Vec => [Math.cos(b) * Math.sin(g), -Math.sin(b), Math.cos(b) * Math.cos(g)];
/** 2色を r（0〜1）で混ぜる */
const mix = (a: string, b: string, r: number) => {
  const h = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(h(a, i) + (h(b, i) - h(a, i)) * r).toString(16).padStart(2, '0')).join('');
};
const angleOf = (v: Vec, w: Vec) => (Math.acos(Math.max(-1, Math.min(1, v[0] * w[0] + v[1] * w[1] + v[2] * w[2]))) * 180) / Math.PI;

/**
 * 傾けたらアウト：画面を上にしてスマホを手のひらに乗せる。カウントダウンが0になった瞬間の向きを0°にして10秒キープ。
 * 地獄度の角度（ゆるめ5°・普通3°・地獄1°）を超えたら即アウトで罰。周りは触らへんかったら邪魔してOK。
 * センサーが使えへん時は、みんなの目で判定する
 */
export default function TiltScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const lim = LIMIT[level];
  const decks = useRef(new Decks()).current;
  decks.night = night;
  decks.level = level;
  const [phase, setPhase] = useState<Phase>(skipIntro ? 'hand' : 'intro');
  const [k, setK] = useState(0); // 何人目（何組目）か
  // 1周目：超えた人はその場でアウト。誰も超えへんかったら2周目をやって、2回の平均が一番アウトに近い人が罰
  const [pass, setPass] = useState(0);
  const [round, setRound] = useState(1);
  const missed = useRef(false);
  const sc = useRef<number[][]>(members.map(() => [])).current;
  const [losers, setLosers] = useState<number[]>([]);
  // 深夜モードだけ：2人で手を合わせて、その上にスマホを乗せる。どっちが傾けても2人ともアウト（下ネタ・タッチNGの人は入らへん）
  const pairOk = night === 'shinya' && !CONTENT.noTouch && members.filter((m) => !m.ng).length >= 2;
  const [pairOn, setPairOn] = useState(false);
  const pair = pairOn && pairOk;
  const pool = pair ? members.map((_, i) => i).filter((i) => !members[i].ng) : members.map((_, i) => i);
  const pn = pool.length;
  const who = pool[k % pn];
  const [mate, setMate] = useState<number | null>(null);
  const duo = pair && mate != null ? [who, mate] : [who];
  const duoName = duo.map((i) => members[i].name).join('と');
  const [count, setCount] = useState(3);
  const [left, setLeft] = useState(SEC);
  const [angle, setAngle] = useState(0);
  const [peak, setPeak] = useState(0);
  const [outSec, setOutSec] = useState(0);
  const [manual, setManual] = useState(false);
  const [sensor, setSensor] = useState<'unknown' | 'ok' | 'none'>('unknown');
  const [pen, setPen] = useState<number[]>(() => Array(n).fill(0));
  const practice = useRef(false); // 0°合わせの練習（罰なし・5秒）
  const [practiceMsg, setPracticeMsg] = useState('');
  const secNow = () => (practice.current ? 5 : SEC);
  const [tries, setTries] = useState(0);
  const [gacha, setGacha] = useState<GachaItem[]>([]);
  const stats = useRef<Stats>(newStats(n)).current;
  const maxOf = useRef<(number | null)[]>(Array(n).fill(null)).current;
  const [menu, setMenu] = useState(false);
  const [rules, setRules] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const H = useHold();
  const latest = useRef<Vec | null>(null);
  const latestAt = useRef(0);
  const base = useRef<Vec | null>(null);
  const phaseRef = useRef<Phase>('intro');
  phaseRef.current = phase;
  const startAt = useRef(0);
  const peakRef = useRef(0);
  const beat = useRef(new Animated.Value(1)).current;
  const lastSec = useRef(SEC);
  const dot = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
  };

  // センサーを聞く（許可が無い・無い端末なら手動判定）
  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    (async () => {
      try {
        const ok = await DeviceMotion.isAvailableAsync();
        if (!ok) return setSensor('none');
        const perm = await DeviceMotion.requestPermissionsAsync?.();
        if (perm && perm.granted === false) return setSensor('none');
        DeviceMotion.setUpdateInterval(50);
        sub = DeviceMotion.addListener((e: { rotation?: { beta: number; gamma: number } }) => {
          if (!e.rotation) return;
          latest.current = vecOf(e.rotation.beta, e.rotation.gamma);
          latestAt.current = Date.now();
          sampleRef.current();
        });
        setSensor('ok');
      } catch {
        setSensor('none');
      }
    })();
    return () => {
      sub?.remove();
      clear();
    };
  }, []);

  const sampleRef = useRef<() => void>(() => {});
  const onSample = () => {
    if (phaseRef.current !== 'play' || !base.current || !latest.current) return;
    const v = latest.current;
    const a = angleOf(base.current, v);
    if (a > peakRef.current) peakRef.current = a;
    setAngle(a);
    // 0°からのずれを左右・前後に分けて、限界の角度でちょうど円のフチ
    const dx = (Math.asin(Math.max(-1, Math.min(1, v[0] - base.current[0]))) * 180) / Math.PI;
    const dy = (Math.asin(Math.max(-1, Math.min(1, v[1] - base.current[1]))) * 180) / Math.PI;
    dot.setValue({ x: Math.max(-1.2, Math.min(1.2, dx / lim)) * 60, y: Math.max(-1.2, Math.min(1.2, -dy / lim)) * 60 });
    if (a > lim) out();
  };
  sampleRef.current = onSample;

  const begin = (next: number) => {
    clear();
    setK(next);
    // 相方はランダム（前回と同じ組はなるべく避ける）
    if (pair) {
      const w = pool[next % pn];
      // なるべく男女で組む（男だけの時はそのまま）
      const c = sexPrefer(members, w, pool.filter((i) => i !== w));
      const c2 = c.filter((i) => i !== mate);
      const list = c2.length ? c2 : c;
      setMate(list[Math.floor(Math.random() * list.length)]);
    } else setMate(null);
    setAngle(0);
    setPeak(0);
    peakRef.current = 0;
    dot.setValue({ x: 0, y: 0 });
    setPhase('hand');
  };
  const countdown = () => {
    setPhase('count');
    setCount(3);
    play('heart');
    [1, 2].forEach((j) => timers.current.push(setTimeout(() => { setCount(3 - j); play('heart'); }, j * 800)));
    timers.current.push(setTimeout(go, 2400));
  };
  const go = () => {
    const live = !!latest.current && Date.now() - latestAt.current < 1500;
    setManual(!live);
    base.current = live ? latest.current : null;
    startAt.current = Date.now();
    peakRef.current = 0;
    setLeft(secNow());
    lastSec.current = secNow();
    setPhase('play');
    phaseRef.current = 'play';
    play('coin');
    const tick = () => {
      const ms = secNow() * 1000 - (Date.now() - startAt.current);
      if (phaseRef.current !== 'play') return;
      if (ms <= 0) { setLeft(0); return safe(); }
      setLeft(ms / 1000);
      // 1秒ごとにドクンと跳ねてカチッ
      const sec = Math.ceil(ms / 1000);
      if (sec !== lastSec.current) {
        lastSec.current = sec;
        beat.setValue(1.28);
        Animated.spring(beat, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
        play(sec <= 3 ? 'heart' : 'tick');
      }
      timers.current.push(setTimeout(tick, 50));
    };
    timers.current.push(setTimeout(tick, 100));
  };
  const record = (isManual: boolean) => {
    if (!isManual) duo.forEach((i) => (maxOf[i] = Math.max(maxOf[i] ?? 0, peakRef.current)));
    setPeak(peakRef.current);
    setTries((t) => t + 1);
  };
  /** 練習が終わった：数えへんで準備の画面に戻る */
  const endPractice = (wasOut: boolean) => {
    practice.current = false;
    phaseRef.current = 'hand';
    clear();
    setPracticeMsg(wasOut ? '練習はここまで。これくらいで傾いたらアウトやで' : 'ええ感じ！ほな本番いこか');
    setPhase('hand');
    play(wasOut ? 'pop' : 'coin');
  };
  const out = () => {
    if (phaseRef.current !== 'play') return;
    if (practice.current) return endPractice(true);
    phaseRef.current = 'out';
    missed.current = true;
    clear();
    setOutSec((Date.now() - startAt.current) / 1000);
    record(!base.current);
    setPhase('out');
    play('boom');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  };
  const safe = () => {
    if (phaseRef.current !== 'play') return;
    if (practice.current) return endPractice(false);
    phaseRef.current = 'safe';
    clear();
    if (base.current) duo.forEach((i) => sc[i].push(peakRef.current));
    record(!base.current);
    setPhase('safe');
    play('fanfare');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };
  /** 次の人へ。1周が終わった時：誰もアウトやなかったら2周目、そうやなかったら次の回戦 */
  const advance = () => {
    const nk = k + 1;
    if (nk % pn === 0) {
      if (pass === 0 && !missed.current && !manual) setPass(1);
      else {
        setPass(0);
        missed.current = false;
        sc.forEach((_, i) => { sc[i] = []; });
        setRound((r) => r + 1);
      }
    }
    begin(nk);
  };
  /** 2周とも誰も超えへんかった：2回の平均が一番アウトに近い人（組）が罰 */
  const avgRows = () => {
    const rows = pool.map((i) => ({ i, a: sc[i], avg: sc[i].length ? sc[i].reduce((x, y) => x + y, 0) / sc[i].length : 0 }));
    rows.sort((x, y) => y.avg - x.avg);
    return rows;
  };
  const showTotal = () => {
    const rows = avgRows();
    setLosers(rows.filter((r) => rows[0].avg - r.avg < 0.05).map((r) => r.i));
    setPhase('total');
    play('drumroll');
  };
  const doGacha = () => {
    const items = (phase === 'total' ? losers : duo).map((i) => ({ i, n: 1, ...decks.batsu(members, i) })); // ふたりモードは2人とも罰
    setGacha(items);
    setPhase('batsu');
    batsuCue(items, members);
  };
  /** 罰ガチャの結果を罰に足した新しい罰の数 */
  const applyGacha = () => {
    const np = pen.slice();
    gacha.forEach((x) => {
      if (x.lucky) { if (!x.practice) stats.lucky[x.i]++; }
      else {
        np[x.i] += 1;
        stats.why[x.i].tilt = (stats.why[x.i].tilt ?? 0) + 1;
      }
    });
    return np;
  };
  const accept = () => {
    setPen(applyGacha());
    advance();
  };
  /** 罰ガチャを受け入れて、そのまま結果発表 */
  const endNow = () => finish(applyGacha());
  const finish = (p: number[] = pen) => {
    clear();
    // 鋼の手：一番揺れへんかった人（センサーで測れた人だけ）
    const ok = members.map((_, i) => i).filter((i) => maxOf[i] != null);
    if (ok.length > 1) stats.steady = members.map((_, i) => (maxOf[i] == null ? null : maxOf[i]));
    onFinish(p, tries, stats);
  };

  // 限界に近づくほどフチが赤く太く。0.8を超えたら札がブルブル
  const heat = phase === 'out' ? 1 : phase === 'play' && !manual ? Math.min(1, angle / lim) : 0;
  const edge = heat >= 0.8 && heat < 1;
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!edge) return void shake.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shake, { toValue: 1, duration: 40, useNativeDriver: true }),
        Animated.timing(shake, { toValue: -1, duration: 60, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0, duration: 40, useNativeDriver: true }),
      ]),
    );
    loop.start();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    return () => loop.stop();
  }, [edge]);
  const pal = STAGE[level];
  const fg = pal.cardFg;
  const frame = phase === 'intro' ? C.muted : mix(colorOf(who), '#ff2a2a', heat);
  const nextName = members[pool[(k + 1) % pn]].name + (pair ? 'の組' : '');
  const last = k % pn === pn - 1; // その回戦の最後の人（組）

  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="tilt" tag={`${n}人`}>
          {pairOk && (
            <View style={s.pairSel}>
              {([false, true] as const).map((v) => (
                <Tap key={String(v)} onPress={() => setPairOn(v)} accessibilityState={{ selected: pair === v }} style={[s.pairBtn, { borderColor: pair === v ? C.deep : alpha('#888888', 0.4) }, pair === v && { backgroundColor: alpha(C.deep, 0.15) }]}>
                  <Text style={[s.pairText, { color: pair === v && v ? C.deep : fg, opacity: pair === v ? 1 : 0.6 }]}>{v ? 'ふたりで手を合わせて' : 'ひとりで'}</Text>
                </Tap>
              ))}
            </View>
          )}
          <LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」：${lim}°を超えたらアウト`} note="ゆるめ5°・普通3°・地獄1°" />
          <Text style={[s.small, { color: fg }]}>超えたらその場でアウト。全員セーフやったら2回目をやって、2回の平均が一番アウトに近い人が罰</Text>
          {sensor === 'none' && <Text style={[s.small, { color: fg }]}>このスマホは角度がとられへんので、みんなの目で判定するモードになる</Text>}
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="スタート" onPress={() => begin(0)} />;
      break;
    case 'hand':
      card = (
        duo.length > 1 ? (
          <ModeCard pal={pal} center bg="#120c1d" edge={C.deep}>
            <Prog fg="#fff">{`第${round}回戦・${pass + 1}回目・${(k % pn) + 1}/${pn}組目`}</Prog>
            <View style={s.duo}>
              <View style={{ flex: 1 }}><HandWho members={members} i={duo[0]} fg="#fff" /></View>
              <Text style={s.x}>×</Text>
              <View style={{ flex: 1 }}><HandWho members={members} i={duo[1]} fg="#fff" /></View>
            </View>
            <Note fg="#fff">{'2人で向かい合って、片手ずつ手のひらをぴったり合わせて並べる。\nその上にスマホを平らに乗せて10秒キープ。\nどっちが傾けても2人ともアウト'}</Note>
            <TiltScale lim={lim} who="2人ともアウト" fg="#fff" />
          </ModeCard>
        ) : (
          <ModeCard pal={pal} center>
            <Prog fg={fg}>{`第${round}回戦・${pass + 1}回目・${(k % pn) + 1}/${pn}人目`}</Prog>
            <HandWho members={members} i={who} sub="の番" fg={fg} />
            <Note fg={fg}>{'画面を上にして、手のひらに平らに乗せて。\n周りは触らへんかったら、しゃべって邪魔してOK'}</Note>
            <TiltScale lim={lim} who="アウト" fg={fg} />
          </ModeCard>
        )
      );
      controls = (
        <View style={{ gap: 12 }}>
          <BigButton pal={pal} label="準備OK、カウントダウン" onPress={() => { practice.current = false; countdown(); }} />
          {tries === 0 && !pair && <Outline label="0°合わせの練習（罰なし・5秒）" fg={pal.fg} onPress={() => { practice.current = true; setPracticeMsg(''); countdown(); }} />}
          {!!practiceMsg && <Text style={{ color: pal.fg, fontSize: 15, fontWeight: '800', textAlign: 'center' }}>{practiceMsg}</Text>}
        </View>
      );
      break;
    case 'count':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${duoName}、動くな…`}</Prog>
          <Text style={[s.count, { color: fg }]}>{count}</Text>
          <Note fg={fg}>0になった瞬間の向きが0°</Note>
        </ModeCard>
      );
      controls = <Text style={[s.hint, { color: pal.muted }]}>スマホを動かさんといて</Text>;
      break;
    case 'play':
      card = (
        <ModeCard pal={pal} center>
          <View style={s.clock}>
            <Animated.Text style={[s.sec, { color: left <= 3 ? textOn(T.dangerBright, fg) : fg, transform: [{ scale: beat }] }]}>
              {Math.floor(left)}
              {left >= 0.1 && <Text style={s.frac}>.{Math.floor((left % 1) * 10)}</Text>}
              <Text style={s.secUnit}> 秒</Text>
            </Animated.Text>
            <View style={s.pips}>
              {Array.from({ length: SEC }, (_, i) => {
                const now = Math.ceil(left) - 1;
                const col = left <= 3 ? '#ff3b3b' : colorOf(who);
                return (
                  <View key={i} style={[s.pip, { backgroundColor: i < now ? col : alpha('#888888', 0.22) }]}>
                    {i === now && <View style={{ width: `${(left % 1 || 1) * 100}%`, height: '100%', backgroundColor: col }} />}
                  </View>
                );
              })}
            </View>
          </View>
          <View style={s.mid}>
          {manual ? (
            <>
              <Lead fg={fg}>{'傾けんように\nキープ！'}</Lead>
              <Note fg={fg}>{'このスマホでは角度がとられへんので、\n傾いたらみんなで判定して押して'}</Note>
            </>
          ) : (
            <>
              <View style={[s.level, { borderColor: alpha('#888888', 0.4) }]}>
                <View style={s.zoneY} />
                <View style={s.zoneG} />
                <View style={s.ring} />
                <View style={[s.cross, { width: 2, height: '100%' }]} />
                <View style={[s.cross, { height: 2, width: '100%' }]} />
                <Animated.View style={[s.dot, { backgroundColor: lim - angle <= Math.min(0.5, lim / 4) ? '#ff2a2a' : lim - angle <= Math.min(1, lim / 2) ? '#ff8a1a' : '#5bd35b', transform: dot.getTranslateTransform() }]} />
              </View>
              <Text style={[s.deg, { color: fg }]}>
                {angle.toFixed(1)}
                <Text style={s.degSub}>°  / {lim}°</Text>
              </Text>
            </>
          )}
          </View>
        </ModeCard>
      );
      controls = manual ? <BigButton pal={pal} danger label="傾いた！アウト" onPress={out} /> : <Text style={[s.hint, { color: pal.muted }]}>{`${lim}°を超えたら即アウト`}</Text>;
      break;
    case 'out':
      card = (
        <ModeCard pal={pal} center bg="#1a0606" edge="#e8202a">
          <Text style={[s.big, { color: '#ff2a2a' }]}>アウト！</Text>
          {!manual && (
            <Text style={[s.deg, { color: '#f4f4f5' }]}>
              {peak.toFixed(1)}
              <Text style={s.degSub}>° 傾いた</Text>
            </Text>
          )}
          <Note fg="#f4f4f5">{(manual ? 'みんなの判定でアウト' : `${outSec.toFixed(1)}秒で${lim}°を超えた`) + (duo.length > 1 ? `\n${duoName}は2人とも罰` : '')}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} danger label={`${duoName}に罰ガチャ`} onPress={doGacha} />;
      break;
    case 'safe':
      card = (
        <ModeCard pal={pal} center>
          <Text style={[s.big, { color: '#1f9d55' }]}>セーフ！</Text>
          {!manual && (
            <Text style={[s.deg, { color: fg }]}>
              {peak.toFixed(1)}
              <Text style={s.degSub}>° まで（最大）</Text>
            </Text>
          )}
          <Note fg={fg}>{manual ? `${SEC}秒キープ成功。${duoName}は罰なし` : `${SEC}秒キープ成功。${pass + 1}回目の記録は${peak.toFixed(1)}°`}</Note>
        </ModeCard>
      );
      controls = last ? (
        !missed.current && !manual ? (
          pass === 0 ? <BigButton pal={pal} label={`全員セーフ、2回目いくで（${nextName}から）`} onPress={advance} /> : <BigButton pal={pal} label="2回の平均を見る" onPress={showTotal} />
        ) : (
          <RoundEnd pal={pal} next="もう1回戦" onNext={advance} onEnd={() => finish()} />
        )
      ) : (
        <BigButton pal={pal} label={`次は${nextName}`} onPress={advance} />
      );
      break;
    case 'total': {
      const rows = avgRows();
      const mx = Math.max(lim, ...rows.map((r) => r.avg));
      card = (
        <ModeCard pal={pal} center bg="#1a0606" edge="#e8202a">
          <Text style={[s.bigName, { color: '#ff2a2a' }]}>{losers.map((i) => members[i].name).join('と')}</Text>
          <Note fg="#f4f4f5">2回の平均が一番アウトに近かった</Note>
          <View style={s.rank}>
            {rows.map((r) => {
              const worst = losers.includes(r.i);
              return (
                <View key={r.i} style={s.rankRow}>
                  <Text numberOfLines={1} style={[s.rankName, { color: worst ? '#ff2a2a' : '#f4f4f5' }]}>{members[r.i].name}</Text>
                  <View style={s.rankBar}><View style={{ height: '100%', borderRadius: R.sm, width: `${Math.max(4, (r.avg / mx) * 100)}%`, backgroundColor: worst ? '#e8202a' : 'rgba(244,244,245,0.55)' }} /></View>
                  <Text style={[s.rankVal, { color: worst ? '#ff2a2a' : '#f4f4f5' }]}>{r.avg.toFixed(1)}°</Text>
                  <Text style={s.rankSub}>{r.a.map((v) => v.toFixed(1)).join(' / ')}</Text>
                </View>
              );
            })}
          </View>
        </ModeCard>
      );
      controls = <BigButton pal={pal} danger label={`${losers.map((i) => members[i].name).join('と')}に罰ガチャ`} onPress={doGacha} />;
      break;
    }
    case 'batsu':
      card = (
        <DeckStack pal={pal} minHeight={0}>
          <GachaCard pal={pal} members={members} items={gacha} />
        </DeckStack>
      );
      controls = last ? (
        <RoundEnd pal={pal} next={gacha.every((x) => x.lucky) ? 'ラッキー！もう1回戦' : '受け入れてもう1回戦'} onNext={accept} onEnd={endNow} />
      ) : (
        <AcceptButton pal={pal} lucky={!!(gacha.every((x) => x.lucky))} n={gacha.length} next={`次は${nextName}`} onPress={accept} />
      );
      break;
  }

  // ため（ドラムロール）の間は判定を出さへん
  const hv = H.view(pal);
  if (hv) { card = hv.card; controls = hv.controls; }
  return (
    <View style={{ flex: 1, backgroundColor: pal.bg }}>
      <View style={[s.wrap, flipped && { transform: [{ rotate: '180deg' }] }]}>
        <ScoreBar onEnd={() => finish()} pal={pal} members={members} pen={pen} rev={Array(n).fill(false)} doer={phase === 'intro' ? -1 : who} onMenu={() => setMenu(true)} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
        <Animated.View style={{ flex: 1, transform: [{ translateX: Animated.multiply(shake, 3) }] }}>{card}</Animated.View>
        {controls}
      </View>
      {heat > 0 && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(255,30,30,${(heat * heat * 0.22).toFixed(3)})`, zIndex: 9 }]} />}
      <Frame color={frame} />
      {heat > 0 && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 3 + 13 * heat, borderColor: frame, opacity: edge ? 0.9 : 1, zIndex: 10 }]} />}
      <RulesSheet visible={rules} custom={HELP.tilt.rules} onClose={() => setRules(false)} />
      <GameMenu
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        visible={menu}
        meta={`傾けたらアウト・${LEVEL_LABEL[level]}・${tries}回挑戦`}
        rulesSub="このモードの遊び方"
        onRules={() => setRules(true)}
        onEnd={() => finish()}
        onSettings={onSettings}
        onQuit={() => { clear(); onQuit(); }}
        onClose={() => setMenu(false)}
      />
    </View>
  );
}

// 案01(review-11) ○°がピンとこない → 横から見たスマホの絵で「片側が約○ミリ浮いたら」を見せる（幅71mmのスマホ、絵は3倍に大げさ）。Web版 tiltScale と同じ
const TILT_MM: Record<number, number> = { 1: 1, 3: 4, 5: 6 };
function TiltScale({ lim, who, fg }: { lim: number; who: string; fg: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <Text style={{ color: fg, textAlign: 'center' }}>
        <Text style={[s.lim, { fontSize: 30, lineHeight: 38 }]}>{lim}°</Text>
        <Text style={{ fontSize: 15, fontWeight: '900' }}>{` 超えたら${who}`}</Text>
      </Text>
      <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center' }}>
        {[1, 3, 5].map((d) => {
          const on = d === lim;
          return (
            <View key={d} style={{ alignItems: 'center', gap: 2, opacity: on ? 1 : 0.45 }}>
              <Svg width={84} height={37} viewBox="0 0 92 40">
                <Line x1={4} y1={34} x2={88} y2={34} stroke={fg} strokeWidth={2} strokeDasharray="3 3" />
                <Rect x={10} y={26} width={72} height={7} rx={3} fill={on ? C.futsu : C.muted} transform={`rotate(${-d * 3} 10 32)`} />
              </Svg>
              <Text style={{ color: fg }}>
                <Text style={{ fontFamily: F.display, fontSize: on ? 20 : 15 }}>{`${d}°`}</Text>
                <Text style={{ fontSize: on ? 15 : 13, fontWeight: '900' }}>{`＝約${TILT_MM[d]}ミリ`}</Text>
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={{ color: C.muted, fontSize: 13, fontWeight: '900', lineHeight: 19, textAlign: 'center' }}>横から見て、スマホの片側がこれだけ浮いたらアウト（絵は3倍に大げさにしてる）</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 16, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  small: { fontSize: 13, fontWeight: '700', opacity: 0.65, lineHeight: 18, textAlign: 'center' },
  hint: { textAlign: 'center', fontSize: 13, fontWeight: '700' },
  lim: { fontFamily: F.display, fontSize: 40, lineHeight: 50 },
  count: { fontFamily: F.display, fontSize: 130, lineHeight: 140 },
  clock: { width: '100%', alignItems: 'center', gap: 8, paddingTop: 4 },
  sec: { fontFamily: F.display, fontSize: 96, lineHeight: 100, fontVariant: ['tabular-nums'] },
  frac: { fontSize: 40, opacity: 0.55 },
  secUnit: { fontSize: 17, opacity: 0.6 },
  pips: { flexDirection: 'row', gap: 4, width: '100%', maxWidth: 280 },
  pip: { flex: 1, height: 10, borderRadius: 5, overflow: 'hidden' },
  mid: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', gap: 12 },
  level: { width: 240, height: 240, borderRadius: 120, borderWidth: 3, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,42,42,0.16)' },
  zoneY: { position: 'absolute', width: 168, height: 168, borderRadius: 84, backgroundColor: 'rgba(255,210,63,0.24)' },
  zoneG: { position: 'absolute', width: 115, height: 115, borderRadius: 58, backgroundColor: 'rgba(123,227,107,0.3)' },
  ring: { position: 'absolute', width: 120, height: 120, borderRadius: 60, borderWidth: 3, borderStyle: 'dashed', borderColor: '#ff2a2a' },
  cross: { position: 'absolute', backgroundColor: 'rgba(136,136,136,0.25)' },
  dot: { width: 60, height: 60, borderRadius: 30, borderWidth: 2, borderColor: 'rgba(0,0,0,0.25)', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 4 } },
  deg: { fontFamily: F.display, fontSize: 56, lineHeight: 64 },
  degSub: { fontSize: 17, opacity: 0.6 },
  big: { fontFamily: F.display, fontSize: 56, lineHeight: 72 },
  bigName: { fontFamily: F.display, fontSize: 40, lineHeight: 48, textAlign: 'center' },
  rank: { width: '100%', gap: 8, marginTop: 8 },
  rankRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, columnGap: 8 },
  rankName: { width: 84, fontSize: 15, fontWeight: '800' },
  rankBar: { flex: 1, height: 10, borderRadius: R.sm, backgroundColor: 'rgba(244,244,245,0.14)', overflow: 'hidden' },
  rankVal: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rankSub: { width: '100%', paddingLeft: 92, fontSize: 13, fontWeight: '700', color: 'rgba(244,244,245,0.6)' },
  pairSel: { flexDirection: 'row', gap: 8, width: '100%' },
  pairBtn: { flex: 1, paddingVertical: 8, borderRadius: R.md, borderWidth: 1.5, alignItems: 'center' },
  pairText: { fontSize: 13, fontWeight: '900' },
  duo: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  x: { fontFamily: F.display, fontSize: 30, color: C.deep },
});
