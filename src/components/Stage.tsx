import type { ComponentRef } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TonightLines } from './TonightBits';
import batsuJson from '../data/batsu.json';
const QUIPS: string[] = batsuJson.quip;
import { isCalm, Plus1, RollNum } from './Motion';
import { Tap } from './Tap';
import { Haptics } from '../lib/vibe';
import { play } from '../lib/sound';
import type React from 'react';
import { Alert, Animated, Easing, Modal, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from './JaText';
import { CountHint } from './ModeParts'; // 案22 待ってる時の形（ModeParts も Stage を使うけど、描く時に読むので大丈夫）
import { HELPST, PASS, clearText, helpCheck, doubleSegments, iniFit, initialOf, isDuel, isSituational, mustPick, needsPick, othersOf, passItem, penHead } from '../lib/game';
import type { TurnFlow } from '../lib/useTurnFlow';
import { usePrefs } from '../lib/prefs';
import { TEAM } from '../lib/extras';
import { useSeen } from '../lib/coach';
import { CARD_LOOK, DIM, DIM_BTN, F, MOTION, ROLE, STAGE, alpha, colorOf, disabledBox, disabledText, R, SH } from '../theme';
import { isClockPaused } from '../lib/useCountdown';
import type { Bomb, Card, GachaItem, Level, Member, Rule, Segment } from '../types';
import type { BatsuPick } from '../lib/game';
import { Angel, BombArt, Capsule, Coin, Crown, Fuse, GACHA_MS, GachaMachine, Skull, TwinSkulls } from './Fx';
import { Icon, type IconName } from './Icon';
import { HELP, duoText } from '../lib/help';
import { capOf, isSpun, markSpun, useLive } from '../lib/live';
import { flyFx, releaseCue, spreadFx } from '../lib/fx';
import Svg, { Circle, Path } from 'react-native-svg';
import { setClockPaused, useClockHold } from '../lib/useCountdown';
import { CAP_COLOR, CamButton, RareLabel, SpinWait } from './Live';
import { wrapSegments } from '../lib/jawrap';

type Pal = (typeof STAGE)[Level];

/** お題の文章。名前はその人の色でマーカーを引く */
export function SegText({ segments: raw, style, underline, fit }: { segments: Segment[]; style?: object; underline?: boolean; /** 札からはみ出す時は自動で縮める */ fit?: boolean }) {
  const segments = useMemo(() => wrapSegments(raw), [raw]); // 読みやすい切れ目だけで折り返す
  return (
    <Text style={style} lineBreakStrategyIOS="standard" {...(fit ? { adjustsFontSizeToFit: true, numberOfLines: 9, minimumFontScale: 0.45 } : null)}>
      {segments.map((s, i) => {
        if (s.x2 === 'old') return <Text key={i} style={{ color: '#ff6b62', textDecorationLine: 'line-through', textDecorationColor: '#ff2a2a', fontSize: 12 * ((StyleSheet.flatten(style as object) as { fontSize?: number })?.fontSize ?? 20) }}>{s.text}</Text>;
        if (s.x2 === 'new') return <Text key={i} style={{ color: '#ffd23f', backgroundColor: 'rgba(255,42,42,0.32)' }}>{` ${s.text} `}</Text>;
        if (!s.hl) return <Text key={i}>{s.text}</Text>;
        const col = s.who !== undefined ? colorOf(s.who) : ROLE.turn;
        return (
          <Text
            key={i}
            style={{ textDecorationLine: 'underline', textDecorationColor: col }}
          >
            {s.text}
          </Text>
        );
      })}
    </Text>
  );
}

/** 画面のフチ。いまの番の人の色で光る */
export function Frame({ color }: { color: string }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frame, { borderColor: color, shadowColor: color }]} />;
}

/** 上のバー：左に罰スコアの顔アイコン列、右に「⋯」メニュー */
export function ScoreBar({
  pal, members, pen, rev, doer, onMenu, flipped, onFlip, onEnd, onUndo,
}: { pal: Pal; members: Member[]; pen: number[]; rev: boolean[]; doer: number; onMenu: () => void; flipped?: boolean; onFlip?: () => void; onEnd?: () => void; /** 1手戻す（戻せる時だけ渡す） */ onUndo?: () => void }) {
  // 「結果」ボタン：うっかり押しても終わらんように「もう結果出す？」の確認を出す
  const { medley, onMedNext } = usePrefs();
  const medMid = !!medley && medley.rest.length > 0 && !!onMedNext;
  // おまかせメドレー中は「結果」の代わりに「次へ」（最後のゲームだけ結果）
  const pressMed = () => {
    if (!medley || !onMedNext) return;
    Alert.alert('次のゲームへ進む？', `次は「${medley.rest[0]}」。今の罰はそのまま引き継ぐ`, [
      { text: 'まだ続ける', style: 'cancel' },
      { text: '次へ進む', onPress: onMedNext },
    ]);
  };
  const pressEnd = () => {
    if (!onEnd) return;
    // 確認を出してる間は時計も止める（閉じ方が何通りあっても1回だけ戻す）
    let held = true;
    const release = () => {
      if (held) setClockPaused(false);
      held = false;
    };
    setClockPaused(true);
    Alert.alert(
      'もう結果出す？',
      'ゲームはここで終わり。罰が一番多い人を発表するで',
      [
        { text: 'まだ続ける', style: 'cancel', onPress: release },
        { text: '結果発表する', onPress: () => { release(); onEnd(); } },
      ],
      { onDismiss: release },
    );
  };
  const { width } = useWindowDimensions();
  const [all, setAll] = useState(false);
  // メンバーの出入りで引き継いだ罰を足して出す。チーム戦は顔の下に赤・青の線
  const { carry, teams, livePen } = usePrefs();
  if (livePen) livePen.current = pen;
  if (carry?.some((v) => v)) pen = pen.map((v, i) => v + (carry[i] ?? 0));
  // 右のボタン（結果・⋯）をよけて、入る人数だけ顔を出す。上下反転・向かい合わせは⋯の中。入りきらん分は「…」にまとめる
  // 結果 74px・⋯ 37px（＋すき間6px）、顔1人 34px＋すき間6px
  // 案19 全ゲームで同じ並び：丸・戻す・結果・⋯。戻すは押せへん時も薄くして置いとく。丸は30px＋すき間6px
  const fit = Math.max(2, Math.floor((Math.min(width, 560) - 32 - (onEnd ? 80 : 0) - 64 - 50 - 8 + 6) / 36));
  let shown = members.map((_, i) => i);
  if (members.length > fit) {
    shown = shown.slice(0, fit - 1);
    if (doer >= 0 && !shown.includes(doer)) shown[shown.length - 1] = doer; // 今の番の人は必ず見せる
  }
  // 罰が一番多い人に王冠（同点なら全員）。入りきらん時も王冠の人は顔を出す
  const maxPen = Math.max(...pen);
  const kings = maxPen > 0 ? pen.map((v, i) => (v === maxPen ? i : -1)).filter((i) => i >= 0) : [];
  if (members.length > fit) {
    kings.forEach((k) => {
      if (shown.includes(k) || shown.length < 2) return;
      const slot = shown.length - (shown[shown.length - 1] === doer ? 2 : 1);
      if (slot >= 0 && shown[slot] !== doer) shown[slot] = k;
    });
  }
  const hidden = members.length - shown.length;
  const ranking = members.map((m, i) => ({ m, i, n: pen[i] })).sort((a, b) => b.n - a.n);
  return (
    <View style={styles.bar}>
      <View style={[styles.score, { flex: 1, flexDirection: 'row', overflow: 'hidden', paddingTop: 16 }]}>
        {shown.map((i) => (
          <Bump key={i} who={i} n={pen[i]} label={`${members[i].name}${i === doer ? '、今やる人' : ''}、罰${pen[i]}回`} style={[styles.av, { backgroundColor: colorOf(i) }, i === doer && { borderWidth: 3 }]} big={i === doer}
            badge={pen[i] > 0 ? (
              <View style={[styles.cnt, { borderColor: pal.bg }]}>
                <RollNum n={`×${pen[i]}`} style={styles.cntText} />
              </View>
            ) : undefined}>
            {kings.includes(i) && <View style={{ position: 'absolute', top: 2, left: 0, right: 0, alignItems: 'center' }} pointerEvents="none"><Crown size={18} /></View>}
            {teams && teams[i] != null && <View style={[styles.teamLine, { backgroundColor: TEAM[teams[i]].color }]} />}
            <Text style={[styles.avText, iniFit(initialOf(members, i))]}>{initialOf(members, i)}</Text>
            {rev[i] && (
              <View style={[styles.rvDot, { backgroundColor: pal.fg }]}>
                <Icon name="rev" size={11} color={pal.bg} />
              </View>
            )}
          </Bump>
        ))}
        {hidden > 0 && (
          <Tap onPress={() => setAll(true)} accessibilityLabel={`全員の罰を見る（ほか${hidden}人）`} style={[styles.av, { backgroundColor: pal.chip, borderColor: pal.muted }]}>
            <Text style={[styles.avText, { color: pal.fg, fontSize: 12 }]}>{`+${hidden}`}</Text>
          </Tap>
        )}
      </View>
      {(
        <Tap onPress={onUndo ?? (() => {})} disabled={!onUndo} accessibilityLabel={onUndo ? '1手戻す' : '1手戻す（いまは戻せへん）'} accessibilityState={{ disabled: !onUndo }} style={[styles.undoBtn, { backgroundColor: pal.chip }, !onUndo && { opacity: 0.3 }]}>
          <Icon name="undo" color={pal.fg} size={16} />
          <Text style={{ fontSize: 14, fontWeight: '900', color: pal.fg }}>戻す</Text>
        </Tap>
      )}
      {onEnd && (
        <Tap onPress={medMid ? pressMed : pressEnd} accessibilityLabel={medMid ? '次のゲームへ' : '結果発表'} style={[styles.endBtn, { backgroundColor: pal.chip }]}>
          <Icon name={medMid ? 'next' : 'flag'} color={pal.fg} size={16} />
          <Text style={{ fontSize: 14, fontWeight: '900', color: pal.fg }}>{medMid ? '次へ' : '結果'}</Text>
        </Tap>
      )}
      <Tap onPress={onMenu} accessibilityLabel="メニュー" style={[styles.menuBtn, { backgroundColor: pal.chip }]}>
        <Icon name="more" color={pal.fg} size={20} />
      </Tap>
      <Modal visible={all} transparent animationType="slide" onRequestClose={() => setAll(false)}>
        <Pressable style={styles.sheetBack} onPress={() => setAll(false)}>
          <Pressable style={[styles.sheet, { maxHeight: '88%' }]} onPress={() => {}}>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              <Text style={styles.sheetTitle}>全員の罰</Text>
              {ranking.map((r, k) => (
                <View key={r.i} style={[styles.ruleItem, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
                  <Text style={[styles.ruleItemHead, { width: 22 }]}>{k + 1}</Text>
                  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colorOf(r.i) }} />
                  <Text style={[styles.ruleItemHead, { flex: 1 }]} numberOfLines={1}>{r.m.name}{r.i === doer ? '（いまの番）' : ''}</Text>
                  <Text style={styles.ruleItemHead}>{r.n}</Text>
                </View>
              ))}
              <Tap onPress={() => setAll(false)} style={styles.sheetGhost}>
                <Text style={styles.sheetGhostText}>閉じる</Text>
              </Tap>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/** 罰が増えた時にポンと跳ねる顔アイコン */
/** 案28 罰ガチャの間は顔アイコンの「罰+1」を遅らせる（札から飛んできて着いた時にポン）。GachaCard が描く時に決める */
let flyAt = 0;
/** 顔アイコンの場所（「罰+1」が飛んでいく先） */
const avRefs: Record<number, ComponentRef<typeof View> | null> = {};
function Bump({ n, style, big, label, children, badge, who }: { n: number; style: object; big?: boolean; /** 読み上げ用 */ label?: string; children: React.ReactNode; /** 罰の数（飛んでくるまで隠す） */ badge?: React.ReactNode; who?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const plus = useRef(new Animated.Value(1)).current;
  const prev = useRef(n);
  const [wait, setWait] = useState(false);
  useEffect(() => {
    if (n > prev.current) {
      const go = () => {
        setWait(false);
        v.setValue(0);
        if (!isCalm()) { plus.setValue(0); Animated.timing(plus, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }
        Animated.sequence([
          Animated.timing(v, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }), // next: 罰のたびに見るので弾ませへん
        ]).start();
      };
      const left = flyAt - Date.now();
      prev.current = n;
      if (left > 0 && !isCalm()) {
        setWait(true);
        const t = setTimeout(go, left);
        return () => clearTimeout(t);
      }
      go();
    }
    prev.current = n;
  }, [n]);
  const base = big ? 1.08 : 1;
  return (
    <Animated.View ref={(r) => { if (who != null) avRefs[who] = r as unknown as ComponentRef<typeof View>; }} accessible={!!label} accessibilityLabel={label} style={[style, { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [base, base * 1.12] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] }]}>
      {children}
      {badge && <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: wait ? 0 : 1 }} pointerEvents="none">{badge}</View>}
      {!wait && <Plus1 v={plus} />}
    </Animated.View>
  );
}

