import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { HurryFrame } from '../components/Fx';
import { useHurry } from '../lib/useHurry';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { useKeepAwake } from 'expo-keep-awake';
import { Tap } from '../components/Tap';
import { BigButton, penWho, DeckStack, Frame, GachaCard, RulesSheet, ScoreBar, AcceptButton } from '../components/Stage';
import { CountCard, CountHint, HandWho, IntroCard, Lead, LevelBox, ModeCard, NameTiles, Note, Outline, Prog, Roulette } from '../components/ModeParts';
import { useReady } from '../lib/useReady';
import { HELP } from '../lib/help';
import GameMenu from '../components/GameMenu';
import { Decks } from '../lib/game';
import { play } from '../lib/sound';
import { load, save } from '../lib/storage';
import { useCountdown } from '../lib/useCountdown';
import { newStats, type Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, alpha, colorOf, R } from '../theme';
import type { GachaItem, Level, Member, Night } from '../types';
import { batsuCue } from '../lib/fx';

type Props = {
  members: Member[];
  level: Level;
  night: Night;
  onQuit: () => void;
  onSettings: () => void;
  onFinish: (pen: number[], turns: number, stats: Stats, words?: string[], scores?: number[]) => void;
};
type Phase = 'intro' | 'roul' | 'hand' | 'act' | 'timeup' | 'over' | 'low' | 'end';
const SECS = [30, 60, 90];
const LV_DESC: Record<Level, string> = { yurume: 'かんたんなお題', futsu: 'ふつうのお題', jigoku: 'むずいお題' };


