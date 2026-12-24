import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { Image, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useKeepAwake } from 'expo-keep-awake';
import { Text } from '../components/JaText';
import { BigButton, DeckStack, GachaCard, RoundEnd, penWho } from '../components/Stage';
import { HandWho, IntroCard, ModeCard, Note, Outline, Prog } from '../components/ModeParts';
import { StageShell, pickView, usePenalty } from '../components/StageShell';
import { HELP } from '../lib/help';
import { play } from '../lib/sound';
import { dropFile } from '../lib/tmpfile';
import { sealHit } from '../lib/tonight';
import type { Stats } from '../lib/titles';
import { C, F, LEVEL_LABEL, R, STAGE, T, colorOf } from '../theme';
import type { Level, Member, Night } from '../types';

type Props = { members: Member[]; level: Level; night: Night; onQuit: () => void; onSettings: () => void; onFinish: (pen: number[], turns: number, stats: Stats) => void; skipIntro?: boolean };
type Phase = 'intro' | 'hand' | 'aim' | 'quiz' | 'result' | 'batsu';
type Pic = { uri: string; w: number; h: number };
/** 拡大の段階（Web版の SS_ZOOM と同じ） */
const ZOOM = [7, 4.5, 3, 1.9, 1];
const MARGIN = 0.5 / ZOOM[0];
const inside = (v: number) => Math.max(MARGIN, Math.min(1 - MARGIN, v));
/** わくの真ん中を、拡大の中心に直す。端の方でも、わくで囲んだ所がそのまま最初の1枚になる（Web版の ssOrg と同じ） */
const org = (v: number) => (v - MARGIN) / (1 - 2 * MARGIN);