/** 次の番の予告 */
export function NextUp({ pal, name, color }: { pal: Pal; name: string; color: string }) {
  return (
    <View style={styles.nextUp}>
      <Text style={[styles.nextText, { color: pal.muted }]}>次の番</Text>
      <Icon name="next" size={14} color={pal.muted} />
      <View style={[styles.avSm, { backgroundColor: color }]}>
        <Text style={styles.avSmText}>{name.slice(0, 1)}</Text>
      </View>
      <Text style={[styles.nextText, { color: pal.muted }]}>{name}</Text>
    </View>
  );
}

/** 札の後ろに山札を重ねて見せる */
export function DeckStack({ pal, children, minHeight = 280 }: { pal: Pal; children: React.ReactNode; minHeight?: number }) {
  return (
    // 後ろの山札はこの箱の中に収める（下の文字やボタンに被らんように、札の下に14px空けてそこに覗かせる）
    <View style={{ flex: 1, minHeight, paddingBottom: 16 }}>
      <View style={[styles.stack, { backgroundColor: pal.cardBg, opacity: 0.32, transform: [{ rotate: '-0.8deg' }, { translateY: 8 }] }]} />
      <View style={[styles.stack, { backgroundColor: pal.cardBg, opacity: 0.55, transform: [{ rotate: '1.1deg' }, { translateY: 4 }] }]} />
      {children}
    </View>
  );
}

/** お題の長さで文字サイズを決める（短いほど大きく） */
export function fitSize(segments: Segment[], small = false, scale = 1) {
  const n = segments.reduce((a, s) => a + s.text.length, 0);
  const px = n <= 12 ? 44 : n <= 20 ? 38 : n <= 30 ? 33 : n <= 42 ? 28 : n <= 56 ? 25 : 22;
  const size = Math.round((small ? px * 0.88 : px) * scale);
  return { fontSize: size, lineHeight: Math.round(size * 1.4) };
}

/** 発動中のルール（新しい順に2つまで）。「違反者に罰」でいつでも罰をつけられる */
export function RuleBanner({ pal, rules, members, hideCard, onViolate }: { pal: Pal; rules: Rule[]; members: Member[]; /** 今見てる札が出したルールは出さない */ hideCard?: Card | null; onViolate?: (r: Rule) => void }) {
  const list = rules.filter((r) => !(r.card && hideCard && r.card === hideCard)).reverse();
  if (!list.length) return null;
  return (
    <View style={{ gap: 8 }}>
      {list.slice(0, 2).map((r, j) => (
        <View key={j} style={[styles.rule, { borderColor: pal.muted }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.ruleHead, { color: pal.fg }]}>
              {r.who != null ? `${members[r.who].name}の次の番まで` : `発動中 残り${r.left}ターン`}
              {j === 0 && list.length > 2 ? `　ほか${list.length - 2}件` : ''}
            </Text>
            <SegText segments={r.segments} style={[styles.ruleText, { color: pal.fg }]} />
          </View>
          {onViolate && (
            <Tap onPress={() => onViolate(r)} style={[styles.ruleOut, { borderWidth: 1.5, borderColor: '#ff7a7a' }]}>
              <Text style={[styles.ruleOutText, { color: '#ff7a7a' }]}>違反者に罰</Text>
            </Tap>
          )}
        </View>
      ))}
    </View>
  );
}

/** ルール違反のシート：誰が破ったか選ぶ → その場で罰ガチャ */
export function RuleSheet({
  members, rule, state, onPick, onClose,
}: { members: Member[]; rule: Rule | null; state: 'pick' | GachaItem | null; onPick: (i: number) => void; onClose: () => void }) {
  return (
    <Modal visible={!!state} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetBack} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          {state === 'pick' ? (
            <>
              <Text style={styles.sheetLabel}>ルール違反</Text>
              {rule && <SegText segments={rule.segments} style={styles.sheetRule} />}
              <Text style={styles.sheetTitle}>破ったのは誰？</Text>
              <View style={styles.sheetChips}>
                {members.map((m, i) => (
                  <Tap key={i} onPress={() => onPick(i)} style={styles.sheetChip}>
                    <View style={[styles.dot, { backgroundColor: colorOf(i) }]} />
                    <Text style={styles.sheetChipText}>{m.name}</Text>
                  </Tap>
                ))}
              </View>
              <Tap onPress={onClose} style={styles.sheetGhost}>
                <Text style={styles.sheetGhostText}>やっぱやめる</Text>
              </Tap>
            </>
          ) : state ? (
            <>
              <View style={{ alignItems: 'center', gap: 8 }}>
                {state.lucky ? <Angel /> : <Skull />}
                <Text style={[styles.sheetVerdict, state.lucky && { color: '#ffd23f' }]}>
                  {state.lucky ? '天使が出た！セーフ' : `${members[state.i].name}、ルール違反`}
                </Text>
              </View>
              <SegText segments={state.segments} style={styles.sheetPen} />
              <Tap onPress={onClose} style={styles.sheetBig}>
                <Text style={styles.sheetBigText}>{state.lucky ? 'ラッキー！' : '受け入れた'}</Text>
              </Tap>
            </>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** 時限爆弾が作動中の表示。中身とあと何ターンかは出さない。仕掛け人だけ「中身を見る」で見直せる */
export function BombBanner({ pal, members, bomb }: { pal: Pal; members: Member[]; bomb: Bomb | null }) {
  const [look, setLook] = useState(0);
  if (!bomb) return null;
  const nm = members[bomb.owner].name;
  const close = () => setLook(0);
  return (
    <View style={[styles.rule, { borderColor: pal.fg, borderStyle: 'solid' }]}>
      <Fuse color={pal.fg} />
      <Text style={[styles.ruleText, { color: pal.fg, flex: 1 }]}>
        <Text style={styles.ruleHead}>時限爆弾 作動中</Text>{'\n'}仕掛け人：{nm}
      </Text>
      <Tap onPress={() => setLook(1)} accessibilityLabel="時限爆弾の中身を見る" style={[styles.ruleOut, { borderWidth: 1.5, borderColor: pal.fg }]}>
        <Text style={[styles.ruleOutText, { color: pal.fg }]}>中身を見る</Text>
      </Tap>
      <Modal visible={look > 0} transparent animationType="slide" onRequestClose={close}>
        <Pressable style={styles.sheetBack} onPress={close}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            {look === 1 ? (
              <>
                <Text style={styles.sheetTitle}>{nm}だけ見て</Text>
                <Text style={styles.ruleItemText}>ほかの人は目そらして！</Text>
                <Tap onPress={() => setLook(2)} style={styles.sheetBig}>
                  <Text style={styles.sheetBigText}>{nm}が見る</Text>
                </Tap>
              </>
            ) : (
              <>
                <Text style={styles.sheetTitle}>時限爆弾の中身</Text>
                <Text style={{ color: '#f4f4f5', fontSize: 24, fontWeight: '900', lineHeight: 34 }}>
                  <Text style={{ backgroundColor: alpha('#ff7a1a', 0.55) }}>{bomb.cond}</Text>奴を、こっそり監視
                </Text>
                <Text style={styles.ruleItemText}>見たらすぐ閉じてな</Text>
              </>
            )}
            <Tap onPress={close} style={styles.sheetGhost}>
              <Text style={styles.sheetGhostText}>閉じる</Text>
            </Tap>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/** 札がめくれて出てくるアニメーション。割り込みの時はガタッと揺れる */
function useFlipIn(dep: unknown, alert?: boolean) {
  const v = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    shake.setValue(0);
    const seq = [Animated.timing(v, { toValue: 1, duration: 300, easing: Easing.out(Easing.back(1.35)), useNativeDriver: true }) /* next: 毎ターン見る札は0.3秒 */];
    if (alert) {
      seq.push(
        Animated.sequence([7, -7, 4, -3, 1, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 50, useNativeDriver: true }))),
      );
    }
    Animated.sequence(seq).start();
  }, [dep]);
  const rotateY = v.interpolate({ inputRange: [0, 1], outputRange: ['-100deg', '0deg'] });
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  const opacity = v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.2, 1, 1] });
  return { opacity, transform: [{ perspective: 1000 }, { rotateY }, { scale }, { translateX: shake }] };
}

function lookOf(pal: Pal, card: Card) {
  if (card.bomb) return CARD_LOOK.bomb;
  if (card.kind.includes('深夜')) return CARD_LOOK.deep;
  if (card.yoru) return CARD_LOOK.yoru;
  if (card.alert) return CARD_LOOK.event;
  return { bg: pal.cardBg, fg: pal.cardFg, edge: pal.cardEdge };
}

/** お題札 */
export function OdaiCard({
  pal, card, no, doubled, art, underline, small, who, edge, now, foot,
}: { pal: Pal; card: Card; no?: number; doubled?: boolean; art?: 'bomb' | 'coin'; underline?: boolean; small?: boolean; /** 札の上に出す「誰の番か」 */ who?: { name: string; color: string; label: string };
  /** 案9 札のふちを番の人の色に */ edge?: string; /** 案24 今やること */ now?: string | null; /** 案8・25 札の下（考える時間・当てはまらん） */ foot?: React.ReactNode }) {
  const anim = useFlipIn(card, card.alert);
  const look = lookOf(pal, card);
  // 向かい合わせ：同じお題を上下逆さにもう1枚（爆弾の中身は仕掛け人だけが見るので出さない）
  const dual = usePrefs().dual && art !== 'bomb';
  const ul = underline && !card.yoru && !card.alert && !card.bomb;
  // 夜お題はネオン管：ふちが光って、出てくる時にチカチカ点く
  const neon = !!card.yoru;
  const flick = useNeonOn(card, neon);
  const glow = neon ? { shadowColor: look.edge, shadowOpacity: 0.85, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } } : null;
  const textGlow = neon ? { textShadowColor: look.edge, textShadowRadius: 10, textShadowOffset: { width: 0, height: 0 } } : null;
  return (
    <Animated.View style={[styles.card, { backgroundColor: look.bg, borderColor: look.edge }, edge && !neon && !card.bomb && { borderColor: edge, borderWidth: 4, shadowColor: edge, shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } }, glow, anim]}>
      <Animated.View style={{ flex: 1, gap: 12, opacity: flick }}>
      <View style={styles.cardHead}>
        {who && <Who {...who} fg={neon ? '#fff' : look.fg} />}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, marginLeft: 'auto', opacity: 0.85 }}>
          {!plainKind(card) && (
            <Text style={[styles.kind, { color: neon ? look.edge : look.fg, opacity: neon ? 1 : undefined, flexShrink: 1 }, textGlow]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{card.kind.match(/（(.*)）$/)?.[1] ?? card.kind}</Text>
          )}
          {!!cardTag(card) && art === undefined && (() => {
            const t = cardTag(card);
            // 「ひとり」はその人の色で「よしだけ」
            const bg = t === 'ひとり' && who ? who.color : TAG_BG[t];
            return <Text style={[styles.tag, bg ? { color: t === '緊急' ? '#fff' : '#111214', backgroundColor: bg, borderColor: bg, opacity: 1 } : { color: neon ? look.edge : look.fg, borderColor: neon ? look.edge : look.fg }]} numberOfLines={1}>{tagLabel(t, who?.name)}</Text>;
          })()}
          {doubled ? (
            <View style={[styles.badge, { backgroundColor: look.fg, flexShrink: 0 }]}>
              <Text style={[styles.badgeText, { color: look.bg }]} numberOfLines={1}>ダブルチャンス中</Text>
            </View>
          ) : null}
        </View>
      </View>
      {!!now && !dual && !art && (
        <View style={styles.nowLine}>
          <Text style={styles.nowHead}>今やること</Text>
          <Text style={styles.nowText}>{now}</Text>
        </View>
      )}
      {/* コイン・爆弾の絵はお題の文と一緒に札の真ん中へ */}
      {art && <View style={{ flex: 1 }} />}
      {art === 'bomb' && <BombArt />}
      {art === 'coin' && <Coin />}
      {dual && (
        <>
          <View style={[styles.cardBody, styles.mirror]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <SegText fit segments={card.segments} underline={ul} style={[styles.cardText, fitSize(card.segments, small, 0.74), { color: look.fg }, textGlow]} />
          </View>
          <View style={[styles.dualLine, { borderColor: look.fg }]} />
        </>
      )}
      {/* 上・絵と文の間・下の余白をそろえる */}
      {art && <View style={{ flex: 1 }} />}
      <View style={[styles.cardBody, art && { flex: 0 }]}>
        <SegText fit segments={card.segments} underline={ul} style={[styles.cardText, fitSize(card.segments, small, dual ? 0.74 : 1), { color: look.fg }, textGlow]} />
      </View>
      {art && <View style={{ flex: 1 }} />}
      {!art && !dual && <TonightLines card={card} fg={look.fg} air={/^(アホお題|空気|天丼|平成)/.test(card.kind) || card.kind === '全員参加'} />}
      {!art && foot}
      </Animated.View>
    </Animated.View>
  );
}

