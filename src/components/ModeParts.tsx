import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RYUKO, ryukoNote } from '../lib/tonight';
import { PRACTICE, PRACTICE_TURN, iniFit, initialOf } from '../lib/game';
import { Switch } from './Motion';
import React from 'react';
import { AccessibilityInfo, Animated, Dimensions, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './JaText';
import { Haptics } from '../lib/vibe';
import { play } from '../lib/sound';
import { Tap } from './Tap';
import { F, ROLE, alpha, colorOf, R } from '../theme';
import { usePrefs } from '../lib/prefs';
import type { STAGE } from '../theme';
import type { Level, Member, Mode } from '../types';
import { HELP, duoText } from '../lib/help';
import { RulesSheet } from './Stage';
import { Icon, type IconName } from './Icon';
import Svg, { Circle, Ellipse, Line, Rect, Text as SvgText } from 'react-native-svg';

type Pal = (typeof STAGE)[Level];

/** NGワード・投票で使う札（お題札と同じ見た目の箱） */
/** last10: 案46 残り10秒は札のふちを赤く光らせる */
export function ModeCard({ pal, children, center, edge, bg, last10 }: { pal: Pal; children: React.ReactNode; center?: boolean; edge?: string; bg?: string; last10?: boolean }) {
  return <View style={[s.card, { backgroundColor: bg ?? pal.cardBg, borderColor: edge ?? pal.cardEdge }, center && s.center, last10 && s.last10]}>{children}</View>;
}

export function Prog({ fg, children }: { fg: string; children: React.ReactNode }) {
  return <Text style={[s.prog, { color: fg }]}>{children}</Text>;
}
export function Note({ fg, children }: { fg: string; children: React.ReactNode }) {
  return <Text lineBreakStrategyIOS="standard" style={[s.note, { color: fg }]}>{children}</Text>;
}
/** 3・2・1のカウント中の札（useReady とセット。どのモードも同じ見た目） */
export function CountCard({ pal, n, fg, prog, note, bg, edge }: { pal: Pal; n: number; fg: string; prog: string; note?: string; bg?: string; edge?: string }) {
  return (
    <ModeCard pal={pal} center bg={bg} edge={edge}>
      <Prog fg={fg}>{prog}</Prog>
      <Text style={[s.count, { color: fg }]}>{n}</Text>
      {note ? <Note fg={fg}>{note}</Note> : null}
    </ModeCard>
  );
}
/** 案22 「待ってる時」の下の段は全部この形：点線の箱（押すボタンと同じ高さ）＋左に点3つ（ゆっくり点滅） */
export function CountHint({ pal, children, sub }: { pal: Pal; children: React.ReactNode; sub?: string }) {
  const calm = useCalmFlag();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (calm) return;
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1200, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [calm]);
  const dot = (k: number) => (calm ? 0.6 : v.interpolate({ inputRange: [0, 0.15 + k * 0.17, 0.4 + k * 0.17, 1], outputRange: [0.25, 0.25, 1, 0.25], extrapolate: 'clamp' }));
  const fg = typeof children === 'string' ? children.replace(/…$/, '') : children;
  return (
    <View accessibilityRole="text" accessibilityLiveRegion="polite" style={[s.waitBar, { borderColor: alpha(pal.fg.slice(0, 7), 0.28) }]}>
      <View style={{ flexDirection: 'row', gap: 4 }}>{[0, 1, 2].map((k) => <Animated.View key={k} style={[s.waitDot, { backgroundColor: pal.fg, opacity: dot(k) }]} />)}</View>
      <Text lineBreakStrategyIOS="standard" style={[s.waitText, { color: pal.fg }]}>{fg}</Text>
      {sub ? <Text style={[s.countHint, { color: pal.muted }]}>{sub}</Text> : null}
    </View>
  );
}
function useCalmFlag() {
  const [calm, setCalm] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setCalm).catch(() => {}); }, []);
  return calm;
}
export function Lead({ fg, children }: { fg: string; children: React.ReactNode }) {
  return <Text lineBreakStrategyIOS="standard" style={[s.lead, { color: fg }]}>{children}</Text>;
}

