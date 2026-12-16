import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, penWho, Frame, GachaCard, RulesSheet, ScoreBar, DeckStack, SegText, AcceptButton } from '../components/Stage';
import { HandWho, IntroCard, Lead, LevelBox, ModeCard, Note, Outline, Prog } from '../components/ModeParts';
import { Tap } from '../components/Tap';
import { useWindowDimensions } from 'react-native';
import { HELP } from '../lib/help';
import { useHold } from '../components/Reveal';
import GameMenu from '../components/GameMenu';
import { pickView } from '../components/StageShell';
import { Decks, fill, ptDuo, soleBest, type BatsuPick } from '../lib/game';
import { play } from '../lib/sound';
import { usePrefs } from '../lib/prefs';
import { speak } from '../lib/speech';
import { newStats, type Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, alpha, colorOf, T, textOn, R } from '../theme';
import type { GachaItem, Level, Member, Night, Segment } from '../types';
import { batsuCue } from '../lib/fx';

type Props = {
  members: Member[];
  level: Level;
  night: Night;
  onQuit: () => void;
  onSettings: () => void;
  onFinish: (pen: number[], turns: number, stats: Stats) => void;
  skipIntro?: boolean;
};
type Phase = 'intro' | 'q' | 'hand' | 'input' | 'done' | 'answer' | 'reveal' | 'batsu';
type Round = { no: number; q: string; u: string; who: number; segs: Segment[]; order: number[]; guess: (number | null)[]; answer: number | null };

const MAX_DIGITS = 7;
const num = (v: number) => v.toLocaleString('ja-JP');

