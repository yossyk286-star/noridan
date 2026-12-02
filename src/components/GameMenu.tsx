import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Haptics } from '../lib/vibe';
import { Text } from './JaText';
import { Tap } from './Tap';
import { C, R } from '../theme';
import { Icon, type IconName } from './Icon';
import { SwipeSheet } from './Motion';
import { usePrefs } from '../lib/prefs';
import { isClockRunning, useClockHold } from '../lib/useCountdown';
import { CARDS, blockCard } from '../lib/game';
import { toastFx } from '../lib/fx';

type Props = {
  visible: boolean;
  meta: string;
  /** 上下反転（上のバーから⋯の中に戻した） */
  flipped?: boolean;
  onFlip?: () => void;
  onEnd: () => void;
  onRules: () => void;
  onSettings: () => void;
  onQuit: () => void;
  onClose: () => void;
  /** ルール早見表の説明（モードごと） */
  rulesSub?: string;
  /** 1手戻す（戻せる時だけ渡す） */
  onUndo?: () => void;
};

/** ゲーム中の「⋯」メニュー。画面をスッキリさせるために、たまにしか使わん操作はここに寄せる */
export default function GameMenu({ visible, meta, flipped, onFlip, onEnd, onRules, onSettings, onQuit, onClose, rulesSub, onUndo }: Props) {
  const { dual, setDual, onInout } = usePrefs();
  useClockHold(visible); // メニューを開いてる間は時計を止める
  // 結果発表・やめるは押し間違えたら戻れへんので、1回だけ確認を挟む
  const [ask, setAsk] = useState<null | 'end' | 'quit'>(null);
  useEffect(() => {
    if (!visible) setAsk(null);
  }, [visible]);
  const item = (icon: IconName, title: string, sub: string, onPress: () => void, extra?: { danger?: boolean; state?: string; hot?: boolean; keep?: boolean }) => (
    <Tap
      style={({ pressed }) => [s.item, extra?.hot && s.hot, pressed && { opacity: 0.7 }]}
      onPress={() => {
        if (!extra?.keep) onClose();
        onPress();
      }}
    >
      <Icon name={icon} color={extra?.danger ? '#ff6b62' : extra?.hot ? C.ink : C.paper} />
      <View style={{ flex: 1 }}>
        <Text style={[s.title, extra?.danger && { color: '#ff6b62' }, extra?.hot && { color: C.ink }]}>{title}</Text>
        <Text style={[s.sub, extra?.hot && { color: 'rgba(20,18,16,0.65)' }]}>{sub}</Text>
      </View>
      {extra?.state && <Text style={s.state}>{extra.state}</Text>}
    </Tap>
  );
  const big = (icon: IconName, title: string, onPress: () => void, extra?: { hot?: boolean; keep?: boolean; off?: boolean }) => (
    <Tap
      disabled={extra?.off}
      style={[s.big, extra?.hot && s.hot, extra?.off && { opacity: 0.4 }]}
      onPress={() => {
        if (!extra?.keep) onClose();
        onPress();
      }}
    >
      <Icon name={icon} size={26} color={extra?.hot ? C.ink : C.paper} />
      <Text style={[s.bigText, extra?.hot && { color: C.ink }]}>{title}</Text>
    </Tap>
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.back} onPress={onClose}>
        <SwipeSheet style={s.sheet} onClose={onClose}>
          {/* 縦が足りん端末では中身をスクロール（項目は縮めへん。閉じるはいつも下に見える） */}
          <ScrollView style={s.scroll} contentContainerStyle={s.scrollIn} bounces={false} showsVerticalScrollIndicator={false}>
          <Text style={s.meta}>{meta}</Text>
          {isClockRunning() && (
            <View style={s.hold}>
              <Icon name="timer" size={16} color={C.muted} />
              <Text style={s.holdText}>時計は止めてる。閉じたら続きから</Text>
            </View>
          )}
          {ask ? (
            <>
              <Text style={s.askTitle}>{ask === 'end' ? 'ここで結果発表する？' : 'ゲームをやめる？'}</Text>
              <Text style={s.sub}>{ask === 'end' ? 'ゲームはここで終わり。罰が一番多い人を発表するで' : '罰の記録は消えて、最初の画面に戻る'}</Text>
              <Tap
                style={[s.askBtn, { backgroundColor: ask === 'end' ? '#ffd23f' : '#e8202a' }]}
                onPress={() => {
                  const go = ask === 'end' ? onEnd : onQuit;
                  setAsk(null);
                  onClose();
                  go();
                }}
              >
                <Text style={[s.askBtnText, { color: ask === 'end' ? C.ink : '#fff' }]}>{ask === 'end' ? '結果発表する' : 'やめる'}</Text>
              </Tap>
              <Tap style={s.ghost} onPress={() => setAsk(null)}>
                <Text style={s.ghostText}>続ける</Text>
              </Tap>
            </>
          ) : (
          <>
          <View style={s.bigRow}>
            {big('flag', '結果発表', () => setAsk('end'), { hot: true, keep: true })}
            {big('undo', '1手戻す', onUndo ?? (() => {}), { off: !onUndo })}
            {big('book', 'ルール', onRules)}
          </View>
          {/* 改善07 直前に出たお題か罰を、次から出さへん（設定の「お題と罰の札」で戻せる） */}
          {CARDS.current && item('exit', `${CARDS.current.batsu ? 'この罰' : 'この札'}はもう出さん`, `「${CARDS.current.t.replace(/\{[PXY]\}/g, '○○').slice(0, 24)}…」次から出えへん。設定で戻せる`, () => { const c = CARDS.current; if (c && blockCard(c.t)) toastFx(c.batsu ? 'この罰はもう出えへん' : 'この札はもう出えへん'); CARDS.current = null; })}
          {onInout && item('users', 'メンバーの出入り', '今来た人を入れる・先に帰る人を外す', onInout)}
          {onFlip && item('flip', '上下反転', '向かいの人に画面を向ける', onFlip, { state: flipped ? 'オン' : 'オフ' })}
          {item('split', '向かい合わせ表示', '机の真ん中に置いて、両側から読める', () => setDual(!dual), { state: dual ? 'オン' : 'オフ' })}
          {item('gear', '設定', '効果音・読み上げ・遊び方', onSettings)}
          <HoldQuit onDone={() => { onClose(); onQuit(); }} />
          </>
          )}
          </ScrollView>
          {!ask && (
            <Tap style={s.ghost} onPress={onClose}>
              <Text style={s.ghostText}>閉じる</Text>
            </Tap>
          )}
        </SwipeSheet>
      </Pressable>
    </Modal>
  );
}

