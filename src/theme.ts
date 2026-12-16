import type { Level } from './types';

export const C = {
  ink: '#111214',
  paper: '#f4f4f5',
  yuru: '#ffd23f',
  futsu: '#ff5d8f',
  jigoku: '#0d0b0b',
  blood: '#ff2a2a',
  muted: '#81858e',
  cream: '#fafafa',
  sumi: '#232528',
  night: '#b69cff',
  deep: '#c58bff',
  bombEdge: '#ff7a1a',
};

/** 38 色の役割：1つの色に1つの意味。黄=押すとこ／ピンク=今の番・今の人／赤=罰・危ない／水色=お知らせ・情報／紫=夜（メンバーの色は丸の中だけ） */
export const ROLE = { press: C.yuru, turn: C.futsu, danger: C.blood, info: '#4dd4ff', night: C.night } as const;

/** D 色は「面」と「その上の字」をペアで持つ（shadcn の background/foreground と同じ考え。Web版 template.html の :root と同じ名前・同じ値）
 *  ベタ塗りの面には *Fg の字を乗せる。字だけで使う赤・緑は textOn(色, その場所のふつうの字の色) で、明るい面でも暗い面でも読める濃さにする */
export const T = {
  press: C.yuru, pressFg: C.ink,
  turn: C.futsu, turnFg: C.ink,
  danger: '#e21d27', dangerFg: '#ffffff', dangerBright: '#ff3b3b', dangerDeep: '#c8102e',
  ok: '#17804a', okFg: '#ffffff', okBright: '#1f9d55',
  warn: '#a8540f', warnFg: '#ffffff', warnText: '#9c4e0e',
  info: '#4dd4ff', infoFg: C.ink,
  skip: '#56688f',
} as const;

