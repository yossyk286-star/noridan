import odai from '../data/odai.json';
import events from '../data/events.json';
import batsu from '../data/batsu.json';
import dateJson from '../data/date.json';
import bombs from '../data/bombs.json';
import boardJson from '../data/board.json';
import ngwords from '../data/ngwords.json';
import voteJson from '../data/vote.json';
import marksJson from '../data/marks.json';
import gestureJson from '../data/gesture.json';
import homeruJson from '../data/homeru.json';
import wolfJson from '../data/wolf.json';
import pittariJson from '../data/pittari.json';
import duoJson from '../data/duo.json';
import oshiJson from '../data/oshi.json';
import { LEVEL_LABEL } from '../theme';
import { load, save } from './storage';
import { HEISEI, MC, PACK_NAME, RYUKO, TN, airLevel, packOn, tenTake } from './tonight';
import type { Card, Cell, GameEvent, GachaItem, Level, Member, Night, Rule, Segment } from '../types';

export const BOARD = boardJson as Cell[];
export const GOAL = BOARD.length - 1;
const EVENTS = events as GameEvent[];

/** 各要素が出る確率 */
/**
 * 深夜モードを出すか。App Store審査で引っかかったら false にしてビルド
 * （Web版はそのままtrueでOK）
 */
export const ALLOW_SHINYA = true;

/**
 * お酒なし・体に触るのなし（設定。App が設定を読んだ時・変えた時に入れる）。
 * お題・罰・指令・王様の命令から外す（ワードウルフの言葉などは外さへん）
 */
export const CONTENT = { sober: false, noTouch: false, kokon: true, shy: false, ver: 0 };
/** 案11 「初めましての人がおる」（3人以上の時だけ）：身内ネタ・キツい指名・元恋人の札を外す。script.js の SHY_NG と同じ */
export const SHY_NG = /\{[XPAB]\}番?の(モノマネ|口ぐせ|LINEアイコン)|の口ぐせを(1つ|当て|マネ)|口ぐせを\{X\}|いつもありがとう|言えてなかった|第一印象と今|元恋人|元カレ|元カノ|経験人数|付き合った人数|この中で一番、?「?(信用|性格|おもんな|給料|ケチ|嘘つき|うざ|空気読めな|頭悪|ダサ|モテな|老け|ブス|ブサ|しょうもな|貧乏|メンヘラ|浮気)/;
export function setShy(on: boolean) {
  if (CONTENT.shy === on) return;
  CONTENT.shy = on;
  CONTENT.ver++;
}
/** スイッチの状態（設定の「初めまして」からも変える）。人数が3人以上の時だけ CONTENT.shy に効かせる */
export const SHY = { on: false, n: 0, fns: new Set<(on: boolean) => void>() };
export function setShyPref(on: boolean) {
  SHY.on = on;
  setShy(on && SHY.n >= 3);
  SHY.fns.forEach((f) => f(on));
}
export function setShyCount(n: number) {
  SHY.n = n;
  setShy(SHY.on && n >= 3);
}
/** 設定「古今東西」OFFで外すお題（nd_kokon） */
export const KOKON_NG = /古今東西|山手線ゲーム/;
export const SOBER_NG = /お酌|ひと口|ふた口|飲む|飲みに|飲みっぷり|酒に|二日酔|飲め|飲ませ|飲んで|飲んだ|一気|お酒|酒豪|酒癖|酒で|酔|朝まで飲|ビール|ハイボール|日本酒|ワイン|焼酎|カクテル|チューハイ|サワー/;
export const TOUCH_NG = /肩を(10秒)?(揉|もむ|もん|組|トントン)|耳打ち|肩(組|もみ)|もんでもら|デコピン|お姫様|手を握|握手|ハイタッチ|耳元|手をつな|ハグ|くすぐ|こしょば|膝枕|キス(?!顔)|触る(?!の禁止)|触って|密着|おんぶ|抱き|グータッチ|手を取|指を絡|息をかけ|つつ[かくい]|くっつ|に手を置|膝に座|腕枕|腰に手|頬を|ほっぺ|なでる|撫で|に頭を乗せ|肩を寄せ|恋人つなぎ|腕を組|腕を回|肩に手を回|目隠し|手を両手で|もたれ|さわる|額を合わせ|手のひらに|手のひらを合わせ|おでこ(を|に)|手をと[っり]|手を(\d+秒)?にぎ|息を[^。、]{0,6}かけ|指を[^。、]{0,6}絡|をなで|肩を[^。、]{0,6}(も[めむん]|揉)|さわ[れっりら]|背中合わせ|ポッキーゲーム|指相撲|手押し相撲|壁ドン|あごクイ|顎クイ|大きさを当ててから、くらべ/;
export function setContent(sober: boolean, noTouch: boolean) {
  if (CONTENT.sober === sober && CONTENT.noTouch === noTouch) return;
  CONTENT.sober = sober;
  CONTENT.noTouch = noTouch;
  CONTENT.ver++;
}
export function setKokon(on: boolean) {
  if (CONTENT.kokon === on) return;
  CONTENT.kokon = on;
  CONTENT.ver++;
}
/**
 * 案09 人ごとのお酒なし（Member.so）：その人の番・その人の罰・巻き込まれる札から「飲む」札を外す。
 * 全員お酒なし（CONTENT.sober）は山札を作る時点で外れてるので、ここは一部の人だけの時。script.js の soberPred と同じ。
 * App がメンバーを変えた時に setSoberMembers で入れる
 */
export const SO_INVOLVE = /\{[XY]\}|全員|みんな|周り|隣|右の人|左の人|向かいの人|一緒に/;
export const SOBER_P = { members: [] as Member[] };
export function setSoberMembers(members: Member[]) { SOBER_P.members = members; }
/** who=その札をやる人（番号）。わからん時（-1）は、お酒なしの人が1人でもおったら飲む札は全部外す */
export function soberPred(who = -1, members: Member[] = SOBER_P.members): ((t: string) => boolean) | undefined {
  if (CONTENT.sober || !members.some((m) => m.so)) return undefined;
  const me = who >= 0 && !!members[who]?.so;
  return (t) => !SOBER_NG.test(t) || (who >= 0 && !me && !SO_INVOLVE.test(t));
}
export const contentOk = (t: string) => !(CONTENT.sober && SOBER_NG.test(t)) && !(CONTENT.noTouch && TOUCH_NG.test(t)) && !(!CONTENT.kokon && KOKON_NG.test(t)) && !(CONTENT.shy && SHY_NG.test(t));
/** 外したら1個も残らん時はそのまま */
export const okList = (list: string[]) => {
  const c = list.filter(contentOk);
  return c.length ? c : list;
};
const CONTENT_KEY = /^(hm_|yurume|futsu|jigoku|minna|yoru|shinya|ev|bomb|batsu|lucky|date|vote|faces|doubt|aru|hiso|jiko|icchi|ogiri|gs_|kata_)/; // 18 投票・ダウトもしぼる