/** 案61 ピッタリ予想の答え合わせ：数直線（印が近い時は上下にずらす）＋一番近い／一番遠い */
function NumberLine({ rows, answer, members, losers, fg }: { rows: { i: number; v: number; d: number }[]; answer: number; members: Member[]; losers: number[]; fg: string }) {
  const { width } = useWindowDimensions();
  const W = Math.max(240, width - 80);
  const vals = [...rows.map((r) => r.v), answer];
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const marks = [
    ...rows.map((r) => ({ x: (0.06 + ((r.v - lo) / span) * 0.88) * W, t: `${members[r.i].name} ${num(r.v)}`, c: colorOf(r.i), ans: false, lose: losers.includes(r.i) })),
    { x: (0.06 + ((answer - lo) / span) * 0.88) * W, t: `本当 ${num(answer)}`, c: '#e21d27', ans: true, lose: false },
  ].sort((a, b) => a.x - b.x);
  let lastX = -999, lane = 0;
  const lanes = marks.map((m) => { lane = m.x - lastX < 84 ? (lane + 1) % 3 : 0; lastX = m.x; return lane; });
  const near = rows.reduce((a, b) => (b.d < a.d ? b : a)), far = rows.reduce((a, b) => (b.d > a.d ? b : a));
  const top = [-40, 18, -72];
  return (
    <View style={{ gap: 12, alignSelf: 'stretch' }}>
      <View style={{ height: 112, marginHorizontal: 4 }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 56, height: 4, borderRadius: 2, backgroundColor: alpha(fg.length === 7 ? fg : '#111214', 0.45) }} />
        {marks.map((m, k) => (
          <View key={k} style={{ position: 'absolute', left: m.x, top: 56, width: 0, alignItems: 'center' }}>
            <View style={{ position: 'absolute', top: -9, width: m.ans ? 24 : 18, height: m.ans ? 24 : 18, marginTop: m.ans ? -3 : 0, borderRadius: m.ans ? 6 : 9, backgroundColor: m.c, borderWidth: 3, borderColor: '#111214', transform: [{ rotate: m.ans ? '45deg' : '0deg' }] }} />
            <Text style={{ position: 'absolute', top: top[lanes[k]] + 4, minWidth: 100, textAlign: 'center', paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, overflow: 'hidden', backgroundColor: m.c, color: m.ans ? '#fff' : '#111214', fontSize: 12, fontWeight: '900', borderWidth: m.lose ? 2 : 0, borderColor: '#e21d27' }} numberOfLines={1}>{m.t}</Text>
          </View>
        ))}
      </View>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ color: fg, opacity: 0.7, fontSize: 12, fontWeight: '900', minWidth: 76 }}>一番近い</Text>
          <Text style={[s.nfChip, { backgroundColor: colorOf(near.i) }]}>{`${members[near.i].name}${near.d === 0 ? '（ピッタリ！）' : `（あと${num(near.d)}）`}`}</Text>
        </View>
        {far.d !== near.d && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text style={{ color: fg, opacity: 0.7, fontSize: 12, fontWeight: '900', minWidth: 76 }}>一番遠い</Text>
            <Text style={[s.nfChip, { backgroundColor: colorOf(far.i) }]}>{`${members[far.i].name}（${num(far.d)}ズレ）${losers.includes(far.i) ? '→ 罰' : ''}`}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

/** ピッタリ予想：数字のお題に1人ずつこっそり予想を入れる。答え合わせで一番遠い人が罰。誰かがピッタリなら罰2倍 */
export default function PittariScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const decks = useRef(new Decks()).current;
  decks.night = night;
  decks.level = level;
  const { voice } = usePrefs();
  const newRound = (no: number): Round => {
    const p = decks.pittari(level, n);
    const duo = n === 2 && p.t.includes('{P}'); // 2人：名前入りのお題は「2人の合計」にして、2人とも予想
    const who = !duo && p.t.includes('{P}') ? (no - 1) % n : -1; // 答える人（予想はせえへん）
    const segs = who >= 0 ? fill(p.t, members, who) : [{ text: duo ? ptDuo(p.t) : p.t }];
    const all = members.map((_, k) => (no - 1 + k) % n);
    return { no, q: p.t, u: p.u, who, segs, order: all.filter((i) => i !== who), guess: Array(n).fill(null), answer: null };
  };
  const [round, setRound] = useState<Round>(() => newRound(1));
  const [phase, setPhase] = useState<Phase>(skipIntro ? 'q' : 'intro');
  const [k, setK] = useState(0);
  const [input, setInput] = useState('');
  const [pen, setPen] = useState<number[]>(() => Array(n).fill(0));
  const [done, setDone] = useState(0);
  const [gacha, setGacha] = useState<GachaItem[]>([]);
  const [pick, setPick] = useState<BatsuPick | null>(null);
  const stats = useRef<Stats>(newStats(n)).current;
  const [menu, setMenu] = useState(false);
  const [rules, setRules] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const H = useHold();

  const qText = round.segs.map((x) => x.text).join('');
  useEffect(() => {
    if (phase === 'q' && voice) speak(qText);
  }, [round, phase]);

  const guesser = round.order[k];
  const dist = round.order.map((i) => Math.abs((round.guess[i] ?? 0) - (round.answer ?? 0)));
  const maxD = Math.max(...dist);
  const exact = round.answer == null ? [] : round.order.filter((i) => round.guess[i] === round.answer);
  const losers = round.answer == null || dist.every((d) => d === maxD) ? [] : round.order.filter((_, j) => dist[j] === maxD);
  const times = exact.length ? 2 : 1;

  // 案8 単位で決まる上限（全員の合計は人数分、2人の合計は2人分）
  const cap = PT_CAP[round.u] ? PT_CAP[round.u] * (/^(この中の)?全員/.test(round.q) ? n : n === 2 && round.q.includes('{P}') ? 2 : 1) : Infinity;
  const nextIn = (v: string) => (input === '0' ? v : input + v);
  const over = (v: string) => /\d/.test(v) && +nextIn(v) > cap;
  const key = (v: string) => {
    play('tick');
    if (v === 'del') setInput(input.slice(0, -1));
    else if (v === 'clr') setInput('');
    else if (input.length < MAX_DIGITS && !over(v)) setInput(nextIn(v));
  };
  const nextRound = (skip = false) => {
    setRound(newRound(skip ? round.no : round.no + 1));
    setK(0);
    setInput('');
    setGacha([]);
    setPhase('q');
  };
  const submitGuess = () => {
    if (input === '') return;
    const guess = round.guess.slice();
    guess[guesser] = +input;
    setRound({ ...round, guess });
    setInput('');
    Haptics.selectionAsync().catch(() => {});
    if (k + 1 < round.order.length) {
      setK(k + 1);
      setPhase('hand');
    } else setPhase('done');
  };
  const submitAnswer = () => {
    if (input === '') return;
    const answer = +input;
    const r = { ...round, answer };
    setRound(r);
    setInput('');
    r.order.forEach((i) => r.guess[i] === answer && (stats.exact![i] += 1));
    // 一番遠い人の発表の前にドラムロール
    H.hold('一番遠いのは…', 1800, () => {
      setDone(done + 1);
      setPhase('reveal');
      play('fanfare');
    });
  };
  const doGacha = () => {
    // 1位が1人に決まってたら、罰を2つから1位に選ばせる
    const r = decks.gachaOrPick(members, losers, () => times, soleBest(round.order, (i) => (round.guess[i] == null || round.answer == null ? null : -Math.abs(round.guess[i]! - round.answer))));
    setPhase('batsu');
    if ('pick' in r) { setPick(r.pick); setGacha([]); return; }
    setGacha(r.items);
    batsuCue(r.items, members);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  };
  const choosePick = (k: number) => {
    if (!pick) return;
    const items = pick.opts[k];
    setPick(null);
    setGacha(items);
    batsuCue(items, members);
  };
  const accept = () => {
    const np = pen.slice();
    gacha.forEach((x) => {
      if (x.lucky) { if (!x.practice) stats.lucky[x.i]++; }
      else {
        np[x.i] += x.n;
        stats.why[x.i].pit = (stats.why[x.i].pit || 0) + x.n;
      }
    });
    setPen(np);
    nextRound();
  };
  const finish = () => onFinish(pen, done, stats);

  const pal = STAGE[level];
  const fg = pal.cardFg;
  const frame = phase === 'hand' || phase === 'input' ? colorOf(guesser) : C.muted;
  const head = (
    <View style={s.head}>
      <Text style={[s.no, { color: fg }]}>第{round.no}問</Text>
      <Text style={[s.tag, { color: fg, borderColor: alpha('#888888', 0.5) }]}>予想</Text>
    </View>
  );
  const qSmall = <SegText segments={round.segs} style={[s.qSmall, { color: fg }]} />;
  const display = (lab: string) => (
    <View style={s.disp}>
      <Text style={[s.dispLab, { color: fg }]}>{lab}</Text>
      <View style={s.dispRow}>
        <Text style={[s.dispNum, { color: fg, opacity: input === '' ? 0.3 : 1 }]} adjustsFontSizeToFit numberOfLines={1}>{input === '' ? '?' : num(+input)}</Text>
        <Text style={[s.dispUnit, { color: fg }]}>{round.u}</Text>
      </View>
    </View>
  );
  const pad = (label: string, onOk: () => void) => (
    <View style={{ gap: 8 }}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].some(over) && <Text style={[s.capNote, { color: pal.muted }]}>{`${num(cap)}${round.u}まで`}</Text>}
      <View style={s.pad}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clr', '0', 'del'].map((v) => (
          <Tap key={v} onPress={() => key(v)} disabled={over(v)} accessibilityLabel={v === 'del' ? '1文字消す' : v === 'clr' ? '全部消す' : v} style={[s.key, { backgroundColor: pal.chip, opacity: over(v) ? 0.3 : 1 }]}>
            <Text style={[v === 'del' || v === 'clr' ? s.keyFn : s.keyText, { color: pal.fg }]}>{v === 'del' ? '⌫' : v === 'clr' ? 'C' : v}</Text>
          </Tap>
        ))}
      </View>
      <BigButton pal={pal} label={label} disabled={input === ''} onPress={onOk} />
    </View>
  );

  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="pittari" tag={`${n}人`}>
          <LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」`} />
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="1問目へ" onPress={() => setPhase('q')} />;
      break;
    case 'q':
      card = (
        <ModeCard pal={pal}>
          {head}
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <SegText segments={round.segs} style={[s.qBig, { color: fg }]} fit />
          </View>
          <Text style={[s.small, { color: fg }]}>
            {round.who >= 0 ? `${members[round.who].name}は答える人なので予想せえへん。ほかの人が1人ずつこっそり予想` : n === 2 ? '2人の合計の数字を、1人ずつこっそり予想' : '全員1人ずつ、こっそり数字を予想'}（単位：{round.u}）
          </Text>
        </ModeCard>
      );
      controls = (
        <View style={{ gap: 8 }}>
          <BigButton pal={pal} label="予想スタート" onPress={() => setPhase('hand')} />
          <Outline label="このお題はパス" fg={pal.fg} onPress={() => nextRound(true)} style={{ flex: 0 }} />
        </View>
      );
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`予想 ${k + 1} / ${round.order.length}`}</Prog>
          <HandWho members={members} i={guesser} sub="の番" fg={fg} />
          <Note fg={fg}>{`スマホを${members[guesser].name}に渡して。\nほかの人は画面を見たらアカン`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[guesser].name}です。予想する`} onPress={() => { setInput(''); setPhase('input'); }} />;
      break;
    case 'input':
      card = (
        <ModeCard pal={pal}>
          <Text style={[s.voter, { color: fg }]}>{members[guesser].name}<Text style={s.voterSub}> の予想</Text></Text>
          {qSmall}
          {display('予想')}
        </ModeCard>
      );
      controls = pad('決定', submitGuess);
      break;
    case 'done':
      card = (
        <ModeCard pal={pal} center>
          <Lead fg={fg}>全員予想した！</Lead>
          <Note fg={fg}>{round.who >= 0 ? `${members[round.who].name}、本当の数字を調べて入れて` : n === 2 ? '2人とも本当の数字を調べて、足した数を入れて' : 'スマホや財布を見て、本当の数字を調べよう'}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="答えを入れる" onPress={() => { setInput(''); setPhase('answer'); }} />;
      break;
    case 'answer':
      card = (
        <ModeCard pal={pal}>
          <Text style={[s.voter, { color: fg }]}>答え</Text>
          {qSmall}
          {display('本当の数字')}
        </ModeCard>
      );
      controls = pad('答え合わせ', submitAnswer);
      break;
    case 'reveal': {
      // 罰の人（一番遠い）が上に来るように
      const rows = round.order.map((i, j) => ({ i, v: round.guess[i] ?? 0, d: dist[j] })).sort((a, b) => b.d - a.d);
      card = (
        <ModeCard pal={pal}>
          {head}
          {qSmall}
          <View style={s.ansRow}>
            <Text style={[s.dispLab, { color: fg }]}>答え</Text>
            <Text style={[s.ansNum, { color: fg }]}>{num(round.answer ?? 0)}</Text>
            <Text style={[s.dispUnit, { color: fg }]}>{round.u}</Text>
          </View>
          {/* 案61 全員の予想を1本の線の上に。本当の数字との近さが一目で分かる */}
          <NumberLine rows={rows} answer={round.answer ?? 0} members={members} losers={losers} fg={fg} />
          <Text style={[s.rule, losers.length ? s.ruleBad : s.ruleGood]}>
            {losers.length ? `一番遠い${losers.map((i) => members[i].name).join('・')}に罰${exact.length ? '（ピッタリが出たので2倍）' : ''}` : '全員同じ差なので、今回は罰なし'}
          </Text>
        </ModeCard>
      );
      controls = losers.length ? (
        <BigButton pal={pal} danger {...penWho(losers.map((i) => members[i].name), '罰ガチャ')} onPress={doGacha} />
      ) : (
        <BigButton pal={pal} label="次のお題" onPress={() => nextRound()} />
      );
      break;
    }
    case 'batsu':
      card = (
        <DeckStack pal={pal} minHeight={0}>
          <GachaCard pal={pal} members={members} items={gacha} />
        </DeckStack>
      );
      controls = <AcceptButton pal={pal} lucky={!!(gacha.every((x) => x.lucky))} n={gacha.length} next={`次のお題`} onPress={accept} />;
      break;
  }

  // ため（ドラムロール）の間は結果を出さへん
  const pv = phase === 'batsu' ? pickView(pal, members, pick, choosePick) : null;
  if (pv) { card = pv.card; controls = pv.controls; }
  const hv = H.view(pal);
  if (hv) { card = hv.card; controls = hv.controls; }
  return (
    <View style={{ flex: 1, backgroundColor: pal.bg }}>
      <View style={[s.wrap, flipped && { transform: [{ rotate: '180deg' }] }]}>
        <ScoreBar onEnd={finish} pal={pal} members={members} pen={pen} rev={Array(n).fill(false)} doer={-1} onMenu={() => setMenu(true)} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
        <View style={{ flex: 1 }}>{card}</View>
        {controls}
      </View>
      <Frame color={frame} />
      <RulesSheet visible={rules} custom={HELP.pittari.rules} onClose={() => setRules(false)} />
      <GameMenu
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        visible={menu}
        meta={`ピッタリ予想・${LEVEL_LABEL[level]}・${done}問`}
        rulesSub="このモードの遊び方"
        onRules={() => setRules(true)}
        onEnd={finish}
        onSettings={onSettings}
        onQuit={onQuit}
        onClose={() => setMenu(false)}
      />
    </View>
  );
}

