import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Haptics } from '../lib/vibe';
import { useKeepAwake } from 'expo-keep-awake';
import type { Stats } from '../lib/titles';
import { BombBanner, CardFoot, OshiBox, PracticeBar, TALK_RE, Coach, Controls, markOut, nowText, RuleSheet, RulesSheet, SwipeCard, canVerdict, DeckStack, Frame, GachaCard, OdaiCard, RuleBanner, ScoreBar, BigButton } from '../components/Stage';
import GameMenu from '../components/GameMenu';
import { DealIn, IntroCard, LevelBox } from '../components/ModeParts';
import { FaceDeal } from '../components/Live';
import { liveNow } from '../lib/live';
import { usePrefs } from '../lib/prefs';
import { HELP } from '../lib/help';
import { Flash } from '../components/Fx';
import { CHANCE, Decks, PLAYOPT, initialOf, isSituational, oshiOn, oshiQs } from '../lib/game';
import { load } from '../lib/storage';
import { Tap } from '../components/Tap';
import { Text } from '../components/JaText';
import { Switch } from '../components/Motion';
import { useTurnFlow } from '../lib/useTurnFlow';
import { useStageCues } from '../lib/useStageCues';
import { LEVEL_LABEL, STAGE, colorOf, C, NEON_BG, neonPal } from '../theme';
import type { Night, Level, Member, Rule, GachaItem } from '../types';

type Props = {
  members: Member[];
  level: Level;
  night: Night;
  onQuit: () => void;
  onSettings: () => void;
  /** 画面の外側（ノッチ部分）の色を合わせる */
  onBg?: (bg: string | null) => void;
  onFinish: (pen: number[], turns: number, stats: Stats) => void;
  /** 「もう1回」の時は始める前の説明を出さへん */
  skipIntro?: boolean;
};