// ---------- 改善06 もう出たお題は後回し／07 この札はもう出さん／08 マイお題（Web版の script.js と同じ考え方） ----------
/** 札の文を短い印（ハッシュ）にして端末に覚える。中身は外に送らへん */
export const cardId = (x: string) => { let h = 5381; for (let k = 0; k < x.length; k++) h = ((h * 33) ^ x.charCodeAt(k)) >>> 0; return h.toString(36); };
export type MyMix = 'some' | 'more' | 'only';
export const CARDS = {
  used: {} as Record<string, string[]>,
  blocked: [] as { id: string; t: string }[],
  myOdai: [] as string[],
  myBatsu: [] as string[],
  myMix: 'some' as MyMix,
  /** 直前に出たお題か罰（⋯メニューの「この札はもう出さん」用） */
  current: null as null | { t: string; batsu: boolean },
  ver: 0,
};
const cleanMine = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim().slice(0, 120)).slice(0, 200) : []);
/** 起動した時に1回読む */
export async function loadCards() {
  const [u, b, mo, mb, mx] = await Promise.all([load<unknown>('nd_used', {}), load<unknown>('nd_block', []), load<unknown>('nd_myodai', []), load<unknown>('nd_mybatsu', []), load<unknown>('nd_mymix', 'some')]);
  CARDS.used = u && typeof u === 'object' && !Array.isArray(u) ? (u as Record<string, string[]>) : {};
  CARDS.blocked = Array.isArray(b) ? (b as { id: unknown; t: unknown }[]).filter((x) => x && typeof x.id === 'string' && typeof x.t === 'string').slice(0, 500) as { id: string; t: string }[] : [];
  CARDS.myOdai = cleanMine(mo);
  CARDS.myBatsu = cleanMine(mb);
  CARDS.myMix = mx === 'more' || mx === 'only' ? mx : 'some';
  CARDS.ver++;
}
let usedT: ReturnType<typeof setTimeout> | null = null;
function markUsed(key: string, id: string) {
  (CARDS.used[key] = Array.isArray(CARDS.used[key]) ? CARDS.used[key] : []).push(id);
  if (usedT) clearTimeout(usedT);
  usedT = setTimeout(() => save('nd_used', CARDS.used), 800);
}
export const usedCount = () => Object.values(CARDS.used).reduce((a, v) => a + (Array.isArray(v) ? v.length : 0), 0);
export function clearUsed() { CARDS.used = {}; save('nd_used', {}); CARDS.ver++; }
export function blockCard(t: string): boolean {
  const id = cardId(t);
  if (!t || CARDS.blocked.some((x) => x.id === id)) return false;
  CARDS.blocked = [...CARDS.blocked, { id, t: t.replace(/\{[PXY]\}/g, '○○').slice(0, 80) }];
  save('nd_block', CARDS.blocked);
  CARDS.ver++;
  return true;
}
export function unblockCard(id: string) { CARDS.blocked = CARDS.blocked.filter((x) => x.id !== id); save('nd_block', CARDS.blocked); CARDS.ver++; }
export function setMine(kind: 'odai' | 'batsu', list: string[]) {
  const v = cleanMine(list);
  if (kind === 'odai') CARDS.myOdai = v; else CARDS.myBatsu = v;
  save(kind === 'odai' ? 'nd_myodai' : 'nd_mybatsu', v);
  CARDS.ver++;
}
export function setMyMix(m: MyMix) { CARDS.myMix = m; save('nd_mymix', m); CARDS.ver++; }
const MY_ODAI_KEY = /^(yurume|futsu|jigoku)$/;
/** 番の人がやるお題にする：{P} も {X} も無くて「全員」で始まらんかったら「{P}、」をつける */
export const myOdaiTpl = (t: string) => (/\{[PXY]\}/.test(t) || /^全員/.test(t) ? t : `{P}、${t}`);
function mixMine<T>(key: string, l: T[], n: number): T[] {
  const mine = (MY_ODAI_KEY.test(key) ? CARDS.myOdai.map(myOdaiTpl) : key === 'batsu' ? CARDS.myBatsu : []).filter((t) => usable(t, n));
  if (!mine.length) return l;
  const m = mine as unknown as T[];
  if (CARDS.myMix === 'only') return m;
  if (CARDS.myMix === 'more') { const reps = Math.max(1, Math.min(20, Math.round((l.length * 0.45) / m.length))); return [...l, ...Array.from({ length: reps }, () => m).flat()]; }
  return [...l, ...m];
}
const CUR_ODAI = /^(yurume|futsu|jigoku|minna|yoru|shinya|date_)/;

/** デートモードの設定（App が設定を読んだ時・変えた時に入れる）。メンバーがちょうど2人の時だけ効く */
/** 案14 2人の関係：first 初デート／before 付き合う前／couple カップル／friends 友だち2人 */
export type DateRel = 'first' | 'before' | 'couple' | 'friends';
export const DATE = { on: true, rel: 'first' as DateRel };
export const dateOn = (members: { length: number }) => DATE.on && !MC.name && members.length === 2; // 司会がいる時は3人以上の集まりなので、残り2人でもデートにせえへん
const DATE_DATA = dateJson as unknown as { odai: Record<Level, string[]>; batsu: string[]; rel: Record<DateRel, { label: string; sub: string; odai: Record<Level, string[]>; batsu: string[] }>; relNg: Partial<Record<DateRel, string>> };
export const DATE_REL = DATE_DATA.rel;
export const DATE_RELS = Object.keys(DATE_REL) as DateRel[];
const REL_NG = Object.fromEntries(Object.entries(DATE_DATA.relNg).map(([k, v]) => [k, new RegExp(v as string)])) as Partial<Record<DateRel, RegExp>>;
/** 共通のお題・罰から今の関係に合わへんのを外して、関係ごとの分を足す（lv が null なら罰） */
export function datePool(lv: Level | null): string[] {
  const r = DATE_REL[DATE.rel] ?? DATE_REL.first, ng = REL_NG[DATE.rel];
  const com = lv ? DATE_DATA.odai[lv] : DATE_DATA.batsu;
  return [...(ng ? com.filter((t) => !ng.test(t)) : com), ...(lv ? r.odai[lv] : r.batsu)];
}