/** 案24 今やること：だれが何をして、だれが決めるか */
export function nowText(card: Card, name: string) {
  const t = cardTag(card);
  return t === 'ルール' ? 'ルールを始める・破った人に罰'
    : t === '緊急' ? 'みんなでやる・アウトの人を選ぶ'
    : t === '勝負' && !mustPick(card.tpl) ? '2人でやる・できたらそのまま次へ'
    : t === '勝負' ? '勝負する・負けた人を選ぶ'
    : t === '全員' ? 'みんなでやる・できへんかった人を選ぶ'
    : t === 'みんなで判定' ? `${name}がやる・みんなが判定して選ぶ`
    : `${name}がやる・みんなで判定`;
}

/** 案24 「話してな」「発表しろ」みたいな話す系のお題（勝負ものは今のまま急かす）。script.js の TALK_RE と同じ */
export const TALK_RE = /話(して|せ|そう)|発表|語(れ|って)|言え|言うて|答え(ろ|て)|白状|教えて|暴露|告白|説明|エピソード|思い出/;
/** 案24 話す系で時間が来たら、次へのボタンだけゆっくり光らせる（札が変わったら消す） */
const TALK = { on: false, fns: new Set<(on: boolean) => void>() };
function setTalkGlow(on: boolean) {
  if (TALK.on === on) return;
  TALK.on = on;
  TALK.fns.forEach((f) => f(on));
}
function useTalkGlow() {
  const [on, setOn] = useState(TALK.on);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    TALK.fns.add(setOn);
    return () => { TALK.fns.delete(setOn); };
  }, []);
  useEffect(() => {
    if (!on || isCalm()) { v.setValue(0); return; }
    const a = Animated.loop(Animated.sequence([Animated.delay(2000), Animated.timing(v, { toValue: 1, duration: 500, useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 500, useNativeDriver: true })]));
    a.start();
    return () => a.stop();
  }, [on]);
  return on ? v : null;
}
/** 案02 もうひと押し：答えたあとに聞き手が押せる質問3つ。押したら札の上に大きく出る（答えるかは自由・罰なし） */
export function OshiBox({ qs, fg, bg, edge, doer }: { qs: string[]; fg: string; bg: string; edge: string; doer: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const f = fg.slice(0, 7);
  return (
    <View style={[styles.oshi, { backgroundColor: alpha(f, 0.07) }]}>
      <Text style={[styles.oshiH, { color: alpha(f, 0.7) }]}>もうひと押し（聞いても流してもOK）</Text>
      {/* next: 縦に3つ積むとお題の字が押し出されるので、横に並べて横スクロール */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {qs.map((q, k) => (
          <Tap key={q} onPress={() => { play('tick'); setOpen(k); }} accessibilityState={{ selected: open === k }} style={[styles.oshiQ, { backgroundColor: open === k ? alpha(edge.slice(0, 7), 0.25) : bg, borderColor: alpha(f, 0.14) }]}>
            <Text style={[styles.oshiQT, { color: fg }]} numberOfLines={1}>{q}</Text>
          </Tap>
        ))}
      </ScrollView>
      <Modal visible={open !== null} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <View style={styles.oshiWrap}>
          <View style={[styles.oshiBig, { backgroundColor: bg, borderColor: edge }]} accessibilityViewIsModal>
            <Text style={[styles.oshiH, { color: alpha(f, 0.7) }]}>みんなから {doer}へ</Text>
            <Text style={[styles.oshiBigT, { color: fg }]}>{open !== null ? qs[open] : ''}</Text>
            <Text style={[styles.oshiNote, { color: alpha(f, 0.75) }]}>{'答えても、答えへんでもOK。罰はなし\n話が続いたら、そのまま話してな'}</Text>
            <Tap onPress={() => setOpen(null)} style={[styles.oshiBack, { borderColor: alpha(f, 0.3) }]}>
              <Text style={[styles.oshiQT, { color: fg }]}>もどる</Text>
            </Tap>
          </View>
        </View>
      </Modal>
    </View>
  );
}
/** 案06 練習中の帯（札の上） */
export function PracticeBar({ left, first }: { left: number; /** 最初の1回戦だけ練習のゲーム */ first?: boolean }) {
  if (left <= 0 && !first) return null;
  return (
    <View style={styles.pracBar}>
      <Text style={styles.pracT}>{first ? '練習中 最初の1回戦は罰なし' : `練習中 罰なし・あと${left}人で本番`}</Text>
    </View>
  );
}
/** 案8・25 札の下：考える時間のバー（時間切れでも罰にはせず合図だけ）と「当てはまらん」 */
export function CardFoot({ cardKey, sec, fg, edge, onNotMe, talk }: { cardKey: unknown; sec: number; fg: string; edge: string; onNotMe?: () => void; /** 案24 話す系のお題：時間が来ても急かさへん */ talk?: boolean }) {
  const [past, setPast] = useState(0);
  const w = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    setPast(0);
    w.setValue(1);
    if (!sec) return;
    let p = 0, done = false;
    const id = setInterval(() => {
      if (isClockPaused()) return; // メニューや設定を開いてる間は止める
      p = Math.min(sec, p + 0.25);
      setPast(p);
      Animated.timing(w, { toValue: 1 - p / sec, duration: 250, easing: Easing.linear, useNativeDriver: false }).start();
      if (p >= sec && !done) {
        done = true;
        if (talk) { setTalkGlow(true); clearInterval(id); return; } // 時計を止めて、ボタンが光るだけ（音も振動もなし）
        play('tik'); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)?.catch?.(() => {});
      }
    }, 250);
    return () => { clearInterval(id); setTalkGlow(false); };
  }, [cardKey, sec]);
  if (!sec && !onNotMe) return null;
  const left = Math.ceil(sec - past);
  const over = sec > 0 && past >= sec && !talk;
  const calmOver = sec > 0 && past >= sec && !!talk;
  return (
    <View style={styles.cardFoot}>
      {sec ? (
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[styles.thinkT, { color: over ? '#e21d27' : alpha(fg.slice(0, 7), 0.65) }]}>考える時間</Text>
            <Text style={[styles.thinkT, { color: over ? '#e21d27' : alpha(fg.slice(0, 7), 0.65) }]}>{over ? '時間やで！' : calmOver ? '盛り上がってるから、時計は止めとくで' : `残り${left}秒`}</Text>
          </View>
          <View style={[styles.thinkTrack, { backgroundColor: alpha(fg.slice(0, 7), 0.12) }]}>
            <Animated.View style={[styles.thinkFill, { backgroundColor: edge, width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
          </View>
        </View>
      ) : <View style={{ flex: 1 }} />}
      {onNotMe && (
        <Tap onPress={onNotMe} style={[styles.notMe, { borderColor: alpha(fg.slice(0, 7), 0.3) }]} accessibilityLabel="当てはまらん。誰かに回す">
          <Text style={[styles.notMeT, { color: fg }]} numberOfLines={1}>当てはまらん・回す</Text>
        </Tap>
      )}
    </View>
  );
}

/** ネオンが点く時のチカチカ（夜お題が出るたび） */
function useNeonOn(key: unknown, on: boolean) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!on) {
      v.setValue(1);
      return;
    }
    v.setValue(0.2);
    Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 70, useNativeDriver: true }),
      Animated.timing(v, { toValue: 0.3, duration: 60, useNativeDriver: true }),
      Animated.timing(v, { toValue: 1, duration: 80, useNativeDriver: true }),
      Animated.delay(120),
      Animated.timing(v, { toValue: 0.55, duration: 50, useNativeDriver: true }),
      Animated.timing(v, { toValue: 1, duration: 90, useNativeDriver: true }),
    ]).start();
  }, [key]);
  return v;
}

const BATSU_LOOK = { bg: '#1a0606', fg: '#ffffff', edge: '#e21d27' };
const LUCKY_LOOK = { bg: '#eef6ff', fg: '#1c2a4a', edge: '#ffd23f' };

