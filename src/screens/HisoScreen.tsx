import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { Tap } from '../components/Tap';
import { Icon } from '../components/Icon';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { HandWho, IntroCard, LevelBox, ModeCard, NameTiles, Note, Outline, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { Decks } from '../lib/game';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, alpha, colorOf } from '../theme';
import type { Level, Member, Night } from '../types';
import hiso from '../data/hiso.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'hand' | 'q' | 'named' | 'open' | 'batsu';
const QS = hiso as unknown as Record<Level, string[]>;

/** 案12 ひそひそ指名：スマホを持った人だけ質問を見て、答えの名前だけ声に出す。言われた人が知りたかったら罰を受けて見る。言われた人が次の番 */
export default function HisoScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'hiso');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [holder, setHolder] = useState(0);
  const [named, setNamed] = useState(0);
  const [q, setQ] = useState('');
  const pickQ = () => setQ(deck.take('hiso_' + level, QS[level]));
  const newRound = (r: number, h: number) => {
    setRound(r);
    setHolder(h);
    pickQ();
    setPhase('hand');
  };
  useEffect(() => {
    if (skipIntro) newRound(1, 0);
  }, []);
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);

  const pal = STAGE[level];
  const fg = pal.cardFg;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="hiso" tag={`${n}人`}>
          <LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」：地獄度で質問のドキドキ度が変わる。悪口になる質問は出えへん`} />
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="はじめる" onPress={() => newRound(1, 0)} />;
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`第${round}問`}</Prog>
          <HandWho members={members} i={holder} sub="の番" fg={fg} />
          <Note fg={fg}>{`スマホを${members[holder].name}に渡して。\nほかの人は画面を見たらアカン`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[holder].name}です。質問を見る`} onPress={() => setPhase('q')} />;
      break;
    case 'q':
      card = (
        <ModeCard pal={pal}>
          <Prog fg={fg}>{`${members[holder].name}だけ見る・ないしょ`}</Prog>
          <Text style={[s.q, { color: fg }]} adjustsFontSizeToFit numberOfLines={4}>{q}</Text>
          <Note fg={fg}>答えの名前を声に出して言うてから、その人を押して</Note>
          <NameTiles members={members} list={members.map((_, i) => i).filter((i) => i !== holder)} fg={fg} onPress={(i) => { setNamed(i); setPhase('named'); play('jan'); Haptics.selectionAsync().catch(() => {}); }} />
          <Tap onPress={() => { pickQ(); play('flip'); }} style={[s.swap, { borderColor: alpha(fg.length === 7 ? fg : '#f7f3ea', 0.3) }]}>
            <Icon name="flip" color={fg} size={18} />
            <Text style={[s.swapText, { color: fg }]}>この質問は変える</Text>
          </Tap>
        </ModeCard>
      );
      controls = <Text style={[s.hint, { color: pal.muted }]}>ほかの人は画面を見たらアカン</Text>;
      break;
    case 'named':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${members[holder].name}が選んだのは…`}</Prog>
          <HandWho members={members} i={named} fg={fg} />
          <Text style={[s.lead, { color: fg }]}>{`${members[named].name}、何の質問か知りたい？`}</Text>
          <Note fg={fg}>{`知りたかったら罰を受けたら見られる。見んかったら${members[named].name}が次の番`}</Note>
        </ModeCard>
      );
      controls = (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Outline fg={pal.fg} label="見ない" style={{ flex: 1 }} onPress={() => newRound(round + 1, named)} />
          <View style={{ flex: 2 }}><BigButton pal={pal} danger label="罰を受けて見る" onPress={() => { setPhase('open'); play('flip'); }} /></View>
        </View>
      );
      break;
    case 'open':
      card = (
        <ModeCard pal={pal} bg="#1a0606" edge="#e8202a">
          <Prog fg="#f7f3ea">{`${members[named].name}が見た・質問はこれ`}</Prog>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <Text style={[s.q, { color: '#f7f3ea' }]} adjustsFontSizeToFit numberOfLines={5}>{q}</Text>
          </View>
          <Note fg="#f7f3ea">{`${members[holder].name}の答えは${members[named].name}やった`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} danger label={`${members[named].name}に罰ガチャ`} onPress={() => { P.draw([named]); setPhase('batsu'); }} />;
      break;
    case 'batsu':
      card = (
        <DeckStack pal={pal} minHeight={0}>
          <GachaCard pal={pal} members={members} items={P.gacha} />
        </DeckStack>
      );
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！次の質問' : '受け入れて次の質問'} onNext={() => { P.apply(); newRound(round + 1, named); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  return (
    <StageShell
      pal={pal} members={members} pen={P.pen} doer={phase === 'hand' || phase === 'q' ? holder : phase === 'named' ? named : -1}
      frame={phase === 'intro' ? C.muted : phase === 'open' ? '#ff2a2a' : colorOf(phase === 'named' ? named : holder)}
      rules={HELP.hiso.rules} meta={`ひそひそ指名・${LEVEL_LABEL[level]}・${round}問`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls}
    />
  );
}

const s = StyleSheet.create({
  q: { fontFamily: F.display, fontSize: 28, lineHeight: 40, marginVertical: 8 },
  lead: { fontWeight: '900', fontSize: 20, textAlign: 'center', marginTop: 12 },
  hint: { textAlign: 'center', fontSize: 13, fontWeight: '700', paddingVertical: 16 },
  swap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, marginTop: 12 },
  swapText: { fontWeight: '900', fontSize: 15 },
});
