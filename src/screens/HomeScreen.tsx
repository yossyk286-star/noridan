import type { ComponentRef } from 'react';
import { TOD_COLOR, todNow } from '../lib/live';
import { MC } from '../lib/tonight';
import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { DATE_REL, DATE_RELS, iniFit, initialOf } from '../lib/game';
import { Tap } from '../components/Tap';
import { Animated, Easing, ScrollView, Share, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { Text } from '../components/JaText';
import { Empty } from '../components/Empty';
import { C, F, bodyFont, MOTION, LEVEL_LABEL, LEVEL_SUB, ROLE, alpha, colorOf, disabledBox, disabledText, R, SH } from '../theme';
import { Icon } from '../components/Icon';
import icchiJson from '../data/icchi.json';
import qrJson from '../data/qr.json';
import { Pop, Switch, expandFrom, isCalm, useBootOnce } from '../components/Motion';
import { ALLOW_SHINYA, CONTENT, SHY, setShyCount, setShyPref } from '../lib/game';
import { HELP } from '../lib/help';
import { usePrefs } from '../lib/prefs';
import type { Level, Member, Mode, Night } from '../types';
import type { IconName } from '../components/Icon';
import { load, save } from '../lib/storage';
import { play } from '../lib/sound';
import { MODE_TITLE } from '../components/ModeParts';
import { PLACES, pickPlace, placeNg, usePlace } from '../lib/place';

type Props = {
  members: Member[];
  isExample: boolean;
  level: Level;
  night: Night;
  onMembers: (m: Member[]) => void;
  /** 例の3人で試す（最初は空） */
  onExample?: () => void;
  onLevel: (l: Level) => void;
  onNight: (n: Night) => void;
  onStart: (m: Mode) => void;
  onSettings: () => void;
  /** 前回遊んだメンバー（最大3組） */
  groups?: Member[][];
  /** 2=モード選択から始める（ゲームから戻ってきた時） */
  initialStep?: 1 | 2;
  /** 設定の「夜モードをオンにする」が押されたら増える（確認画面を出す合図） */
  nightAskReq?: { n: number; kind: 'yoru' | 'shinya' } | null;
  /** モード選択の上に出す道具（帰る時間・幹事の道具・チーム戦） */
  tools?: React.ReactNode;
  /** 上の細いボタン列（幹事の道具・チーム戦） */
  onKanji?: () => void;
  team?: { on: boolean; onToggle: () => void };
  /** 「前回のメンバー」に出すひとこと（前回の戦犯・通算） */
  lastNote?: string;
  /** おまかせメドレー：ゲームの数と、始める */
  medN?: number;
  onMedN?: (v: number) => void;
  /** 案29 さっきの続きから */
  resume?: { title: string; line: string; onPress: () => void } | null;
  onMedley?: () => void;
  /** 改善09 「今日は飲む？」で選んだ時（true=お酒なし） */
  onSober?: (on: boolean) => void;
};

const LEVELS: Level[] = ['yurume', 'futsu', 'jigoku'];
const MAX = 12;

export default function HomeScreen(props: Props) {
  const { night, onNight, isExample, onMembers, nightAskReq } = props;
  const [step, setStep] = useState<1 | 2>(props.initialStep ?? 1);
  /** 確認画面：夜モード（設定から）か深夜モード（夜モード中に「深夜」を選んだ時） */
  const [asking, setAsking] = useState<false | 'yoru' | 'shinya'>(false);
  /** メンバーをいじったら「前回のメンバー」の大きいボタンは引っ込める */
  const [edited, setEdited] = useState(false);
  useEffect(() => {
    if (nightAskReq) setAsking(nightAskReq.kind);
  }, [nightAskReq]);

  if (asking)
    return (
      <NightAsk
        kind={asking}
        onOk={() => {
          onNight(asking);
          setAsking(false);
        }}
        onCancel={() => setAsking(false)}
      />
    );
  return step === 1 ? (
    <StepMembers
      {...props}
      restored={!isExample && !edited}
      onMembers={(m) => {
        setEdited(true);
        onMembers(m);
      }}
      onNext={() => setStep(2)}
    />
  ) : (
    <StepMode {...props} onBack={() => setStep(1)} onAskDeep={() => setAsking('shinya')} />
  );
}

function Dot({ i, name, size = 34 }: { i: number; name: string; size?: number }) {
  return (
    <View style={[s.dot, { width: size, height: size, borderRadius: size / 2, backgroundColor: colorOf(i) }]}>
      <Text style={[s.dotText, { fontSize: size * 0.44 }, iniFit(name)]}>{name}</Text>
    </View>
  );
}

function Steps({ n, label }: { n: 1 | 2; label: string }) {
  return (
    <View style={s.steps}>
      <View style={[s.stepBar, s.stepOn]} />
      <View style={[s.stepBar, n === 2 && s.stepOn]} />
      <Text style={s.stepLabel}>{label}</Text>
    </View>
  );
}

function Gear({ onPress }: { onPress: () => void }) {
  return (
    <Tap onPress={onPress} style={s.iconBtn} accessibilityLabel="設定">
      <Icon name="gear" color={C.paper} />
    </Tap>
  );
}

function StepMembers({ members, isExample, night, groups, restored, onExample, onMembers, onSettings, onNext, lastNote, onStart }: Props & { restored: boolean; onNext: () => void }) {
  const [name, setName] = useState('');
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [addMsg, setAddMsg] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const ok = members.length >= 2;
  // 案11 「初めましての人がおる」スイッチ（3人以上の時だけ効く）
  const [shy, setShyState] = useState(SHY.on);
  useEffect(() => {
    const f = (on: boolean) => setShyState(on);
    SHY.fns.add(f);
    load<unknown>('nd_shy', false).then((v) => setShyPref(v === true));
    return () => { SHY.fns.delete(f); };
  }, []);
  useEffect(() => { setShyCount(members.length); }, [members.length]);
  const others = (groups ?? []).filter((g) => g.map((m) => m.name).join() !== members.map((m) => m.name).join());
  const last = restored && ok; // 前回のメンバーがそのまま残ってる

  /** 名前を入れてEnterでどんどん追加 */
  const add = () => {
    const n = name.trim().slice(0, 10);
    if (!n) return;
    const base = isExample ? [] : members;
    // 同じ名前・13人目は入れへん（投票や順位で誰かわからへんようになるので）。理由はひとこと出す
    const err = base.length >= MAX ? `${MAX}人までやで` : base.some((m) => m.name === n) ? `「${n}」はもうおるで。ちょっと変えて入れて` : '';
    setAddMsg(err);
    if (err) return;
    onMembers([...base, { name: n }]);
    setName('');
    setTimeout(() => input.current?.focus(), 0);
  };
  const rename = (i: number, t: string) => {
    const n = t.trim().slice(0, 10);
    if (!n || n === members[i]?.name) return;
    if (members.some((m, k) => k !== i && m.name === n)) { setAddMsg(`「${n}」はもうおるで。ちょっと変えて入れて`); return; }
    setAddMsg('');
    onMembers(members.map((m, k) => (k === i ? { ...m, name: n } : m)));
  };
  const [mc, setMc] = useState<string | null>(MC.name);
  useEffect(() => { if (mc !== MC.name) setMc(MC.name); }, [members]); // 起動時の読み込みが後から来た時
  const setMcName = (x: string | null) => { MC.name = x; setMc(x); save('nd_mc', x ? { name: x } : null); };
  const toggleNg = (i: number) => onMembers(members.map((m, j) => (j === i ? { ...m, ng: !m.ng } : m)));
  // 案09 人ごとのお酒なし（全員なら設定の「お酒なし」と同じ）
  const toggleSo = (i: number) => onMembers(members.map((m, j) => { if (j !== i) return m; const { so, ...rest } = m; return so ? rest : { ...rest, so: true }; }));
  const allSober = CONTENT.sober;
  // 性別：押したらその性別、もう1回押したら未設定に戻る
  const setSex = (i: number, v: 'm' | 'f') =>
    onMembers(members.map((m, j) => {
      if (j !== i) return m;
      const { sex, ...rest } = m;
      return sex === v ? rest : { ...rest, sex: v };
    }));
  const boot = useBootOnce();
  const logoColor = night === 'shinya' ? C.deep : night ? C.night : C.yuru;
  // 夜が深まると画面も変わる（夜モードの時はそっちを優先）
  const tod = night ? null : todNow();
  const sel = open !== null && members[open] ? open : null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={s.top}>
          <View style={{ flex: 1 }}>
            {tod && <Text style={[s.todSub, { color: TOD_COLOR[tod.k] }]}>{tod.sub}</Text>}
            <Pop on={boot}>
              {night ? (
                <Neon color={logoColor} style={s.logo}>ノリダン</Neon>
              ) : (
                <Text style={[s.logo, { color: logoColor }]} numberOfLines={1} adjustsFontSizeToFit>ノリダン</Text>
              )}
            </Pop>
            <Text style={[s.catch, night && { color: logoColor, textShadowColor: logoColor, textShadowRadius: 8 }]}>{night === 'shinya' ? '深夜モード 発動中' : night ? '夜モード 発動中' : tod ? tod.line : 'ノリで盛り上がる、集まりのゲーム'}</Text>
          </View>
          <Gear onPress={onSettings} />
        </View>

        {last && (
          <>
            <Pop on={boot} delay={180}><Tap style={s.lastGroup} onPress={onNext} accessibilityLabel="前回のメンバーでこのまま遊ぶ">
              <Text style={s.lastHead}>前回のメンバー</Text>
              <View style={s.lastRow}>
                {members.slice(0, 6).map((m, i) => (
                  <Pop key={i} on={boot} delay={240 + i * 50} style={s.lastDot}><Dot i={i} name={initialOf(members, i)} size={30} /></Pop>
                ))}
                <Text style={s.lastNames} numberOfLines={1}>{members.map((m) => m.name).join('・')}</Text>
              </View>
              {!!lastNote && <Text style={s.lastNote}>{lastNote}</Text>}
              <View style={s.lastGoRow}><Text style={s.lastGo}>このまま遊ぶ</Text><Icon name="play" color={C.ink} size={18} /></View>
            </Tap></Pop>
            <Text style={s.h2}>それか、メンバーを変える</Text>
          </>
        )}

        <View style={s.memHead}>
          <StepHead title="メンバー" sub={`${members.length}人`} />
          {isExample ? (
            <Tap onPress={() => onMembers([])}>
              <Text style={s.textBtn}>例を全部消す</Text>
            </Tap>
          ) : !members.length && onExample ? (
            <Tap onPress={onExample}>
              <Text style={s.textBtn}>例の3人で試す</Text>
            </Tap>
          ) : null}
        </View>
        <View style={s.row}>
          <TextInput
            ref={input}
            style={[s.input, { flex: 1 }, bodyFont()]}
            value={name}
            onChangeText={(t) => { setName(t); if (addMsg) setAddMsg(""); }}
            maxLength={10}
            placeholder={members.length ? '名前を入れて Enter' : '名前を入れてな'}
            placeholderTextColor={C.muted}
            returnKeyType="done"
            blurOnSubmit={false}
            onSubmitEditing={add}
          />
          <Tap style={s.plus} onPress={add} accessibilityLabel="追加">
            <Icon name="plus" color={C.ink} size={24} />
          </Tap>
        </View>
        {!!addMsg && <Text style={s.addMsg} accessibilityRole="alert">{addMsg}</Text>}

        {!members.length && (
          <View style={s.hcRow} accessibilityLabel="名前なしで人数だけ選ぶ">
            <Text style={s.hcNote}>名前を打つのがめんどいなら、人数だけ選んで始める（あとで名前を押して変えられる）</Text>
            {[2, 3, 4, 5, 6, 7, 8].map((n) => (
              <Tap key={n} style={s.hcBtn} accessibilityLabel={`${n}人で始める`} onPress={() => { setAddMsg(''); onMembers(Array.from({ length: n }, (_, k) => ({ name: `${k + 1}番さん` }))); onNext(); }}>
                <Text style={s.hcText}>{n}</Text>
              </Tap>
            ))}
          </View>
        )}
        {isExample && <Text style={s.note}>↓は例。自分らの名前に入れ替えてな</Text>}

        <View style={s.chips}>
          {members.map((m, i) => (
            <View key={`${m.name}-${i}`} style={[s.chip, sel === i && { borderColor: colorOf(i) }]}>
              <Tap onPress={() => setOpen(sel === i ? null : i)} accessibilityLabel={`${m.name}の男女・お酒なしを選ぶ`} accessibilityState={{ expanded: sel === i }} style={s.chipName}>
                <Dot i={i} name={initialOf(members, i)} size={30} />
                <Text style={s.chipText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{m.name}</Text>
                {!!m.sex && <Text style={s.chipSub}>{m.sex === 'm' ? '男' : '女'}</Text>}
                {(m.so || allSober) && <View accessibilityLabel="お酒なし"><Icon name="cup" color={ROLE.info} size={15} /></View>}
                {night && m.ng && <Text style={[s.chipSub, { color: C.night }]}>NG</Text>}
              </Tap>
              <Tap onPress={() => { setOpen(null); onMembers(members.filter((_, j) => j !== i)); }} accessibilityLabel={`${m.name}を外す`} style={s.x}>
                <Icon name="close" color={C.muted} size={15} />
              </Tap>
            </View>
          ))}
        </View>
        {sel !== null && (
          <View style={[s.detail, { borderColor: colorOf(sel) }]}>
            {/* 案10 名前を変える（人数だけで始めた「1番さん」をあとから名前に） */}
            <TextInput
              key={`rn-${sel}-${members[sel].name}`}
              style={[s.input, s.rename, bodyFont()]}
              defaultValue={members[sel].name}
              maxLength={10}
              returnKeyType="done"
              accessibilityLabel="名前を変える"
              selectTextOnFocus
              onEndEditing={(e) => rename(sel, e.nativeEvent.text)}
              onSubmitEditing={(e) => rename(sel, e.nativeEvent.text)}
            />
            <View style={s.sex} accessibilityLabel={`${members[sel].name}の性別`}>
              {(['m', 'f'] as const).map((v, k) => {
                const on = members[sel].sex === v;
                return (
                  <Tap key={v} onPress={() => setSex(sel, v)} accessibilityState={{ selected: on }} style={[s.sexBtn, k > 0 && s.sexSep, on && { backgroundColor: v === 'm' ? '#3ec7ff' : '#ff5aa5' }]}>
                    <Text style={[s.sexText, on && { color: C.ink }]}>{v === 'm' ? '男' : '女'}</Text>
                  </Tap>
                );
              })}
            </View>
            <Tap onPress={() => toggleSo(sel)} disabled={allSober} accessibilityState={{ selected: !!(members[sel].so || allSober), disabled: allSober }} style={[s.ng, s.so, (members[sel].so || allSober) && s.soOn]}>
              <Icon name="cup" color={members[sel].so || allSober ? C.ink : C.muted} size={15} />
              <Text style={[s.ngText, (members[sel].so || allSober) && { color: C.ink }]}>{allSober ? '全員お酒なし（設定）' : members[sel].so ? 'お酒なし' : 'お酒を飲む'}</Text>
            </Tap>
            {night && (
              <Tap onPress={() => toggleNg(sel)} accessibilityState={{ selected: !!members[sel].ng }} style={[s.ng, members[sel].ng && s.ngOn]}>
                <Text style={[s.ngText, members[sel].ng && { color: C.ink }]}>{members[sel].ng ? '下ネタ・タッチNG' : '下ネタ・タッチOK'}</Text>
              </Tap>
            )}
            {members.length >= 3 && (
              <Tap onPress={() => { const m = members[sel]; const rest = members.filter((_, j) => j !== sel); setOpen(null); onMembers(mc ? [...rest, { name: mc }] : rest); setMcName(m.name); }} style={[s.ng, s.mcBtn]} accessibilityLabel={`${members[sel].name}を司会にする`}>
                <Text style={s.mcDot}>司</Text>
                <Text style={s.ngText}>司会にする（番も罰もなし）</Text>
              </Tap>
            )}
          </View>
        )}
        {!!mc && (
          <View style={s.mcChip}>
            <Text style={s.mcDot}>司</Text>
            <Text style={[s.ngText, { flex: 1 }]} numberOfLines={2}>{`${mc}は司会（番も罰もなし）`}</Text>
            <Tap onPress={() => { if (!members.some((m) => m.name === mc)) onMembers([...members, { name: mc }]); setMcName(null); }} style={s.mcBack} accessibilityLabel="司会をメンバーに戻す">
              <Text style={s.ngText}>メンバーに戻す</Text>
            </Tap>
          </View>
        )}
        {members.length > 0 && !isExample ? <Text style={s.note}>{night ? '名前を押すと 男/女・お酒なし・下ネタ・タッチNG を選べる（男/女は深夜のペアゲームだけで使う。入れんでもOK）' : '名前を押すと、その人だけ「お酒なし」にできる（飲む罰が出えへん）'}</Text> : null}

        {others.length > 0 && (
          <View style={{ gap: 8, marginTop: 8 }}>
            <Text style={s.h2}>ほかのメンバー</Text>
            {others.map((g, k) => (
              <Tap key={k} style={s.group} onPress={() => onMembers(g.map((m) => ({ ...m })))}>
                <Icon name="users" color={C.muted} size={20} />
                <Text style={s.groupText} numberOfLines={1}>{g.map((m) => m.name).join('・')}</Text>
              </Tap>
            ))}
          </View>
        )}
        {ok && members.length >= 3 && !isExample && (
          <Tap onPress={() => { setShyPref(!shy); save('nd_shy', !shy); }} accessibilityRole="switch" accessibilityState={{ checked: shy }} accessibilityLabel="初めましての人がおる" style={s.dateSw}>
            <View style={s.dateIc}><Icon name="users" color="#fff" size={20} /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.dateTitle}>初めましての人がおる</Text>
              <Text style={s.dateSub}>{shy ? '身内ネタ・キツい指名・元恋人の札を外してる' : 'オンにすると、身内ネタ・キツい指名・元恋人の札を外す'}</Text>
            </View>
            <Switch on={shy} color={ROLE.turn} />
          </Tap>
        )}
        {ok && !isExample && <QuickPicks members={members} onStart={onStart} shy={shy} />}
        <Daily n={Math.max(2, members.length)} />
      </ScrollView>
      <View style={s.dock}>
        <Tap style={[s.big, !ok && disabledBox(C.paper)]} disabled={!ok} onPress={onNext}>
          <Text style={[s.bigText, !ok && { color: disabledText(C.paper) }]}>{ok ? `この${members.length}人で遊ぶ` : '2人以上入れてな'}</Text>
        </Tap>
      </View>
    </View>
  );
}