export const MODE_TITLE: Record<Mode, string> = { odai: 'アホお題', sugoroku: 'すごろく', memory: '神経衰弱', ito: '価値観ナンバー', gesture: '早押しジェスチャー', homeru: '褒め殺し', ngword: 'NGワード', vote: 'ぶっちゃけ投票', wolf: 'ワードウルフ', pittari: 'ピッタリ予想', tilt: '傾けたらアウト', shake: '全力シェイク', stop: 'ピタッとストップ', rtap: 'ロシアンタップ', yama: '山手線ゲーム', nyok: 'たけのこニョッキ', bpass: '爆弾パス', hilo: 'ハイ&ロー', reflex: '反射神経バトル', voice: '声デカ選手権', blind: '目隠し当て', pocky: 'ポッキーゲーム', tickle: 'こしょばし我慢', hug: 'ハグタイム当て', quiz: '早押し雑学クイズ', face: 'テンション伝言', deko: 'おでこ当て', doubt: 'ダウト', king: '王様ゲーム', draw: 'お絵かき伝言', whack: 'ワニワニタップ', aru: 'したことある？', hiso: 'ひそひそ指名', jiko: '自己紹介ルーレット', icchi: '全員一致ゲーム', door: '20の扉', ogiri: '大喜利', kata: 'カタカナ禁止', dotchi: 'どっち派？', donohen: 'どのへん？', nazo: 'なぞの話', dare: '誰が書いた？', hint: 'ヒントかぶり消し', round3: '3ラウンド伝言', chin: 'チンチロ', sessha: '接写クイズ', gyaku: '逆さまものまね' };

/** 3コマの色：準備→本番→罰 */
/** 38 色の役割：黄・ピンク・赤は意味があるので、説明の番号アイコンは紙色にそろえる */
const KOMA = ['#f4f4f5', '#f4f4f5', '#f4f4f5'];

/** 始める前の説明（どのモードも同じ形）。children に地獄度の説明や時間の選択を入れる */
/** 案06 始める前の「練習」スイッチ（初めて遊ぶゲームの時だけ出て、最初からオン） */
function PracticeSw({ fg, turn }: { fg: string; turn: boolean }) {
  const [on, setOn] = useState(turn ? PRACTICE.turn : PRACTICE.left > 0);
  const flip = () => {
    const v = !on;
    setOn(v);
    if (turn) PRACTICE.turn = v;
    else PRACTICE.left = v ? 1 : 0;
    play('tick');
  };
  return (
    <View style={{ gap: 8 }}>
      <Tap onPress={flip} accessibilityRole="switch" accessibilityState={{ checked: on }} style={[s.prac, !on && s.pracOff]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[s.pracH, { color: fg }]}>{turn ? '最初の1周は練習' : '最初の1回戦は練習'}</Text>
          <Text style={[s.pracS, { color: fg }]}>{turn ? '罰なしで1周回して、やり方を覚える' : '最初の罰ガチャだけ罰なし。やり方を覚える'}</Text>
        </View>
        <Switch on={on} color="#3fbf2f" />
      </Tap>
      <Text style={[s.pracNote, { color: fg }]}>初めて遊ぶゲームの時だけ、最初からオン</Text>
    </View>
  );
}
export function IntroCard({ pal, mode, tag, children }: { pal: Pal; mode: Mode; tag?: string; children?: React.ReactNode }) {
  const fg = pal.cardFg;
  const [rules, setRules] = useState(false);
  const { medley, onMedNext } = usePrefs();
  return (
    <ModeCard pal={pal}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={[s.introTitle, { color: fg }]}>{MODE_TITLE[mode]}</Text>
        {!!tag && <Text style={[s.introTag, { color: fg, borderColor: alpha('#888888', 0.5) }]}>{tag}</Text>}
      </View>
      {/* 08 小さい画面で入りきらん時はスクロールできるように */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 12 }} showsVerticalScrollIndicator>
        {HELP[mode].how.map(([ic, big, sub], k) => (
          <View key={k} style={[s.komaRow, { backgroundColor: alpha('#888888', 0.1) }]}>
            <View style={[s.komaIc, { backgroundColor: KOMA[k] }]}>
              <Icon name={ic as IconName} color="#111214" size={30} />
              <Text style={s.komaNo}>{k + 1}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text lineBreakStrategyIOS="standard" style={[s.komaBig, { color: fg }]}>{duoText(big)}</Text>
              {!!sub && <Text lineBreakStrategyIOS="standard" style={[s.komaSub, { color: fg }]}>{duoText(sub)}</Text>}
            </View>
          </View>
        ))}
        {children}
        {PRACTICE.offer === mode && <PracticeSw fg={fg} turn={PRACTICE_TURN.has(mode)} />}
        {medley && (
          <View style={{ gap: 8, marginTop: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={{ color: fg, fontSize: 12, fontWeight: '900' }}>{`メドレー ${medley.idx + 1} / ${medley.total}`}</Text>
              <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: alpha('#888888', 0.2), overflow: 'hidden' }}>
                <View style={{ width: `${((medley.idx + 1) / medley.total) * 100}%`, height: '100%', borderRadius: 4, backgroundColor: ROLE.info }} />
              </View>
            </View>
            <View style={{ padding: 12, borderRadius: R.md, backgroundColor: alpha('#888888', 0.1) }}>
              <Text style={{ color: fg, fontSize: 12, fontWeight: '700', opacity: 0.65 }}>このあと</Text>
              <Text style={{ color: fg, fontSize: 14, fontWeight: '800' }}>{medley.rest.length ? medley.rest.join(' → ') : '最後のゲーム'}</Text>
            </View>
            {medley.rest.length > 0 && !!onMedNext && (
              <Pressable onPress={onMedNext} hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }} style={{ alignSelf: 'flex-start' }}>
                <Text style={[s.komaMore, { color: fg }]}>このゲームをとばす</Text>
              </Pressable>
            )}
          </View>
        )}
        <Pressable onPress={() => setRules(true)} hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }} style={{ alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Text style={[s.komaMore, { color: fg }]}>細かいルール</Text>
          <Icon name="next" size={14} color={fg} />
        </Pressable>
      </ScrollView>
      <RulesSheet visible={rules} custom={HELP[mode].rules} onClose={() => setRules(false)} />
    </ModeCard>
  );
}

