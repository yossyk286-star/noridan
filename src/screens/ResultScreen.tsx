import type { ComponentRef } from 'react';
import { CountUp } from '../components/Motion';
import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { Tap } from '../components/Tap';
import { Animated, Easing, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/JaText';
import { load, save } from '../lib/storage';
import { Haptics } from '../lib/vibe';
import Svg, { Circle, Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import { Angel, Confetti, Crown, Skull } from '../components/Fx';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Icon } from '../components/Icon';
import { Empty } from '../components/Empty';
import { play } from '../lib/sound';
import { usePrefs } from '../lib/prefs';
import { speak } from '../lib/speech';
import { awards, titles, whyText, type Stats } from '../lib/titles';
import { usePhotos } from '../lib/live';
import { StoryPolas } from '../components/Live';
import { C, F, LEVEL_LABEL, ROLE, colorOf, R, SH } from '../theme';
import type { Level, Member, Mode, Night } from '../types';
import { dateOn, iniFit, initialOf, shuffle } from '../lib/game';
import { MED_POOL, MODE_CAT, MODE_MIN } from '../lib/medley';
import { placeNg } from '../lib/place';
import { CAT_COLOR, MODE_LIST } from './HomeScreen';
import { MODE_TITLE } from '../components/ModeParts';
import { MC, sealsAtResult } from '../lib/tonight';
import { SealNew } from '../components/TonightBits';

type Props = {
  members: Member[];
  pen: number[];
  turns: number;
  stats?: Stats;
  night?: Night;
  mode: Mode;
  level: Level;
  /** 遊び方の選択に戻る */
  onHome: () => void;
  /** メンバー登録に戻る */
  onMembers?: () => void;
  /** 「もう1回」の下に出すもの（隣の人にQR・チーム戦） */
  extraTop?: React.ReactNode;
  /** 罰ランキングの下に出すもの（先に帰った人・通算） */
  extraBottom?: React.ReactNode;
  onAgain: () => void;
  /** 「次はこれどう？」から別のゲームを始める（メドレー中は渡さへん） */
  onStart?: (m: Mode) => void;
  /** NGワードの時：最後のみんなのワード */
  words?: string[];
  /** 神経衰弱の点数 */
  scores?: number[];
};

const MODE_LABEL: Record<Mode, string> = { odai: 'アホお題', sugoroku: 'すごろく', memory: '神経衰弱', ito: '価値観ナンバー', gesture: '早押しジェスチャー', homeru: '褒め殺し', ngword: 'NGワード', vote: 'ぶっちゃけ投票', wolf: 'ワードウルフ', pittari: 'ピッタリ予想', tilt: '傾けたらアウト', shake: '全力シェイク', stop: 'ピタッとストップ', rtap: 'ロシアンタップ', yama: '山手線ゲーム', nyok: 'たけのこニョッキ', bpass: '爆弾パス', hilo: 'ハイ&ロー', reflex: '反射神経バトル', voice: '声デカ選手権', blind: '目隠し当て', pocky: 'ポッキーゲーム', tickle: 'こしょばし我慢', hug: 'ハグタイム当て', quiz: '早押し雑学クイズ', face: 'テンション伝言', deko: 'おでこ当て', doubt: 'ダウト', king: '王様ゲーム', draw: 'お絵かき伝言', whack: 'ワニワニタップ', aru: 'したことある？', hiso: 'ひそひそ指名', jiko: '自己紹介ルーレット', icchi: '全員一致ゲーム', door: '20の扉', ogiri: '大喜利', kata: 'カタカナ禁止', dotchi: 'どっち派？', donohen: 'どのへん？', nazo: 'なぞの話', dare: '誰が書いた？', hint: 'ヒントかぶり消し', round3: '3ラウンド伝言', chin: 'チンチロ', sessha: '接写クイズ', gyaku: '逆さまものまね' };

export default function ResultScreen({ members, pen, turns, stats, night, mode, level, onHome, onMembers, onAgain, onStart, words, scores, extraTop, extraBottom }: Props) {
  const rows = members.map((m, i) => ({ m, i, n: pen[i] ?? 0 })).sort((a, b) => b.n - a.n);
  const top = rows[0]?.n ?? 0;
  const who = top === 0 ? '該当者なし' : rows.filter((r) => r.n === top).map((r) => r.m.name).join('・');
  const allTs = titles(pen, stats);
  // 2人で同点＝引き分け（戦犯2人・王冠1人にせえへん）
  const even = members.length === 2 && top > 0 && rows.every((r) => r.n === top);
  const duoCard = dateOn(members);
  const aw = members.length > 1 && !duoCard ? awards(pen, allTs) : null; // 案30 罰0の時も1人1枚
  const ts = allTs.filter((_, k) => !aw?.used.has(k));
  // 次はこれどう？：今の人数に合う短めのゲームを、今と違う種類から2つ
  const [nextP] = useState<Mode[]>(() => {
    const ok = shuffle(MED_POOL.filter((m) => m !== mode && !placeNg(m) && members.length >= (MODE_MIN[m] ?? 2)));
    const cat = (m: Mode) => MODE_CAT[m];
    const first = ok.find((m) => cat(m) !== MODE_CAT[mode]) ?? ok[0];
    const second = ok.find((m) => m !== first && cat(m) !== cat(first) && cat(m) !== MODE_CAT[mode]) ?? ok.find((m) => m !== first && cat(m) !== cat(first)) ?? ok.find((m) => m !== first);
    return [first, second].filter((m): m is Mode => !!m);
  });
  const [tip] = useState(() => resultTip(night ?? false));
  const { voice, medley } = usePrefs();
  // 案(シール帳) 結果が出たらシールを数える（1回だけ）
  useState(() => { sealsAtResult({ mode, n: members.length, date: dateOn(members), mc: !!MC.name, night: !!night, medley: !!medley && medley.idx >= medley.total - 1, turns, pen }); return 0; });
  const line = (mode === 'ngword' ? `NGワード・${LEVEL_LABEL[level]}・アウト${turns}回` : `${MODE_LABEL[mode]}・${LEVEL_LABEL[level]}・${turns}${mode === 'vote' || mode === 'ito' || mode === 'pittari' || mode === 'aru' || mode === 'hiso' || mode === 'icchi' || mode === 'door' || mode === 'ogiri' || mode === 'dotchi' || mode === 'donohen' || mode === 'nazo' || mode === 'dare' || mode === 'hint' || mode === 'sessha' ? '問' : mode === 'kata' ? '人目' : mode === 'round3' || mode === 'gyaku' ? '回目' : mode === 'wolf' ? '回戦' : mode === 'tilt' ? '回挑戦' : ['shake', 'stop', 'rtap', 'yama', 'nyok', 'bpass', 'hilo', 'reflex', 'voice', 'blind', 'pocky', 'tickle', 'hug', 'quiz', 'face', 'deko', 'doubt', 'draw', 'whack', 'jiko'].includes(mode) ? '回戦' : mode === 'king' ? '回' : mode === 'memory' ? 'ペア' : mode === 'gesture' ? '問正解' : mode === 'homeru' ? '回' : 'ターン'}`).replace(/・0[^・\d]*$/, ''); // 案20 まだ1問も終わってへん時は書かへん
  // 戦犯の名前がスロットみたいに回って、止まったら揺れて紙吹雪（それまで下の称号やランキングは隠す）
  const slot = top > 0 && members.length > 2; // 2人やとスロットで回しても意味ないので、すぐ出す
  const SLOT_MS = 2400;
  const [shown, setShown] = useState(slot ? '？？？' : who);
  const [landed, setLanded] = useState(!slot);
  const [boom, setBoom] = useState(0);
  const land = useRef(new Animated.Value(slot ? 0 : 1)).current;
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const say = () => voice && speak(top === 0 ? '本日の戦犯は、該当者なし。平和すぎる' : even ? `引き分け。2人とも罰${top}回` : `本日の戦犯は、${who.replace(/・/g, 'と')}。罰${top}回`);
    if (!slot) {
      play('fanfare');
      say();
      return;
    }
    play('drumroll');
    // 戦犯が決まったらブーイングと笑い声
    timers.push(setTimeout(() => play('boo'), SLOT_MS + 450));
    timers.push(setTimeout(() => play('laugh'), SLOT_MS + 1100));
    let t = 0;
    let k = 0;
    while (t < SLOT_MS) {
      const nm = members[k % members.length].name;
      timers.push(setTimeout(() => setShown(nm), t));
      t += 60 + (t / SLOT_MS) ** 2 * 260;
      k++;
    }
    timers.push(setTimeout(() => {
      setShown(who);
      setLanded(true);
      setBoom(1);
      Animated.spring(land, { toValue: 1, friction: 3, tension: 140, useNativeDriver: true }).start();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      say();
    }, SLOT_MS));
    return () => timers.forEach(clearTimeout);
  }, []);
  const mvpAnim = {
    transform: [
      { scale: land.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.15, 1] }) },
      { rotate: land.interpolate({ inputRange: [0, 0.4, 0.7, 1], outputRange: ['0deg', '-3deg', '2deg', '0deg'] }) },
    ],
  };

  const shot = useRef<ComponentRef<typeof View>>(null); // シェア用のストーリー画像（画面の外に置いて撮る）
  const [msg, setMsg] = useState('');
  // 結果画像シート：名前を出す／出さん（Aさん・Bさん）をえらべる
  const [shareOpen, setShareOpen] = useState(false);
  const [anon, setAnon] = useState(false);
  useEffect(() => {
    load<boolean>('nd_shareanon', false).then((v) => setAnon(v === true));
  }, []);
  const sm: Member[] = anon ? members.map((m, i) => ({ ...m, name: `${String.fromCharCode(65 + (i % 26))}さん` })) : members;
  const smRows = rows.map((r) => ({ ...r, m: sm[r.i] }));
  const smTie = smRows.filter((r) => r.n === top);
  const smWho = top === 0 ? '該当者なし' : smTie.length > 2 ? `${smTie[0].m.name} ほか${smTie.length - 1}人` : smTie.map((r) => r.m.name).join('・'); // 22 同点が多い時は「ほか○人」
  const smWhy = !anon && top > 0 && rows.filter((r) => r.n === top).length === 1 ? whyText(stats, rows[0].i) : '';

  /** 結果を画像にして共有シートを出す（そのままストーリーに貼れる） */
  const share = async () => {
    try {
      const uri = await captureRef(shot, { format: 'png', quality: 1, width: 1080, height: 1920 });
      if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: '本日の戦犯' });
      } else setMsg('この端末では共有できへんかった。スクショで撮ってな');
    } catch {
      setMsg('画像にできへんかった。スクショで撮ってな');
    }
  };

  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={s.wrap}>
      <Tap onPress={onHome} accessibilityLabel="遊び方の選択に戻る" style={s.back}>
        <Icon name="back" color={C.paper} size={20} />
      </Tap>
      <View style={s.shot}>
      {/* 放射光の上に、リボンの見出し・表彰台・MVP */}
      <View style={s.hero}>
        <Rays />
        <Text style={s.sub}>{line}</Text>
        <View style={[s.ribbon, top === 0 && { backgroundColor: C.yuru }]}><Text style={[s.ribbonText, top === 0 && { color: C.ink }]}>{top === 0 ? '本日は平和' : even ? '引き分け' : '本日の戦犯'}</Text></View>
        {top === 0 ? (
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 12 }}>
            <Angel />
            <Text style={s.safe}>全員セーフ</Text>
            <Text style={s.sub}>平和すぎる。もう1回いっとく？</Text>
          </View>
        ) : (
          <>
            <Podium members={members} rows={rows} landed={landed} land={land} even={even} />
            <Animated.View style={[s.mvp, mvpAnim]}>
              <View pointerEvents="none" style={s.mvpIn} />
              <Text style={s.mvpLabel}>{even ? '決着つかず' : 'MVP（悪い意味で）'}</Text>
              <Text style={s.mvpName}>{shown}</Text>
              <Text style={[s.mvpCount, !landed && { opacity: 0 }]}>{`罰 ${top}回${even ? 'ずつ。決着つけるならもう1回' : ''}${rows.filter((r) => r.n === top).length === 1 && whyText(stats, rows[0].i) ? `（${whyText(stats, rows[0].i)}）` : ''}`}</Text>
            </Animated.View>
          </>
        )}
      </View>
      {(aw || duoCard) && (
        <View style={!landed && { opacity: 0 }}>
          <Text style={s.ecH}>遊び終わりのカード</Text>
          {!duoCard && <Text style={s.ecSub}>1人1枚。スクショして持って帰ってな</Text>}
          {duoCard ? (
            <View style={{ alignItems: 'center' }}>
              <EndCard top="今日のふたり" c1={colorOf(0)} c2={colorOf(1)} name={`${members[0].name} & ${members[1].name}`}
                title={pen[0] === pen[1] ? (pen[0] ? '引き分け。息ぴったり' : '2人ともセーフ。平和') : `${pen[0] < pen[1] ? members[0].name : members[1].name}の勝ち`}
                desc={`${MODE_TITLE[mode]}・罰 ${members[0].name} ${pen[0]} / ${members[1].name} ${pen[1]}`} foot={DUO_LINE[(pen[0] * 7 + pen[1] * 3 + turns) % DUO_LINE.length]} />
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={232} decelerationRate="fast" contentContainerStyle={{ gap: 12, paddingVertical: 8 }} accessibilityLabel="全員のカード">
              {aw!.list.map((a) => (
                <EndCard key={a.i} top={MODE_TITLE[mode]} c1={colorOf(a.i)} name={members[a.i].name} title={a.title} desc={a.desc}
                  foot={pen[a.i] ? `罰 ${pen[a.i]}回・${1 + pen.filter((v) => v > pen[a.i]).length}位` : '罰なし'} />
              ))}
            </ScrollView>
          )}
        </View>
      )}
      <View style={[{ gap: 12 }, !landed && { opacity: 0 }]} pointerEvents={landed ? 'auto' : 'none'}>
        {onStart && nextP.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={s.nextH}>{`次はこれどう？　${members.length}人`}</Text>
            <View style={s.row}>
              {nextP.map((m) => {
                const x = MODE_LIST.find((y) => y.m === m)!;
                const cc = CAT_COLOR[x.cat];
                return (
                  <Tap key={m} onPress={() => onStart(m)} style={[s.nextTile, { backgroundColor: cc + '3d' }]}>
                    <Text style={s.nextName}>{MODE_TITLE[m]}</Text>
                    <Text style={s.nextMeta}>{`${x.t}・${x.min ?? 2}人〜`}</Text>
                  </Tap>
                );
              })}
            </View>
          </View>
        )}
        <Tap style={({ pressed }) => [s.againBig, pressed && { transform: [{ translateY: 4 }] }]} onPress={onAgain}>
          <Text style={s.againText}>もう1回</Text>
          <Text style={s.againSub}>同じメンバー・同じ遊び方</Text>
        </Tap>
        <View style={s.row}>
          <Tap style={[s.ghost, { flexDirection: 'row', justifyContent: 'center', gap: 8 }]} onPress={onHome}>
            <Icon name="back" color={C.paper} size={18} />
            <Text style={s.ghostText}>別の遊び方</Text>
          </Tap>
          <Tap style={[s.ghost, { flexDirection: 'row', justifyContent: 'center', gap: 8 }]} onPress={() => { setMsg(''); setShareOpen(true); }}>
            <Icon name="share" color={C.paper} size={18} />
            <Text style={s.ghostText}>画像でシェア</Text>
          </Tap>
        </View>
        {!!msg && <Text style={s.sub}>{msg}</Text>}
        {extraTop}
      </View>
      <View style={[{ gap: 20 }, !landed && { opacity: 0 }]} pointerEvents={landed ? 'auto' : 'none'}>
      <SealNew />

      {ts.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={s.h2}>ほかの称号</Text>
          <View style={s.titles}>
            {ts.map((t, k) => (
              <View key={t.title} style={[s.title, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
                <Medal color={MEDAL_COLORS[k % MEDAL_COLORS.length]} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.titleName}>{t.title}</Text>
                  <Text style={s.titleWho}>{t.idx.map((i) => members[i].name).join('・')}</Text>
                  <Text style={s.titleDesc}>{t.desc}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      <View>
        {(mode === 'memory' || mode === 'gesture') && !!scores?.length && (
          <View style={{ gap: 8 }}>
            <Text style={s.h2}>{mode === 'gesture' ? 'ジェスチャーの点数' : '神経衰弱の点数'}</Text>
            {members.map((m, j) => ({ m, j })).sort((a, b) => scores[b.j] - scores[a.j]).map(({ m, j }) => (
              <View key={j} style={[s.ngRow, { borderLeftColor: colorOf(j) }]}>
                <Text style={s.ngName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{m.name}</Text>
                <Text style={s.ngWord}>{scores[j]}点</Text>
              </View>
            ))}
          </View>
        )}
        {mode === 'ngword' && !!words?.length && (
          <View style={{ gap: 8 }}>
            <Text style={s.h2}>みんなのNGワード</Text>
            {members.map((m, j) => (
              <View key={j} style={[s.ngRow, { borderLeftColor: colorOf(j) }]}>
                <Text style={s.ngName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{m.name}</Text>
                <Text style={s.ngWord}>{words[j]}</Text>
              </View>
            ))}
          </View>
        )}
        <Text style={s.h2}>罰ランキング</Text>
        {(top === 0 ? [] : rows.filter((r) => r.n > 0)).map((r, i) => {
          const rk = rankOf(rows, r.n);
          return (
            <View key={i} style={s.rank}>
              <View style={[s.no, rk === 1 && r.n > 0 && { backgroundColor: C.blood }]}><Text style={s.noText}>{rk}</Text></View>
              <View style={[s.av, { backgroundColor: colorOf(r.i) }]}><Text style={[s.avText, iniFit(initialOf(members, r.i))]}>{initialOf(members, r.i)}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={s.name} numberOfLines={1}>{r.m.name}</Text>
                {!!whyText(stats, r.i) && <Text style={s.why} numberOfLines={1}>{whyText(stats, r.i)}</Text>}
              </View>
              <View style={s.track}>{r.n > 0 && <View style={[s.fill, { backgroundColor: colorOf(r.i), width: `${(r.n / Math.max(1, top)) * 100}%` }]} />}</View>
              <CountUp to={r.n} go={landed} delay={300 + (rows.length - 1 - i) * 120} style={s.ct} />
            </View>
          );
        })}
        {/* 案20 罰0の人は順位をつけず1行にまとめる（全員0なら1行だけ） */}
        {rows.some((r) => r.n === 0) && (
          <View style={[s.rank, { flexWrap: 'wrap' }]}>
            <Text style={{ color: C.yuru, fontWeight: '900', fontSize: 14 }}>{top === 0 ? '罰0' : 'セーフ'}</Text>
            <Text style={[s.name, { flex: 1 }]}>{rows.filter((r) => r.n === 0).map((r) => r.m.name).join('・')}</Text>
          </View>
        )}
      </View>
      </View>
      </View>

      {extraBottom}
      <View style={s.tipRow}>
        <Icon name="moon" color={C.muted} size={14} />
        <Text style={s.tip}>{tip}</Text>
      </View>
      {onMembers && (
        <Tap onPress={onMembers} style={{ alignSelf: 'center', padding: 8 }}>
          <Text style={s.link}>メンバーを変える</Text>
        </Tap>
      )}
    </ScrollView>
    {/* シェア用のストーリー画像（360×640 で組んで 1080×1920 で撮る） */}
    <View pointerEvents="none" style={s.offscreen}>
      <View ref={shot} collapsable={false}>
        <StoryCard members={sm} rows={smRows} top={top} who={smWho} line={`${members.length}人・${line}`} ts={ts.slice(0, 4)} why={smWhy} anon={anon} />
      </View>
    </View>
    <Modal visible={shareOpen} transparent animationType="slide" onRequestClose={() => setShareOpen(false)}>
      <Pressable style={s.shBack} onPress={() => setShareOpen(false)}>
        <Pressable style={s.shSheet} onPress={() => {}}>
          <Text style={s.shTitle}>結果を画像にする</Text>
          <View style={s.shPrev}>
            <View style={{ width: 360, height: 640, transform: [{ translateX: -90 }, { translateY: -160 }, { scale: 0.5 }] }} pointerEvents="none">
              <StoryCard members={sm} rows={smRows} top={top} who={smWho} line={`${members.length}人・${line}`} ts={ts.slice(0, 4)} why={smWhy} anon={anon} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {([[false, '名前を出す', 'みんなの名前そのまま'], [true, '名前を出さん', 'Aさん・Bさんにする']] as const).map(([v, t, sub]) => (
              <Tap key={t} onPress={() => { setAnon(v); save('nd_shareanon', v); }} accessibilityState={{ selected: anon === v }} style={[s.shOpt, anon === v && { backgroundColor: C.yuru, borderColor: C.yuru }]}>
                <Text style={[s.shOptT, anon === v && { color: C.ink }]}>{t}</Text>
                <Text style={[s.shOptS, anon === v && { color: C.ink }]}>{sub}</Text>
              </Tap>
            ))}
          </View>
          <Tap style={s.shBig} onPress={share}>
            <Text style={s.shBigText}>画像にして保存・送る</Text>
          </Tap>
          <Text style={s.shNote}>出てくる画面で「画像を保存」や LINE などを選べる</Text>
          {!!msg && (/できへんかった/.test(msg)
            ? <Empty kind="err" title="画像にできへんかった" body={msg.replace(/^[^。]*。/, '')}><Tap style={[s.ghost, { flex: 0 }]} onPress={share}><Text style={s.ghostText}>もう1回</Text></Tap></Empty>
            : <Text style={s.shNote}>{msg}</Text>)}
          <Tap style={[s.ghost, { flex: 0 }]} onPress={() => setShareOpen(false)}>
            <Text style={s.ghostText}>閉じる</Text>
          </Tap>
        </Pressable>
      </Pressable>
    </Modal>
    <Confetti trigger={boom} />
    </View>
  );
}

/** 同点は同じ順位（1, 1, 3…） */
const rankOf = (rows: { n: number }[], n: number) => 1 + rows.filter((r) => r.n > n).length;
const MEDAL_COLORS = ['#ffd23f', '#ff5aa5', '#3ec7ff', '#7be36b', '#ff8a1a', '#b48cff'];

/** 後ろでゆっくり回る放射光 */
function Rays() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 30000, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, []);
  const R = 340;
  const wedges = Array.from({ length: 20 }, (_, k) => {
    const a0 = (k * 18 * Math.PI) / 180, a1 = ((k * 18 + 9) * Math.PI) / 180;
    return `M${R} ${R}L${R + R * Math.cos(a0)} ${R + R * Math.sin(a0)}L${R + R * Math.cos(a1)} ${R + R * Math.sin(a1)}z`;
  }).join('');
  return (
    <View pointerEvents="none" style={s.raysWrap}>
      <Animated.View style={{ transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
        <Svg width={R * 2} height={R * 2}>
          <Defs>
            <RadialGradient id="fade" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#e21d27" stopOpacity="0.32" />
              <Stop offset="1" stopColor="#e21d27" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Path d={wedges} fill="url(#fade)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** 表彰台：真ん中が1位、左が2位、右が3位。1位の上にドクロと王冠（名前が止まるまで「？」） */
function Podium({ members, rows, landed, land, even = false }: { members: Member[]; rows: { m: Member; i: number; n: number }[]; landed: boolean; land: Animated.Value; even?: boolean }) {
  const podN = Math.min(3, rows.length);
  const order = podN === 3 ? [1, 0, 2] : podN === 2 ? [1, 0] : [0];
  const rise = useRef(rows.slice(0, podN).map(() => new Animated.Value(0))).current;
  useEffect(() => {
    // 3位 → 2位 → 1位の順に台がせり上がる
    rise.forEach((v, k) => Animated.sequence([Animated.delay(150 + (podN - 1 - k) * 350), Animated.spring(v, { toValue: 1, friction: 6, tension: 80, useNativeDriver: false })]).start());
  }, []);
  return (
    <View style={s.podium}>
      {order.map((k) => {
        const r = rows[k];
        const rk = rankOf(rows, r.n);
        const first = k === 0;
        const h = rk === 1 ? 104 : rk === 2 ? 76 : 56;
        const hide = first && !landed;
        return (
          <View key={r.i} style={[s.pod, { flex: first ? 1.15 : 1 }]}>
            {first && !even && (
              <Animated.View style={{ height: 80, alignItems: 'center', justifyContent: 'flex-end', opacity: land, transform: [{ translateY: land.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] }) }, { scale: land.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.72] }) }] }}>
                <View style={{ position: 'absolute', top: -2, zIndex: 2 }}><Crown /></View>
                <Skull />
              </Animated.View>
            )}
            <View style={[s.podAv, first && { width: 64, height: 64, borderRadius: 32 }, { backgroundColor: hide ? '#262629' : colorOf(r.i), borderColor: colorOf(r.i) }]}>
              <Text style={[s.podAvText, first && { fontSize: 24 }, hide && { color: C.paper }, iniFit(initialOf(members, r.i))]}>{hide ? '？' : initialOf(members, r.i)}</Text>
            </View>
            <Text style={s.podName} numberOfLines={1}>{hide ? '？？？' : r.m.name}</Text>
            <Animated.View style={[s.podBlock, { backgroundColor: colorOf(r.i), height: rise[k].interpolate({ inputRange: [0, 1], outputRange: [0, hide ? 30 : h] }) }]}>
              <Text style={s.podRank}>{rk}</Text>
              <Text style={s.podPen}>罰{r.n}</Text>
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
}

/** 称号のメダル */
function Medal({ color }: { color: string }) {
  return (
    <Svg width={38} height={38} viewBox="0 0 24 24">
      <Path d="M7 2h4l1 5-3 2zM17 2h-4l-1 5 3 2z" fill="#f4f4f5" opacity={0.55} />
      <Circle cx={12} cy={15} r={7} fill={color} stroke="#111214" strokeWidth={1.6} />
      <Path d="m12 11 1.2 2.5 2.7.3-2 1.9.6 2.7-2.5-1.4-2.5 1.4.6-2.7-2-1.9 2.7-.3z" fill="#fff" />
    </Svg>
  );
}

/** シェア画像：黒地に赤い光、傾いたMVPステッカーとドクロ、罰ランキングのバー、称号バッジ */
function StoryCard({ members, rows, top, who, line, ts, why, anon = false }: { members: Member[]; rows: { m: Member; i: number; n: number }[]; top: number; who: string; line: string; ts: { title: string; idx: number[] }[]; why: string; anon?: boolean }) {
  const photos = usePhotos();
  const pics = !anon && photos.length > 0; // 21 名前を出さん時は顔写真も入れへん
  const maxRows = pics ? 3 : ts.length > 2 ? 5 : ts.length ? 6 : 8;
  const d = new Date();
  return (
    <View style={st.card}>
      <View style={st.glow} />
      <View style={st.topRow}>
        <Text style={st.logo}>ノリダン</Text>
        <Text style={st.date}>{`${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`}</Text>
      </View>
      <Text style={st.line} numberOfLines={1}>{line}</Text>
      <Text style={st.title}>本日の戦犯</Text>
      <View style={st.mvpWrap}>
        <View style={st.mvpShadow} />
        <View style={st.mvp}>
          <Text style={st.mvpLabel}>MVP（悪い意味で）</Text>
          <Text style={st.mvpName} numberOfLines={1} adjustsFontSizeToFit>{who}</Text>
          <Text style={st.mvpCount}>{top === 0 ? '全員セーフ。平和すぎる' : `罰 ${top}回`}</Text>
          {!!why && <Text style={st.mvpWhy} numberOfLines={1}>{why}</Text>}
        </View>
        <View style={st.skull}>
          <Svg width={78} height={78} viewBox="0 0 100 100">
            <Path d="M50 6C25 6 10 23 10 45c0 14 8 23 17 27v11c0 4 3 7 7 7h32c4 0 7-3 7-7V72c9-4 17-13 17-27C90 23 75 6 50 6z" fill="#f4f4f5" stroke="#111214" strokeWidth={3} />
            <Ellipse cx={33} cy={47} rx={11} ry={12} fill="#e21d27" />
            <Ellipse cx={67} cy={47} rx={11} ry={12} fill="#e21d27" />
            <Path d="M50 58l-6 10h12z" fill="#111214" />
            <Path d="M40 76v14M50 76v14M60 76v14" stroke="#111214" strokeWidth={3} />
          </Svg>
        </View>
      </View>
      <Text style={st.h2}>罰ランキング</Text>
      {rows.slice(0, maxRows).map((r, k) => (
        <View key={r.i} style={st.row}>
          <View style={[st.no, k === 0 && r.n > 0 && { backgroundColor: '#e21d27' }]}><Text style={st.noText}>{k + 1}</Text></View>
          <View style={[st.dot, { backgroundColor: colorOf(r.i) }]} />
          <Text style={st.name} numberOfLines={1}>{r.m.name}</Text>
          <View style={st.track}>{r.n > 0 && <View style={[st.fill, { backgroundColor: colorOf(r.i), width: `${Math.max(8, (r.n / Math.max(1, top)) * 100)}%` }]} />}</View>
          <Text style={st.ct}>{r.n}</Text>
        </View>
      ))}
      {rows.length > maxRows && <Text style={st.more}>ほか{rows.length - maxRows}人</Text>}
      {pics && <StoryPolas members={members} />}
      {!pics && ts.length > 0 && (
        <>
          <Text style={st.tsHead}>称号</Text>
          <View style={st.badges}>
            {ts.map((t) => (
              <View key={t.title} style={st.badge}>
                <Text style={st.badgeTitle} numberOfLines={1}>{t.title}</Text>
                <Text style={st.badgeWho} numberOfLines={1} adjustsFontSizeToFit>{t.idx.map((i) => members[i].name).join('・')}</Text>
              </View>
            ))}
          </View>
        </>
      )}
      <View style={{ flex: 1 }} />
      <View style={st.foot}>
        <Text style={st.footLogo}>ノリダン</Text>
        <Text style={[st.footText, { flex: 1 }]}>ノリで盛り上がる、集まりのゲーム</Text>
        {/* 案26 すみに罰ガチャのカプセル（ノリダンの看板・アイコンと同じ絵） */}
        <Image source={CAPSULE} style={{ width: 40, height: 40, borderRadius: 10, alignSelf: 'center' }} />
      </View>
    </View>
  );
}

const CAPSULE = require('../../assets/icon.png');

const st = StyleSheet.create({
  card: { width: 360, height: 640, backgroundColor: '#111214', paddingHorizontal: 32, paddingTop: 40, paddingBottom: 32, overflow: 'hidden' },
  glow: { position: 'absolute', left: -60, top: 60, width: 480, height: 420, borderRadius: 240, backgroundColor: 'rgba(232,32,42,0.28)' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  logo: { fontFamily: F.display, fontSize: 24, color: C.yuru },
  date: { color: C.muted, fontSize: 12, fontWeight: '900' },
  line: { color: C.muted, fontSize: 12, fontWeight: '900', marginTop: 2 },
  title: { fontFamily: F.display, fontSize: 56, lineHeight: 60, color: '#e21d27', marginTop: 12, transform: [{ rotate: '-2deg' }], textShadowColor: C.yuru, textShadowRadius: 1, textShadowOffset: { width: 2, height: 2 } },
  mvpWrap: { marginTop: 20, transform: [{ rotate: '-1.5deg' }] },
  mvpShadow: { position: 'absolute', left: 4, top: 8, right: -4, bottom: -8, borderRadius: R.lg, backgroundColor: 'rgba(0,0,0,0.5)' },
  mvp: { backgroundColor: C.paper, borderRadius: R.lg, borderWidth: 2, borderColor: '#111214', paddingVertical: 16, paddingHorizontal: 20, gap: 2 },
  mvpLabel: { color: '#111214', fontSize: 12, fontWeight: '900' },
  mvpName: { fontFamily: F.display, fontSize: 40, lineHeight: 50, color: '#111214', marginRight: 70 },
  mvpCount: { color: '#111214', fontSize: 14, fontWeight: '900' },
  mvpWhy: { color: 'rgba(17,18,20,0.6)', fontSize: 12, fontWeight: '900' },
  skull: { position: 'absolute', right: -14, top: -26, transform: [{ rotate: '10deg' }] },
  h2: { color: C.muted, fontSize: 12, fontWeight: '900', marginTop: 24, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 22 },
  no: { width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(244,244,245,0.12)', alignItems: 'center', justifyContent: 'center' },
  noText: { fontFamily: F.display, fontSize: 12, color: C.paper },
  dot: { width: 9, height: 9, borderRadius: 5 },
  name: { width: 100, color: C.paper, fontWeight: '900', fontSize: 14 },
  track: { flex: 1, height: 9, borderRadius: 5, backgroundColor: 'rgba(244,244,245,0.1)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  ct: { width: 26, textAlign: 'right', fontFamily: F.display, fontSize: 16, color: C.paper },
  more: { color: C.muted, fontSize: 12, fontWeight: '900', marginLeft: 40 },
  tsHead: { fontFamily: F.display, fontSize: 16, color: ROLE.info, marginTop: 12, marginBottom: 8 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { width: '48%', borderRadius: R.sm, borderWidth: 1, borderColor: 'rgba(255,210,63,0.45)', backgroundColor: 'rgba(244,244,245,0.08)', paddingVertical: 8, paddingHorizontal: 8 },
  badgeTitle: { color: ROLE.info, fontSize: 12, fontWeight: '900' },
  badgeWho: { color: C.paper, fontSize: 14, fontWeight: '900' },
  foot: { flexDirection: 'row', alignItems: 'baseline', gap: 12, borderTopWidth: 1, borderTopColor: 'rgba(244,244,245,0.18)', paddingTop: 12, marginBottom: 32 },
  footLogo: { fontFamily: F.display, fontSize: 16, color: C.paper },
  footText: { color: C.muted, fontSize: 12, fontWeight: '900' },
});

/** 結果画面のひとこと（豆知識） */
const TIPS = ['罰ガチャの天使はだいたい7回に1回', 'リベンジ権は罰を食らった人だけのご褒美', 'ダブルチャンスは勝てば誰かに罰、負けたら罰2倍', '⋯の「向かい合わせ表示」で机の真ん中に置ける', '20歳以上だけなら、設定から夜モードをオンにできる'];
function resultTip(_night: Night) {
  return '豆知識：' + TIPS[Math.floor(Math.random() * TIPS.length)];
}

const DUO_LINE = ['また遊ぼな', '次は決着つけよ', '今日もおもろかった', 'ええ夜やった'];
const endDate = () => { const d = new Date(); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };
/** 案30 遊び終わりのカード（1人1枚。デートは2人で1枚） */
function EndCard({ top, c1, c2, name, title, desc, foot }: { top: string; c1: string; c2?: string; name: string; title: string; desc: string; foot: string }) {
  return (
    <View style={s.ec}>
      <View style={[s.ecBand, { backgroundColor: c1 }]} />
      {c2 && <View style={[s.ecBand2, { backgroundColor: c2 }]} />}
      <View style={s.ecTop}><Text style={s.ecTopT}>{top}</Text><Text style={s.ecTopT}>{endDate()}</Text></View>
      <Text style={s.ecName} numberOfLines={2} adjustsFontSizeToFit>{name}</Text>
      <View style={{ flex: 1 }} />
      <Text style={s.ecTitle}>{title}</Text>
      <Text style={s.ecDesc}>{desc}</Text>
      <View style={s.ecFoot}><Text style={s.ecFootT}>{foot}</Text><Text style={[s.ecFootT, { fontFamily: F.display, fontSize: 12 }]}>ノリダン</Text></View>
    </View>
  );
}

const s = StyleSheet.create({
  ecH: { color: C.paper, fontWeight: '900', fontSize: 14, marginTop: 8 },
  ecSub: { color: 'rgba(244,244,245,.6)', fontSize: 12, fontWeight: '700', marginBottom: 4 },
  ec: { width: 220, height: 300, borderRadius: 22, borderWidth: 3, borderColor: C.ink, backgroundColor: '#fff7e0', padding: 12, overflow: 'hidden', ...SH.press },
  ecBand: { position: 'absolute', left: -40, right: -40, top: -60, height: 200, transform: [{ rotate: '-12deg' }] },
  ecBand2: { position: 'absolute', left: -40, right: -40, top: 70, height: 60, transform: [{ rotate: '-12deg' }] },
  ecTop: { flexDirection: 'row', justifyContent: 'space-between' },
  ecTopT: { color: C.ink, fontWeight: '900', fontSize: 12 },
  ecName: { fontFamily: F.display, fontSize: 32, color: '#fff', marginTop: 12, textShadowColor: C.ink, textShadowRadius: 2, textShadowOffset: { width: 1, height: 1 } },
  ecTitle: { fontFamily: F.display, fontSize: 20, color: C.ink },
  ecDesc: { fontWeight: '700', fontSize: 12, color: C.ink, marginTop: 4 },
  ecFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 8, paddingTop: 8, borderTopWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(17,18,20,.3)' },
  ecFootT: { color: C.ink, fontWeight: '900', fontSize: 12 },
  why: { color: C.muted, fontSize: 12, fontWeight: '700' },
  back: { position: 'absolute', top: 12, left: 16, zIndex: 5, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(244,244,245,0.1)' },
  link: { color: C.muted, fontSize: 12, fontWeight: '900', textDecorationLine: 'underline' },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tip: { flex: 1, color: C.muted, fontSize: 12, fontWeight: '700' },
  wrap: { padding: 16, paddingBottom: 40, gap: 20, maxWidth: 560, width: '100%', alignSelf: 'center' },
  shot: { gap: 20, backgroundColor: C.ink, padding: 4 },
  hero: { alignItems: 'center', gap: 12, paddingTop: 12, overflow: 'hidden', marginHorizontal: -20, paddingHorizontal: 20 },
  raysWrap: { position: 'absolute', top: -120, alignSelf: 'center' },
  ribbon: { backgroundColor: C.blood, paddingHorizontal: 24, paddingTop: 4, paddingBottom: 8, transform: [{ rotate: '-3deg' }], ...SH.press },
  ribbonText: { fontFamily: F.display, fontSize: 40, lineHeight: 50, color: '#fff' },
  safe: { fontFamily: F.display, fontSize: 32, color: ROLE.info },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, alignSelf: 'stretch', marginTop: 4 },
  pod: { alignItems: 'center', gap: 8, minWidth: 0 },
  podAv: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 3 },
  podAvText: { color: C.ink, fontWeight: '900', fontSize: 20 },
  podName: { fontFamily: F.display, fontSize: 16, color: C.paper, maxWidth: '100%' },
  podBlock: { alignSelf: 'stretch', borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, alignItems: 'center', paddingTop: 8, overflow: 'hidden', ...SH.press },
  podRank: { fontFamily: F.display, fontSize: 32, lineHeight: 34, color: C.ink },
  podPen: { fontSize: 12, fontWeight: '900', color: 'rgba(17,18,20,0.75)' },
  av: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avText: { color: C.ink, fontWeight: '900', fontSize: 14 },
  noText: { color: C.paper, fontWeight: '900', fontSize: 12 },
  track: { width: '28%', height: 12, borderRadius: 6, backgroundColor: 'rgba(244,244,245,0.1)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: R.sm },
  shBack: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  shSheet: { backgroundColor: '#191a1d', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 32, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  shTitle: { color: C.paper, fontFamily: F.display, fontSize: 24 },
  shPrev: { width: 180, height: 320, alignSelf: 'center', borderRadius: R.md, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(244,244,245,0.16)' },
  shOpt: { flex: 1, paddingVertical: 12, borderRadius: R.lg, borderWidth: 2, borderColor: 'rgba(244,244,245,0.16)', alignItems: 'center' },
  shOptT: { color: C.paper, fontWeight: '900', fontSize: 16 },
  shOptS: { color: C.muted, fontWeight: '700', fontSize: 12, marginTop: 2 },
  shBig: { backgroundColor: C.paper, borderRadius: R.lg, paddingVertical: 16, alignItems: 'center' },
  shBigText: { fontFamily: F.display, fontSize: 20, color: C.ink },
  shNote: { color: C.muted, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  offscreen: { position: 'absolute', left: -2000, top: 0, width: 360, height: 640 },
  brand: { fontFamily: F.display, fontSize: 32, color: C.yuru },
  share: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16, borderRadius: R.lg, backgroundColor: '#ff6f6f',
    ...SH.press,
  },
  head: { fontFamily: F.display, fontSize: 56, lineHeight: 60, color: C.blood, marginTop: 12 },
  sub: { color: C.muted, fontWeight: '700' },
  mvp: {
    alignSelf: 'stretch', alignItems: 'center', backgroundColor: C.paper, borderRadius: R.xl, borderWidth: 2, borderColor: '#111214', paddingVertical: 12, paddingHorizontal: 16, gap: 2,
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 0, shadowOffset: { width: 0, height: 10 }, elevation: 6,
  },
  pc: { width: 12, height: 12, borderRadius: 6 },
  mvpIn: { position: 'absolute', top: 5, left: 5, right: 5, bottom: 5, borderRadius: R.lg, borderWidth: 1.5, borderColor: 'rgba(17,18,20,0.5)' },
  mvpLabel: { color: C.ink, fontSize: 12, fontWeight: '900', letterSpacing: 3 },
  mvpName: { fontFamily: F.display, fontSize: 40, lineHeight: 48, color: C.ink },
  mvpCount: { color: C.ink, fontWeight: '700' },
  rank: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(244,244,245,0.16)' },
  no: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(244,244,245,0.1)' },
  name: { flex: 1, color: C.paper, fontWeight: '900' },
  ct: { width: 28, textAlign: 'right', fontFamily: F.display, fontSize: 20, color: C.paper },
  row: { flexDirection: 'row', gap: 12 },
  ngRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: R.lg, borderLeftWidth: 6, backgroundColor: 'rgba(244,244,245,0.06)' },
  ngName: { color: C.paper, fontWeight: '900', fontSize: 14, flexShrink: 1 },
  ngWord: { color: C.paper, fontFamily: F.display, fontSize: 24 },
  h2: { color: C.muted, fontSize: 12, fontWeight: '900', letterSpacing: 3 },
  titles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  awards: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  award: { width: '48.5%', flexGrow: 1, borderWidth: 2, borderRadius: R.md, paddingVertical: 8, paddingHorizontal: 8, alignItems: 'center', gap: 1 },
  awardT: { fontSize: 12, fontWeight: '800' },
  awardN: { color: C.paper, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  awardD: { color: 'rgba(244,244,245,.6)', fontSize: 12 },
  title: { flexBasis: '48%', flexGrow: 1, padding: 12, borderRadius: R.lg, borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)', gap: 2 },
  titleName: { color: ROLE.info, fontWeight: '900', fontSize: 12 },
  titleWho: { fontFamily: F.display, color: C.paper, fontSize: 20, lineHeight: 26 },
  titleDesc: { color: C.muted, fontSize: 12, fontWeight: '700' },
  ghost: { flex: 1, borderRadius: R.lg, borderWidth: 2, borderColor: 'rgba(244,244,245,0.16)', padding: 16, alignItems: 'center' },
  ghostText: { color: C.paper, fontWeight: '900' },
  nextH: { color: C.muted, fontSize: 14, fontWeight: '900' },
  nextTile: { flex: 1, minHeight: 64, borderRadius: R.lg, paddingVertical: 12, paddingHorizontal: 16, justifyContent: 'center', gap: 3 },
  nextName: { color: C.paper, fontSize: 16, fontWeight: '900' },
  nextMeta: { color: 'rgba(244,244,245,0.75)', fontSize: 12, fontWeight: '700' },
  againBig: { borderRadius: R.lg, backgroundColor: C.yuru, paddingVertical: 16, alignItems: 'center', shadowColor: '#b8901a', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  againSub: { color: C.ink, fontSize: 12, fontWeight: '900', opacity: 0.75, marginTop: 2 },
  againText: { fontFamily: F.display, fontSize: 20, color: C.ink },
});