/** 接写クイズ：1人が近くの物をめっちゃ寄って撮る。拡大した所から少しずつ引いて当てる。写真はその問題が終わったら消す */
export default function SesshaScreen({ members, level, night, onQuit, onSettings, onFinish, skipIntro }: Props) {
  useKeepAwake();
  const n = members.length;
  const win = useWindowDimensions();
  const P = usePenalty(members, level, night, 'sessha');
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [pic, setPic] = useState<Pic | null>(null);
  const picRef = useRef<Pic | null>(null);
  const [at, setAt] = useState({ x: 0.5, y: 0.5 });
  const [z, setZ] = useState(0);
  const [err, setErr] = useState('');
  const [out, setOut] = useState<{ losers: number[]; msg: string; sub: string }>({ losers: [], msg: '', sub: '' });
  const busy = useRef(false);
  const alive = useRef(true);
  const who = (Math.max(1, round) - 1) % n;
  const name = members[who].name;
  const others = members.map((_, i) => i).filter((i) => i !== who);

  const keep = (p: Pic | null) => { dropFile(picRef.current?.uri); picRef.current = p; setPic(p); };
  useEffect(() => {
    alive.current = true;
    if (skipIntro) newRound(1);
    return () => { alive.current = false; dropFile(picRef.current?.uri); picRef.current = null; };
  }, []);
  const newRound = (r: number) => { keep(null); setRound(r); setAt({ x: 0.5, y: 0.5 }); setZ(0); setErr(''); setPhase('hand'); };
  const shoot = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { setErr('カメラが使えへん。スマホの設定でカメラを許可してな'); return; }
      }
      const r = await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.back, quality: 0.85, allowsEditing: false, exif: false });
      const a = r.canceled ? null : r.assets?.[0];
      if (!a?.uri) return;
      if (!alive.current) { dropFile(a.uri); return; }
      keep({ uri: a.uri, w: a.width || 3, h: a.height || 4 });
      setAt({ x: 0.5, y: 0.5 });
      setErr('');
      play('chin');
      setPhase('aim');
    } catch { setErr('写真を撮れへんかった。もう1回やってな'); } finally { busy.current = false; }
  };
  const end = (losers: number[], msg: string, sub: string) => { keep(null); setOut({ losers, msg, sub }); play(losers.length ? 'buzzer' : 'fanfare'); setPhase('result'); };
  const hit = () => {
    if (z === 0) { end([who], '簡単すぎた', `最初の1枚で当てられた ${name} が罰`); return; }
    sealHit('sessha');
    end([], '正解！', 'ちょうどええ問題やった。みんなセーフ');
  };
  const finish = (p: number[] = P.pen) => onFinish(p, round, P.stats);

  const pal = STAGE[level];
  const fg = pal.cardFg;
  // 写真の枠：横は札の中、縦は画面の4割まで
  const ratio = pic ? pic.w / pic.h : 0.75;
  const maxW = Math.min(win.width, 560) - 80, maxH = win.height * 0.42;
  const W = Math.min(maxW, maxH * ratio), H = W / ratio;
  const view = (zoom: number) => pic && (
    <View style={[s.pic, { width: W, height: H }]}>
      <Image source={{ uri: pic.uri }} style={{ position: 'absolute', width: W * zoom, height: H * zoom, left: -org(at.x) * W * (zoom - 1), top: -org(at.y) * H * (zoom - 1) }} />
    </View>
  );
  let card: React.ReactNode = null;
  let controls: React.ReactNode = null;
  switch (phase) {
    case 'intro':
      card = <IntroCard pal={pal} mode="sessha" tag={`${n}人`}><Note fg={fg}>人の顔と、ほかのお客さんは撮らんといてな。写真は1問ごとに消して、どこにも送らへん</Note></IntroCard>;
      controls = <BigButton onBack={onQuit} pal={pal} label="1問目へ" onPress={() => newRound(1)} />;
      break;
    case 'hand':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`接写クイズ・第${round}問`}</Prog>
          <HandWho members={members} i={who} sub="が撮る人" fg={fg} />
          <Note fg={fg}>{'ほかの人は目をつぶってな。\n近くの物を1つ、10cmくらいまで寄って撮る'}</Note>
          {!!err && <Text style={s.err}>{err}</Text>}
          <Note fg={fg}>人の顔・ほかのお客さん・名前や番号が書いてある物は撮らん</Note>
        </ModeCard>
      );
      controls = <BigButton pal={pal} label="カメラを開く" onPress={shoot} />;
      break;
    case 'aim':
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`${name}だけ見て`}</Prog>
          <Pressable onPress={(e) => setAt({ x: inside(e.nativeEvent.locationX / W), y: inside(e.nativeEvent.locationY / H) })} accessibilityLabel="最初に見せる所を選ぶ">
            <View pointerEvents="none">
              {view(1)}
              <View style={[s.aim, { width: W / ZOOM[0], height: H / ZOOM[0], left: (at.x - MARGIN) * W, top: 8 + (at.y - MARGIN) * H }]} />
            </View>
          </Pressable>
          <Note fg={fg}>写真を押すと、最初に見せる所（黄色のわく）が動く</Note>
        </ModeCard>
      );
      controls = (
        <View style={s.two}>
          <Outline fg={pal.fg} label="撮り直す" style={{ flex: 1 }} onPress={shoot} />
          <View style={{ flex: 1 }}><BigButton pal={pal} label="これで出す" onPress={() => { setZ(0); play('jan'); setPhase('quiz'); }} /></View>
        </View>
      );
      break;
    case 'quiz': {
      const last = z >= ZOOM.length - 1;
      card = (
        <ModeCard pal={pal} center>
          <Prog fg={fg}>{`第${round}問・これ何？（${z + 1}/${ZOOM.length}）`}</Prog>
          {view(ZOOM[z])}
          <Note fg={fg}>{z === 0 ? `この1枚で当てられたら ${name} が罰` : last ? 'これで全体。最後のチャンス' : 'わかった人から言うてな'}</Note>
        </ModeCard>
      );
      controls = last ? (
        <View style={{ gap: 8 }}>
          <BigButton pal={pal} label="当たった！" onPress={hit} />
          <View style={s.two}>
            <Outline fg={pal.fg} label="誰もわからん" style={{ flex: 1 }} onPress={() => end(others, '誰もわからん', `${name}の勝ち。当てる側が罰`)} />
            <Outline fg={pal.fg} label="これは無理やろ" style={{ flex: 1 }} onPress={() => end([who], 'これは無理', `全体を見てもわからん写真を撮った ${name} が罰`)} />
          </View>
        </View>
      ) : (
        <View style={s.two}>
          <Outline fg={pal.fg} label="もうちょっと引く" style={{ flex: 1 }} onPress={() => { setZ(z + 1); play('flip'); }} />
          <View style={{ flex: 1 }}><BigButton pal={pal} label="当たった！" onPress={hit} /></View>
        </View>
      );
      break;
    }
    case 'result': {
      const bad = out.losers.length > 0;
      const c = bad ? '#f4f4f5' : fg;
      card = (
        <ModeCard pal={pal} center bg={bad ? '#1a0606' : undefined} edge={bad ? '#e21d27' : undefined}>
          <Prog fg={c}>{`第${round}問の結果`}</Prog>
          <Text style={[s.big, { color: c }]}>{out.msg}</Text>
          <Text style={[s.lead, { color: bad ? '#ff7a7a' : T.ok }]}>{out.sub}</Text>
          <Note fg={c}>写真はもう消した</Note>
        </ModeCard>
      );
      controls = bad
        ? <BigButton pal={pal} danger {...penWho(out.losers.map((i) => members[i].name), '罰ガチャ')} onPress={() => { P.draw(out.losers); setPhase('batsu'); }} />
        : <RoundEnd pal={pal} next="次の問題" onNext={() => newRound(round + 1)} onEnd={() => finish()} />;
      break;
    }
    case 'batsu':
      card = <DeckStack pal={pal} minHeight={0}><GachaCard pal={pal} members={members} items={P.gacha} /></DeckStack>;
      controls = <RoundEnd pal={pal} next={P.lucky ? 'ラッキー！次の問題' : '受け入れて次の問題'} onNext={() => { P.apply(); newRound(round + 1); }} onEnd={() => finish(P.apply())} />;
      break;
  }
  const pv = phase === 'batsu' ? pickView(pal, members, P.pick, P.choose) : null;
  if (pv) { card = pv.card; controls = pv.controls; }
  const on = phase === 'hand' || phase === 'aim';
  return (
    <StageShell
      pal={pal} members={members} pen={P.pen} doer={on ? who : -1} frame={on ? colorOf(who) : phase === 'result' && out.losers.length ? '#ff2a2a' : C.muted}
      rules={HELP.sessha.rules} meta={`接写クイズ・${LEVEL_LABEL[level]}・${round}問目`} onEnd={() => finish()} onQuit={onQuit} onSettings={onSettings} card={card} controls={controls}
    />
  );
}

const s = StyleSheet.create({
  pic: { overflow: 'hidden', borderRadius: R.lg, backgroundColor: '#000', marginVertical: 8 },
  aim: { position: 'absolute', borderWidth: 3, borderColor: '#ffd23f', borderRadius: 8 },
  two: { flexDirection: 'row', gap: 8 },
  err: { color: T.dangerBright, fontWeight: '900', fontSize: 14, textAlign: 'center', marginTop: 8 },
  big: { fontFamily: F.display, fontSize: 32, lineHeight: 40, textAlign: 'center', marginTop: 12 },
  lead: { fontWeight: '900', fontSize: 18, textAlign: 'center', marginVertical: 8 },
});