/** ダブルチャンス：お題の前にたまに「ダブルチャンスに挑戦するか？」を出す（設定 nd_double） */
export const DOUBLE = { on: true };
/** 案06 初めて遊ぶゲームは最初の1周を練習（nd_practice）／案02 もうひと押しをいつもの友だちでも出す（nd_oshi）。App が設定を読んだ時・変えた時に入れる */
export const PLAYOPT = { practice: true, oshi: false };
/**
 * 案06 練習1周。初めて遊ぶゲームで設定がオンなら、始める前の説明にスイッチが出て最初からオン（App がゲームを始める時に入れる）。
 * 順番に1人ずつ回るゲーム（アホお題・すごろく）は1周（人数ぶん）＝ turn、ほかは最初の1回戦の罰ガチャだけ罰なし＝ left。
 * 王様ゲーム（罰ガチャなし）と、触れ合う深夜のゲームは練習なし。script.js の PRACTICE_SKIP と同じ
 */
export const PRACTICE_TURN = new Set(['odai', 'sugoroku']);
export const PRACTICE_SKIP = new Set(['king', 'pocky', 'tickle', 'hug']);
export const PRACTICE = { offer: '' as string, turn: false, left: 0 };
export const PRAC_TEXT = '練習やから罰なし！本番ならここで罰ガチャ';
let pracEnding = false;
/** 練習の罰ガチャ：同じ時に引く人はみんな練習。引き終わったら練習はおしまい */
export function pracTake(): boolean {
  if (PRACTICE.left <= 0) return false;
  if (!pracEnding) { pracEnding = true; setTimeout(() => { PRACTICE.left = 0; pracEnding = false; }, 0); }
  return true;
}
/** 案02 答えたあとの「もうひと押し」：話す系のお題だけ、聞き手が押せる質問を3つ（答えるかは自由・罰なし）。script.js の oshiQs と同じ */
const OSHI = oshiJson.groups.map((x) => ({ ...x, re: new RegExp(x.re) }));
const TALK_T = /話(して|せ|そう)|発表|語(れ|って)|言え|言うて|答え(ろ|て)|白状|教えて|暴露|告白|説明|エピソード|思い出/;
export const oshiOn = (members: { length: number }) => PLAYOPT.oshi || CONTENT.shy || dateOn(members);
export function oshiQs(c: Pick<Card, 'solo' | 'yoru' | 'alert' | 'bomb' | 'tpl'>): string[] | null {
  if (!c || !c.solo || c.yoru || c.alert || c.bomb || !c.tpl || !TALK_T.test(c.tpl) || mustPick(c.tpl) || /罰/.test(c.tpl)) return null;
  const t = c.tpl.replace(/\{[PXY]\}/g, '');
  const gr = OSHI.find((x) => x.re.test(t));
  const pool = gr ? gr.q : oshiJson.any;
  // 札ごとに決まった3つ（同じ札なら同じ質問。「ほかの人は」系は最後に）
  let h = 0;
  for (const ch of c.tpl) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const idx = pool.map((_, k) => k).sort((a, b) => ((a * 7 + h) % 11) - ((b * 7 + h) % 11)).slice(0, 3).sort((a, b) => a - b);
  return idx.map((k) => pool[k]);
}

/** パス券：1人1回、罰ガチャの罰をゆるい罰に替える（ゲームを始めるたびに App が空にする） */
export const PASS = { on: true, used: new Set<number>() };
/**
 * 案14 お助け：同じ人が3回続けて罰（か、みんなの平均より3つ多い）になったら、1ゲームに1回だけ出す。
 * いつもの友だち＋地獄（初めましてオフ）の時は出さへん。ゲームを始めるたびに App が helpReset() する
 */
export const HELPST = { stk: {} as Record<number, number>, cnt: {} as Record<number, number>, used: new Set<number>(), helper: {} as Record<number, number>, level: 'futsu' as Level, seen: new WeakSet<object>() };
export function helpReset() {
  HELPST.stk = {}; HELPST.cnt = {}; HELPST.used = new Set(); HELPST.helper = {}; HELPST.seen = new WeakSet();
}
/** そのガチャで「お助け」を出す人（同じガチャは1回だけ数える） */
export function helpCheck(items: GachaItem[], n: number): Set<number> {
  const out = new Set<number>();
  if (HELPST.seen.has(items)) return out;
  HELPST.seen.add(items);
  const losers = items.filter((g) => !g.lucky).map((g) => g.i);
  const next: Record<number, number> = {};
  losers.forEach((i) => { next[i] = (HELPST.stk[i] ?? 0) + 1; HELPST.cnt[i] = (HELPST.cnt[i] ?? 0) + 1; });
  HELPST.stk = next;
  if (HELPST.level === 'jigoku' && !CONTENT.shy) return out;
  const avg = Object.values(HELPST.cnt).reduce((a, b) => a + b, 0) / Math.max(1, n);
  for (const i of losers) if (!HELPST.used.has(i) && ((HELPST.stk[i] ?? 0) >= 3 || (HELPST.cnt[i] ?? 0) - 1 - avg >= 3)) out.add(i);
  return out;
}
export function passItem(members: Member[], i: number): GachaItem {
  const list = okList((batsu as unknown as { pass: string[] }).pass);
  const tpl = list.filter((t) => usable(t, members.length));
  return { i, n: 1, lucky: false, segments: fill(pick(tpl.length ? tpl : list), members, i) };
}

export const CHANCE = { event: 0.14, double: 0.2, minna: 0.25, bomb: 0.12, yoru: 0.35, lucky: 0.15 };

const rnd = (n: number) => Math.floor(Math.random() * n);
export const pick = <T,>(a: T[]): T => a[rnd(a.length)];
export const shuffle = <T,>(a: T[]): T[] => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
export const othersOf = (members: Member[], i: number) => members.map((_, j) => j).filter((j) => j !== i);

/** {P}{X}{Y} を埋めて表示用の部品にする */
/** 深夜の接触系は、なるべく男女で組む：異性 → 性別未設定 → 同性 の順。男だけの時はそのまま */
export function sexPrefer(members: Member[], p: number, list: number[]) {
  const sx = members[p]?.sex;
  if (!sx) return list;
  const opp = list.filter((i) => members[i].sex && members[i].sex !== sx);
  if (opp.length) return opp;
  const any = list.filter((i) => !members[i].sex);
  return any.length ? any : list;
}

/** 1位の特権：opts[k] がそのまま罰ガチャの中身になる */
export type BatsuPick = { winner: number; losers: number[]; opts: GachaItem[][] };

/** 一番の人が1人だけならその人、同点なら -1。score(i) が大きいほど上、null は数えへん */
export function soleBest(idx: number[], score: (i: number) => number | null | undefined): number {
  const s = idx.map((i) => [i, score(i)] as const).filter((x): x is readonly [number, number] => x[1] != null);
  if (!s.length) return -1;
  const top = Math.max(...s.map((x) => x[1]));
  const w = s.filter((x) => x[1] === top);
  return w.length === 1 ? w[0][0] : -1;
}

/** 2人の時は「全員」「誰か1人」などを相手の名前に言い換える（duo.json。表示だけ）。"" は2人では出さない札 */
const DUO = duoJson.map as Record<string, string>;
export const duoOf = (t: string, n: number): string | null => (n === 2 && Object.prototype.hasOwnProperty.call(DUO, t) ? DUO[t] : null);

