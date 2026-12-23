/**
 * 12/16 に選んでもらった「その夜まわり」（Web版の web-preview/tonight.js と同じ決まり）
 * 天丼・空気を読む・お題パック（平成）・流行語NG・シール帳・司会役。どれもこのスマホの中だけ。
 * 天丼と空気はアプリを閉じたら消える（次の日に持ち越さへん）
 */
import { load, save } from './storage';
import type { Level, Member } from '../types';
import tendon from '../data/tendon.json';
import heisei from '../data/heisei.json';
import ryuko from '../data/ryuko.json';

type Pack = 'aru' | 'asobi' | 'kotoba';
export const PACK_NAME: Record<Pack, string> = { aru: '平成あるある', asobi: '平成の遊び', kotoba: '平成のことば' };
export const PACK_SUB: Record<Pack, string> = { aru: 'ガラケー・着メロ・プロフ帳みたいな、平成のあるある', asobi: 'ケンケンパ・ゴム跳び・秘密基地みたいな、平成の遊び', kotoba: '「チョー」「超ウケる」みたいな、平成のことば' };
export const HEISEI = heisei as unknown as Record<Pack, string[]>;
export const RYUKO = ryuko as unknown as { year: number; list: [string, string][] };
const RYUKO_MAP = new Map(RYUKO.list);
export const ryukoNote = (w: string) => RYUKO_MAP.get(w);

/** 設定（nd_packs / nd_ryuko / nd_tendon / nd_air）。変えたら TN.ver が上がる */
export const TN = {
  packs: { aru: false, asobi: false, kotoba: false } as Record<Pack, boolean>,
  ryuko: true, tendon: true, air: true, ver: 0,
  fns: new Set<() => void>(),
};
const bump = () => { TN.ver++; TN.fns.forEach((f) => f()); };
export async function loadTonight() {
  TN.packs = { ...TN.packs, ...(await load('nd_packs', {})) };
  TN.ryuko = (await load('nd_ryuko', true)) !== false;
  TN.tendon = (await load('nd_tendon', true)) !== false;
  TN.air = (await load('nd_air', true)) !== false;
  SEAL.got = await load('nd_seals', {} as Record<string, string>);
  SEAL.cnt = await load('nd_seal_cnt', { res: 0, modes: [] as string[] });
  bump();
}
export function setPack(k: Pack, on: boolean) { TN.packs[k] = on; save('nd_packs', TN.packs); bump(); }
export function setTonight(k: 'ryuko' | 'tendon' | 'air', on: boolean) { TN[k] = on; save('nd_' + k, on); bump(); }
export const packOn = () => (Object.keys(PACK_NAME) as Pack[]).filter((k) => TN.packs[k]);

// ===== 天丼 =====
type Memo = { t: 'vote' | 'king' | 'batsu'; key: string; /** 誰の話か。番号やなく名前で覚える（途中でメンバーが変わっても別の人にならへん） */ who?: string; q?: string; c?: string; b?: string; good?: boolean; at: number; used: boolean };
const TEN = { memo: [] as Memo[], cards: 0 };
const TDN = tendon as unknown as Record<'vote' | 'king' | 'batsu', string[]>;
export function tenAdd(m: Omit<Memo, 'at' | 'used'>) {
  if (!TN.tendon) return;
  if (m.t === 'batsu' && (!m.b || m.b.length > 40)) return;
  if (TEN.memo.some((x) => x.t === m.t && x.key === m.key)) return;
  TEN.memo.push({ ...m, at: TEN.cards, used: false });
  if (TEN.memo.length > 30) TEN.memo.shift();
}
/** 10枚に1枚くらい、6枚以上前のネタを1つだけ。初めまして・デートはほめる投票だけ。お酒なしの人に飲む罰の天丼は出さへん */
export function tenTake(members: Member[], p: number, opts: { shy: boolean; sober: boolean; drinkNg: RegExp }): string | null {
  if (!TN.tendon) return null;
  TEN.cards++;
  const ok = TEN.memo.filter((m) => !m.used && TEN.cards - m.at >= 6 && (!opts.shy || (m.t === 'vote' && m.good))
    && (m.t !== 'batsu' || !opts.drinkNg.test(m.b || '') || !(opts.sober || members[p]?.so))
    && (m.who == null || members.some((x, i) => x.name === m.who && i !== p))); // 選ばれた本人の番には出さへん
  if (!ok.length || Math.random() >= 0.1) return null;
  const m = ok[Math.floor(Math.random() * ok.length)];
  const list = TDN[m.t];
  const tpl = list[Math.floor(Math.random() * list.length)];
  if (tpl.includes('{X}') && members.length < 2) return null;
  m.used = true;
  sealHit('tendon');
  return tpl.replaceAll('{N}', m.who ?? '').replaceAll('{Q}', m.q || '').replaceAll('{C}', m.c || '').replaceAll('{B}', m.b || '');
}
export const segText = (segs: { text: string }[]) => segs.map((x) => x.text).join('').replace(/\s+/g, ' ').trim();

