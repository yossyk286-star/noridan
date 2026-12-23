import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { AudioModule, setAudioModeAsync, useAudioStream } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';
import { Text } from '../components/JaText';
import { Icon } from '../components/Icon';
import { Tap } from '../components/Tap';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { HandWho, IntroCard, ModeCard, Note, Prog } from '../components/ModeParts';
import { StageShell, pickView, usePenalty } from '../components/StageShell';
import { Decks } from '../lib/game';
import { HELP } from '../lib/help';
import { cleanClip, playClip, stopClip, type Clip } from '../lib/reverse';
import { play } from '../lib/sound';
import { sealHit } from '../lib/tonight';
import { isClockPaused } from '../lib/useCountdown';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, R, STAGE, T, colorOf } from '../theme';
import type { Level, Member, Night } from '../types';
import gyaku from '../data/gyaku.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'handA' | 'recA' | 'listen' | 'recB' | 'judge' | 'result' | 'batsu';
const WORDS = gyaku as unknown as Record<Level, string[]>;
const SEC = 4;

/**
 * 逆さまものまね：1人がお題を録る → 逆さまに流す → 次の人がまねして録る → それをまた逆さまに。
 * 声はメモリの中だけで、その回が終わったら捨てる（鳴らす時だけ一時ファイルを作って、すぐ消す）
 */