/** 改善09 その日最初にゲームを選ぶ時だけ「罰はどうする？」（中身は設定の「お酒なし」と同じ。あとで設定から変えられる）
 *  12/22 前は「今日は飲む？／お酒あり」。審査で最初に目に入る字なので、飲むことやなく罰の選び方として聞く */
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function DrinkAsk({ onPick }: { onPick: (sober: boolean) => void }) {
  const [show, setShow] = useState(false);
  useEffect(() => { load<string>('nd_drinkday', '').then((v) => setShow(v !== todayKey())); }, []);
  if (!show) return null;
  const pick = (sober: boolean) => { onPick(sober); save('nd_drinkday', todayKey()); setShow(false); };
  return (
    <View style={s.drink} accessibilityLabel="罰はどうする？">
      <Text style={s.drinkH}>罰はどうする？</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {/* 05 お酒あり・なしは同じ見た目 */}
        <Tap style={s.drinkBtn} onPress={() => pick(false)} accessibilityRole="button">
          <Text style={s.drinkB}>ひと口もあり</Text>
          <Text style={s.drinkS}>ソフドリOK</Text>
        </Tap>
        <Tap style={s.drinkBtn} onPress={() => pick(true)} accessibilityRole="button">
          <Text style={s.drinkB}>飲まへん罰だけ</Text>
          <Text style={s.drinkS}>飲む罰なし</Text>
        </Tap>
      </View>
      <Text style={s.drinkNote}>あとで設定の「お酒なし」で変えられる</Text>
    </View>
  );
}