/** 罰ガチャ：ドクロがドンッ → カプセルが落ちてきて開き、中身が出る */
export function GachaCard({ members, items: raw }: { pal: Pal; members: Member[]; items: GachaItem[] }) {
  const anim = useFlipIn(raw);
  // パス券：罰の数はそのまま、中身だけゆるい罰に替える（結果の記録にも残るように、その罰そのものを書き換える）
  const [, setPassTick] = useState(0);
  const items = raw;
  // 案14 お助け：3回続けて罰の人に、1ゲーム1回だけ（パス券もう1枚／誰かが代わる／いらん）
  const helpFor = useMemo(() => helpCheck(raw, members.length), [raw]);
  const [helpState, setHelpState] = useState<Record<number, 'open' | 'pick' | 'done'>>({});
  const helpDo = (k: number, act: 'pass' | 'pick' | 'back' | 'no' | number) => {
    const g = raw[k];
    if (act === 'pick') return setHelpState((h) => ({ ...h, [g.i]: 'pick' }));
    if (act === 'back') return setHelpState((h) => ({ ...h, [g.i]: 'open' }));
    HELPST.used.add(g.i);
    if (act === 'pass') { PASS.used.delete(g.i); play('pop'); }
    else if (typeof act === 'number') {
      const j = act;
      Object.assign(g, { segments: g.segments.map((x) => (x.who === g.i ? { ...x, text: members[j].name, who: j } : x)), sub: j });
      HELPST.helper[j] = (HELPST.helper[j] ?? 0) + 1;
      play('kira');
    }
    setHelpState((h) => ({ ...h, [g.i]: 'done' }));
  };
  const usePass = (k: number) => {
    const g = raw[k];
    PASS.used.add(g.i);
    Object.assign(g, { segments: passItem(members, g.i).segments, night: undefined, passed: true });
    setPassTick((t) => t + 1);
  };
  const allLucky = items.every((g) => g.lucky);
  // 全員セーフの時の、天使のひとこと（同じガチャの間は同じ言葉）
  const quip = useMemo(() => QUIPS[Math.floor(Math.random() * QUIPS.length)], [raw]);
  const mixed = !allLucky && items.some((g) => g.lucky);
  const look = allLucky ? LUCKY_LOOK : BATSU_LOOK;
  const { dual } = usePrefs();
  // 最初の1.4秒はマシンがガラガラ回って、そのあと結果（ドクロ・カプセルはここで初めて出すので、出た瞬間から動く）
  const live = useLive();
  // 振ってガチャ：振るまで（押すまで）マシンを回さへん。同じガチャは1回だけ
  const [, setSpinTick] = useState(0);
  const waitSpin = live.spinGacha && !isSpun(raw);
  const cap = capOf(raw);
  const [rolling, setRolling] = useState(true);
  // 案28 罰の数は、札から「罰+1」が飛んでいって着いた時に増やす（それまで上のバーは待つ）
  useMemo(() => { if (!waitSpin) flyAt = Date.now() + GACHA_MS + 900 + 650; }, [raw, waitSpin]);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (waitSpin) return;
    setRolling(true);
    const t = setTimeout(() => setRolling(false), GACHA_MS);
    // 罰が出て少ししたら「罰+1」を飛ばす
    const losers = raw.filter((g) => !g.lucky).map((g) => g.i);
    const t2 = isCalm() ? null : setTimeout(() => {
      cardRef.current?.measureInWindow((cx, cy, cw, ch) => {
        losers.forEach((i, k) => avRefs[i]?.measureInWindow?.((ax, ay, aw, ah) => flyFx(cx + cw / 2, cy + ch * 0.42, ax + aw / 2, ay + ah / 2, k * 120)));
      });
    }, GACHA_MS + 900);
    return () => { clearTimeout(t); if (t2) clearTimeout(t2); };
  }, [raw, waitSpin]);
  // 罰が出た瞬間、札がガタッと揺れる
  const hit = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (rolling || allLucky) return;
    hit.setValue(0);
    Animated.sequence([-9, 8, -6, 4, -2, 0].map((x) => Animated.timing(hit, { toValue: x, duration: 45, useNativeDriver: true }))).start();
  }, [rolling]);
  if (waitSpin) {
    const names = items.map((g) => members[g.i]?.name).filter(Boolean).join('・');
    return (
      <Animated.View style={[styles.card, { backgroundColor: BATSU_LOOK.bg, borderColor: BATSU_LOOK.edge, borderWidth: 3 }, anim]}>
        <Text style={[styles.kind, { color: BATSU_LOOK.fg }]}>罰ガチャ</Text>
        <SpinWait names={names} fg={BATSU_LOOK.fg} onSpin={() => { markSpun(raw); setSpinTick((t) => t + 1); releaseCue(); }} />
      </Animated.View>
    );
  }
  // 案57 ガチャが回ってる間も「誰の罰ガチャか」を出す
  const ws = [...new Set(items.map((g) => g.i))];
  const whoName = ws.length > 2 ? `${ws.slice(0, 2).map((i) => members[i].name).join('・')} ほか${ws.length - 2}人` : ws.map((i) => members[i].name).join('・');
  if (rolling) {
    return (
      <Animated.View ref={cardRef as never} style={[styles.card, { backgroundColor: look.bg, borderColor: look.edge, borderWidth: 3 }, anim]}>
        <View style={styles.gmWho}>
          <View style={[styles.gmChip, { backgroundColor: ws.length === 1 ? colorOf(ws[0]) : '#f4f4f5', paddingLeft: ws.length === 1 ? 6 : 16 }]}>
            {ws.length === 1 && <View style={styles.gmIni}><Text style={[styles.gmIniT, { color: colorOf(ws[0]) }]}>{initialOf(members, ws[0])}</Text></View>}
            <Text style={styles.gmChipT} numberOfLines={1}>{`${whoName}の罰ガチャ`}</Text>
          </View>
          <Text style={[styles.gmSub, { color: look.fg }]}>ガチャッ…何が出る？</Text>
        </View>
        <GachaMachine color={look.fg} lucky={allLucky} capColor={CAP_COLOR[cap.c]} rare={<RareLabel cap={cap} />} />
      </Animated.View>
    );
  }
  // 案21 1人の時は、罰の文字が主役（真ん中に大きく、ドクロは小さく上に）
  const one = items.length === 1 && !dual;
  return (
    <Animated.View ref={cardRef as never} style={[styles.card, { backgroundColor: look.bg, borderColor: look.edge, borderWidth: 3 }, anim, { transform: [...((anim as { transform?: object[] }).transform ?? []), { translateX: hit }] } as object]}>
      <Text style={[styles.kind, { color: look.fg }]}>罰ガチャ</Text>
      {dual && (
        <>
          <View style={[styles.mirror, { gap: 8 }]}>
            {items.map((g) => (
              <Text key={g.i} style={[styles.mirrorText, { color: look.fg }]}>
                <Text style={{ fontWeight: '900' }}>{members[g.i].name}{g.lucky ? 'はセーフ　' : 'の罰　'}</Text>
                {(g.lucky ? g.segments : doubleSegments(g.segments, g.n, true)).map((x) => x.text).join('')}
              </Text>
            ))}
          </View>
          <View style={[styles.dualLine, { borderColor: look.fg }]} />
        </>
      )}
      <View style={[{ alignItems: 'center', gap: 4 }, one && { transform: [{ scale: 0.62 }], marginVertical: -24 }]}>
        {allLucky ? <Angel /> : items.some((g) => g.n > 1 && !g.lucky) ? <TwinSkulls /> : <Skull />}
        <Text style={[styles.batsuHead, allLucky && { color: '#d99a00' }, !allLucky && items.some((g) => g.n > 1 && !g.lucky) && { fontSize: 24, color: '#ff2a2a' }]}>{allLucky ? (items.some((g) => g.practice) ? '練習やからセーフ' : 'ラッキー！セーフ') : items.some((g) => g.n > 1 && !g.lucky) ? '罰ゲーム2倍！' : '罰ゲーム確定'}</Text>
        {allLucky && <Text style={styles.quip}>{items.some((g) => g.practice) ? '今のは練習。次から本番やで' : quip}</Text>}
      </View>
      <View style={[styles.cardBody, { gap: 16 }]}>
        {items.map((g, k) => (
          <View key={g.i} style={{ gap: 8 }}>
            <GachaRow name={members[g.i].name} initial={initialOf(members, g.i)} color={colorOf(g.i)} item={g} fg={look.fg} mark={mixed} delay={400 + k * 350} one={one} />
            {helpFor.has(g.i) && !g.lucky && helpState[g.i] !== 'done' && (
              <View style={styles.helpBox} accessibilityLabel="お助け">
                {helpState[g.i] === 'pick' ? (
                  <>
                    <Text style={styles.helpTitle}>代わりにやる人は？</Text>
                    <Text style={styles.helpNote}>手を挙げた人を押してな</Text>
                    <View style={styles.helpWho}>
                      {members.map((m, j) => (j === g.i ? null : (
                        <Tap key={j} onPress={() => helpDo(k, j)} style={[styles.helpAlt, { backgroundColor: alpha(colorOf(j), 0.25) }]}><Text style={styles.helpAltText}>{m.name}</Text></Tap>
                      )))}
                    </View>
                    <Tap onPress={() => helpDo(k, 'back')} style={styles.helpAlt}><Text style={styles.helpAltText}>やめる</Text></Tap>
                  </>
                ) : (
                  <>
                    <Text style={styles.helpNote}>{`${members[g.i].name} ${(HELPST.stk[g.i] ?? 0) >= 3 ? `${HELPST.stk[g.i]}回連続で罰` : '罰が多め'}`}</Text>
                    <Text style={styles.helpTitle}>{`${members[g.i].name}にお助けが来た`}</Text>
                    {PASS.on && PASS.used.has(g.i) && <Tap onPress={() => helpDo(k, 'pass')} style={styles.helpMain}><Text style={styles.helpAltText}>パス券をもう1枚もらう</Text></Tap>}
                    <Tap onPress={() => helpDo(k, 'pick')} style={styles.helpAlt}><Text style={styles.helpAltText}>誰かが代わりにやる（手を挙げた人）</Text></Tap>
                    <Tap onPress={() => helpDo(k, 'no')} style={styles.helpAlt}><Text style={styles.helpAltText}>いらん、やる</Text></Tap>
                    <Text style={styles.helpNote}>1人に罰が集まりすぎた時だけ出る</Text>
                  </>
                )}
              </View>
            )}
            {(g as GachaItem & { sub?: number }).sub != null && <Text style={[styles.passSub, { color: look.fg, marginLeft: 62 }]}>{`${members[(g as GachaItem & { sub?: number }).sub!].name}が代わりにやる（助っ人）`}</Text>}
            {PASS.on && !g.lucky && !g.passed && !PASS.used.has(g.i) && !(helpFor.has(g.i) && helpState[g.i] !== 'done') && (
              <Tap onPress={() => usePass(k)} accessibilityLabel={`${members[g.i].name}がパス券を使う`} style={[styles.passBtn, { borderColor: look.fg }, one && { alignSelf: 'center', marginLeft: 0 }]}>
                <Text style={[styles.passText, { color: look.fg }]}>パス券を使う</Text>
                <Text style={[styles.passSub, { color: look.fg }]}>あと1枚・ゆるい罰に替わる</Text>
              </Tap>
            )}
            {g.passed && <Text style={[styles.passSub, { color: look.fg, marginLeft: 62 }]}>パス券を使った</Text>}
            {live.camera && !g.lucky && <CamButton item={g} members={members} fg={look.fg} />}
          </View>
        ))}
      </View>
    </Animated.View>
  );
}
/** 1位の特権：罰を2つ並べて、1位が最下位にやらせる方を選ぶ */
export function PickCard({ members, pick, onPick }: { pal: Pal; members: Member[]; pick: BatsuPick; onPick: (k: number) => void }) {
  const look = BATSU_LOOK;
  const who = pick.losers.map((i) => members[i].name).join('・');
  return (
    <View style={[styles.card, { backgroundColor: look.bg, borderColor: look.edge, borderWidth: 3 }]}>
      <Text style={[styles.kind, { color: look.fg }]}>1位の特権</Text>
      <View style={{ flex: 1, justifyContent: 'center', gap: 16 }}>
      <Text style={[styles.pickLead, { color: look.fg }]}>
        <Text style={styles.pickWinner}>{members[pick.winner].name}</Text>が1位！{'\n'}{who}にやらせる罰を選んでな
      </Text>
      <View style={{ gap: 12 }}>
        {pick.opts.map((items, k) => {
          const g = items[0];
          return (
            <Tap key={k} onPress={() => onPick(k)} accessibilityLabel={`罰${k ? 'B' : 'A'}を選ぶ`} style={({ pressed }) => [styles.pickOpt, g.night === 'shinya' ? { borderColor: '#c86bff' } : g.night ? { borderColor: '#ff6fae' } : null, pressed && { opacity: 0.75, transform: [{ translateY: 2 }] }]}>
              <View style={styles.pickAB}><Text style={styles.pickABText}>{k ? 'B' : 'A'}</Text></View>
              <View style={{ flex: 1 }}>
                <SegText segments={g.n > 1 ? doubleSegments(g.segments, g.n) : g.segments} style={[styles.pickText, { color: look.fg }]} />
              </View>
            </Tap>
          );
        })}
      </View>
      </View>
    </View>
  );
}
function GachaRow({ name, initial, color, item, delay, fg, mark, one }: { name: string; initial: string; color: string; item: GachaItem; delay: number; fg: string; mark: boolean; one?: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 400, delay: delay + 800, useNativeDriver: true }).start();
  }, []);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });
  return (
    <View style={[styles.gachaRow, one && { justifyContent: 'center' }]}>
      {!one && <Capsule color={color} delay={delay} result={item.lucky ? 'ok' : 'ng'} />}
      <Animated.View style={[{ flex: 1, opacity: v, transform: [{ translateY }] }, one && { alignItems: 'center', gap: 12 }]}>
        <View style={[styles.gachaWhoRow, one && { justifyContent: 'center' }]}>
          {mark && (
            <View style={[styles.mark, { backgroundColor: item.lucky ? ROLE.info : '#e21d27' }]}>
              <Text style={[styles.markText, { color: item.lucky ? '#111214' : '#fff' }]}>{item.practice ? '練習' : item.lucky ? '天使' : 'ドクロ'}</Text>
            </View>
          )}
          {/* 案21 名前は本人の色の札 */}
          <View style={[styles.whoChip, { backgroundColor: color }, item.night && { borderWidth: 2, borderColor: item.night === 'shinya' ? '#c58bff' : '#b69cff' }]}>
            <View style={styles.whoIni}><Text style={[styles.whoIniT, { color }]}>{initial}</Text></View>
            <Text style={styles.whoChipT}>{name}{item.lucky ? (item.practice ? 'は練習' : 'はセーフ') : item.night === 'shinya' ? 'の深夜の罰' : item.night ? 'の夜の罰' : 'の罰'}</Text>
          </View>
          {item.n > 1 && !item.lucky && !item.passed && (
            <View style={styles.x2Badge}><Text style={styles.x2BadgeText}>×{item.n}</Text></View>
          )}
        </View>
        <SegText segments={item.lucky || item.passed ? item.segments : doubleSegments(item.segments, item.n)} style={[styles.gachaText, { color: fg }, one && styles.gachaTextOne]} />
        {!item.lucky && !item.passed && item.n > 1 && <X2Meter segments={doubleSegments(item.segments, item.n)} />}
      </Animated.View>
    </View>
  );
}

