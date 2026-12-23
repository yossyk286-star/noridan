import type { ComponentRef } from 'react';
import { useRef, useState } from 'react';
import type React from 'react';
import { LayoutAnimation, Modal, Platform, Pressable, ScrollView, StyleSheet, UIManager, View } from 'react-native';
import { Text } from './JaText';
import { Icon } from './Icon';
import { DrawCheck, isCalm, Switch, SwipeSheet } from './Motion';
import { Tap } from './Tap';
import { ALLOW_SHINYA, SHY, setShyPref } from '../lib/game';
import { save } from '../lib/storage';
import { useSeen } from '../lib/coach';
import { C, F, R } from '../theme';
import type { Level, Night } from '../types';
import { GoHome } from './Extras';
import { LiveSettings } from './Live';
import { CardSettings } from './CardSettings';
import { SealBook, TonightPacks, TonightRules } from './TonightBits';
import { MC, SEALS } from '../lib/tonight';
import { useClockHold } from '../lib/useCountdown';

type Props = {
  visible: boolean;
  sound: boolean;
  vol: number;
  vibe: boolean;
  onVol: (v: number) => void;
  onVibe: (on: boolean) => void;
  dual: boolean;
  handoff: boolean;
  onHandoff: (on: boolean) => void;
  sober: boolean;
  onSober: (on: boolean) => void;
  noTouch: boolean;
  onNoTouch: (on: boolean) => void;
  dblOn: boolean;
  onDbl: (on: boolean) => void;
  /** 案06 初めてのゲームは練習1周 */
  practice: boolean;
  onPractice: (on: boolean) => void;
  /** 案02 もうひと押しの質問（いつもの友だちでも） */
  oshi: boolean;
  onOshi: (on: boolean) => void;
  kokon: boolean;
  onKokon: (on: boolean) => void;
  passOn: boolean;
  onPass: (on: boolean) => void;
  gamble: boolean;
  onGamble: (on: boolean) => void;
  goHome: string | null;
  onGoHome: (t: string | null) => void;
  water: boolean;
  onWater: (on: boolean) => void;
  voice: boolean;
  night: Night;
  onSound: (on: boolean) => void;
  onDual: (on: boolean) => void;
  onVoice: (on: boolean) => void;
  onNight: (n: Night) => void;
  /** ホーム画面の時だけ：夜モードの確認画面を出す */
  /** 最初の画面の時だけ。夜・深夜の確認画面を出す */
  onNightAsk?: (kind: 'yoru' | 'shinya') => void;
  onClose: () => void;
  /** 案30 今日はどんな集まり？（まとめて変わる） */
  view?: { dim: boolean; onDim: (on: boolean) => void; nowLine: boolean; onNowLine: (on: boolean) => void; think: number; onThink: (v: number) => void };
  preset?: { level: Level; date: boolean; n: number; onLevel: (l: Level) => void; onDate: (on: boolean) => void };
};

const PRESETS = [
  ['first', '初めまして', 'ゆるめ・触るのなし・身内ネタなし'],
  ['friends', 'いつもの友だち', '普通・ぜんぶあり'],
  ['date', 'デート', '2人用・ゆるめ'],
  ['late', '深夜のノリ', '地獄・夜モード'],
] as const;
type PresetKey = (typeof PRESETS)[number][0];

if (Platform.OS === 'android') UIManager.setLayoutAnimationEnabledExperimental?.(true);

/** 設定を閉じて開き直しても、前に触ってた所（スクロール位置・開いてたまとまり）から出す。アプリを閉じるまで覚えとく */
const memo = { y: 0, open: {} as Record<string, boolean> };

