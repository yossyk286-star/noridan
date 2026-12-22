import { useEffect, useRef, useState } from 'react';
import { tenAdd } from '../lib/tonight';
import type React from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { Tap } from '../components/Tap';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, penWho, Frame, GachaCard, RulesSheet, ScoreBar, DeckStack, AcceptButton } from '../components/Stage';
import { HandWho, IntroCard, Lead, LevelBox, ModeCard, NameTiles, Note, Outline, Prog } from '../components/ModeParts';
import { HELP } from '../lib/help';
import { useHold } from '../components/Reveal';
import GameMenu from '../components/GameMenu';
import { Decks } from '../lib/game';
import { play } from '../lib/sound';
import { usePrefs } from '../lib/prefs';
import { speak } from '../lib/speech';
import { useVoteCount } from '../lib/useVoteCount';
import { newStats, type Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, alpha, colorOf, neonPal, T, textOn, R } from '../theme';
import type { GachaItem, Level, Member, Night } from '../types';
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
type Phase = 'intro' | 'q' | 'hand' | 'vote' | 'done' | 'count' | 'reveal' | 'batsu';
type Round = { q: string; good: boolean; night: 'yoru' | 'shinya' | false; cands: number[]; order: number[]; votes: (number | null)[]; no: number; /** 改善05 決選投票中 */ runoff?: boolean; /** 決選投票もまた同票→くじで選んだ人 */ lot?: number };