/** 罰2倍の「元の数 → 倍の数」（元の数に赤い線、倍の数が光る） */
function X2Meter({ segments }: { segments: Segment[] }) {
  const olds = segments.filter((x) => x.x2 === 'old').map((x) => x.text);
  const news = segments.filter((x) => x.x2 === 'new').map((x) => x.text);
  const v = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([Animated.delay(1300), Animated.spring(v, { toValue: 1, friction: 4, tension: 140, useNativeDriver: true })]).start();
    const a = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, []);
  if (!olds.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {olds.map((from, k) => (
        <View key={k} style={styles.x2Meter}>
          <View>
            <Text style={styles.x2Old}>{from}</Text>
            <Animated.View style={[styles.x2Line, { transform: [{ rotate: '-8deg' }, { scaleX: v }] }]} />
          </View>
          <Icon name="next" size={18} color="#ffd23f" />
          <Animated.Text style={[styles.x2New, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [2.6, 1] }) }, { scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }] }]}>{news[k]}</Animated.Text>
        </View>
      ))}
    </View>
  );
}

function Chips({
  pal, members, list, head, selected, pen, rev, onPress,
}: {
  pal: Pal; members: Member[]; list: number[]; head: string;
  selected?: Map<number, number>; pen?: number[]; rev: boolean[]; onPress: (i: number) => void;
}) {
  return (
    <View>
      <Text style={[styles.penHead, { color: pal.muted }]}>{head}</Text>
      <View style={styles.chips}>
        {list.map((i) => {
          const on = !!selected?.has(i);
          return (
            <Tap
              key={i}
              onPress={() => onPress(i)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.chip, { backgroundColor: on ? pal.fg : pal.chip }]}
            >
              <View style={[styles.chipDot, { backgroundColor: colorOf(i) }]} />
              <Text style={[styles.chipText, { color: on ? pal.bg : pal.fg }]}>
                {members[i].name}
                {pen && <Text style={styles.chipN}> {pen[i]}</Text>}
              </Text>
              {rev[i] && <Icon name="rev" size={13} color={on ? pal.bg : pal.fg} />}
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

const PEN_RED = '#e21d27';

/** 罰をつける人を選ぶタイル。押すと赤くなって「罰」のハンコ */
function PenGrid({ pal, members, flow }: { pal: Pal; members: Member[]; flow: TurnFlow }) {
  const { st } = flow;
  const onRed = !!pal.jigoku ? pal.cardEdge : PEN_RED;
  const onText = !!pal.jigoku ? '#000' : '#fff';
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.penQRow}>
        <Text style={[styles.penQ, { color: pal.fg, flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit>{penQuestion(flow)}</Text>
        <Text style={[styles.penQSub, { color: pal.muted }]}>タップで罰</Text>
      </View>
      <View style={styles.penGrid}>
        {members.map((m, i) => {
          const on = st.add.has(i);
          const many = members.length > 6; // 人数が多い時は4列で低めに（1画面に収める）
          return (
            <Tap
              key={i}
              onPress={() => flow.togglePen(i)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${m.name}に罰`}
              style={({ pressed }) => [
                styles.penTile,
                many && { width: '23.5%', minHeight: 46, paddingVertical: 4 },
                members.length === 2 && { width: '48.5%' }, // 2人の時は半分ずつ（名前が判子に隠れへん）
                { backgroundColor: on ? onRed : pal.chip, borderColor: on ? onRed : colorOf(i) },
                pressed && { borderBottomWidth: 3, marginTop: 3 },
                // 罰の判子が名前に被らんように、右を空けとく
                (on || pressed) && { paddingRight: 40 },
              ]}
            >
              <Text style={[styles.penName, { color: on ? onText : pal.fg }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{m.name}</Text>
              <Text style={[styles.penMeta, { color: on ? onText : pal.fg }]}>
                {/* 案8 2人の時「いまの番 ↻ 罰1」の罰が切れるので、印があったら罰は2行目へ */}
                {(() => { const tag = `${i === st.doer && !many ? 'いまの番' : ''}${st.rev[i] ? ' リベンジ権' : ''}`.trim(); const p = on ? '' : `罰${st.pen[i]}`; return tag && p ? `${tag}\n${p}` : tag || p; })()}
              </Text>
              {on && (
                <View style={[styles.stamp, { borderColor: onText }]}>
                  <Text style={[styles.stampText, { color: onText }]}>罰</Text>
                </View>
              )}
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

/** 次へボタンの文字。誰に罰がつくかをそのまま書く */
function nextText(members: Member[], add: Map<number, number>, base: string, tpl?: string): { label: string; sub?: string } {
  if (!add.size && mustPick(tpl)) return { label: `${penHead(tpl).replace(/は？$/, '')}を選んで` };
  if (!add.size) return { label: `${clearText(tpl) || 'アウトなし'}・${base}` };
  const names = [...add.keys()].map((i) => members[i].name);
  return penWho(names, `罰・${base}`);
}

/** 改善03 下のボタンで3人以上に罰の時は「3人に罰ガチャ」を大きく、名前は2行目に小さく（字が縮みすぎへんように） */
export function penWho(names: string[], tail: string, pre = ''): { label: string; sub?: string } {
  return names.length >= 3 ? { label: `${pre}${names.length}人に${tail}`, sub: names.join('・') } : { label: `${pre}${names.join('・')}に${tail}` };
}

function Choice({ pal, title, sub, hot, onPress }: { pal: Pal; title: string; sub: string; hot?: boolean; onPress: () => void }) {
  return (
    <Tap onPress={onPress} style={[styles.choice, { borderColor: hot ? 'transparent' : 'rgba(244,244,245,0.35)', backgroundColor: hot ? pal.fg : 'transparent', borderWidth: 1.5 }]}>
      <Text style={[hot ? styles.choiceHot : styles.choiceTitle, { color: hot ? pal.bg : pal.fg }]}>{title}</Text>
      <Text style={[styles.choiceSub, { color: hot ? pal.bg : pal.fg }]}>{sub}</Text>
    </Tap>
  );
}

/** カードの下の操作部分。いまの段階（phase）で中身が変わる */
export function Controls({
  pal, members, flow, nextLabel, next, onUndo, notMeInCard,
}: { pal: Pal; members: Member[]; flow: TurnFlow; nextLabel: string; next?: number | null; /** 1手戻す（戻せる時だけ） */ onUndo?: () => void; /** 案8 「当てはまらん」は札の右下に出す（アホお題） */ notMeInCard?: boolean }) {
  const { st } = flow;
  const others = othersOf(members, st.doer);
  const revTargets = others.filter((i) => !st.card.yoru || !members[i].ng);
  // 操作のヒントは最初の3枚だけ（慣れたら消えてスッキリ）
  const early = st.cards < 1; // 案8 払う案内は最初の1枚だけ
  const verdict = canVerdict(flow);

  switch (st.phase) {
    case 'offer':
      return (
        <View style={styles.choices}>
          <Choice pal={pal} hot title="ダブルチャンス" sub={"成功なら誰かに罰\n失敗なら罰2倍"} onPress={() => flow.chooseDouble(true)} />
          <Choice pal={pal} title="普通に見る" sub="いつも通り" onPress={() => flow.chooseDouble(false)} />
        </View>
      );
    case 'revenge':
      return (
        <View style={{ gap: 12 }}>
          <Chips pal={pal} members={members} list={revTargets} rev={st.rev} head={`${members[st.doer].name}のリベンジ。誰に押し付ける？`} onPress={flow.revengeTo} />
          <Tap onPress={flow.cancelRevenge} style={[styles.ghost, { borderColor: pal.muted }]}>
            <Text style={[styles.ghostText, { color: pal.fg }]}>やっぱやめる</Text>
          </Tap>
        </View>
      );
    case 'push':
      return <Chips pal={pal} members={members} list={others} rev={st.rev} head="成功！罰を押し付ける相手をタップ" onPress={flow.pushTo} />;
    case 'batsu':
      return (
        <View style={{ gap: 8 }}>
          {onUndo && <OutToast onUndo={onUndo} />}
          <AcceptButton pal={pal} next={nextLabel} lucky={st.gacha.every((g) => g.lucky)} n={st.gacha.length} onPress={() => { clearOut(); flow.accept(); }} />
        </View>
      );
    case 'bombSet':
      return <BigButton pal={pal} label={`${members[st.doer].name}が見る`} onPress={flow.peekBomb} />;
    case 'bombPeek':
      return <BigButton pal={pal} label="見た！隠して続ける" onPress={flow.hideBomb} />;
    default:
      if (st.double) {
        return (
          <View style={styles.choices}>
            <Choice pal={pal} hot title="成功！" sub="誰かに罰を押し付ける" onPress={flow.doubleWin} />
            <Choice pal={pal} title="失敗…" sub="罰2倍" onPress={flow.doubleLose} />
          </View>
        );
      }
      // 続くルールを出した指令は、今は誰も罰にならへん。上に出しといて、破った時に「違反者に罰」
      if (st.card.ruleCard) return <BigButton pal={pal} label={`ルール開始・${nextLabel}`} onPress={flow.next} />;
      return (
        <View style={{ gap: 12 }}>
          {(st.card.yoru || (st.card.solo && (!notMeInCard || st.rev[st.doer]))) && (
            <View style={styles.subActs}>
              {!notMeInCard && st.card.solo && !st.card.passed && isSituational(st.card.tpl) && (
                <Tap onPress={flow.notMe} style={styles.subBtn}>
                  <Text style={[styles.subText, { color: pal.fg }]}>当てはまらん（誰かに回す）</Text>
                </Tap>
              )}
              {st.card.yoru && (
                <Tap onPress={flow.pass} style={styles.subBtn}>
                  <Text style={[styles.subText, { color: pal.fg }]}>無理！罰なしでパス</Text>
                </Tap>
              )}
              {st.card.solo && st.rev[st.doer] && (
                <Tap onPress={flow.startRevenge} style={[styles.subBtn, styles.revenge, { borderColor: pal.cardEdge }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="rev" size={18} color={pal.fg} /><View><Text style={[styles.subText, { color: pal.fg }]}>リベンジ権を使う</Text><Text style={{ color: pal.fg, fontSize: 12, fontWeight: '700', opacity: 0.75 }}>このお題を1回だけ誰かに回せる</Text></View></View>
                </Tap>
              )}
            </View>
          )}
          {verdict ? (
            <>
              {/* 1人用のお題は「やった／できへんかった」の2択（札のスワイプでもOK） */}
              <View style={styles.choices}>
                <Verdict pal={pal} ng title="アウト" sub={st.practice > 0 ? '練習やから罰なし' : `${members[st.doer].name}が罰ガチャ`} onPress={() => { markOut(members[st.doer].name); flow.fail(); }} />
                <Verdict pal={pal} title="セーフ！" sub={nextLabel} onPress={flow.clear} />
              </View>
              {/* 案15 払う案内は真ん中に1行（最初の3枚だけ）。案16 「1手戻す」は親指が届く左下 */}
              {early && (
                <View style={styles.swipeHint}>
                  <Text style={[styles.swipeHintText, { color: pal.muted }]}>左へ払うとアウト</Text>
                  <Text style={[styles.swipeHintText, { color: pal.muted }]}>右へ払うとセーフ</Text>
                </View>
              )}
              <View style={styles.verdictFoot}>
                <View style={styles.footSide}>
                  {onUndo && (
                    <Tap onPress={onUndo} accessibilityLabel="1手戻す" style={[styles.footUndo, { borderColor: alpha(pal.fg.slice(0, 7), 0.3) }]}>
                      <Icon name="undo" color={pal.fg} size={16} />
                      <Text style={[styles.footUndoT, { color: pal.fg }]}>1手戻す</Text>
                    </Tap>
                  )}
                </View>
                <Tap onPress={flow.openPen}>
                  <Text style={[styles.link, { color: pal.fg }]}>ほかの人に罰をつける</Text>
                </Tap>
                <View style={styles.footSide} />
              </View>
            </>
          ) : (
            <>
          <PenGrid pal={pal} members={members} flow={flow} />
          <BigButton
            pal={pal}
            {...nextText(members, st.add, nextLabel, st.card.tpl)}
            onPress={flow.next}
            disabled={!st.add.size && mustPick(st.card.tpl)}
            danger={st.add.size > 0}
          />
            </>
          )}
        </View>
      );
  }
}

/** やった／できへんかった ボタン */
function Verdict({ pal, title, sub, ng, onPress }: { pal: Pal; title: string; sub: string; ng?: boolean; onPress: () => void }) {
  const jigoku = !!pal.jigoku;
  // 地獄度は両方赤になって見分けにくいので、セーフは枠だけにする
  const outline = !ng && (pal.neon || jigoku);
  const bg = ng ? (jigoku ? pal.cardEdge : PEN_RED) : outline ? 'transparent' : DIM.on && pal.fg === STAGE.futsu.fg ? DIM_BTN : pal.fg;
  const fg = ng ? (jigoku ? '#000' : '#fff') : pal.neon ? '#fff' : jigoku ? pal.fg : pal.bg;
  return (
    <Tap
      feel="puni"
      onPress={(e) => {
        // 案37 振動は大事な時だけ：アウト＝強め、セーフ＝軽く。案34 押した所から色が広がる
        Haptics.impactAsync(ng ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light)?.catch?.(() => {});
        if (!isCalm()) spreadFx(e.nativeEvent.pageX, e.nativeEvent.pageY, !!ng);
        onPress();
      }}
      style={({ pressed }) => [
        styles.verdict,
        { backgroundColor: bg, transform: [{ translateY: pressed ? 4 : 0 }] },
        outline && { borderWidth: 2, borderColor: pal.neon ?? pal.fg },
      ]}
    >
      {/* 案32 アウト＝✕、セーフ＝○（色だけに頼らへん） */}
      <View style={styles.verdictHead}>
        <Mark ng={!!ng} color={fg} size={18} />
        <Text style={[styles.verdictTitle, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit>{title}</Text>
      </View>
      <Text style={[styles.verdictSub, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit>{sub}</Text>
    </Tap>
  );
}

/** ✕（アウト）と ○（セーフ）の形 */
export function Mark({ ng, color, size = 18 }: { ng: boolean; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {ng ? <Path d="M6 6l12 12M18 6L6 18" stroke={color} strokeWidth={3.4} strokeLinecap="round" fill="none" /> : <Circle cx={12} cy={12} r={7.5} stroke={color} strokeWidth={3.2} fill="none" />}
    </Svg>
  );
}

/** 案36 アウトにした人を覚えとく（5秒だけ「取り消す」を出す）。スワイプでアウトにした時も呼ぶ */
let outMark: { name: string; until: number } | null = null;
export function markOut(name: string) {
  outMark = { name, until: Date.now() + 5000 };
}
function clearOut() {
  outMark = null;
}
function OutToast({ onUndo }: { onUndo: () => void }) {
  const [m] = useState(() => (outMark && Date.now() < outMark.until ? outMark : null));
  const [on, setOn] = useState(!!m);
  const ring = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!m) return;
    const left = Math.max(0, m.until - Date.now());
    Animated.timing(ring, { toValue: 1, duration: left, easing: Easing.linear, useNativeDriver: false }).start();
    const t = setTimeout(() => { setOn(false); clearOut(); }, left);
    return () => clearTimeout(t);
  }, []);
  if (!m || !on) return null;
  return (
    <View style={styles.outToast} accessibilityLiveRegion="polite">
      <Text style={styles.outToastT} numberOfLines={1}>{`${m.name}をアウトにした`}</Text>
      <Tap onPress={() => { clearOut(); setOn(false); onUndo(); }} style={styles.outToastBtn}>
        <Text style={styles.outToastBtnT}>取り消す</Text>
      </Tap>
      <View style={styles.outRing}>
        <Animated.View style={[styles.outRingFill, { width: ring.interpolate({ inputRange: [0, 1], outputRange: ['100%', '0%'] }) }]} />
      </View>
    </View>
  );
}

/** 案43 罰の画面の「受け入れた」：罰ガチャの中身が出るまでは押せへん（ラッキーの文字でネタバレもせえへん） */
export function AcceptButton({ pal, next, lucky, n, onPress }: { pal: Pal; next: string; lucky: boolean; n: number; onPress: () => void }) {
  const [ready, setReady] = useState(isCalm());
  useEffect(() => {
    if (ready) return;
    const t = setTimeout(() => setReady(true), GACHA_MS + Math.max(0, n - 1) * 350 + 500);
    return () => clearTimeout(t);
  }, []);
  if (!ready) return <CountHint pal={pal}>罰が出るまで待ってな</CountHint>;
  return <BigButton pal={pal} label={lucky ? `ラッキー！${next}` : `受け入れた・${next}`} onPress={onPress} />;
}

/** 誰の番か（札の上に1行） */
export function Who({ name, color, label, fg }: { name: string; color: string; label: string; fg: string }) {
  return (
    <View style={styles.who}>
      <View style={[styles.whoDot, { backgroundColor: color }]} />
      <Text style={[styles.whoName, { color: fg }]} numberOfLines={1}>{name}</Text>
      <Text style={[styles.whoLabel, { color: fg }]}>{label}</Text>
    </View>
  );
}

/** 普通のお題は種類名を出さへん（地獄度は画面の色でわかる）。夜・緊急・押し付けなどの時だけ出す */
function plainKind(c: Card) {
  return !!c.kind && !c.kind.includes('（') && /^(\d+マス目・)?(アホお題|全員参加)/.test(c.kind);
}

/** 札の種類タグの色（ひとり・全員…が一目でわかるように） */
const TAG_BG: Record<string, string> = { ひとり: '#ff5d8f', 全員: '#f4f4f5', 勝負: '#4dd4ff', みんなで判定: '#7cf06b', ルール: '#ff9a3c', 緊急: '#ff2a2a' };
/** 札の種類タグ（誰が動くお題か） */
/** 札の右上に出す言葉：だれが何をするか分かるように（「ひとり」は名前を入れて「よしだけ」） */
const TAG_LABEL: Record<string, string> = { 全員: 'みんなでやる', 勝負: '誰かと勝負', みんなで判定: 'みんなが判定' };
export function tagLabel(t: string, name?: string): string {
  if (t === 'ひとり') return name ? `${name}だけ` : 'ひとりで';
  return TAG_LABEL[t] ?? t;
}
export function cardTag(c: Card): string {
  if (!c || c.bomb || !c.tpl) return '';
  if (c.ruleCard) return 'ルール';
  if (c.alert) return '緊急';
  if (isDuel(c.tpl)) return '勝負';
  if (!c.solo) return '全員';
  return needsPick(c.tpl) ? 'みんなで判定' : 'ひとり';
}

/** 初めて出てきた仕組みだけ、札の下にひとこと説明（1回見たら二度と出えへん） */
const COACH: Record<string, string> = {
  double: 'ダブルチャンス：できたら誰かに罰、できへんかったら罰2倍',
  bomb: '時限爆弾：仕掛け人だけがNG行動を知ってる。やった人は後で全員罰',
  rule: 'このルールは上に出しとく。破った人が出たら「違反者に罰」',
  event: '緊急指令：アウトの人を下で選ぶ',
  contest: '負けた人を下で選んでから「次へ」',
  swipe: 'できたらセーフ、できへんかったらアウト。札を左右にスワイプでもOK',
  notme: '当てはまらん時は、罰なしで誰かに回せる',
  pass: '夜のお題は「無理！」で罰なしパスできる',
  revenge: 'リベンジ権：このお題を1回だけ誰かに押し付けられる',
};
export function Coach({ flow }: { flow: TurnFlow }) {
  const { seen, markSeen } = useSeen();
  const { st } = flow;
  const c = st.card;
  const keys: string[] = [];
  if (st.phase === 'offer') keys.push('double');
  if (st.phase === 'bombSet') keys.push('bomb');
  if (st.phase === 'play' && !st.double) {
    if (c.ruleCard) keys.push('rule');
    else if (c.alert && !c.bomb) keys.push('event');
    if (mustPick(c.tpl)) keys.push('contest');
    if (canVerdict(flow)) keys.push('swipe');
    if (c.solo && !c.passed && isSituational(c.tpl)) keys.push('notme');
    if (c.yoru) keys.push('pass');
  }
  const k = keys.find((x) => !seen[x]);
  if (!k) return null;
  return (
    <View style={styles.coach} accessibilityRole="text">
      <View style={styles.coachArrow} />
      <Text style={styles.coachText}>{COACH[k]}</Text>
      <Tap onPress={() => markSeen(k)} style={styles.coachBtn}>
        <Text style={styles.coachBtnText}>わかった</Text>
      </Tap>
    </View>
  );
}

/** ルール早見表（⋯メニューから）。案49 大事な3つ（遊び方の3コマ）を大きく、細かいルールは「＋」で開く */
export function RulesSheet({ visible, night, onClose, custom }: { visible: boolean; night?: boolean; onClose: () => void; /** モードごとのルール（NGワード・投票） */ custom?: [string, string][] }) {
  useClockHold(visible); // ルールを見てる間は時計を止める
  const [more, setMore] = useState(false);
  useEffect(() => { if (!visible) setMore(false); }, [visible]);
  const help = Object.values(HELP).find((h) => h && (h as { rules?: unknown }).rules === custom) ?? HELP.odai;
  const items: [string, string][] = [...(custom ?? HELP.odai.rules)];
  if (night) items.push(['夜モード', '夜・深夜のお題や罰も混ざる。下ネタ・タッチNGの人には振られへん。夜お題は「無理！」で罰なしパス']);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetBack} onPress={onClose}>
        <Pressable style={[styles.sheet, { maxHeight: '88%' }]} onPress={() => {}}>
          <ScrollView contentContainerStyle={{ gap: 12 }}>
            <Text style={styles.sheetTitle}>ルール早見表</Text>
            <Text style={styles.rulesLead}>大事なのはこの3つだけ</Text>
            {help.how.map(([ic, big, sub], k) => (
              <View key={k} style={[styles.ruleItem, styles.ruleKey]}>
                <View style={styles.ruleKeyIc}><Icon name={ic as IconName} color="#111214" size={28} /></View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.ruleKeyBig}>{duoText(big)}</Text>
                  {!!sub && <Text style={styles.ruleKeySub}>{duoText(sub)}</Text>}
                </View>
              </View>
            ))}
            <Tap onPress={() => setMore((x) => !x)} style={styles.ruleMore} accessibilityState={{ expanded: more }}>
              <Text style={styles.ruleMoreText}>{`${items.slice(0, 3).map(([h]) => h).join('・')}など細かいルール`}</Text>
              <Text style={[styles.ruleMoreText, { fontSize: 20 }]}>{more ? '−' : '＋'}</Text>
            </Tap>
            {more && items.map(([h, t]) => (
              <View key={h} style={styles.ruleItem}>
                <Text style={styles.ruleItemHead}>{h}</Text>
                <Text style={styles.ruleItemText}>{duoText(t)}</Text>
              </View>
            ))}
            <Tap onPress={onClose} style={styles.sheetGhost}>
              <Text style={styles.sheetGhostText}>閉じる</Text>
            </Tap>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** 罰の人を選ぶ時の聞き方（お題に合わせる。例：一番遅い奴が罰 → 一番遅い人は？） */
function penQuestion(flow: TurnFlow) {
  const c = flow.st.card;
  if (c.bombCond) return `${c.bombCond}人は？`;
  if (flow.st.penOpenFor === c && c.solo && !needsPick(c.tpl)) return '罰をつける人は？';
  return penHead(c.tpl);
}

/** 1人用のお題で2択・スワイプが使える場面か */
export function canVerdict(flow: TurnFlow) {
  const { st } = flow;
  return st.phase === 'play' && !st.double && !!st.card.solo && !needsPick(st.card.tpl) && st.penOpenFor !== st.card;
}

/** 札のスワイプ：右でクリア、左で番の人に罰。上下反転中は左右も逆 */
export function SwipeCard({ enabled, flipped, onSwipe, children }: { enabled: boolean; flipped?: boolean; onSwipe: (dir: 1 | -1) => void; children: React.ReactNode }) {
  const x = useRef(new Animated.Value(0)).current;
  const live = useRef({ enabled, flipped, onSwipe });
  live.current = { enabled, flipped, onSwipe };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => live.current.enabled && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => x.setValue(g.dx),
      onPanResponderRelease: (_, g) => {
        const dir = (g.dx > 0 ? 1 : -1) as 1 | -1;
        if (Math.abs(g.dx) > 90) {
          const ng = (live.current.flipped ? -dir : dir) < 0;
          Haptics.impactAsync(ng ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light)?.catch?.(() => {});
          if (!isCalm()) spreadFx(g.moveX, g.moveY, ng);
          Animated.timing(x, { toValue: dir * 520, duration: 200, useNativeDriver: true }).start(() => {
            x.setValue(0);
            live.current.onSwipe((live.current.flipped ? -dir : dir) as 1 | -1);
          });
        } else Animated.spring(x, { toValue: 0, friction: 5, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
    }),
  ).current;
  const rotate = x.interpolate({ inputRange: [-300, 0, 300], outputRange: ['-16deg', '0deg', '16deg'] });
  // 右に動かすと「クリア」、左で「罰」のハンコが浮かぶ（反転中は逆）
  const okOp = x.interpolate({ inputRange: flipped ? [-110, 0] : [0, 110], outputRange: flipped ? [1, 0] : [0, 1], extrapolate: 'clamp' });
  const ngOp = x.interpolate({ inputRange: flipped ? [0, 110] : [-110, 0], outputRange: flipped ? [0, 1] : [1, 0], extrapolate: 'clamp' });
  return (
    <Animated.View style={{ flex: 1, transform: [{ translateX: x }, { rotate }] }} {...pan.panHandlers}>
      {children}
      {enabled && (
        <>
          <Animated.Text style={[styles.swStamp, styles.stampOk, { opacity: okOp }]}>○ セーフ</Animated.Text>
          <Animated.Text style={[styles.swStamp, styles.stampNg, { opacity: ngOp }]}>✕ アウト</Animated.Text>
        </>
      )}
    </Animated.View>
  );
}

/** 1回戦が終わった時：「結果発表へ」か「もう1回戦」 */
export function RoundEnd({ pal, next, onNext, onEnd, endLabel = '結果発表へ' }: { pal: Pal; next: string; onNext: () => void; onEnd: () => void; endLabel?: string }) {
  return (
    <View style={styles.roundEnd}>
      <Tap onPress={onEnd} style={({ pressed }) => [styles.roundEndGhost, { borderColor: alpha(pal.fg.length === 7 ? pal.fg : '#f4f4f5', 0.3), opacity: pressed ? 0.7 : 1 }]}>
        <Text style={[styles.roundEndGhostText, { color: pal.fg }]} numberOfLines={1} adjustsFontSizeToFit>{endLabel}</Text>
      </Tap>
      <View style={{ flex: 1.4 }}>
        <BigButton pal={pal} label={next} onPress={onNext} />
      </View>
    </View>
  );
}

export function BigButton({
  pal, label, sub, onPress, disabled, danger, onBack, icon,
}: { pal: Pal; label: string; /** 2行目に小さく（罰の人の名前など） */ sub?: string; onPress: () => void; disabled?: boolean; danger?: boolean; onBack?: () => void; icon?: IconName }) {
  // 遊び方の説明の画面だけ、左に小さい「戻る」（遊び方を選び直せる）
  if (onBack) {
    return (
      <View style={styles.introRow}>
        <Tap onPress={onBack} accessibilityLabel="遊び方を選び直す" style={({ pressed }) => [styles.introBack, { borderColor: pal.neon ?? 'rgba(136,136,136,0.45)', transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
          <Icon name="back" size={20} color={pal.neon ? '#fff' : pal.muted} />
          <Text style={[styles.introBackT, { color: pal.neon ? '#fff' : pal.muted }]}>戻る</Text>
        </Tap>
        <View style={{ flex: 1 }}>
          <BigButton pal={pal} label={label} sub={sub} onPress={onPress} disabled={disabled} danger={danger} />
        </View>
      </View>
    );
  }
  const glow = useTalkGlow();
  const jigoku = !!pal.jigoku;
  const bg = danger ? (jigoku ? pal.cardEdge : PEN_RED) : DIM.on && pal.fg === STAGE.futsu.fg ? DIM_BTN : pal.fg;
  const fg = danger ? (jigoku ? '#000' : '#fff') : pal.bg;
  // ネオン看板中は光る管のボタン
  const tube = pal.neon && !danger
    ? { backgroundColor: 'transparent', borderWidth: 2, borderColor: pal.neon, shadowColor: pal.neon, shadowOpacity: 0.8, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } }
    : null;
  return (
    <Tap
      feel="puni"
      onPress={() => {
        if (danger) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)?.catch?.(() => {}); // 罰ガチャ・確定だけ強い振動
        onPress();
      }}
      disabled={disabled}
      style={({ pressed }) => [
        styles.big,
        { backgroundColor: bg, transform: [{ translateY: pressed ? 4 : 0 }] },
        tube,
        disabled && disabledBox(pal.fg),
      ]}
    >
      {glow && !disabled && !danger && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: R.lg, borderWidth: 4, borderColor: '#ffd23f', opacity: glow, margin: -4 }]} />}
      {icon ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name={icon} size={26} color={disabled ? disabledText(pal.fg) : tube ? '#fff' : fg} />
          <Text style={[styles.bigText, { color: disabled ? disabledText(pal.fg) : tube ? '#fff' : fg }]} numberOfLines={1}>{label}</Text>
        </View>
      ) : (
      <Text style={[styles.bigText, { color: disabled ? disabledText(pal.fg) : tube ? '#fff' : fg }, tube && !disabled && { textShadowColor: pal.neon, textShadowRadius: 8 }]} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
      )}
      {sub ? <Text style={[styles.bigSub, { color: disabled ? disabledText(pal.fg) : tube ? '#fff' : fg }]} numberOfLines={2}>{sub}</Text> : null}
    </Tap>
  );
}

const styles = StyleSheet.create({
  introRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  bigSub: { marginTop: 4, fontSize: 12, fontWeight: '700', textAlign: 'center', opacity: 0.9 },
  introBack: { width: 64, borderRadius: R.lg, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 1 },
  introBackT: { fontSize: 12, fontWeight: '900' },
  x2Meter: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: R.lg, backgroundColor: 'rgba(0,0,0,0.35)', borderWidth: 2, borderColor: 'rgba(255,42,42,0.6)' },
  x2Old: { fontFamily: F.display, fontSize: 16, color: '#ff8a80', opacity: 0.8 },
  x2Line: { position: 'absolute', left: -3, right: -3, top: '50%', height: 4, borderRadius: 2, backgroundColor: '#ff2a2a' },
  x2New: { fontFamily: F.display, fontSize: 32, lineHeight: 36, color: '#ffd23f', textShadowColor: 'rgba(255,210,63,0.8)', textShadowRadius: 12 },
  x2Badge: { backgroundColor: '#ff2a2a', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, marginLeft: 8 },
  x2BadgeText: { color: '#fff', fontFamily: F.display, fontSize: 14 },
  frame: { borderWidth: 3, zIndex: 10 },
  roundEnd: { flexDirection: 'row', gap: 12, alignItems: 'stretch' },
  roundEndGhost: { flex: 1, borderWidth: 2, borderRadius: R.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  roundEndGhostText: { fontSize: 14, fontWeight: '900' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  score: { gap: 8, paddingVertical: 12, paddingLeft: 4, paddingRight: 4, alignItems: 'center' },
  av: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#111214' },
  avText: { color: '#111214', fontWeight: '900', fontSize: 14 },
  cnt: { position: 'absolute', bottom: -7, left: -8, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: '#e21d27', borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  cntText: { color: '#fff', fontSize: 12, fontWeight: '900' },
  endBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, width: 74, height: 37, borderRadius: R.md },
  rvDot: { position: 'absolute', top: -5, right: -6, width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rvText: { fontSize: 12, fontWeight: '900' },
  quip: { color: '#8a6a00', fontSize: 14, fontWeight: '900', opacity: 0.85 },
  teamLine: { position: 'absolute', left: 6, right: 6, bottom: -8, height: 4, borderRadius: 2 },
  undoBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, width: 58, height: 37, borderRadius: R.md },
  menuBtn: { width: 44, height: 44, borderRadius: R.xl, alignItems: 'center', justifyContent: 'center' },
  nextUp: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nextText: { fontSize: 12, fontWeight: '900' },
  avSm: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  avSmText: { color: '#111214', fontSize: 12, fontWeight: '900' },
  stack: { position: 'absolute', left: 14, right: 14, top: 14, bottom: 11, borderRadius: R.xl },
  tools: { flexDirection: 'row', gap: 8 },
  pill: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999 },
  pillText: { fontWeight: '900', fontSize: 12 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  flipIcon: { fontSize: 16, fontWeight: '900' },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderStyle: 'dashed', borderRadius: R.md, padding: 12 },
  ruleHead: { fontSize: 12, fontWeight: '900', letterSpacing: 0.3 },
  ruleText: { fontSize: 12, fontWeight: '700' },
  card: { flex: 1, minHeight: 0, overflow: 'hidden', borderRadius: R.xl, borderWidth: 3, padding: 20, gap: 12 },
  nowLine: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: R.md, backgroundColor: '#111214', marginTop: -4 },
  nowHead: { color: '#ffd23f', fontSize: 12, fontWeight: '900' },
  nowText: { color: '#f4f4f5', fontSize: 14, fontWeight: '900', flex: 1 },
  oshi: { gap: 4, paddingVertical: 8, paddingHorizontal: 8, borderRadius: R.md, marginBottom: 8, flexShrink: 0 },
  oshiH: { fontSize: 12, fontWeight: '700' },
  oshiQ: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  oshiQT: { fontSize: 14, fontWeight: '900' },
  oshiWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 },
  oshiBig: { borderRadius: R.xl, borderWidth: 3, padding: 24, gap: 12, alignItems: 'center', minHeight: 360, justifyContent: 'center' },
  oshiBigT: { fontFamily: F.display, fontSize: 32, lineHeight: 42, textAlign: 'center' },
  oshiNote: { fontSize: 12, lineHeight: 22, textAlign: 'center' },
  oshiBack: { marginTop: 8, minWidth: 140, minHeight: 44, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  pracBar: { alignSelf: 'flex-start', backgroundColor: '#7cf06b', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  pracT: { color: '#0f2a0a', fontSize: 12, fontWeight: '900' },
  cardFoot: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 'auto' },
  thinkT: { fontSize: 12, fontWeight: '900' },
  thinkTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  thinkFill: { height: '100%', borderRadius: 4 },
  notMe: { paddingVertical: 8, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5 },
  notMeT: { fontSize: 12, fontWeight: '900' },
  cardHead: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 8, rowGap: 8 },
  kind: { fontSize: 12, fontWeight: '900', letterSpacing: 0.3, opacity: 0.7 },
  no: { fontSize: 12, fontWeight: '900', letterSpacing: 1, opacity: 0.6, fontVariant: ['tabular-nums'] },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '900' },
  cardBody: { flex: 1, justifyContent: 'center' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0, maxWidth: '100%' },
  whoDot: { width: 12, height: 12, borderRadius: 6 },
  whoName: { fontFamily: F.display, fontSize: 24, lineHeight: 32, flexShrink: 1 },
  whoLabel: { fontSize: 12, fontWeight: '900' },
  tag: { flexShrink: 0, fontSize: 12, fontWeight: '900', letterSpacing: 1, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden', opacity: 0.8 },
  coach: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: R.lg, backgroundColor: '#222225', borderWidth: 1, borderColor: 'rgba(255,210,63,0.35)' },
  coachArrow: { position: 'absolute', top: -7, left: 28, width: 12, height: 12, backgroundColor: '#222225', borderLeftWidth: 1, borderTopWidth: 1, borderColor: 'rgba(255,210,63,0.35)', transform: [{ rotate: '45deg' }] },
  coachText: { flex: 1, color: '#f4f4f5', fontSize: 12, fontWeight: '700', lineHeight: 20 },
  coachBtn: { borderRadius: 999, backgroundColor: '#ffd23f', paddingVertical: 8, paddingHorizontal: 12 },
  coachBtnText: { color: '#111214', fontSize: 12, fontWeight: '900' },
  ruleItem: { padding: 12, borderRadius: R.md, backgroundColor: 'rgba(244,244,245,0.06)' },
  rulesLead: { color: 'rgba(244,244,245,0.6)', fontSize: 12, marginTop: -4 },
  ruleKey: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ruleKeyIc: { width: 52, height: 52, borderRadius: R.md, backgroundColor: '#ffd23f', alignItems: 'center', justifyContent: 'center' },
  ruleKeyBig: { color: '#f4f4f5', fontSize: 18, fontWeight: '900', lineHeight: 25 },
  ruleKeySub: { color: 'rgba(244,244,245,0.7)', fontSize: 14 },
  ruleMore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 48, paddingHorizontal: 12, borderRadius: R.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(244,244,245,0.25)' },
  ruleMoreText: { color: '#f4f4f5', fontSize: 14, fontWeight: '900', flexShrink: 1 },
  ruleItemHead: { color: ROLE.info, fontWeight: '900', fontSize: 14 },
  ruleItemText: { color: 'rgba(244,244,245,0.85)', fontSize: 12, lineHeight: 20, marginTop: 2 },
  ruleOut: { borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12 },
  ruleOutText: { fontSize: 12, fontWeight: '900' },
  sheetBack: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#191a1d', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 32, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  sheetLabel: { color: '#ff6b6b', fontSize: 12, fontWeight: '900', letterSpacing: 3 },
  sheetRule: { color: 'rgba(244,244,245,0.62)', fontSize: 12, lineHeight: 20 },
  sheetTitle: { color: '#f4f4f5', fontSize: 16, fontWeight: '900' },
  sheetChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sheetChip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 12, paddingRight: 16, paddingLeft: 12, borderRadius: 999, backgroundColor: 'rgba(244,244,245,0.08)' },
  sheetChipText: { color: '#f4f4f5', fontWeight: '900', fontSize: 14 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  sheetGhost: { borderWidth: 2, borderColor: 'rgba(244,244,245,0.16)', borderRadius: R.lg, padding: 16, alignItems: 'center' },
  sheetGhostText: { color: '#f4f4f5', fontWeight: '900' },
  sheetVerdict: { fontFamily: F.display, fontSize: 24, color: '#ff3b3b' },
  sheetPen: { fontFamily: F.display, fontSize: 24, lineHeight: 32, color: '#f4f4f5', textAlign: 'center' },
  sheetBig: { borderRadius: R.lg, backgroundColor: '#f4f4f5', padding: 16, alignItems: 'center' },
  sheetBigText: { fontFamily: F.display, fontSize: 20, color: '#111214' },
  verdict: { flex: 1, borderRadius: R.lg, paddingVertical: 16, paddingHorizontal: 8, alignItems: 'center', gap: 2, ...SH.press },
  verdictTitle: { fontSize: 20, fontWeight: '900', lineHeight: 26 },
  verdictSub: { fontSize: 12, fontWeight: '900', opacity: 0.8 },
  gmWho: { position: 'absolute', top: 18, left: 0, right: 0, alignItems: 'center', gap: 8, zIndex: 2 },
  gmChip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingRight: 16, borderRadius: 999, maxWidth: '92%' },
  gmChipT: { color: '#111214', fontWeight: '900', fontSize: 14 },
  gmIni: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#111214', alignItems: 'center', justifyContent: 'center' },
  gmIniT: { fontWeight: '900', fontSize: 12 },
  gmSub: { fontSize: 12, fontWeight: '900', opacity: 0.75 },
  whoChip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3, paddingLeft: 3, paddingRight: 12, borderRadius: 999, alignSelf: 'flex-start' },
  whoIni: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#111214', alignItems: 'center', justifyContent: 'center' },
  whoIniT: { fontWeight: '900', fontSize: 12 },
  whoChipT: { color: '#111214', fontWeight: '900', fontSize: 12 },
  gachaTextOne: { fontSize: 27, lineHeight: 38, textAlign: 'center' },
  swipeHint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginVertical: -4 },
  verdictHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  verdictFoot: { flexDirection: 'row', alignItems: 'center', marginTop: -4 },
  footSide: { flex: 1, flexDirection: 'row' },
  footUndo: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, borderRadius: R.full, borderWidth: 1.5 },
  footUndoT: { fontSize: 12, fontWeight: '900' },
  outToast: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingLeft: 16, paddingRight: 8, borderRadius: R.lg, backgroundColor: '#f4f4f5' },
  outToastT: { flex: 1, color: '#111214', fontWeight: '900', fontSize: 12 },
  outToastBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: R.full, backgroundColor: '#111214', justifyContent: 'center' },
  outToastBtnT: { color: '#ffd23f', fontWeight: '900', fontSize: 12 },
  outRing: { width: 28, height: 4, borderRadius: 2, backgroundColor: 'rgba(17,18,20,0.15)', overflow: 'hidden' },
  outRingFill: { height: 4, backgroundColor: '#111214' },
  swipeHintText: { fontSize: 12, fontWeight: '900', letterSpacing: 0.3 },
  link: { fontSize: 12, fontWeight: '900', textDecorationLine: 'underline', opacity: 0.8, padding: 8 },
  swStamp: { position: 'absolute', top: 46, fontFamily: F.display, fontSize: 32, paddingHorizontal: 12, paddingVertical: 2, borderWidth: 4, borderRadius: R.md, overflow: 'hidden' },
  stampOk: { left: 18, color: '#1aa64b', borderColor: '#1aa64b', transform: [{ rotate: '-12deg' }] },
  stampNg: { right: 18, color: PEN_RED, borderColor: PEN_RED, transform: [{ rotate: '12deg' }] },
  mirror: { transform: [{ rotate: '180deg' }] },
  mirrorText: { fontSize: 14, lineHeight: 20 },
  dualLine: { borderTopWidth: 2, borderStyle: 'dashed', opacity: 0.22 },
  /** お題文は読みやすい太ゴシック（名前・見出しは看板文字のまま） */
  cardText: { fontWeight: '900', fontSize: 32, lineHeight: 48 },
  helpBox: { backgroundColor: '#f4f4f5', borderRadius: R.md, padding: 12, gap: 8, alignItems: 'stretch' },
  helpTitle: { color: '#111214', fontSize: 20, fontWeight: '900', textAlign: 'center' },
  helpNote: { color: 'rgba(17,18,20,0.7)', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  helpWho: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  helpMain: { backgroundColor: '#ffd23f', borderRadius: R.md, minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  helpAlt: { backgroundColor: 'rgba(17,18,20,0.08)', borderRadius: R.md, minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  helpAltText: { color: '#111214', fontSize: 14, fontWeight: '900', textAlign: 'center' },
  passBtn: { marginLeft: 62, alignSelf: 'flex-start', borderWidth: 1.5, borderRadius: R.md, paddingVertical: 8, paddingHorizontal: 12, opacity: 0.9 },
  passText: { fontSize: 14, fontWeight: '900' },
  passSub: { fontSize: 12, fontWeight: '700', opacity: 0.7 },
  gachaWhoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  markText: { fontSize: 12, fontWeight: '900' },
  batsuHead: { fontFamily: F.display, fontSize: 24, color: '#e21d27', letterSpacing: 2 },
  gachaRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  gachaWho: { fontSize: 12, fontWeight: '900', letterSpacing: 1, opacity: 0.7 },
  gachaText: { fontFamily: F.display, fontSize: 24, lineHeight: 32 },
  pickLead: { textAlign: 'center', fontSize: 16, lineHeight: 26, fontWeight: '700' },
  pickWinner: { fontSize: 24, fontWeight: '900', color: '#ffd23f' },
  pickOpt: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 16, borderRadius: R.lg, borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)', backgroundColor: 'rgba(255,255,255,0.08)' },
  pickAB: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#e21d27', alignItems: 'center', justifyContent: 'center' },
  pickABText: { color: '#fff', fontWeight: '900', fontSize: 16 },
  pickText: { fontFamily: F.display, fontSize: 16, lineHeight: 26 },
  penQRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  penQ: { fontSize: 16, fontWeight: '900' },
  penQSub: { fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  penGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  penTile: { width: '31.5%', minHeight: 64, borderRadius: R.lg, borderWidth: 2, borderBottomWidth: 6, paddingVertical: 8, paddingHorizontal: 12, justifyContent: 'center', overflow: 'hidden' },
  penName: { fontSize: 16, fontWeight: '900' },
  penMeta: { fontSize: 12, fontWeight: '900', opacity: 0.7 },
  stamp: { position: 'absolute', right: 6, top: '50%', marginTop: -15, width: 30, height: 30, borderRadius: 15, borderWidth: 3, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-14deg' }] },
  stampText: { fontFamily: F.display, fontSize: 14 },
  penHead: { fontSize: 12, fontWeight: '900', letterSpacing: 1.5, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 12, paddingRight: 16, paddingLeft: 12, borderRadius: 999 },
  chipDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: 'rgba(0,0,0,0.25)' },
  chipText: { fontWeight: '900', fontSize: 14 },
  chipN: { fontSize: 12, opacity: 0.7 },
  choices: { flexDirection: 'row', gap: 12 },
  choice: { flex: 1, borderRadius: R.lg, borderWidth: 2, paddingVertical: 16, paddingHorizontal: 12, alignItems: 'center', gap: 4 },
  choiceHot: { fontSize: 16, fontWeight: '900' },
  choiceTitle: { fontWeight: '900', fontSize: 14 },
  choiceSub: { fontSize: 12, fontWeight: '700', opacity: 0.75, textAlign: 'center' },
  subActs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  subBtn: { borderRadius: R.md, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1.5, borderColor: 'rgba(244,244,245,0.35)' },
  revenge: { borderWidth: 1.5 },
  subText: { fontWeight: '900', fontSize: 14 },
  ghost: { borderWidth: 2, borderRadius: R.lg, padding: 16, alignItems: 'center' },
  ghostText: { fontWeight: '900' },
  hint: { textAlign: 'center', fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  big: {
    paddingVertical: 20, borderRadius: R.lg, alignItems: 'center',
    ...SH.press,
  },
  bigText: { fontSize: 20, fontWeight: '900' },
});