/** 29 お題に名前が出る回数をならす：これまで {X}{Y} に出た回数が少ない人から選ぶ（同じならランダム） */
const NAMED: Record<string, number> = {};
function pickFair(members: Member[], list: number[]): number {
  const c = (i: number) => NAMED[members[i]?.name ?? ''] ?? 0;
  const min = Math.min(...list.map(c));
  return pick(list.filter((i) => c(i) === min));
}
const named = (members: Member[], i: number) => { const k = members[i]?.name; if (k != null) NAMED[k] = (NAMED[k] ?? 0) + 1; };
export function fill(tpl: string, members: Member[], p: number, opts: { noNg?: boolean; shinya?: boolean } = {}): Segment[] {
  tpl = duoOf(tpl, members.length) || tpl;
  let others = othersOf(members, p).filter((i) => !opts.noNg || !members[i].ng);
  if (opts.shinya && p >= 0) {
    const pref = sexPrefer(members, p, others);
    if (pref.length >= (tpl.includes('{Y}') ? 2 : 1)) others = pref;
  }
  const x = others.length ? pickFair(members, others) : pick(others);
  const yPool = others.filter((i) => i !== x);
  const y = yPool.length ? pickFair(members, yPool) : x;
  if (tpl.includes('{X}')) named(members, x);
  if (tpl.includes('{Y}')) named(members, y);

  const out: Segment[] = [];
  const re = /\{(P|X|Y)\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tpl))) {
    if (m.index > last) out.push({ text: tpl.slice(last, m.index) });
    const key = m[1];
    const who = key === 'P' ? p : key === 'X' ? x : y;
    out.push({ text: members[who]?.name ?? '誰か', hl: true, who });
    last = m.index + m[0].length;
  }
  if (last < tpl.length) out.push({ text: tpl.slice(last) });
  return out;
}

export const nameSeg = (name: string, rest: string, who?: number): Segment[] => [{ text: name, hl: true, who }, { text: rest }];

/** 人によっては当てはまらんお題（恋人・経験・その場の状況など）。この時だけ「当てはまらん」ボタンを出す */
const SITUATIONAL = /元恋人|恋人|キス|初体験|ラブホ|ワンナイト|付き合|好きやった|ドキッとした相手|グイグイ|トイレ|親に|親と|寝言|夢|フラれ|フり方|失恋|告白され|初恋|片思い|\{X\}のLINE|登録名|\{X\}の口ぐせ/;
export const isSituational = (tpl?: string) => !!tpl && SITUATIONAL.test(tpl);

/** 神経衰弱のマーク：お題の文にこの言葉が入ってたらそのマーク（上から順に） */
const MARKS = (marksJson.marks as string[][]).map(([re, m]) => [new RegExp(re), m] as const);
const MARK_COLOR: Record<string, string> = Object.fromEntries((marksJson.marks as string[][]).map(([, m, c]) => [m, c || '#111214']));
/** マーク（漢字1文字）の色 */
export const markColor = (m: string) => MARK_COLOR[m] || '#111214';
export function markOf(t: string): string | null {
  const s = t.replace(/\{[PXY]\}/g, '誰か');
  const hit = MARKS.find(([re]) => re.test(s));
  return hit ? hit[1] : null;
}

/** 「次の自分の番まで語尾が〜」みたいな、しばらく続く罰・お題 */
export const PERSONAL = /次の(自分の)?番まで/;

/** 罰2倍（×2）にしても意味が通る罰（「ひと口飲む」「10秒」「3つ言う」みたいに数があるやつ） */
const DOUBLEABLE = /ひと口|ふた口|飲む|\d+\s*(秒|回|つ|個|件|枚|小節|連発|発|杯|周|曲|本|段|行|文字)|[一二三]回/;
// 2倍にすると気まずい・しんどい・意味が変になる罰は2倍の対象から外す：同じ言葉を何回も言う／見つめる・触れる・ハグを長くする／選ぶ数が増える／写真や履歴を2つ見せる／ふた口→4口／長すぎる時間・多すぎる個数
const NO_2X = /「[^」]+」(を|と)\d+回|早口言葉|口ぐせ|噛まずに|あだ名で|連発|選|権利|見つめ|目を見て|ハグ|膝枕|腕枕|なで|さわる|つつか|くっつ|手をつなぐ|耳元|頬を|髪を|首に腕|膝に|あっためる|検索履歴|スマホの写真|写真フォルダ|スクショ|財布|ふた口/;
const overCap = (t: string) => [...t.matchAll(/(\d+)\s*(秒|回|つ|個|件|枚)(?!以内)/g)].some(([, n, u]) => (u === '秒' ? +n * 2 > 40 : u === '回' ? +n * 2 > 10 : +n * 2 > 6));
export const canDouble = (t: string) => DOUBLEABLE.test(t) && !PERSONAL.test(t) && !NO_2X.test(t) && !overCap(t);

/** 罰2倍：お題の中の数を全部倍にする（「無理なら〜」の方も） */
const KAN: Record<string, number> = { 一: 1, 二: 2, 三: 3 };
const X2_RE = /(\d+)(\s*)(秒|回|つ|個|件|枚|小節|連発|発|杯|周|曲|本|段|行|文字)(?!以内)|ひと口|ふた口|([一二三])回/g;
function doubleAll(t: string, n: number): { at: number; from: string; to: string }[] {
  const out: { at: number; from: string; to: string }[] = [];
  for (const m of t.matchAll(X2_RE)) {
    const [all, num, sp, unit, kan] = m;
    const to = num ? `${+num * n}${sp}${unit}` : all === 'ひと口' ? (n === 2 ? 'ふた口' : `${n}口`) : all === 'ふた口' ? `${2 * n}口` : `${KAN[kan] * n}回`;
    out.push({ at: m.index!, from: all, to });
  }
  return out;
}
/** 罰2倍の文：数を「元の数（取り消し線）＋倍の数」に分ける。plain=true なら倍の数だけ（読み上げ用） */
export function doubleSegments(segs: Segment[], n: number, plain = false): Segment[] {
  if (n < 2) return segs;
  const out: Segment[] = [];
  let any = false;
  for (const sg of segs) {
    const ds = sg.hl ? [] : doubleAll(sg.text, n);
    if (!ds.length) { out.push(sg); continue; }
    any = true;
    let last = 0;
    for (const d of ds) {
      if (d.at > last) out.push({ text: sg.text.slice(last, d.at) });
      if (!plain) out.push({ text: d.from, x2: 'old' });
      out.push({ text: d.to, x2: plain ? undefined : 'new' });
      last = d.at + d.from.length;
    }
    if (last < sg.text.length) out.push({ text: sg.text.slice(last) });
  }
  if (any) return out;
  // 数が無い時は「飲む」→「2回飲む」
  const res: Segment[] = [];
  let done = false;
  for (const sg of segs) {
    const k = !done && !sg.hl ? sg.text.indexOf('飲む') : -1;
    if (k < 0) { res.push(sg); continue; }
    done = true;
    if (k > 0) res.push({ text: sg.text.slice(0, k) });
    if (!plain) res.push({ text: '飲む', x2: 'old' });
    res.push({ text: `${n}回飲む`, x2: plain ? undefined : 'new' });
    if (k + 2 < sg.text.length) res.push({ text: sg.text.slice(k + 2) });
  }
  return res;
}

