import { useEffect, useRef, useState } from 'react';
import { sealHit } from '../lib/tonight';
import type React from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Text } from '../components/JaText';
import { Haptics } from '../lib/vibe';
import { Tap } from '../components/Tap';
import { useKeepAwake } from 'expo-keep-awake';
import { BigButton, DeckStack, GachaCard, RoundEnd } from '../components/Stage';
import { HandWho, IntroCard, ModeCard, Note, Prog } from '../components/ModeParts';
import { StageShell, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { CONTENT, Decks, dateOn } from '../lib/game';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, R, STAGE, T, bodyFont, colorOf } from '../theme';
import type { Level, Member, Night } from '../types';
import dare from '../data/dare.json';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'hand' | 'write' | 'read' | 'end' | 'batsu';
type Pack = 'hajime' | 'miuchi';
const QS = dare as unknown as Record<Pack, string[]>;
const shuffle = <X,>(a: X[]) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

/** 12/22 誰が書いた？：お題に1人ずつこっそり答えを書く。1つずつ読んで、誰が書いたか当てる。全員に当てられたら書いた人が罰、誰にもバレへんかったら王様 */
export default function DareScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const P = usePenalty(members, level, night, 'dare');
  const deck = useRef(new Decks()).current;
  const [phase, setPhase] = useState<Phase>('intro');
  const [pack, setPack] = useState<Pack>(CONTENT.shy || dateOn(members) ? 'hajime' : 'miuchi');
  const [round, setRound] = useState(0);
  const [q, setQ] = useState('');
  const [k, setK] = useState(0);
  const [ans, setAns] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [order, setOrder] = useState<number[]>([]);
  const [r, setR] = useState(0);
  const [shown, setShown] = useState(false);
  const [caught, setCaught] = useState<number[]>([]);
  const [king, setKing] = useState<number[]>([]);
  const newRound = (x: number) => { setRound(x); setQ(deck.take('dare_' + pack, QS[pack])); setK(0); setAns(members.map(() => '')); setText(''); setCaught([]); setKing([]); setPhase('hand'); };
  useEffect(() => { if (skipIntro) newRound(1); }, []);
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);
  const write = () => {
    const v = text.trim();
    if (!v) return;
    const a = ans.map((x, i) => (i === k ? v : x));
    setAns(a); setText('');
    play('pop'); Haptics.selectionAsync().catch(() => {});
    if (k + 1 >= n) { setOrder(shuffle(members.map((_, i) => i))); setR(0); setShown(false); setPhase('read'); }
    else { setK(k + 1); setPhase('hand'); }
  };
  const judge = (v: 'all' | 'some' | 'none') => {
    const w = order[r];
    if (v === 'all') { setCaught((c) => [...c, w]); play('buzzer'); } else if (v === 'none') { sealHit('dare'); setKing((c) => [...c, w]); play('fanfare'); } else play('pop');
    setShown(false);
    if (r + 1 >= n) setPhase('end'); else setR(r + 1);
  };

  const pal = STAGE[level];
  const fg = pal.cardFg;
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = (
        <IntroCard pal={pal} mode="dare" tag={`${n}人`}>
          <View style={s.seg}>
            {(['hajime', 'miuchi'] as Pack[]).map((p) => (
              <Tap key={p} style={[s.segBtn, { borderColor: fg }, pack === p && { backgroundColor: fg }]} onPress={() => { setPack(p); play('pop'); }} accessibilityState={{ selected: pack === p }}>
                <Text style={[s.segT, { color: pack === p ? pal.cardBg : fg }]}>{p === 'hajime' ? '初めまして用' : '身内用'}</Text>
              </Tap>
            ))}
          </View>
          <Note fg={fg}>{pack === 'hajime' ? '自分のことだけ書くお題。人のことは聞かへん' : 'この中の誰かのことも書くお題。仲ええ人どうし向け'}</Note>
        </IntroCard>
      );
      controls = <BigButton onBack={onQuit} pal={pal} label="1問目へ" onPress={() => newRound(1)} />;
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`誰が書いた？・第${round}問　${k + 1}/${n}人目`}</Prog>
          <HandWho members={members} i={k} sub="が書く番" fg={fg} />
          <Note fg={fg}>{`スマホを${members[k].name}に渡して。\nほかの人は画面を見たらアカン`}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label={`${members[k].name}です。書く`} onPress={() => setPhase('write')} />;
      break;
    case 'write':
      card = (
        <ModeCard pal={pal}>
          <Prog fg={fg}>{`誰が書いた？・${members[k].name}の番`}</Prog>
          <Text style={[s.lbl, { color: fg }]}>お題</Text>
          <Text style={[s.q, { color: fg }]}>{q}</Text>
          <TextInput value={text} onChangeText={setText} maxLength={20} autoFocus placeholder="答えを書く（20字まで）" placeholderTextColor="#81858e" returnKeyType="done" onSubmitEditing={write} style={[s.input, { color: fg, borderColor: fg }, bodyFont(900)]} />
          <Note fg={fg}>{'ほかの人に見られんように書いてな。\nウソでもOK、バレへんかったら王様'}</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} disabled={!text.trim()} label={`書けた → ${k + 1 < n ? '次の人へ' : '読み上げへ'}`} onPress={write} />;
      break;
    case 'read': {
      const w = order[r] ?? 0;
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`誰が書いた？・答え ${r + 1}/${n}`}</Prog>
          <Text style={[s.qs, { color: fg }]}>{q}</Text>
          <Text style={[s.ans, { color: fg }]} adjustsFontSizeToFit numberOfLines={3}>{`「${ans[w]}」`}</Text>
          {shown
            ? <><Text style={[s.result, { color: fg }]}>{`書いたのは ${members[w].name}`}</Text><Note fg={fg}>何人に当てられた？</Note></>
            : <Note fg={fg}>{'これ誰？せーので指さしてな。\n全員に当てられたら書いた人が罰。誰にもバレへんかったら王様'}</Note>}
        </ModeCard>
      );
      controls = shown
        ? (
          <View style={{ gap: 8 }}>
            <BigButton pal={pal} danger label="全員当てた" onPress={() => judge('all')} />
            <View style={s.row3}>
              <View style={{ flex: 1 }}><BigButton pal={pal} label="何人か当てた" onPress={() => judge('some')} /></View>
              <View style={{ flex: 1 }}><BigButton pal={pal} label="誰も当ててへん" onPress={() => judge('none')} /></View>
            </View>
          </View>
        )
        : <BigButton pal={pal} label="指さした → 書いた人を見る" onPress={() => { setShown(true); play('flip'); }} />;
      break;
    }
    case 'end': {
      const cn = caught.map((i) => members[i].name).join('・');
      card = (
        <ModeCard pal={pal} center bg={caught.length ? '#1a0606' : undefined} edge={caught.length ? '#e21d27' : undefined}>
          <Prog fg={caught.length ? '#f4f4f5' : fg}>{`誰が書いた？・第${round}問の結果`}</Prog>
          {king.length > 0 && <><Text style={[s.result, { color: T.ok }]}>{`王様：${king.map((i) => members[i].name).join('・')}`}</Text><Note fg={caught.length ? '#f4f4f5' : fg}>王様は、好きな人に1つだけ命令してな（その場でできる軽いやつ）</Note></>}
          <Text style={[s.result, { color: caught.length ? '#ff7a7a' : T.ok }]}>{caught.length ? `バレバレ：${cn}` : '全員に当てられた人はおらん。罰なし'}</Text>
        </ModeCard>
      );
      controls = caught.length
        ? <BigButton pal={pal} danger label={`${cn}に罰ガチャ`} onPress={() => { P.draw(caught); setPhase('batsu'); }} />
        : <RoundEnd pal={pal} next="次の問題" onNext={() => newRound(round + 1)} onEnd={() => finish()} />;
      break;
    }
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！次の問題' : '受け入れて次の問題'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  const who = phase === 'hand' || phase === 'write' ? k : -1;
  return (
    <StageShell pal={pal} members={members} pen={P.pen} doer={who} frame={who >= 0 ? colorOf(who) : C.muted}
      rules={HELP.dare.rules} meta={`誰が書いた？・${LEVEL_LABEL[level]}・${round}問`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls} />
  );
}

const s = StyleSheet.create({
  seg: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', marginTop: 8 },
  segBtn: { flex: 1, minHeight: 48, borderWidth: 2, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
  segT: { fontWeight: '900', fontSize: 15 },
  lbl: { fontWeight: '900', fontSize: 12, opacity: 0.7, marginTop: 8 },
  q: { fontFamily: F.display, fontSize: 24, lineHeight: 34, marginVertical: 8 },
  qs: { fontWeight: '900', fontSize: 15, textAlign: 'center' },
  input: { minHeight: 52, borderWidth: 2, borderRadius: R.md, paddingHorizontal: 12, fontSize: 18, marginVertical: 8 },
  ans: { fontFamily: F.display, fontSize: 44, textAlign: 'center', marginVertical: 16 },
  result: { fontWeight: '900', fontSize: 17, textAlign: 'center', marginVertical: 4 },
  row3: { flexDirection: 'row', gap: 6 },
});