/** E 角丸は5段だけ（Web版 --r-sm〜--r-full と同じ）。2〜5 の細い線と、丸（幅の半分）はそのまま */
export const R = { sm: 10, md: 14, lg: 20, xl: 28, full: 999 } as const; // next: 今どきのアプリに合わせて少し丸く
/** 案5 動きの決まり（Web版の --ease-* / --t-* と同じ）。長さは ms、カーブは Easing.bezier に渡す4つの数 */
export const MOTION = {
  press: 140, in: 200, move: 300, show: 300, // next: 押した反応0.14秒、ふだんの動きは0.3秒以内
  easeOut: [0.23, 1, 0.32, 1] as [number, number, number, number],
  easeInOut: [0.77, 0, 0.175, 1] as [number, number, number, number],
  easePop: [0.23, 1, 0.32, 1] as /* next: 弾むのは主役だけ */ [number, number, number, number],
} as const;
/** E 影は3段だけ（ノリダンの沈むボタンの影）。光る演出は別 */
export const SH = {
  press: { shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 0, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  pressSm: { shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 0, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  pressed: { shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 0, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
} as const;

/** 2色を混ぜる（Web版の color-mix(in srgb, a p%, b) と同じ） */
export const mix = (a: string, b: string, p: number) => {
  const h = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const A = h(a), B = h(b.length >= 7 ? b.slice(0, 7) : '#ffffff');
  return '#' + A.map((v, i) => Math.round(v * p + B[i] * (1 - p)).toString(16).padStart(2, '0')).join('');
};
/** 赤・緑の字を、その場所のふつうの字の色（fg）と混ぜて読める濃さにする。暗い面（fg が明るい）→明るめ、札の上（fg が黒）→濃いめ */
export const textOn = (col: string, fg: string) => (/^#[0-9a-f]{6}/i.test(fg) ? mix(col, fg, 0.7) : col);

export const LEVEL_LABEL: Record<Level, string> = { yurume: 'ゆるめ', futsu: '普通', jigoku: '地獄' };
export const LEVEL_SUB: Record<Level, string> = { yurume: '軽いお題・軽い罰', futsu: 'ちょい恥ずかしい', jigoku: '容赦なし・重い罰' };

/** 地獄度ごとの画面の色。背景はどれも暗い色にそろえて、地獄度の色は札の縁だけに使う（見やすさ優先） */
export type Pal = { bg: string; fg: string; muted: string; chip: string; cardBg: string; cardFg: string; cardEdge: string; /** ネオン看板の時の管の色 */ neon?: string; /** 地獄（赤黒の配色） */ jigoku?: boolean };
export const STAGE: Record<Level, Pal> = {
  yurume: { bg: C.ink, fg: C.paper, muted: 'rgba(244,244,245,0.66)', chip: 'rgba(244,244,245,0.08)', cardBg: C.cream, cardFg: C.sumi, cardEdge: C.yuru },
  futsu: { bg: C.ink, fg: C.paper, muted: 'rgba(244,244,245,0.66)', chip: 'rgba(244,244,245,0.08)', cardBg: C.cream, cardFg: C.sumi, cardEdge: C.futsu },
  jigoku: { bg: C.ink, fg: C.paper, muted: 'rgba(244,244,245,0.66)', chip: 'rgba(244,244,245,0.08)', cardBg: '#170b0b', cardFg: C.blood, cardEdge: C.blood, jigoku: true },
};

/** 夜モード：夜お題・深夜お題が出たら店の照明が落ちてネオン看板になる */
export const NEON_BG = '#0b0812';
export const neonPal = (nc: string): Pal => ({
  bg: NEON_BG, fg: '#f4ecff', muted: 'rgba(244,236,255,0.62)', chip: 'rgba(244,236,255,0.1)',
  cardBg: '#120c1d', cardFg: '#ffffff', cardEdge: nc, neon: nc,
});

/** お題札の種類ごとの見た目（普通のお題は地獄度の色のまま） */
export const CARD_LOOK = {
  yoru: { bg: '#120c1d', fg: '#ffffff', edge: C.night },
  deep: { bg: '#120c1d', fg: '#ffffff', edge: C.deep },
  event: { bg: C.ink, fg: '#ff7a7a', edge: C.blood },
  bomb: { bg: '#0e0e0e', fg: '#ffffff', edge: C.bombEdge },
};

/** 色に透明度をつける（#rrggbb → #rrggbbaa） */
export const alpha = (hex: string, a: number) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

export const MEMBER_COLORS = [
  '#ffd23f', '#ff5d8f', '#4dd4ff', '#7cf06b', '#ff9a3c', '#b69cff',
  '#c3c7d0', '#ff4f4f', '#3cffc8', '#f5a3ff', '#c8ff3c', '#9ab0ff',
];
export const colorOf = (i: number) => MEMBER_COLORS[i % MEMBER_COLORS.length];

/** フォント未読込でもシステムフォントで表示される */
export const F = {
  display: 'DelaGothicOne_400Regular',
};
/**
 * 案07 ふつうの字も同梱のフォント（Zen Kaku Gothic New、Web版と同じ）。端末の字（ヒラギノ／Noto）に頼らず、iPhone と Android で同じ見た目に。
 * 太さごとに別のフォントなので、fontWeight を見て選ぶ（Web版が 500/700/900 だけ読むのと同じ寄せ方：600→700、800→900）。
 * App がフォントを読み終えたら FONTS.ready = true（読めへんかった時は端末の字のまま）
 */
export const FONTS = { ready: false };
export const BODY = { medium: 'ZenKakuGothicNew_500Medium', bold: 'ZenKakuGothicNew_700Bold', black: 'ZenKakuGothicNew_900Black' } as const;
export function bodyFamily(weight?: string | number): string {
  const w = weight === 'bold' ? 700 : weight == null || weight === 'normal' ? 500 : +weight || 500;
  return w >= 800 ? BODY.black : w >= 600 ? BODY.bold : BODY.medium;
}
/** 入力欄など JaText を通らん所に足す（読めてへん時は何もせん） */
export const bodyFont = (weight?: string | number) => (FONTS.ready ? { fontFamily: bodyFamily(weight), fontWeight: 'normal' as const } : null);

/** C 使えないボタン：薄くするだけやと理由が読めへん → 点線の枠・影なし・字は読める濃さ（Web版 .big:disabled と同じ） */
export const disabledBox = (fg: string) => ({ backgroundColor: 'transparent', borderWidth: 2, borderStyle: 'dashed' as const, borderColor: alpha(fg.slice(0, 7), 0.35), shadowOpacity: 0, elevation: 0 });
export const disabledText = (fg: string) => alpha(fg.slice(0, 7), 0.78);

/** 案23 暗い店モード：札とボタンの白を少し落とす（字の濃さはそのまま）。App が setDim で切り替える */
export const DIM = { on: false };
export const DIM_BTN = '#bfc2cc';
export function setDim(on: boolean) {
  DIM.on = on;
  STAGE.yurume.cardBg = on ? '#bcbfc9' : C.cream;
  STAGE.futsu.cardBg = on ? '#bcbfc9' : C.cream;
}
