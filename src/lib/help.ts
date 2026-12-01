import helpJson from '../data/help.json';
import type { Mode } from '../types';

/** 説明の中身（Web版と同じ help.json から）。<b>…</b> は太字 */
type ModeHelp = { desc: string; how: [string, string, string][]; rules: [string, string][] };
export const HELP = helpJson as unknown as Record<Mode, ModeHelp>;

/** 「<b>太字</b>」を部品に分ける */
export function boldParts(t: string): { t: string; b: boolean }[] {
  return t.split(/(<b>.*?<\/b>)/).filter(Boolean).map((x) => (x.startsWith('<b>') ? { t: x.slice(3, -4), b: true } : { t: x, b: false }));
}
/** 28 2人の時は説明の「一番〇〇な人」→「〇〇な方」、「全員」→「2人とも」 */
let DUO = false;
export const setDuo = (v: boolean) => { DUO = v; };
export const duoText = (t: string) => (DUO ? t.replace(/一番([^、。「」（）()\s<>]{1,10}?)人/g, '$1方').replace(/全員の/g, '2人の').replace(/全員/g, '2人とも') : t);
export const plainText = (t: string) => t.replace(/<\/?b>/g, '');