/** お題テンプレからカードを作る */
export function makeCard(kind: string, tpl: string, members: Member[], p: number, extra: Partial<Card> = {}): Card {
  return {
    kind,
    tpl,
    noNg: extra.noNg,
    segments: fill(tpl, members, p, { noNg: extra.noNg, shinya: extra.shinya }),
    solo: tpl.includes('{P}'),
    ...extra,
  };
}

/** 夜お題を出していいか（下ネタ・タッチNGの人を巻き込まない） */
function canYoru(tpl: string, members: Member[], p: number) {
  // 全員参加の夜お題は、NGの人も指差される側に入ってしまうので出さない
  if (tpl.startsWith('全員') && members.some((m) => m.ng)) return false;
  const ok = othersOf(members, p).filter((i) => !members[i].ng).length;
  if (tpl.includes('{Y}') && ok < 2) return false;
  if (tpl.includes('{X}') && ok < 1) return false;
  return true;
}

/** ぶっちゃけ投票の2人版「どっちが？」：「この中で一番○○なのは？」→「どっちが○○？」。2人やと答えにくい質問は外す */
export const VT_DUO_NG = /恋人にしたい|一緒に旅行したくない/;
export const vtDuo = (t: string) => t.replace('この中で一番', 'どっちが').replace(/(な|)のは？$/, '？');

/** ピッタリ予想の2人版：「{P}の〜」は「2人の〜（合計）」に。合計にすると意味がないお題は外す */
export const PT_DUO_NG = /^\{P\}に|一番|個目|台目|何時何分|何年前|度合い|あと何日/;
export const ptDuo = (t: string) => t.replace(/^\{P\}(の|が)/, '2人$1');

/** 3人以上おらんと成立せえへんお題（2人やと必ず引き分け・全員該当になる） */
const NEEDS_3 = /この中で|少数派|かぶらへんかった|多数決|一番指された|指差せ|一番似てない|一番高い点|ひとりぼっち|かぶったら|かぶらんかった|全員に判定|一番多かった|判定は全員/;

export function usable(t: string, n: number) {
  if (NEEDS_3.test(t) && n < 3) return false;
  if (t.includes('{Y}') && n < 3) return false;
  if (t.includes('{X}') && n < 2) return false;
  if (duoOf(t, n) === '') return false; // 2人では成り立たへん札
  return true;
}

/** 全員でやる札：お酒なしの人がおったら飲む札を外す（外したら1個も残らん時はそのまま） */
const soList = (list: string[]) => { const f = soberPred(-1); if (!f) return list; const c = list.filter(f); return c.length ? c : list; };
const soKey = () => (soberPred(-1) ? '_so' : '');

/** 同じお題が続かないための山札 */
export class Decks {
  private decks: Record<string, unknown[]> = {};
  /** お酒なし・触るのなしが変わったら山札を作り直す */
  private ver = CONTENT.ver;
  private cver = CARDS.ver;

  /** ラッキー（天使）のなだめ：出てへん人が続いたら少し上げて、出た直後は下げる */
  private dry: number[] = [];
  private hot: boolean[] = [];
  private luck(p: number): boolean {
    const c = this.hot[p] ? 0.06 : Math.min(0.24, CHANCE.lucky + Math.max(0, (this.dry[p] ?? 0) - 2) * 0.03);
    const lk = Math.random() < c;
    this.hot[p] = lk;
    this.dry[p] = lk ? 0 : (this.dry[p] ?? 0) + 1;
    return lk;
  }

  /** 人数的に使えるお題が無ければ undefined */
  private draw<T>(key: string, list: T[], text: (t: T) => string, n: number, who = -1): T | undefined {
    if (this.ver !== CONTENT.ver || this.cver !== CARDS.ver) {
      this.decks = {};
      this.ver = CONTENT.ver;
      this.cver = CARDS.ver;
    }
    const id = (t: T) => cardId(text(t) || JSON.stringify(t));
    let d = this.decks[key] as T[] | undefined;
    if (!d || !d.length) {
      const bl = new Set(CARDS.blocked.map((x) => x.id));
      const l = mixMine(key, list, n).filter((t) => usable(text(t), n) && !bl.has(id(t)));
      const c = CONTENT_KEY.test(key) ? l.filter((t) => contentOk(text(t))) : l;
      const all = c.length ? c : l;
      // もう出た札は下に回す（まだ出てへん札から先に出る）。全部出てたら記録を消して最初から
      const seen = new Set(CARDS.used[key] ?? []);
      let fresh = all.filter((t) => !seen.has(id(t)));
      if (!fresh.length) { CARDS.used[key] = []; fresh = all; }
      const fs = new Set(fresh);
      d = this.decks[key] = [...shuffle(all.filter((t) => !fs.has(t))), ...shuffle(fresh)];
    }
    // 人ごとのお酒なし：しぼる札の山だけ。山の上から順にその人がやってええ札を探す（飛ばした札は山に残る）
    const pred = CONTENT_KEY.test(key) ? soberPred(who) : undefined;
    let t: T | undefined;
    if (pred) {
      let k = d.length - 1;
      while (k >= 0 && !pred(text(d[k]))) k--;
      if (k >= 0) t = d.splice(k, 1)[0];
      else {
        const alt = mixMine(key, list, n).filter((x) => usable(text(x), n) && contentOk(text(x)) && pred(text(x)));
        t = alt.length ? pick(alt) : d.pop();
      }
    } else t = d.pop();
    if (t !== undefined) {
      markUsed(key, id(t));
      if (CUR_ODAI.test(key)) CARDS.current = { t: text(t), batsu: false };
      else if (/^batsu(_x2|_yoru|_shinya|_date)?/.test(key) && !/^batsu_group/.test(key)) CARDS.current = { t: text(t), batsu: true };
    }
    return t;
  }
  /** 35 ゲームの言葉・問題も「もう出たのは後回し」（アプリを閉じても覚えてる） */
  take<T>(key: string, list: T[], text: (t: T) => string = (t) => String(t)): T {
    return this.draw(key, list, text, 99)!;
  }
  private str(key: string, list: string[], n: number, who = -1): string | undefined {
    return this.draw(key, list, (t) => t, n, who);
  }