// ===== 空気を読む =====
export const AIR = { run: 0, soft: 0, clean: 0, asked: false, mix: false, ask: false, note: '', noteLeft: 0, fns: new Set<() => void>() };
const airBump = () => AIR.fns.forEach((f) => f());
export function airReset() { Object.assign(AIR, { run: 0, soft: 0, clean: 0, asked: false, mix: false, ask: false, note: '', noteLeft: 0 }); }
export function airPass() {
  if (!TN.air) return;
  AIR.run++; AIR.clean = 0;
  if (AIR.run >= 2) { AIR.run = 0; AIR.soft = 3; AIR.note = 'ちょっと空気を読んで、ゆるめの札を3枚出すで'; AIR.noteLeft = 1; }
}
/** 次の札の地獄度。passed2＝その人がその夜に2回パスしてたら上げへん */
export function airLevel(level: Level, passed2: boolean, noAsk: boolean): Level {
  if (!TN.air) return level;
  AIR.clean++;
  if (AIR.noteLeft > 0) AIR.noteLeft--; else AIR.note = '';
  if (AIR.clean >= 10 && !AIR.asked && level !== 'jigoku' && !noAsk) { AIR.asked = true; AIR.ask = true; }
  airBump();
  if (AIR.soft > 0) { AIR.soft--; return 'yurume'; }
  if (AIR.mix && !passed2 && Math.random() < 0.5) return 'jigoku';
  return level;
}
export function airAnswer(mix: boolean) { AIR.ask = false; AIR.mix = mix; AIR.note = mix ? '地獄の札を半分まぜるで' : ''; AIR.noteLeft = 0; airBump(); }

// ===== シール帳 =====
export const SEALS: [string, string, string][] = [
  ['first', 'はじめの一歩', 'ゲームを1回最後まで遊んだ'],
  ['ten', '常連さん', '結果発表まで10回いった'],
  ['many', 'なんでも屋', '違うゲームを10種類遊んだ'],
  ['big', '大所帯', '8人で遊んだ'],
  ['duo', 'ふたりの時間', 'デートモードで遊んだ'],
  ['zero', '無傷の帰還', '罰0のまま結果発表（5回以上遊んで）'],
  ['king3', '王様の器', '王様ゲームで同じ人が3回王様になった'],
  ['icchi', '以心伝心', '全員一致ゲームで全員そろった'],
  ['icchi5', '息ぴったり', '全員一致ゲームで5問続けてそろった'],
  ['nazo', '名探偵', 'なぞの話を解いた'],
  ['donohen', 'ど真ん中', 'どのへん？でずれ3以内'],
  ['dotchi', '口がうまい', 'どっち派？で説得に成功した'],
  ['dare', 'ポーカーフェイス', '誰が書いた？で誰にもバレへんかった'],
  ['hint', 'ことばの達人', 'ヒントかぶり消しで、かぶりなしで正解'],
  ['chin', 'ピンゾロ', 'チンチロでピンゾロが出た'],
  ['sessha', '名カメラマン', '接写クイズで、ちょうどええ問題を出した'],
  ['gyaku', '逆さま名人', '逆さまものまねが元の言葉に聞こえた'],
  ['round3', '3ラウンド完走', '3ラウンド伝言を最後まで遊んだ'],
  ['tendon', '天丼', '天丼の札が出た'],
  ['mc', '名司会', '司会をおいて遊んだ'],
  ['door', '質問の名人', '20の扉で当てた'],
  ['medley', 'メドレー', 'おまかせメドレーで遊んだ'],
  ['night', '夜ふかし', '夜モードで遊んだ'],
];
export const SEAL = { got: {} as Record<string, string>, cnt: { res: 0, modes: [] as string[] }, fresh: [] as string[] };
export function sealHit(id: string) {
  if (SEAL.got[id] || !SEALS.some((x) => x[0] === id)) return;
  SEAL.got[id] = new Date().toISOString().slice(0, 10);
  save('nd_seals', SEAL.got);
  if (!SEAL.fresh.includes(id)) SEAL.fresh.push(id);
}
/** ゲームを始める時に「新しいシール」を空にする */
export function sealGameStart() { SEAL.fresh = []; airReset(); }
/** 結果発表を出す時に1回だけ */
export function sealsAtResult(o: { mode: string; n: number; date: boolean; mc: boolean; night: boolean; medley: boolean; turns: number; pen: number[] }) {
  sealHit('first');
  SEAL.cnt.res++;
  if (!SEAL.cnt.modes.includes(o.mode)) SEAL.cnt.modes.push(o.mode);
  save('nd_seal_cnt', SEAL.cnt);
  if (SEAL.cnt.res >= 10) sealHit('ten');
  if (SEAL.cnt.modes.length >= 10) sealHit('many');
  if (o.n >= 8) sealHit('big');
  if (o.date) sealHit('duo');
  if (o.mc) sealHit('mc');
  if (o.night) sealHit('night');
  if (o.medley) sealHit('medley');
  if (o.turns >= 5 && o.pen.some((x) => x === 0)) sealHit('zero');
}

// ===== 司会役 =====
/** 司会の人（メンバーからは外れてる）。App が nd_mc を読んで入れる */
export const MC = { name: null as string | null };
/** 札の下に出す、司会へのひと言 */
export function mcSay(tpl: string, o: { tendon?: boolean; pick: boolean; talk: boolean; rule?: boolean }): string {
  if (o.tendon) return '「さっきのあれ」を思い出させて、ツッコんで';
  if (o.pick) return '誰がアウトか、司会が決めてな';
  if (/秒|数え|カウント|以内/.test(tpl)) return '時間を数えて、終わったら「そこまで！」';
  if (o.talk) return '話が終わったら、ひと言ツッコんで次へ';
  if (o.rule) return 'ルールを破った人を見張って、言うてな';
  return '札を大きい声で読み上げて、できたか判定して';
}
