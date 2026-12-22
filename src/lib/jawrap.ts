// 日本語の文を「読みやすい切れ目」だけで折り返すための下ごしらえ（Web 版 views.js の jaWrap と同じ考え方）。
// BudouX で文節に分けたあと、読みにくい切れ目（「、」だけ・助詞だけ・「…」と・数字と単位）をつぶし、
// 切れ目には ZWSP（ゼロ幅スペース）、文節の中には WJ（ゼロ幅の糊）を入れて「文節の途中では折らへん」にする。
// 表示の時だけ使う。お題の元データや読み上げには入れへん。
import type { Segment } from '../types';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const budoux: { parse(text: string): string[] } = require('./budouxJa');

const ZW = '​';
const WJ = '⁠';
const CLOSE = /^[？！?!。、，．」』）〕…ー～〜]/;
const UNIT = /^[秒回個つ周°％%分円人枚年度日時間件杯本問番歳]/;
const TAIL = /^[とをにがはもでへのや]|^(って|から|まで|より|だけ|など|ほど|ので|のに|けど)/;
const vis = (s: string) => [...s.replace(/[、。，．！？!?」』）〕…ー～〜\s]/g, '')].length;

/** 文節を読みやすい単位にまとめ直す。cap = 1行に入る文字数の目安 */
export function jaMerge(parts: string[], cap: number): string[] {
  const a: string[] = [];
  const q = [...parts];
  while (q.length) {
    const p = q.shift() as string;
    const prev = a[a.length - 1];
    if (prev !== undefined) {
      const m = p.match(CLOSE);
      if (m) { a[a.length - 1] += m[0]; if (p.length > m[0].length) q.unshift(p.slice(m[0].length)); continue; }
      if (/^(へん|ど[、。]?$)/.test(p)) { a[a.length - 1] += p; continue; }
      if (/〜$/.test(prev)) { a[a.length - 1] += p; continue; }
      if (/\d$/.test(prev) && UNIT.test(p)) { a[a.length - 1] += p; continue; }
      if (/[」』）]$/.test(prev) && TAIL.test(p)) { a[a.length - 1] += p; continue; }
    }
    a.push(p);
  }
  // かぎ括弧の中身は、1行に入る長さなら1かたまりに（入らんほど長いなら文節のまま）
  const out: string[] = [];
  let buf: string[] | null = null;
  for (const p of a) {
    if (buf === null) { const i = p.lastIndexOf('「'); if (i >= 0 && !p.includes('」', i)) { buf = [p]; continue; } out.push(p); }
    else { buf.push(p); const j = buf.join(''); if (j.includes('」', j.lastIndexOf('「'))) { if (j.length - j.lastIndexOf('「') <= cap) out.push(j); else out.push(...buf); buf = null; } }
  }
  if (buf !== null) out.push(...buf);
  // 1字だけの切れ端と、最後の1〜2字は隣とくっつける
  const r: string[] = [];
  for (let k = 0; k < out.length; k++) {
    const p = out[k];
    const last = k === out.length - 1;
    if (r.length && last && vis(p) <= 2) { r[r.length - 1] += p; continue; }
    if (vis(p) <= 1 && !/[、。！？!?]$/.test(p)) { if (!last) { out[k + 1] = p + out[k + 1]; continue; } if (r.length) { r[r.length - 1] += p; continue; } }
    r.push(p);
  }
  while (r.length > 1 && vis(r[r.length - 1]) <= 3 && !/[、。]$/.test(r[r.length - 2]) && r[r.length - 2].length + r[r.length - 1].length <= cap + 1) r.splice(r.length - 2, 2, r[r.length - 2] + r[r.length - 1]);
  // 1行に入らんほど長い切れ端は、行に入る長さで割る。割る所は「助詞の後ろ」「カタカナ→ひらがな」「ひらがな→漢字・カタカナ」の変わり目か「閉じかっこの後ろ」（漢字→ひらがなは、後ろにひらがなが3字以上続く時だけ「無視／したことある」。「言／う」「変／わる」にはせえへん）。
  // 「？」「。」「」」・小さい字・のばし棒の前と、最後の1字の前では割らへん（12/22「なのは／？」「マッチングアプ／リ」の直し）
  const fin: string[] = [];
  const ok = (p: string, i: number) => i >= 2 && p.slice(i).replace(/[、。，．？！?!」』）…]+$/, "").length >= 2 && !/[、。，．？！?!」』）〕…ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ]/.test(p[i]) &&
    ((/[をにがはでともへの]/.test(p[i - 1]) && /[一-龥ァ-ヶー0-9A-Za-z]/.test(p[i - 2])) || (/[ァ-ヶー]/.test(p[i - 1]) && /[ぁ-ゖ]/.test(p[i])) || (/[ぁ-ゖ]/.test(p[i - 1]) && /[一-龥ァ-ヶ]/.test(p[i])) || (/[一-龥]/.test(p[i - 1]) && /[ァ-ヶ]/.test(p[i])) || (/[ァ-ヶー]/.test(p[i - 1]) && /[一-龥]/.test(p[i])) || (/[一-龥]/.test(p[i - 1]) && /^[ぁ-ゖ]{3}/.test(p.slice(i))) || /[」』）]/.test(p[i - 1]));
  for (const p of r) {
    if (p.length <= cap) { fin.push(p); continue; }
    let st = 0, cand = -1;
    for (let i = 1; i <= p.length; i++) {
      if (i < p.length && i > st && ok(p, i)) cand = i;
      if (i - st > cap && cand > st) { fin.push(p.slice(st, cand)); st = cand; cand = -1; }
    }
    fin.push(p.slice(st));
  }
  return fin;
}

