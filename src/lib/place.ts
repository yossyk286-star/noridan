import { useSyncExternalStore } from 'react';
import type { Mode } from '../types';
import { load, save } from './storage';
import place from '../data/place.json';

/** 12/24 いまどこ？：場所を選ぶと、合わへん遊びを一覧・おすすめ・メドレーから外す。Web版（newgames5.js）と同じ表（src/data/place.json）を使う */
export type Place = '' | 'mise' | 'ie' | 'kara' | 'ido';
export const PLACES = place.list as [Exclude<Place, ''>, string][];
const HIDE = place.hide as Record<string, Partial<Record<Mode, string>>>;
// 1日の区切りは朝5時（飲み会の途中で0時をまたいでも消えへんように）
const day = () => new Date(Date.now() - 5 * 3600000).toDateString();
let cur: Place = '';
const subs = new Set<() => void>();
const set = (p: Place) => { cur = p; subs.forEach((f) => f()); };
// 朝5時になったら選び直し
load<{ v?: string; day?: string } | null>('nd_place', null).then((v) => { if (v?.day === day() && v.v && HIDE[v.v]) set(v.v as Place); }).catch(() => {});
export function pickPlace(p: Place) { const v = cur === p ? '' : p; set(v); save('nd_place', { v, day: day() }); }
/** その場所で出さへん理由（出してええなら空） */
export const placeNg = (m: Mode, p: Place = cur) => (p && HIDE[p]?.[m]) || '';
export const usePlace = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => cur);
