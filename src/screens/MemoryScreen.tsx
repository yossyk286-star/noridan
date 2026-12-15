import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { useKeepAwake } from 'expo-keep-awake';
import { Tap } from '../components/Tap';
import { BigButton, penWho, DeckStack, Frame, GachaCard, OdaiCard, RuleBanner, RuleSheet, RulesSheet, ScoreBar, AcceptButton } from '../components/Stage';
import { IntroCard, LevelBox, ModeCard } from '../components/ModeParts';
import { HELP } from '../lib/help';
import { Skull } from '../components/Fx';
import GameMenu from '../components/GameMenu';
import { Decks, PERSONAL, makeCard, markColor, shuffle } from '../lib/game';
import { play } from '../lib/sound';
import { newStats, type Stats, type Why } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, alpha, colorOf, T, textOn, R } from '../theme';
import type { Card, GachaItem, Level, Member, Night, Rule, Segment } from '../types';
import { batsuCue } from '../lib/fx';

type Props = {
  members: Member[];
  level: Level;
  night: Night;
  onQuit: () => void;
  onSettings: () => void;
  onFinish: (pen: number[], turns: number, stats: Stats, words?: string[], scores?: number[]) => void;
};
type MCard = { id: number; ch: string; tpl?: string; yoru?: boolean; deep?: boolean; skull?: boolean; up: boolean; gone: boolean; owner: number | null };
type Phase = 'intro' | 'pick' | 'miss' | 'matchShow' | 'match' | 'skullShow' | 'skull' | 'fail' | 'over' | 'low' | 'end';
/** 人数で枚数を自動で調整（12・16・20枚） */
const pairsFor = (n: number) => (n <= 2 ? 5 : n >= 6 ? 9 : 7);
const SKULLS = 2;


const plain = (segs: Segment[]) => segs.map((x) => x.text).join('');

