import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, penWho, DeckStack, GachaCard, RoundEnd, AcceptButton } from '../components/Stage';
import { CountHint, HandWho, IntroCard, Lead, LevelBox, ModeCard, Note, Peek, Prog } from '../components/ModeParts';
import { Decks, initialOf } from '../lib/game';
import { StageShell, usePenalty } from '../components/StageShell';
import { useHold } from '../components/Reveal';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { Tap } from '../components/Tap';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, alpha, colorOf, T, R } from '../theme';
import type { Level, Member, Night } from '../types';
import doubtJson from '../data/doubt.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'hand' | 'talk' | 'vote' | 'reveal' | 'batsu';
const TOPICS: string[] = (doubtJson as { list: string[] }).list;

/**
 * ダウト：番の人だけお題と「本当／嘘」を見て、それっぽく話す。ほかの人がそれぞれ本当か嘘か投票。
 * 外した人はいつも罰。半分以上が当てたら見破られたので話した人も罰
 */
export default function DoubtScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'doubt');
  const H = useHold();
  const deck = useRef(new Decks()).current; // 35 出たお題を覚える
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [k, setK] = useState(0);
  const [topic, setTopic] = useState('');
  const [lie, setLie] = useState(false);
  const [votes, setVotes] = useState<Record<number, 'T' | 'L'>>({});
  const [losers, setLosers] = useState<number[]>([]);
  const [caught, setCaught] = useState(false);
  const [wrongs, setWrongs] = useState<number[]>([]);
  const [turns, setTurns] = useState(0);
  const fooled = useRef<number[]>(Array(n).fill(0)).current;
  const seen = useRef<number[]>(Array(n).fill(0)).current;
  const who = k % n;
  useEffect(() => {
    if (skipIntro) newRound();
  }, []);

  const turn = (kk: number) => {
    setK(kk);
    setTopic(deck.take('doubt', TOPICS));
    setLie(Math.random() < 0.5);
    setVotes({});
    setLosers([]);
    setPhase('hand');
    play('flip');
  };
  const newRound = () => {
    setRound((r) => r + 1);
    turn(0);
  };
  const voters = members.map((_, i) => i).filter((i) => i !== who);
  const done = voters.every((i) => votes[i]);
  const open = () => {
    const right = voters.filter((i) => (votes[i] === 'L') === lie);
    const c = right.length * 2 >= voters.length;
    setCaught(c);
    const wrong = voters.filter((i) => !right.includes(i));
    setWrongs(wrong);
    setLosers(c ? [who, ...wrong] : wrong); // 見破られたら話した人＋外した人、騙されたら外した人
    if (c) right.forEach((i) => seen[i]++);
    else fooled[who]++;
    setTurns((t) => t + 1);
    H.hold('正解は…', 1800, () => {
      setPhase('reveal');
      play(c ? 'buzzer' : 'pinpon');
    });
  };
  const finish = (p: number[] = P.pen) => {
    P.stats.doubtFooled = fooled.slice();
    P.stats.doubtSeen = seen.slice();
    onFinish(p, turns, P.stats);
  };

  const pal = STAGE[level];
  const fg = pal.cardFg;
  const last = k + 1 >= n;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="doubt" tag={`${n}人`}>
          <LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」`} />
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="スタート" onPress={newRound} />;
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`第${round}回戦・${k + 1}/${n}人目`}</Prog>
          <HandWho members={members} i={who} sub="が話す" fg={fg} />
          <Peek fg={fg} note={`${members[who].name}だけ見て。ほかの人は見たらアカン\n話を考える準備は15秒の目安`}>
            <Text style={[s.label, { color: fg }]}>お題</Text>
            <Text style={[s.topic, { color: fg }]}>{topic}</Text>
            <Text style={[s.mode, { backgroundColor: lie ? '#e8202a' : T.ok }]}>{lie ? '嘘をつく' : '本当のことを言う'}</Text>
          </Peek>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="覚えた、話す" onPress={() => setPhase('talk')} />;
      break;
    case 'talk':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${members[who].name}が話す`}</Prog>
          <Text style={[s.label, { color: fg }]}>お題</Text>
          <Text style={[s.topic, { color: fg }]}>{topic}</Text>
          <Note fg={fg}>{'30秒くらいでそれっぽく話して。\n周りは質問してもOK。本当か嘘か見破れ'}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="話し終わった、投票" onPress={() => setPhase('vote')} />;
      break;
    case 'vote': {
      // 案58 判定は1人ずつ大きく：「はなこ は？」→ ○本当 / ×嘘 → 押したら次の人へ
      const cur = voters.find((i) => !votes[i]);
      card = cur == null ? (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`「${topic}」`}</Prog>
          <Lead fg={fg}>全員判定した！</Lead>
          <Note fg={fg}>スマホをみんなが見える所に置いて</Note>
        </ModeCard>
      ) : (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`「${topic}」`}</Prog>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {voters.map((i) => <View key={i} style={{ width: 28, height: 6, borderRadius: 3, backgroundColor: votes[i] ? alpha(fg, 0.7) : i === cur ? colorOf(cur) : alpha(fg, 0.18) }} />)}
          </View>
          <View style={[s.avBig, { backgroundColor: colorOf(cur) }]}><Text style={s.avBigT}>{initialOf(members, cur)}</Text></View>
          <Text style={[s.who, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit>{`${members[cur].name} は？`}</Text>
          <Note fg={fg}>{`${members[who].name}の話は本当？嘘？`}</Note>
          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: 'row', gap: 12, width: '100%' }}>
            {(['T', 'L'] as const).map((v) => (
              <Tap key={v} feel="puni" onPress={() => { play('tick'); setVotes({ ...votes, [cur]: v }); }} style={[s.judgeBtn, { backgroundColor: v === 'T' ? '#2faa52' : '#e8202a' }]}>
                <Text style={s.judgeT}>{v === 'T' ? '○ 本当' : '× 嘘'}</Text>
              </Tap>
            ))}
          </View>
        </ModeCard>
      );
      controls = done ? <BigButton pal={pal} label="開票" onPress={open} /> : <CountHint pal={pal} sub="投票待ち">{`あと${voters.filter((i) => !votes[i]).length}人`}</CountHint>;
      break;
    }
    case 'reveal':
      card = (
        <ModeCard pal={pal} center bg={caught ? '#1a0606' : undefined} edge={caught ? '#e8202a' : undefined}>
          <Prog fg={caught ? '#f7f3ea' : fg}>{`「${topic}」は…`}</Prog>
          <Text style={[s.verdict, { color: lie ? '#ff2a2a' : '#1f9d55' }]}>{lie ? '嘘！' : '本当！'}</Text>
          <Text style={[s.lead, { color: caught ? '#f7f3ea' : fg }]}>{caught ? '見破られた！' : '騙された！'}</Text>
          <Note fg={caught ? '#f7f3ea' : fg}>{caught ? `見破られた${members[who].name}${wrongs.length ? `と、外した${wrongs.map((i) => members[i].name).join('・')}` : ''}が罰` : `外した${losers.map((i) => members[i].name).join('・')}が罰`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} danger {...penWho(losers.map((i) => members[i].name), '罰ガチャ')} onPress={() => { P.draw(losers); setPhase('batsu'); }} />;
      break;
    case 'batsu':
      card = (
        <DeckStack pal={pal} minHeight={0}>
          <GachaCard pal={pal} members={members} items={P.gacha} />
        </DeckStack>
      );
      controls = last ? (
        <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！もう1回戦' : '受け入れてもう1回戦'} onNext={() => { P.apply(); newRound(); }} onEnd={() => finish(P.apply())} />
      ) : (
        <AcceptButton pal={pal} lucky={!!(P.lucky)} n={1} next={`次は${members[(who + 1) % n].name}`} onPress={() => { P.apply(); turn(k + 1); }} />
      );
      break;
  }
  const hv = H.view(pal);
  if (hv) { card = hv.card; controls = hv.controls; }
  return (
    <StageShell
      pal={pal} members={members} pen={P.pen} doer={phase === 'intro' ? -1 : who} frame={phase === 'intro' ? C.muted : phase === 'reveal' && caught ? '#ff2a2a' : colorOf(who)}
      rules={HELP.doubt.rules} meta={`ダウト・${LEVEL_LABEL[level]}・${round}回戦`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls}
    />
  );
}