  odai(level0: Level, members: Member[], p: number, night: Night = false, passCount = 0): Card {
    const n = members.length;
    let level = level0;
    // 夜は3回に1回くらい、深夜は毎回下ネタ（NGの人の番だけ普通のお題）
    const shinya = night === 'shinya' && ALLOW_SHINYA;
    const rate = shinya ? 1 : CHANCE.yoru;
    if (night && !members[p].ng && Math.random() < rate) {
      for (let k = 0; k < 4; k++) {
        // 深夜×地獄は全部下ネタ（深夜お題だけ）。それ以外の深夜は6割が深夜お題、4割が夜お題
        const deep = shinya && (level === 'jigoku' || Math.random() < 0.6);
        const tpl = deep ? this.str('shinya', odai.shinya, n, p) : this.str('yoru', odai.yoru, n, p);
        if (tpl && canYoru(tpl, members, p)) return makeCard(deep ? '深夜お題' : '夜お題', tpl, members, p, { noNg: true, yoru: true, shinya });
      }
    }
    // 天丼：その夜のネタがもう1回（初めまして・デートはほめる投票だけ）
    if (!(night === 'shinya')) {
      const td = tenTake(members, p, { shy: CONTENT.shy || dateOn(members), sober: CONTENT.sober, drinkNg: SOBER_NG });
      if (td && usable(td, n)) return makeCard('天丼', td, members, p, { tendon: true });
    }
    // 空気を読む：パスが続いたらゆるめ・盛り上がってたら地獄をまぜる
    level = airLevel(level0, passCount >= 2, CONTENT.shy || dateOn(members));
    // デートモード：2人用のお題（全員参加はなし）
    if (dateOn(members)) return makeCard(`${(DATE_REL[DATE.rel] ?? DATE_REL.first).label}・${LEVEL_LABEL[level]}`, this.str(`date_${DATE.rel}_${level}`, datePool(level), n, p)!, members, p);
    // 平成パック：オンのパックから4枚に1枚くらい
    const packs = packOn();
    if (packs.length && Math.random() < 0.25) {
      const k = packs[Math.floor(Math.random() * packs.length)];
      const t = this.str('heisei_' + k, HEISEI[k], n, p);
      if (t) return makeCard(PACK_NAME[k], t, members, p);
    }
    if (!(CARDS.myMix === 'only' && CARDS.myOdai.length) && Math.random() < CHANCE.minna) { // マイだけの時は全員参加の札も出さへん
      const t = this.str('minna', odai.minna, n, p);
      if (t) return makeCard('全員参加', t, members, p, { solo: false });
    }
    return makeCard(`アホお題・${LEVEL_LABEL[level]}`, this.str(level, odai[level], n, p)!, members, p);
  }

  /** 緊急指令・時限爆弾を出していいか（デートモードでは出さへん） */
  allowExtras(members: Member[]): boolean {
    return !dateOn(members);
  }

  event(members: Member[], p: number): { card: Card; rule: Rule | null } {
    const ev = this.draw('ev', EVENTS, (e) => e.text, members.length)!;
    // 「次の自分の番まで〜」の指令も、その人の次の番まで上に出しておく（破ったら罰をつけられる）
    const personal = !ev.turns && PERSONAL.test(ev.text);
    const card = makeCard('緊急指令', ev.text, members, p, { alert: true, solo: false, ruleCard: !!ev.turns || personal });
    return { card, rule: ev.turns ? { segments: card.segments, left: ev.turns, card } : personal ? { segments: card.segments, left: members.length + 1, who: p, card } : null };
  }

  bomb(n: number): string {
    return this.str('bomb', bombs, n)!;
  }

  /** NGワードを1つ（今配ってるワードとは被らせへん） */
  /** 地獄度で言葉の言いやすさが変わる。夜・深夜は恋愛・下ネタ寄りも混ざる（下ネタ・タッチNGの人には配らへん） */
  ngWord(exclude: string[], member?: Member): string {
    let key: Level | 'yoru' | 'shinya' = this.level;
    const shinya = this.night === 'shinya' && ALLOW_SHINYA;
    if (this.night && member && !member.ng && Math.random() < (shinya ? 0.5 : 0.3)) key = shinya && Math.random() < 0.6 ? 'shinya' : 'yoru';
    const words = ngwords.words as Record<string, string[]>;
    if (TN.ryuko && key === this.level && Math.random() < 0.3) { // 流行語NG：今年の流行語をまぜる
      for (let k = 0; k < 10; k++) { const w = this.str('ngw_ryuko', RYUKO.list.map((x) => x[0]), 99); if (w && !exclude.includes(w)) return w; }
    }
    for (let k = 0; k < 50; k++) {
      const w = this.str('ngw_' + key, words[key], 99);
      if (w && !exclude.includes(w)) return w;
    }
    return pick(words[this.level].filter((w) => !exclude.includes(w)));
  }
  /** 神経衰弱のペア（マークが被らんように）。夜・深夜はお題も夜寄りに混ぜる（下ネタ・タッチNGの人がおる時は混ぜへん） */
  memoryPairs(level: Level, night: Night, members: Member[], count = 7): { tpl: string; ch: string; yoru: boolean; deep: boolean }[] {
    const n = members.length;
    const anyNg = members.some((m) => m.ng);
    const soP = soberPred(-1, members); // 誰がめくるかわからんので、お酒なしの人がおったら飲む札は外す
    const pools: { list: string[]; yoru: boolean; deep: boolean }[] = [{ list: odai[level], yoru: false, deep: false }];
    if (night && !anyNg) pools.push({ list: odai.yoru, yoru: true, deep: false });
    if (night === 'shinya' && ALLOW_SHINYA && !anyNg) pools.push({ list: odai.shinya, yoru: true, deep: true }, { list: odai.shinya, yoru: true, deep: true });
    const used = new Set<string>();
    const bl = new Set(CARDS.blocked.map((x) => x.id));
    const out: { tpl: string; ch: string; yoru: boolean; deep: boolean }[] = [];
    for (let k = 0; k < 400 && out.length < count; k++) {
      const p = pick(pools);
      const t = pick(p.list);
      if (!/^\{P\}、/.test(t) || !usable(t, n) || !contentOk(t) || (soP && !soP(t)) || bl.has(cardId(t))) continue; // 01 ほかと同じしぼり込み
      const ch = markOf(t);
      if (!ch || used.has(ch)) continue;
      used.add(ch);
      out.push({ tpl: t, ch, yoru: p.yoru, deep: p.deep });
    }
    return out;
  }
  /** 早押しジェスチャーのお題。夜・深夜は恋愛・ちょいエロ寄りも混ぜる（下ネタ・タッチNGの人がおる時は混ぜへん） */
  gesture(level: Level, night: Night, members: Member[]): { text: string; night: 'yoru' | 'shinya' | false } {
    let key: Level | 'yoru' | 'shinya' = level;
    const shinya = night === 'shinya' && ALLOW_SHINYA;
    if (night && !members.some((m) => m.ng) && Math.random() < (shinya ? 0.4 : 0.25)) key = shinya && Math.random() < 0.6 ? 'shinya' : 'yoru';
    const text = this.str('gs_' + key, (gestureJson as unknown as Record<string, string[]>)[key], 99)!;
    return { text, night: key === 'yoru' || key === 'shinya' ? key : false };
  }
  /** 褒め殺しのテーマ。夜・深夜は色気寄りも（どっちかが下ネタ・タッチNGなら普通のだけ） */
  homeru(night: Night, okNight: boolean): { theme: string; night: 'yoru' | 'shinya' | false } {
    const shinya = night === 'shinya' && ALLOW_SHINYA;
    const key = night && okNight && Math.random() < (shinya ? 0.5 : 0.3) ? (shinya && Math.random() < 0.6 ? 'shinya' : 'yoru') : 'normal';
    const theme = this.str('hm_' + key, (homeruJson as unknown as Record<string, string[]>)[key], 99)!;
    return { theme, night: key === 'normal' ? false : key };
  }
  /** NGワード中に話題に困った時の振りネタ */
  ngTopic(): string {
    return this.str('ngt', ngwords.topics, 99)!;
  }
  /** ぶっちゃけ投票の質問。夜・深夜はたまに下ネタ（候補から下ネタ・タッチNGの人を外す） */
  vote(level: Level, night: Night, members: Member[]): { q: string; good: boolean; night: 'yoru' | 'shinya' | false; cands: number[] } {
    const ok = members.map((_, i) => i).filter((i) => !members[i].ng);
    const shinya = night === 'shinya' && ALLOW_SHINYA;
    let key: Level | 'yoru' | 'shinya' = level;
    const duo = members.length === 2; // 2人版「どっちが？」
    if (night && ok.length >= (duo ? 2 : 3) && Math.random() < (shinya ? 0.75 : 0.35)) key = shinya && (level === 'jigoku' || Math.random() < 0.6) ? 'shinya' : 'yoru';
    const nightQ = key === 'yoru' || key === 'shinya' ? key : false;
    type VQ = string | { text: string; good?: boolean };
    const vl = (voteJson as unknown as Record<string, VQ[]>)[key];
    const vt = (t: VQ) => (typeof t === 'string' ? t : t.text);
    const raw = duo ? this.draw<VQ>('vote2_' + key, vl.filter((x) => !VT_DUO_NG.test(vt(x))), vt, 99)! : this.draw<VQ>('vote_' + key, vl, vt, 99)!;
    // 褒める系（good）は票が一番少ない人、イジる系は一番多い人が罰
    const q = duo ? vtDuo(vt(raw)) : vt(raw);
    const good = typeof raw !== 'string' && !!raw.good;
    return { q, good, night: nightQ, cands: nightQ ? ok : members.map((_, i) => i) };
  }

