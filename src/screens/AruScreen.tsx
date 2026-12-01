import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { Tap } from '../components/Tap';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { HandWho, IntroCard, LevelBox, ModeCard, Note, Outline, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { Decks } from '../lib/game';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, SH, colorOf, R, T } from '../theme';
import type { Level, Member, Night } from '../types';
import aru from '../data/aru.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'q' | 'hand' | 'ans' | 'guess' | 'reveal' | 'batsu';
const QS = aru as unknown as Record<Level, string[]>;

/** 案11 したことある？：番の人以外がこっそり「ある・ない」。番の人が「何人ある？」を当てる。外れたら番の人が罰。誰が押したかは出えへん */
export default function AruScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const duo = n === 2;
  const P = usePenalty(members, level, night, 'aru');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [q, setQ] = useState('');
  const [k, setK] = useState(0);
  const [yes, setYes] = useState(0);
  const [guess, setGuess] = useState(0);
  const G = round > 0 ? (round - 1) % n : 0;
  const order = members.map((_, j) => (G + 1 + j) % n).filter((i) => i !== G);

  const newRound = (r: number) => {
    setRound(r);
    setQ(deck.take('aru_' + level, QS[level]));
    setK(0);
    setYes(0);
    setPhase('q');
  };
  useEffect(() => {
    if (skipIntro) newRound(1);
  }, []);
  const answer = (v: number) => {
    setYes((y) => y + v);
    play('tick');
    Haptics.selectionAsync().catch(() => {});
    if (k + 1 < order.length) { setK(k + 1); setPhase('hand'); } else setPhase('guess');
  };
  const doGuess = (g: number) => {
    setGuess(g);
    setPhase('reveal');
    play(g === yes ? 'fanfare' : 'buzzer');
  };
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);
  const hit = guess === yes;

  const pal = STAGE[level];
  const fg = pal.cardFg;
  const Q = <Text style={[s.q, { color: fg }]} adjustsFontSizeToFit numberOfLines={5}>{q}</Text>;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="aru" tag={`${n}人`}>
          <LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」：地獄度で質問の踏み込み方が変わる`} />
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="1問目へ" onPress={() => newRound(1)} />;
      break;
    case 'q':
      card = (
        <ModeCard pal={pal}>
          <Prog fg={fg}>{`第${round}問・${members[G].name}が当てる`}</Prog>
          <View style={{ flex: 1, justifyContent: 'center' }}>{Q}</View>
          <Note fg={fg}>{duo ? `${members[order[0]].name}がこっそり「ある・ない」を押して、${members[G].name}が当てる` : `${members[G].name}以外が1人ずつこっそり「ある・ない」を押す。誰が押したかは出えへん`}</Note>
        </ModeCard>
      );
      controls = (
        <View style={{ gap: 8 }}>
          <BigButton pal={pal} label="こっそり答えてもらう" onPress={() => setPhase('hand')} />
          <Outline fg={pal.fg} label="この質問はパス" onPress={() => newRound(round)} />
        </View>
      );
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${k + 1} / ${order.length}`}</Prog>
          <HandWho members={members} i={order[k]} sub="の番" fg={fg} />
          <Note fg={fg}>{`スマホを${members[order[k]].name}に渡して。\nほかの人は画面を見たらアカン`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[order[k]].name}です。答える`} onPress={() => setPhase('ans')} />;
      break;
    case 'ans':
      card = (
        <ModeCard pal={pal}>
          <Prog fg={fg}>{`${members[order[k]].name}の答え`}</Prog>
          <View style={{ flex: 1, justifyContent: 'center' }}>{Q}</View>
          <View style={s.ans}>
            <Tap style={[s.ansBtn, { backgroundColor: C.futsu }]} onPress={() => answer(1)} accessibilityLabel="ある"><Text style={s.ansText}>ある</Text></Tap>
            <Tap style={[s.ansBtn, { backgroundColor: T.info }]} onPress={() => answer(0)} accessibilityLabel="ない"><Text style={s.ansText}>ない</Text></Tap>
          </View>
        </ModeCard>
      );
      controls = <Text style={[s.hint, { color: pal.muted }]}>押したらすぐ次の人へ。どっちを押したかは出えへん</Text>;
      break;
    case 'guess':
      card = (
        <ModeCard pal={pal}>
          <Prog fg={fg}>{`第${round}問・${members[G].name}が当てる`}</Prog>
          <View style={{ flex: 1, justifyContent: 'center' }}>{Q}</View>
          <Text style={[s.lead, { color: fg }]}>{duo ? `${members[order[0]].name}は、ある？ない？` : `${members[G].name}以外の${order.length}人のうち、何人「ある」？`}</Text>
          <Note fg={fg}>{`スマホを${members[G].name}に戻して、声に出して当ててから押して`}</Note>
          <View style={s.nums}>
            {(duo ? [1, 0] : Array.from({ length: order.length + 1 }, (_, j) => j)).map((v) => (
              <Tap key={v} style={s.num} onPress={() => doGuess(v)} accessibilityLabel={duo ? (v ? 'ある' : 'ない') : `${v}人`}>
                <Text style={s.numText}>{duo ? (v ? 'ある' : 'ない') : `${v}人`}</Text>
              </Tap>
            ))}
          </View>
        </ModeCard>
      );
      controls = <Text style={[s.hint, { color: pal.muted }]}>{`当てるのは${members[G].name}`}</Text>;
      break;
    case 'reveal':
      card = (
        <ModeCard pal={pal} center bg={hit ? undefined : '#1a0606'} edge={hit ? undefined : '#e8202a'}>
          <Prog fg={hit ? fg : '#f7f3ea'}>{q}</Prog>
          <Text style={[s.big, { color: hit ? fg : '#f7f3ea' }]}>{duo ? (yes ? 'ある' : 'ない') : `${yes}人`}</Text>
          <Text style={[s.result, { color: hit ? T.ok : '#ff7a7a' }]}>{hit ? `ピッタリ！${members[G].name}はセーフ` : `${members[G].name}の予想は${duo ? (guess ? 'ある' : 'ない') : `${guess}人`}。外れたので罰`}</Text>
          {!duo && <Note fg={hit ? fg : '#f7f3ea'}>誰が「ある」かはないしょ。言いたい人だけ自分から</Note>}
        </ModeCard>
      );
      controls = hit
        ? <BigButton pal={pal} label="次の質問" onPress={() => newRound(round + 1)} />
        : <BigButton pal={pal} danger label={`${members[G].name}に罰ガチャ`} onPress={() => { P.draw([G]); setPhase('batsu'); }} />;
      break;
    case 'batsu':
      card = (
        <DeckStack pal={pal} minHeight={0}>
          <GachaCard pal={pal} members={members} items={P.gacha} />
        </DeckStack>
      );
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！次の質問' : '受け入れて次の質問'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  return (
    <StageShell
      pal={pal} members={members} pen={P.pen} doer={phase === 'intro' || phase === 'batsu' ? -1 : phase === 'hand' || phase === 'ans' ? order[k] : G}
      frame={phase === 'intro' ? C.muted : phase === 'hand' || phase === 'ans' ? colorOf(order[k]) : colorOf(G)}
      rules={HELP.aru.rules} meta={`したことある？・${LEVEL_LABEL[level]}・${round}問`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls}
    />
  );
}

const s = StyleSheet.create({
  q: { fontFamily: F.display, fontSize: 30, lineHeight: 42 },
  lead: { fontWeight: '900', fontSize: 18, marginTop: 8 },
  hint: { textAlign: 'center', fontSize: 13, fontWeight: '700', paddingVertical: 16 },
  ans: { flexDirection: 'row', gap: 12, marginTop: 16 },
  ansBtn: { flex: 1, minHeight: 96, borderRadius: R.xl, alignItems: 'center', justifyContent: 'center', ...SH.press },
  ansText: { fontFamily: F.display, fontSize: 34, color: C.ink },
  nums: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  num: { minWidth: 64, flexGrow: 1, minHeight: 60, borderRadius: R.lg, backgroundColor: C.yuru, alignItems: 'center', justifyContent: 'center', ...SH.pressSm },
  numText: { fontFamily: F.display, fontSize: 24, color: C.ink },
  big: { fontFamily: F.display, fontSize: 64, marginVertical: 12 },
  result: { fontWeight: '900', fontSize: 16, textAlign: 'center' },
});