/** 地獄度の説明の箱 */
export function LevelBox({ pal, text, note }: { pal: Pal; text: string; note?: string }) {
  return (
    <View style={[s.lvBox, { backgroundColor: alpha(pal.cardEdge, 0.16) }]}>
      <Text style={[s.lvText, { color: pal.cardFg }]}>{duoText(text)}</Text>
      {!!note && <Text style={[s.lvNote, { color: pal.cardFg }]}>{note}</Text>}
    </View>
  );
}

/** 大きい丸と名前（「〇〇だけ見て」など、スマホを渡す時の画面） */
/** compact：小さい画面用に丸と名前を小さく（案6 自己紹介の札がSEで切れる） */
export function HandWho({ members, i, sub, fg, compact }: { members: Member[]; i: number; sub?: string; fg: string; compact?: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: compact ? 6 : 12 }}>
      <View style={[s.handDot, { backgroundColor: colorOf(i) }, compact && { width: 40, height: 40, borderRadius: 20 }]}>
        <Text style={[s.handDotText, iniFit(initialOf(members, i)), compact && { fontSize: 18 }]}>{initialOf(members, i)}</Text>
      </View>
      <Text style={[s.handName, { color: fg }, compact && { fontSize: 24, lineHeight: 32 }]} numberOfLines={1} adjustsFontSizeToFit>{members[i].name}</Text>
      {!!sub && <Text style={[s.handSub, { color: fg }]}>{sub}</Text>}
    </View>
  );
}

/**
 * 番の交代（タップなし）：前の札がシュッと左へ飛んで、次の人の名前つき札が右からすべって来る。
 * 名前は1秒ほどで消えてお題になる。k が変わるたびに1回だけ動く（0 なら何もせん）
 */