export default function GyakuScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'gyaku');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [word, setWord] = useState('');
  const [left, setLeft] = useState(SEC);
  const [err, setErr] = useState('');
  const [heard, setHeard] = useState(false);
  const [ok, setOk] = useState(false);
  const a = useRef<Clip | null>(null);
  const b = useRef<Clip | null>(null);
  const rec = useRef<{ which: 'a' | 'b'; chunks: Int16Array[]; rate: number } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const busy = useRef(false);
  const alive = useRef(true);
  const iA = (Math.max(1, round) - 1) % n, iB = Math.max(1, round) % n;

  const { stream } = useAudioStream({
    sampleRate: 44100, channels: 1, encoding: 'int16',
    onBuffer: (buf) => {
      const r = rec.current;
      if (!r || isClockPaused()) return;
      const x = new Int16Array(buf.data.slice(0));
      r.rate = buf.sampleRate;
      // 2チャンネルで来るスマホは、左だけ使う
      r.chunks.push(buf.channels > 1 ? x.filter((_, i) => i % buf.channels === 0) : x);
    },
  });
  const closeMic = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    try { stream.stop(); } catch {}
    return setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
  };
  const drop = () => { stopClip(); a.current = null; b.current = null; };
  useEffect(() => {
    alive.current = true;
    if (skipIntro) newRound(1);
    return () => { alive.current = false; const on = !!rec.current; rec.current = null; if (on) closeMic(); drop(); };
  }, []);
  const newRound = (r: number) => { drop(); setRound(r); setWord(deck.take('gyaku_' + level, WORDS[level])); setErr(''); setHeard(false); setPhase('handA'); };

  const record = async (which: 'a' | 'b') => {
    if (busy.current || rec.current) return;
    busy.current = true;
    stopClip();
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!alive.current) return;
      if (!perm?.granted) { setErr('マイクが使えへん。スマホの設定でマイクを許可してな'); return; }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      rec.current = { which, chunks: [], rate: 44100 };
      await stream.start();
      if (!alive.current) { closeMic(); return; }
      setErr('');
      setLeft(SEC);
      setPhase(which === 'a' ? 'recA' : 'recB');
      let l = SEC;
      timer.current = setInterval(() => {
        if (isClockPaused()) return;
        l -= 1;
        setLeft(l);
        if (l <= 0) stopRef.current();
      }, 1000);
    } catch {
      rec.current = null;
      closeMic();
      if (alive.current) setErr('マイクが使えへんかった。もう1回押してな');
    } finally { busy.current = false; }
  };
  const stopRef = useRef(() => {});
  stopRef.current = () => {
    const r = rec.current;
    if (!r) return;
    rec.current = null;
    closeMic().then(() => { if (alive.current) play('pinpon'); });
    const c = cleanClip(r.chunks, r.rate);
    if (!c) { setErr('声が入ってへんかった。もうちょい大きい声で'); setPhase(r.which === 'a' ? 'handA' : 'listen'); return; }
    if (r.which === 'a') { a.current = c; setPhase('listen'); } else { b.current = c; setHeard(false); setPhase('judge'); }
  };
  const judge = (v: boolean) => { drop(); setOk(v); if (v) sealHit('gyaku'); play(v ? 'fanfare' : 'buzzer'); setPhase('result'); };
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);

  const pal = STAGE[level];
  const fg = pal.cardFg;
  const wordBox = <><Text style={[s.lbl, { color: fg }]}>お題</Text><Text style={[s.word, { color: fg }]} adjustsFontSizeToFit numberOfLines={2}>{word}</Text></>;
  const errText = !!err && <Text style={s.err}>{err}</Text>;
  const hear = (label: string, onPress: () => void) => (
    <Tap onPress={onPress} style={s.play}><Icon name="voice" color="#111214" size={28} /><Text style={s.playText}>{label}</Text></Tap>
  );
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = <IntroCard pal={pal} mode="gyaku" tag={`${n}人`}><Note fg={fg}>声を数秒だけ録る。その回が終わったら消して、どこにも送らへん。次にマイクの許可を聞かれる</Note></IntroCard>;
      controls = <BigButton onBack={onQuit} pal={pal} label="1回目へ" onPress={() => newRound(1)} />;
      break;
    case 'handA':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`逆さまものまね・${round}回目`}</Prog>
          <HandWho members={members} i={iA} sub="が録る人" fg={fg} />
          {wordBox}
          <Note fg={fg}>押したらすぐ、声に出して言うてな</Note>
          {errText}
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="お題を言う（録る）" onPress={() => record('a')} />;
      break;
    case 'recA':
    case 'recB':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`録ってる… あと${left}秒`}</Prog>
          <HandWho members={members} i={phase === 'recA' ? iA : iB} sub="の声を録ってる" fg={fg} />
          {phase === 'recA' && wordBox}
          <Note fg={fg}>スマホの下に向かって、はっきりと</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="言い終わった" onPress={() => stopRef.current()} />;
      break;
    case 'listen':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>まねする番</Prog>
          <HandWho members={members} i={iB} sub="がまねする人" fg={fg} />
          {hear('逆さまの音を聞く', () => a.current && playClip(a.current, true))}
          <Note fg={fg}>聞こえた通りに、声でまねしてな。何回聞いてもOK</Note>
          {errText}
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="まねする（録る）" onPress={() => record('b')} />;
      break;
    case 'judge':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${members[iB].name}のまねを、ひっくり返すと…`}</Prog>
          {hear('ひっくり返して聞く', () => { if (b.current) playClip(b.current, true); setHeard(true); })}
          <Tap onPress={() => a.current && playClip(a.current, false)} style={s.link}><Text style={[s.linkText, { color: fg }]}>元の声も聞く</Text></Tap>
          {wordBox}
          <Note fg={fg}>みんなで決めてな。元の言葉に聞こえた？</Note>
        </ModeCard>
      );
      controls = (
        <View style={s.two}>
          <View style={{ flex: 1 }}><BigButton pal={pal} danger disabled={!heard} label="聞こえへん" onPress={() => judge(false)} /></View>
          <View style={{ flex: 1 }}><BigButton pal={pal} disabled={!heard} label="聞こえた！" onPress={() => judge(true)} /></View>
        </View>
      );
      break;
    case 'result': {
      const c = ok ? fg : '#f4f4f5';
      card = (
        <ModeCard pal={pal} center bg={ok ? undefined : '#1a0606'} edge={ok ? undefined : '#e21d27'}>
          <Prog fg={c}>{`お題は「${word}」`}</Prog>
          <Text style={[s.big, { color: c }]}>{ok ? 'お見事！' : 'ざんねん'}</Text>
          <Text style={[s.lead, { color: ok ? T.ok : '#ff7a7a' }]}>{ok ? `${members[iB].name}はセーフ` : `${members[iB].name}が罰`}</Text>
          <Note fg={c}>声はもう消した</Note>
        </ModeCard>
      );
      controls = ok
        ? <RoundEnd pal={pal} next="もう1回" onNext={() => newRound(round + 1)} onEnd={() => finish()} />
        : <BigButton pal={pal} danger label={`${members[iB].name}に罰ガチャ`} onPress={() => { P.draw([iB]); setPhase('batsu'); }} />;
      break;
    }
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！もう1回' : '受け入れてもう1回'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  const pv = phase === 'batsu' ? pickView(pal, members, P.pick, P.choose) : null;
  if (pv) { card = pv.card; controls = pv.controls; }
  const who = phase === 'handA' || phase === 'recA' ? iA : phase === 'listen' || phase === 'recB' ? iB : -1;
  return (
    <StageShell
      pal={pal} members={members} pen={P.pen} doer={who} frame={who >= 0 ? colorOf(who) : phase === 'result' && !ok ? '#ff2a2a' : C.muted}
      rules={HELP.gyaku.rules} meta={`逆さまものまね・${LEVEL_LABEL[level]}・${round}回目`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls}
    />
  );
}

const s = StyleSheet.create({
  lbl: { fontSize: 12, fontWeight: '900', opacity: 0.7, marginTop: 8 },
  word: { fontFamily: F.display, fontSize: 32, lineHeight: 42, textAlign: 'center', marginVertical: 4 },
  play: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 12, minHeight: 72, marginTop: 16, marginBottom: 8, paddingHorizontal: 16, borderRadius: R.lg, backgroundColor: '#4dd4ff' },
  playText: { color: '#111214', fontWeight: '900', fontSize: 20 },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  linkText: { fontSize: 14, fontWeight: '900', textDecorationLine: 'underline' },
  two: { flexDirection: 'row', gap: 8 },
  err: { color: T.dangerBright, fontWeight: '900', fontSize: 14, textAlign: 'center', marginTop: 8 },
  big: { fontFamily: F.display, fontSize: 48, lineHeight: 58, textAlign: 'center', marginTop: 8 },
  lead: { fontWeight: '900', fontSize: 20, textAlign: 'center', marginVertical: 8 },
});
