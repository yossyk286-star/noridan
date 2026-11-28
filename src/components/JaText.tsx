// RN の Text に、日本語の読みやすい折り返し（jawrap）を入れたもの。画面の文字は全部これを通す。
// 文字列の子だけ触る。名前など入れ子の Text は、それぞれの文字列ごとに処理される
import { forwardRef, type ReactNode } from 'react';
import { StyleSheet, Text as RNText, type TextProps } from 'react-native';
import { wrapText } from '../lib/jawrap';

const JA = /[぀-ヿ一-鿿]/;

function wrapChildren(ch: ReactNode): ReactNode {
  if (typeof ch === 'string') return ch.length >= 7 && JA.test(ch) ? wrapText(ch) : ch;
  if (Array.isArray(ch)) {
    // 文字列と数字だけなら1本の文として扱う（「{n}回で」のような並び）
    if (ch.every((c) => typeof c === 'string' || typeof c === 'number')) {
      const s = ch.join('');
      return s.length >= 7 && JA.test(s) ? wrapText(s) : ch;
    }
    return ch.map((c) => (typeof c === 'string' && c.length >= 7 && JA.test(c) ? wrapText(c) : c));
  }
  return ch;
}

// 案6 「文字を大きく」設定をしていても崩れへんように、見出し（24以上）は1.3倍まで、ふつうの字は2倍まで
function capOf(style: TextProps['style']): number {
  const f = (StyleSheet.flatten(style) ?? {}) as { fontSize?: number; fontFamily?: string };
  return (f.fontSize ?? 14) >= 24 ? 1.3 : 2;
}
export const Text = forwardRef<RNText, TextProps>(function Text({ children, ...rest }, ref) {
  return <RNText ref={ref} maxFontSizeMultiplier={capOf(rest.style)} {...rest}>{wrapChildren(children)}</RNText>;
});
export type Text = RNText;
