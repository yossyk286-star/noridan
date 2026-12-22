import { useEffect, useRef, useState } from 'react';
import { sealHit } from '../lib/tonight';
import type React from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { Tap } from '../components/Tap';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { HandWho, IntroCard, ModeCard, Note, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { Decks } from '../lib/game';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, R, STAGE, T, bodyFont, colorOf } from '../theme';
import type { Level, Member, Night } from '../types';
import dekoJson from '../data/deko.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'eyes' | 'hand' | 'write' | 'check' | 'show' | 'result' | 'batsu';
const WORDS: string[] = Object.values((dekoJson as { cats: Record<string, string[]> }).cats).flat();
/** 字の形をそろえて比べる（全角・半角、カタカナ・ひらがな、空白） */
export const hkNorm = (x: string) => x.normalize('NFKC').replace(/\s+/g, '').toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** 12/22 ヒントかぶり消し：当てる人が1人。ほかの人はお題を見て、ヒントを1語ずつこっそり書く。ほかの人とかぶったヒントは消える。当たればみんなセーフ、外れたらかぶった人が罰 */
export default function HintScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'hint');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [word, setWord] = useState('');
  const [k, setK] = useState(0);
  const [hints, setHints] = useState<string[]>([]);
  const [off, setOff] = useState<number[]>([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const G = round > 0 ? (round - 1) % n : 0;
  const writers = members.map((_, i) => i).filter((i) => i !== G);
  const W = writers[k] ?? 0;
  const newRound = (x: number) => { setRound(x); setWord(deck.take('hint_words', WORDS)); setK(0); setHints(members.map(() => '')); setOff([]); setText(''); setErr(''); setPhase('eyes'); };
  useEffect(() => { if (skipIntro) newRound(1); }, []);
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);
  const dup = (() => { const m = new Map<string, number>(); writers.forEach((i) => { const key = hkNorm(hints[i] || ''); m.set(key, (m.get(key) || 0) + 1); }); return writers.filter((i) => (m.get(hkNorm(hints[i] || '')) || 0) > 1); })();
  const out = [...new Set([...dup, ...off])];
  const names = (l: number[]) => l.map((i) => members[i].name).join('・');
  const write = () => {
    const v = text.trim();
    if (!v) { setErr('ヒントを書いてな'); return; }
    if (/\s/.test(v)) { setErr('1語だけ（空白なし）で書いてな'); return; }
    const a = hkNorm(v), w = hkNorm(word);
    if (a.includes(w) || (w.length >= 2 && a.length >= 2 && w.includes(a))) { setErr('お題そのもの・その一部はアカン'); return; }
    setHints((h) => h.map((x, i) => (i === W ? v : x))); setText(''); setErr('');
    play('pop'); Haptics.selectionAsync().catch(() => {});
    if (k + 1 >= writers.length) setPhase('check'); else { setK(k + 1); setPhase('hand'); }
  };

  const pal = STAGE[level];
  const fg = pal.cardFg;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = <IntroCard pal={pal} mode="hint" tag={`${n}人`} />;
      controls = <BigButton onBack={onQuit} pal={pal} label="1問目へ" onPress={() => newRound(1)} />;
      break;
    case 'eyes':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`ヒントかぶり消し・第${round}問`}</Prog>
          <HandWho members={members} i={G} sub="が当てる人" fg={fg} />
          <Note fg={fg}>{`${members[G].name}は目をつぶるか、後ろを向いてな。\nほかの人がヒントを書く`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[G].name}は見てへん。始める`} onPress={() => setPhase('hand')} />;
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`ヒント ${k + 1}/${writers.length}人目`}</Prog>
          <HandWho members={members} i={W} sub="がヒントを書く" fg={fg} />
          <Note fg={fg}>{`スマホを${members[W].name}に渡して。${members[G].name}は見たらアカン`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[W].name}です。書く`} onPress={() => setPhase('write')} />;
      break;
    case 'write':
      card = (
        <ModeCard pal={pal}>
          <Prog fg={fg}>{`${members[W].name}だけ見て`}</Prog>
          <Text style={[s.lbl, { color: fg }]}>お題</Text>
          <Text style={[s.word, { color: fg }]} adjustsFontSizeToFit minimumFontScale={0.45} numberOfLines={[...word].length <= 10 ? 1 : 2}>{word}</Text>
          <TextInput value={text} onChangeText={(t) => { setText(t); setErr(''); }} maxLength={12} autoFocus placeholder="ヒントを1語だけ" placeholderTextColor="#81858e" returnKeyType="done" onSubmitEditing={write} style={[s.input, { color: fg, borderColor: fg }, bodyFont(900)]} />
          {!!err && <Text style={s.err}>{err}</Text>}
          <Note fg={fg}>お題そのものと、その一部は書いたらアカン。ほかの人と同じヒントは消えるで</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`書けた → ${k + 1 < writers.length ? '次の人へ' : 'みんなで見る'}`} onPress={write} />;
      break;
    case 'check':
      card = (
        <ModeCard pal={pal}>
          <Prog fg={fg}>{`${members[G].name}以外で見て`}</Prog>
          <Text style={[s.lbl, { color: fg }]}>お題</Text>
          <Text style={[s.lead, { color: fg }]}>{word}</Text>
          <View style={{ gap: 8 }}>
            {writers.map((i) => {
              const isDup = dup.includes(i), isOff = isDup || off.includes(i);
              return (
                <Tap key={i} disabled={isDup} onPress={() => { setOff((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i])); play('tick'); }} style={[s.hRow, { borderLeftColor: colorOf(i) }]} accessibilityState={{ selected: isOff }}>
                  <Text style={[s.hName, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{members[i].name}</Text>
                  <Text style={[s.hText, { color: fg }, isOff && s.hOff]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{hints[i]}</Text>
                  <Text style={s.hTag}>{isDup ? 'かぶり' : isOff ? '消した' : ''}</Text>
                </Tap>
              );
            })}
          </View>
          <Note fg={fg}>同じ字のヒントは消えた。意味が同じ（「ネコ」と「猫ちゃん」など）なら押して消してな</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`消し終わった → ${members[G].name}に見せる`} onPress={() => { setPhase('show'); play('flip'); }} />;
      break;
    case 'show': {
      const left = writers.filter((i) => !out.includes(i));
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${members[G].name}、目を開けてな`}</Prog>
          <Text style={[s.lead, { color: fg }]}>残ったヒント</Text>
          <View style={s.chips}>
            {left.length ? left.map((i) => <Text key={i} style={[s.chip, { color: fg }]}>{hints[i]}</Text>) : <Text style={[s.none, { color: fg }]}>全部消えた…</Text>}
          </View>
          <Note fg={fg}>{`${out.length}こ消えた。${members[G].name}は答えを1回だけ言うてな`}</Note>
        </ModeCard>
      );
      controls = (
        <View style={s.row}>
          <View style={{ flex: 1 }}><BigButton pal={pal} danger label="外れた" onPress={() => { setOk(false); setPhase('result'); play('buzzer'); }} /></View>
          <View style={{ flex: 1 }}><BigButton pal={pal} label="当たった！" onPress={() => { setOk(true); setPhase('result'); play('fanfare'); if (!out.length) sealHit('hint'); }} /></View>
        </View>
      );
      break;
    }
    case 'result':
      card = (
        <ModeCard pal={pal} center bg={ok ? undefined : '#1a0606'} edge={ok ? undefined : '#e21d27'}>
          <Prog fg={ok ? fg : '#f4f4f5'}>{`お題は「${word}」`}</Prog>
          <Text style={[s.big, { color: ok ? fg : '#f4f4f5' }]} numberOfLines={1} adjustsFontSizeToFit>{ok ? '正解' : 'ざんねん'}</Text>
          <Text style={[s.result, { color: ok ? T.ok : '#ff7a7a' }]}>{ok ? 'みんなセーフ！' : out.length ? `かぶった ${names(out)} が罰` : 'かぶりはなかったので、みんなセーフ'}</Text>
        </ModeCard>
      );
      controls = !ok && out.length
        ? <BigButton pal={pal} danger label={`${names(out)}に罰ガチャ`} onPress={() => { P.draw(out); setPhase('batsu'); }} />
        : <BigButton pal={pal} label={`次の問題（当てる人：${members[round % n].name}）`} onPress={() => newRound(round + 1)} />;
      break;
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！次の問題' : '受け入れて次の問題'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  const who = phase === 'eyes' || phase === 'show' ? G : phase === 'hand' || phase === 'write' ? W : -1;
  return (
    <StageShell pal={pal} members={members} pen={P.pen} doer={who} frame={who >= 0 ? colorOf(who) : C.muted}
      rules={HELP.hint.rules} meta={`ヒントかぶり消し・${LEVEL_LABEL[level]}・${round}問`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls} />
  );
}

const s = StyleSheet.create({
  lbl: { fontWeight: '900', fontSize: 12, opacity: 0.7, marginTop: 8 },
  word: { fontFamily: F.display, fontSize: 40, marginVertical: 8, textAlign: 'center' },
  lead: { fontWeight: '900', fontSize: 20, marginVertical: 8 },
  input: { minHeight: 52, borderWidth: 2, borderRadius: R.md, paddingHorizontal: 12, fontSize: 18, marginVertical: 8 },
  err: { color: '#e21d27', fontWeight: '900', fontSize: 14 },
  hRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderLeftWidth: 4, borderRadius: R.md, backgroundColor: 'rgba(127,127,127,.12)' },
  hName: { width: 72, fontSize: 12, fontWeight: '900', opacity: 0.75 },
  hText: { flex: 1, fontSize: 18, fontWeight: '900' },
  hOff: { textDecorationLine: 'line-through', opacity: 0.45 },
  hTag: { fontSize: 12, fontWeight: '900', color: '#e21d27' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginVertical: 8 },
  chip: { fontFamily: F.display, fontSize: 26, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(127,127,127,.15)', overflow: 'hidden' },
  none: { fontSize: 16, opacity: 0.7 },
  row: { flexDirection: 'row', gap: 8 },
  big: { fontFamily: F.display, fontSize: 48, marginVertical: 12 },
  result: { fontWeight: '900', fontSize: 16, textAlign: 'center' },
});
