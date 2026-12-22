import { useEffect, useState } from 'react';
import { sealHit } from '../lib/tonight';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { HandWho, IntroCard, LevelBox, ModeCard, Note, Outline, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { isClockPaused } from '../lib/useCountdown';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, R, STAGE, T, colorOf } from '../theme';
import type { Level, Member, Night } from '../types';
import dekoJson from '../data/deko.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'rule' | 'ready' | 'play' | 'time' | 'roundEnd' | 'final' | 'batsu';
const WORDS: string[] = Object.values((dekoJson as { cats: Record<string, string[]> }).cats).flat();
const SEC = 40, CARDS = 30;
const RULE: [string, string][] = [['説明', 'ふつうに説明してOK。お題の言葉そのものはアカン'], ['ひとこと', '言うてええのは1語だけ。1回目を思い出して'], ['ジェスチャー', '声はなし。身ぶりだけで伝える']];
const shuffle = <X,>(a: X[]) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const TN = (k: number) => `チーム${k ? 'B' : 'A'}`;

/** 12/22 3ラウンド伝言：2チーム。同じ30枚を、1回目＝ふつうに説明、2回目＝ひとことだけ、3回目＝ジェスチャーだけで当てる。1人40秒。3回の合計で負けたチームが罰 */
export default function Round3Screen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const P = usePenalty(members, level, night, 'round3');
  const teams = [members.map((_, i) => i).filter((i) => i % 2 === 0), members.map((_, i) => i).filter((i) => i % 2 === 1)];
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [cards, setCards] = useState<string[]>(() => shuffle(WORDS).slice(0, CARDS));
  const [deck, setDeck] = useState<string[]>([]);
  const [pts, setPts] = useState([[0, 0, 0], [0, 0, 0]]);
  const [team, setTeam] = useState(0);
  const [turnNo, setTurnNo] = useState([0, 0]);
  const [left, setLeft] = useState(SEC);
  const [tick, setTick] = useState(0);
  const [got, setGot] = useState(0);
  const [last, setLast] = useState(0);
  const player = teams[team][turnNo[team] % teams[team].length];
  const start = (r: number, c = cards) => { setRound(r); setDeck(shuffle(c)); setPhase('rule'); };
  const reset = () => { const c = shuffle(WORDS).slice(0, CARDS); setCards(c); setPts([[0, 0, 0], [0, 0, 0]]); setTeam(0); setTurnNo([0, 0]); start(1, c); };
  useEffect(() => { if (skipIntro) start(1); }, []);
  const endTurn = (d: string[]) => {
    setLast(player); setTurnNo((t) => t.map((x, k) => (k === team ? x + 1 : x))); setTeam(1 - team);
    if (!d.length) { setPhase('roundEnd'); play('fanfare'); } else { setPhase('time'); play('buzzer'); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); }
  };
  useEffect(() => {
    if (phase !== 'play' || left <= 0) return;
    const t = setTimeout(() => {
      if (isClockPaused()) { setTick((x) => x + 1); return; }
      setLeft(left - 1);
      if (left - 1 === 0) endTurn(deck);
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, left, tick]);
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);
  const sum = (k: number) => pts[k].reduce((a, b) => a + b, 0);
  const [rn, rt] = RULE[Math.max(0, round - 1)];

  const pal = STAGE[level];
  const fg = pal.cardFg;
  const score = (
    <View style={s.score}>
      {[0, 1].map((k) => (
        <View key={k} style={[s.sc, { backgroundColor: 'rgba(127,127,127,.12)', borderColor: team === k && phase !== 'rule' ? fg : 'transparent' }]}>
          <Text style={[s.scT, { color: fg }]}>{TN(k)}</Text><Text style={[s.scN, { color: fg }]}>{sum(k)}</Text>
        </View>
      ))}
    </View>
  );
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = <IntroCard pal={pal} mode="round3" tag={`${members.length}人`}><LevelBox pal={pal} text={`チームは ${teams.map((t, k) => `${TN(k)}：${t.map((i) => members[i].name).join('・')}`).join('　')}`} /></IntroCard>;
      controls = <BigButton onBack={onQuit} pal={pal} label="1回目へ" onPress={() => start(1)} />;
      break;
    case 'rule':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`3ラウンド伝言・${round}回目`}</Prog>
          <Text style={[s.big, { color: fg }]}>{rn}</Text>
          <Note fg={fg}>{`${rt}\n同じ${cards.length}枚がなくなるまで、チームで交代しながら当てる`}</Note>
          {score}
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[player].name}（${TN(team)}）から始める`} onPress={() => setPhase('ready')} />;
      break;
    case 'ready':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${round}回目・${rn}　のこり${deck.length}枚`}</Prog>
          <HandWho members={members} i={player} sub={`${TN(team)}が伝える`} fg={fg} />
          <Note fg={fg}>{`当てるのは同じチームの人だけ。${SEC}秒`}</Note>
          {score}
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[player].name}です。始める`} onPress={() => { setGot(0); setLeft(SEC); setPhase('play'); }} />;
      break;
    case 'play':
      card = (
        <ModeCard pal={pal} last10={left > 0 && left <= 10}>
          <View style={s.head}><Prog fg={fg}>{`${rn}・のこり${deck.length}枚`}</Prog><Text style={[s.clock, { color: left <= 10 ? '#e21d27' : fg }]}>{`0:${String(left).padStart(2, '0')}`}</Text></View>
          <View style={{ flex: 1, justifyContent: 'center' }}><Text style={[s.word, { color: fg }]} adjustsFontSizeToFit minimumFontScale={0.45} numberOfLines={[...(deck[0] || '')].length <= 10 ? 1 : 2}>{deck[0]}</Text></View>
          <Note fg={fg}>{rt}</Note>
          {score}
        </ModeCard>
      );
      controls = (
        <View style={s.row}>
          <View style={{ flex: 1 }}><Outline fg={pal.fg} label="パス（山の下へ）" onPress={() => { setDeck((d) => [...d.slice(1), d[0]]); play('flip'); }} /></View>
          <View style={{ flex: 1 }}><BigButton pal={pal} label="当たった！" onPress={() => {
            const d = deck.slice(1);
            setDeck(d); setGot(got + 1); setPts((p) => p.map((row, k) => (k === team ? row.map((x, j) => (j === round - 1 ? x + 1 : x)) : row)));
            play('pinpon'); Haptics.selectionAsync().catch(() => {});
            if (!d.length) endTurn(d);
          }} /></View>
        </View>
      );
      break;
    case 'time':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${members[last].name}の番おわり`}</Prog>
          <Text style={[s.big, { color: fg }]}>{`${got}枚`}</Text>
          <Note fg={fg}>{`のこり${deck.length}枚。次は${TN(team)}`}</Note>
          {score}
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`次の人（${members[player].name}）へ`} onPress={() => setPhase('ready')} />;
      break;
    case 'roundEnd':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${round}回目おわり`}</Prog>
          <Text style={[s.lead, { color: fg }]}>{round < 3 ? `次は「${RULE[round][0]}」。同じ札やで` : '3回とも終わった'}</Text>
          {score}
          <Note fg={fg}>{[0, 1].map((k) => `${TN(k)}：${pts[k].map((x, j) => (j < round ? x : '-')).join(' / ')}`).join('\n')}</Note>
        </ModeCard>
      );
      controls = round < 3 ? <BigButton pal={pal} label={`${round + 1}回目へ`} onPress={() => start(round + 1)} /> : <BigButton pal={pal} label="結果を見る" onPress={() => { setPhase('final'); play('fanfare'); sealHit('round3'); }} />;
      break;
    case 'final': {
      const a = sum(0), b = sum(1), lose = a === b ? -1 : a < b ? 0 : 1;
      card = (
        <ModeCard pal={pal} center bg={lose >= 0 ? '#1a0606' : undefined} edge={lose >= 0 ? '#e21d27' : undefined}>
          <Prog fg={lose >= 0 ? '#f4f4f5' : fg}>3ラウンド伝言・結果</Prog>
          {score}
          <Text style={[s.result, { color: lose >= 0 ? '#ff7a7a' : T.ok }]}>{lose < 0 ? '引き分け！みんなセーフ' : `${TN(lose)}の負け。${teams[lose].map((i) => members[i].name).join('・')}が罰`}</Text>
        </ModeCard>
      );
      controls = lose >= 0
        ? <BigButton pal={pal} danger label={`${TN(lose)}に罰ガチャ`} onPress={() => { P.draw(teams[lose]); setPhase('batsu'); }} />
        : <RoundEnd pal={pal} next="もう1回" onNext={reset} onEnd={() => finish()} />;
      break;
    }
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！もう1回' : '受け入れてもう1回'} onNext={() => { P.apply(); reset(); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  const who = phase === 'ready' || phase === 'play' ? player : -1;
  return (
    <StageShell pal={pal} members={members} pen={P.pen} doer={who} frame={who >= 0 ? colorOf(who) : C.muted}
      rules={HELP.round3.rules} meta={`3ラウンド伝言・${LEVEL_LABEL[level]}・${round}回目`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls} />
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  clock: { fontFamily: F.display, fontSize: 22 },
  word: { fontFamily: F.display, fontSize: 44, textAlign: 'center' },
  big: { fontFamily: F.display, fontSize: 48, marginVertical: 12 },
  lead: { fontWeight: '900', fontSize: 18, marginVertical: 8, textAlign: 'center' },
  score: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', justifyContent: 'center', marginTop: 8 },
  sc: { flex: 1, maxWidth: 160, borderRadius: R.md, borderWidth: 2, padding: 8, flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline', gap: 6 },
  scT: { fontWeight: '900', fontSize: 14 },
  scN: { fontFamily: F.display, fontSize: 24 },
  row: { flexDirection: 'row', gap: 8 },
  result: { fontWeight: '900', fontSize: 16, textAlign: 'center', marginTop: 8 },
});