function StepMode({ members, level, night, onLevel, onNight, onStart, onSettings, onBack, onAskDeep, tools, medN, onMedN, onMedley, onKanji, team, resume, onSober }: Props & { onBack: () => void; onAskDeep: () => void }) {
  const [medOpen, setMedOpen] = useState(false);
  const { date, setDate, dateRel, setDateRel } = usePrefs();
  const rel = DATE_REL[dateRel ?? 'first'];
  // デートモード：2人の時だけ、オンなら2人用のお題と罰
  const dateMode = members.length === 2 && !MC.name && date !== false;
  const place = usePlace(); // 12/24 いまどこ？で合わへん遊びはおすすめにも出さへん
  const hero = (() => {
    if (dateMode) return { m: 'odai' as Mode, label: 'デートのおすすめ' };
    // 人数で出し分け：2〜3人は傾け・ハイロー、6人以上はウルフ・投票（深夜は時間のおすすめを優先）
    const n = members.length;
    if (!(todNow()?.k === 'late' && !night)) {
      const pair: Mode[] | null = n <= 3 ? ['tilt', 'hilo'] : n >= 6 ? ['wolf', 'vote'] : null;
      if (pair) {
        const m = pair[new Date().getDate() % 2];
        const e = MODE_LIST.find((x) => x.m === m);
        if (e && !placeNg(m, place) && !(e.min && n < e.min)) return { m, label: `${n}人のおすすめ` };
      }
    }
    const t = night ? null : todNow();
    const e = t && t.hero !== 'odai' ? MODE_LIST.find((x) => x.m === t.hero) : null;
    if (!t || !e || placeNg(e.m, place) || (e.min && members.length < e.min)) return { m: 'odai' as Mode, label: '迷ったらこれ' };
    return { m: e.m, label: t.k === 'late' ? '深夜のおすすめ' : '今の時間のおすすめ' };
  })();
  const heroRef = useRef<ComponentRef<typeof View>>(null);
  const { width } = useWindowDimensions();
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <View style={[s.top, { alignItems: 'center' }]}>
        <Tap onPress={onBack} style={s.iconBtn} accessibilityLabel="メンバーに戻る">
          <Icon name="back" color={C.paper} />
        </Tap>
        <Tap onPress={onBack} style={s.memPill} accessibilityLabel="メンバーを変える">
          {members.slice(0, width < 361 ? 3 : 6).map((m, i) => (
            <Dot key={i} i={i} name={initialOf(members, i)} size={28} />
          ))}
          <Text style={s.memPillText}>{members.length}人</Text>
          <Text style={s.memPillSub}>変える</Text>
        </Tap>
        <Gear onPress={onSettings} />
      </View>

      {/* 地獄度：細い切り替えスイッチ（お題・罰の攻め具合） */}
      <Text style={s.lvNote}>地獄度：お題と罰のキツさ<Text style={{ color: C.paper, fontWeight: '700' }}>{`　${LEVEL_SUB[level]}`}</Text></Text>
      <View style={s.seg} accessibilityLabel="地獄度（お題・罰の攻め具合）">
        {LEVELS.map((l) => {
          const on = level === l;
          const look = l === 'yurume' ? { bg: C.yuru, fg: C.ink } : l === 'futsu' ? { bg: C.futsu, fg: C.ink } : { bg: '#000', fg: C.blood };
          return (
            <Tap
              key={l}
              onPress={() => onLevel(l)}
              accessibilityState={{ selected: on }}
              style={[s.segBtn, on && { backgroundColor: look.bg }, on && l === 'jigoku' && { borderWidth: 2, borderColor: C.blood }]}
            >
              <Text style={[s.segText, on && { color: look.fg }]}>{LEVEL_LABEL[l]}</Text>
            </Tap>
          );
        })}
      </View>

      {members.length === 2 && !!MC.name && <Text style={s.dateSub}>{`${MC.name}が司会なので、デートモードは出さへん`}</Text>}
      {members.length === 2 && !MC.name && setDate && (
        <Tap
          onPress={() => setDate(!(date !== false))}
          accessibilityRole="switch"
          accessibilityState={{ checked: dateMode }}
          accessibilityLabel="デートモード"
          style={s.dateSw}
        >
          <View style={s.dateIc}><Icon name="heart" color="#fff" size={20} /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.dateTitle}>デートモード</Text>
            <Text style={s.dateSub}>{dateMode ? `2人用のお題と罰（${rel.label}：${rel.sub}）` : 'オフ：いつものお題と罰で遊ぶ'}</Text>
          </View>
          <Switch on={dateMode} color={ROLE.turn} />
        </Tap>
      )}
      {dateMode && setDateRel && (
        <View style={s.relRow} accessibilityLabel="2人の関係">
          <Text style={s.relHead}>2人の関係</Text>
          {DATE_RELS.map((k) => {
            const on = (dateRel ?? 'first') === k;
            return (
              <Tap key={k} onPress={() => setDateRel(k)} accessibilityState={{ selected: on }} style={[s.relBtn, on && s.relOn]}>
                <Text style={[s.relText, on && { color: C.ink }]} numberOfLines={1} adjustsFontSizeToFit>{DATE_REL[k].label}</Text>
              </Tap>
            );
          })}
        </View>
      )}

      {onSober && <DrinkAsk onPick={onSober} />}
      {resume && (
        <Tap style={s.resume} onPress={resume.onPress} accessibilityLabel={`さっきの続きから：${resume.title}`}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.resumeHead}>さっきの続きから</Text>
            <Text style={s.resumeTitle}>{resume.title}</Text>
            {!!resume.line && <Text style={s.resumeLine}>{resume.line}</Text>}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Text style={s.resumeGo}>続ける</Text>
            <Icon name="next" color={C.yuru} size={16} />
          </View>
        </Tap>
      )}
      {/* 迷ったらこれ（夜は時間でおすすめが変わる） */}
      <View ref={heroRef} collapsable={false}><Tap style={s.hero} onPress={() => go(heroRef, C.yuru, 22, () => onStart(hero.m))} accessibilityLabel={`${hero.label}：${MODE_TITLE[hero.m]}`}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.heroHead}>{hero.label}</Text>
          <Text style={s.heroTitle}>{MODE_TITLE[hero.m]}</Text>
          <Text style={s.heroDesc}>{HELP[hero.m].desc}</Text>
        </View>
        <View style={s.heroGo}>
          <Icon name="play" color={C.yuru} size={26} />
        </View>
      </Tap></View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }} accessibilityLabel="ゲーム以外の道具">
        {onMedley && (
          <Tap onPress={() => setMedOpen((v) => !v)} accessibilityState={{ selected: medOpen }} style={[s.quick, medOpen && { backgroundColor: C.paper }]}>
            <Text style={[s.quickText, medOpen && { color: C.ink }]}>メドレー</Text>
          </Tap>
        )}
        {onKanji && <Tap onPress={onKanji} style={s.quick}><Text style={s.quickText}>幹事の道具</Text></Tap>}
        {team && members.length >= 4 && (
          <Tap onPress={team.onToggle} accessibilityState={{ selected: team.on }} style={[s.quick, team.on && { backgroundColor: C.paper }]}>
            <Text style={[s.quickText, team.on && { color: C.ink }]}>{team.on ? 'チーム戦 ON' : 'チーム戦'}</Text>
          </Tap>
        )}
      </ScrollView>
      {onMedley && medOpen && (
        <View style={s.medBox} accessibilityLabel="おまかせメドレー">
          <Text style={s.medTitle}>おまかせメドレー</Text>
          <Text style={s.medSub}>ゲームを選ぶ手間をなくして、次々流す</Text>
          <View style={s.row}>
            {[3, 5, 7].map((v) => {
              const on = (medN ?? 5) === v;
              return (
                <Tap key={v} onPress={() => onMedN?.(v)} accessibilityState={{ selected: on }} style={[s.medN, on && { backgroundColor: C.yuru, borderColor: C.yuru }]}>
                  <Text style={[s.medNText, on && { color: C.ink }]}>{v}つ</Text>
                </Tap>
              );
            })}
          </View>
          <Tap style={s.big} onPress={onMedley}>
            <Text style={s.bigText}>はじめる</Text>
          </Tap>
          <Text style={s.note}>人数に合うゲームだけ自動で選ぶ。お酒なし・触るのなし・地獄度の設定はそのまま守る</Text>
        </View>
      )}
      {tools}
      <ModeTabs members={members} night={night} onStart={onStart} dateMode={dateMode} heroM={hero.m} />

      {night && (
        <View style={{ gap: 12 }}>
          <Text style={s.h2}>夜の深さ</Text>
          <View style={s.row}>
            {(['off', 'yoru', 'shinya'] as const).filter((v) => v !== 'shinya' || ALLOW_SHINYA).map((v) => {
              const on = night === v;
              const col = v === 'shinya' ? C.deep : v === 'off' ? 'rgba(244,244,245,0.35)' : C.night;
              return (
                <Tap
                  key={v}
                  // 深夜に入る時は確認画面をはさむ
                  onPress={() => (v === 'off' ? onNight(false) : v === 'shinya' && night !== 'shinya' ? onAskDeep() : onNight(v))}
                  accessibilityState={{ selected: on }}
                  style={[s.nightLv, { borderColor: col }, on && { backgroundColor: col }]}
                >
                  <Text style={[s.nightLvText, on && { color: C.ink }]}>{v === 'off' ? '通常' : v === 'yoru' ? '夜' : '深夜'}</Text>
                  <Text style={[s.nightLvSub, on && { color: C.ink }]}>{v === 'off' ? '夜モードをやめる' : v === 'yoru' ? 'たまに下ネタ' : '全部下ネタ'}</Text>
                </Tap>
              );
            })}
          </View>
        </View>
      )}
      <Text style={s.note}>お酒は20歳になってから。飲めへん人はソフドリでOK、無理は絶対させんこと。</Text>
    </ScrollView>
  );
}

