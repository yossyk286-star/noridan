import { useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { IntroCard, LevelBox, ModeCard, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { Tap } from '../components/Tap';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { bigBoom } from '../lib/fx';
import { usePrefs } from '../lib/prefs';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, STAGE, alpha, colorOf, T, textOn, R } from '../theme';
import type { Level, Member, Night } from '../types';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'play' | 'boom' | 'batsu';
const TILES: Record<Level, number> = { yurume: 20, futsu: 12, jigoku: 8 };
const rnd = (n: number) => Math.floor(Math.random() * n);

/** ロシアンタップ：パネルを順番に1枚ずつめくる。1枚だけ爆弾で、めくった人が罰（地獄度でパネルの数が減る） */
export default function RtapScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'rtap');
  const tiles = TILES[level];
  const [phase, setPhase] = useState<Phase>(skipIntro ? 'play' : 'intro');
  const [round, setRound] = useState(1);
  const [who, setWho] = useState(0);
  const [bomb, setBomb] = useState(() => rnd(tiles));
  const [open, setOpen] = useState<number[]>([]);
  const [turns, setTurns] = useState(0);
  // 駆け引きあり：1人1回だけパス。パスされた次の人はパスで返されへん
  const { gamble } = usePrefs();
  const passes = useRef<number[]>(Array(n).fill(1));
  const [recv, setRecv] = useState(-1);
  const [passedBy, setPassedBy] = useState(-1);
  const canPass = !!gamble && phase === 'play' && passes.current[who] > 0 && recv !== who && tiles - open.length > 2;
  const pass = () => {
    if (!canPass) return;
    passes.current[who] = 0;
    const nx = (who + 1) % n;
    setPassedBy(who);
    setRecv(nx);
    setWho(nx);
    play('flip');
  };

  const newRound = (r: number) => {
    setRound(r);
    setWho((r - 1) % n);
    setBomb(rnd(tiles));
    setOpen([]);
    passes.current = Array(n).fill(1);
    setRecv(-1);
    setPassedBy(-1);
    setPhase('play');
  };
  const tap = (t: number) => {
    if (phase !== 'play' || open.includes(t)) return;
    setOpen([...open, t]);
    setTurns((x) => x + 1);
    if (t === bomb) {
      setPhase('boom');
      bigBoom(); // 爆弾パスと同じ大爆発（光る→火の玉→破片→画面がガタガタ、約2秒）
    } else {
      play('pop');
      setWho((who + 1) % n);
      setRecv(-1);
      setPassedBy(-1);
    }
  };
  const finish = (p: number[] = P.pen) => onFinish(p, turns, P.stats);

  const pal = STAGE[level];
  const fg = pal.cardFg;
  // 案50 パネルは札の真ん中に大きく（空いてる所に収まる一番大きいサイズ）
  const cols = tiles <= 12 ? 3 : 4;
  const rows = Math.ceil(tiles / cols);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const GAP = 10;
  const size = area.w ? Math.max(48, Math.floor(Math.min((area.w - GAP * (cols - 1)) / cols, (area.h - GAP * (rows - 1)) / rows))) : 0;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="rtap" tag={`${n}人`}>
          <LevelBox pal={pal} text={`地獄度は「${LEVEL_LABEL[level]}」：パネル${tiles}枚の中に爆弾が1つ${gamble ? '。1人1回だけパスできる' : ''}`} />
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="スタート" onPress={() => newRound(1)} />;
      break;
    case 'play':
    case 'boom': {
      const boom = phase === 'boom';
      card = (
        <ModeCard pal={pal} center bg={boom ? '#1a0606' : undefined} edge={boom ? '#e8202a' : undefined}>
          <Prog fg={boom ? '#f7f3ea' : fg}>{`第${round}回戦・残り${tiles - open.length}枚`}</Prog>
          <Text style={[s.who, { color: boom ? textOn(T.dangerBright, fg) : fg }]}>{boom ? `${members[who].name}がドカン！` : `${members[who].name}の番。1枚めくって`}</Text>
          <View style={{ flex: 1, alignSelf: 'stretch', justifyContent: 'center' }} onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {!!size && <View style={[s.grid, { width: size * cols + GAP * (cols - 1), alignSelf: 'center', gap: GAP }]}>
            {Array.from({ length: tiles }, (_, t) => {
              const o = open.includes(t);
              const b = t === bomb && (o || boom);
              return (
                <Tap key={t} onPress={() => tap(t)} disabled={o || boom} style={[s.tile, { width: size, borderRadius: R.xl, backgroundColor: b ? '#ff3b3b' : o ? alpha('#888888', 0.12) : alpha(colorOf(who), 0.25), borderStyle: o ? 'dashed' : 'solid' }]}>
                  {b ? <Icon name="bomb" color="#fff" size={size * 0.5} /> : o ? <Icon name="cup" color="#8d857a" size={size * 0.42} /> : <Text style={[s.tileText, { fontSize: Math.round(size * 0.42) }]}>?</Text>}
                </Tap>
              );
            })}
          </View>}
          </View>
        </ModeCard>
      );
      const passNote = gamble ? (recv === who ? `${members[passedBy >= 0 ? passedBy : (who + n - 1) % n].name}からパスされた。この番はパスで返せへん` : canPass ? 'パスは1人1回。使いどころを考えて' : '') : '';
      controls = boom ? (
        <BigButton pal={pal} danger label={`${members[who].name}に罰ガチャ`} onPress={() => { P.draw([who]); setPhase('batsu'); }} />
      ) : (
        <View style={{ gap: 8 }}>
          {canPass && (
            <Tap onPress={pass} style={s.pass}>
              <Text style={[s.passText, { color: pal.fg }]}>{`1回だけパスして${members[(who + 1) % n].name}へ`}</Text>
            </Tap>
          )}
          <Text style={[s.hint, { color: pal.muted }]}>{passNote || '1枚だけ爆弾。めくった人が罰'}</Text>
        </View>
      );
      break;
    }
    case 'batsu':
      card = (
        <DeckStack pal={pal} minHeight={0}>
          <GachaCard pal={pal} members={members} items={P.gacha} />
        </DeckStack>
      );
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！もう1回戦' : '受け入れてもう1回戦'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  return (
    <StageShell
      pal={pal} members={members} pen={P.pen} doer={phase === 'play' ? who : -1} frame={phase === 'intro' ? C.muted : phase === 'boom' ? '#ff2a2a' : colorOf(who)}
      rules={HELP.rtap.rules} meta={`ロシアンタップ・${LEVEL_LABEL[level]}・${round}回戦`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls}
    />
  );
}

const s = StyleSheet.create({
  who: { fontSize: 17, fontWeight: '900', marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', width: '100%' },
  tile: { aspectRatio: 1, borderRadius: R.lg, borderWidth: 3, borderColor: 'rgba(136,136,136,0.35)', alignItems: 'center', justifyContent: 'center' },
  tileText: { fontFamily: F.display, fontSize: 24, color: '#141210' },
  hint: { textAlign: 'center', fontSize: 13, fontWeight: '700' },
  pass: { minHeight: 54, borderRadius: R.lg, borderWidth: 2, borderColor: 'rgba(247,243,234,0.2)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  passText: { fontWeight: '900', fontSize: 17 },
});