const JA = /[぀-ヿ一-鿿]/;
// いま遊んでる人の名前。文の中にあったら「ゆう|たろう」「みか|こちゃん」と途中で割らへん
let NAMES: string[] = [];
export function setWrapNames(names: string[]) { NAMES = [...new Set(names.filter((n) => n && n.length >= 2))].sort((a, b) => b.length - a.length); memo.clear(); }
/** 名前の位置（[始まり, 終わり) の配列） */
function nameRanges(S: string, extra: [number, number][]): [number, number][] {
  const r: [number, number][] = [...extra];
  for (const n of NAMES) for (let i = S.indexOf(n); i >= 0; i = S.indexOf(n, i + n.length)) r.push([i, i + n.length]);
  return r;
}
const memo = new Map<string, string[]>();
function chunksOf(S: string, cap: number, prot: [number, number][]): string[] {
  const k = cap + '|' + S + '|' + prot.join();
  let c = memo.get(k);
  if (!c) {
    // 名前は「名名名」に置きかえてから文節に分ける（名前の中で分けられんように）。長さは同じ
    let P = S;
    for (const [a, b] of prot) P = P.slice(0, a) + '名'.repeat(b - a) + P.slice(b);
    const parts = jaMerge(budoux.parse(P), cap);
    // 置きかえ前の文字にもどす
    let pos = 0;
    c = parts.map((p) => { const t = S.slice(pos, pos + p.length); pos += p.length; return t; });
    if (memo.size > 400) memo.clear();
    memo.set(k, c);
  }
  return c;
}

/** お題の segments に折り返し位置を入れる（名前の中では切らへん）。元の配列は触らへん */
export function wrapSegments(segments: Segment[], cap = 8): Segment[] {
  const S = segments.map((s) => s.text).join('');
  if (S.length < 7 || !JA.test(S) || S.includes(ZW) || S.includes(WJ)) return segments; // もう処理済みなら触らへん
  // 名前（hl の部分と、いま遊んでる人の名前）
  let o2 = 0;
  const prot = nameRanges(S, segments.flatMap((s) => { const r: [number, number][] = s.hl && s.text.length >= 2 ? [[o2, o2 + s.text.length]] : []; o2 += s.text.length; return r; }));
  const parts = chunksOf(S, cap, prot);
  const cut = new Set<number>();
  const inChunk = new Set<number>(); // 文節の中（ここは糊で止める）
  let pos = 0;
  parts.forEach((p, k) => {
    if (k > 0) cut.add(pos);
    if (p.length <= 10) for (let i = 1; i < p.length; i++) inChunk.add(pos + i);
    pos += p.length;
  });
  // 名前の中は切らへん・糊でくっつける
  for (const [a, b] of prot) for (let i = a; i < b; i++) { if (i > a) { cut.delete(i); inChunk.add(i); } }
  let off = 0;
  return segments.map((s) => {
    if (s.x2) { off += s.text.length; return s; }
    let res = '';
    for (let i = 0; i < s.text.length; i++) {
      const g = off + i;
      if (cut.has(g)) res += ZW;
      else if (/[〜～・]/.test(S[g - 1] ?? '')) res += WJ;
      else if (inChunk.has(g)) { if (!(/[A-Za-z0-9]/.test(S[g - 1]) && /[A-Za-z0-9]/.test(S[g]))) res += WJ; } // 英数字どうしは元から割れへんので糊いらん
      else if (/[」』）]/.test(S[g - 1] ?? '') && TAIL.test(S.slice(g))) res += WJ;
      res += s.text[i];
    }
    off += s.text.length;
    return { ...s, text: res };
  });
}

/** ふつうの1本の文字列版（ボタン・説明など）。名前は区別せえへんので、短い文向け */
export function wrapText(text: string, cap = 8): string {
  if (typeof text !== 'string') return text;
  return wrapSegments([{ text }], cap)[0].text;
}