/** 準備画面の見出し */
function StepHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
      <Text style={s.stepTitle}>{title}</Text>
      {!!sub && <Text style={s.stepSub}>{sub}</Text>}
    </View>
  );
}

// 遊び方の一覧（タブで分ける）。cat: basic=定番 / phone=スマホで勝負 / talk=話す・ノリ / brain=頭を使う / deep=深夜。min=最低人数、ok=下ネタ・タッチOKの人の最低人数、t=目安時間
type Cat = 'basic' | 'phone' | 'talk' | 'brain' | 'deep';
export const MODE_LIST: { m: Mode; ic: IconName; cat: Cat; t: string; min?: number; ok?: number }[] = [
  { m: 'odai', ic: 'cards', cat: 'basic', t: '好きなだけ' },
  { m: 'king', ic: 'king', cat: 'basic', t: '1回 2分', min: 3 },
  { m: 'sugoroku', ic: 'dice', cat: 'basic', t: '15〜30分' },
  { m: 'memory', ic: 'grid', cat: 'basic', t: '10分' },
  { m: 'tilt', ic: 'tilt', cat: 'phone', t: '1人 30秒' },
  { m: 'shake', ic: 'shake', cat: 'phone', t: '1人 15秒' },
  { m: 'stop', ic: 'stop', cat: 'phone', t: '1人 20秒' },
  { m: 'reflex', ic: 'reflex', cat: 'phone', t: '1回 3分' },
  { m: 'voice', ic: 'voice', cat: 'phone', t: '1回 3分' },
  { m: 'rtap', ic: 'rtap', cat: 'phone', t: '1回 2分' },
  { m: 'yama', ic: 'yama', cat: 'basic', t: '1回 2分' },
  { m: 'nyok', ic: 'nyok', cat: 'basic', t: '1回 1分', min: 3 },
  { m: 'bpass', ic: 'bpass', cat: 'phone', t: '1回 2分' },
  { m: 'deko', ic: 'deko', cat: 'phone', t: '1人 60秒' },
  { m: 'whack', ic: 'whack', cat: 'phone', t: '1人 15秒' },
  { m: 'ngword', ic: 'mute', cat: 'talk', t: '10分〜' },
  { m: 'doubt', ic: 'doubt', cat: 'talk', t: '1人 2分' },
  { m: 'homeru', ic: 'heart', cat: 'talk', t: '1回 2分' },
  { m: 'gesture', ic: 'hand', cat: 'talk', t: '1人 60秒' },
  { m: 'face', ic: 'face', cat: 'talk', t: '1回 5分', min: 3 },
  { m: 'draw', ic: 'draw', cat: 'talk', t: '1回 5分', min: 3 },
  { m: 'wolf', ic: 'wolf', cat: 'talk', t: '1回 5分', min: 3 },
  { m: 'quiz', ic: 'quiz', cat: 'brain', t: '1回 5分' },
  { m: 'ito', ic: 'num', cat: 'brain', t: '1回 3分' },
  { m: 'hilo', ic: 'hilo', cat: 'brain', t: '1回 2分' },
  { m: 'pittari', ic: 'target', cat: 'brain', t: '1回 3分' },
  { m: 'vote', ic: 'vote', cat: 'brain', t: '1回 2分' },
  { m: 'aru', ic: 'check', cat: 'talk', t: '1回 2分' },
  { m: 'hiso', ic: 'eye', cat: 'talk', t: '1回 1分', min: 3 },
  { m: 'jiko', ic: 'users', cat: 'talk', t: '1人 30秒' },
  { m: 'ogiri', ic: 'smile', cat: 'talk', t: '1問 1分', min: 3 },
  { m: 'icchi', ic: 'ppl', cat: 'brain', t: '1問 30秒' },
  { m: 'door', ic: 'question', cat: 'brain', t: '1問 5分' },
  { m: 'kata', ic: 'bang', cat: 'brain', t: '1人 60秒' },
  { m: 'dotchi', ic: 'vote', cat: 'talk', t: '1問 1分' },
  { m: 'donohen', ic: 'target', cat: 'brain', t: '1問 2分' },
  { m: 'nazo', ic: 'question', cat: 'brain', t: '1問 5分' },
  { m: 'dare', ic: 'users', cat: 'talk', t: '1問 3分', min: 3 },
  { m: 'hint', ic: 'chat', cat: 'brain', t: '1問 2分', min: 3 },
  { m: 'round3', ic: 'hand', cat: 'talk', t: '15分', min: 4 },
  { m: 'chin', ic: 'dice', cat: 'phone', t: '1回 2分' },
  { m: 'sessha', ic: 'cam', cat: 'phone', t: '1問 2分' },
  { m: 'gyaku', ic: 'voice', cat: 'phone', t: '1回 1分' },
  { m: 'blind', ic: 'blind', cat: 'deep', t: '1回 1分', ok: 3 },
  { m: 'pocky', ic: 'pocky', cat: 'deep', t: '1回 1分', ok: 2 },
  { m: 'tickle', ic: 'tickle', cat: 'deep', t: '1回 30秒', ok: 2 },
  { m: 'hug', ic: 'hug', cat: 'deep', t: '1回 30秒', ok: 2 },
];
/** デートモードの「デート向け」タブに並べるゲーム（この順） */
const DATE_MODES: Mode[] = ['odai', 'ito', 'homeru', 'quiz', 'hilo', 'stop', 'deko', 'rtap', 'reflex', 'bpass', 'aru', 'icchi', 'door', 'kata', 'dotchi', 'donohen', 'nazo', 'chin', 'sessha', 'gyaku'];
const TABS: [string, string][] = [['fav', '★ よく遊ぶ'], ['all', 'すべて'], ['basic', '定番'], ['phone', 'スマホで勝負'], ['talk', '話す・ノリ'], ['brain', '頭を使う'], ['deep', '深夜']];

/** 遊んだ回数を数える（「よく遊ぶ」タブ用）。App がゲームを始める時に呼ぶ */
export async function countPlay(m: Mode) {
  const v = await load<Record<string, number>>('nd_plays', {});
  const pl = v && typeof v === 'object' ? v : {};
  pl[m] = (pl[m] ?? 0) + 1;
  save('nd_plays', pl);
}

