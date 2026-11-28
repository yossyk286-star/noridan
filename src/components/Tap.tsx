import { useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Animated, Easing, Pressable, StyleSheet, type PressableProps, type PressableStateCallbackType, type StyleProp, type ViewStyle } from 'react-native';
import { Haptics } from '../lib/vibe';
import { MOTION } from '../theme';

const APressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> | ((s: PressableStateCallbackType) => StyleProp<ViewStyle>);
  /** 押した時にどこまで縮むか */
  scaleTo?: number;
  /** 押した瞬間に軽くブルッとさせる（案37 ふつうのボタンでは鳴らさへん。大事な所だけ true） */
  haptic?: boolean;
  /** 案38 戻り方：snap＝スッと戻る（ふつう）、puni＝少しだけはねる（ゲームの大きいボタン） */
  feel?: 'snap' | 'puni';
  /** 出てすぐ（0.3秒以内）の押しは無視する連打よけ。反射を試す所だけ false */
  guard?: boolean;
};

/** 押せる範囲は最低44pt（見た目はそのまま、hitSlopで広げる） */
const MIN_HIT = 44;

/**
 * 押した感触つきのボタン。押すとスッと沈んで、離すとスッ（snap）かぷにっ（puni）と戻る（Pressableと同じ使い方）
 */
export function Tap({ style, onPressIn, onPressOut, scaleTo = 0.96, haptic = false, feel = 'snap', disabled, guard = true, onPress, onLayout, hitSlop, ...rest }: Props) {
  const v = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = useState(false);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const born = useRef(Date.now());
  const slop = hitSlop ?? (box ? { left: Math.max(0, (MIN_HIT - box.w) / 2), right: Math.max(0, (MIN_HIT - box.w) / 2), top: Math.max(0, (MIN_HIT - box.h) / 2), bottom: Math.max(0, (MIN_HIT - box.h) / 2) } : undefined);
  const resolved = typeof style === 'function' ? style({ pressed, hovered: false } as PressableStateCallbackType) : style;
  const flat = (StyleSheet.flatten(resolved) ?? {}) as ViewStyle;
  const transform = [...((flat.transform as any[]) ?? []), { scale: v }];
  return (
    <APressable
      accessibilityRole="button"
      {...rest}
      disabled={disabled}
      hitSlop={slop}
      onLayout={(e: LayoutChangeEvent) => { const { width, height } = e.nativeEvent.layout; if (!box || box.w !== width || box.h !== height) setBox({ w: width, h: height }); onLayout?.(e); }}
      onPress={onPress ? (e) => { if (guard && Date.now() - born.current < 300) return; onPress(e); } : undefined}
      onPressIn={(e) => {
        setPressed(true);
        Animated.timing(v, { toValue: scaleTo, duration: MOTION.press, easing: Easing.bezier(...MOTION.easeOut), useNativeDriver: true }).start();
        if (haptic && !disabled) Haptics.selectionAsync().catch(() => {});
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        if (feel === 'puni') Animated.spring(v, { toValue: 1, friction: 6, tension: 220, useNativeDriver: true }).start();
        else Animated.timing(v, { toValue: 1, duration: MOTION.in, easing: Easing.bezier(...MOTION.easeOut), useNativeDriver: true }).start();
        onPressOut?.(e);
      }}
      style={[flat, { transform }]}
    />
  );
}