/** ぶっちゃけ投票：「この中で一番○○なのは？」に全員がこっそり投票。一番票を集めた人が罰 */
export default function VoteScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const decks = useRef(new Decks()).current;
  decks.night = night;
  decks.level = level;
  const { voice } = usePrefs();
  const newRound = (no: number): Round => {
    const v = decks.vote(level, night, members);
    const s0 = (no - 1) % n;
    return { ...v, no, order: members.map((_, k) => (s0 + k) % n), votes: Array(n).fill(null) };
  };
  const [round, setRound] = useState<Round>(() => newRound(1));
  const [phase, setPhase] = useState<Phase>(skipIntro ? 'q' : 'intro');
  const [k, setK] = useState(0);
  const [pen, setPen] = useState<number[]>(() => Array(n).fill(0));
  const [done, setDone] = useState(0); // 結果まで行った問題の数
  const [gacha, setGacha] = useState<GachaItem[]>([]);
  const stats = useRef<Stats>(newStats(n)).current;
  const [menu, setMenu] = useState(false);
  const [rules, setRules] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const H = useHold();

  useEffect(() => {
    if (phase === 'q' && voice) speak(round.q);
  }, [round, phase]);

  const counts = Array(n).fill(0) as number[];
  round.votes.forEach((t) => t != null && counts[t]++);
  const max = Math.max(...counts);
  const cv = round.cands.map((i) => counts[i]);
  const goal = round.good ? Math.min(...cv) : Math.max(...cv);
  // 2人版「どっちが？」：自分も選べる。2人が同じ人を選んだら罰（褒める系は選ばれへんかった方）、割れたらセーフ
  const duo = n === 2;
  const same = duo && round.votes[0] != null && round.votes[0] === round.votes[1];
  const rawTop = duo ? (same ? [round.good ? 1 - (round.votes[0] as number) : (round.votes[0] as number)] : []) : round.cands.filter((i) => counts[i] === goal);
  // 改善05 同票 → 同票の人だけで決選投票。決選投票もまた同票ならくじで1人
  const tie = !duo && !round.runoff && rawTop.length >= 2;
  const top = round.lot != null ? [round.lot] : tie ? [] : rawTop;
  const tally = useVoteCount(counts, phase === 'reveal');
  // 天丼：一番票が多かった人を、その夜だけ覚える（夜・深夜の質問と2人の時は覚えへん）
  useEffect(() => {
    if (phase !== 'reveal' || duo || round.night || round.runoff) return;
    const most = round.cands.filter((i) => counts[i] === max);
    if (most.length === 1 && max > 0) tenAdd({ t: 'vote', key: round.q, q: round.q.replace(/^この中で/, '').replace(/[？?]$/, ''), who: members[most[0]].name, good: round.good });
  }, [phase, round.no]);
  const ruleTag = (
    <Text style={[s.rule, round.good ? s.ruleGood : s.ruleBad]}>
      {duo
        ? phase === 'reveal'
          ? top.length ? (round.good ? '2人とも同じ人を選んだので、選ばれへんかった方が罰' : '2人とも同じ人を選んだので、その人が罰') : '意見が割れた！2人ともセーフ'
          : `2人が同じ人を選んだら、${round.good ? '選ばれへんかった方' : 'その人'}が罰。割れたらセーフ`
        : phase === 'reveal' && tie ? `同票！${rawTop.map((i) => members[i].name).join('・')}が${counts[rawTop[0]]}票ずつ。この${rawTop.length}人だけで、もう1回投票（また同票ならくじで1人）`
        : phase === 'reveal' && round.lot != null ? `決選投票もまた同票！くじで${members[round.lot].name}が罰`
        : `${round.runoff ? '決選投票：' : ''}${round.good ? '褒める系：票が一番少ない人が罰' : 'イジる系：票が一番多い人が罰'}`}
    </Text>
  );
  const voter = round.order[k];

  const nextRound = (skip = false) => {
    setRound(newRound(skip ? round.no : round.no + 1));
    setK(0);
    setGacha([]);
    setPhase('q');
  };
  const vote = (i: number) => {
    const votes = round.votes.slice();
    votes[voter] = i;
    setRound({ ...round, votes });
    play('tick');
    Haptics.selectionAsync().catch(() => {});
    if (k + 1 < n) {
      setK(k + 1);
      setPhase('hand');
    } else setPhase('done');
  };
  // 案52 開票は1票ずつ：名前の札が1枚ずつめくれて、下に途中の票数。最後の1票で決定（タップで飛ばせる）
  const [cnt, setCnt] = useState<{ list: number[]; k: number }>({ list: [], k: 0 });
  const cntT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endCount = () => {
    if (cntT.current) clearTimeout(cntT.current);
    if (round.runoff) {
      if (rawTop.length >= 2) setRound({ ...round, lot: rawTop[Math.floor(Math.random() * rawTop.length)] });
    } else {
      counts.forEach((v, i) => (stats.votes![i] += v)); // 決選投票の票は数えへん
      setDone((d) => d + 1);
    }
    setPhase('reveal');
  };
  const runoff = () => {
    setRound({ ...round, runoff: true, cands: rawTop, votes: Array(n).fill(null) });
    setK(0);
    setPhase('hand');
  };
  const reveal = () => {
    const list = round.votes.filter((t): t is number => t != null).sort(() => Math.random() - 0.5);
    setCnt({ list, k: 0 });
    setPhase('count');
    play('drumroll');
    const step = (k: number) => {
      cntT.current = setTimeout(() => {
        setCnt({ list, k: k + 1 });
        const last = k + 1 >= list.length;
        play(last ? 'jan' : 'flip');
        Haptics.impactAsync(last ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        if (last) cntT.current = setTimeout(endCount, 1300);
        else step(k + 1);
      }, k === 0 ? 700 : list.length > 6 ? 650 : 900);
    };
    step(0);
  };
  useEffect(() => () => { if (cntT.current) clearTimeout(cntT.current); }, []);
  const doGacha = () => {
    const items = top.map((i) => ({ i, n: 1, ...decks.batsu(members, i) }));
    setGacha(items);
    setPhase('batsu');
    batsuCue(items, members);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  };
  const accept = () => {
    const np = pen.slice();
    gacha.forEach((x) => {
      if (x.lucky) { if (!x.practice) stats.lucky[x.i]++; }
      else {
        np[x.i] += x.n;
        stats.why[x.i].vote = (stats.why[x.i].vote || 0) + x.n;
      }
    });
    setPen(np);
    nextRound();
  };
  const finish = () => onFinish(pen, done, stats);

  const pal = round.night && phase !== 'batsu' ? neonPal(round.night === 'shinya' ? C.deep : C.night) : STAGE[level];
  const fg = pal.cardFg;
  const frame = phase === 'hand' || phase === 'vote' ? colorOf(voter) : C.muted;
  const head = (
    <View style={s.head}>
      <Text style={[s.no, { color: fg }]}>第{round.no}問</Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        {!!round.night && <Text style={[s.kind, { color: fg }]}>{round.night === 'shinya' ? '深夜' : '夜'}の質問</Text>}
        <Text style={[s.tag, { color: fg, borderColor: alpha('#888888', 0.5) }]}>投票</Text>
      </View>
    </View>
  );

  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="vote" tag={`${n}人`}>
          <LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」`} note={night ? `${night === 'shinya' ? '深夜' : '夜'}モードの質問も出る` : undefined} />
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="1問目へ" onPress={() => setPhase('q')} />;
      break;
    case 'q':
      card = (
        <ModeCard pal={pal}>
          {head}
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <Text style={[s.qBig, { color: fg }]} adjustsFontSizeToFit>{round.q}</Text>
          </View>
          {ruleTag}
          <Text style={[s.small, { color: fg }]}>{duo ? '自分も選べる。' : '自分以外の誰かに、'}こっそり1票{round.night ? '（下ネタ・タッチNGの人は候補に出えへん）' : ''}</Text>
        </ModeCard>
      );
      controls = (
        <View style={{ gap: 8 }}>
          <BigButton pal={pal} label="投票スタート" onPress={() => setPhase('hand')} />
          <Outline label="この質問はパス" fg={pal.fg} onPress={() => nextRound(true)} style={{ flex: 0 }} />
        </View>
      );
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${round.runoff ? '決選投票' : '投票'} ${k + 1} / ${n}`}</Prog>
          <HandWho members={members} i={voter} sub="の番" fg={fg} />
          <Note fg={fg}>{`スマホを${members[voter].name}に渡して。\nほかの人は画面を見たらアカン`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[voter].name}です。投票する`} onPress={() => setPhase('vote')} />;
      break;
    case 'vote':
      card = (
        <ModeCard pal={pal}>
          <Text style={[s.voter, { color: fg }]}>{members[voter].name}<Text style={s.voterSub}> の投票</Text></Text>
          {round.runoff ? <Text style={[s.rule, s.ruleBad]}>{`決選投票：同票やった${round.cands.length}人だけ`}</Text> : null}
          <Text style={[s.qVote, { color: fg }]}>{round.q}</Text>
          <View style={{ flex: 1 }} />
          <NameTiles members={members} list={round.cands.filter((i) => duo || i !== voter)} fg={fg} cols={2} fill={round.cands.length <= 6} onPress={vote} />
        </ModeCard>
      );
      controls = <Text style={[s.hint, { color: pal.muted }]}>押したらすぐ次の人へ。誰に入れたかは出えへん</Text>;
      break;
    case 'done':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{round.q}</Prog>
          <Lead fg={fg}>全員投票した！</Lead>
          <Note fg={fg}>スマホをみんなが見える所に置いて</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="結果発表" onPress={reveal} />;
      break;
    case 'count': {
      const k = Math.min(cnt.k, cnt.list.length), t = Array(n).fill(0) as number[];
      cnt.list.slice(0, k).forEach((x) => t[x]++);
      const cur = k ? cnt.list[k - 1] : -1;
      card = (
        <Tap onPress={endCount} style={{ flex: 1 }}>
          <ModeCard pal={pal} center>
            <Text style={[s.qSmall, { color: fg, fontSize: 14, lineHeight: 22, textAlign: 'center', opacity: 0.75 }]}>{round.q}</Text>
            <Text style={[s.cntNo, { color: fg }]}>{k ? `${k}票目${k === cnt.list.length ? '…決定！' : ''}` : '開票…'}</Text>
            <View style={{ minHeight: 130, justifyContent: 'center' }}>
              {cur >= 0
                ? <View key={k} style={[s.cntName, { backgroundColor: colorOf(cur) }]}><Text style={s.cntNameText} numberOfLines={1} adjustsFontSizeToFit>{members[cur].name}</Text></View>
                : <Text style={[s.cntBlank, { color: fg }]}>？</Text>}
            </View>
            <View style={s.chips}>
              {round.cands.map((i) => (
                <Text key={i} style={[s.chip, { color: fg }, t[i] > 0 && { backgroundColor: colorOf(i), color: '#111214', opacity: 1 }]}>{`${members[i].name}${t[i] ? ` ${t[i]}` : ''}`}</Text>
              ))}
            </View>
            <Note fg={fg}>タップで飛ばす</Note>
          </ModeCard>
        </Tap>
      );
      controls = <Text style={[s.hint, { color: pal.muted }]}>1票ずつ開けてる…</Text>;
      break;
    }
    case 'reveal': {
      const rows = round.cands.map((i) => ({ i, v: counts[i] })).sort((a, b) => b.v - a.v);
      card = (
        <ModeCard pal={pal}>
          {head}
          <Text style={[s.qSmall, { color: fg }]}>{round.q}</Text>
          {ruleTag}
          <View style={{ flex: 1 }} />
          <View style={{ gap: 8 }}>
            {rows.map((r, j) => (
              <Bar key={r.i} name={members[r.i].name} color={colorOf(r.i)} v={tally.shown[r.i] ?? 0} max={max} top={tally.done && top.includes(r.i)} fg={fg} delay={0} />
            ))}
          </View>
        </ModeCard>
      );
      controls = tie ? <BigButton pal={pal} label="決選投票へ" onPress={runoff} /> : top.length ? <BigButton pal={pal} danger {...penWho(top.map((i) => members[i].name), '罰ガチャ')} onPress={doGacha} /> : <BigButton pal={pal} label="次の質問" onPress={() => nextRound()} />;
      break;
    }
    case 'batsu':
      card = (
        <DeckStack pal={pal} minHeight={0}>
          <GachaCard pal={pal} members={members} items={gacha} />
        </DeckStack>
      );
      controls = <AcceptButton pal={pal} lucky={!!(gacha.every((x) => x.lucky))} n={gacha.length} next={`次の質問`} onPress={accept} />;
      break;
  }

  // ため（ドラムロール）の間は結果を出さへん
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
      <RulesSheet visible={rules} custom={HELP.vote.rules} onClose={() => setRules(false)} />
      <GameMenu
        visible={menu}
        meta={`ぶっちゃけ投票・${LEVEL_LABEL[level]}・${done}問`}
        rulesSub="このモードの遊び方"
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        onRules={() => setRules(true)}
        onEnd={finish}
        onSettings={onSettings}
        onQuit={onQuit}
        onClose={() => setMenu(false)}
      />
    </View>
  );
}

/** 票数のバー（下の人から順に伸びる） */
function Bar({ name, color, v, max, top, fg, delay }: { name: string; color: string; v: number; max: number; top: boolean; fg: string; delay: number }) {
  const w = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(w, { toValue: max ? v / max : 0, duration: 250, delay, easing: Easing.out(Easing.back(1.4)), useNativeDriver: false }).start();
    if (v > 0) {
      pop.setValue(1);
      Animated.spring(pop, { toValue: 0, friction: 4, tension: 160, useNativeDriver: false }).start();
    }
  }, [v]);
  return (
    <View style={s.barRow}>
      <Text style={[s.barName, { color: top ? textOn(T.dangerBright, fg) : fg }]} numberOfLines={1}>{name}</Text>
      <View style={[s.barTrack, { backgroundColor: alpha('#888888', 0.18) }]}>
        <Animated.View style={[s.barFill, { backgroundColor: color, width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
      </View>
      <Animated.Text style={[s.barV, { color: fg, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.8] }) }] }]}>{v}</Animated.Text>
      {top && <Text style={s.stamp}>罰</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 16, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  no: { fontFamily: F.display, fontSize: 24 },
  kind: { fontSize: 12, fontWeight: '900', opacity: 0.8 },
  tag: { fontSize: 12, fontWeight: '900', borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  qBig: { fontFamily: F.display, fontSize: 40, lineHeight: 50 },
  qSmall: { fontFamily: F.display, fontSize: 20, lineHeight: 30 },
  qVote: { fontFamily: F.display, fontSize: 24, lineHeight: 38 },
  cntNo: { fontSize: 16, fontWeight: '900' },
  cntName: { paddingVertical: 16, paddingHorizontal: 24, borderRadius: 16, borderWidth: 3, borderColor: '#111214', borderBottomWidth: 7, transform: [{ rotate: '-3deg' }], maxWidth: '92%' },
  cntNameText: { fontFamily: F.display, fontSize: 40, lineHeight: 58, color: '#111214', textAlign: 'center' },
  cntBlank: { fontFamily: F.display, fontSize: 40, opacity: 0.4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  chip: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 999, overflow: 'hidden', fontSize: 12, fontWeight: '900', opacity: 0.7, backgroundColor: 'rgba(136,136,136,0.15)' },
  small: { fontSize: 12, fontWeight: '700', opacity: 0.65, lineHeight: 18 },
  voter: { fontFamily: F.display, fontSize: 24 },
  voterSub: { fontFamily: undefined, fontSize: 12, fontWeight: '900' },
  rule: { alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, fontSize: 12, fontWeight: '900', overflow: 'hidden' },
  ruleBad: { backgroundColor: 'rgba(255,59,59,0.14)', color: T.dangerDeep },
  ruleGood: { backgroundColor: 'rgba(60,180,110,0.18)', color: '#2fbf6f' },
  hint: { textAlign: 'center', fontSize: 12, fontWeight: '700' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  barName: { width: 96, fontWeight: '900', fontSize: 14 },
  barTrack: { flex: 1, height: 18, borderRadius: 9, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: R.sm },
  barV: { width: 28, textAlign: 'right', fontFamily: F.display, fontSize: 24 },
  stamp: { position: 'absolute', right: 40, width: 30, height: 30, borderRadius: 15, borderWidth: 2.5, borderColor: '#ff3b3b', color: '#ff3b3b', textAlign: 'center', lineHeight: 25, fontFamily: F.display, fontSize: 14, transform: [{ rotate: '-14deg' }] },
});
