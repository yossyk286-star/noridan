import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { Vibration } from '../lib/vibe';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { HandWho, IntroCard, LevelBox, ModeCard, Note, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { useHold } from '../components/Reveal';
import { play } from '../lib/sound';
import { usePrefs } from '../lib/prefs';
import { Tap } from '../components/Tap';
import { Icon } from '../components/Icon';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, ROLE, STAGE, colorOf, R } from '../theme';
import type { Level, Member, Night } from '../types';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'guess' | 'reveal' | 'batsu';
/** これだけ続いたあとに外したら罰2倍 */
const X2: Record<Level, number> = { yurume: 99, futsu: 5, jigoku: 3 };
/** 駆け引きあり：1人の番の連続でこれだけ行ったあとに外したら罰2倍 */
const X2G: Record<Level, number> = { yurume: 99, futsu: 3, jigoku: 2 };
const SUITS = ['♠', '♥', '♦', '♣'];
const face = (v: number) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' } as Record<number, string>)[v] ?? String(v);
const rnd = (n: number) => Math.floor(Math.random() * n);

function PlayCard({ v, suit, dim }: { v: number; suit: number; dim?: boolean }) {
  const red = suit === 1 || suit === 2;
  return (
    <View style={[s.card, dim && { opacity: 0.55, transform: [{ scale: 0.9 }] }]}>
      <Text style={[s.suit, red && { color: '#e8202a' }]}>{SUITS[suit]}</Text>
      <Text style={[s.face, red && { color: '#e8202a' }]}>{face(v)}</Text>
    </View>
  );
}