function ModeTabs({ members, night, onStart, dateMode, heroM }: { members: Member[]; night: Night; onStart: (m: Mode) => void; dateMode?: boolean; /** 上の大きいカードに出てるゲーム（「すべて」では外す） */ heroM?: Mode }) {
  const [plays, setPlays] = useState<Record<string, number>>({});
  const [tab, setTab] = useState<string | null>(null);
  useEffect(() => {
    load<Record<string, number>>('nd_plays', {}).then((v) => setPlays(v && typeof v === 'object' ? v : {}));
    load<string | null>('nd_tab', null).then((v) => setTab(v));
  }, []);
  const { noTouch } = usePrefs();
  // 「体に触るのなし」の時は深夜の触る遊びを出さへん
  const deep = night === 'shinya' && !noTouch;
  // 12/24 いまどこ？：場所に合わへん遊びは出さへん
  const place = usePlace();
  const [hidOpen, setHidOpen] = useState(false);
  const all = MODE_LIST.filter((x) => x.cat !== 'deep' || deep);
  const list = all.filter((x) => !placeNg(x.m, place));
  const hid = all.filter((x) => placeNg(x.m, place));
  const favs = list.filter((x) => (plays[x.m] ?? 0) > 0).sort((a, b) => plays[b.m] - plays[a.m]).slice(0, 6);
  // デートモード：先頭に「デート向け」（この順で並べる）
  const dl = dateMode ? DATE_MODES.map((m) => list.find((x) => x.m === m)).filter((x): x is (typeof MODE_LIST)[number] => !!x) : [];
  const tabs = [...(dl.length ? [['date', 'デート向け'] as [string, string]] : []), ...TABS.filter(([k]) => (k !== 'deep' || deep) && (k !== 'fav' || favs.length))];
  const cur = tabs.some(([k]) => k === tab) ? tab! : dl.length ? 'date' : favs.length ? 'fav' : 'all';
  // 改善13 「すべて」では上の大きいカードと同じゲームを外す（1画面に同じのが2つ並ばんように）
  const shown = cur === 'date' ? dl : cur === 'fav' ? favs : cur === 'all' ? list.filter((x) => x.m !== heroM) : list.filter((x) => x.cat === cur);
  const okN = members.filter((m) => !m.ng).length;
  // 案42 選んだタブの色の丸が、前のタブから すーっと動く
  const lay = useRef<Record<string, { x: number; w: number }>>({}).current;
  const px = useRef(new Animated.Value(0)).current;
  const pw = useRef(new Animated.Value(0)).current;
  const [pillOn, setPillOn] = useState(false);
  const placed = useRef(false);
  const movePill = (k: string, animate: boolean) => {
    const L = lay[k];
    if (!L) return;
    if (!animate || isCalm()) { px.setValue(L.x); pw.setValue(L.w); }
    else Animated.parallel([
      Animated.timing(px, { toValue: L.x, duration: MOTION.move, easing: Easing.bezier(...MOTION.easeOut), useNativeDriver: false }),
      Animated.timing(pw, { toValue: L.w, duration: MOTION.move, easing: Easing.bezier(...MOTION.easeOut), useNativeDriver: false }),
    ]).start();
    setPillOn(true);
  };
  // タブを変えた時、札が押したタブの向きから ヌルッと横にすべって入る（右のタブなら右から）。うっすら見えてる所からなので一瞬消えたりはせえへん
  const tileP = useRef(new Animated.Value(1)).current;
  const [tileDir, setTileDir] = useState(1);
  const prevTab = useRef<string | null>(null);
  const tapped = useRef(false); // 札がすべるのは、タブを押した時だけ（開いた時に前のタブを読みこんだ時はすべらへん）
  useEffect(() => {
    const was = prevTab.current; prevTab.current = cur;
    if (!placed.current || was === null || was === cur) return;
    movePill(cur, true);
    if (!tapped.current || isCalm()) return;
    tapped.current = false;
    setTileDir((lay[cur]?.x ?? 0) < (lay[was]?.x ?? 0) ? -1 : 1);
    tileP.setValue(0);
    Animated.timing(tileP, { toValue: 1, duration: TILE_T, easing: Easing.linear, useNativeDriver: true }).start();
  }, [cur]);
  const tileFx = (k: number) => {
    const a = 0, b = 1;
    const t = tileP.interpolate({ inputRange: [0, a, b, 1], outputRange: [0, 0, 1, 1], extrapolate: 'clamp' });
    const e = t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 0.6, 0.87, 0.97, 1] }); // ease-out に近い形
    return { opacity: e.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1] }), transform: [{ translateX: e.interpolate({ inputRange: [0, 1], outputRange: [12 * tileDir, 0] }) }] };
  };
  const pillColor = cur === 'deep' ? C.deep : cur === 'date' ? ROLE.turn : C.yuru;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 8 }} accessibilityLabel="いまどこ？">
        <Text style={s.placeH}>いまどこ？</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {PLACES.map(([k, t]) => (
            <Tap key={k} onPress={() => { pickPlace(k); setHidOpen(false); play('tick'); }} accessibilityState={{ selected: place === k }} style={[s.place, place === k && { backgroundColor: C.yuru, borderColor: C.yuru }]}>
              <Text style={[s.placeT, place === k && { color: C.ink }]} numberOfLines={1} adjustsFontSizeToFit>{t}</Text>
            </Tap>
          ))}
        </View>
        {hid.length > 0 && (
          <Tap onPress={() => setHidOpen((v) => !v)} accessibilityState={{ expanded: hidOpen }} style={s.placeNote}>
            <Text style={s.placeNoteT}>{`合わへん${hid.length}こを隠してる`}</Text>
            <Text style={[s.placeNoteT, { color: C.yuru }]}>{hidOpen ? 'とじる' : '見る'}</Text>
          </Tap>
        )}
        {hid.length > 0 && hidOpen && (
          <View style={s.placeList}>
            {hid.map((x) => (
              <View key={x.m} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <Text style={[s.placeNoteT, { color: C.paper }]}>{MODE_TITLE[x.m]}</Text>
                <Text style={s.placeNoteT}>{placeNg(x.m, place)}</Text>
              </View>
            ))}
          </View>
        )}
        {!!place && !hid.length && <Text style={s.placeNoteT}>ここなら全部遊べる</Text>}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
        {pillOn && <Animated.View pointerEvents="none" style={[s.tabPill, { left: px, width: pw, backgroundColor: pillColor }]} />}
        {tabs.map(([k, t]) => {
          const on = k === cur;
          const isDeep = k === 'deep';
          const isDate = k === 'date';
          const n = k === 'date' ? dl.length : k === 'fav' ? favs.length : k === 'all' ? list.length : list.filter((x) => x.cat === k).length;
          return (
            <Tap key={k} onLayout={(e) => { lay[k] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width }; if (k === cur && !placed.current) { placed.current = true; movePill(k, false); } }} onPress={() => { tapped.current = k !== cur; setTab(k); save('nd_tab', k); }} accessibilityState={{ selected: on }} style={[s.tab, isDeep && { borderWidth: 1.5, borderColor: C.deep }, isDate && !on && { borderWidth: 1.5, borderColor: ROLE.turn }, on && { backgroundColor: pillOn ? 'transparent' : isDeep ? C.deep : isDate ? ROLE.turn : C.yuru }]}>
              {k in CAT_COLOR && <View style={[s.tabDot, { backgroundColor: CAT_COLOR[k as Cat] }, on && { borderWidth: 1.5, borderColor: C.ink }]} />}
              <Text style={[s.tabText, isDeep && { color: C.deep }, isDate && !on && { color: ROLE.turn }, on && { color: isDeep ? '#fff' : C.ink }]}>
                {t}
                <Text style={s.tabCount}>{` ${n}`}</Text>
              </Text>
            </Tap>
          );
        })}
      </ScrollView>
      <View style={s.tiles}>
        {shown.map((x, k) => {
          const why = x.min && members.length < x.min ? `${x.min}人から遊べる` : x.ok && okN < x.ok ? `下ネタ・タッチOKの人が${x.ok}人から` : '';
          // 案3 どのタブでも上の2つを横長で大きく（よく遊ぶは1番目だけ）
          const big = cur === 'fav' ? k === 0 && shown.length > 1 : k < 2 && shown.length > 4;
          const cc = CAT_COLOR[x.cat];
          return (
            <RowStart key={x.m} style={[big ? s.tileFull : s.tileHalf, tileFx(k)]}>{(ref) => (
              <Tap onPress={() => go(ref, cc, 20, () => onStart(x.m))} disabled={!!why} style={({ pressed }) => [s.tile, big && s.tileBig, { backgroundColor: alpha(cc, 0.24), opacity: why ? 0.5 : 1, transform: [{ translateY: pressed ? 2 : 0 }] }]}>
                <View style={[s.tileIc, big && { width: 60, height: 60, borderRadius: R.lg }, { backgroundColor: cc }]}>
                  <Icon name={x.ic} color={C.ink} size={big ? 32 : 24} />
                </View>
                <View style={{ flex: big ? 1 : undefined, gap: 3 }}>
                  <Text style={[s.tileTitle, big && { fontSize: 20 }]}>{MODE_TITLE[x.m]}</Text>
                  <Text style={s.tileDesc}>{HELP[x.m].desc}</Text>
                  {why ? <Text style={s.tileMeta}>{why}</Text> : (
                    <View style={s.metaRow}>
                      <View style={s.metaItem}><Icon name="clock" color="rgba(244,244,245,0.78)" size={13} /><Text style={s.tileMeta}>{x.t.replace(/^1回 /, '')}</Text></View>
                      <View style={s.metaItem}><Icon name="ppl" color="rgba(244,244,245,0.78)" size={13} /><Text style={s.tileMeta}>{x.ok ? `OK${x.ok}人〜` : `${x.min ?? 2}人〜`}</Text></View>
                    </View>
                  )}
                </View>
              </Tap>
            )}</RowStart>
          );
        })}
      </View>
      {shown.length > 0 && shown.every((x) => (x.min && members.length < x.min) || (x.ok && okN < x.ok)) && (
        <Empty kind="none" title="この人数で遊べるのがない" body={`あと${Math.min(...shown.map((x) => Math.max((x.min ?? 2) - members.length, x.ok ? x.ok - okN : 0)))}人入れるか、ほかのタブを見てな`}>
          <Tap onPress={() => { setTab('all'); save('nd_tab', 'all'); }} style={s.dailyBtn}><Text style={s.dailyBtnT}>すべてを見る</Text></Tap>
        </Empty>
      )}
    </View>
  );
}

