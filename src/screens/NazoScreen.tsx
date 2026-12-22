import { useEffect, useRef, useState } from 'react';
import { sealHit } from '../lib/tonight';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { Tap } from '../components/Tap';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { HandWho, IntroCard, ModeCard, NameTiles, Note, Outline, Peek, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { isClockPaused } from '../lib/useCountdown';
import { Decks } from '../lib/game';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, R, STAGE, T, colorOf } from '../theme';
import type { Level, Member, Night } from '../types';
import nazo from '../data/nazo.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'hand' | 'see' | 'ask' | 'hitWho' | 'hit' | 'lose' | 'batsu';
type Item = { q: string; a: string; h: string[] };
const LIST = (nazo as unknown as { list: Item[] }).list;
const SEC = 300;
const ANS = { y: 'はい', n: 'いいえ', x: '関係ない' } as const;
type A = keyof typeof ANS;
const mmss = (x: number) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;

/** 12/22 なぞの話：出題者だけ本当の話を見る。みんなは「はい・いいえ」で答えられる質問をして当てる。5分・ヒント2つ。当てられへんかったら出題者以外みんな罰 */
export default function NazoScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'nazo');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [it, setIt] = useState<Item>(LIST[0]);
  const [cnt, setCnt] = useState({ y: 0, n: 0, x: 0 });
  const [last, setLast] = useState<A | ''>('');
  const [hint, setHint] = useState(0);
  const [left, setLeft] = useState(SEC);
  const [tick, setTick] = useState(0);
  const [winner, setWinner] = useState(-1);
  const H = round > 0 ? (round - 1) % n : 0;
  const pick = () => setIt(deck.take('nazo', LIST, (x) => x.q));
  const newRound = (r: number) => { setRound(r); pick(); setCnt({ y: 0, n: 0, x: 0 }); setLast(''); setHint(0); setLeft(SEC); setPhase('hand'); };
  useEffect(() => { if (skipIntro) newRound(1); }, []);
  useEffect(() => {
    if (phase !== 'ask' || left <= 0) return;
    const t = setTimeout(() => {
      if (isClockPaused()) { setTick((x) => x + 1); return; }
      setLeft(left - 1);
      if (left - 1 === 0) { setPhase('lose'); play('buzzer'); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); }
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, left, tick]);
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);
  const others = members.map((_, i) => i).filter((i) => i !== H);
  const total = cnt.y + cnt.n + cnt.x;
  const othersName = n === 2 ? members[1 - H].name : 'みんな';

  const pal = STAGE[level];
  const fg = pal.cardFg;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = <IntroCard pal={pal} mode="nazo" tag={`${n}人`} />;
      controls = <BigButton onBack={onQuit} pal={pal} label="1問目へ" onPress={() => newRound(1)} />;
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`なぞの話・第${round}問`}</Prog>
          <HandWho members={members} i={H} sub="が出題者" fg={fg} />
          <Note fg={fg}>{`スマホを${members[H].name}に渡して。\nほかの人は画面を見たらアカン`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[H].name}です。問題を見る`} onPress={() => setPhase('see')} />;
      break;
    case 'see':
      card = (
        <ModeCard pal={pal}>
          <Prog fg={fg}>{`${members[H].name}だけ見て`}</Prog>
          <Text style={[s.lbl, { color: fg }]}>問題</Text>
          <Text style={[s.q, { color: fg }]}>{it.q}</Text>
          <Text style={[s.lbl, { color: fg }]}>{`本当の話（${members[H].name}だけ）`}</Text>
          <Peek fg={fg}><Text style={[s.a, { color: fg }]}>{it.a}</Text></Peek>
          <Outline fg={fg} label="問題を変える" onPress={() => { pick(); play('flip'); }} />
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="覚えた、問題をみんなに見せる" onPress={() => setPhase('ask')} />;
      break;
    case 'ask':
      card = (
        <ModeCard pal={pal} last10={left > 0 && left <= 10}>
          <View style={s.head}><Prog fg={fg}>{`なぞの話・質問 ${total}回`}</Prog><Text style={[s.clock, { color: left <= 10 ? '#e21d27' : fg }]}>{mmss(left)}</Text></View>
          <Text style={[s.qs, { color: fg }]}>{it.q}</Text>
          <Note fg={fg}>{`${members[H].name}は「はい・いいえ・関係ない」だけで答える。答えたらボタンを押して数えてな${last ? `\nさっきの答え：${ANS[last]}` : ''}`}</Note>
          {it.h.slice(0, hint).map((h, k) => <Text key={k} style={[s.hint, { color: fg }]}>{`ヒント${k + 1}：${h}`}</Text>)}
          <View style={{ flex: 1 }} />
          <View style={s.ans}>
            {(['y', 'n', 'x'] as A[]).map((a) => (
              <Tap key={a} style={[s.ansBtn, { backgroundColor: a === 'y' ? '#c9f2c4' : a === 'n' ? '#ffd0e2' : '#e2e5ef' }]} onPress={() => { setCnt((c) => ({ ...c, [a]: c[a] + 1 })); setLast(a); play('tick'); Haptics.selectionAsync().catch(() => {}); }} accessibilityLabel={ANS[a]}>
                <Text style={s.ansText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{`${ANS[a]} ${cnt[a]}`}</Text>
              </Tap>
            ))}
          </View>
        </ModeCard>
      );
      controls = (
        <View style={s.row}>
          <View style={{ flex: 1 }}><BigButton pal={pal} disabled={hint >= it.h.length} label={`ヒント（あと${it.h.length - hint}）`} onPress={() => { setHint(hint + 1); play('flip'); }} /></View>
          <View style={{ flex: 1 }}><BigButton pal={pal} label="当てた！" onPress={() => setPhase('hitWho')} /></View>
        </View>
      );
      break;
    case 'hitWho':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>本当の話</Prog>
          <Text style={[s.a, { color: fg }]}>{it.a}</Text>
          <Text style={[s.lead, { color: fg }]}>当てたのは誰？</Text>
          <NameTiles members={members} list={others} fg={fg} onPress={(i) => { setWinner(i); setPhase('hit'); play('fanfare'); sealHit('nazo'); }} />
        </ModeCard>
      );
      controls = <Outline fg={pal.fg} label="まだ当ててへん" onPress={() => setPhase('ask')} />;
      break;
    case 'hit':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`なぞの話・第${round}問`}</Prog>
          <Text style={[s.big, { color: fg }]}>{`${total}回の質問で正解`}</Text>
          <Text style={[s.result, { color: T.ok }]}>{`${members[winner]?.name}の勝ち！${hint ? `（ヒント${hint}つ）` : ''}`}</Text>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`次の問題（出題者：${members[round % n].name}）`} onPress={() => newRound(round + 1)} />;
      break;
    case 'lose':
      card = (
        <ModeCard pal={pal} center bg="#1a0606" edge="#e21d27">
          <Prog fg="#f4f4f5">時間切れ</Prog>
          <Text style={[s.a, { color: '#f4f4f5' }]}>{it.a}</Text>
          <Text style={[s.result, { color: '#ff7a7a' }]}>{`${members[H].name}の勝ち。当てられへんかった${othersName}が罰`}</Text>
        </ModeCard>
      );
      controls = <BigButton pal={pal} danger label={`${othersName}に罰ガチャ`} onPress={() => { P.draw(others); setPhase('batsu'); }} />;
      break;
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！次の問題' : '受け入れて次の問題'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  const who = phase === 'intro' || phase === 'batsu' ? -1 : H;
  return (
    <StageShell pal={pal} members={members} pen={P.pen} doer={who} frame={who >= 0 ? colorOf(who) : C.muted}
      rules={HELP.nazo.rules} meta={`なぞの話・${LEVEL_LABEL[level]}・${round}問`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls} />
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  clock: { fontFamily: F.display, fontSize: 22 },
  lbl: { fontWeight: '900', fontSize: 12, opacity: 0.7, marginTop: 8 },
  q: { fontFamily: F.display, fontSize: 22, lineHeight: 34, marginVertical: 4 },
  qs: { fontWeight: '900', fontSize: 16, lineHeight: 24, marginVertical: 4 },
  a: { fontWeight: '900', fontSize: 15, lineHeight: 24, padding: 12, borderRadius: R.md, backgroundColor: 'rgba(127,127,127,.14)', overflow: 'hidden', alignSelf: 'stretch' },
  hint: { fontWeight: '900', fontSize: 14, marginTop: 4 },
  ans: { flexDirection: 'row', gap: 8 },
  ansBtn: { flex: 1, minHeight: 60, borderRadius: R.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  ansText: { fontWeight: '900', fontSize: 17, color: C.ink },
  row: { flexDirection: 'row', gap: 8 },
  lead: { fontWeight: '900', fontSize: 18, marginVertical: 8 },
  big: { fontFamily: F.display, fontSize: 32, marginVertical: 12, textAlign: 'center' },
  result: { fontWeight: '900', fontSize: 16, textAlign: 'center' },
});