/** ハイ&ロー：次のカードが今より大きいか小さいかを当てる。当たったら次の人。外したら罰（続いた回数が多いと罰2倍） */
export default function HiloScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'hilo');
  const H = useHold();
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(1);
  const [who, setWho] = useState(0);
  const [cur, setCur] = useState({ v: 7, s: 0 });
  const [next, setNext] = useState({ v: 7, s: 0 });
  const [up, setUp] = useState(true);
  const [ok, setOk] = useState(true);
  const [same, setSame] = useState(false);
  const [streak, setStreak] = useState(0);
  const [x, setX] = useState(1);
  const [turns, setTurns] = useState(0);
  const hits = useRef<number[]>(Array(n).fill(0)).current;
  // 駆け引きあり：当たったあと「続ける」か「降りる」。降りたらここまでの連続が点になる
  const { gamble } = usePrefs();
  const pts = useRef<number[]>(Array(n).fill(0)).current;
  const [bank, setBank] = useState({ who: -1, v: 0 });
  useEffect(() => {
    if (skipIntro) newRound(1);
  }, []);

  const newRound = (r: number) => {
    setRound(r);
    setWho((r - 1) % n);
    setCur({ v: 1 + rnd(13), s: rnd(4) });
    setStreak(0);
    setBank({ who: -1, v: 0 });
    setPhase('guess');
  };
  const goNext = () => {
    setCur(next);
    setWho((who + 1) % n);
    if (gamble) setStreak(0); // 連続は1人の番ごとに数え直す
    setPhase('guess');
  };
  const cont = () => {
    setCur(next);
    play('flip');
    setPhase('guess');
  };
  const stop = () => {
    pts[who] += streak;
    setBank({ who, v: streak });
    play('coin');
    goNext();
  };
  const guess = (u: boolean) => {
    const nx = { v: 1 + rnd(13), s: rnd(4) };
    const sm = nx.v === cur.v;
    const good = sm ? level !== 'jigoku' : u ? nx.v > cur.v : nx.v < cur.v;
    setNext(nx);
    setBank({ who: -1, v: 0 });
    setUp(u);
    setSame(sm);
    setOk(good);
    setTurns((t) => t + 1);
    // 1枚ごとにためると間延びするので、すぐめくる
    if (good) {
      setStreak(streak + 1);
      hits[who]++;
      play('pinpon');
    } else {
      setX(streak >= (gamble ? X2G : X2)[level] ? 2 : 1);
      play('boom');
      Vibration.vibrate([0, 120, 60, 200]);
    }
    setPhase('reveal');
  };
  const finish = (p: number[] = P.pen) => {
    P.stats.hiloHits = hits.slice();
    onFinish(p, turns, P.stats);
  };

  const pal = STAGE[level];
  const fg = pal.cardFg;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="hilo" tag={`${n}人`}>
          <LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」：${gamble ? (level === 'jigoku' ? '同じ数字もアウト。当たったら続けるか降りるか選べる。2連続のあとに外したら罰2倍' : level === 'futsu' ? '当たったら続けるか降りるか選べる。3連続のあとに外したら罰2倍' : '当たったら続けるか降りるか選べる。同じ数字はセーフ') : level === 'jigoku' ? '同じ数字もアウト。3連続のあとに外したら罰2倍' : level === 'futsu' ? '5連続のあとに外したら罰2倍' : '同じ数字はセーフ'}`} />
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="スタート" onPress={() => newRound(1)} />;
      break;
    case 'guess':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`第${round}回戦・${streak}連続中`}</Prog>
          <HandWho members={members} i={who} sub="の番" fg={fg} />
          {gamble && (
            <View style={s.dots}>
              {Array.from({ length: 5 }, (_, k) => <View key={k} style={[s.dot, { backgroundColor: k < streak ? ROLE.info : 'rgba(136,136,136,0.25)' }]} />)}
            </View>
          )}
          <View style={s.row}>
            <PlayCard v={cur.v} suit={cur.s} />
            <View style={[s.card, s.back]}>
              <Text style={s.backText}>?</Text>
            </View>
          </View>
          <Note fg={fg}>{`次のカードは${face(cur.v)}より大きい？小さい？${level === 'jigoku' ? '（同じ数字はアウト）' : '（同じ数字はセーフ）'}`}</Note>
          {gamble && (
            <Note fg={fg}>{`${bank.who >= 0 && bank.v ? `${members[bank.who].name}が降りて${bank.v}点ゲット。` : ''}貯めた点：${members.map((m, i) => `${m.name} ${pts[i]}`).join('・')}`}</Note>
          )}
        </ModeCard>
      );
      controls = (
        <View style={s.btnRow}>
          {/* 案53 ロー＝青で↓、ハイ＝赤で↑。下に「○より小さい／大きい」 */}
          <Tap feel="puni" onPress={() => guess(false)} accessibilityLabel={`ロー、${face(cur.v)}より小さい`} style={[s.hlBtn, { backgroundColor: '#2f7de1' }]}>
            <Icon name="down" color="#fff" size={26} />
            <Text style={s.hlBtnT}>ロー</Text>
            <Text style={s.hlBtnS}>{`${face(cur.v)}より小さい`}</Text>
          </Tap>
          <Tap feel="puni" onPress={() => guess(true)} accessibilityLabel={`ハイ、${face(cur.v)}より大きい`} style={[s.hlBtn, { backgroundColor: '#e8202a' }]}>
            <Icon name="up" color="#fff" size={26} />
            <Text style={s.hlBtnT}>ハイ</Text>
            <Text style={s.hlBtnS}>{`${face(cur.v)}より大きい`}</Text>
          </Tap>
        </View>
      );
      break;
    case 'reveal':
      card = (
        <ModeCard pal={pal} center bg={ok ? undefined : '#1a0606'} edge={ok ? undefined : '#e8202a'}>
          <Prog fg={ok ? fg : '#f7f3ea'}>{`${members[who].name}は「${up ? 'ハイ' : 'ロー'}」`}</Prog>
          <View style={s.row}>
            <PlayCard v={cur.v} suit={cur.s} dim />
            <PlayCard v={next.v} suit={next.s} />
          </View>
          <Text style={[s.verdict, { color: ok ? '#1f9d55' : '#ff2a2a' }]}>{ok ? (same ? '同じでセーフ' : '当たり！') : same ? '同じでアウト' : 'ハズレ！'}</Text>
          <Note fg={ok ? fg : '#f7f3ea'}>{ok ? `${streak}連続` : `${streak}連続で止まった${x > 1 ? '（罰2倍）' : gamble && streak ? `（貯めた${streak}点はゼロ）` : ''}`}</Note>
        </ModeCard>
      );
      controls = ok && gamble ? (
        <View style={{ gap: 8 }}>
          <BigButton pal={pal} label="続ける（もう1枚）" onPress={cont} />
          <Tap onPress={stop} style={s.stop}>
            <Text style={[s.stopText, { color: pal.fg }]}>{`降りる（ここまでの${streak}点をもらう）`}</Text>
            <Text style={[s.stopSub, { color: pal.muted }]}>{`外したら点はゼロ＋罰。${X2G[level] < 99 ? `${X2G[level]}連続のあとは罰2倍` : 'ゆるめは罰2倍なし'}`}</Text>
          </Tap>
        </View>
      ) : ok ? (
        <BigButton pal={pal} label={`次は${members[(who + 1) % n].name}`} onPress={goNext} />
      ) : (
        <BigButton pal={pal} danger label={`${members[who].name}に罰ガチャ`} onPress={() => { P.draw([who], x); setPhase('batsu'); }} />
      );
      break;
    case 'batsu':
      card = (
        <DeckStack pal={pal} minHeight={0}>
          <GachaCard pal={pal} members={members} items={P.gacha} />
        </DeckStack>
      );
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！もう1回戦' : '受け入れてもう1回戦'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  // ため（ドラムロール）の間は判定を出さへん
  const hv = H.view(pal);
  if (hv) { card = hv.card; controls = hv.controls; }
  return (
    <StageShell
      pal={pal} members={members} pen={P.pen} doer={phase === 'guess' ? who : -1} frame={phase === 'intro' ? C.muted : phase === 'reveal' && !ok ? '#ff2a2a' : colorOf(who)}
      rules={HELP.hilo.rules} meta={`ハイ&ロー・${LEVEL_LABEL[level]}・${round}回戦`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls}
    />
  );
}

const s = StyleSheet.create({
  hlBtn: { flex: 1, minHeight: 88, borderRadius: R.lg, borderWidth: 2.5, borderColor: '#141210', borderBottomWidth: 6, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 8 },
  hlBtnT: { color: '#fff', fontSize: 22, fontWeight: '900' },
  hlBtnS: { color: '#fff', fontSize: 14, fontWeight: '900' },
  row: { flexDirection: 'row', gap: 16, justifyContent: 'center', alignItems: 'center', marginVertical: 8 },
  card: { width: 104, aspectRatio: 5 / 7, borderRadius: R.lg, backgroundColor: '#fff', borderWidth: 3, borderColor: '#141210', alignItems: 'center', justifyContent: 'center' },
  suit: { position: 'absolute', top: 6, left: 8, fontSize: 20, color: '#141210' },
  face: { fontFamily: F.display, fontSize: 56, lineHeight: 64, color: '#141210' },
  back: { backgroundColor: '#e8202a' },
  backText: { fontFamily: F.display, fontSize: 56, color: '#fff' },
  verdict: { fontFamily: F.display, fontSize: 30, lineHeight: 42 },
  btnRow: { flexDirection: 'row', gap: 12 },
  dots: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7 },
  stop: { minHeight: 54, borderRadius: R.lg, borderWidth: 2, borderColor: 'rgba(247,243,234,0.2)', alignItems: 'center', justifyContent: 'center', padding: 12 },
  stopText: { fontWeight: '900', fontSize: 17 },
  stopSub: { fontWeight: '700', fontSize: 13, marginTop: 2 },
});