/** 神経衰弱：お題のマークが描かれたカードを揃えて、答えたら+1点。最後に点数が一番低い人が罰 */
export default function MemoryScreen({ members, level, night, onQuit, onSettings, onFinish }: Props) {
  useKeepAwake();
  const pal = STAGE[level];
  const n = members.length;
  const decks = useRef(new Decks()).current;
  decks.night = night;
  decks.level = level;
  const deal = (): MCard[] => {
    const pairs = decks.memoryPairs(level, night, members, pairsFor(n));
    const cs: MCard[] = [];
    pairs.forEach((p, id) => {
      for (let k = 0; k < 2; k++) cs.push({ id, ch: p.ch, tpl: p.tpl, yoru: p.yoru, deep: p.deep, up: false, gone: false, owner: null });
    });
    for (let k = 0; k < SKULLS; k++) cs.push({ id: -1 - k, ch: '', skull: true, up: false, gone: false, owner: null });
    return shuffle(cs);
  };
  const [cards, setCards] = useState<MCard[]>(deal);
  const pairCount = cards.filter((c) => !c.skull).length / 2;
  const [phase, setPhase] = useState<Phase>('intro');
  const [cur, setCur] = useState(0);
  const [open, setOpen] = useState<number[]>([]);
  const [score, setScore] = useState<number[]>(() => Array(n).fill(0));
  const [pen, setPen] = useState<number[]>(() => Array(n).fill(0));
  const [done, setDone] = useState(0);
  const [card, setCard] = useState<Card | null>(null);
  const [gacha, setGacha] = useState<GachaItem[]>([]);
  const [why, setWhy] = useState<Why>('mfail');
  const [rules, setRules] = useState<Rule[]>([]);
  const [rule, setRule] = useState<Rule | null>(null);
  const [ruleSheet, setRuleSheet] = useState<'pick' | GachaItem | null>(null);
  const stats = useRef<Stats>(newStats(n)).current;
  const [menu, setMenu] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);

  /** その人の次の番が終わるまで何ターンあるか */
  const untilNext = (i: number) => (((i - cur + n) % n) || n) + 1;
  const addRule = (r: Rule) => {
    const segments = r.segments.map((x) => (x.hl ? x : { ...x, text: x.text.replace(/次の(自分の)?番まで[、,]?/, '') }));
    setRules((rs) => [...rs.filter((x) => plain(x.segments) !== plain(segments)), { ...r, segments }].slice(-4));
  };
  const penaltyRule = (i: number, segs: Segment[]) => {
    if (PERSONAL.test(plain(segs))) addRule({ segments: [{ text: members[i].name, hl: true, who: i }, { text: 'の罰：' }, ...segs], left: untilNext(i), who: i });
  };
  const nextPlayer = () => {
    setRules((rs) => rs.map((r) => ({ ...r, left: r.left - 1 })).filter((r) => r.left > 0));
    setCur((c) => (c + 1) % n);
    setOpen([]);
    setPhase('pick');
  };
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const startGacha = (who: number[], w: Why, ph: Phase) => {
    const items = who.map((i) => ({ i, n: 1, ...decks.batsu(members, i) }));
    setGacha(items);
    setWhy(w);
    setPhase(ph);
    batsuCue(items, members);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  };
  const flip = (k: number) => {
    const c = cards[k];
    if (phase !== 'pick' || c.up || c.gone) return;
    const cs = cards.slice();
    cs[k] = { ...c, up: true };
    if (c.skull) {
      // ドクロ：まず札を1.4秒しっかり見せて（赤く光る）から罰ガチャへ。開いてた1枚目は罰ガチャに入る時に裏に戻す
      setCards(cs);
      setPhase('skullShow');
      play('boom');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      later(() => {
        const c2 = cs.slice();
        c2[k] = { ...c2[k], gone: true };
        open.forEach((x) => (c2[x] = { ...c2[x], up: false }));
        setCards(c2);
        setOpen([]);
        startGacha([cur], 'skull', 'skull');
      }, 1400);
      return;
    }
    const op = [...open, k];
    setCards(cs);
    setOpen(op);
    if (op.length < 2) {
      play('tick');
      return;
    }
    const [a, b] = op.map((x) => cs[x]);
    if (a.id === b.id) {
      setCard(makeCard(a.deep ? '深夜お題' : a.yoru ? '夜お題' : `アホお題・${LEVEL_LABEL[level]}`, a.tpl!, members, cur, { noNg: a.yoru, yoru: a.yoru }));
      setPhase('matchShow'); // 揃った2枚をちょっと見せてから、お題の画面へ
      later(() => setPhase('match'), 1000);
      play('pinpon');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      setPhase('miss');
      play('buzzer');
    }
  };
  const answer = (ok: boolean) => {
    const cs = cards.map((c, i) => (open.includes(i) ? { ...c, gone: true, owner: ok ? cur : -1 } : c));
    setCards(cs);
    const d = done + 1;
    setDone(d);
    setOpen([]);
    if (ok) {
      setScore((s) => s.map((v, i) => (i === cur ? v + 1 : v)));
      if (card?.tpl && PERSONAL.test(card.tpl)) addRule({ segments: card.segments, left: untilNext(cur), who: cur });
      setCard(null);
      setPhase(d >= pairCount ? 'over' : 'pick');
    } else startGacha([cur], 'mfail', 'fail');
  };
  const accept = () => {
    const lucky = gacha.every((x) => x.lucky);
    const np = pen.slice();
    gacha.forEach((x) => {
      if (x.lucky) { if (!x.practice) stats.lucky[x.i]++; }
      else {
        np[x.i] += x.n;
        stats.why[x.i][why] = (stats.why[x.i][why] ?? 0) + x.n;
        penaltyRule(x.i, x.segments);
      }
    });
    setPen(np);
    setGacha([]);
    if (phase === 'low') return setPhase('end');
    if (done >= pairCount) return setPhase('over');
    if (phase === 'skull' && lucky) return setPhase('pick'); // 天使なら続けてめくれる
    nextPlayer();
  };
  const lowest = () => {
    const m = Math.min(...score);
    return score.map((v, i) => (v === m ? i : -1)).filter((i) => i >= 0);
  };
  const finish = () => onFinish(pen, done, stats, undefined, score);
  const rulePenalty = (i: number): GachaItem => {
    const item: GachaItem = { i, n: 1, ...decks.batsu(members, i) };
    if (item.lucky) { if (!item.practice) stats.lucky[i]++; }
    else {
      setPen((p) => p.map((v, j) => (j === i ? v + 1 : v)));
      stats.why[i].rule = (stats.why[i].rule ?? 0) + 1;
      penaltyRule(i, item.segments);
    }
    play(item.lucky ? 'lucky' : 'pop');
    return item;
  };

  const fg = pal.fg;
  let body: React.ReactNode;
  let controls: React.ReactNode = null;
  if (phase === 'intro') {
    body = (
      <IntroCard pal={pal} mode="memory" tag={`${pairsFor(n)}ペア`}>
        <LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」`} note={night ? `${night === 'shinya' ? '深夜' : '夜'}モードのお題も出る${members.some((m) => m.ng) ? '（下ネタ・タッチNGの人がおるので今回は混ぜへん）' : ''}` : undefined} />
      </IntroCard>
    );
    controls = <BigButton onBack={onQuit} pal={pal} label={`${members[0].name}からスタート`} onPress={() => setPhase('pick')} />;
  } else if (phase === 'over' || phase === 'low' || phase === 'end') {
    const low = lowest();
    const rows = members.map((m, i) => ({ m, i, v: score[i] })).sort((a, b) => b.v - a.v);
    body = (
      <ModeCard pal={pal}>
        <Text style={[s.title, { color: pal.cardFg }]}>全部揃った！</Text>
        <View style={{ flex: 1, justifyContent: 'center', gap: 8 }}>
          {rows.map((r) => (
            <View key={r.i} style={[s.row, { borderLeftColor: colorOf(r.i), backgroundColor: alpha('#888888', 0.12) }]}>
              <Text style={[s.rowName, { color: low.includes(r.i) ? textOn(T.dangerBright, pal.cardFg) : pal.cardFg }]} numberOfLines={1}>{r.m.name}{low.includes(r.i) ? '　罰' : ''}</Text>
              <Text style={[s.rowV, { color: pal.cardFg }]}>{r.v}点</Text>
            </View>
          ))}
        </View>
        <Text style={[s.small, { color: pal.cardFg }]}>点数が一番低い人が罰</Text>
      </ModeCard>
    );
    controls = phase === 'end' ? <BigButton pal={pal} label="結果発表" onPress={finish} /> : <BigButton pal={pal} danger {...penWho(low.map((i) => members[i].name), '罰ガチャ')} onPress={() => startGacha(low, 'mlow', 'low')} />;
  } else {
    body = (
      <View style={s.grid}>
        {cards.map((c, k) => (
          <View key={k} style={[s.cell, { height: `${100 / Math.ceil(cards.length / 4)}%` }]}>
            {c.gone ? (
              c.owner != null && c.owner >= 0 ? (
                /* 案55 取ったカードは取った人の色・名前・マークで盤に残す */
                <View style={[s.mc, { backgroundColor: alpha(colorOf(c.owner), 0.82), gap: 2 }]}>
                  {!c.skull && <Text style={[s.ch, { color: '#141210', fontSize: 28, opacity: 0.85 }]}>{c.ch}</Text>}
                  <Text style={{ color: '#141210', fontSize: 13, fontWeight: '900', maxWidth: '94%' }} numberOfLines={1}>{members[c.owner].name}</Text>
                </View>
              ) : (
                <View style={[s.mc, s.gone, { borderColor: alpha('#f7f3ea', 0.15) }]} />
              )
            ) : c.up ? (
              <View style={[s.mc, { backgroundColor: c.skull ? '#1a0606' : c.yoru ? '#1c1328' : pal.cardBg, borderColor: c.skull ? '#e8202a' : c.yoru ? C.night : colorOf(cur), borderWidth: c.skull && phase === 'skullShow' ? 6 : 3 }, c.skull && phase === 'skullShow' && { transform: [{ scale: 1.1 }], zIndex: 2, shadowColor: '#e8202a', shadowOpacity: 0.9, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } }]}>
                {c.skull ? <View style={{ transform: [{ scale: 0.55 }] }}><Skull /></View> : <View style={[s.mk, { borderColor: markColor(c.ch), backgroundColor: alpha(markColor(c.ch), 0.12) }]}><Text style={[s.ch, { color: c.yoru ? alpha('#ffffff', 0.92) : markColor(c.ch) }]}>{c.ch}</Text></View>}
              </View>
            ) : (
              <Tap onPress={() => flip(k)} disabled={phase !== 'pick'} style={({ pressed }) => [s.mc, s.down, { backgroundColor: pal.cardEdge, transform: [{ translateY: pressed ? 3 : 0 }] }]}>
                <Text style={s.q}>?</Text>
              </Tap>
            )}
          </View>
        ))}
      </View>
    );
    controls =
      phase === 'miss' ? (
        <BigButton
          pal={pal}
          label={`覚えた、${members[(cur + 1) % n].name}の番`}
          onPress={() => {
            setCards((cs) => cs.map((c) => (c.gone ? c : { ...c, up: false })));
            nextPlayer();
          }}
        />
      ) : (
        <Text style={[s.foot, { color: pal.muted }]}>{done} / {pairCount} ペア揃った</Text>
      );
  }

  const sheet = phase === 'match' || phase === 'fail' || phase === 'skull' || phase === 'low';
  const lucky = gacha.every((x) => x.lucky);
  return (
    <View style={{ flex: 1, backgroundColor: pal.bg }}>
      <View style={[s.wrap, flipped && { transform: [{ rotate: '180deg' }] }]}>
        <ScoreBar onEnd={finish} pal={pal} members={members} pen={pen} rev={Array(n).fill(false)} doer={phase === 'intro' ? -1 : cur} onMenu={() => setMenu(true)} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
        <RuleBanner pal={pal} members={members} rules={rules} onViolate={(r) => { setRule(r); setRuleSheet('pick'); }} />
        {phase !== 'intro' && (
          <View style={{ gap: 8 }}>
            <View style={s.info}>
              <Text style={[s.who, { color: fg }]} numberOfLines={1}>
                <Text style={{ color: colorOf(cur) }}>● </Text>
                {members[cur].name}
                <Text style={s.whoSub}> の番</Text>
              </Text>
              <Text style={[s.hint, { color: pal.muted }]}>{phase === 'pick' ? (open.length ? 'もう1枚めくれ' : '2枚めくれ') : phase === 'miss' ? 'ハズレ…場所を覚えとけ' : ''}</Text>
            </View>
            <View style={s.scores}>
              {members.map((m, i) => (
                <View key={i} style={[s.sc, { backgroundColor: pal.chip, borderColor: i === cur ? colorOf(i) : 'transparent' }]}>
                  <View style={[s.scDot, { backgroundColor: colorOf(i) }]} />
                  <Text style={[s.scText, { color: fg }]}>{m.name}</Text>
                  <Text style={[s.scV, { color: fg }]}>{score[i]}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
        <View style={{ flex: 1 }}>{body}</View>
        {controls}
      </View>
      <Frame color={phase === 'intro' ? C.muted : colorOf(cur)} />
      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => {}}>
        <View style={s.sheetBack}>
          <View style={[s.sheet, { backgroundColor: pal.bg, borderColor: colorOf(cur) }, flipped && { transform: [{ rotate: '180deg' }] }]}>
            {phase === 'match' && card ? (
              <>
                <DeckStack pal={pal} minHeight={230}>
                  <OdaiCard pal={pal} card={card} small who={{ name: members[cur].name, color: colorOf(cur), label: 'の番' }} />
                </DeckStack>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <View style={{ flex: 1 }}><BigButton pal={pal} danger label="答えられへん" onPress={() => answer(false)} /></View>
                  <View style={{ flex: 1 }}><BigButton pal={pal} label="答えた！+1点" onPress={() => answer(true)} /></View>
                </View>
              </>
            ) : gacha.length ? (
              <>
                {phase === 'skull' && <Text style={[s.skullHead, { color: '#ff3b3b' }]}>ドクロをめくった！</Text>}
                <DeckStack pal={pal} minHeight={230}>
                  <GachaCard pal={pal} members={members} items={gacha} />
                </DeckStack>
                <AcceptButton
                  pal={pal}
                  lucky={lucky}
                  n={gacha.length}
                  next={`${phase === 'low' ? '結果発表へ' : phase === 'skull' && lucky ? '続けてめくる' : done >= pairCount ? '点数発表へ' : `${members[(cur + 1) % n].name}の番へ`}`}
                  onPress={accept}
                />
              </>
            ) : null}
          </View>
        </View>
      </Modal>
      <RuleSheet members={members} rule={rule} state={ruleSheet} onPick={(i) => setRuleSheet(rulePenalty(i))} onClose={() => setRuleSheet(null)} />
      <RulesSheet visible={rulesOpen} custom={HELP.memory.rules} onClose={() => setRulesOpen(false)} />
      <GameMenu
        visible={menu}
        meta={`神経衰弱・${LEVEL_LABEL[level]}・${done}ペア`}
        rulesSub="このモードの遊び方"
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        onRules={() => setRulesOpen(true)}
        onEnd={finish}
        onSettings={onSettings}
        onQuit={onQuit}
        onClose={() => setMenu(false)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 16, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  title: { fontFamily: F.display, fontSize: 24 },
  how: { fontSize: 17, fontWeight: '700', lineHeight: 24 },
  small: { fontSize: 13, fontWeight: '700', opacity: 0.7, lineHeight: 18 },
  lvBox: { borderRadius: R.md, paddingVertical: 12, paddingHorizontal: 16, gap: 2 },
  lvText: { fontSize: 15, fontWeight: '900' },
  info: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  who: { fontFamily: F.display, fontSize: 24, flexShrink: 1 },
  whoSub: { fontFamily: undefined, fontSize: 13, fontWeight: '900' },
  hint: { fontSize: 15, fontWeight: '900' },
  scores: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sc: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5 },
  scDot: { width: 9, height: 9, borderRadius: 5 },
  scText: { fontSize: 13, fontWeight: '900' },
  scV: { fontFamily: F.display, fontSize: 15 },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'stretch' },
  cell: { width: '25%', padding: 4 },
  mc: { flex: 1, borderRadius: R.lg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  down: { borderWidth: 3, borderColor: 'rgba(0,0,0,0.18)' },
  q: { fontFamily: F.display, fontSize: 24, color: 'rgba(0,0,0,0.35)' },
  ch: { fontFamily: F.display, fontSize: 30, lineHeight: 40 },
  mk: { width: '72%', aspectRatio: 1, maxHeight: '80%', borderRadius: 999, borderWidth: 3, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] },
  gone: { borderWidth: 1.5, borderStyle: 'dashed' },
  ownerDot: { width: 14, height: 14, borderRadius: 7, opacity: 0.7 },
  foot: { textAlign: 'center', fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 16, borderRadius: R.lg, borderLeftWidth: 6 },
  rowName: { fontWeight: '900', fontSize: 17, flexShrink: 1 },
  rowV: { fontFamily: F.display, fontSize: 24 },
  sheetBack: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 36, gap: 12, borderWidth: 4, borderBottomWidth: 0, width: '100%', maxWidth: 560, alignSelf: 'center' },
  skullHead: { fontFamily: F.display, fontSize: 24, textAlign: 'center' },
});