  /** 文字列やないお題（ワードウルフの組・ピッタリ予想）用の山札 */
  private obj<T>(key: string, list: T[]): T {
    let d = this.decks[key] as T[] | undefined;
    if (!d || !d.length) d = this.decks[key] = shuffle(list.slice());
    return d.pop()!;
  }
  /** ワードウルフのお題の組。どっちが市民のお題かはランダム。夜は下ネタ・タッチNGの人がおらん時だけ */
  wolf(level: Level, night: Night, members: Member[]): { maj: string; min: string; night: 'yoru' | 'shinya' | false } {
    let key: Level | 'yoru' | 'shinya' = level;
    const shinya = night === 'shinya' && ALLOW_SHINYA;
    if (night && !members.some((m) => m.ng) && Math.random() < (shinya ? 0.5 : 0.3)) key = shinya && Math.random() < 0.6 ? 'shinya' : 'yoru';
    const pair = this.obj('wolf_' + key, (wolfJson as unknown as Record<string, [string, string][]>)[key]);
    const sw = Math.random() < 0.5;
    return { maj: sw ? pair[1] : pair[0], min: sw ? pair[0] : pair[1], night: key === 'yoru' || key === 'shinya' ? key : false };
  }
  /** ピッタリ予想のお題（{P}=答える人） */
  pittari(level: Level, n = 3): { t: string; u: string } {
    const all = (pittariJson as unknown as Record<string, { t: string; u: string }[]>)[level];
    const ok = all.filter((x) => !(CONTENT.sober && SOBER_NG.test(x.t)) && !(CONTENT.shy && SHY_NG.test(x.t)) && !(n === 2 && (PT_DUO_NG.test(x.t) || ptDuo(x.t).includes('{P}')))); // お酒なしの時はお酒のお題を外す
    return this.obj('pit_' + level + (CONTENT.sober ? '_s' : '') + (CONTENT.shy ? '_h' : '') + (n === 2 ? '_2' : ''), ok.length ? ok : all);
  }
  /** 市民全員の罰：全員で同じ罰を1つ（人で中身が変わるもの・「次の自分の番まで」系は外す） */
  groupBatsu(members: Member[]): { segments: Segment[]; lucky: boolean; practice?: boolean } {
    if (pracTake()) return { segments: [{ text: PRAC_TEXT }], lucky: true, practice: true };
    if (Math.random() < CHANCE.lucky) {
      const t = this.obj('lucky_group' + CONTENT.ver + soKey(), soList(okList(batsu.lucky.filter((x) => !/\{[PXY]\}/.test(x))))) ?? 'セーフ！';
      return { segments: [{ text: t }], lucky: true };
    }
    const pool = okList(batsu.bad.filter((t) => !/\{[PXY]\}/.test(t) && !PERSONAL.test(t)));
    return { segments: [{ text: this.obj('batsu_group' + CONTENT.ver + soKey(), soList(pool)) ?? '全員で変顔して写真を撮る' }], lucky: false };
  }

  /** 罰ガチャ。たまにラッキー（天使）で帳消し */
  /** 夜モードの状態（罰ガチャを過激にするかどうか）。画面側で毎回入れる */
  night: Night = false;
  /** 地獄度（深夜×地獄は罰も全部深夜系） */
  level: Level = 'futsu';

