import type { ComponentRef } from 'react';
// RN の Text に、日本語の読みやすい折り返し（jawrap）を入れたもの。画面の文字は全部これを通す。
// 文字列の子だけ触る。名前など入れ子の Text は、それぞれの文字列ごとに処理される
import { createContext, forwardRef, useContext, type ReactNode } from 'react';
import { StyleSheet, Text as RNText, type TextProps } from 'react-native';
import { wrapText } from '../lib/jawrap';
import { F, FONTS, bodyFamily } from '../theme';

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
// 案07 字の形：fontFamily が無かったら、太さ（fontWeight）に合わせて同梱のフォントを選ぶ。
// 入れ子の Text は親の字を引きつぐ（太さを変えた時だけ選び直す。親がロゴの字なら、そのまま）
const FamilyCtx = createContext<string | null>(null);
function withFamily(style: TextProps['style'], parent: string | null): { style: TextProps['style']; fam: string | null } {
  const f = (StyleSheet.flatten(style) ?? {}) as { fontFamily?: string; fontWeight?: string | number };
  if (f.fontFamily) return { style, fam: f.fontFamily };
  if (!FONTS.ready) return { style, fam: parent };
  if (parent && (f.fontWeight == null || parent === F.display)) return { style, fam: parent };
  const fam = bodyFamily(f.fontWeight);
  return { style: [style, { fontFamily: fam, fontWeight: 'normal' }], fam };
}
export const Text = forwardRef<ComponentRef<typeof RNText>, TextProps>(function Text({ children, style, ...rest }, ref) {
  const parent = useContext(FamilyCtx);
  const w = withFamily(style, parent);
  return (
    <FamilyCtx.Provider value={w.fam}>
      <RNText ref={ref} maxFontSizeMultiplier={capOf(style)} {...rest} style={w.style}>{wrapChildren(children)}</RNText>
    </FamilyCtx.Provider>
  );
});
export type Text = RNText;