const s = StyleSheet.create({
  avBig: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  avBigT: { fontFamily: F.display, fontSize: 40, color: '#141210' },
  who: { fontFamily: F.display, fontSize: 38, lineHeight: 48, maxWidth: '100%' },
  judgeBtn: { flex: 1, minHeight: 96, borderRadius: R.lg, borderWidth: 2.5, borderColor: '#141210', borderBottomWidth: 6, alignItems: 'center', justifyContent: 'center' },
  judgeT: { color: '#fff', fontSize: 26, fontWeight: '900' },
  label: { fontSize: 13, fontWeight: '800', opacity: 0.6, textAlign: 'center' },
  topic: { fontFamily: F.display, fontSize: 24, lineHeight: 34, textAlign: 'center' },
  mode: { alignSelf: 'center', marginTop: 8, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, overflow: 'hidden', color: '#fff', fontSize: 17, fontWeight: '900' },
  lead: { fontFamily: F.display, fontSize: 24, lineHeight: 34, textAlign: 'center' },
  verdict: { fontFamily: F.display, fontSize: 56, lineHeight: 64 },
  vrow: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'stretch', gap: 8, paddingVertical: 8, paddingHorizontal: 8, borderRadius: R.md, borderLeftWidth: 5, backgroundColor: 'rgba(136,136,136,0.08)' },
  vname: { flex: 1, alignSelf: 'center', fontSize: 20, fontWeight: '900' },
  vbtn: { width: 84, borderRadius: R.md, borderWidth: 1.5, borderColor: 'rgba(136,136,136,0.4)', alignItems: 'center', justifyContent: 'center' },
  vbtnT: { fontSize: 17, fontWeight: '900' },
});