const PT_CAP: Record<string, number> = { '時間': 24, '%': 100, '歳': 120, 'cm': 250, '分': 1440, '県': 47, '点': 100 };

const s = StyleSheet.create({
  capNote: { textAlign: 'center', fontSize: 12, fontWeight: '800' },
  nfChip: { paddingVertical: 4, paddingHorizontal: 12, borderRadius: 999, overflow: 'hidden', color: '#111214', fontSize: 14, fontWeight: '900' },
  wrap: { flex: 1, padding: 16, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  no: { fontFamily: F.display, fontSize: 24 },
  tag: { fontSize: 12, fontWeight: '900', borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  qBig: { fontFamily: F.display, fontSize: 32, lineHeight: 48 },
  qSmall: { fontFamily: F.display, fontSize: 20, lineHeight: 28 },
  small: { fontSize: 12, fontWeight: '700', opacity: 0.65, lineHeight: 18 },
  voter: { fontFamily: F.display, fontSize: 24 },
  voterSub: { fontFamily: undefined, fontSize: 12, fontWeight: '900' },
  disp: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 4 },
  dispLab: { fontSize: 12, fontWeight: '900', opacity: 0.65 },
  dispRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, maxWidth: '100%' },
  dispNum: { fontFamily: F.display, fontSize: 68, flexShrink: 1 },
  dispUnit: { fontWeight: '900', fontSize: 16 },
  pad: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  key: { width: '31.5%', height: 50, borderRadius: R.lg, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: F.display, fontSize: 24 },
  keyFn: { fontSize: 16, fontWeight: '900', opacity: 0.8 },
  ansRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8 },
  ansNum: { fontFamily: F.display, fontSize: 56 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 12, borderRadius: R.md, borderLeftWidth: 6 },
  rowName: { flex: 1, fontWeight: '900', fontSize: 14 },
  rowNum: { fontFamily: F.display, fontSize: 24 },
  rowDiff: { width: 76, textAlign: 'right', fontSize: 12, fontWeight: '900', opacity: 0.8 },
  stamp: { width: 26, height: 26, borderRadius: 13, borderWidth: 2.5, borderColor: '#ff3b3b', color: '#ff3b3b', textAlign: 'center', lineHeight: 21, fontFamily: F.display, fontSize: 12, transform: [{ rotate: '-14deg' }] },
  rule: { alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, fontSize: 12, fontWeight: '900', overflow: 'hidden' },
  ruleBad: { backgroundColor: 'rgba(255,59,59,0.14)', color: T.dangerDeep },
  ruleGood: { backgroundColor: 'rgba(60,180,110,0.18)', color: '#2fbf6f' },
});