export default function OdaiScreen({ members, level, night, onQuit, onSettings, onBg, onFinish, skipIntro }: Props) {
  useKeepAwake(); // ゲーム中は画面を消さない
  const basePal = STAGE[level];
  const decks = useRef(new Decks()).current;
  decks.night = night; // 夜・深夜は罰ガチャも過激に
  decks.level = level;
  const [cur, setCur] = useState(0);
  const [turn, setTurn] = useState(1);
  /** 「違反者に罰」を押したルール */
  const [rule, setRule] = useState<Rule | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [menu, setMenu] = useState(false);
  const [rules, setRules] = useState(false);
  const [intro, setIntro] = useState(!skipIntro);
  const prefs = usePrefs();
  /** 番の交代：札が飛んで、次の人の名前つき札が来る（ターンごとに数字が変わる。0=出さへん） */
  const [deal, setDeal] = useState(0);
  /** 名前が出てる間は、渡す人の押しまちがいを防ぐ */
  const [dealing, setDealing] = useState(false);
  /** いま出てる札（次の札が来る時に、これを左へ飛ばす） */
  const shown = useRef<React.ReactNode>(null);
  const prevCard = useRef<React.ReactNode>(null);
  /** 伏せて出す：伏せる → 起こす → お題 */
  const [face, setFace] = useState<'down' | 'up' | null>(null);
  /** 案06 最初の1周は練習（初めて遊ぶ時だけ最初からオン。遊んだ回数はゲームを始めた時に1足されてるので1以下＝初めて） */
  const [practice, setPractice] = useState(false);
  useEffect(() => {
    if (skipIntro || !PLAYOPT.practice || members.length < 2) return;
    load<Record<string, number>>('nd_plays', {}).then((v) => setPractice(!((v && typeof v === 'object' ? v.odai ?? 0 : 0) > 1)));
  }, []);
  /** ルール違反のシート（誰を選ぶか → 罰ガチャの結果） */
  const [ruleSheet, setRuleSheet] = useState<'pick' | GachaItem | null>(null);

  /** ターン開始：たまに割り込み、たまにダブルアップ */
  const startTurn = (who: number, t: number) => {
    flow.st.cur = who;
    const fd = liveNow().faceDeal;
    const on = prefs.handoff !== false && members.length >= 2 && !fd;
    setDeal(on ? t : 0);
    setDealing(on);
    setFace(fd ? 'down' : null);
    if (t > 2 && flow.st.practice <= 0 && decks.allowExtras(members) && Math.random() < CHANCE.event) {
      const ev = decks.event(members, who);
      if (ev.rule) flow.addRule(ev.rule);
      flow.show(ev.card, who);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    } else {
      flow.present(decks.odai(level, members, who, night), who, t > 1);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  };

  const flow = useTurnFlow(
    members,
    decks,
    () => {
      const nc = (cur + 1) % members.length;
      prevCard.current = shown.current;
      flow.tickRules(nc);
      setCur(nc);
      setTurn(turn + 1);
      startTurn(nc, turn + 1);
    },
    {
      get: () => ({ cur, turn }),
      set: (v: { cur: number; turn: number }) => {
        setCur(v.cur);
        setTurn(v.turn);
        setDeal(0);
        setDealing(false);
        prevCard.current = null;
        setFace(null);
      },
    },
  );
  const undo = flow.canUndo() ? flow.undo : undefined;

  useEffect(() => {
    if (!intro) {
      flow.st.practice = practice ? members.length : 0;
      startTurn(0, 1);
    }
  }, [intro]);

  const flash = useStageCues(flow);

  const { st } = flow;
  // 誰の番か（札の上に1行で出す）
  const who = {
    name: members[st.doer].name,
    color: colorOf(st.doer),
    label: st.card.bomb ? 'が仕掛け人' : st.card.passed ? 'に回ってきた' : st.doer !== cur ? 'に押し付けられた' : 'の番',
  };
  // 夜お題の間だけ照明が落ちてネオン看板に
  const neon = !!st.card.yoru && st.phase !== 'batsu';
  const pal = neon ? neonPal(st.card.kind.includes('深夜') ? C.deep : C.night) : basePal;
  useEffect(() => onBg?.(neon ? NEON_BG : null), [neon]);
  const playing = st.phase === 'play' && !st.double;
  const { nowLine, think } = usePrefs();
  const art = st.phase === 'bombSet' || st.phase === 'bombPeek' ? 'bomb' : st.phase === 'offer' ? 'coin' : undefined;
  // 始める前の説明（「もう1回」の時は出さへん）
  if (intro)
    return (
      <View style={{ flex: 1, backgroundColor: basePal.bg }}>
        <View style={s.wrap}>
          <ScoreBar onEnd={() => onFinish(flow.finalPen(), turn, flow.st.stats)} pal={basePal} members={members} pen={Array(members.length).fill(0)} rev={Array(members.length).fill(false)} doer={-1} onMenu={() => setMenu(true)} />
          <View style={{ flex: 1 }}>
            <IntroCard pal={basePal} mode="odai" tag={`${members.length}人`}>
              <LevelBox pal={basePal} text={`地獄度は「${LEVEL_LABEL[level]}」`} note={night ? `${night === 'shinya' ? '深夜' : '夜'}モードのお題も出る` : undefined} />
              {members.length >= 2 && (
                <>
                  <Tap onPress={() => setPractice((p) => !p)} accessibilityRole="switch" accessibilityState={{ checked: practice }} style={[s.prac, !practice && s.pracOff]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[s.pracH, { color: basePal.cardFg }]}>最初の1周は練習</Text>
                      <Text style={[s.pracS, { color: basePal.cardFg }]}>罰なしで1周回して、やり方を覚える</Text>
                    </View>
                    <Switch on={practice} color="#3fbf2f" />
                  </Tap>
                  <Text style={[s.pracNote, { color: basePal.cardFg }]}>初めて遊ぶゲームの時だけ、最初からオン</Text>
                </>
              )}
            </IntroCard>
          </View>
          <BigButton onBack={onQuit} pal={basePal} label={`${members[0].name}からスタート`} onPress={() => setIntro(false)} />
        </View>
        <Frame color={C.muted} />
        <GameMenu visible={menu} meta={'アホお題・' + LEVEL_LABEL[level]} rulesSub="アホお題の遊び方" flipped={false} onFlip={() => {}} onRules={() => setRules(true)} onEnd={onQuit} onSettings={onSettings} onQuit={onQuit} onClose={() => setMenu(false)} />
        <RulesSheet visible={rules} night={!!night} custom={HELP.odai.rules} onClose={() => setRules(false)} />
      </View>
    );


  // 伏せて出す：伏せたスマホを起こしたらお題が出る（ボタンでも出せる）
  if (face && st.phase === 'play')
    return (
      <View style={{ flex: 1, backgroundColor: basePal.bg }}>
        <View style={s.wrap}>
          <FaceDeal name={members[cur].name} color={colorOf(cur)} turn={turn} fg={basePal.cardFg} cardBg={basePal.cardBg} edge={basePal.cardEdge} face={face} onFace={setFace} onGo={() => setFace(null)} />
          <BigButton pal={basePal} label="ボタンで出す" onPress={() => setFace(null)} />
        </View>
        <Frame color={colorOf(cur)} />
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: pal.bg }}>
      {/* 1画面に固定（スクロールしない） */}
      <View style={[s.wrap, flipped && s.flipped]}>
        <ScoreBar onEnd={() => onFinish(flow.finalPen(), turn, flow.st.stats)} pal={pal} members={members} pen={st.pen} rev={st.rev} doer={st.doer} onMenu={() => setMenu(true)} flipped={flipped} onFlip={() => setFlipped((f) => !f)} onUndo={canVerdict(flow) ? undefined : undo} />
        {!st.phase.startsWith('bomb') && <BombBanner pal={pal} members={members} bomb={st.bomb} />}
        {/* ルールが出た札そのものを見てる間は、上の枠は出さへん（同じ文が2回並ぶので） */}
        <RuleBanner pal={pal} members={members} rules={st.rules} hideCard={st.phase === 'play' ? st.card : null} onViolate={(r) => { setRule(r); setRuleSheet('pick'); }} />
        {st.phase === 'play' && <PracticeBar left={st.practice} />}
        <DeckStack pal={pal} minHeight={0}>
          {st.phase === 'batsu' ? (
            <GachaCard pal={pal} members={members} items={st.gacha} />
          ) : (
            <DealIn k={deal} name={members[cur].name} initial={initialOf(members, cur)} color={colorOf(cur)} ghost={deal > 1 ? prevCard.current : null} onDone={() => setDealing(false)}>
              <SwipeCard enabled={canVerdict(flow) && !dealing} flipped={flipped} onSwipe={(d) => { if (d < 0) markOut(members[st.doer].name); d > 0 ? flow.clear() : flow.fail(); }}>
                {(shown.current = (
                  <OdaiCard
                    pal={pal}
                    card={st.card}
                    no={st.cards + 1}
                    doubled={st.double && st.phase === 'play'}
                    art={art}
                    underline={level === 'jigoku'}
                    who={who}
                    edge={st.phase === 'play' ? colorOf(st.doer) : undefined}
                    now={playing && nowLine ? nowText(st.card, members[st.doer].name) : null}
                    foot={playing ? <>{oshiOn(members) && !prefs.dual && oshiQs(st.card) ? <OshiBox key={st.card.tpl} qs={oshiQs(st.card)!} fg={pal.cardFg} bg={pal.cardBg} edge={colorOf(st.doer)} doer={members[st.doer].name} /> : null}<CardFoot cardKey={st.card} sec={think ?? 0} talk={TALK_RE.test(st.card.tpl ?? '')} fg={pal.cardFg} edge={colorOf(st.doer)} onNotMe={st.card.solo && !st.card.passed && isSituational(st.card.tpl) ? flow.notMe : undefined} /></> : null}
                  />
                ))}
              </SwipeCard>
            </DealIn>
          )}
        </DeckStack>
        <Coach flow={flow} />
        <View pointerEvents={dealing ? 'none' : 'auto'}>
          <Controls pal={pal} members={members} flow={flow} nextLabel={`${members[(cur + 1) % members.length].name}の番へ`} next={(cur + 1) % members.length} onUndo={undo} notMeInCard />
        </View>
      </View>
      <Frame color={colorOf(st.doer)} />
      <Flash trigger={flash} />
      <RuleSheet members={members} rule={rule} state={ruleSheet} onPick={(i) => setRuleSheet(flow.rulePenalty(i))} onClose={() => setRuleSheet(null)} />
      <RulesSheet visible={rules} night={!!night} custom={HELP.odai.rules} onClose={() => setRules(false)} />
      <GameMenu
        visible={menu}
        meta={`アホお題・${LEVEL_LABEL[level]}・${turn}ターン`}
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        onRules={() => setRules(true)}
        onUndo={undo}
        onEnd={() => onFinish(flow.finalPen(), turn, flow.st.stats)}
        onSettings={onSettings}
        onQuit={onQuit}
        onClose={() => setMenu(false)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 16, paddingBottom: 16, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  flipped: { transform: [{ rotate: '180deg' }] },
  prac: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, padding: 14, borderRadius: 16, borderWidth: 2, borderColor: 'rgba(63,191,47,0.55)', backgroundColor: 'rgba(124,240,107,0.18)' },
  pracOff: { borderColor: 'rgba(20,18,16,0.16)', backgroundColor: 'transparent' },
  pracH: { fontSize: 16, fontWeight: '900' },
  pracS: { fontSize: 13, fontWeight: '700', opacity: 0.75 },
  pracNote: { fontSize: 12, opacity: 0.7, textAlign: 'center', marginTop: 6 },
});