/** 早押しジェスチャー：演じる人だけお題を見て体で伝える。当てた人と演じた人に1点。全員演じたら最下位が罰 */
export default function GestureScreen({ members, level, night, onQuit, onSettings, onFinish }: Props) {
  useKeepAwake();
  const pal = STAGE[level];
  const fg = pal.cardFg;
  const ready = useReady();
  const n = members.length;
  const decks = useRef(new Decks()).current;
  decks.night = night;
  decks.level = level;
  const [phase, setPhase] = useState<Phase>('intro');
  const [sec, setSec] = useState(60);
  const [actor, setActor] = useState(0);
  const [acted, setActed] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [word, setWord] = useState(() => decks.gesture(level, night, members));
  const [got, setGot] = useState(0);
  const [last, setLast] = useState<number | null>(null);
  const [turnHits, setTurnHits] = useState<number[]>(() => Array(n).fill(0)); // このターンで当てた数
  const [score, setScore] = useState<number[]>(() => Array(n).fill(0));
  const [pen, setPen] = useState<number[]>(() => Array(n).fill(0));
  const [correct, setCorrect] = useState(0);
  const [gacha, setGacha] = useState<GachaItem[]>([]);
  const stats = useRef<Stats>(newStats(n)).current;
  const [menu, setMenu] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const clock = useCountdown(() => {
    setPhase('timeup');
    play('timeup');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  });
  const hurry = useHurry(clock.left, phase === 'act');
  useEffect(() => {
    load<number>('nd_gs_sec', 60).then((v) => SECS.includes(v) && setSec(v));
  }, []);

  const go = () => {
    setGot(0);
    setLast(null);
    setTurnHits(Array(n).fill(0));
    setWord(decks.gesture(level, night, members));
    setPhase('act');
    clock.start(sec);
  };
  const hit = (i: number) => {
    setScore((s) => s.map((v, j) => (j === i || j === actor ? v + 1 : v)));
    setGot(got + 1);
    setTurnHits((t) => t.map((v, j) => (j === i ? v + 1 : v)));
    setCorrect(correct + 1);
    setLast(i);
    setWord(decks.gesture(level, night, members));
    play('pinpon');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };
  const nextActor = () => {
    if (acted + 1 >= n) return setPhase('over');
    setActed(acted + 1);
    setActor((actor + 1) % n);
    setPhase('hand');
  };
  // 1人終わるごとに罰：ノルマ（持ち時間15秒ごとに1問）に届かへんかったら演じた人、届いたら当てた数が一番少ない人
  const quota = Math.max(1, Math.round(sec / 15));
  const turnLosers = (): { why: 'quota' | 'few' | 'safe'; who: number[]; min: number } => {
    if (got < quota) return { why: 'quota', who: [actor], min: 0 };
    if (n === 2) return { why: 'safe', who: [], min: 0 }; // 2人：ノルマ達成なら2人ともセーフ（当てる人は1人しかおらんので）
    const guessers = members.map((_, i) => i).filter((i) => i !== actor);
    const m = Math.min(...guessers.map((i) => turnHits[i]));
    return { why: 'few', who: guessers.filter((i) => turnHits[i] === m), min: m };
  };
  const doLow = () => {
    const L = turnLosers();
    const items = L.who.map((i) => ({ i, n: 1, ...decks.batsu(members, i) }));
    setGacha(items);
    setPhase('low');
    batsuCue(items, members);
  };
  const accept = () => {
    const np = pen.slice();
    gacha.forEach((x) => {
      if (x.lucky) { if (!x.practice) stats.lucky[x.i]++; }
      else {
        np[x.i] += x.n;
        const w = x.i === actor && got < quota ? 'gquota' : 'glow';
        stats.why[x.i][w] = (stats.why[x.i][w] ?? 0) + x.n;
      }
    });
    setPen(np);
    nextActor();
  };
  const finish = () => {
    clock.stop();
    onFinish(pen, correct, stats, undefined, score);
  };

  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="gesture" tag={`${n}人`}>
          <LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」：${LV_DESC[level]}`} note={night && !members.some((m) => m.ng) ? `${night === 'shinya' ? '深夜' : '夜'}モードのお題も出る` : undefined} />
          <Text style={[s.small, { color: fg, fontWeight: '900' }]}>1人の持ち時間</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {SECS.map((v) => (
              <Tap key={v} onPress={() => { setSec(v); save('nd_gs_sec', v); }} style={[s.sec, { borderColor: alpha('#111214', 0.25) }, sec === v && { backgroundColor: fg, borderColor: fg }]}>
                <Text style={[s.secText, { color: sec === v ? pal.cardBg : fg }]}>{v}秒</Text>
              </Tap>
            ))}
          </View>
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="最初の人を決める" onPress={() => { setPicked(null); setPhase('roul'); }} />;
      break;
    case 'roul':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>最初に演じる人は…</Prog>
          <Roulette members={members} fg={fg} tick={() => play('tick')} onDone={(i) => { setPicked(i); setActor(i); play('coin'); }} />
          <Lead fg={fg}>{picked != null ? `${members[picked].name}から演じる！` : 'ルーレット中…'}</Lead>
        </ModeCard>
      );
      controls = picked == null ? <CountHint pal={pal}>ルーレット中</CountHint> : <BigButton pal={pal} label={`${members[picked].name}から始める`} onPress={() => setPhase('hand')} />;
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`演じる人 ${acted + 1} / ${n}`}</Prog>
          <HandWho members={members} i={actor} sub="が演じる番" fg={fg} />
          <Note fg={fg}>{`スマホを${members[actor].name}に渡して。\nお題は${members[actor].name}だけが見る`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`3・2・1でスタート（${sec}秒）`} onPress={() => ready.run(go)} />;
      break;
    case 'act':
      card = (
        <ModeCard pal={pal} center bg={word.night ? '#1c1328' : undefined} edge={word.night === 'shinya' ? C.deep : word.night ? C.night : undefined}>
          <Text style={[s.timer, { color: clock.left <= 10 ? '#ff3b3b' : word.night ? '#f1e8ff' : fg }]}>{clock.left}</Text>
          <Prog fg={word.night ? '#f1e8ff' : fg}>{`${members[actor].name}だけ見て、体で伝えろ`}</Prog>
          <Text style={[s.word, { color: word.night ? '#f1e8ff' : fg }]} adjustsFontSizeToFit numberOfLines={2}>{word.text}</Text>
          <Note fg={word.night ? '#f1e8ff' : fg}>{`正解 ${got}問${last != null && got ? `（さっきは${members[last].name}）` : ''}`}</Note>
        </ModeCard>
      );
      controls = (
        <View style={{ gap: 12 }}>
          <Text style={[s.q, { color: pal.fg }]}>当てたのは？<Text style={{ color: pal.muted, fontSize: 13 }}>　タップで1点</Text></Text>
          <NameTiles members={members} list={members.map((_, i) => i).filter((i) => i !== actor)} fg={pal.fg} count={(i) => `${score[i]}点`} onPress={hit} />
          <Outline label="パス（次のお題）" fg={pal.fg} onPress={() => { setWord(decks.gesture(level, night, members)); play('tick'); }} style={{ flex: 0 }} />
        </View>
      );
      break;
    case 'timeup':
      card = (
        <ModeCard pal={pal} center>
          <Lead fg={fg}>タイムアップ！</Lead>
          {(() => {
            const L = turnLosers();
            const ok = L.why !== 'quota';
            return (
              <>
                <View style={[s.quota, { backgroundColor: alpha('#888888', 0.12) }]}>
                  <Text style={[s.small, { color: fg, opacity: 0.65 }]}>{`ノルマ ${quota}問`}</Text>
                  <Text style={[s.timer, { color: fg, fontSize: 56, lineHeight: 66 }]}>{got}<Text style={{ fontSize: 17 }}>問正解</Text></Text>
                  <Text style={[s.quotaRes, { color: ok ? '#1f9d55' : '#ff3b3b' }]}>{ok ? '達成！' : `未達成…あと${Math.max(0, quota - got)}問`}</Text>
                </View>
                <Note fg={fg}>{L.why === 'safe' ? 'ノルマ達成！2人ともセーフ' : ok ? `当てた数が一番少ない${L.who.map((i) => members[i].name).join('・')}に罰（${L.min}問）` : `ノルマに届かへんかったので、演じた${members[actor].name}に罰`}</Note>
              </>
            );
          })()}
        </ModeCard>
      );
      controls = turnLosers().why === 'safe' ? <BigButton pal={pal} label="セーフ！次へ" onPress={nextActor} /> : <BigButton pal={pal} danger {...penWho(turnLosers().who.map((i) => members[i].name), '罰ガチャ')} onPress={doLow} />;
      break;
    case 'over':
    case 'end': {
      const rows = members.map((m, i) => ({ m, i, v: score[i] })).sort((a, b) => b.v - a.v);
      card = (
        <ModeCard pal={pal}>
          <Text style={[s.title, { color: fg }]}>全員演じた！</Text>
          <View style={{ flex: 1, justifyContent: 'center', gap: 8 }}>
            {rows.map((r) => (
              <View key={r.i} style={[s.row, { borderLeftColor: colorOf(r.i), backgroundColor: alpha('#888888', 0.12) }]}>
                <Text style={[s.rowName, { color: fg }]} numberOfLines={1}>{r.m.name}</Text>
                <Text style={[s.rowV, { color: fg }]}>{r.v}点</Text>
              </View>
            ))}
          </View>
          <Text style={[s.small, { color: fg }]}>全員演じ終わった！罰は1人ずつもう済んでる</Text>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="結果発表" onPress={finish} />;
      break;
    }
    case 'low':
      card = (
        <DeckStack pal={pal} minHeight={0}>
          <GachaCard pal={pal} members={members} items={gacha} />
        </DeckStack>
      );
      controls = <AcceptButton pal={pal} lucky={!!(gacha.every((x) => x.lucky))} n={gacha.length} next={`${acted + 1 >= n ? '点数を見る' : `次は${members[(actor + 1) % n].name}が演じる`}`} onPress={accept} />;
      break;
  }
  if (ready.count) {
    card = <CountCard pal={pal} n={ready.count} fg={fg} prog={`${members[actor].name}、構えて…`} note="0になったらお題が出る" />;
    controls = <CountHint pal={pal}>まだお題は出えへんで</CountHint>;
  }

  return (
    <View style={{ flex: 1, backgroundColor: pal.bg }}>
      <View style={[s.wrap, flipped && { transform: [{ rotate: '180deg' }] }]}>
        <ScoreBar onEnd={finish} pal={pal} members={members} pen={pen} rev={Array(n).fill(false)} doer={phase === 'intro' ? -1 : actor} onMenu={() => setMenu(true)} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
        <View style={{ flex: 1 }}>{card}</View>
        {controls}
      </View>
      <Frame color={phase === 'intro' ? C.muted : colorOf(actor)} />
      <HurryFrame on={hurry} />
      <RulesSheet visible={rulesOpen} custom={HELP.gesture.rules} onClose={() => setRulesOpen(false)} />
      <GameMenu
        visible={menu}
        meta={`早押しジェスチャー・${LEVEL_LABEL[level]}・${correct}問正解`}
        rulesSub="このモードの遊び方"
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        onRules={() => setRulesOpen(true)}
        onEnd={finish}
        onSettings={onSettings}
        onQuit={() => { clock.stop(); onQuit(); }}
        onClose={() => setMenu(false)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  quota: { alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 24, borderRadius: R.lg },
  quotaRes: { fontFamily: F.display, fontSize: 24 },
  wrap: { flex: 1, padding: 16, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  title: { fontFamily: F.display, fontSize: 24 },
  how: { fontSize: 17, fontWeight: '700', lineHeight: 24 },
  small: { fontSize: 13, fontWeight: '700', opacity: 0.7, lineHeight: 18 },
  lvBox: { borderRadius: R.md, paddingVertical: 12, paddingHorizontal: 16, gap: 2 },
  lvText: { fontSize: 15, fontWeight: '900' },
  sec: { flex: 1, borderWidth: 1.5, borderRadius: R.md, paddingVertical: 12, alignItems: 'center' },
  secText: { fontWeight: '900', fontSize: 15 },
  timer: { fontFamily: F.display, fontSize: 56, lineHeight: 74 },
  word: { fontFamily: F.display, fontSize: 56, lineHeight: 60, textAlign: 'center' },
  q: { fontSize: 15, fontWeight: '900' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 16, borderRadius: R.lg, borderLeftWidth: 6 },
  rowName: { fontWeight: '900', fontSize: 17, flexShrink: 1 },
  rowV: { fontFamily: F.display, fontSize: 24 },
});