/** 案12 人数に合うおすすめ3つ。押したらすぐ始まる */
/** 案28 今日の1問：全国みんな同じお題（日本の日付で決まる。Web版と同じ式）。せーので答えて、そろったかをシェア */
const dailyDay = () => Math.floor((Date.now() + 9 * 3600e3) / 86400e3);
const DAILY_LIST = (icchiJson as unknown as { futsu: string[] }).futsu;
function Daily({ n }: { n: number }) {
  const day = dailyDay();
  const q = DAILY_LIST[(day * 7919) % DAILY_LIST.length];
  const [r, setR] = useState<string | null>(null);
  useEffect(() => { load<{ day: number; r: string } | null>('nd_daily', null).then((v) => setR(v && v.day === day ? v.r : null)); }, [day]);
  const answer = (v: string) => { setR(v); save('nd_daily', { day, r: v }); play(v === 'ok' ? 'fanfare' : 'buzzer'); };
  const sq = (r === 'ok' ? '🟩' : '🟨').repeat(n);
  const share = () => {
    const d = new Date(day * 86400e3);
    Share.share({ message: `ノリダン 今日の1問 ${d.getUTCMonth() + 1}/${d.getUTCDate()}\n${q}\n${sq} ${r === 'ok' ? `${n}人で全員一致！` : `${n}人でずれた…`}\n${qrJson.url}` }).catch(() => {});
  };
  return (
    <View style={s.daily} accessibilityLabel="今日の1問">
      <Text style={s.dailyH}>今日の1問</Text>
      <Text style={s.dailySub}>全国みんな同じお題。日付が変わると新しくなる</Text>
      <Text style={s.dailyQ}>{q}</Text>
      {r ? (
        <>
          <Empty kind="done" compact title="今日の1問はおしまい。また明日" />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', gap: 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {Array.from({ length: n }, (_, k) => <View key={k} style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: r === 'ok' ? '#17804a' : C.yuru }} />)}
            </View>
            <Text style={[s.dailyR, { marginBottom: 0 }]}>{r === 'ok' ? '全員一致！' : 'ずれた…'}</Text>
          </View>
          <Tap onPress={share} style={s.dailyBtn} accessibilityLabel="結果をシェア"><Icon name="share" color={C.paper} size={18} /><Text style={s.dailyBtnT}>結果をシェア</Text></Tap>
        </>
      ) : (
        <>
          <Text style={s.dailySub}>せーので答えを言うて、そろったか押してな</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <Tap onPress={() => answer('ng')} style={[s.dailyBtn, { flex: 1 }]}><Text style={s.dailyBtnT}>ずれた</Text></Tap>
            <Tap onPress={() => answer('ok')} style={[s.dailyBtn, { flex: 1, borderColor: C.yuru }]}><Text style={[s.dailyBtnT, { color: C.yuru }]}>全員そろった！</Text></Tap>
          </View>
        </>
      )}
    </View>
  );
}

function QuickPicks({ members, onStart, shy }: { members: Member[]; onStart: (m: Mode) => void; shy?: boolean }) {
  const place = usePlace();
  const n = members.length;
  const ids: Mode[] = n === 2 ? ['odai', 'ito', 'hilo'] : shy ? ['jiko', 'aru', 'ito'] : n >= 6 ? ['wolf', 'vote', 'odai'] : ['odai', 'king', 'wolf'];
  const rows = ids.map((m) => MODE_LIST.find((x) => x.m === m)).filter((x): x is (typeof MODE_LIST)[number] => !!x && !(x.min && n < x.min) && !placeNg(x.m, place));
  if (!rows.length) return null;
  return (
    <View style={{ gap: 8, marginTop: 8 }} accessibilityLabel={`この${n}人のおすすめ`}>
      <Text style={s.h2}>{`この${n}人なら、まずこれ`}</Text>
      {rows.map((x) => (
        <Tap key={x.m} style={s.qp} onPress={() => onStart(x.m)} accessibilityLabel={`${MODE_TITLE[x.m]}をすぐ始める`}>
          <View style={[s.qpDot, { backgroundColor: CAT_COLOR[x.cat] }]} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.qpTitle}>{MODE_TITLE[x.m]}</Text>
            <Text style={s.qpSub}>{HELP[x.m].desc}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Text style={s.qpGo}>すぐ始める</Text>
            <Icon name="next" color={C.yuru} size={14} />
          </View>
        </Tap>
      ))}
      {n === 2 && <Text style={s.note}>2人の時は、次の画面で「デートモード」も選べる</Text>}
    </View>
  );
}

/** 36 遊び方の種類ごとの色（タイル全体とアイコンの色で見分ける。上に線は付けへん）：定番=黄・スマホ=水色・話す=ピンク・頭=緑・深夜=紫 */
export const CAT_COLOR: Record<Cat, string> = { basic: '#dde3f0', phone: '#4dd4ff', talk: '#ff6fa0', brain: '#7cf06b', deep: C.deep };

function NightAsk({ kind, onOk, onCancel }: { kind: 'yoru' | 'shinya'; onOk: () => void; onCancel: () => void }) {
  if (kind === 'shinya')
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <Text style={[s.h2, { color: C.deep, marginTop: 24 }]}>20歳以上だけ・さらに奥へ…</Text>
        <Neon color={C.deep} style={s.nightTitle}>深夜モード</Neon>
        <Neon color={C.deep} style={[s.nightTitle, { fontSize: 32, lineHeight: 34, marginTop: -8 }]}>（エロがりモード）</Neon>
        <Text style={s.nightLead}>お題が全部下ネタになる。ハグや手つなぎくらいの軽いタッチもあり（脱ぐ系はなし）。嫌なお題は罰なしでパスできる。</Text>
        <View style={{ gap: 8 }}>
          {['全員20歳以上で、全員がOKしてること', '触られるのが嫌な人は「下ネタ・タッチNG」に。NGの人には振られへん', '戻りたくなったらモード選択の「夜」「通常」で戻れる'].map((r) => (
            <Text key={r} style={s.nightRule}>・{r}</Text>
          ))}
        </View>
        <View style={s.row}>
          <Tap style={s.ghostBtn} onPress={onCancel}>
            <Text style={s.ghostText}>やめとく</Text>
          </Tap>
          <Tap style={[s.big, { flex: 1, backgroundColor: C.deep }]} onPress={onOk}>
            <Text style={s.bigText}>全員OK</Text>
          </Tap>
        </View>
      </ScrollView>
    );
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={[s.h2, { color: C.night, marginTop: 24 }]}>20歳以上だけ</Text>
      <Neon color={C.night} style={s.nightTitle}>夜モード</Neon>
      <Text style={s.nightLead}>恋愛・下ネタ寄りのお題が混ざるモード。夜はしゃべるだけ、深夜はハグや手つなぎくらいの軽いタッチもあり（脱ぐ系はなし）。嫌なお題は罰なしでパスできる。</Text>
      <View style={{ gap: 8 }}>
        {['全員20歳以上で、全員がOKしてること', '夜お題は「無理」を押したら罰なしでパスできる', 'メンバーごとに「下ネタ・タッチNG」にできる。NGの人には振られへん'].map((r) => (
          <Text key={r} style={s.nightRule}>・{r}</Text>
        ))}
      </View>
      <View style={s.row}>
        <Tap style={s.ghostBtn} onPress={onCancel}>
          <Text style={s.ghostText}>やめとく</Text>
        </Tap>
        <Tap style={[s.big, { flex: 1 }]} onPress={onOk}>
          <Text style={s.bigText}>全員OK</Text>
        </Tap>
      </View>
    </ScrollView>
  );
}

/** 押した行の位置を測って、そこから札が広がる（33） */
function go(ref: React.RefObject<ComponentRef<typeof View> | null>, bg: string, _r: number, run: () => void) {
  const v = ref.current;
  if (!v) { run(); return; }
  v.measureInWindow((x, y, width, height) => {
    if (width > 0) expandFrom({ x, y, width, height }, bg);
    run();
  });
}
const TILE_T = 200; // next: タブを切りかえるたびに見るので、ずらさず短く