export function DealIn({ k, name, initial, color, ghost, onDone, children }: { k: number; name: string; initial: string; color: string; ghost?: React.ReactNode; onDone?: () => void; children: React.ReactNode }) {
  const W = Dimensions.get('window').width;
  const inV = useRef(new Animated.Value(1)).current;
  const outV = useRef(new Animated.Value(1)).current;
  const coverV = useRef(new Animated.Value(0)).current;
  const [cover, setCover] = useState(false);
  const [gh, setGh] = useState<React.ReactNode>(null);
  // 描画の前に位置をリセットして、お題が一瞬見えてしまわんようにする
  useLayoutEffect(() => {
    if (!k) return;
    let alive = true;
    let t: ReturnType<typeof setTimeout> | undefined;
    setCover(true);
    setGh(ghost ?? null);
    coverV.setValue(1);
    inV.setValue(0);
    outV.setValue(0);
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (!alive) return;
      inV.setValue(reduce ? 1 : 0);
      outV.setValue(reduce ? 1 : 0);
      if (!reduce) {
        Animated.timing(inV, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
        Animated.timing(outV, { toValue: 1, duration: 450, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => alive && setGh(null));
      } else setGh(null);
      t = setTimeout(() => {
        Animated.timing(coverV, { toValue: 0, duration: 350, useNativeDriver: true }).start(() => {
          if (!alive) return;
          setCover(false);
          onDone?.();
        });
      }, 1050);
    });
    return () => { alive = false; if (t) clearTimeout(t); };
  }, [k]);
  if (!k) return <>{children}</>;
  const inStyle = { transform: [{ translateX: inV.interpolate({ inputRange: [0, 1], outputRange: [W * 1.1, 0] }) }, { rotate: inV.interpolate({ inputRange: [0, 1], outputRange: ['12deg', '0deg'] }) }] };
  const outStyle = { opacity: outV.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateX: outV.interpolate({ inputRange: [0, 1], outputRange: [0, -W * 1.25] }) }, { rotate: outV.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-16deg'] }) }] };
  return (
    <View style={{ flex: 1 }} pointerEvents={cover ? 'none' : 'auto'}>
      <Animated.View style={[{ flex: 1 }, inStyle]}>
        {children}
        {cover && (
          <Animated.View style={[s.dealCover, { backgroundColor: color, opacity: coverV }]} accessibilityLabel={`次は${name}。スマホ渡してな`}>
            <Text style={s.hoNext}>次は</Text>
            <View style={[s.dealDot, { backgroundColor: '#111214' }]}>
              <Text style={[s.dealDotText, { color }]}>{initial}</Text>
            </View>
            <Text style={s.dealName} numberOfLines={1} adjustsFontSizeToFit>{name}</Text>
            <View style={s.hoPassBox}><Icon name="handoff" color="#111214" size={20} /><Text style={s.hoPass}>スマホ渡してな</Text></View>
          </Animated.View>
        )}
      </Animated.View>
      {!!gh && <Animated.View style={[StyleSheet.absoluteFill, outStyle]} pointerEvents="none">{gh}</Animated.View>}
    </View>
  );
}

/** 番の交代画面：画面ぜんぶをその人の色にして「スマホ渡してな」。タップで札へ */
export function Handoff({ members, i, left, right, label, onGo }: { members: Member[]; i: number; left: string; right: string; label: string; onGo: () => void }) {
  const n = members.length;
  const after = [1, 2].slice(0, n - 1).map((k) => (i + k) % n);
  const ink = '#111214';
  return (
    <Pressable onPress={() => { play('pop'); onGo(); }} style={[s.ho, { backgroundColor: colorOf(i) }]} accessibilityRole="button" accessibilityLabel={`次は${members[i].name}。${label}`}>
      <View style={s.hoTop}>
        <Text style={s.hoTopText}>{left}</Text>
        <Text style={s.hoTopText}>{right}</Text>
      </View>
      <View style={s.hoMid}>
        <Text style={s.hoNext}>次は</Text>
        <View style={[s.hoDot, { backgroundColor: ink }]}>
          <Text style={[s.hoDotText, { color: colorOf(i) }]}>{initialOf(members, i)}</Text>
        </View>
        <Text style={s.hoName} numberOfLines={1} adjustsFontSizeToFit>{members[i].name}</Text>
        <View style={s.hoPassBox}><Icon name="handoff" color="#111214" size={22} /><Text style={s.hoPass}>スマホ渡してな</Text></View>
      </View>
      <View style={s.hoBtn}>
        <Text style={s.hoBtnText}>{label}</Text>
      </View>
      <View style={s.hoAfter}>
        <Text style={[s.hoAfterText, { opacity: 0.6 }]}>そのあと</Text>
        {after.map((j, k) => (
          <View key={j} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {k > 0 && <View style={{ opacity: 0.6 }}><Icon name="next" size={12} color="#111214" /></View>}
            <View style={[s.hoAv, { backgroundColor: colorOf(j) }]}>
              <Text style={s.hoAvText}>{initialOf(members, j)}</Text>
            </View>
            <Text style={s.hoAfterText}>{members[j].name}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

/** 最初の人を決めるルーレット。名前を順に光らせて、だんだん遅くなって1人に止まる */
export function Roulette({ members, fg, onDone, tick }: { members: Member[]; fg: string; onDone: (i: number) => void; tick?: () => void }) {
  const n = members.length;
  const [idx, setIdx] = useState(0);
  const [hit, setHit] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const goal = Math.floor(Math.random() * n);
    const base = 16 + Math.floor(Math.random() * n);
    const steps = base + ((goal - (base % n) + n) % n);
    let k = 0;
    const step = () => {
      setIdx(k % n);
      tick?.();
      if (k >= steps) {
        timer.current = setTimeout(() => {
          setHit(true);
          onDone(k % n);
        }, 450);
        return;
      }
      k++;
      const p = k / steps;
      timer.current = setTimeout(step, 55 + p * p * 330);
    };
    step();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  const cols = n <= 4 ? 2 : n <= 6 || n === 9 ? 3 : 4;
  return (
    <View style={s.tiles}>
      {members.map((m, i) => {
        const on = i === idx;
        return (
          <View key={i} style={[s.roul, { width: `${100 / cols - 2}%` as const, borderColor: on ? colorOf(i) : alpha('#888888', 0.3), backgroundColor: on ? alpha(colorOf(i).length === 7 ? colorOf(i) : '#888888', 0.22) : 'transparent', transform: [{ scale: on ? (hit ? 1.1 : 1.05) : 1 }] }]}>
            <View style={[s.roulDot, { backgroundColor: colorOf(i), opacity: on ? 1 : 0.45 }]}>
              <Text style={[s.roulDotText, iniFit(initialOf(members, i))]}>{initialOf(members, i)}</Text>
            </View>
            <Text style={[s.roulName, { color: fg, opacity: on ? 1 : 0.55 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{m.name}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** 名前のタイル（押す用）。count を渡すと右下に小さく出す */
/** カードの文字色から、人ボタンの中身の色を決める（ゆるめ・普通＝白、地獄＝赤黒にクリーム文字、夜＝うっすら） */
export function tileColors(fg: string) {
  if (fg === '#ff2a2a') return { bg: '#241414', fg: '#f4f4f5' };
  const h = fg.length === 7 ? fg : '#ffffff';
  const lum = (parseInt(h.slice(1, 3), 16) * 299 + parseInt(h.slice(3, 5), 16) * 587 + parseInt(h.slice(5, 7), 16) * 114) / 1000;
  return lum < 128 ? { bg: '#ffffff', fg } : { bg: 'rgba(255,255,255,0.07)', fg };
}

/** 人を選ぶボタン：本人の色の枠と下の厚み＋頭文字の丸。押したら沈む */
export function NameTiles({ members, list, fg, onPress, count, cols = 2, fill }: { members: Member[]; list: number[]; fg: string; onPress: (i: number) => void; count?: (i: number) => string; cols?: number; /** 残りの高さいっぱいに縦に伸ばす（1列） */ fill?: boolean }) {
  // 案51・59 名前ボタンはその人の色のべた塗りステッカー（ふち取り・下線・丸いイニシャルをやめた）。2列で大きく
  return (
    <View style={[s.tiles, { gap: 12 }, fill && { flex: 1, flexDirection: 'column', flexWrap: 'nowrap' }]}>
      {list.map((i) => (
        <Tap key={i} onPress={() => onPress(i)} style={({ pressed }) => [s.nameTile, { width: `${100 / cols - 3}%` as const, backgroundColor: colorOf(i) }, fill && { width: '100%', flex: 1 }, pressed && s.nameTileDown]}>
          <Text style={[s.nameTileText, fill && { fontSize: 24 }]} numberOfLines={1} adjustsFontSizeToFit>{members[i].name}</Text>
          {count && !!count(i) && <Text style={s.nameTileCount}>{count(i)}</Text>}
        </Tap>
      ))}
    </View>
  );
}

/** 案60 スマホの置き方の絵：机の真ん中にスマホ、まわりに人数ぶんの丸（クイズ・反射神経・ニョッキ共通） */
export function TableArt({ members, fg, size = 220 }: { members: Member[]; fg: string; size?: number }) {
  const n = members.length;
  const pts = members.map((_, i) => { const a = ((-90 + (360 / n) * (i + 0.5)) * Math.PI) / 180; return [50 + 40 * Math.cos(a), 50 + 38 * Math.sin(a)] as const; });
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="スマホを真ん中に置いて、自分に近い角に指を置く" style={{ alignSelf: 'center' }}>
      <Ellipse cx={50} cy={50} rx={46} ry={42} fill={fg} opacity={0.1} />
      {pts.map(([x, y], i) => <Line key={i} x1={x} y1={y} x2={50} y2={50} stroke={fg} strokeWidth={1.2} strokeDasharray="1.5 3" opacity={0.45} />)}
      <Rect x={42} y={36} width={16} height={28} rx={3.5} fill="#fff" stroke="#111214" strokeWidth={3} />
      {pts.map(([x, y], i) => (
        <React.Fragment key={i}>
          <Circle cx={x} cy={y} r={6.5} fill={colorOf(i)} stroke="#111214" strokeWidth={1.5} />
          <SvgText x={x} y={y + 2.4} textAnchor="middle" fontSize={7} fontWeight="900" fill="#111214">{Array.from(initialOf(members, i))[0] ?? ''}</SvgText>
        </React.Fragment>
      ))}
    </Svg>
  );
}

/** 名前 → ワード の一覧 */
export function WordList({ members, words, skip, fg, big, compact }: { members: Member[]; words: string[]; skip?: number; fg: string; /** 大きめ（覚える画面用） */ big?: boolean; /** 人数が多い時の2列（長押ししたまま全部見えるように） */ compact?: boolean }) {
  if (compact) {
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {members.map((m, j) =>
          j === skip ? null : (
            <View key={j} style={[s.wordCell, { borderLeftColor: colorOf(j), backgroundColor: alpha(fg.length === 7 ? fg : '#111214', 0.07) }]}>
              <Text style={[s.wordName, { color: fg, fontSize: 12 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{m.name}</Text>
              <Text style={[s.word, { color: fg, fontSize: 16 }]} numberOfLines={2}>{words[j]}</Text>
              {!!ryukoNote(words[j]) && <Text style={{ color: fg, opacity: 0.7, fontSize: 11, fontWeight: '700' }} numberOfLines={2}>{`${RYUKO.year}年の流行語`}</Text>}
            </View>
          ),
        )}
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      {members.map((m, j) =>
        j === skip ? null : (
          <View key={j} style={[s.wordRow, big && { paddingVertical: 20 }, { borderLeftColor: colorOf(j), backgroundColor: alpha(fg.length === 7 ? fg : '#111214', 0.07) }]}>
            <Text style={[s.wordName, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{m.name}</Text>
            <View style={{ flexShrink: 1, alignItems: 'flex-end' }}>
              <Text style={[s.word, big && { fontSize: 32 }, { color: fg, textAlign: 'right' }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.5}>{words[j]}</Text>
              {!!ryukoNote(words[j]) && <Text style={{ color: fg, opacity: 0.7, fontSize: 12, fontWeight: '700', textAlign: 'right' }}>{`${RYUKO.year}年の流行語：${ryukoNote(words[j])}`}</Text>}
            </View>
          </View>
        ),
      )}
    </View>
  );
}

/** 長押ししてる間だけ中身が見える目隠し（スマホを渡して1人だけ見る画面用） */
/** 案48 札のどこを押しても見える（押してる間だけ）。説明の文 note は「カードのどこ押してもOK」の下に出す */
export function Peek({ fg, children, note }: { fg: string; children: React.ReactNode; note?: string }) {
  const [on, setOn] = useState(false);
  const v = useRef(new Animated.Value(0)).current;
  const press = (x: boolean) => {
    setOn(x);
    if (x) {
      play('flip');
      Haptics.selectionAsync().catch(() => {});
      v.setValue(0);
      Animated.spring(v, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }).start();
    }
  };
  const line = alpha(fg.length === 7 ? fg : '#111214', 0.35);
  return (
    <Pressable onPressIn={() => press(true)} onPressOut={() => press(false)} accessibilityRole="button" accessibilityLabel="押してる間だけ見える" style={s.peek}>
      <Animated.View style={{ alignSelf: 'stretch', opacity: on ? 1 : 0, transform: [{ perspective: 800 }, { rotateX: v.interpolate({ inputRange: [0, 1], outputRange: ['-70deg', '0deg'] }) }] }}>{children}</Animated.View>
      {!on && (
        <View style={[StyleSheet.absoluteFill, s.peekCover, { borderColor: line, backgroundColor: alpha(fg.length === 7 ? fg : '#111214', 0.06) }]}>
          <Icon name="eye" color={fg} size={52} />
          <Text style={[s.peekText, { color: fg }]}>{'ここを押してる間\nだけ見える'}</Text>
          <Text style={[s.peekSub, { color: fg }]}>カードのどこ押してもOK</Text>
          {!!note && <Text style={[s.peekNote, { color: fg }]}>{note}</Text>}
        </View>
      )}
    </Pressable>
  );
}

/** 枠だけのボタン（2番目に大事な操作） */
export function Outline({ label, fg, onPress, style }: { label: string; fg: string; onPress: () => void; style?: object }) {
  return (
    <Tap onPress={onPress} style={({ pressed }) => [s.outline, { borderColor: alpha(fg.length === 7 ? fg : '#f4f4f5', 0.35), opacity: pressed ? 0.7 : 1 }, style]}>
      <Text style={[s.outlineText, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
    </Tap>
  );
}

export const ms = StyleSheet.create({
  display: { fontFamily: F.display },
});

const s = StyleSheet.create({
  prac: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 2, borderColor: 'rgba(63,191,47,0.55)', backgroundColor: 'rgba(124,240,107,0.18)' },
  pracOff: { borderColor: 'rgba(136,136,136,0.3)', backgroundColor: 'transparent' },
  pracH: { fontSize: 16, fontWeight: '900' },
  pracS: { fontSize: 12, fontWeight: '700', opacity: 0.75 },
  pracNote: { fontSize: 12, opacity: 0.7, textAlign: 'center' },
  card: { flex: 1, borderRadius: R.xl, borderWidth: 2, padding: 20, gap: 12, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  last10: { borderColor: '#e21d27', borderWidth: 4, shadowColor: '#e21d27', shadowOpacity: 0.7, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } },
  prog: { fontSize: 12, fontWeight: '900', letterSpacing: 1, opacity: 0.65, textAlign: 'center' },
  note: { fontSize: 12, fontWeight: '700', opacity: 0.7, lineHeight: 20, textAlign: 'center' },
  lead: { fontFamily: F.display, fontSize: 24, lineHeight: 36, textAlign: 'center' },
  count: { fontFamily: F.display, fontSize: 130, lineHeight: 140 },
  countHint: { textAlign: 'center', fontSize: 12, fontWeight: '700' },
  waitBar: { minHeight: 58, borderWidth: 2, borderStyle: 'dashed', borderRadius: R.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, flexWrap: 'wrap' },
  waitDot: { width: 6, height: 6, borderRadius: 3 },
  waitText: { fontSize: 14, fontWeight: '900', textAlign: 'center', opacity: 0.85 },
  handDot: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  handDotText: { fontFamily: F.display, fontSize: 32, color: '#111214' },
  handName: { fontFamily: F.display, fontSize: 40, maxWidth: '100%' },
  handSub: { fontSize: 16, fontWeight: '900' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { minHeight: 58, borderRadius: R.lg, borderWidth: 2, borderBottomWidth: 6, paddingHorizontal: 8, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  tileDown: { borderBottomWidth: 3, marginTop: 3 },
  nameTile: { minHeight: 66, borderRadius: 14, borderWidth: 2.5, borderColor: '#111214', borderBottomWidth: 5, paddingHorizontal: 8, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', gap: 2 },
  nameTileDown: { borderBottomWidth: 2.5, transform: [{ translateY: 2.5 }] },
  nameTileText: { color: '#111214', fontSize: 20, fontWeight: '900', textAlign: 'center', maxWidth: '100%' },
  nameTileCount: { color: '#111214', fontSize: 12, fontWeight: '900', opacity: 0.75 },
  tileDot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tileIni: { fontSize: 14, fontWeight: '900', color: '#111214' },
  tileName: { fontSize: 16, fontWeight: '900' },
  tileCount: { fontSize: 12, fontWeight: '900', opacity: 0.7, alignSelf: 'flex-end' },
  wordCell: { width: '48.5%', paddingVertical: 8, paddingHorizontal: 12, borderRadius: R.md, borderLeftWidth: 5 },
  peek: { alignSelf: 'stretch', flexGrow: 1, minHeight: 200, justifyContent: 'center', alignItems: 'center' },
  peekCover: { borderRadius: R.lg, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  peekText: { fontSize: 24, fontWeight: '900', lineHeight: 36, textAlign: 'center' },
  peekSub: { fontSize: 14, fontWeight: '900', opacity: 0.75 },
  peekNote: { fontSize: 12, fontWeight: '700', opacity: 0.7, lineHeight: 20, textAlign: 'center', marginTop: 4 },
  wordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: R.lg, borderLeftWidth: 6 },
  wordName: { fontWeight: '900', fontSize: 14, flexShrink: 1 },
  word: { fontFamily: F.display, fontSize: 24 },
  introTitle: { fontFamily: F.display, fontSize: 24 },
  introTag: { fontSize: 12, fontWeight: '900', borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  ho: { ...StyleSheet.absoluteFill, zIndex: 30, paddingHorizontal: 24, paddingTop: 20, paddingBottom: 24 },
  hoTop: { flexDirection: 'row', justifyContent: 'space-between' },
  hoTopText: { fontWeight: '900', fontSize: 14, color: '#111214', opacity: 0.75 },
  hoMid: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  hoNext: { fontWeight: '900', fontSize: 24, letterSpacing: 4, color: '#111214' },
  hoDot: { width: 140, height: 140, borderRadius: 70, alignItems: 'center', justifyContent: 'center' },
  hoDotText: { fontFamily: F.display, fontSize: 70 },
  hoName: { fontFamily: F.display, fontSize: 76, lineHeight: 90, color: '#111214', maxWidth: '100%' },
  hoPassBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(17,18,20,0.12)', paddingVertical: 8, paddingHorizontal: 20, borderRadius: 999 },
  hoPass: { fontWeight: '900', fontSize: 16, color: '#111214' },
  hoBtn: { backgroundColor: '#111214', borderRadius: R.xl, paddingVertical: 20, alignItems: 'center' },
  hoBtnText: { fontFamily: F.display, fontSize: 24, color: '#ffffff' },
  hoAfter: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 16, flexWrap: 'wrap' },
  hoAfterText: { fontWeight: '900', fontSize: 14, color: '#111214' },
  hoAv: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#111214' },
  hoAvText: { fontWeight: '900', fontSize: 12, color: '#111214' },
  dealCover: { ...StyleSheet.absoluteFill, borderRadius: R.xl, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
  dealDot: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center' },
  dealDotText: { fontFamily: F.display, fontSize: 56 },
  dealName: { fontFamily: F.display, fontSize: 56, lineHeight: 72, color: '#111214', maxWidth: '100%' },
  komaRow: { flexDirection: 'row', gap: 16, alignItems: 'center', borderRadius: R.lg, paddingVertical: 12, paddingHorizontal: 12 },
  komaIc: { width: 58, height: 58, borderRadius: R.lg, alignItems: 'center', justifyContent: 'center' },
  komaNo: { position: 'absolute', left: -7, top: -7, width: 24, height: 24, borderRadius: 12, overflow: 'hidden', backgroundColor: '#111214', color: '#ffffff', fontFamily: F.display, fontSize: 12, lineHeight: 24, textAlign: 'center' },
  komaBig: { fontSize: 20, lineHeight: 26, fontWeight: '900' },
  komaSub: { fontSize: 12, lineHeight: 18, fontWeight: '700', opacity: 0.62 },
  komaMore: { fontSize: 12, fontWeight: '900', opacity: 0.7, textDecorationLine: 'underline', paddingVertical: 4 },
  lvBox: { borderRadius: R.md, paddingVertical: 12, paddingHorizontal: 16, gap: 2 },
  lvText: { fontSize: 14, fontWeight: '900' },
  lvNote: { fontSize: 12, fontWeight: '700', opacity: 0.75 },
  roul: { borderWidth: 2, borderRadius: R.lg, paddingVertical: 12, paddingHorizontal: 4, alignItems: 'center', gap: 4 },
  roulDot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  roulDotText: { fontFamily: F.display, fontSize: 20, color: '#111214' },
  roulName: { fontSize: 12, fontWeight: '900' },
  outline: { flex: 1, borderWidth: 1.5, borderRadius: R.md, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center' },
  outlineText: { fontWeight: '900', fontSize: 14 },
});