/** まとまりごとに畳むグループ（開くとスッと伸びる） */
function Group({ title, count, sub, children }: { title: string; count: number; sub: string; children: React.ReactNode }) {
  const [open, setOpenS] = useState(() => !!memo.open[title]);
  const setOpen = (v: boolean) => { memo.open[title] = v; setOpenS(v); };
  return (
    <View style={s.grp}>
      <Tap style={s.grpHead} accessibilityState={{ expanded: open }} onPress={() => { if (!isCalm()) LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity')); setOpen(!open); }}>
        <View style={{ flex: 1 }}>
          <Text style={s.toggleText}>{title}<Text style={s.grpCount}>{`  ${count}こ`}</Text></Text>
          <Text style={s.toggleSub}>{sub}</Text>
        </View>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }], opacity: 0.6 }}><Icon name="chev" color={C.paper} size={20} /></View>
      </Tap>
      {open && <View style={{ gap: 8, padding: 12, paddingTop: 0 }}>{children}</View>}
    </View>
  );
}

/** 歯車から開く設定。夜モード（20歳以上）もここからオンにする */
export default function SettingsSheet({ visible, sound, vol, vibe, onVol, onVibe, dual, handoff, onHandoff, sober, onSober, noTouch, onNoTouch, dblOn, onDbl, practice, onPractice, oshi, onOshi, kokon, onKokon, passOn, onPass, gamble, onGamble, goHome, onGoHome, water, onWater, voice, night, onSound, onDual, onVoice, onNight, onNightAsk, onClose, preset, view }: Props) {
  const { resetSeen } = useSeen();
  useClockHold(visible); // 設定を開いてる間は時計を止める
  const [privacy, setPrivacy] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const placed = useRef(false);
  if (!visible) placed.current = false;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.back} onPress={onClose}>
        <SwipeSheet style={s.sheet} onClose={onClose}>
          <ScrollView
            automaticallyAdjustKeyboardInsets // 37 マイお題を書く時にキーボードで隠れんように
            keyboardShouldPersistTaps="handled"
            ref={scroll}
            contentContainerStyle={{ gap: 12 }}
            contentOffset={{ x: 0, y: memo.y }}
            scrollEventThrottle={32}
            onScroll={(e) => { if (placed.current) memo.y = e.nativeEvent.contentOffset.y; }}
            onContentSizeChange={() => { if (!placed.current) { placed.current = true; if (memo.y) scroll.current?.scrollTo({ y: memo.y, animated: false }); } }}
          >
            <Text style={s.title}>設定</Text>
            {preset && (() => {
              const { level, date, n } = preset;
              const now: PresetKey | null = date && n === 2 && !MC.name && level === 'yurume' ? 'date' : level === 'jigoku' && night ? 'late' : level === 'yurume' && noTouch && !night ? 'first' : level === 'futsu' && !noTouch && !night ? 'friends' : null;
              const apply = (k: PresetKey) => {
                if (k === 'first') { preset.onLevel('yurume'); if (!noTouch) onNoTouch(true); preset.onDate(false); if (night) onNight(false); if (!SHY.on) { setShyPref(true); save('nd_shy', true); } }
                else if (k === 'friends') { preset.onLevel('futsu'); if (noTouch) onNoTouch(false); preset.onDate(false); if (night) onNight(false); if (SHY.on) { setShyPref(false); save('nd_shy', false); } }
                else if (k === 'date') { preset.onLevel('yurume'); preset.onDate(true); }
                else { preset.onLevel('jigoku'); preset.onDate(false); if (!night && onNightAsk) onNightAsk('yoru'); } // 夜モードは確認画面をはさむ
              };
              return (
                <View style={{ gap: 8 }}>
                  <View>
                    <Text style={s.sec}>今日はどんな集まり？</Text>
                    <Text style={s.toggleSub}>まとめて変わる。あとで1つずつ変えてもOK</Text>
                  </View>
                  <View style={s.presetGrid}>
                    {PRESETS.map(([k, t, sub]) => {
                      const dis = k === 'date' && (n !== 2 || !!MC.name);
                      const on = now === k;
                      return (
                        <Tap key={k} onPress={() => apply(k)} disabled={dis} accessibilityState={{ selected: on, disabled: dis }} style={[s.preset, on && s.presetOn, dis && { opacity: 0.45 }]}>
                          {on && <View style={{ position: 'absolute', top: 12, right: 12 }} pointerEvents="none"><DrawCheck color={C.yuru} /></View>}
                          <Text style={s.toggleText}>{t}</Text>
                          <Text style={s.toggleSub}>{dis ? '2人の時だけ' : sub}</Text>
                        </Tap>
                      );
                    })}
                  </View>
                </View>
              );
            })()}
            <Text style={s.sec}>よく変えるもの</Text>
            <Toggle label="効果音" sub="めくる音・ガチャ・爆発" on={sound} onPress={() => onSound(!sound)} />
            {sound && (
              <View style={s.volRow} accessibilityLabel="音量">
                <Text style={s.volLabel}>音量</Text>
                {([[1, '小'], [2, '中'], [3, '大']] as const).map(([v, t]) => (
                  <Tap key={v} onPress={() => onVol(v)} accessibilityState={{ selected: vol === v }} style={[s.volBtn, vol === v && s.volOn]}>
                    <Text style={[s.volText, vol === v && { color: C.ink }]}>{t}</Text>
                  </Tap>
                ))}
              </View>
            )}
            {/* 案2 振動は「よく変えるもの」へ（音量のすぐ下） */}
            <Toggle label="振動" sub="アウト・セーフ・罰が決まった時にブルッ" on={vibe} onPress={() => onVibe(!vibe)} />
            <Toggle label="お酒なし（全員）" sub="「飲む」罰やお題を出さへん。1人だけならメンバーの名前を押す" on={sober} onPress={() => onSober(!sober)} />
            <Toggle label="お題の読み上げ" sub="札が出たら声で読む（爆弾の中身は読まへん）" on={voice} onPress={() => onVoice(!voice)} />
            <Text style={s.sec}>まとまりごと</Text>
            <Group title="遊びのルール" count={11} sub="ダブルチャンス・練習1周・もうひと押し・古今東西・天丼・空気を読む・体に触るのなし・パス券・駆け引き・帰る時間・お水タイム">
              <Toggle label="ダブルチャンス" sub="お題の前にたまに「ダブルチャンスに挑戦するか？」が出る" on={dblOn} onPress={() => onDbl(!dblOn)} />
              <Toggle label="古今東西" sub="お題に「古今東西」「山手線ゲーム」の札を出す" on={kokon} onPress={() => onKokon(!kokon)} />
              <TonightRules Toggle={Toggle} />
              <Toggle label="駆け引きあり" sub="ハイ&ローで降りられる・ロシアンタップで1回パス" on={gamble} onPress={() => onGamble(!gamble)} />
              <Toggle label="体に触るのなし" sub="くすぐり・ハグ・肩もみ系の罰と命令を出さへん" on={noTouch} onPress={() => onNoTouch(!noTouch)} />
              <Toggle label="初めてのゲームは練習1周" sub="初めて遊ぶゲームは、最初の1周（1回戦）を罰なしの練習にする" on={practice} onPress={() => onPractice(!practice)} />
              <Toggle label="もうひと押しの質問" sub="話すお題の下に聞き手の質問を3つ出す。初めまして・デートの時はいつも出る" on={oshi} onPress={() => onOshi(!oshi)} />
              <Toggle label="パス券" sub="1人1回、罰をゆるい罰に替えられる" on={passOn} onPress={() => onPass(!passOn)} />
              <GoHome time={goHome} onChange={onGoHome} />
              <Toggle label="お水タイム" sub="30分ごとに「全員お水をひと口」のお知らせ" on={water} onPress={() => onWater(!water)} />
            </Group>
            <Group title="お題と罰の札" count={8} sub="平成パック・流行語・マイお題・マイ罰・もう出さん札・出たお題の記録">
              <TonightPacks Toggle={Toggle} />
              <CardSettings />
            </Group>
            <Group title="シール帳" count={SEALS.length} sub="遊ぶと集まるシール。このスマホの中だけ">
              <SealBook />
            </Group>
            <Group title="演出" count={6} sub="実況・入場・伏せて出す・振ってガチャ・カメラ・メーター">
              <LiveSettings Toggle={Toggle} hideHead />
            </Group>
            <Group title="画面" count={view ? 5 : 2} sub={view ? '番の交代・今やること・考える時間・向かい合わせ・暗い店' : '番の交代・向かい合わせ'}>
              <Toggle label="番の交代" sub="アホお題で札が飛んで、次の人の名前つき札が来る" on={handoff} onPress={() => onHandoff(!handoff)} />
              {view && <Toggle label="今やることを1行で" sub="アホお題の札に「たろうがやる・みんなで判定」みたいに出す" on={view.nowLine} onPress={() => view.onNowLine(!view.nowLine)} />}
              {view && (
                <View style={s.volRow} accessibilityLabel="考える時間のバー">
                  <Text style={s.volLabel}>考える時間</Text>
                  {([[0, 'なし'], [20, '20秒'], [30, '30秒'], [60, '60秒']] as const).map(([v, t]) => (
                    <Tap key={v} onPress={() => view.onThink(v)} accessibilityState={{ selected: view.think === v }} style={[s.volBtn, view.think === v && s.volOn]}>
                      <Text style={[s.volText, view.think === v && { color: C.ink }]} numberOfLines={1}>{t}</Text>
                    </Tap>
                  ))}
                </View>
              )}
              <Toggle label="向かい合わせ表示" sub="机の真ん中に置いて両側から読める" on={dual} onPress={() => onDual(!dual)} />
              {view && <Toggle label="暗い店モード" sub="居酒屋やバーの暗い席で、白い札とボタンをまぶしくしない" on={view.dim} onPress={() => view.onDim(!view.dim)} />}
            </Group>
            {!night && (
              <View style={[s.nightBox, { borderColor: 'rgba(182,156,255,0.6)' }]}>
                <View style={s.nightHeadRow}>
                  <Text style={s.nightHead}>夜モード</Text>
                  <Text style={s.age}>20歳以上</Text>
                </View>
                <Text style={s.note}>恋愛・下ネタ寄りのお題が混ざる。全員が20歳以上で、全員OKの時だけ。選んだら確認画面が出る。</Text>
                {onNightAsk ? (
                  <View style={s.row}>
                    {(['yoru', 'shinya'] as const).map((v) => {
                      const col = v === 'shinya' ? C.deep : C.night;
                      return (
                        <Tap key={v} onPress={() => onNightAsk(v)} style={[s.lv, { borderColor: col, minHeight: 64, justifyContent: 'center' }]}>
                          <Text style={[s.lvText, { color: col }]}>{v === 'yoru' ? '夜をオン' : '深夜をオン'}</Text>
                          <Text style={s.lvSub}>{v === 'yoru' ? 'たまに下ネタ・しゃべるだけ' : '全部下ネタ・軽いタッチあり'}</Text>
                        </Tap>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={s.note}>ゲームが終わってから、最初の画面の設定でオンにできる</Text>
                )}
              </View>
            )}
            {night && (
              <View style={s.nightBox}>
                <View style={s.nightHeadRow}>
                  <Text style={s.nightHead}>夜モード</Text>
                  <Text style={s.age}>20歳以上</Text>
                </View>
                {ALLOW_SHINYA && (
                  <View style={s.row}>
                    {(['yoru', 'shinya'] as const).map((v) => {
                      const on = night === v;
                      const col = v === 'shinya' ? C.deep : C.night;
                      // 深夜に上げる時は確認画面をはさむ（最初の画面だけ）
                      const up = v === 'shinya' && night !== 'shinya';
                      const locked = up && !onNightAsk;
                      return (
                        <Tap
                          key={v}
                          disabled={locked}
                          onPress={() => (up ? onNightAsk?.('shinya') : onNight(v))}
                          accessibilityState={{ selected: on, disabled: locked }}
                          style={[s.lv, { borderColor: col, opacity: on ? 1 : locked ? 0.35 : 0.55 }, on && { backgroundColor: col }]}
                        >
                          <Text style={[s.lvText, on && { color: C.ink }]}>{v === 'yoru' ? '夜' : '深夜'}</Text>
                          <Text style={[s.lvSub, on && { color: C.ink }]}>{v === 'yoru' ? 'たまに下ネタ' : locked ? '最初の画面で選べる' : '全部下ネタ'}</Text>
                        </Tap>
                      );
                    })}
                  </View>
                )}
                <Text style={s.note}>夜はしゃべるだけ、深夜は軽いタッチあり（脱ぐ系はなし）。下ネタ・タッチNGの人には振られへん。夜お題は「無理」で罰なしパス。</Text>
                <Tap style={s.ghost} onPress={() => { onNight(false); onClose(); }}>
                  <Text style={s.ghostText}>夜モードをやめる</Text>
                </Tap>
              </View>
            )}
            <Tap
              style={s.ghost}
              onPress={() => {
                resetSeen();
                onClose();
              }}
            >
              <Text style={s.ghostText}>ひと言説明をもう1回出す</Text>
              <Text style={s.ghostSub}>ゲーム中に出る「わかった」の説明がまた出る</Text>
            </Tap>
            <Tap style={s.ghost} onPress={onClose}>
              <Text style={s.ghostText}>閉じる</Text>
            </Tap>
            <Tap onPress={() => setPrivacy(true)} hitSlop={8}>
              <Text style={s.foot}>プライバシーポリシー・お酒は20歳から。飲めへん人はソフドリでOK</Text>
            </Tap>
          </ScrollView>
        </SwipeSheet>
      </Pressable>
      <Modal visible={privacy} transparent animationType="slide" onRequestClose={() => setPrivacy(false)}>
        <Pressable style={s.back} onPress={() => setPrivacy(false)}>
          <Pressable style={s.sheet} onPress={() => {}}>
            <ScrollView contentContainerStyle={{ gap: 12 }}>
              <Text style={s.title}>プライバシーポリシー</Text>
              {PRIVACY.map(([h, t]) => (
                <View key={h} style={{ gap: 2 }}>
                  <Text style={s.toggleText}>{h}</Text>
                  <Text style={s.note}>{t}</Text>
                </View>
              ))}
              <Tap style={s.ghost} onPress={() => setPrivacy(false)}>
                <Text style={s.ghostText}>閉じる</Text>
              </Tap>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </Modal>
  );
}

/** プライバシーポリシー（Web版の /privacy.html と同じ中身） */
const PRIVACY: [string, string][] = [
  ['集める情報', 'ノリダンは、個人を特定できる情報を集めません。アカウント登録もありません。'],
  ['端末の中だけに保存するもの', '入力したメンバーの名前・性別・「下ネタ・タッチNG」の設定、効果音などの設定、よく遊ぶモードの回数、自分で書いたお題・罰（マイお題）、「もう出さん」にした札、もう出たお題の記録、遊んでいる途中の点数と罰の数。端末の中にだけ保存して、外には送りません。アプリを消すと一緒に消えます。'],
  ['マイク・カメラ・モーションセンサー', '「声デカ選手権」と「盛り上がりメーター」はマイクで声の大きさだけを測ります。測るために音を一瞬だけ一時ファイルにして、すぐ消します。音を残したり外に送ったりはしません。「逆さまものまね」は、逆さまに流すために声を1回4秒まで録ります。その回が終わるか、遊びを出たら消し、外には送りません。「接写クイズ」はカメラで物の写真を撮ります。1問ごとに消し、外には送りません。「罰の瞬間カメラ」はカメラで写真を撮ります。写真はこの端末の中だけで、外には送りません。次のゲームを始めたら消えます。「傾けたらアウト」「全力シェイク」「おでこ当て」「チンチロ」などは端末の傾きや動きを使います。これも保存・送信はしません。どれも使う時に許可を聞きます。'],
  ['結果画像の共有', '「画像でシェア」は、作った画像を端末の共有機能に渡すだけです。どこに送るかは使う人が選びます。'],
  ['広告・解析', '広告や利用状況の解析ツールは使っていません。アプリが止まった時も、その中身を外に送ることはしません。'],
  ['対象年齢', 'このアプリは18歳以上向けです（App Store の年齢区分 18+）。夜モード・深夜モードは、全員が20歳以上で全員がOKした時だけオンにできます。'],
  ['お酒について', 'お酒は20歳になってから。飲めない人はソフトドリンクで遊べます。無理に飲ませないでください。'],
];

function Toggle({ label, sub, on, onPress }: { label: string; sub: string; on: boolean; onPress: () => void }) {
  return (
    <Tap style={s.toggle} onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }}>
      <View style={{ flex: 1 }}>
        <Text style={s.toggleText}>{label}</Text>
        <Text style={s.toggleSub}>{sub}</Text>
      </View>
      <Switch on={on} />
    </Tap>
  );
}