  /** 罰ガチャの中身。夜・深夜は罰も過激に（下ネタ・タッチNGの人には普通の罰） */
  /** 罰ガチャの中身。夜・深夜は罰も過激に（下ネタ・タッチNGの人には普通の罰）。n が2以上（罰2倍）の時は、2倍にしても意味が通る罰だけ */
  batsu(members: Member[], p: number, n = 1, noLucky = false): { segments: Segment[]; lucky: boolean; practice?: boolean; night?: 'yoru' | 'shinya'; tpl?: string; fo?: { noNg?: boolean; shinya?: boolean } } {
    if (pracTake()) return { segments: [{ text: PRAC_TEXT }], lucky: true, practice: true };
    const pickFrom = (key: string, list: string[]) => {
      if (n < 2) return this.str(key, list, members.length, p);
      const pool = list.filter(canDouble);
      return pool.length ? this.str(key + '_x2', pool, members.length, p) : this.str(key, list, members.length, p);
    };
    if (!noLucky && this.luck(p)) return { segments: fill(this.str('lucky', batsu.lucky, members.length, p)!, members, p), lucky: true };
    let list: 'bad' | 'yoru' | 'shinya' = 'bad';
    if (this.night && !members[p].ng) {
      const r = Math.random();
      list = this.night === 'shinya' && ALLOW_SHINYA ? (this.level === 'jigoku' || r < 0.65 ? 'shinya' : r < 0.85 ? 'yoru' : 'bad') : r < 0.4 ? 'yoru' : 'bad';
    }
    if (list !== 'bad') {
      const tpl = pickFrom('batsu_' + list, batsu[list]);
      // 巻き込む相手（{X}）も下ネタ・タッチNGやない人だけ。おらへんかったら普通の罰
      const okX = members.some((m, j) => j !== p && !m.ng);
      const fo = { noNg: true, shinya: this.night === 'shinya' };
      if (tpl && (!tpl.includes('{X}') || okX)) return { segments: fill(tpl, members, p, fo), lucky: false, night: list, tpl, fo };
    }
    const tpl = dateOn(members) ? pickFrom('batsu_date_' + DATE.rel, datePool(null))! : pickFrom('batsu', batsu.bad)!;
    return { segments: fill(tpl, members, p), lucky: false, tpl, fo: {} };
  }

  /**
   * 1位の特権：3人以上で1位が1人に決まってたら（2人の時は選ばせんとランダム）、罰を2つ出して「最下位にやらせる方」を1位が選ぶ。
   * 天使が出た時・1位が決まらん時は、いつもの罰ガチャ（items）を返す
   */
  gachaOrPick(members: Member[], losers: number[], cnt: (i: number) => number, winner = -1): { items: GachaItem[] } | { pick: BatsuPick } {
    const items = () => ({ items: losers.map((i) => ({ i, n: cnt(i), ...this.batsu(members, i, cnt(i)) })) });
    if (PRACTICE.left > 0 || members.length <= 2 || winner < 0 || !losers.length || losers.includes(winner) || Math.random() < CHANCE.lucky) return items();
    // 下ネタ・タッチNGの人が混ざってたら、その人に合わせて引く（夜の罰がその人に行かんように）
    const ref = losers.find((i) => members[i].ng) ?? losers[0];
    const n = cnt(ref);
    const opts: ReturnType<Decks['batsu']>[] = [];
    for (let k = 0; k < 8 && opts.length < 2; k++) {
      const r = this.batsu(members, ref, n, true);
      if (!opts.some((o) => o.tpl === r.tpl)) opts.push(r);
    }
    if (opts.length < 2) return items();
    return {
      pick: {
        winner,
        losers,
        opts: opts.map((o) => losers.map((i) => ({ i, n: cnt(i), lucky: false, night: o.night, segments: i === ref || !o.tpl ? o.segments : fill(o.tpl, members, i, o.fo) }))),
      },
    };
  }


}

// お題の文から「誰が罰か」を読み取って、罰の人を選ぶ時の聞き方にする（例：一番遅い奴が罰 → 一番遅い人は？）
export function penHead(tpl?: string): string {
  if (!tpl) return "アウトの人は？";
  const s = tpl.replace(/（[^）]*）/g, "");
  if (/黙秘/.test(s)) return "黙秘した人は？";
  if (/一番指された人/.test(s)) return "一番指された人は？";
  if (/一番似てない/.test(s)) return "一番似てなかった人は？";
  if (/詰まったら/.test(s)) return "詰まった人は？";
  const ok = (w: string) => w && !w.includes("{") && !/^(と|なら|どっち|も|なっ)/.test(w);
  let m = s.match(/([^。、！？「」\s]+?)(?:が|は)罰/);
  if (m) {
    const w = m[1].replace(/奴$/, "人").replace(/^.*?で/, "");
    if (ok(w)) return w + "は？";
  }
  m = s.match(/([^。、！？「」\s]+?)たら(?:\{[PXY]\}が)?(?:2人とも)?罰/);
  if (m) {
    const w = m[1].replace(/^.*[をがにでま]/, "");
    if (ok(w)) return w + "た人は？";
  }
  return "アウトの人は？";
}
// 番の人以外が罰になりうるお題か（勝負・多数決など）。そういう札は「アウト／セーフ」やなくて一覧から選ぶ
/** 勝負のお題（負けた方・先に笑った方…）は誰かが必ずアウトになる。「揃ったらクリア、バラけたら2人とも罰」みたいな条件つきはセーフもあるので外す */
export function mustPick(tpl?: string): boolean {
  return !!tpl && (/方が罰/.test(tpl) || (/2人とも罰/.test(tpl) && !/たら2人とも罰|クリア/.test(tpl)));
}
/** 2人でやるお題（負けた方・揃ったらクリア…）。札の「誰かと勝負」タグに使う */
export function isDuel(tpl?: string): boolean {
  return !!tpl && /方が罰|2人とも罰/.test(tpl);
}
/** 罰なしで進む時のボタンの言葉（揃ったらクリアのお題は「揃った！クリア」） */
export function clearText(tpl?: string): string {
  if (!tpl) return '';
  if (/そろったらクリア/.test(tpl)) return 'そろった！クリア';
  if (/そろわんかったら/.test(tpl)) return 'そろった！セーフ';
  if (/たら2人とも罰/.test(tpl)) return '2人ともセーフ';
  return '';
}
export function needsPick(tpl?: string): boolean {
  if (!tpl) return true;
  if (/黙秘は罰/.test(tpl)) return false;
  return /が罰|は罰|2人とも罰|両方罰/.test(tpl) || /^\{P\}と\{X\}/.test(tpl);
}

/** 顔アイコンの文字：頭1文字。同じ頭文字の人がおる時だけ頭2文字 */
export function initialOf(members: { name: string }[], i: number): string {
  const first = (nm: string) => Array.from(nm.trim())[0] ?? '';
  const nm = members[i]?.name ?? '';
  const f = first(nm);
  return members.some((m, j) => j !== i && first(m.name) === f) ? Array.from(nm.trim()).slice(0, 2).join('') : f;
}
/** 2文字の時は丸からはみ出さんように少し縮める */
export const iniFit = (t: string) => (Array.from(t).length > 1 ? { transform: [{ scale: 0.74 }] } : null);