/** 案35 「ゲームをやめる」は長押し（1.2秒）。確認画面を挟まんでも、うっかり押しではやめへん */
const HOLD_MS = 1200;
function HoldQuit({ onDone }: { onDone: () => void }) {
  const fill = useRef(new Animated.Value(0)).current;
  const [hint, setHint] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = useRef(false);
  const start = () => {
    done.current = false;
    setHint(false);
    Animated.timing(fill, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: false }).start();
    t.current = setTimeout(() => { done.current = true; Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)?.catch?.(() => {}); onDone(); }, HOLD_MS);
  };
  const stop = () => {
    if (t.current) clearTimeout(t.current);
    if (done.current) return;
    fill.stopAnimation();
    Animated.timing(fill, { toValue: 0, duration: 200, useNativeDriver: false }).start();
    setHint(true);
  };
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);
  return (
    <Pressable onPressIn={start} onPressOut={stop} accessibilityRole="button" accessibilityLabel="ゲームをやめる（長押し）" style={[s.item, { overflow: 'hidden' }]}>
      <Animated.View pointerEvents="none" style={[s.holdFill, { width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
      <Icon name="exit" color="#ff6b62" />
      <View style={{ flex: 1 }}>
        <Text style={[s.title, { color: '#ff6b62' }]}>ゲームをやめる</Text>
        <Text style={[s.sub, hint && { color: '#ffd23f' }]}>{hint ? 'もうちょい長く押して' : '長押しでやめる・罰の記録は消える'}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  holdFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,42,42,0.45)' },
  bigRow: { flexDirection: 'row', gap: 8 },
  big: { flex: 1, minHeight: 76, borderRadius: R.lg, backgroundColor: 'rgba(247,243,234,0.08)', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12 },
  bigText: { color: C.paper, fontWeight: '900', fontSize: 13 },
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#1d1a17', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 36, gap: 8, width: '100%', maxWidth: 560, alignSelf: 'center', maxHeight: '88%' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollIn: { gap: 8 },
  grip: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(247,243,234,0.25)', alignSelf: 'center', marginBottom: 6 },
  meta: { color: C.muted, fontSize: 13, fontWeight: '900', letterSpacing: 2, marginBottom: 4 },
  hold: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  holdText: { color: C.muted, fontSize: 13, fontWeight: '800' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, minHeight: 56, flexShrink: 0, borderRadius: R.lg, backgroundColor: 'rgba(247,243,234,0.06)' },
  hot: { backgroundColor: '#ffd23f' },
  askTitle: { color: C.paper, fontSize: 24, fontWeight: '900' },
  askBtn: { borderRadius: R.lg, padding: 20, alignItems: 'center', marginTop: 8 },
  askBtnText: { fontSize: 17, fontWeight: '900' },
  title: { color: C.paper, fontWeight: '900', fontSize: 17 },
  sub: { color: C.muted, fontSize: 13, fontWeight: '700', marginTop: 2 },
  state: { color: C.paper, fontSize: 13, fontWeight: '900', paddingVertical: 4, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(247,243,234,0.1)', overflow: 'hidden' },
  ghost: { borderWidth: 2, borderColor: 'rgba(247,243,234,0.16)', borderRadius: R.lg, padding: 16, alignItems: 'center', marginTop: 4 },
  ghostText: { color: C.paper, fontWeight: '900' },
});