const s = StyleSheet.create({
  grp: { borderRadius: R.lg, backgroundColor: 'rgba(244,244,245,0.05)' },
  grpHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  grpCount: { color: C.muted, fontSize: 12, fontWeight: '800' },
  sec: { color: C.paper, opacity: 0.6, fontSize: 12, fontWeight: '900', letterSpacing: 1, marginTop: 4 },
  volRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  volLabel: { color: C.muted, fontSize: 12, fontWeight: '800', paddingHorizontal: 4 },
  volBtn: { flex: 1, paddingVertical: 8, borderRadius: R.md, borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)', alignItems: 'center' },
  volOn: { backgroundColor: C.cream, borderColor: 'transparent' },
  volText: { color: C.paper, fontSize: 14, fontWeight: '900' },
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#191a1d', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 32, maxHeight: '88%', width: '100%', maxWidth: 560, alignSelf: 'center' },
  grip: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(244,244,245,0.25)', alignSelf: 'center' },
  title: { fontFamily: F.display, fontSize: 24, color: C.paper },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: R.md, borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)' },
  toggleText: { color: C.paper, fontWeight: '900', fontSize: 14 },
  toggleSub: { color: C.muted, fontSize: 12, fontWeight: '700', marginTop: 2 },
  state: { color: C.paper, fontWeight: '900', fontSize: 12, paddingVertical: 4, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(244,244,245,0.1)', overflow: 'hidden' },
  stateOn: { backgroundColor: C.yuru, color: C.ink },
  nightBox: { borderWidth: 1, borderColor: C.night, borderRadius: R.md, padding: 16, gap: 12 },
  nightHead: { color: C.night, fontSize: 12, fontWeight: '900', letterSpacing: 3 },
  nightHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  age: { color: C.ink, backgroundColor: C.night, fontSize: 12, fontWeight: '900', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  foot: { color: C.muted, fontSize: 12, fontWeight: '700', textAlign: 'center', textDecorationLine: 'underline' },
  row: { flexDirection: 'row', gap: 8 },
  lv: { flex: 1, borderWidth: 1, borderRadius: R.md, paddingVertical: 12, alignItems: 'center' },
  lvText: { color: C.paper, fontWeight: '900', fontSize: 16 },
  lvSub: { color: C.paper, fontSize: 12, fontWeight: '700' },
  note: { color: C.muted, fontSize: 12, lineHeight: 20 },
  ghost: { borderWidth: 2, borderColor: 'rgba(244,244,245,0.16)', borderRadius: R.lg, padding: 16, alignItems: 'center' },
  ghostText: { color: C.paper, fontWeight: '900' },
  ghostSub: { color: C.muted, fontSize: 12, fontWeight: '700', marginTop: 2 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { width: '48.5%', flexGrow: 1, flexBasis: '45%', minHeight: 60, gap: 2, paddingVertical: 12, paddingHorizontal: 12, borderRadius: R.lg, borderWidth: 1.5, borderColor: 'rgba(244,244,245,0.2)' },
  presetOn: { borderColor: C.yuru, backgroundColor: 'rgba(255,210,63,0.14)' },
});