function RowStart({ children, style }: { children: (ref: React.RefObject<ComponentRef<typeof View> | null>) => React.ReactNode; style?: object | object[] }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  return <Animated.View ref={ref} collapsable={false} style={style}>{children(ref)}</Animated.View>;
}

const s = StyleSheet.create({
  daily: { marginTop: 12, padding: 12, borderRadius: R.lg, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(244,244,245,.35)', alignItems: 'center' },
  dailyH: { fontFamily: F.display, fontSize: 18, color: C.yuru },
  dailySub: { color: 'rgba(244,244,245,.7)', fontSize: 12, fontWeight: '700', marginTop: 2, textAlign: 'center' },
  dailyQ: { fontFamily: F.display, fontSize: 20, lineHeight: 30, color: C.paper, marginVertical: 8, textAlign: 'center' },
  dailyR: { fontSize: 20, fontWeight: '900', color: C.paper, marginBottom: 8 },
  dailyBtn: { minHeight: 48, borderRadius: R.md, borderWidth: 2, borderColor: 'rgba(244,244,245,.4)', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  dailyBtnT: { color: C.paper, fontWeight: '900', fontSize: 14 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tileHalf: { width: '48.5%' },
  tileFull: { width: '100%' },
  tile: { minHeight: 0, padding: 12, borderRadius: R.xl, justifyContent: 'space-between', gap: 8 },
  tileBig: { minHeight: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', padding: 16, gap: 16 },
  tileIc: { width: 46, height: 46, borderRadius: R.lg, alignItems: 'center', justifyContent: 'center' },
  tileTitle: { color: C.paper, fontSize: 16, fontWeight: '900', lineHeight: 20 },
  tileDesc: { color: 'rgba(244,244,245,0.88)', fontSize: 12, fontWeight: '600', lineHeight: 18 },
  quick: { minHeight: 44, justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 999, backgroundColor: 'rgba(244,244,245,0.1)' },
  quickText: { color: C.paper, fontSize: 14, fontWeight: '900' },
  tileMeta: { color: 'rgba(244,244,245,0.78)', fontSize: 12, fontWeight: '700' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 2, marginTop: 2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  tabDot: { width: 9, height: 9, borderRadius: 5, marginRight: 8 },
  drink: { gap: 8, padding: 12, borderRadius: R.lg, borderWidth: 2, borderColor: C.paper },
  drinkH: { fontFamily: F.display, fontSize: 20, color: C.paper },
  drinkBtn: { flex: 1, minHeight: 64, padding: 12, gap: 2, borderRadius: R.md, borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)', backgroundColor: 'rgba(244,244,245,0.08)' },
  drinkB: { color: C.paper, fontSize: 16, fontWeight: '900' },
  drinkS: { color: C.paper, fontSize: 12, fontWeight: '700', opacity: 0.8, lineHeight: 16 },
  drinkNote: { color: C.muted, fontSize: 12, fontWeight: '700' },
  resume: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: R.xl, borderWidth: 2, borderColor: C.yuru, backgroundColor: alpha(C.yuru, 0.1) },
  resumeHead: { color: C.yuru, fontSize: 12, fontWeight: '900', letterSpacing: 0.8 },
  resumeTitle: { color: C.paper, fontSize: 16, fontWeight: '900' },
  resumeLine: { color: 'rgba(244,244,245,0.8)', fontSize: 14, fontWeight: '700' },
  resumeGo: { color: C.yuru, fontSize: 14, fontWeight: '900' },
  qp: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 12, paddingHorizontal: 16, borderRadius: R.lg, backgroundColor: 'rgba(244,244,245,0.06)', borderWidth: 1, borderColor: 'rgba(244,244,245,0.12)' },
  qpDot: { width: 10, height: 10, borderRadius: 5 },
  qpTitle: { color: C.paper, fontSize: 16, fontWeight: '900' },
  qpSub: { color: 'rgba(244,244,245,0.72)', fontSize: 12, fontWeight: '600' },
  qpGo: { color: C.yuru, fontSize: 14, fontWeight: '900' },
  medBox: { gap: 12, padding: 16, borderRadius: R.lg, backgroundColor: 'rgba(244,244,245,0.07)' },
  medTitle: { color: C.paper, fontFamily: F.display, fontSize: 24 },
  medSub: { color: C.muted, fontSize: 12, fontWeight: '700', marginTop: -8 },
  medN: { flex: 1, paddingVertical: 12, borderRadius: R.md, borderWidth: 2, borderColor: 'rgba(244,244,245,0.16)', alignItems: 'center' },
  medNText: { color: C.paper, fontWeight: '900', fontSize: 14 },
  tabCount: { fontSize: 12, opacity: 0.78 },
  rowItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderRadius: R.lg, backgroundColor: 'rgba(244,244,245,0.06)' },
  rowIc: { width: 44, height: 44, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: C.paper, fontSize: 16, fontWeight: '900' },
  rowDesc: { color: C.muted, fontSize: 14, marginTop: 2 },
  relRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -4 },
  relHead: { width: '100%', color: C.muted, fontSize: 12, fontWeight: '700' },
  relBtn: { flex: 1, minHeight: 44, paddingHorizontal: 4, borderRadius: 999, borderWidth: 1.5, borderColor: alpha(ROLE.turn, 0.45), alignItems: 'center', justifyContent: 'center' },
  relOn: { backgroundColor: ROLE.turn, borderColor: ROLE.turn },
  relText: { color: C.paper, fontWeight: '900', fontSize: 12 },
  hcRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  hcNote: { width: '100%', color: C.muted, fontSize: 12, fontWeight: '700', lineHeight: 18, marginBottom: 2 },
  hcBtn: { flex: 1, height: 44, borderRadius: R.md, backgroundColor: 'rgba(244,244,245,0.08)', borderWidth: 1.5, borderColor: 'rgba(244,244,245,0.18)', alignItems: 'center', justifyContent: 'center' },
  hcText: { color: C.paper, fontWeight: '900', fontSize: 16 },
  rename: { flex: 1, minWidth: 120, height: 44, paddingVertical: 0 },
  rowMetaBox: { alignItems: 'flex-end', gap: 4 },
  rowBadge: { color: C.paper, fontSize: 12, fontWeight: '900', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(244,244,245,0.14)', overflow: 'hidden' },
  rowMeta: { color: C.muted, fontSize: 12, fontWeight: '700', textAlign: 'right' },
  memPill: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8, paddingLeft: 8, paddingRight: 12, borderRadius: R.lg, backgroundColor: 'rgba(244,244,245,0.08)' },
  memPillText: { color: C.paper, fontWeight: '900', fontSize: 14, marginLeft: 4 },
  memPillSub: { flexShrink: 0, color: C.muted, fontWeight: '700', fontSize: 12, marginLeft: 'auto' },
  lastNote: { color: '#111214', fontSize: 12, fontWeight: '700', lineHeight: 19 },
  seg: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: R.lg, backgroundColor: 'rgba(244,244,245,0.08)' },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: R.md, alignItems: 'center' },
  segText: { color: C.muted, fontWeight: '900', fontSize: 14 },
  dateSw: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 12, paddingHorizontal: 16, borderRadius: R.lg, borderWidth: 2, borderColor: alpha(ROLE.turn, 0.45), backgroundColor: alpha(ROLE.turn, 0.1) },
  dateIc: { width: 36, height: 36, borderRadius: 18, backgroundColor: ROLE.turn, alignItems: 'center', justifyContent: 'center' },
  dateTitle: { color: C.paper, fontSize: 16, fontWeight: '900' },
  dateSub: { color: C.muted, fontSize: 12, fontWeight: '700' },
  lvNote: { color: C.muted, fontWeight: '700', fontSize: 12, opacity: 0.75, marginBottom: -4 },
  segSub: { color: C.muted, fontWeight: '700', fontSize: 12, opacity: 0.8 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, borderRadius: R.xl, backgroundColor: C.yuru, shadowColor: '#b8901a', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  heroHead: { color: C.ink, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  heroTitle: { color: C.ink, fontFamily: F.display, fontSize: 32, lineHeight: 34 },
  heroDesc: { color: C.ink, fontSize: 12, fontWeight: '700' },
  heroGo: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  heroGoText: { color: C.yuru, fontSize: 24 },
  lastGroup: { gap: 8, padding: 16, borderRadius: R.xl, backgroundColor: C.paper, shadowColor: '#9b9ea8', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  lastHead: { color: C.ink, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  lastRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  lastDot: { borderRadius: R.lg, borderWidth: 2, borderColor: C.ink },
  lastNames: { flex: 1, color: C.ink, fontWeight: '900', fontSize: 16, marginLeft: 8 },
  lastGoRow: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 4 },
  lastGo: { color: C.ink, fontFamily: F.display, fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, backgroundColor: 'rgba(244,244,245,0.08)', borderWidth: 1.5, borderColor: 'transparent' },
  chipName: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingLeft: 4, paddingRight: 2 },
  chipText: { color: C.paper, fontWeight: '900', fontSize: 16, maxWidth: 160 },
  chipSub: { color: C.muted, fontWeight: '900', fontSize: 12 },
  detail: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 12, paddingLeft: 16, borderRadius: R.lg, borderWidth: 1.5 },
  tab: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 999, backgroundColor: 'rgba(244,244,245,0.08)' },
  placeH: { color: C.paper, fontWeight: '900', fontSize: 14 },
  place: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderRadius: 999, borderWidth: 1.5, borderColor: 'rgba(244,244,245,0.28)' },
  placeT: { color: C.paper, fontWeight: '900', fontSize: 12 },
  placeNote: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  placeNoteT: { color: C.muted, fontWeight: '700', fontSize: 12 },
  placeList: { gap: 8, paddingVertical: 12, paddingHorizontal: 16, borderRadius: R.lg, backgroundColor: 'rgba(244,244,245,0.06)' },
  tabPill: { position: 'absolute', top: 2, bottom: 2, borderRadius: 999 },
  tabText: { color: C.muted, fontWeight: '900', fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  card2: { width: '48.5%', minHeight: 120, padding: 12, borderRadius: R.lg, backgroundColor: C.paper, gap: 4, ...SH.press },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modeIc2: { width: 34, height: 34, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(17,18,20,0.08)' },
  time: { fontSize: 12, fontWeight: '900', color: '#81858e', backgroundColor: 'rgba(17,18,20,0.06)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  cardTitle: { fontSize: 16, fontWeight: '900', color: C.ink },
  cardDesc: { fontSize: 12, lineHeight: 16, color: '#54565c' },
  guide: { gap: 8, padding: 16, borderRadius: R.lg, backgroundColor: 'rgba(77,212,255,0.1)', borderWidth: 1, borderColor: 'rgba(77,212,255,0.4)' },
  guideHead: { color: ROLE.info, fontWeight: '900', fontSize: 14 },
  guideText: { color: C.paper, fontSize: 12, lineHeight: 20, fontWeight: '700' },
  guideBtn: { alignSelf: 'flex-end', borderRadius: 999, backgroundColor: C.yuru, paddingVertical: 8, paddingHorizontal: 16 },
  guideBtnText: { color: C.ink, fontSize: 12, fontWeight: '900' },
  wrap: { padding: 16, paddingBottom: 40, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  logo: { fontFamily: F.display, fontSize: 56, lineHeight: 68, letterSpacing: -1 },
  todSub: { fontWeight: '900', fontSize: 12, letterSpacing: 2 },
  catch: { color: C.muted, fontWeight: '900', fontSize: 12, letterSpacing: 1, marginTop: 4 },
  iconBtn: { width: 44, height: 44, borderRadius: R.md, backgroundColor: 'rgba(244,244,245,0.08)', alignItems: 'center', justifyContent: 'center' },
  iconText: { color: C.paper, fontSize: 24, fontWeight: '900' },
  steps: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center' },
  stepBar: { width: 22, height: 4, borderRadius: 2, backgroundColor: 'rgba(244,244,245,0.16)' },
  stepOn: { backgroundColor: C.paper },
  stepLabel: { color: C.muted, fontSize: 12, fontWeight: '900', letterSpacing: 1.5 },
  h2: { color: C.muted, fontSize: 12, fontWeight: '900', letterSpacing: 0.5 },
  stepNum: { color: ROLE.info, fontSize: 16, fontWeight: '900' },
  stepTitle: { color: C.paper, fontSize: 16, fontWeight: '900' },
  stepSub: { color: C.muted, fontSize: 12, fontWeight: '700' },
  modeIc: { width: 40, height: 40, borderRadius: R.md, backgroundColor: 'rgba(17,18,20,0.08)', alignItems: 'center', justifyContent: 'center' },
  mem: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingRight: 8, borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)', borderRadius: R.md },
  dot: { alignItems: 'center', justifyContent: 'center' },
  dotText: { color: C.ink, fontWeight: '900' },
  memName: { color: C.paper, fontSize: 16, fontWeight: '700' },
  x: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  xText: { color: C.muted, fontSize: 20 },
  ng: { borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12 },
  sex: { flexDirection: 'row', borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)', borderRadius: 999, overflow: 'hidden' },
  sexBtn: { width: 44, height: 34, alignItems: 'center', justifyContent: 'center' },
  sexSep: { borderLeftWidth: 1, borderLeftColor: 'rgba(244,244,245,0.16)' },
  sexText: { color: C.muted, fontSize: 12, fontWeight: '900' },
  ngOn: { backgroundColor: C.night, borderColor: C.night },
  so: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  soOn: { backgroundColor: ROLE.info, borderColor: ROLE.info },
  ngText: { color: C.muted, fontSize: 12, fontWeight: '900' },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    color: C.paper, fontSize: 16, padding: 12, borderRadius: R.md,
    borderWidth: 1, borderColor: 'rgba(244,244,245,0.16)', backgroundColor: 'rgba(244,244,245,0.06)',
  },
  addMsg: { color: '#ff6b6b', fontSize: 12, fontWeight: '800', marginTop: -4 },
  addBtn: { backgroundColor: C.paper, borderRadius: R.md, paddingHorizontal: 20, justifyContent: 'center' },
  plus: { width: 54, borderRadius: R.lg, backgroundColor: C.yuru, alignItems: 'center', justifyContent: 'center' },
  memHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  textBtn: { color: C.yuru, fontSize: 12, fontWeight: '900' },
  group: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: R.md, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(244,244,245,0.16)' },
  groupText: { flex: 1, color: C.paper, fontWeight: '900', fontSize: 14 },
  addText: { color: C.ink, fontWeight: '900' },
  dock: { padding: 16, paddingBottom: 20, maxWidth: 560, width: '100%', alignSelf: 'center' },
  big: {
    backgroundColor: C.paper, borderRadius: R.lg, paddingVertical: 20, alignItems: 'center',
    ...SH.press,
  },
  bigText: { fontFamily: F.display, fontSize: 20, color: C.ink },
  mchips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mchip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingLeft: 4, paddingRight: 12, borderRadius: 999, backgroundColor: 'rgba(244,244,245,0.08)' },
  mchipText: { color: C.paper, fontWeight: '900', fontSize: 14 },
  lv: { flex: 1, borderRadius: R.lg, paddingVertical: 20, alignItems: 'center' },
  lvText: { fontWeight: '900', fontSize: 16 },
  lvSub: { fontSize: 12, fontWeight: '700', opacity: 0.75, marginTop: 2 },
  mode: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.paper, borderRadius: R.lg, padding: 20,
    ...SH.press,
  },
  modeTitle: { fontSize: 24, fontWeight: '900', color: C.ink },
  modeDesc: { fontSize: 12, color: '#54565c', lineHeight: 18 },
  go: { backgroundColor: C.ink, borderRadius: 999, paddingVertical: 12, paddingHorizontal: 16 },
  goText: { fontFamily: F.display, fontSize: 14, color: C.paper },
  nightNote: { fontSize: 12, fontWeight: '900' },
  nightLv: { flex: 1, borderWidth: 1, borderRadius: R.md, paddingVertical: 12, alignItems: 'center' },
  nightLvText: { color: C.paper, fontWeight: '900', fontSize: 16 },
  nightLvSub: { color: C.paper, fontSize: 12, fontWeight: '700' },
  whisper: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  whisperText: { fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  note: { color: C.muted, fontSize: 12, lineHeight: 20 },
  nightTitle: { fontFamily: F.display, fontSize: 72, lineHeight: 80, color: C.night },
  nightLead: { color: C.paper, fontSize: 16, lineHeight: 28, fontWeight: '700' },
  nightRule: { color: C.muted, fontSize: 14, lineHeight: 22 },
  ghostBtn: { flex: 1, borderWidth: 2, borderColor: 'rgba(244,244,245,0.16)', borderRadius: R.lg, padding: 16, alignItems: 'center', justifyContent: 'center' },
  ghostText: { color: C.paper, fontWeight: '900' },
  mcBtn: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mcDot: { width: 24, height: 24, borderRadius: 12, overflow: 'hidden', backgroundColor: '#ffd23f', color: '#111214', textAlign: 'center', lineHeight: 24, fontWeight: '900', fontSize: 13 },
  mcChip: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, padding: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(244,244,245,.3)', borderRadius: R.md },
  mcBack: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
});

/** 夜モード中のロゴ：ネオン管。たまにチカチカする */
function Neon({ color, style, children }: { color: string; style: object; children: string }) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const blink = (ms: number) => [
      Animated.timing(v, { toValue: 0.42, duration: 50, useNativeDriver: true }),
      Animated.timing(v, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.delay(ms),
    ];
    const loop = Animated.loop(Animated.sequence([Animated.delay(1300), ...blink(90), ...blink(2600), ...blink(1800)]));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <Animated.Text
      style={[style, { color: '#fff', opacity: v, textShadowColor: color, textShadowRadius: 18, textShadowOffset: { width: 0, height: 0 } }]}
      numberOfLines={1}
      adjustsFontSizeToFit
    >
      {children}
    </Animated.Text>
  );
}
