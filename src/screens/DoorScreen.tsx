import { useEffect, useRef, useState } from 'react';
import { sealHit } from '../lib/tonight';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { Tap } from '../components/Tap';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { HandWho, IntroCard, ModeCard, NameTiles, Note, Outline, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { Decks } from '../lib/game';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, T, colorOf, R } from '../theme';
import type { Level, Member, Night } from '../types';
import dekoJson from '../data/deko.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'hand' | 'word' | 'ask' | 'hitWho' | 'hit' | 'lose' | 'batsu';
const MAX = 20;
const WORDS: string[] = Object.values((dekoJson as { cats: Record<string, string[]> }).cats).flat();
const ANS = { y: 'はい', n: 'いいえ', m: 'びみょう' } as const;
type A = keyof typeof ANS;

/** 案32 20の扉：出題者だけお題を見る。ほかの人が「はい・いいえ」で答えられる質問を20回までして当てる。当てられへんかったら質問した人みんなが罰 */
export default function DoorScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'door');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [word, setWord] = useState('');
  const [log, setLog] = useState<A[]>([]);
  const [winner, setWinner] = useState(-1);
  const H = round > 0 ? (round - 1) % n : 0;
  const pick = () => setWord(deck.take('door_words', WORDS));
  const newRound = (r: number) => { setRound(r); pick(); setLog([]); setPhase('hand'); };
  useEffect(() => { if (skipIntro) newRound(1); }, []);
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);
  const ans = (a: A) => {
    const l = [...log, a];
    setLog(l);
    play('tick');
    Haptics.selectionAsync().catch(() => {});
    if (l.length >= MAX) { setPhase('lose'); play('buzzer'); }
  };
  const left = MAX - log.length;

  const pal = STAGE[level];
  const fg = pal.cardFg;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = <IntroCard pal={pal} mode="door" tag={`${n}人`} />;
      controls = <BigButton onBack={onQuit} pal={pal} label="1問目へ" onPress={() => newRound(1)} />;
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`第${round}問`}</Prog>
          <HandWho members={members} i={H} sub="が出題者" fg={fg} />
          <Note fg={fg}>{`スマホを${members[H].name}に渡して。\nほかの人は画面を見たらアカン`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[H].name}です。お題を見る`} onPress={() => setPhase('word')} />;
      break;
    case 'word':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${members[H].name}だけ見て`}</Prog>
          <Text style={[s.lbl, { color: fg }]}>お題</Text>
          <Text style={[s.word, { color: fg }]} adjustsFontSizeToFit minimumFontScale={0.45} numberOfLines={[...word].length <= 10 ? 1 : 2}>{word}</Text>{/* 12/22 1つの言葉は1行に縮める（「マッチングアプ／リ」にならんように） */}
          <Note fg={fg}>{`ほかの人は「はい・いいえ」で答えられる質問をして当てる。${members[H].name}は答えるだけ`}</Note>
          <Outline fg={fg} label="お題を変える" onPress={() => { pick(); play('flip'); }} />
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="覚えた、みんなに見せる" onPress={() => setPhase('ask')} />;
      break;
    case 'ask':
      card = (
        <ModeCard pal={pal}>
          <Prog fg={fg}>{`${members[H].name}に質問できるのは`}</Prog>
          <Text style={[s.left, { color: left <= 5 ? '#e21d27' : fg }]}>{`あと${left}回`}</Text>
          <View style={s.log}>
            {log.map((a, k) => <Text key={k} style={[s.chip, { color: fg }]}>{`${k + 1} ${ANS[a]}`}</Text>)}
          </View>
          <View style={{ flex: 1 }} />
          <View style={s.ans}>
            {(['y', 'n', 'm'] as A[]).map((a) => (
              <Tap key={a} style={[s.ansBtn, { backgroundColor: a === 'y' ? '#c9f2c4' : a === 'n' ? '#ffd0e2' : '#e2e5ef' }]} onPress={() => ans(a)} accessibilityLabel={ANS[a]}>
                <Text style={s.ansText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{ANS[a]}</Text>
              </Tap>
            ))}
          </View>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="当てた！" onPress={() => setPhase('hitWho')} />;
      break;
    case 'hitWho':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`答えは「${word}」`}</Prog>
          <Text style={[s.lead, { color: fg }]}>当てたのは誰？</Text>
          <NameTiles members={members} list={members.map((_, i) => i).filter((i) => i !== H)} fg={fg} onPress={(i) => { setWinner(i); setPhase('hit'); play('fanfare'); sealHit('door'); }} />
          <Note fg={fg}>{`${log.length}回目で当てた`}</Note>
        </ModeCard>
      );
      controls = <Outline fg={pal.fg} label="まだ当ててへん" onPress={() => setPhase('ask')} />;
      break;
    case 'hit':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`答えは「${word}」`}</Prog>
          <Text style={[s.big, { color: fg }]}>{`${log.length}回で正解`}</Text>
          <Text style={[s.result, { color: T.ok }]}>{`${members[winner]?.name}の勝ち！`}</Text>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`次の問題（出題者：${members[round % n].name}）`} onPress={() => newRound(round + 1)} />;
      break;
    case 'lose':
      card = (
        <ModeCard pal={pal} center bg="#1a0606" edge="#e21d27">
          <Prog fg="#f4f4f5">20回使い切った</Prog>
          <Text style={[s.big, { color: '#f4f4f5' }]} adjustsFontSizeToFit numberOfLines={2}>{`答えは${word}`}</Text>
          <Text style={[s.result, { color: '#ff7a7a' }]}>{`${members[H].name}の勝ち。質問した人みんなが罰`}</Text>
        </ModeCard>
      );
      controls = <BigButton pal={pal} danger label={`${n === 2 ? members[1 - H].name : '質問した人みんな'}に罰ガチャ`} onPress={() => { P.draw(members.map((_, i) => i).filter((i) => i !== H)); setPhase('batsu'); }} />;
      break;
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！次の問題' : '受け入れて次の問題'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  return (
    <StageShell pal={pal} members={members} pen={P.pen} doer={phase === 'intro' || phase === 'batsu' ? -1 : H} frame={phase === 'intro' ? C.muted : colorOf(H)}
      rules={HELP.door.rules} meta={`20の扉・${LEVEL_LABEL[level]}・${round}問`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls} />
  );
}

const s = StyleSheet.create({
  lbl: { fontWeight: '900', fontSize: 12, opacity: 0.7, marginTop: 8 },
  word: { fontFamily: F.display, fontSize: 40, marginVertical: 8, textAlign: 'center' },
  left: { fontFamily: F.display, fontSize: 40, marginVertical: 8 },
  log: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { fontWeight: '900', fontSize: 12, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(17,18,20,.08)', overflow: 'hidden' },
  ans: { flexDirection: 'row', gap: 8 },
  ansBtn: { flex: 1, minHeight: 60, borderRadius: R.lg, alignItems: 'center', justifyContent: 'center' },
  ansText: { fontWeight: '900', fontSize: 18, color: C.ink },
  lead: { fontWeight: '900', fontSize: 18, marginVertical: 8 },
  big: { fontFamily: F.display, fontSize: 40, marginVertical: 12, textAlign: 'center' },
  result: { fontWeight: '900', fontSize: 16, textAlign: 'center' },
});
