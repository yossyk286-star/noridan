const DATA = /*DATA*/null;
const COLORS = ["#ffd23f", "#ff5d8f", "#4dd4ff", "#7cf06b", "#ff9a3c", "#b69cff", "#c3c7d0", "#ff4f4f", "#3cffc8", "#f5a3ff", "#c8ff3c", "#9ab0ff"];
const LV = { yurume: "ゆるめ", futsu: "普通", jigoku: "地獄" };
const BOARD_FULL = DATA.board;
const BOARD_MINI = [...BOARD_FULL.slice(0, 19), BOARD_FULL[BOARD_FULL.length - 1]]; // マス20のミニ（15分くらい）
let GOAL = DATA.board.length - 1;
const CHANCE = { event: 0.14, double: 0.2, minna: 0.25, bomb: 0.12, yoru: 0.35, lucky: 0.15 };

// ---------- storage (best effort) ----------
/** 保存値が選択肢の中にあればそれ、なければ既定値（壊れた保存データ対策） */
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
// 保存データが壊れてても起動できるように：配列で、名前は文字列10文字まで、12人まで、同じ名前は1人だけ
const cleanMembers = (v) => {
  if (!Array.isArray(v)) return null;
  const seen = new Set(), out = [];
  for (const m of v) {
    const name = String(m?.name ?? "").trim().slice(0, 10);
    if (!name || seen.has(name)) continue;
    seen.add(name); out.push({ name, ...(m.ng ? { ng: true } : {}), ...(m.so ? { so: true } : {}), ...(m.sex === "m" || m.sex === "f" ? { sex: m.sex } : {}) }); // sex：性別（男女で組むゲーム用。未設定でもOK）
    if (out.length >= 12) break;
  }
  return out.length ? out : null;
};
const loadGroups = () => (Array.isArray(store.get("nd_groups", [])) ? store.get("nd_groups", []) : []).map(cleanMembers).filter(Boolean).slice(0, 3);
const EXAMPLE = [
  { name: "よし" },
  { name: "たく" },
  { name: "まゆ" },
];

const S = {
  screen: "home", hist: [], ask: null,
  members: cleanMembers(store.get("nd_members", null)) || [], // 最初は空。例の3人は「例で試す」を押した時だけ
  isExample: false,
  restored: cleanMembers(store.get("nd_members", null)) !== null, // 前回のメンバーが残ってる（いじったら false）
  memOpen: null, // メンバー入力で男/女を開いてる人
  level: ((v) => (v in LV ? v : "futsu"))(store.get("nd_level", "futsu")),
  night: (() => { const v = store.get("nd_night", false); return v === true ? "yoru" : v === "yoru" || v === "shinya" ? v : false; })(), // false | "yoru" | "shinya"
  nightAsk: false,  // false | "yoru" | "shinya"（確認画面）
  whisper: Math.random() < 0.35,
  seen: ((v) => (v && typeof v === "object" ? v : {}))(store.get("nd_seen", {})), // 初登場のひとこと説明を見たかどうか
  rules: false,     // ルール早見表 // 昼間でもたまにヒントを出す（起動ごとに固定）
  sound: store.get("nd_sound", true) !== false,
  vol: [1, 2, 3].includes(store.get("nd_vol", 3)) ? store.get("nd_vol", 3) : 3, // 音量 1=小 2=中 3=大
  vibe: store.get("nd_vibe", true) !== false,    // バイブ
  modeTab: store.get("nd_tab", null),  // 遊び方一覧のタブ
  dual: store.get("nd_dual", false) === true,
  dim: store.get("nd_dim", false) === true, // 案23 暗い店モード（白をまぶしくしない）
  nowLine: store.get("nd_nowline", true) !== false, // 案24 今やることを1行で出す
  think: [0, 20, 30, 60].includes(store.get("nd_think", 30)) ? store.get("nd_think", 30) : 30, // 案25 考える時間のバー（秒、0=なし）
  handoff: store.get("nd_handoff", true) !== false, // お題の前に「つぎは○○」の交代画面をはさむ   // 向かい合わせ表示
  voice: store.get("nd_voice", false) === true, // お題の読み上げ
  sober: store.get("nd_sober", false) === true, // お酒なし：「飲む」罰・お題を出さへん
  shy: store.get("nd_shy", false) === true, // 案11 初めましての人がおる
  oshi: store.get("nd_oshi", false) === true, // 案02 もうひと押し：いつもの友だちの時も出す（初めまして・デートは自動で出る）
  practiceOn: store.get("nd_practice", true) !== false, // 案06 初めて遊ぶゲームは最初の1周を練習（罰なし）
  noTouch: store.get("nd_notouch", false) === true, // 体に触るのなし：くすぐり・ハグ・肩もみ系を出さへん
  date: store.get("nd_date", true) !== false, // デートモード：2人の時だけ。2人用のお題と罰にする（最初からON、ホームで切り替え）
  gamble: store.get("nd_gamble", true) !== false, // 駆け引きあり：ハイ&ローで降りられる・ロシアンタップで1回パス
  medN: [3, 5, 7].includes(store.get("nd_medn", 5)) ? store.get("nd_medn", 5) : 5, // おまかせメドレーのゲーム数
  medley: null, // メドレー中 {list:[モード名], idx}
  shareAnon: store.get("nd_shareanon", false) === true, // 結果画像に名前を出さん（Aさん・Bさん）
  itCoop: store.get("nd_itcoop", false) === true, // 価値観ナンバーを協力型（みんなで並べてライフ制）にする
  dblOn: store.get("nd_double", true) !== false, // ダブルチャンス：お題の前にたまに「ダブルチャンスに挑戦するか？」を出す
  kokon: store.get("nd_kokon", true) !== false, // 古今東西：お題に「古今東西」「山手線ゲーム」の札を出す（OFFで外す）
  passOn: store.get("nd_pass", true) !== false, // パス券：1人1回、罰をゆるい罰に替えられる
  step: 1,          // ホーム: 1=メンバー 2=モード選択
  sheet: false,     // 設定シート
  flip: false,      // 上下反転
  menu: false,      // ゲーム中の「⋯」メニュー
  shareMsg: "",
  navKey: "",
};

// ---------- helpers ----------
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const colorOf = (i) => COLORS[i % COLORS.length];
const nm = (i) => `<mark style="--mc:${colorOf(i)}">${esc(S.members[i]?.name ?? "誰か")}</mark>`;
const others = (i) => S.members.map((_, j) => j).filter((j) => j !== i);

// {P}{X}{Y} を埋める
// 深夜の接触系（下ネタお題・罰）は、なるべく男女で組む：異性 → 性別未設定 → 同性 の順。男だけの時はそのまま
function sexPrefer(p, list) {
  const sx = S.members[p]?.sex;
  if (!sx || S.night !== "shinya") return list;
  const opp = list.filter((i) => S.members[i].sex && S.members[i].sex !== sx);
  if (opp.length) return opp;
  const any = list.filter((i) => !S.members[i].sex);
  return any.length ? any : list;
}
// 2人の時は「全員」「誰か1人」などを相手の名前に言い換える（src/data/duo.json。表示だけ）
const duoOf = (t) => (S.members.length === 2 && DATA.duo && Object.hasOwn(DATA.duo, t) ? DATA.duo[t] : null);
// 29 お題に名前が出る回数をならす：これまで {X}{Y} に出た回数が少ない人から選ぶ（同じならランダム）
const NAMED = {};
function pickFair(list) {
  if (!list.length) return undefined;
  const c = (i) => NAMED[S.members[i]?.name] || 0;
  const min = Math.min(...list.map(c));
  return pick(list.filter((i) => c(i) === min));
}
const named = (i) => { const k = S.members[i]?.name; if (k != null) NAMED[k] = (NAMED[k] || 0) + 1; };
function fill(tpl, pIdx, opts = {}) {
  const ms = S.members;
  tpl = duoOf(tpl) || tpl;
  let os = others(pIdx).filter((i) => !opts.noNg || !ms[i].ng);
  if (opts.noNg && pIdx >= 0) { const pref = sexPrefer(pIdx, os); if (pref.length >= (tpl.includes("{Y}") ? 2 : 1)) os = pref; }
  const x = pickFair(os);
  const y = pickFair(os.filter((i) => i !== x));
  if (tpl.includes("{X}")) named(x);
  if (tpl.includes("{Y}")) named(y);
  return esc(tpl)
    .replaceAll("{P}", nm(pIdx))
    .replaceAll("{X}", nm(x))
    .replaceAll("{Y}", nm(y ?? x));
}
const textOf = (t) => (typeof t === "string" ? t : t?.text ?? "");
// 3人以上おらんと成立せえへんお題（2人やと必ず引き分け・全員該当になる）
const NEEDS_3 = /この中で|少数派|かぶらへんかった|多数決|一番指された|指差せ|一番似てない|一番高い点|ひとりぼっち|かぶったら|かぶらんかった|全員に判定|一番多かった|判定は全員/;
function usable(t) {
  const s = textOf(t), n = S.members.length;
  if (NEEDS_3.test(s) && n < 3) return false;
  if (s.includes("{Y}") && n < 3) return false;
  if (s.includes("{X}") && n < 2) return false;
  if (duoOf(s) === "") return false; // 2人では成り立たへん札
  return true;
}

// 人によっては当てはまらんお題（恋人・経験・その場の状況など）。この時だけ「当てはまらん」ボタンを出す
const SITUATIONAL = /元恋人|恋人|キス|初体験|ラブホ|ワンナイト|付き合|好きやった|ドキッとした相手|グイグイ|トイレ|親に|親と|寝言|夢|フラれ|フり方|失恋|告白され|初恋|片思い|\{X\}のLINE|登録名|\{X\}の口ぐせ/;
const isSituational = (tpl) => !!tpl && SITUATIONAL.test(tpl);

// 02 夜・深夜は「その日だけ」：オンにした時刻とメンバーを覚えて、12時間たつかメンバーが半分以上入れ替わったら切る（次はもう一回「全員OK？」）
const NIGHT_TTL = 12 * 3600 * 1000;
function nightSave(v) { store.set("nd_night", v); store.set("nd_night_at", v ? Date.now() : 0); store.set("nd_night_mem", v ? S.members.map((m) => m.name) : []); }
function nightStale() {
  if (!S.night) return false;
  const at = +store.get("nd_night_at", 0) || 0, mem = store.get("nd_night_mem", []);
  if (!at || Date.now() - at > NIGHT_TTL) return true;
  const was = new Set(Array.isArray(mem) ? mem : []), now = S.members.map((m) => m.name);
  if (!was.size) return false; // オンにした時はまだ名前が無かった
  return now.length > 0 && now.filter((n) => was.has(n)).length * 2 < now.length;
}
function nightCheck() { if (nightStale()) { S.night = false; nightSave(false); } }
nightCheck();
// 案14 デートモードの「2人の関係」。共通のお題・罰から合わへんのを外して、関係ごとの分を足す
const DATE_REL = DATA.date.rel;
S.dateRel = oneOf(store.get("nd_daterel", "first"), Object.keys(DATE_REL), "first");
const REL_NG = Object.fromEntries(Object.entries(DATA.date.relNg || {}).map(([k, v]) => [k, new RegExp(v)]));
function datePool(lv) {
  const r = DATE_REL[S.dateRel], ng = REL_NG[S.dateRel];
  const com = lv ? DATA.date.odai[lv] : DATA.date.batsu;
  return [...(ng ? com.filter((t) => !ng.test(t)) : com), ...(lv ? r.odai[lv] : r.batsu)];
}
// 24 iPhone の Safari で2回目に開いた時だけ「ホーム画面に追加」のひとこと（「あとで」で1週間出さへん）
S.a2hs = (() => {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|Line\//.test(navigator.userAgent);
  const standalone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  const opens = (+store.get("nd_opens", 0) || 0) + 1; store.set("nd_opens", opens);
  return ios && !standalone && opens >= 2 && Date.now() > (+store.get("nd_a2hs_until", 0) || 0);
})();
// 山札：同じお題が続かないように
const decks = {};
// お酒なし・体に触るのなし：お題・罰・指令・王様の命令から外す言葉（ワードウルフの言葉などは外さへん）
const SOBER_NG = /お酌|ひと口|ふた口|飲む|飲みに|飲みっぷり|酒に|二日酔|飲め|飲ませ|飲んで|飲んだ|一気|お酒|酒豪|酒癖|酒で|酔|朝まで飲|ビール|ハイボール|日本酒|ワイン|焼酎|カクテル|チューハイ|サワー/;
const TOUCH_NG = /肩を(10秒)?(揉|もむ|もん|組|トントン)|耳打ち|肩(組|もみ)|もんでもら|デコピン|お姫様|手を握|握手|ハイタッチ|耳元|手をつな|ハグ|くすぐ|こしょば|膝枕|キス(?!顔)|触る(?!の禁止)|触って|密着|おんぶ|抱き|グータッチ|手を取|指を絡|息をかけ|つつ[かくい]|くっつ|に手を置|膝に座|腕枕|腰に手|頬を|ほっぺ|なでる|撫で|に頭を乗せ|肩を寄せ|恋人つなぎ|腕を組|腕を回|肩に手を回|目隠し|手を両手で|もたれ|さわる|額を合わせ|手のひらに|手のひらを合わせ|おでこ(を|に)|手をと[っり]|手を(\d+秒)?にぎ|息を[^。、]{0,6}かけ|指を[^。、]{0,6}絡|をなで|肩を[^。、]{0,6}(も[めむん]|揉)|さわ[れっりら]|背中合わせ|ポッキーゲーム|指相撲|手押し相撲|壁ドン|あごクイ|顎クイ|大きさを当ててから、くらべ/;
const KOKON_NG = /古今東西|山手線ゲーム/; // 設定「古今東西」OFFで外すお題
const CONTENT_KEY = /^(hm_|yurume|futsu|jigoku|minna|yoru|shinya|ev|bomb|batsu|lucky|king|passb|date|vote|bpass|faces|doubt|aru|hiso|jiko|icchi|ogiri|gs_|kata_)/; // 18 投票・爆弾パス・テンション伝言・ダウトもしぼる
// 案11 「初めましての人がおる」スイッチ（3人以上の時だけ）：身内ネタ・キツい指名・元恋人の札を外す。game.ts の SHY_NG と同じ
const SHY_NG = /\{[XPAB]\}番?の(モノマネ|口ぐせ|LINEアイコン)|の口ぐせを(1つ|当て|マネ)|口ぐせを\{X\}|いつもありがとう|言えてなかった|第一印象と今|元恋人|元カレ|元カノ|経験人数|付き合った人数|この中で一番、?「?(信用|性格|おもんな|給料|ケチ|嘘つき|うざ|空気読めな|頭悪|ダサ|モテな|老け|ブス|ブサ|しょうもな|貧乏|メンヘラ|浮気)/;
const shyOn = () => S.shy && S.members.length >= 3;
function contentOk(t) {
  const s = typeof t === "string" ? t : t?.text || "";
  return !(S.sober && SOBER_NG.test(s)) && !(S.noTouch && TOUCH_NG.test(s)) && !(!S.kokon && KOKON_NG.test(s)) && !(shyOn() && SHY_NG.test(s));
}
// 案09 人ごとのお酒なし（メンバーの so）：その人の番・その人の罰・巻き込まれる札から「飲む」札を外す。
// 全員お酒なし（設定 S.sober）は山札を作る時点で外れてるので、ここは一部の人だけの時。game.ts の soberPred と同じ
const SO_INVOLVE = /\{[XY]\}|全員|みんな|周り|隣|右の人|左の人|向かいの人|一緒に/;
const isSo = (i) => !!(S.sober || S.members[i]?.so);
// who=その札をやる人（番号）。わからん時（-1）は、お酒なしの人が1人でもおったら飲む札は全部外す
function soberPred(who = -1) {
  if (S.sober || !S.members.some((m) => m.so)) return null;
  const me = who >= 0 && !!S.members[who]?.so;
  return (t) => { const s = textOf(t) || ""; return !SOBER_NG.test(s) || (who >= 0 && !me && !SO_INVOLVE.test(s)); };
}
/** 設定が変わったら山札を作り直す */
function resetDecks() { for (const k of Object.keys(decks)) delete decks[k]; }

// ---------- 改善06 もう出たお題は後回し／07 この札はもう出さん／08 マイお題 ----------
// 札の文を短い印（ハッシュ）にして端末に覚える。中身は外に送らへん
const cardId = (t) => { const x = textOf(t) || (t && typeof t === "object" ? JSON.stringify(t) : String(t ?? "")); let h = 5381; for (let k = 0; k < x.length; k++) h = ((h * 33) ^ x.charCodeAt(k)) >>> 0; return h.toString(36); };
const USED = ((v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}))(store.get("nd_used", {})); // { 山札の名前: [印…] }
let usedT = null;
function markUsed(key, t) {
  if (t == null) return;
  (USED[key] = Array.isArray(USED[key]) ? USED[key] : []).push(cardId(t));
  clearTimeout(usedT); usedT = setTimeout(() => store.set("nd_used", USED), 800);
}
const usedCount = () => Object.values(USED).reduce((a, v) => a + (Array.isArray(v) ? v.length : 0), 0);
function clearUsed() { for (const k of Object.keys(USED)) delete USED[k]; store.set("nd_used", USED); resetDecks(); }
// 「もう出さん」にした札 [{id, t}]（t は設定の一覧に出す文）
S.blocked = ((v) => (Array.isArray(v) ? v.filter((x) => x && typeof x.id === "string" && typeof x.t === "string").slice(0, 500) : []))(store.get("nd_block", []));
const blockedIds = () => new Set(S.blocked.map((x) => x.id));
function blockCard(t) {
  const id = cardId(t); if (!textOf(t) || S.blocked.some((x) => x.id === id)) return false;
  S.blocked.push({ id, t: textOf(t).replace(/\{[PXY]\}/g, "○○").slice(0, 80) }); store.set("nd_block", S.blocked);
  for (const k of Object.keys(decks)) decks[k] = decks[k].filter((x) => cardId(x) !== id);
  return true;
}
function unblockCard(id) { S.blocked = S.blocked.filter((x) => x.id !== id); store.set("nd_block", S.blocked); resetDecks(); }
// マイお題・マイ罰（このスマホだけ）。mix: "some"=ときどき "more"=多め "only"=マイお題だけ
const cleanMine = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().slice(0, 120)).slice(0, 200) : []);
S.myOdai = cleanMine(store.get("nd_myodai", []));
S.myBatsu = cleanMine(store.get("nd_mybatsu", []));
S.myMix = oneOf(store.get("nd_mymix", "some"), ["some", "more", "only"], "some");
const MY_ODAI_KEY = /^(yurume|futsu|jigoku)$/;
// 番の人がやるお題にする：{P} も {X} も無くて「全員」で始まらんかったら「{P}、」をつける
const myOdaiTpl = (t) => (/\{[PXY]\}/.test(t) || /^全員/.test(t) ? t : `{P}、${t}`);
function mixMine(key, l) {
  const mine = MY_ODAI_KEY.test(key) ? S.myOdai.map(myOdaiTpl) : key === "batsu" ? S.myBatsu : [];
  const ok = mine.filter(usable);
  if (!ok.length) return l;
  if (S.myMix === "only") return ok;
  if (S.myMix === "more") { const reps = Math.max(1, Math.min(20, Math.round((l.length * 0.45) / ok.length))); return [...l, ...Array.from({ length: reps }, () => ok).flat()]; } // 3枚に1枚くらい
  return [...l, ...ok];
}
function draw(key, list, who) {
  // 人ごとのお酒なし：しぼる札の山（CONTENT_KEY・クイズ）だけ。番の人がわかってたら who に入れる
  const pred = CONTENT_KEY.test(key) || /^quiz_/.test(key) ? soberPred(who ?? -1) : null;
  if (!decks[key] || !decks[key].length) {
    const bl = blockedIds();
    const l = mixMine(key, list).filter((x) => usable(x) && !bl.has(cardId(x)));
    const c = CONTENT_KEY.test(key) ? l.filter(contentOk) : /^quiz_/.test(key) ? l.filter((x) => !(S.sober && x.d)) : l; // クイズのお酒問題はお酒なしで外す
    const all = c.length ? c : l; // 全部外れたら仕方なくそのまま
    // もう出た札は下に回す（まだ出てへん札から先に出る）。全部出てたら記録を消して最初から
    const seen = new Set(USED[key] || []);
    let fresh = all.filter((x) => !seen.has(cardId(x)));
    if (!fresh.length) { USED[key] = []; fresh = all; }
    decks[key] = [...shuffle(all.filter((x) => !fresh.includes(x))), ...shuffle(fresh)];
  }
  let t;
  if (pred) {
    // 山の上から順に、その人がやってええ札を探す（飛ばした札は山に残る）。山に無かったら元の札から1枚
    const d = decks[key], ok = (x) => pred(x) && !(/^quiz_/.test(key) && x?.d);
    let k = d.length - 1; while (k >= 0 && !ok(d[k])) k--;
    if (k >= 0) t = d.splice(k, 1)[0];
    else { const alt = mixMine(key, list).filter((x) => usable(x) && ok(x) && (!CONTENT_KEY.test(key) || contentOk(x))); t = alt.length ? alt[Math.floor(Math.random() * alt.length)] : d.pop(); }
  } else t = decks[key].pop(); // 人数的に使えるお題が無ければ undefined
  markUsed(key, t);
  return t;
}

// solo=true のカードは「その人がやるお題」= リベンジ・ダブルアップの対象
function makeCard(kind, tpl, p, opts = {}, extra = {}) {
  return { kind, tpl, opts, html: fill(tpl, p, opts), solo: tpl.includes("{P}"), ...extra };
}
// お題の文から「誰が罰か」を読み取って、罰の人を選ぶ時の聞き方にする（例：一番遅い奴が罰 → 一番遅い人は？）
function penHead(tpl) {
  if (!tpl) return "アウトの人は？";
  const s = tpl.replace(/（[^）]*）/g, "");
  if (/黙秘/.test(s)) return "黙秘した人は？";
  if (/一番指された人/.test(s)) return "一番指された人は？";
  if (/一番似てない/.test(s)) return "一番似てなかった人は？";
  if (/詰まったら/.test(s)) return "詰まった人は？";
  const ok = (w) => w && !w.includes("{") && !/^(と|なら|どっち|も|なっ)/.test(w);
  let m = s.match(/([^。、！？「」\s]+?)(?:が|は)罰/);
  if (m) {
    const w = m[1].replace(/奴$/, "人").replace(/^.*?で/, "");
    if (ok(w)) return w + "は？";
  }
  m = s.match(/([^。、！？「」\s]+?)たら(?:\{[PXY]\}が)?(?:2人とも)?罰/);
  if (m) {
    const w = m[1].replace(/^.*[をがにでま]/, "");
    if (ok(w)) return w + "た人は？";
  }
  return "アウトの人は？";
}
// 番の人以外が罰になりうるお題か（勝負・多数決など）。そういう札は「アウト／セーフ」やなくて一覧から選ぶ
function needsPick(tpl) {
  if (!tpl) return true;
  if (/黙秘は罰/.test(tpl)) return false;
  return /が罰|は罰|2人とも罰|両方罰/.test(tpl) || /^\{P\}と\{X\}/.test(tpl);
}
// 2人でやるお題（負けた方・揃ったらクリア…）。札の「誰かと勝負」タグに使う
function isDuel(tpl) {
  return !!tpl && /方が罰|2人とも罰/.test(tpl);
}
// 勝負のお題（負けた方・先に笑った方…）は誰かが必ずアウトになる。
// 「揃ったらクリア、バラけたら2人とも罰」みたいに条件つきの「2人とも罰」はセーフもあるので外す
function mustPick(tpl) {
  return !!tpl && (/方が罰/.test(tpl) || (/2人とも罰/.test(tpl) && !/たら2人とも罰|クリア/.test(tpl)));
}
// 罰なしで進む時のボタンの言葉（揃ったらクリアのお題は「揃った！クリア」）
function clearText(tpl) {
  if (!tpl) return "";
  if (/そろったらクリア/.test(tpl)) return "そろった！クリア";
  if (/そろわんかったら/.test(tpl)) return "そろった！セーフ";
  if (/たら2人とも罰/.test(tpl)) return "2人ともセーフ";
  return "";
}
// 夜お題に巻き込める人（下ネタ・タッチNGの人は外す）
const okForYoru = (i) => !S.members[i].ng;
function canYoru(tpl, p) {
  // 全員参加の夜お題は、NGの人も指差される側に入ってしまうので、NGが1人でもいたら出さない
  if (tpl.startsWith("全員") && S.members.some((m) => m.ng)) return false;
  const ok = others(p).filter(okForYoru).length;
  if (tpl.includes("{Y}") && ok < 2) return false;
  if (tpl.includes("{X}") && ok < 1) return false;
  return true;
}
// デートモード：メンバーがちょうど2人で、ホームの「デートモード」がオンの時
const dateOn = () => !!S.date && !S.mc && S.members.length === 2; // 司会がいる時は3人以上の集まりなので、残り2人でもデートにせえへん
function drawOdai(p) {
  // 夜は3回に1回くらい、深夜は毎回下ネタ（NGの人の番だけ普通のお題）
  const rate = S.night === "shinya" ? 1 : CHANCE.yoru;
  if (S.night && okForYoru(p) && Math.random() < rate) {
    for (let k = 0; k < 4; k++) {
      // 深夜×地獄は全部下ネタ（深夜お題だけ）。それ以外の深夜は6割が深夜お題、4割が夜お題
      const deep = S.night === "shinya" && (S.level === "jigoku" || Math.random() < 0.6);
      const tpl = deep ? draw("shinya", DATA.odai.shinya, p) : draw("yoru", DATA.odai.yoru, p);
      if (tpl && canYoru(tpl, p)) return makeCard(deep ? "深夜お題" : "夜お題", tpl, p, { noNg: true }, { yoru: true });
    }
  }
  const td = tenTake(p); if (td) return td; // 天丼
  const lv = airLevel(p); // 空気を読む（パスが続いたらゆるめ・盛り上がってたら地獄をまぜる）
  if (dateOn()) return makeCard(`${DATE_REL[S.dateRel].label}・${LV[lv]}`, draw(`date_${S.dateRel}_${lv}`, datePool(lv), p), p);
  const pk = packOdai(p); if (pk) return pk; // 平成パック
  if (!(S.myMix === "only" && S.myOdai.length) && Math.random() < CHANCE.minna) { const t = draw("minna", DATA.odai.minna, p); if (t) return makeCard("全員参加", t, p, {}, { solo: false }); }
  return makeCard(`アホお題・${LV[lv]}`, draw(lv, DATA.odai[lv], p), p);
}
// 「次の自分の番まで語尾が〜」みたいな、しばらく続く罰・お題
const PERSONAL = /次の(自分の)?番まで/;
// その人の次の番が終わるまで何ターンあるか（すぐ次がその人でも、その番の間は出しとく）
function untilNext(i) { const n = S.members.length; return (((i - S.game.cur + n) % n) || n) + 1; }
function addRule(r) {
  const g = S.game;
  if (!g || !["odai", "sugoroku", "memory", "homeru"].includes(g.mode)) return;
  if (r.who != null) r = { ...r, html: r.html.replace(/次の(自分の)?番まで[、,]?/, "") }; // 「〇〇の次の番まで」は見出しに出すので本文からは省く
  g.rules = [...g.rules.filter((x) => x.html !== r.html), r].slice(-4);
}
function drawEvent(p) {
  const ev = draw("ev", DATA.events);
  const card = makeCard("緊急指令", ev.text, p, {}, { alert: true, solo: false, ruleCard: !!ev.turns });
  // 「次の自分の番まで〜」の指令も、その人の次の番まで上に出しておく（破ったら罰をつけられる）
  const personal = !ev.turns && PERSONAL.test(ev.text);
  if (personal) card.ruleCard = true;
  return { card, rule: ev.turns ? { html: card.html, left: ev.turns, card } : personal ? { html: card.html, left: S.members.length + 1, who: p, card } : null };
}

// ---------- game state ----------
const MODE_NAME = { odai: "アホお題", sugoroku: "すごろく", memory: "神経衰弱", ito: "価値観ナンバー", gesture: "早押しジェスチャー", homeru: "褒め殺し", ngword: "NGワード", vote: "ぶっちゃけ投票", wolf: "ワードウルフ", pittari: "ピッタリ予想", tilt: "傾けたらアウト", shake: "全力シェイク", stop: "ピタッとストップ", rtap: "ロシアンタップ", yama: "山手線ゲーム", nyok: "たけのこニョッキ", bpass: "爆弾パス", hilo: "ハイ&ロー", reflex: "反射神経バトル", voice: "声デカ選手権", blind: "目隠し当て", pocky: "ポッキーゲーム", tickle: "こしょばし我慢", hug: "ハグタイム当て", quiz: "早押し雑学クイズ", face: "テンション伝言", deko: "おでこ当て", doubt: "ダウト", king: "王様ゲーム", draw: "お絵かき伝言", whack: "ワニワニタップ", aru: "したことある？", hiso: "ひそひそ指名", jiko: "自己紹介ルーレット", icchi: "全員一致ゲーム", door: "20の扉", ogiri: "大喜利", kata: "カタカナ禁止", dotchi: "どっち派？", donohen: "どのへん？", nazo: "なぞの話", dare: "誰が書いた？", hint: "ヒントかぶり消し", round3: "3ラウンド伝言", chin: "チンチロ", sessha: "接写クイズ", gyaku: "逆さまものまね" };
const isStage = (sc) => sc in MODE_NAME;
// 結果画面などの「アホお題・普通・12ターン」。NGワードは地獄度を使わへん
const modeLine = (g) => modeLine0(g).replace(/・-[^・]*$/, ""); // 案20 まだ1問も終わってへん時は「・-問」を書かへん
const modeLine0 = (g) => S.medley ? `おまかせメドレー・${S.medley.list.length}ゲーム・${LV[S.level]}` : g.mode === "ngword" ? `NGワード・${LV[S.level]}・アウト${g.pen.reduce((a, b) => a + b, 0)}回` : `${MODE_NAME[g.mode]}・${LV[S.level]}・${g.turn || "-"}${g.mode === "vote" || g.mode === "ito" || g.mode === "pittari" || g.mode === "aru" || g.mode === "hiso" || g.mode === "icchi" || g.mode === "door" || g.mode === "ogiri" || g.mode === "dotchi" || g.mode === "donohen" || g.mode === "nazo" || g.mode === "dare" || g.mode === "hint" || g.mode === "sessha" ? "問" : g.mode === "round3" || g.mode === "gyaku" ? "回目" : g.mode === "kata" ? "人目" : g.mode === "wolf" ? "回戦" : g.mode === "tilt" ? "回挑戦" : ["shake", "stop", "rtap", "yama", "nyok", "bpass", "hilo", "reflex", "voice", "blind", "pocky", "tickle", "hug", "quiz", "face", "deko", "doubt", "draw", "whack", "jiko"].includes(g.mode) ? "回戦" : g.mode === "king" ? "回" : g.mode === "memory" ? "ペア" : g.mode === "gesture" ? "問正解" : g.mode === "homeru" ? "回" : "ターン"}`;
function newGame(mode, again = false) {
  // r7 公開サイトだけ：遊んだゲームを /g/ゲーム名 として数える（もう1回は数えへん）
  if (!again && window.va && /^https?:$/.test(location.protocol)) { try { history.pushState(null, "", "/g/" + mode); } catch {} }
  if (!S.carryPen) resumeClear(); // 新しく始めたら「さっきの続きから」は消す（続きからの時は消さへん）
  if (S._med) S._med = false; else S.medley = null; // メドレーから呼ばれた時だけメドレーを続ける
  // よく遊ぶモードを数える（もう1回は数えへん）
  let first = false; // 案06 このゲームを遊ぶのが初めて（練習1周の目安）
  if (!again) { const pl = (() => { const v = store.get("nd_plays", {}); return v && typeof v === "object" ? v : {}; })(); first = !(pl[mode] > 0); pl[mode] = (pl[mode] || 0) + 1; store.set("nd_plays", pl); }
  S.scores = false; S.bombLook = 0; S.hist = []; S.ask = null; S.prevPen = null; S.prevKings = null;
  const n = S.members.length;
  S.game = {
    mode, turn: 0, cur: 0, doer: 0,
    pen: Array(n).fill(0), rev: Array(n).fill(false),
    add: new Map(), rules: [], card: null, pending: null,
    phase: "play", double: false, gacha: [],
    pos: Array(n).fill(0), vpos: Array(n).fill(0), skip: Array(n).fill(false), hopping: false,
    rolled: false, rolling: false, die: 0, done: false,
    bomb: null, bombJust: false, cards: 0,
    // 案06 練習：初めて遊ぶゲームで設定がオンなら、始める前のスイッチが最初からオン。
    // 順番に1人ずつ回るゲーム（アホお題・すごろく）は1周（人数ぶん）、ほかは最初の1回戦の罰ガチャだけ罰なし
    pracOffer: first && S.practiceOn && n >= 2 && !PRACTICE_SKIP.has(mode),
    practice: first && S.practiceOn && n >= 2 && PRACTICE_TURN.has(mode) ? n : 0, // 練習の残り（アホお題・すごろく）
    prac1: first && S.practiceOn && n >= 2 && !PRACTICE_SKIP.has(mode) && !PRACTICE_TURN.has(mode), // 最初の1回戦は罰なし（ほかのゲーム）
    passUsed: Array(n).fill(false), // パス券を使った人
    hstk: Array(n).fill(0), helpUsed: Array(n).fill(false), // 案14 お助け：続けて罰の回数・お助けを使った人
    // 称号用の記録
    st: { dry: Array(n).fill(0), hot: Array(n).fill(false), lucky: Array(n).fill(0), pass: Array(n).fill(0), rev: Array(n).fill(0), hit: Array(n).fill(0), dbl: Array(n).fill(0), dwin: Array(n).fill(0), notme: Array(n).fill(0), solo: Array(n).fill(0), votes: Array(n).fill(0), exact: Array(n).fill(0), wolf: Array(n).fill(0), helper: Array(n).fill(0), why: Array.from({ length: n }, () => ({})) },
  };
  S.ruleSheet = null;
  applyCarry(); // メンバーの出入りでやり直した時は、罰を引き継ぐ
  if (!again) S.newSeals = [];
  S.screen = mode;
  if (mode === "ngword") { S.game.doer = -1; S.game.ng = { phase: "setup", minutes: oneOf(store.get("nd_ng_min", 10), [3, 5, 10, 15, 0], 10), words: [], viewer: 0, dealing: false, out: null, res: null, left: 0, endAt: 0, topic: null }; render(true); return; }
  if (mode === "vote") { S.game.doer = -1; S.game.vt = { phase: "intro", round: 0 }; if (again) startVoteRound(); render(true); return; }
  if (mode === "memory") { mmDeal(); render(true); return; }
  if (mode === "wolf") { S.game.doer = -1; S.game.wf = { phase: "intro", round: 0, minutes: oneOf(store.get("nd_wf_min", 3), WF_MIN, 3), count: oneOf(store.get("nd_wf_n", 0), [0, 1, 2, 3], 0), peace: store.get("nd_wf_peace", true) !== false, wolves: [] }; render(true); return; }
  if (mode === "rtap") { S.game.doer = -1; S.game.rt = { phase: "intro", round: 0 }; if (again) rtRound(); render(true); return; }
  if (mode === "aru") { arInit(again); render(true); return; }
  if (mode === "hiso") { hsInit(again); render(true); return; }
  if (mode === "jiko") { jkInit(again); render(true); return; }
  if (mode === "icchi") { icInit(again); render(true); return; }
  if (mode === "door") { drInit2(again); render(true); return; }
  if (mode === "ogiri") { ogInit(again); render(true); return; }
  if (mode === "kata") { ktInit(again); render(true); return; }
  if (mode === "dotchi") { dcInit(again); render(true); return; }
  if (mode === "donohen") { dhInit(again); render(true); return; }
  if (mode === "nazo") { nzInit(again); render(true); return; }
  if (mode === "dare") { daInit(again); render(true); return; }
  if (mode === "hint") { hkInit(again); render(true); return; }
  if (mode === "round3") { r3Init(again); render(true); return; }
  if (mode === "chin") { ccInit(again); render(true); return; }
  if (mode === "sessha") { ssInit(again); render(true); return; }
  if (mode === "gyaku") { gyInit(again); render(true); return; }
  if (mode === "yama") { S.game.doer = -1; S.game.ya = { phase: "intro", round: 0 }; if (again) yaRound(); render(true); return; }
  if (mode === "nyok") { S.game.doer = -1; S.game.ny = { phase: "intro", round: 0 }; if (again) nyRound(); render(true); return; }
  if (mode === "bpass") { S.game.doer = -1; S.game.bp = { phase: "intro", round: 0 }; if (again) bpRound(); render(true); return; }
  if (mode === "blind") { S.game.doer = -1; S.game.bl = { phase: "intro", k: 0, hits: Array(n).fill(0), fool: Array(n).fill(0) }; if (again) blRound(); render(true); return; }
  if (mode === "king") { S.game.doer = -1; S.game.kg = { phase: "intro", round: 0, kings: Array(n).fill(0) }; if (again) kgRound(); render(true); return; }
  if (mode === "draw") { S.game.doer = -1; S.game.dr = { phase: "intro", round: 0 }; if (again) drRound(); render(true); return; }
  if (mode === "whack") { S.game.doer = -1; S.game.wk = { phase: "intro", round: 0, best: Array(n).fill(0) }; if (again) wkRound(); render(true); return; }
  if (mode === "deko") { S.game.doer = -1; S.game.dk = { phase: "intro", round: 0, best: Array(n).fill(0) }; if (again) dkRound(); render(true); return; }
  if (mode === "doubt") { S.game.doer = -1; S.game.du = { phase: "intro", round: 0, fooled: Array(n).fill(0), seen: Array(n).fill(0) }; if (again) duRound(); render(true); return; }
  if (mode === "quiz") { S.game.doer = -1; S.game.qz = { phase: "intro", round: 0, wins: Array(n).fill(0) }; if (again) qzRound(); render(true); return; }
  if (mode === "face") { S.game.doer = -1; S.game.fc = { phase: "intro", round: 0, hits: Array(n).fill(0) }; if (again) fcRound(); render(true); return; }
  if (mode === "hug") { S.game.doer = -1; S.game.hg = { phase: "intro", k: 0, mate: null, best: Array(n).fill(null) }; if (again) hgRound(); render(true); return; }
  if (mode === "tickle") { S.game.doer = -1; S.game.tk = { phase: "intro", k: 0, got: Array(n).fill(0), safe: Array(n).fill(0), last: null }; if (again) tkRound(); render(true); return; }
  if (mode === "pocky") { S.game.doer = -1; S.game.pk = { phase: "intro", k: 0, mate: null, full: Array(n).fill(0) }; if (again) pkRound(); render(true); return; }
  if (mode === "hilo") { S.game.doer = -1; S.game.hl = { phase: "intro", round: 0, best: 0, hits: Array(n).fill(0), pts: Array(n).fill(0) }; if (again) hlRound(); render(true); return; }
  if (mode === "reflex") { S.game.doer = -1; S.game.rf = { phase: "intro", style: store.get("nd_rfstyle", "solo") === "multi" ? "multi" : "solo", round: 0, k: 0, res: Array(n).fill(null), best: Array(n).fill(null), losers: [], timers: [] }; render(true); return; }
  if (mode === "voice") { S.game.doer = -1; S.game.vc = { phase: "intro", round: 0, k: 0, res: Array(n).fill(null), best: Array(n).fill(null), losers: [] }; render(true); return; }
  if (mode === "stop") { S.game.doer = -1; S.game.sp = { phase: "intro", dir: ((v) => (["up", "blind"].includes(v) ? v : "down"))(store.get("nd_spdir", "down")), round: 0, k: 0, res: Array(n).fill(null), best: Array(n).fill(null), exact: Array(n).fill(0), losers: [] }; render(true); return; }
  if (mode === "shake") { S.game.doer = -1; S.game.sk = { phase: "intro", round: 0, k: 0, cnt: Array(n).fill(null), best: Array(n).fill(null), tapped: Array(n).fill(false), losers: [] }; render(true); return; }
  if (mode === "tilt") { S.game.doer = -1; S.game.tl = { phase: "intro", k: 0, pass: 0, round: 1, missed: false, sc: Array(n).fill(0).map(() => []), losers: [], pair: false, mate: null, max: Array(n).fill(null), tries: Array(n).fill(0), outs: Array(n).fill(0) }; render(true); return; }
  if (mode === "pittari") { S.game.doer = -1; S.game.pt = { phase: "intro", round: 0 }; if (again) ptRound(); render(true); return; }
  if (mode === "ito") { S.game.doer = -1; S.game.it = { phase: "intro", round: 0 }; render(true); return; }
  if (mode === "gesture") { S.game.doer = 0; S.game.gs = { phase: "intro", sec: oneOf(store.get("nd_gs_sec", 60), [30, 60, 90], 60), score: Array(n).fill(0), actor: 0, acted: 0, word: null, got: 0, endAt: 0 }; render(true); return; }
  if (mode === "homeru") { S.game.doer = 0; S.game.hm = { phase: "intro", sec: 30, praiser: 0, target: 1, theme: null, endAt: 0, loser: null }; render(true); return; }
  S.game.intro = !again; // 始める前の説明（「もう1回」の時は出さへん）
  if (mode === "odai") startOdaiTurn();
  else S.game.card = { kind: "すごろく", html: `${nm(0)}からスタート。サイコロ振れ！` };
  render(true);
}

// 引いたカードを出す。たまにダブルアップチャンスを挟む
// 案02 答えたあとの「もうひと押し」：話す系のお題だけ、聞き手が押せる質問を3つ（答えるかは自由・罰なし）
const OSHI = DATA.oshi.groups.map((x) => ({ ...x, re: new RegExp(x.re) }));
const oshiOn = () => S.oshi || shyOn() || dateOn();
function oshiQs(c) {
  if (!c || !c.solo || c.yoru || c.alert || c.bomb || !c.tpl || !isTalkT(c.tpl) || mustPick(c.tpl) || /罰/.test(c.tpl)) return null;
  const t = c.tpl.replace(/\{[PXY]\}/g, "");
  const gr = OSHI.find((x) => x.re.test(t));
  const pool = gr ? gr.q : DATA.oshi.any;
  // 札ごとに決まった3つ（同じ札なら同じ質問。「ほかの人は」系は最後に）
  let h = 0; for (const ch of c.tpl) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const idx = pool.map((_, k) => k).sort((a, b) => ((a * 7 + h) % 11) - ((b * 7 + h) % 11)).slice(0, 3).sort((a, b) => a - b);
  return idx.map((k) => pool[k]);
}
// views.js の TALK_RE と同じ（話す系のお題）
const isTalkT = (t) => /話(して|せ|そう)|発表|語(れ|って)|言え|言うて|答え(ろ|て)|白状|教えて|暴露|告白|説明|エピソード|思い出/.test(t);
function present(card) {
  const g = S.game;
  g.double = false;
  if (S.dblOn && !g.practice && card.solo && g.turn > 1 && Math.random() < CHANCE.double) {
    g.pending = card;
    g.phase = "offer";
    g.card = { kind: "ダブルチャンス", html: `${nm(g.doer)}、お題を見る前にダブルチャンスに挑戦するか？` };
  } else {
    g.phase = "play";
    g.card = card;
  }
}

function startOdaiTurn() {
  const g = S.game;
  g.turn++;
  g.doer = g.cur;
  // 番の交代：前の札がシュッと飛んで、次の人の名前つき札がすべって来る（タップなし）
  g.handoff = false;
  g.deal = S.handoff && S.members.length >= 2;
  g.dealFly = g.deal && g.turn > 1;
  g.face = S.faceDeal ? "down" : null; // 伏せて出す（起こしたらお題）
  if (!dateOn() && !g.practice && g.turn > 2 && Math.random() < CHANCE.event) {
    const e = drawEvent(g.cur);
    if (e.rule) addRule(e.rule);
    g.double = false; g.phase = "play"; g.card = e.card;
  } else {
    present(drawOdai(g.cur));
  }
}

function tickRule() {
  const g = S.game;
  g.rules = g.rules.map((r) => ({ ...r, left: r.left - 1 })).filter((r) => r.left > 0);
}
function addPen(i, n = 1) { const g = S.game; g.add.set(i, (g.add.get(i) || 0) + n); }

// 罰が出たら罰ガチャを挟む。なければそのまま次へ
function finishCard() {
  const g = S.game;
  // 案06 練習中は罰なし（「できへんかった」も数えへん・結果発表にも入れへん）
  if (g.practice > 0) {
    const out = g.add.size > 0;
    g.add = new Map(); g.practice--;
    toast(g.practice ? (out ? "練習やからセーフ！本番ならここで罰ガチャ" : "練習中。この調子") : "練習はここまで。ここから本番、罰ありやで！");
  }
  if (g.card?.solo && g.st) g.st.solo[g.doer]++;
  // 「次の自分の番まで〜」のお題をやり切った（セーフ）なら、その人の次の番までルールとして上に出す
  const c = g.card;
  if (c?.tpl && c.solo && !c.alert && PERSONAL.test(c.tpl) && !g.add.has(g.doer)) addRule({ html: c.html, left: untilNext(g.doer), who: g.doer, card: c });
  if (g.add.size) {
    // たまにラッキー（天使）で帳消し
    g.gacha = [...g.add].map(([i, n]) => ({ i, n, ...drawBatsu(i, n) }));
    g.phase = "batsu";
    render(true);
  } else advance();
}
// 罰ガチャの中身を1つ引く。夜・深夜は罰も過激に（下ネタ・タッチNGの人には普通の罰）
// 罰2倍（×2）の時は、2倍にしても意味が通る罰だけ（「ひと口飲む」「10秒」「3つ言う」みたいに数があるやつ）
const DOUBLEABLE = /ひと口|ふた口|飲む|\d+\s*(秒|回|つ|個|件|枚|小節|連発|発|杯|周|曲|本|段|行|文字)|[一二三]回/;
// 2倍にすると気まずい・しんどい・意味が変になる罰は2倍の対象から外す：同じ言葉を何回も言う／見つめる・触れる・ハグを長くする／選ぶ数が増える／写真や履歴を2つ見せる／ふた口→4口／長すぎる時間・多すぎる個数
const NO_2X = /「[^」]+」(を|と)\d+回|早口言葉|口ぐせ|噛まずに|あだ名で|連発|選|権利|見つめ|目を見て|ハグ|膝枕|腕枕|なで|さわる|つつか|くっつ|手をつなぐ|耳元|頬を|髪を|首に腕|膝に|あっためる|検索履歴|スマホの写真|写真フォルダ|スクショ|財布|ふた口/;
const overCap = (t) => [...t.matchAll(/(\d+)\s*(秒|回|つ|個|件|枚)(?!以内)/g)].some(([, n, u]) => (u === "秒" ? n * 2 > 40 : u === "回" ? n * 2 > 10 : n * 2 > 6));
const canDouble = (t) => DOUBLEABLE.test(t) && !PERSONAL.test(t) && !NO_2X.test(t) && !overCap(t);
// 罰2倍：お題の中の数を全部倍にする（「無理なら〜」の方も。「10秒以内」みたいな制限時間は倍にしたら楽になるので除く）。元の数は赤い取り消し線、倍の数を横に出す
const KAN = { 一: 1, 二: 2, 三: 3 };
const X2_RE = /(\d+)(\s*)(秒|回|つ|個|件|枚|小節|連発|発|杯|周|曲|本|段|行|文字)(?!以内)|ひと口|ふた口|([一二三])回/g;
function doubleAll(t, n = 2) {
  const out = [];
  t.replace(X2_RE, (m, num, sp, unit, kan, at) => {
    const to = num ? `${+num * n}${sp}${unit}` : m === "ひと口" ? (n === 2 ? "ふた口" : `${n}口`) : m === "ふた口" ? `${2 * n}口` : `${KAN[kan] * n}回`;
    out.push({ at, from: m, to });
    return m;
  });
  if (!out.length) { const k = t.indexOf("飲む"); if (k >= 0) out.push({ at: k, from: "飲む", to: `${n}回飲む` }); }
  return out;
}
const doubleText = (t, n = 2) => doubleAll(t, n)[0] || null;
function doubleWith(html, n, fmt) {
  if (n < 2) return html;
  let res = "", last = 0;
  doubleAll(html, n).forEach((d) => { res += html.slice(last, d.at) + fmt(d); last = d.at + d.from.length; });
  return res + html.slice(last);
}
const doubleHtml = (html, n) => doubleWith(html, n, (d) => `<s class="x2-old">${d.from}</s><ins class="x2-new">${d.to}</ins>`);
const doubledPlain = (html, n) => doubleWith(html, n, (d) => d.to);
function drawBatsuFrom(key, list, n, who) {
  if (n < 2) return draw(key, list, who);
  const pool = list.filter(canDouble);
  return pool.length ? draw(key + "_x2", pool, who) : draw(key, list, who);
}
// ラッキー（天使）の出やすさ：基本15%の運。出てへん人が続いたら少し上げて、出た直後は下げる（なだめ）
function luckChance(i) {
  const st = S.game && S.game.st;
  if (!st || !st.dry) return CHANCE.lucky;
  if (st.hot[i]) return 0.06;
  return Math.min(0.24, CHANCE.lucky + Math.max(0, st.dry[i] - 2) * 0.03);
}
function luckNote(i, lucky) {
  const st = S.game && S.game.st;
  if (!st || !st.dry) return;
  st.hot[i] = lucky;
  st.dry[i] = lucky ? 0 : st.dry[i] + 1;
}
// 案06 練習1周。王様ゲーム（罰ガチャなし）と、触れ合う深夜のゲームは練習なし。game.ts の PRACTICE_SKIP と同じ
const PRACTICE_TURN = new Set(["odai", "sugoroku"]);
const PRACTICE_SKIP = new Set(["king", "pocky", "tickle", "hug"]);
const PRAC_TEXT = "練習やから罰なし！本番ならここで罰ガチャ";
// 練習の罰ガチャ：同じ回の人（同じ時に引く人）はみんな練習。引き終わったら練習はおしまい
function pracTake() {
  const g = S.game;
  if (!g?.prac1) return false;
  if (!g._pe) { g._pe = true; setTimeout(() => { g.prac1 = false; g._pe = false; }, 0); }
  return true;
}
function drawBatsu(i, n = 1, noLucky = false) {
  if (pracTake()) return { lucky: true, practice: true, html: PRAC_TEXT };
  if (!noLucky) {
    const lk = Math.random() < luckChance(i);
    luckNote(i, lk);
    if (lk) return { lucky: true, html: fill(draw("lucky", DATA.batsu.lucky, i), i) };
  }
  let list = "bad";
  if (S.night && !S.members[i].ng) {
    const r = Math.random();
    list = S.night === "shinya" ? (S.level === "jigoku" || r < 0.65 ? "shinya" : r < 0.85 ? "yoru" : "bad") : r < 0.4 ? "yoru" : "bad";
  }
  if (list !== "bad") {
    const tpl = drawBatsuFrom("batsu_" + list, DATA.batsu[list], n, i);
    // 巻き込む相手（{X}）も下ネタ・タッチNGやない人だけ。おらへんかったら普通の罰
    if (tpl && (!tpl.includes("{X}") || others(i).some(okForYoru))) return { lucky: false, night: list, tpl, fo: { noNg: true }, html: fill(tpl, i, { noNg: true }) };
  }
  const tpl = dateOn() ? drawBatsuFrom("batsu_date_" + S.dateRel, datePool(null), n, i) : drawBatsuFrom("batsu", DATA.batsu.bad, n, i);
  return { lucky: false, tpl, fo: {}, html: fill(tpl, i) };
}
// 1位の特権：3人以上で、1位が1人に決まってる時は、罰を2つ見せて「最下位にやらせる方」を1位が選ぶ（天使が出たらいつも通りセーフ）
// 一番の人が1人だけならその人、同点なら -1。score(i) が大きいほど上、null は数えへん
function soleBest(idx, score) {
  const s = idx.map((i) => [i, score(i)]).filter(([, v]) => v != null);
  if (!s.length) return -1;
  const top = Math.max(...s.map(([, v]) => v)), w = s.filter(([, v]) => v === top);
  return w.length === 1 ? w[0][0] : -1;
}
function makeGacha(losers, n, winner = -1) {
  const g = S.game;
  g.pick = null;
  if (S.members.length > 2 && winner >= 0 && losers.length && !losers.includes(winner) && Math.random() >= CHANCE.lucky) { // 2人の時は選ばせんと、いつも通りランダム
    // 下ネタ・タッチNGの人が混ざってたら、その人に合わせて引く（夜の罰がその人に行かんように）
    const ref = losers.find((t) => S.members[t].ng) ?? losers[0];
    const opts = [];
    for (let k = 0; k < 8 && opts.length < 2; k++) {
      const r = drawBatsu(ref, n, true);
      if (!opts.some((o) => o.html === r.html)) opts.push(r);
    }
    if (opts.length === 2) {
      g.pick = { winner, n, losers, opts: opts.map((o) => ({ night: o.night, htmls: losers.map((t) => (t === ref ? o.html : fill(o.tpl, t, o.fo))) })) };
      g.gacha = [];
      return;
    }
  }
  g.gacha = losers.map((t) => ({ i: t, n, ...drawBatsu(t, n) }));
}
function choosePick(k) {
  const g = S.game, p = g.pick;
  if (!p || !p.opts[k]) return;
  const o = p.opts[k];
  g.gacha = p.losers.map((t, j) => ({ i: t, n: p.n, lucky: false, night: o.night, html: o.htmls[j], picked: p.winner }));
  g.pick = null;
}
function applyAdds() {
  const g = S.game;
  const saved = new Set((g.gacha || []).filter((x) => x.lucky).map((x) => x.i)); // ラッキーの人は罰なし
  (g.gacha || []).forEach((x) => { if (x.lucky && !x.practice && g.st) g.st.lucky[x.i]++; }); // 練習は天使に数えへん
  (g.gacha || []).forEach((x) => { if (!x.lucky && !x.practice && !x.night && !x.passed) tenAdd({ t: "batsu", key: plainOf(x.html), b: plainOf(x.html), who: x.i }); }); // 天丼：罰の中身
  // 罰の理由（結果発表の内訳用）
  const why = g.addReason || (g.card?.bomb ? "bomb" : "out");
  // 「次の自分の番まで語尾が〜」の罰は、その人の次の番まで上に出す
  (g.gacha || []).forEach((x) => { if (!x.lucky && PERSONAL.test(x.html)) addRule({ html: `${nm(x.i)}の罰：${x.html}`, left: untilNext(x.i), who: x.i }); });
  g.add.forEach((n, i) => {
    if (saved.has(i)) return;
    g.pen[i] += n; g.rev[i] = true;
    if (g.st) g.st.why[i][why] = (g.st.why[i][why] || 0) + n;
  });
  g.add = new Map();
  g.addReason = null;
}
// カード1枚が終わったあと。時限爆弾の爆発・設置をここで挟む
function advance() {
  const g = S.game;
  applyAdds();
  g.gacha = [];
  g.cards++;
  if (!g.bombJust && g.bomb) {
    if (--g.bomb.left <= 0) {
      const b = g.bomb;
      g.bomb = null; g.bombJust = true;
      g.doer = b.owner; g.double = false; g.phase = "play";
      g.card = { kind: "時限爆弾 ドカン！", bomb: true, alert: true, solo: false, bombCond: b.cond,
        html: `仕掛け人${nm(b.owner)}が発表！爆弾が仕掛けられてから<mark>${esc(b.cond)}</mark>奴は全員罰。自首するか告発しろ` };
      render(true); return;
    }
  } else if (!dateOn() && !g.practice && !g.bombJust && !g.done && g.cards >= 2 && Math.random() < CHANCE.bomb) {
    const owner = rnd(S.members.length);
    g.bomb = { cond: draw("bomb", DATA.bombs), owner, left: 3 + rnd(3) };
    g.bombJust = true; g.doer = owner; g.double = false; g.phase = "bombSet";
    g.card = { kind: "時限爆弾セット", bomb: true, alert: true, html: `${nm(owner)}だけ画面を見ろ。ほかの奴は目そらせ！` };
    render(true); return;
  }
  g.bombJust = false;
  proceed();
}
function proceed() {
  const g = S.game;
  if (g.mode === "odai") {
    tickRule();
    g.cur = (g.cur + 1) % S.members.length;
    startOdaiTurn();
    render(true);
  } else sugoNext();
}

// sugoroku
function rollDice() {
  const g = S.game;
  if (g.rolling || g.rolled) return;
  g.doer = g.cur;
  if (g.skip[g.cur]) {
    g.skip[g.cur] = false;
    g.rolled = true; g.phase = "play";
    g.card = { kind: "1回休み", html: `${nm(g.cur)}は休み。おとなしく見とけ` };
    render(true); return;
  }
  g.rolling = true; render();
  let k = 0;
  const t = setInterval(() => {
    g.die = 1 + rnd(6); paintDie();
    if (++k >= 10) { clearInterval(t); g.rolling = false; land(g.die); }
  }, 75);
}
// コマを1マスずつ動かす（表示用の vpos を target まで進める）
function hop(me, target, done) {
  const g = S.game;
  const step = () => {
    if (g.vpos[me] === target) { done(); return; }
    g.vpos[me] += target > g.vpos[me] ? 1 : -1;
    play("step");
    paintBoard();
    setTimeout(step, 260);
  };
  setTimeout(step, 200);
}
// 止まったマスの上に吹き出しを出す（−3マス戻る！など）
function callout(text, at, kind) {
  const b = document.getElementById("board");
  if (!b) return;
  const el = document.createElement("div");
  const { x, y } = pct(at);
  el.className = "sg-callout " + kind;
  el.textContent = text;
  el.style.left = x + "%";
  el.style.top = y + "%";
  // 端のマスでは吹き出しが盤の外にはみ出さんように寄せる
  const tx = x > 66 ? 82 : x < 34 ? 18 : 50;
  el.style.setProperty("--tx", `-${tx}%`);
  el.style.setProperty("--ax", `${tx}%`);
  b.appendChild(el);
  setTimeout(() => el.remove(), 1500);
}
function land(n) {
  const g = S.game, me = g.cur;
  g.turn++;
  g.hopping = true; render();
  const target = Math.min(GOAL, g.pos[me] + n);
  hop(me, target, () => {
    g.pos[me] = target;
    play("land");
    resolveCell(me); // 進む・戻る・入れ替えで pos が変わることがある
    const after = g.pos.slice();
    // 入れ替えで動いた人はワープ、自分は続けてピョンピョン
    // （入れ替えの相手も吹き出しの後で動かす）
    const finish = () => { g.hopping = false; g.rolled = true; render(true); };
    const c = DATA.board[target];
    if (g.vpos[me] !== after[me] || c.type === "swap") {
      // マイナス・プラス・入れ替えは、いったん止まって吹き出しを出してから動く
      const diff = after[me] - target;
      const text = c.type === "swap" ? "入れ替え！" : diff > 0 ? `+${diff}マス進む！` : `${diff}マス戻る…`;
      callout(text, target, c.type === "swap" ? "swap" : diff > 0 ? "plus" : "minus");
      play(diff < 0 ? "warn" : "coin");
      vib(diff < 0 ? [60, 40, 60] : 40);
      const wait = 1200;
      if (c.type === "swap" || Math.abs(diff) > 6) {
        setTimeout(() => { g.vpos = after.slice(); paintBoard(); setTimeout(finish, 450); }, wait);
      } else setTimeout(() => hop(me, after[me], finish), wait);
    } else setTimeout(finish, 350);
  });
}
function resolveCell(me, pre = "", depth = 0) {
  const g = S.game;
  const c = DATA.board[g.pos[me]];
  const head = `${pre}${g.pos[me]}マス目`;
  const show = (card) => { g.phase = "play"; g.double = false; g.card = card; };
  if (c.type === "start") {
    show({ kind: "START", html: `${nm(me)}はスタートに戻った。次の番まで待機` });
  } else if (c.type === "goal") {
    g.done = true;
    show({ kind: "GOAL", html: `${nm(me)}がゴール！最後に罰が一番多い奴は誰や` });
  } else if (c.type === "odai") {
    const o = drawOdai(me); o.kind = `${head}・${o.kind}`; present(o);
  } else if (c.type === "event") {
    const e = drawEvent(me); if (e.rule) addRule(e.rule); e.card.kind = `${head}・${e.card.kind}`; show(e.card);
  } else if (c.type === "move") {
    g.pos[me] = Math.max(0, Math.min(GOAL, g.pos[me] + c.value));
    // 進むマス：進んだ先のマスのお題もやる（進んだ先がまた進む・戻るなら、そこで止まる）
    if (c.value > 0 && g.pos[me] < GOAL && !depth) { resolveCell(me, `${c.label} +${c.value}→`, 1); return; }
    const card = { kind: `${head}・${c.label}`, html: fill(c.text, me) };
    if (g.pos[me] === GOAL) { g.done = true; card.html += "　そのままゴール！"; }
    show(card);
  } else if (c.type === "skip") {
    g.skip[me] = true; show({ kind: `${head}・${c.label}`, html: fill(c.text, me) });
  } else if (c.type === "swap") {
    const x = pick(others(me));
    [g.pos[me], g.pos[x]] = [g.pos[x], g.pos[me]];
    show({ kind: `${head}・${c.label}`, html: esc(c.text).replace("{X}", nm(x)) });
  } else if (!usable(c.text)) {
    // 2人やと成立せんマス（指差しとか）は普通のお題に差し替え
    const o = drawOdai(me); o.kind = `${head}・${o.kind}`; present(o);
  } else {
    show(makeCard(`${head}・${c.label}`, c.text, me));
  }
}
function sugoNext() {
  const g = S.game;
  if (g.done) { tallyRecord(); hideToast(); S.screen = "result"; render(true); return; }
  tickRule();
  g.cur = (g.cur + 1) % S.members.length;
  g.doer = g.cur;
  g.rolled = false; g.die = 0; g.phase = "play"; g.double = false;
  g.card = { kind: "すごろく", html: `次は${nm(g.cur)}の番。サイコロ振れ！` };
  render(true);
}

// ---------- 称号 ----------
// 結果発表で戦犯以外にもあだ名をつける。同点は並べる
function titles() {
  const g = S.game, st = g.st, n = S.members.length;
  if (!st) return [];
  const out = [];
  const top = (arr, min) => {
    const m = Math.max(...arr);
    if (m < min) return null;
    return arr.map((v, i) => (v === m ? i : -1)).filter((i) => i >= 0);
  };
  const add = (title, idx, desc) => { if (idx && idx.length && idx.length < n) out.push({ title, idx, desc }); };
  // 逃げ切り王：罰が一番少ない（誰かは罰を食らってる時だけ）
  // ノリの化身：パスも当てはまらんも使わず、3枚以上やって罰ゼロ
  const brave = S.members.map((_, i) => i).filter((i) => g.pen[i] === 0 && st.pass[i] === 0 && st.solo[i] >= 3 && !st.notme[i]);
  if (brave.length) add("ノリの化身", brave, "全部やり切って罰ゼロ");
  const maxPen = Math.max(...g.pen), minPen = Math.min(...g.pen);
  const esc2 = g.pen.map((v, i) => (v === minPen && !brave.includes(i) ? i : -1)).filter((i) => i >= 0);
  if (maxPen > 0) add("逃げ切り王", esc2, `罰 ${minPen}回で逃げ切った`);
  const l = top(st.lucky, 1); if (l) add("天使に愛された人", l, `天使 ${st.lucky[l[0]]}回`);
  const r = top(st.rev, 1); if (r) add("リベンジの鬼", r, `押し付け ${st.rev[r[0]]}回`);
  const h = top(st.hit, 2); if (h) add("押し付けられ体質", h, `押し付けられ ${st.hit[h[0]]}回`);
  if (g.mode === "pittari") { const e = top(st.exact, 1); if (e) add("ピッタリ職人", e, `ピッタリ ${st.exact[e[0]]}回`); }
  if (g.mode === "tilt" && g.tl) { const tl = g.tl, ok = S.members.map((_, i) => i).filter((i) => tl.tries[i] && tl.max[i] != null); if (ok.length > 1) { const m = Math.min(...ok.map((i) => tl.max[i])); add("鋼の手", ok.filter((i) => tl.max[i] === m), `最大でも ${m.toFixed(1)}°`); } }
  if (g.mode === "reflex" && g.rf) { const ok = S.members.map((_, i) => i).filter((i) => g.rf.best[i] != null); if (ok.length > 1) { const m = Math.min(...ok.map((i) => g.rf.best[i])); add("反射神経王", ok.filter((i) => g.rf.best[i] === m), `最速 ${m}ミリ秒`); } }
  if (g.mode === "voice" && g.vc) { const b = g.vc.best.map((v) => v ?? 0); const t = top(b, 1); if (t) add("声量おばけ", t, `最大 ${b[t[0]]}`); }
  if (g.mode === "blind" && g.bl) { const t = top(g.bl.hits, 1); if (t) add("触覚の達人", t, `当てた ${g.bl.hits[t[0]]}回`); const f = top(g.bl.fool, 1); if (f) add("気配を消す人", f, `バレへんかった ${g.bl.fool[f[0]]}回`); }
  if (g.mode === "king" && g.kg) { const t = top(g.kg.kings, 2); if (t) add("天下人", t, `王様 ${g.kg.kings[t[0]]}回`); }
  if (g.mode === "whack" && g.wk) { const t = top(g.wk.best, 1); if (t) add("ワニワニ名人", t, `最高 ${g.wk.best[t[0]]}点`); }
  if (g.mode === "deko" && g.dk) { const t = top(g.dk.best, 1); if (t) add("おでこの天才", t, `1回で ${g.dk.best[t[0]]}問正解`); }
  if (g.mode === "doubt" && g.du) { const t = top(g.du.fooled, 1); if (t) add("嘘つき名人", t, `騙した ${g.du.fooled[t[0]]}回`); const s = top(g.du.seen, 2); if (s) add("名探偵", s, `見破った ${g.du.seen[s[0]]}回`); }
  if (g.mode === "quiz" && g.qz) { const t = top(g.qz.wins, 1); if (t) add("クイズ王", t, `正解 ${g.qz.wins[t[0]]}問`); }
  if (g.mode === "face" && g.fc) { const t = top(g.fc.hits, 2); if (t) add("顔芸の天才", t, `伝わった ${g.fc.hits[t[0]]}回`); }
  if (g.mode === "hug" && g.hg) { const ok = S.members.map((_, i) => i).filter((i) => g.hg.best[i] != null); if (ok.length > 1) { const m = Math.min(...ok.map((i) => g.hg.best[i])); add("ハグ職人", ok.filter((i) => g.hg.best[i] === m), `ズレ ${m.toFixed(2)}秒`); } }
  if (g.mode === "tickle" && g.tk) { const t = top(g.tk.safe, 1); if (t) add("鉄壁の我慢", t, `耐えた ${g.tk.safe[t[0]]}回`); }
  if (g.mode === "pocky" && g.pk) { const t = top(g.pk.full, 1); if (t) add("ポッキー完走", t, `最後まで ${g.pk.full[t[0]]}回`); }
  if (g.mode === "hilo" && g.hl) { const t = top(g.hl.hits, 2); if (t) add("読みの達人", t, `当てた ${g.hl.hits[t[0]]}回`); }
  if (g.mode === "stop" && g.sp) { const t = top(g.sp.exact, 1); if (t) add("ピタ止め職人", t, `ピッタリ ${g.sp.exact[t[0]]}回`); }
  if (g.mode === "shake" && g.sk) { const b = g.sk.best.map((v) => v ?? 0); const t = top(b, 1); if (t && S.members.length > 1) add("シェイク王", t, `10秒で ${b[t[0]]}回`); }
  if (g.mode === "wolf") { const w = top(st.wolf, 1); if (w) add("名演技", w, `ウルフで逃げ切り ${st.wolf[w[0]]}回`); }
  if (g.mode === "vote" && st.votes) { const v = top(st.votes, 2); if (v) add("みんなの的", v, `合計 ${st.votes[v[0]]}票`); }
  const d = top(st.dbl, 1); if (d) add("ギャンブラー", d, `ダブルチャンス ${st.dbl[d[0]]}回（成功${st.dwin[d[0]]}）`);
  const hp = st.helper && top(st.helper, 1); if (hp) add("助っ人", hp, `代わりに罰 ${st.helper[hp[0]]}回`);
  const p = top(st.pass, 2); if (p) add("パス魔", p, `パス ${st.pass[p[0]]}回`);
  const nm2 = top(st.notme, 2); if (nm2) add("当てはまらん人生", nm2, `当てはまらん ${st.notme[nm2[0]]}回`);
  // 準戦犯：罰が2番目に多い（戦犯とは別の人）
  const sorted = [...new Set(g.pen)].sort((a, b) => b - a);
  if (sorted.length > 2 && sorted[1] > 0) add("あと一歩で戦犯", S.members.map((_, i) => i).filter((i) => g.pen[i] === sorted[1]), `罰 ${sorted[1]}回`);
  // 罰を1人で半分以上背負った
  const total = g.pen.reduce((a, b) => a + b, 0);
  if (total >= 4) { const big = S.members.map((_, i) => i).filter((i) => g.pen[i] * 2 > total); if (big.length) add("全部背負った人", big, `全体の罰の${Math.round((g.pen[big[0]] / total) * 100)}%`); }
  // 天使に見放された：罰3回以上で天使0回
  const nolucky = S.members.map((_, i) => i).filter((i) => g.pen[i] >= 3 && !st.lucky[i] && g.pen[i] === maxPen);
  if (nolucky.length) add("天使に見放された人", nolucky, `罰 ${maxPen}回・天使 0回`);
  // 罰の理由ごとの称号（何でやられたか）
  let whyN = 0; // 理由ごとの称号は多くても3つまで（いろんな称号が出るように）
  const whyTop = (key, min, title, unit) => { if (whyN >= 3) return; const a = S.members.map((_, i) => st.why[i]?.[key] || 0); const t = top(a, min); if (t && t.length < n) { add(title, t, `${unit} ${a[t[0]]}回`); whyN++; } };
  whyTop("rule", 2, "ルール破りの常習犯", "違反");
  whyTop("bomb", 1, "爆弾処理班（失敗）", "爆発");
  whyTop("skull", 2, "ドクロの申し子", "ドクロ");
  whyTop("ng", 2, "口がすべる人", "NGワード");
  whyTop("hmlaugh", 1, "笑いの沸点ゼロ", "笑った");
  whyTop("double", 1, "ダブルチャンス爆死", "失敗");
  whyTop("stop", 2, "止まられへん人", "止め負け");
  whyTop("reflex", 2, "反応遅め", "負け");
  whyTop("rtap", 2, "爆弾に好かれる人", "爆弾");
  whyTop("yama", 2, "リズム音痴", "詰まった");
  whyTop("nyok", 2, "空気読めへん人", "アウト");
  return out.slice(0, 8);
}
const titleNames = (t) => t.idx.map((i) => S.members[i].name).join("・");
// 案27 全員に賞：戦犯は「今日の戦犯」、ほかは称号から1人1つ。称号がない人にも何か1つ（src/lib/titles.ts の awards と同じ）
// 31 大人数でも同じ称号がかぶらんように：穴うめは12こ、同じ称号は2人まで
const AWARD_FILL = [["場をあたためた人", "最後までおった"], ["ナイスリアクション", "盛り上げ担当"], ["いてくれて助かる人", "ノリの土台"], ["安定の人", "ブレへんかった"], ["ツッコミ担当", "よう見てた"], ["聞き上手", "話を広げた"], ["笑い声MVP", "よう笑ってた"], ["縁の下の力持ち", "場を回した"], ["ムードメーカー", "空気が明るなった"], ["名サポーター", "人の番も盛り上げた"], ["粘り強い人", "最後まで食らいついた"], ["次回の主役候補", "伸びしろしかない"]];
function awards(ts) {
  const pen = S.game.pen, n = pen.length, max = Math.max(...pen);
  const got = Array(n).fill(null), used = new Set(), cnt = {};
  const give = (i, title, desc) => { if (got[i] || (cnt[title] || 0) >= 2) return false; got[i] = { title, desc }; cnt[title] = (cnt[title] || 0) + 1; return true; };
  if (max > 0) pen.forEach((v, i) => { if (v === max) got[i] = { title: "今日の戦犯", desc: `罰 ${v}回` }; });
  ts.forEach((t, k) => t.idx.forEach((i) => { if (give(i, t.title, t.desc)) used.add(k); }));
  let f = 0;
  got.forEach((x, i) => { if (x) return; if (pen[i] === 0 && max > 0 && give(i, "無傷の人", "罰ゼロ")) return; const a = AWARD_FILL[f++ % AWARD_FILL.length]; got[i] = { title: a[0], desc: a[1] }; });
  const order = pen.map((v, i) => i).sort((a, b) => pen[b] - pen[a] || a - b);
  return { list: order.map((i) => ({ i, ...got[i] })), used };
}

// ---------- 画面スリープ防止 ----------
// ゲーム中だけ画面を消さない（対応してないブラウザでは何もしない）
let wakeLock = null;
async function syncWake() {
  const want = isStage(S.screen) && document.visibilityState === "visible";
  try {
    if (want && !wakeLock && navigator.wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    } else if (!want && wakeLock) { const w = wakeLock; wakeLock = null; await w.release(); }
  } catch { wakeLock = null; }
}
document.addEventListener("visibilitychange", () => { syncWake(); });

// ---------- お題の読み上げ ----------
const plain = (html) => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
function speak(text) {
  if (!S.voice || !text) return;
  try {
    const sy = window.speechSynthesis;
    if (!sy) return;
    sy.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ja-JP"; u.rate = 1.05; u.pitch = 1.1;
    const v = sy.getVoices().find((x) => x.lang?.startsWith("ja"));
    if (v) u.voice = v;
    sy.speak(u);
  } catch {}
}
function stopSpeak() { try { window.speechSynthesis?.cancel(); } catch {} }
// 今の札の読み上げ用テキスト（仕掛け人だけが見る爆弾の中身は絶対読まない）
function cardSpeech() {
  const g = S.game;
  if (!g) return "";
  if (g.phase === "bombPeek") return "";
  if (g.phase === "batsu") {
    return g.gacha.map((x) => `${S.members[x.i].name}${x.lucky ? "はセーフ。" : x.n > 1 ? "の罰、2倍。" : "の罰。"}${plain(x.lucky ? x.html : doubledPlain(x.html, x.n))}`).join("。");
  }
  return g.card ? plain(g.card.html) : "";
}

// ---------- NGワード ----------
// 1人ずつスマホを回して「自分以外のNGワード」を覚える。自分のワードは自分だけ知らん。言わされたらアウト
// 地獄度で言葉の言いやすさが変わる（ゆるめ=たまにしか言わん、地獄=絶対言うてまう口ぐせ）。
// 夜・深夜は恋愛・下ネタ寄りのワードも混ざる（下ネタ・タッチNGの人には配らへん）
const NG_LV = { yurume: "たまにしか言わん言葉", futsu: "そこそこ言う言葉", jigoku: "絶対言うてまう口ぐせ" };
function ngPick(exclude, i) {
  const used = new Set(exclude);
  let key = S.level;
  if (S.night && i != null && okForYoru(i) && Math.random() < (S.night === "shinya" ? 0.5 : 0.3)) {
    key = S.night === "shinya" && Math.random() < 0.6 ? "shinya" : "yoru";
  }
  if (S.ryuko && key === S.level && Math.random() < 0.3) { for (let k = 0; k < 10; k++) { const w = draw("ngw_ryuko", DATA.ryuko.list.map((x) => x[0])); if (w && !used.has(w)) return w; } }
  const list = DATA.ngwords.words[key];
  for (let k = 0; k < 50; k++) { const w = draw("ngw_" + key, list); if (w && !used.has(w)) return w; }
  return pick(DATA.ngwords.words[S.level].filter((w) => !used.has(w)));
}
function ngDeal() {
  const ng = S.game.ng;
  ng.words = [];
  S.members.forEach((_, i) => ng.words.push(ngPick(ng.words, i)));
  ng.dealing = true; ng.viewer = 0; ng.phase = "hand";
  ng.left = ng.minutes * 60000;
}
// プレイ中だけ時計が進む（見直し・アウト処理の間は止める）
function ngPlay() {
  const ng = S.game.ng;
  ng.phase = "play";
  ng.endAt = ng.minutes ? Date.now() + ng.left : 0;
}
function ngPause() {
  const ng = S.game.ng;
  if (ng.phase === "play" && ng.endAt) ng.left = Math.max(0, ng.endAt - Date.now());
  ng.endAt = 0;
}
function ngOut(i) {
  const g = S.game, ng = g.ng;
  ng.out = i;
  ng.res = drawBatsu(i);
  if (ng.res.lucky && !ng.res.practice) g.st.lucky[i]++;
  else { g.pen[i]++; g.st.why[i].ng = (g.st.why[i].ng || 0) + 1; }
  g.turn++;
  ng.phase = "out";
}
// 残り10秒：画面のフチが赤く脈打って、1秒ごとにカチッ
let hurrySec = -1;
function hurryFx(left) {
  if (left > 10000 || left <= 0) { hurryOff(); return; }
  document.body.classList.add("hurry10");
  const sec = Math.ceil(left / 1000);
  if (sec !== hurrySec) { hurrySec = sec; play(sec <= 5 ? "heart" : "hurry"); vib(sec <= 5 ? 30 : 8); } // ラスト5秒は心臓の音
}
function hurryOff() { hurrySec = -1; document.body.classList.remove("hurry10"); document.getElementById("card")?.classList.remove("last10"); }
// 案46 残り10秒：数字は秒だけにして赤く大きく・札のふちも赤く（NGワード・ワードウルフ・おでこ当て・ワニワニなど時計のあるゲーム共通）
function last10(el, left, fmt) {
  const on = left > 0 && left <= 10000;
  document.getElementById("card")?.classList.toggle("last10", on);
  if (!el) return;
  el.classList.toggle("last10", on);
  el.textContent = on ? Math.ceil(left / 1000) : fmt ? fmt(left) : Math.ceil(left / 1000);
}
const fmtTime = (ms) => { const t = Math.ceil(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
setInterval(() => {
  const g = S.game;
  if (clockPausedAt) return;
  if (S.screen !== "ngword" || !g?.ng || g.ng.phase !== "play" || !g.ng.endAt) { if (!modeTimer && document.body.classList.contains("hurry10")) hurryOff(); return; }
  const left = g.ng.endAt - Date.now();
  hurryFx(left);
  const el = document.getElementById("ngTimer");
  if (left <= 0) { g.ng.left = 0; g.ng.endAt = 0; g.ng.phase = "over"; render(true); return; }
  if (el) { last10(el, left, fmtTime); el.classList.toggle("hurry", left < 30000); }
}, 250);

// ---------- ぶっちゃけ投票 ----------
// 「この中で一番○○なのは？」に全員がこっそり投票。一番票を集めた人が罰
// 2人版「どっちが？」：「この中で一番○○なのは？」→「どっちが○○？」。2人やと答えにくい質問は外す
const VT_DUO_NG = /恋人にしたい|一緒に旅行したくない/;
const vtDuo = (t) => t.replace("この中で一番", "どっちが").replace(/(な|)のは？$/, "？");
function startVoteRound() {
  const g = S.game, vt = g.vt, n = S.members.length;
  vt.round++;
  const okIdx = S.members.map((_, i) => i).filter(okForYoru);
  let key = S.level;
  if (S.night && okIdx.length >= (n === 2 ? 2 : 3) && Math.random() < (S.night === "shinya" ? 0.75 : 0.35)) {
    key = S.night === "shinya" && (S.level === "jigoku" || Math.random() < 0.6) ? "shinya" : "yoru";
  }
  vt.night = key === "yoru" || key === "shinya" ? key : false;
  vt.duo = n === 2; // 2人版「どっちが？」：自分も選べる。2人が同じ人を選んだら罰、割れたらセーフ
  const q = vt.duo ? deckPop("vote2_" + key, DATA.vote[key].filter((x) => !VT_DUO_NG.test(textOf(x)) && contentOk(x))) : draw("vote_" + key, DATA.vote[key]);
  vt.q = vt.duo ? vtDuo(textOf(q)) : textOf(q);
  vt.good = typeof q === "object" && !!q.good; // 褒める系は票が一番少ない人、イジる系は一番多い人が罰
  // 夜の質問は下ネタ・タッチNGの人を候補から外す
  vt.cands = S.members.map((_, i) => i).filter((i) => !vt.night || okForYoru(i));
  vt.votes = Array(n).fill(null);
  const s0 = (vt.round - 1) % n;
  vt.order = S.members.map((_, k) => (s0 + k) % n);
  vt.k = 0; vt.phase = "q";
  vt.runoff = false; vt.tie = false; vt.lot = null; // 改善05 決選投票
  g.phase = "play"; g.gacha = [];
}
// 改善05 同票の人だけで、もう1回だけ投票（また同票ならくじで1人）
function voteRunoff() {
  const vt = S.game.vt;
  vt.runoff = true; vt.tie = false;
  vt.cands = vt.top.slice();
  vt.votes = Array(S.members.length).fill(null);
  vt.k = 0; vt.phase = "hand";
}
function voteCounts() {
  const vt = S.game.vt, c = Array(S.members.length).fill(0);
  vt.votes.forEach((t) => { if (t != null) c[t]++; });
  return c;
}
// 案52 開票は1票ずつ：名前の札が1枚ずつめくれて、下に途中の票数。最後の1票で決定（タップで飛ばせる）
function voteCountStart() {
  const vt = S.game.vt;
  const list = shuffle(vt.votes.filter((x) => x != null));
  vt.cnt = { list, k: 0 };
  vt.phase = "count";
  if (S.sound) try { SFX.drumroll(0.6); } catch {}
  render(true);
  const step = () => {
    const g = S.game;
    if (!g || g.vt !== vt || vt.phase !== "count") return;
    if (clockPausedAt) { vt.cnt.t = setTimeout(step, 300); return; }
    vt.cnt.k++;
    play(vt.cnt.k === list.length ? "jan" : "flip"); vib(vt.cnt.k === list.length ? 40 : 10);
    render(true);
    vt.cnt.t = setTimeout(vt.cnt.k >= list.length ? voteCountEnd : step, vt.cnt.k >= list.length ? 1300 : (list.length > 6 ? 650 : 900));
  };
  vt.cnt.t = setTimeout(step, 700);
}
function voteCountEnd() {
  const vt = S.game?.vt;
  if (!vt || vt.phase !== "count") return;
  clearTimeout(vt.cnt?.t);
  voteReveal();
  render(true);
}
function voteReveal() {
  const g = S.game, c = voteCounts();
  const vt = g.vt, cv = vt.cands.map((i) => c[i]);
  if (!vt.runoff) { c.forEach((v, i) => (g.st.votes[i] += v)); g.turn++; } // 決選投票の票は数えへん
  if (vt.duo) { // 2人：同じ人を選んだら罰（褒める系は選ばれへんかった方）、割れたらセーフ
    const [a, b] = vt.votes;
    vt.top = a === b ? [vt.good ? 1 - a : a] : [];
    g.vt.phase = "reveal"; return;
  }
  const goal = vt.good ? Math.min(...cv) : Math.max(...cv);
  vt.top = vt.cands.filter((i) => c[i] === goal);
  if (vt.top.length >= 2 && !vt.runoff) vt.tie = true; // 同票 → 決選投票へ
  else if (vt.top.length >= 2) { vt.lot = vt.top.slice(); vt.top = [vt.lot[rnd(vt.lot.length)]]; } // また同票 → くじで1人
  if (vt.top.length === 1 && !vt.night) { const mx = Math.max(...cv); const most = vt.cands.filter((i) => c[i] === mx); if (most.length === 1) tenAdd({ t: "vote", key: vt.q, q: plainOf(vt.q).replace(/^この中で/, "").replace(/[？?]$/, ""), who: most[0], good: !!vt.good }); } // 天丼：一番票が多かった人
  g.vt.phase = "reveal";
}

// 文字列やないお題（ワードウルフの組・ピッタリ予想）用の山札
function deckPop(key, list) {
  if (!decks[key] || !decks[key].length) decks[key] = shuffle(list);
  return decks[key].pop();
}

// ---------- ワードウルフ ----------
// 全員にお題。ウルフだけちょっと違うお題で、自分がどっちかはわからへん。話して投票（「ウルフはおらん」も選べる）。
// ・ウルフがおる回：一番票が多いのがウルフの誰かなら市民の勝ち（ただしウルフが市民のお題を当てたら逆転）。
//   市民・同票・「おらん」が一番なら、ウルフの勝ちで市民全員の負け
// ・全員市民の回（4人以上、たまに）：「おらん」に入れへんかった人（誰かを疑った人）の負け
const WF_MIN = [2, 3, 5];
const WF_NONE = -1; // 投票の「ウルフはおらん」
const wfAuto = (n) => (n >= 10 ? 3 : n >= 7 ? 2 : 1);
const wfMax = (n) => Math.max(1, Math.min(3, Math.floor((n - 1) / 2))); // ウルフは半分未満
const wfCount = (wf, n) => Math.min(wfMax(n), wf.count || wfAuto(n));
const wfPeaceOk = (wf, n) => wf.peace && n >= 4;
function wfRound() {
  const g = S.game, wf = g.wf, n = S.members.length;
  wf.round++;
  let key = S.level;
  if (S.night && !S.members.some((m) => m.ng) && Math.random() < (S.night === "shinya" ? 0.5 : 0.3)) key = S.night === "shinya" && Math.random() < 0.6 ? "shinya" : "yoru";
  wf.night = key === "yoru" || key === "shinya" ? key : false;
  const pair = deckPop("wolf_" + key, DATA.wolf[key]);
  const sw = Math.random() < 0.5;
  wf.maj = sw ? pair[1] : pair[0];
  wf.min = sw ? pair[0] : pair[1];
  // 全員市民の回は6回に1回くらい
  wf.allCit = wfPeaceOk(wf, n) && Math.random() < 1 / 6;
  wf.wolves = wf.allCit ? [] : shuffle(S.members.map((_, i) => i)).slice(0, wfCount(wf, n)).sort((x, y) => x - y);
  const s0 = (wf.round - 1) % n;
  wf.order = S.members.map((_, k) => (s0 + k) % n);
  wf.viewer = wf.order[0]; wf.dealt = 0; wf.dealing = true;
  wf.votes = Array(n).fill(null); wf.k = 0;
  wf.timeUp = false; wf.endAt = 0; wf.top = []; wf.caught = false; wf.guessed = null;
  wf.phase = "hand";
  g.phase = "play"; g.gacha = []; g.doer = -1;
}
const isWolf = (i) => S.game.wf.wolves.includes(i);
const wfWord = (i) => (isWolf(i) ? S.game.wf.min : S.game.wf.maj);
function wfTalk() {
  const wf = S.game.wf;
  wf.phase = "talk"; wf.dealing = false;
  if (wf.endAt || wf.timeUp) return; // 見直しから戻った時はタイマーそのまま
  wf.endAt = startTimer(wf.minutes * 60, () => { wf.timeUp = true; wf.endAt = 0; if (S.game?.wf === wf) render(); }, fmtTime);
}
function wfReveal() {
  const g = S.game, wf = g.wf, n = S.members.length;
  stopTimer(); wf.endAt = 0;
  const c = Array(n).fill(0);
  let none = 0;
  wf.votes.forEach((t) => { if (t === WF_NONE) none++; else if (t != null) c[t]++; });
  wf.counts = c; wf.none = none;
  const max = Math.max(...c, none);
  wf.top = c.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0);
  if (none === max) wf.top.push(WF_NONE);
  wf.caught = !wf.allCit && wf.top.length === 1 && isWolf(wf.top[0]);
  g.turn++;
  wf.phase = "reveal";
}
// 負けた人：全員市民 → 誰かを疑った人。バレて逆転できず → ウルフ。逃げ切り・逆転 → 市民全員
function wfLosers() {
  const wf = S.game.wf;
  if (wf.allCit) return S.members.map((_, i) => i).filter((i) => wf.votes[i] !== WF_NONE);
  if (wf.caught && !wf.guessed) return [...wf.wolves];
  return S.members.map((_, i) => i).filter((i) => !isWolf(i));
}
const wolfNames = () => S.game.wf.wolves.map((i) => esc(S.members[i].name)).join("・");

// 市民全員の罰：全員で同じ罰を1つ（人によって中身が変わるもの・「次の自分の番まで」系は外す）
function wfGroupBatsu() {
  if (pracTake()) return { lucky: true, practice: true, html: PRAC_TEXT };
  if (Math.random() < CHANCE.lucky) return { lucky: true, html: esc(draw("lucky_group", DATA.batsu.lucky.filter((t) => !/\{[PXY]\}/.test(t))) || "セーフ！") };
  const pool = DATA.batsu.bad.filter((t) => !/\{[PXY]\}/.test(t) && !PERSONAL.test(t));
  return { lucky: false, html: esc(draw("batsu_group", pool) || "全員で変顔して写真を撮る") };
}

// ---------- 傾けたらアウト ----------
// 画面を上にしてスマホを手のひらに乗せる。スタートした瞬間の向きを0°にして、10秒キープ。
// 地獄度の角度（ゆるめ5°・普通3°・地獄1°）を超えたらアウトで罰。周りは触らへんかったら邪魔してOK
const TILT_SEC = 10;
const TILT_LIMIT = { yurume: 5, futsu: 3, jigoku: 1 };
const tiltLimit = () => TILT_LIMIT[S.level] || 4;
const tiltSensor = { beta: null, gamma: null, at: 0, on: false, perm: "unknown" }; // perm: unknown / granted / denied / none
const tiltVec = (b, g) => { const B = (b * Math.PI) / 180, G = (g * Math.PI) / 180; return [Math.cos(B) * Math.sin(G), -Math.sin(B), Math.cos(B) * Math.cos(G)]; };
const tiltAngle = (v, w) => (Math.acos(Math.max(-1, Math.min(1, v[0] * w[0] + v[1] * w[1] + v[2] * w[2]))) * 180) / Math.PI;
function tiltListen() {
  if (tiltSensor.on || typeof window.DeviceOrientationEvent === "undefined") return;
  tiltSensor.on = true;
  window.addEventListener("deviceorientation", (e) => {
    if (e.beta == null || e.gamma == null) return;
    tiltSensor.beta = e.beta; tiltSensor.gamma = e.gamma; tiltSensor.at = Date.now();
    tiltTick(); dkTick(); faceTick();
  });
}
// iPhone は押したタイミングで許可を取る必要がある
async function tiltAsk() {
  if (typeof window.DeviceOrientationEvent === "undefined") { tiltSensor.perm = "none"; return; }
  try {
    if (typeof DeviceOrientationEvent.requestPermission === "function") {
      const r = await DeviceOrientationEvent.requestPermission();
      tiltSensor.perm = r === "granted" ? "granted" : "denied";
    } else tiltSensor.perm = "granted";
  } catch { tiltSensor.perm = "denied"; }
  if (tiltSensor.perm === "granted") tiltListen();
}
const tiltLive = () => tiltSensor.at && Date.now() - tiltSensor.at < 1500; // センサーの値が来てるか
// 深夜モードだけ：2人で手を合わせて、その上にスマホを乗せる。どっちが傾けても2人ともアウト（下ネタ・タッチNGの人は入らへん）
const tiltPairOk = () => S.night === "shinya" && !S.noTouch && S.members.filter((m) => !m.ng).length >= 2;
const tiltPool = () => { const tl = S.game.tl; return tl.pair ? S.members.map((_, i) => i).filter(okForYoru) : S.members.map((_, i) => i); };
const tiltDuo = (tl) => (tl.mate != null ? [tl.who, tl.mate] : [tl.who]);
const tiltNames = (tl) => tiltDuo(tl).map(mName).join("と");
function tiltBegin() {
  const tl = S.game.tl, pool = tiltPool();
  if (tl.pair && !tiltPairOk()) tl.pair = false;
  tl.who = pool[tl.k % pool.length];
  // 相方はランダム（前回と同じ組はなるべく避ける）
  // 性別が登録してあったら、なるべく異性と組む（未設定の人は誰とでも）
  if (tl.pair) { const prev = tl.mate; const c = sexPrefer(tl.who, pool.filter((i) => i !== tl.who)); const c2 = c.filter((i) => i !== prev); const list = c2.length ? c2 : c; tl.mate = list[rnd(list.length)]; } else tl.mate = null;
  tiltHeat(0);
  S.game.doer = tl.who;
  tl.phase = "hand"; tl.angle = 0; tl.peak = 0; tl.outAt = 0; tl.manual = false;
}
// 3・2・1のカウントダウン（タイマーでいきなり始まるモード共通。画面は views.js の countCard）。st.n を減らして描き直し、0で go
function count3(st, go, ms) {
  st.phase = "count"; st.n = 3;
  const step = () => {
    if (!Object.values(S.game || {}).includes(st) || st.phase !== "count") return;
    if (clockPausedAt) { setTimeout(step, ms); return; } // 34 メニュー・結果シートを開いてる間は3・2・1も止める
    st.n--;
    if (st.n <= 0) { go(); return; }
    play("heart"); render(); setTimeout(step, ms);
  };
  play("heart"); setTimeout(step, ms); // 3・2・1は心臓の音でドクン
}
// 次の人へ。1周が終わった時：誰もアウトじゃなかったら2周目、そうじゃなかったら次の回戦
function tiltAdvance() {
  const tl = S.game.tl, n = tiltPool().length;
  tl.k++;
  if (tl.k % n === 0) {
    if (tl.pass === 0 && !tl.missed && !tl.manual) tl.pass = 1;
    else { tl.pass = 0; tl.missed = false; tl.round++; tl.sc = S.members.map(() => []); }
  }
  tiltBegin();
}
// 2周とも誰も超えへんかった：2回の平均が一番アウトに近い人（組）が罰
function tiltAvg(tl) {
  const rows = tiltPool().map((i) => { const a = tl.sc[i] || []; return { i, a, avg: a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0 }; });
  rows.sort((x, y) => y.avg - x.avg);
  const top = rows[0].avg;
  tl.losers = rows.filter((r) => top - r.avg < 0.05).map((r) => r.i);
  return rows;
}
function tiltCount() { count3(S.game.tl, tiltGo, 800); }
function tiltGo() {
  const tl = S.game.tl;
  tl.manual = !tiltLive();
  tl.base = tl.manual ? null : tiltVec(tiltSensor.beta, tiltSensor.gamma);
  tl.phase = "play"; tl.angle = 0; tl.peak = 0; tl.startAt = Date.now();
  play("coin");
  const sec0 = tl.practice ? 5 : TILT_SEC; // 練習は5秒（罰なし）
  tl.endAt = Date.now() + sec0 * 1000; tl.sec = sec0;
  render(true);
  tiltClock(tl);
}
// 残り秒数：1秒ごとにドクンと跳ねて、目盛りが1個ずつ消える。ラスト3秒は赤
function tiltClock(tl) { secClock(tl, () => S.game?.tl === tl, tiltSafe); }
// 10秒の大きい時計（傾けたらアウト・全力シェイク共通）。st.endAt まで数えて onEnd
function secClock(tl, alive, onEnd) {
  stopTimer();
  const paint = () => {
    if (!alive() || tl.phase !== "play") { stopTimer(); return; }
    const left = tl.endAt - Date.now();
    const clock0 = document.getElementById("tlClock");
    if (left <= 0) { if (clock0) { clock0.querySelector("#tlSec").textContent = 0; clock0.querySelector("#tlFrac").textContent = ""; } stopTimer(); onEnd(); return; }
    const sec = Math.ceil(left / 1000), clock = clock0;
    if (!clock) return;
    const s = Math.floor(left / 1000), f = Math.floor((left % 1000) / 100);
    clock.querySelector("#tlSec").textContent = s;
    clock.querySelector("#tlFrac").textContent = s === 0 && f === 0 ? "" : "." + f; // 最後は「0.0」やなくて「0」
    clock.style.setProperty("--f", ((left % 1000) / 1000).toFixed(3));
    clock.querySelectorAll(".tl-pip").forEach((p, i) => { p.classList.toggle("on", i < sec - 1); p.classList.toggle("now", i === sec - 1); });
    if (sec !== tl.sec) {
      tl.sec = sec;
      clock.classList.toggle("hurry", sec <= 3);
      clock.classList.remove("beat"); void clock.offsetWidth; clock.classList.add("beat");
      play(sec <= 3 ? "heart" : "tick");
    }
  };
  paint();
  modeTimer = setInterval(paint, 50);
}
// 角度が来るたび：表示を更新して、超えたらアウト
function tiltTick() {
  const tl = S.game?.tl;
  if (!tl || tl.phase !== "play" || !tl.base || S.screen !== "tilt") return;
  const a = tiltAngle(tl.base, tiltVec(tiltSensor.beta, tiltSensor.gamma));
  tl.angle = a; if (a > tl.peak) tl.peak = a;
  if (a > tiltLimit()) { tiltOut(); return; }
  if (!tl.raf) tl.raf = requestAnimationFrame(() => { tl.raf = 0; tiltPaint(); });
}
// 限界に近づくほど画面のフチを赤く・太く（0〜1）。0.8を超えたら画面がブルブル
let tiltHeatNow = -1;
function tiltHeat(r) {
  r = Math.max(0, Math.min(1, r));
  if (Math.abs(r - tiltHeatNow) < 0.01 && r !== 0 && r !== 1) return;
  tiltHeatNow = r;
  const b = document.body;
  b.style.setProperty("--tr", r.toFixed(3));
  b.classList.toggle("tl-hot", r > 0);
  b.classList.toggle("tl-edge", r >= 0.8 && r < 1);
}
function tiltPaint() {
  const tl = S.game?.tl; if (!tl) return;
  if (tl.phase === "play" && !tl.manual) tiltHeat(tl.angle / tiltLimit());
  const el = document.getElementById("tiltDeg"); if (el) el.textContent = tl.angle.toFixed(1);
  const dot = document.getElementById("tiltDot");
  if (dot && tl.base) {
    const lim = tiltLimit(), v = tiltVec(tiltSensor.beta, tiltSensor.gamma);
    // 0°からのずれを左右・前後に分けて、限界の角度でちょうど円のフチに来るように
    const dx = Math.asin(Math.max(-1, Math.min(1, v[0] - tl.base[0]))) * 180 / Math.PI, dy = Math.asin(Math.max(-1, Math.min(1, v[1] - tl.base[1]))) * 180 / Math.PI;
    dot.style.transform = `translate(${Math.max(-1.2, Math.min(1.2, dx / lim)) * 50}%, ${Math.max(-1.2, Math.min(1.2, -dy / lim)) * 50}%)`;
    // 限界まで残り1°でオレンジ、0.5°で赤（地獄の1°は半分ずつ：0.5°・0.25°）
    const rem = lim - tl.angle, o = Math.min(1, lim / 2), r = Math.min(0.5, lim / 4);
    dot.classList.toggle("warn", rem <= o && rem > r);
    dot.classList.toggle("crit", rem <= r);
  }
}
// 練習が終わった：数えへんで準備の画面に戻る
function tiltPracticeEnd(out) {
  const tl = S.game.tl;
  stopTimer(); tiltHeat(0); tl.practice = false; tl.phase = "hand"; tl.angle = 0; tl.peak = 0;
  play(out ? "pop" : "coin"); toast(out ? "練習はここまで。これくらいで傾いたらアウトやで" : "ええ感じ！ほな本番いこか");
  render(true);
}
function tiltOut() {
  const g = S.game, tl = g.tl;
  if (tl.practice) { tiltPracticeEnd(true); return; }
  stopTimer();
  tiltHeat(1);
  tl.phase = "judge"; tl.outAt = Date.now(); tl.missed = true;
  tiltDuo(tl).forEach((i) => { tl.tries[i]++; tl.outs[i]++; if (!tl.manual) tl.max[i] = Math.max(tl.max[i] ?? 0, tl.peak); });
  g.turn++;
  // ちょっとためてから判定を出す
  tl.phase = "out"; play("boom"); vib([120, 60, 200]);
  render(true);
}
function tiltSafe() {
  const g = S.game, tl = g.tl;
  if (tl.practice) { tiltPracticeEnd(false); return; }
  stopTimer();
  tiltHeat(0);
  tl.phase = "judge";
  tiltDuo(tl).forEach((i) => { tl.tries[i]++; if (!tl.manual) { tl.max[i] = Math.max(tl.max[i] ?? 0, tl.peak); tl.sc[i].push(tl.peak); } });
  g.turn++;
  tl.phase = "safe"; play("fanfare");
  render(true);
}

// ---------- 全力シェイク ----------
// 1人ずつ10秒間スマホを振って、振った回数を数える。全員振ったら一番少ない人が罰（地獄は2倍）
// 縦・横・前後どの向きでもOK。強い加速度の向きが切り返すのを見て、1往復（振り下ろして戻す）で1回。
// 激しく振ると加速度が下がりきらへんので、強さが落ちるのを待たんと向きで数える。センサーが無いスマホは画面の連打
const SK_SEC = 10;
const SK_HI = 10; // m/s²（重力ぬき）。これより強い揺れだけ数える
const SK_GAP = 70; // ms。これより短い間隔は同じ1回
const skSensor = { at: 0, on: false, perm: "unknown", g: null };
function skListen() {
  if (skSensor.on || typeof window.DeviceMotionEvent === "undefined") return;
  skSensor.on = true;
  window.addEventListener("devicemotion", (e) => {
    let a = e.acceleration, x, y, z;
    if (a && a.x != null) { x = a.x; y = a.y; z = a.z; }
    else {
      const G = e.accelerationIncludingGravity; if (!G || G.x == null) return;
      // 重力をゆっくり追いかけて引く
      const g = skSensor.g || (skSensor.g = [G.x, G.y, G.z]);
      for (let k = 0; k < 3; k++) g[k] += ([G.x, G.y, G.z][k] - g[k]) * 0.1;
      x = G.x - g[0]; y = G.y - g[1]; z = G.z - g[2];
    }
    skSensor.at = Date.now();
    skTick(x, y, z); spinTick(x, y, z); ccTick(x, y, z);
  });
}
async function skAsk() {
  if (typeof window.DeviceMotionEvent === "undefined") { skSensor.perm = "none"; return; }
  try {
    if (typeof DeviceMotionEvent.requestPermission === "function") {
      const r = await DeviceMotionEvent.requestPermission();
      skSensor.perm = r === "granted" ? "granted" : "denied";
    } else skSensor.perm = "granted";
  } catch { skSensor.perm = "denied"; }
  if (skSensor.perm === "granted") skListen();
}
const skLive = () => skSensor.at && Date.now() - skSensor.at < 1500;
// 今回の順番（毎回スタートの人をずらす）
const skWho = (sk) => (sk.k + sk.round - 1) % S.members.length;
function skBegin() {
  const sk = S.game.sk;
  sk.who = skWho(sk);
  S.game.doer = sk.who;
  sk.phase = "hand"; sk.cur = 0; sk.dir = null; sk.mag = 0; sk.manual = false;
}
function skCount() { count3(S.game.sk, skGo, 800); }
function skGo() {
  const sk = S.game.sk;
  sk.manual = !skLive();
  sk.phase = "play"; sk.cur = 0; sk.dir = null; sk.flip = 0; sk.last = 0;
  sk.endAt = Date.now() + SK_SEC * 1000; sk.sec = SK_SEC;
  play("coin");
  render(true);
  secClock(sk, () => S.game?.sk === sk, skDone);
}
function skTick(x, y, z) {
  const sk = S.game?.sk;
  if (!sk || sk.phase !== "play" || sk.manual || S.screen !== "shake") return;
  const mag = Math.hypot(x, y, z);
  sk.mag = mag;
  if (mag > SK_HI && Date.now() - sk.last > SK_GAP) {
    const u = [x / mag, y / mag, z / mag], d = sk.dir;
    // 最初の1回か、前に数えた向きと逆向き（切り返し）なら1回
    if (!d) sk.dir = u;
    else if (u[0] * d[0] + u[1] * d[1] + u[2] * d[2] < -0.3) {
      // 切り返しは1往復で2回来るので、1回おきに数える
      sk.dir = u; sk.flip = (sk.flip || 0) + 1; sk.last = Date.now();
      if (sk.flip % 2 === 1) skHit();
    }
  }
  if (!sk.raf) sk.raf = requestAnimationFrame(() => { sk.raf = 0; skPaint(); });
}
function skHit() {
  const sk = S.game.sk;
  sk.cur++; sk.last = Date.now();
  const el = document.getElementById("skCnt");
  if (el) { el.textContent = sk.cur; el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop"); }
  const ph = document.getElementById("skPhone");
  if (ph) ph.style.setProperty("--r", (sk.cur % 2 ? 1 : -1) * 16 + "deg");
}
function skPaint() {
  const sk = S.game?.sk; if (!sk) return;
  const m = document.getElementById("skMeter");
  if (m) m.style.setProperty("--m", Math.min(1, sk.mag / 40).toFixed(3));
}
function skDone() {
  const g = S.game, sk = g.sk;
  stopTimer();
  sk.cnt[sk.who] = sk.cur;
  if (sk.cur > (sk.best[sk.who] ?? -1)) sk.best[sk.who] = sk.cur;
  if (sk.manual) sk.tapped[sk.who] = true;
  g.turn++;
  play("timeup"); vib([250, 120, 250]); // タイムアップの「ブブッ」（Androidだけ。iPhoneのブラウザはバイブ不可）
  if (sk.k + 1 >= S.members.length) {
    // 全員振った：ドラムロールでためてから順位発表
    const min = Math.min(...sk.cnt);
    sk.losers = S.members.map((_, i) => i).filter((i) => sk.cnt[i] === min);
    sk.phase = "tally";
    hold("結果は…", 1800, () => { sk.phase = "rank"; g.doer = -1; });
    return;
  }
  sk.phase = "done";
  render(true);
}
function skRound() {
  const sk = S.game.sk;
  sk.round++; sk.k = 0; sk.cnt = Array(S.members.length).fill(null); sk.losers = [];
  skBegin();
}

// ---------- ピタッとストップ ----------
// 数字が減っていく（or 増えていく）のを、0（or 目標の秒数）ちょうどで止める。行き過ぎたらオーバーでアウト。
// ゆるめ＝ふつうの速さ／普通＝最初に見せた倍率（×0.5・×1.5・×2）でずっと進む／地獄＝×3も出て、数字が消えたり邪魔が入ったり（数字は折らへん・バッジは重ねへん）
// 全員1回ずつ止めたら答え合わせ：オーバーした人が罰。誰もオーバーしてへんかったら一番遠い人が罰。ピッタリが出たら罰2倍
const SP_RATES = [0.5, 1.5, 2];
const SP_RATES_J = [0.5, 1.5, 2, 3]; // 地獄は×3も出る
const SP_OVER = 1.5; // これだけ行き過ぎたら勝手に止まる
const spLen = (sp) => sp.target; // 動く秒数（表示上）
function spRound() {
  const sp = S.game.sp;
  sp.round++; sp.k = 0; sp.res = Array(S.members.length).fill(null); sp.losers = []; sp.exactAny = false;
  spBegin();
}
const spWho = (sp) => (sp.k + sp.round - 1) % S.members.length;
function spBegin() {
  const sp = S.game.sp;
  sp.who = spWho(sp); S.game.doer = sp.who;
  // 普通・地獄はこの番の倍率を先に決めて見せる。止めるまでずっとこの倍率（体内時計はふつうの速さ）
  { const L = S.level === "jigoku" ? SP_RATES_J : SP_RATES; sp.rate = S.level === "yurume" || sp.dir === "blind" ? 1 : L[rnd(L.length)]; }
  // 目標の秒数は1人ずつ。実際にかかる時間が10秒を超えんように（×0.5の時は3〜5、それ以外は6〜10）
  sp.target = sp.rate < 1 ? 3 + rnd(3) : 6 + rnd(5);
  sp.phase = "hand";
}
function spCount() { count3(S.game.sp, spGo, 700); }
// 表示上の経過（0→target）。dir=down なら target-経過 を見せる
function spGo() {
  const sp = S.game.sp, now = performance.now();
  sp.phase = "play"; sp.el = 0; sp.t0 = now; sp.prev = now;
  sp.hideUntil = 0; sp.nextHide = now + 1400 + Math.random() * 1500;
  sp.jamUntil = 0; sp.jamVal = 0; sp.nextJam = now + 1100 + Math.random() * 1600;
  play("coin");
  render(true);
  cancelAnimationFrame(sp.raf);
  const loop = (t) => {
    if (S.game?.sp !== sp || sp.phase !== "play") return;
    const dt = (t - sp.prev) / 1000; sp.prev = t;
    sp.el += dt * sp.rate;
    if (S.level === "jigoku" && sp.dir !== "blind") {
      // 地獄：数字が消える
      if (t > sp.nextHide && sp.hideUntil < t) { sp.hideUntil = t + 600 + Math.random() * 900; sp.nextHide = sp.hideUntil + 900 + Math.random() * 1500; }
      // 邪魔：ウソの数字がチラッと出る・画面がブレる
      if (t > sp.nextJam && sp.jamUntil < t) { sp.jamUntil = t + 220 + Math.random() * 200; sp.jamVal = Math.random() * sp.target; sp.jamKind = rnd(2); sp.nextJam = sp.jamUntil + 700 + Math.random() * 1400; if (sp.jamKind === 1) play("tick"); }
    }
    if (sp.el - spLen(sp) > SP_OVER) { spStop(true); return; }
    spPaint(t);
    sp.raf = requestAnimationFrame(loop);
  };
  sp.raf = requestAnimationFrame(loop);
}
const spFmt = (v) => { const r = Math.round(v * 100) / 100; return (r < 0 ? "-" : "") + Math.abs(r).toFixed(2); }; // -0.00 にならんように
// カウントダウンは 0 ちょうどなら「0.00」やなくて「0」で終わる
const spNum = (sp, v) => (sp.dir === "down" && Math.round(v * 100) === 0 ? "0" : spFmt(v));
function spShown(sp, el) { return sp.dir === "down" ? sp.target - el : el; }
// 体内時計：最初だけ数字が見えて、あとは頭の中で数える（ゆるめ3秒・普通1秒・地獄0秒）
const SP_PEEK = { yurume: 3, futsu: 1, jigoku: 0 };
function spPaint(t) {
  const sp = S.game.sp, num = document.getElementById("spNum"), box = document.getElementById("spBox");
  if (!num || !box) return;
  const hide = t < sp.hideUntil || (sp.dir === "blind" && sp.el >= (SP_PEEK[S.level] ?? 1)), jam = t < sp.jamUntil; // 地獄は数字が消える・ウソの数字が出る。体内時計は最初の数秒のあと隠す
  num.textContent = hide ? "??.??" : jam && sp.jamKind === 0 ? spNum(sp, spShown(sp, sp.jamVal)) : spNum(sp, spShown(sp, sp.el));
  box.classList.toggle("hide", hide);
  box.classList.toggle("jam", jam);
  box.classList.toggle("over", !hide && sp.el > spLen(sp));
}
function spStop(auto = false) {
  const g = S.game, sp = g.sp;
  if (sp.phase !== "play") return;
  cancelAnimationFrame(sp.raf);
  sp.el += (performance.now() - sp.prev) / 1000 * sp.rate;
  const diff = Math.round((spLen(sp) - sp.el) * 100) / 100; // ＋なら手前、−ならオーバー
  const over = diff < 0, exact = diff === 0;
  sp.res[sp.who] = { v: spShown(sp, sp.el), diff, over, exact };
  if (exact) { sp.exactAny = true; sp.exact[sp.who]++; }
  if (!over && (sp.best[sp.who] == null || diff < sp.best[sp.who])) sp.best[sp.who] = diff;
  g.turn++;
  // まず止めた秒数だけ見せて、ボタンで答え合わせ
  play("pop");
  sp.phase = "check";
  sp.after = sp.k + 1 >= S.members.length ? "rank" : "done";
  if (sp.after === "rank") {
    const r = sp.res, idx = S.members.map((_, i) => i);
    const overs = idx.filter((i) => r[i].over);
    if (overs.length) sp.losers = overs;
    else { const far = Math.max(...idx.map((i) => r[i].diff)); sp.losers = far > 0 ? idx.filter((i) => r[i].diff === far) : []; }
  }
  render(true);
}

// 止めた秒数を見たあと：結果を出す
function spReveal() {
  const sp = S.game.sp, r = sp.res[sp.who];
  // ちょっとためてから判定。最後の人はそのまま順位発表まで
  const go = () => {
    if (r.over) { play("boom"); vib([120, 60, 200]); }
    else if (sp.after !== "rank") play(r.exact ? "fanfare" : "coin");
    sp.phase = sp.after;
    if (sp.phase === "rank") S.game.doer = -1;
  };
  // 1人ずつの判定はすぐ。最後の人のあとの順位発表だけためる
  if (sp.after === "rank") hold("結果は…", 1800, go);
  else { go(); render(true); }
}

// ---------- ロシアンタップ ----------
// パネルを順番に1枚ずつめくる。1枚だけ爆弾で、めくった人が罰（地獄度でパネルの数が減る）
const RT_TILES = { yurume: 20, futsu: 12, jigoku: 8 };
function rtRound() {
  const g = S.game, rt = g.rt;
  rt.round++; rt.tiles = RT_TILES[S.level] || 12; rt.bomb = rnd(rt.tiles); rt.open = []; rt.loser = null;
  rt.who = (rt.round - 1) % S.members.length; g.doer = rt.who; rt.phase = "play";
  rt.gamble = S.gamble; rt.passes = Array(S.members.length).fill(1); rt.recv = -1; rt.passedBy = -1;
}
// 駆け引きあり：1人1回だけパス。パスされた次の人はパスで返されへん
function rtCanPass() {
  const rt = S.game.rt;
  return rt.gamble && rt.phase === "play" && rt.passes[rt.who] > 0 && rt.recv !== rt.who && rt.tiles - rt.open.length > 2;
}
function rtPass() {
  const g = S.game, rt = g.rt;
  if (!rtCanPass()) return;
  rt.passes[rt.who] = 0; rt.passedBy = rt.who;
  rt.who = (rt.who + 1) % S.members.length; rt.recv = rt.who; g.doer = rt.who;
  play("flip"); render(true);
}
function rtTap(t) {
  const g = S.game, rt = g.rt;
  if (rt.phase !== "play" || rt.open.includes(t)) return;
  rt.open.push(t); g.turn++;
  if (t === rt.bomb) {
    rt.loser = rt.who; rt.phase = "boom";
    play("bigboom"); vib([300, 60, 120, 60, 400]);
  } else {
    play("pop"); rt.who = (rt.who + 1) % S.members.length; g.doer = rt.who; rt.recv = -1; rt.passedBy = -1;
  }
  render(true);
  if (rt.phase === "boom") bigBoom(); // 爆弾パスと同じ大爆発（光る→火の玉→破片→画面がガタガタ、約2秒）
}

// ---------- 山手線ゲーム ----------
// お題が出たら、みんなで準備してから始める。手拍子（パン・パン）は自分らでやる。詰まった人が罰
function yaRound() {
  const g = S.game, ya = g.ya;
  ya.round++; g.turn = ya.round; ya.topic = draw("yama_" + S.level, DATA.yama[S.level] || DATA.yama.futsu);
  ya.start = (ya.round - 1) % S.members.length; ya.loser = null;
  g.doer = ya.start; ya.phase = "ready";
}
function yaSwap() { const ya = S.game.ya; ya.topic = draw("yama_" + S.level, DATA.yama[S.level] || DATA.yama.futsu); play("flip"); render(); }
function yaGo() { const ya = S.game.ya; ya.phase = "play"; play("coin"); render(true); }
function yaStuck() {
  const g = S.game, ya = g.ya;
  if (ya.phase !== "play") return;
  ya.phase = "who"; ya.loser = ya.start; g.doer = -1;
  play("buzzer"); vib([120, 60, 120]); render(true);
}

// ---------- たけのこニョッキ ----------
// スマホを真ん中に置いて、自分のエリアを押しながら「1ニョッキ！」。0.6秒以内にかぶったらアウト、最後の1人もアウト
const NY_GAP = 600, NY_MAX = 8;
function nyRound() {
  const g = S.game, ny = g.ny, n = S.members.length;
  ny.round++; g.turn = ny.round;
  const all = S.members.map((_, i) => i);
  // 9人以上は自動で2組に分けて、1回戦ごとに組を交代（見てるだけの人が出ても次は出る番）
  if (n > NY_MAX && (!ny.groups || ny.groups.flat().length !== n)) { const sh = shuffle(all), h = Math.ceil(n / 2); ny.groups = [sh.slice(0, h).sort((a, b) => a - b), sh.slice(h).sort((a, b) => a - b)]; }
  ny.heat = n <= NY_MAX ? all : ny.groups[(ny.round - 1) % 2];
  ny.taps = []; ny.losers = []; ny.why = ""; clearTimeout(ny.endT);
  g.doer = -1; ny.phase = "hand";
}
function nyGo() { const ny = S.game.ny; ny.phase = "play"; play("coin"); render(true); }
function nyTap(i, ts) {
  const g = S.game, ny = g.ny;
  if (ny.phase !== "play" || !ny.heat.includes(i) || ny.taps.some((t) => t.i === i)) return;
  const last = ny.taps[ny.taps.length - 1];
  ny.taps.push({ i, ts, no: ny.taps.length + 1 });
  if (last && ts - last.ts < NY_GAP) {
    // かぶった：0.6秒以内に押した人を全員アウト
    clearTimeout(ny.endT);
    ny.losers = ny.taps.filter((t) => ts - t.ts < NY_GAP).map((t) => t.i);
    ny.why = "かぶった！"; ny.phase = "out";
    play("boom"); vib([200, 60, 200]); render(true); return;
  }
  play("pop"); vib(20);
  const z = document.querySelector(`[data-ny="${i}"]`);
  if (z) { z.classList.add("hit"); const v = z.querySelector(".rf-zv"); if (v) v.textContent = `${ny.taps.length}ニョッキ`; }
  const c = document.getElementById("nyCount"); if (c) c.textContent = `${ny.taps.length}ニョッキ！`;
  if (ny.taps.length === ny.heat.length - 1) {
    // 残り1人：かぶりの判定を待ってから、押せへんかった人がアウト
    ny.endT = setTimeout(() => {
      if (S.game?.ny !== ny || ny.phase !== "play") return;
      ny.losers = ny.heat.filter((j) => !ny.taps.some((t) => t.i === j));
      ny.why = "最後まで残った"; ny.phase = "out"; play("buzzer"); render(true);
    }, NY_GAP + 50);
  }
}

// ---------- 爆弾パス ----------
// お題に合うものを言えたら次の人へ渡す。いつ爆発するかわからへん。爆発した時に持ってた人が罰
const BP_SEC = { yurume: [15, 30], futsu: [10, 24], jigoku: [6, 16] };
// お題はパスするたびに変わる。パスが進むほど かんたん → ふつう → むずい（地獄は最初から1段上）
const BP_STEP = { yurume: 5, futsu: 4, jigoku: 3 };
const BP_TIER = ["easy", "normal", "hard"], BP_TIER_LABEL = { easy: "かんたん", normal: "ふつう", hard: "むずい" };
function bpTier(bp) { return BP_TIER[Math.min(2, Math.floor(bp.passes / (BP_STEP[S.level] || 4)) + (S.level === "jigoku" ? 1 : 0))]; }
function bpTopic(bp) { bp.tier = bpTier(bp); bp.topic = draw("bpass_" + bp.tier, DATA.bpass[bp.tier]); }
function bpRound() {
  const g = S.game, bp = g.bp;
  bp.round++; bp.holder = (bp.round - 1) % S.members.length; bp.passes = 0; bp.loser = null;
  bpTopic(bp);
  g.doer = bp.holder; bp.phase = "ready";
}
function bpGo() {
  const g = S.game, bp = g.bp, [a, b] = BP_SEC[S.level] || BP_SEC.futsu;
  bp.phase = "play"; bp.startAt = Date.now(); bp.endAt = bp.startAt + (a + Math.random() * (b - a)) * 1000;
  play("coin"); render(true);
  bpArm(bp);
}
function bpArm(bp) {
  // 爆発は裏で決めた時間ぴったりに（チクタクの間隔に関係なく）
  clearTimeout(bp.boomT); clearTimeout(bp.t);
  bp.boomT = setTimeout(() => { if (S.game?.bp === bp && bp.phase === "play") bpBoom(); }, Math.max(0, bp.endAt - Date.now()));
  // チクタク：経過時間でだんだん速くなる（残り時間はバレへん）
  const tick = () => {
    if (S.game?.bp !== bp || bp.phase !== "play") return;
    const now = Date.now();
    if (now >= bp.endAt) return;
    bp.tk = !bp.tk; play(bp.tk ? "tik" : "tok"); // チクタク
    const el = (now - bp.startAt) / 1000;
    bp.t = setTimeout(tick, Math.max(140, 650 - el * (S.level === "jigoku" ? 45 : 28)));
  };
  bp.t = setTimeout(tick, 400);
}
function bpPass() {
  const g = S.game, bp = g.bp;
  if (bp.phase !== "play") return;
  bp.holder = (bp.holder + 1) % S.members.length; bp.passes++; g.turn++; g.doer = bp.holder;
  bpTopic(bp); // 次の人は新しいお題
  play("pop"); render();
}
function bpBoom() {
  const g = S.game, bp = g.bp;
  clearTimeout(bp.t); clearTimeout(bp.boomT); bp.phase = "boom"; bp.loser = bp.holder; g.doer = bp.holder;
  play("bigboom"); vib([300, 60, 120, 60, 400]);
  render(true);
  bigBoom(); // 画面ごと吹っ飛ぶ演出
}

// ---------- 王様ゲーム ----------
// 1人ずつ長押しで番号を見る（1人だけ王様）。王様だーれだ！→ 命令（アプリのおすすめ or 自分で）→ 番号を公開 → できへんかったら罰
function kgRound() {
  const g = S.game, kg = g.kg, n = S.members.length;
  kg.round++;
  // 同じ人が王様を続けへんように、直近2回（3人なら1回）の王様は外す
  const rec = (kg.recent = kg.recent || []), skip = n >= 4 ? 2 : n === 3 ? 1 : 0;
  let order = shuffle(S.members.map((_, i) => i));
  const fresh = order.filter((i) => !rec.slice(-skip || n).includes(i) || !skip);
  if (skip && fresh.length) order = [fresh[0], ...order.filter((i) => i !== fresh[0])];
  rec.push(order[0]); if (rec.length > 3) rec.shift();
  kg.king = order[0]; kg.num = Array(n).fill(0); order.slice(1).forEach((i, k) => (kg.num[i] = k + 1));
  kg.k = 0; kg.cmd = null; kg.refuse = []; g.doer = 0; kg.phase = "deal";
}
const kgWho = (kg, no) => kg.num.findIndex((v, i) => v === no && i !== kg.king);
// 命令を選ぶ：夜モードなら夜・深夜の命令も。深夜の触れ合う系は下ネタ・タッチNGの人を選ばへん＆なるべく男女
function kgPick() {
  const kg = S.game.kg, n = S.members.length, nums = S.members.map((_, i) => i).filter((i) => i !== kg.king);
  const r = Math.random();
  let kind = S.night === "shinya" ? (r < 0.5 ? "shinya" : r < 0.75 ? "yoru" : "normal") : S.night === "yoru" ? (r < 0.35 ? "yoru" : "normal") : "normal";
  let pool = nums;
  if (kind !== "normal") { pool = nums.filter(okForYoru); if (pool.length < 2) kind = "normal", pool = nums; }
  const two = pool.length >= 2;
  // 地獄度が「地獄」の時は、ちょっと恥ずかしい命令も混ざる（触らへん系だけ）
  const hot = kind === "normal" && S.level === "jigoku" && Math.random() < 0.45;
  const list = DATA.king[hot ? "jigoku" : kind].filter((t) => (two || !t.includes("{B}")) && !(shyOn() && SHY_NG.test(t)));
  const tpl = draw("king_" + (hot ? "jigoku" : kind) + (two ? "" : "1"), list);
  const a = pick(pool);
  const b = two ? (kind === "shinya" ? pick(sexPrefer(a, pool.filter((i) => i !== a))) : pick(pool.filter((i) => i !== a))) : -1;
  kg.cmd = { tpl, kind, A: kg.num[a], B: b >= 0 ? kg.num[b] : null };
}
const kgText = (cmd) => esc(cmd.tpl).replaceAll("{A}", `<b class="kg-no">${cmd.A}</b>`).replaceAll("{B}", `<b class="kg-no">${cmd.B}</b>`);

// ---------- お絵かき伝言 ----------
// お題 → 絵 → 言葉 → 絵 … を1人ずつリレー。最後にお題から順番に見せて、ズレた人を選んで罰
const DR_SEC = { yurume: 60, futsu: 40, jigoku: 25 };
const drSec = () => DR_SEC[S.level] || 40;
function drRound() {
  const g = S.game, dr = g.dr, n = S.members.length;
  dr.round++;
  const s0 = (dr.round - 1) % n;
  dr.order = S.members.map((_, k) => (s0 + k) % n);
  if (n % 2) dr.order.push(dr.order[1]); // 奇数人数やと最後が絵で終わるので、2番目の人がもう1回だけ言葉で答える
  dr.word = draw("drw", Object.values(DATA.deko).flat()); // 34 おでこ当てと山を分ける（形がちがう）
  dr.chain = []; dr.step = 0; dr.culprits = [];
  g.doer = dr.order[0]; dr.phase = "hand";
}
const drKind = (step) => (step % 2 === 0 ? "pic" : "guess"); // 0番目の人は絵、次は言葉…
function drSubmit(val) {
  const g = S.game, dr = g.dr, n = dr.order.length;
  stopTimer();
  dr.chain.push({ by: dr.order[dr.step], type: drKind(dr.step), val });
  dr.step++;
  if (dr.step >= n) { dr.phase = "reveal"; dr.show = 0; g.doer = -1; g.turn++; play("fanfare"); }
  else { g.doer = dr.order[dr.step]; dr.phase = "hand"; }
  render(true);
}
const drNorm = (t) => String(t || "").replace(/[\s　・ー〜~、。!！?？]/g, "").toLowerCase();
// キャンバス：描いた線を覚えて、完成で画像にする
let drPen = null;
function drSetup() {
  const cv = document.getElementById("drCanvas");
  if (!cv || cv.dataset.on) return;
  cv.dataset.on = "1";
  const r = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  cv.width = w * r; cv.height = h * r;
  const c = cv.getContext("2d");
  c.scale(r, r); c.fillStyle = "#fff"; c.fillRect(0, 0, w, h);
  c.lineCap = "round"; c.lineJoin = "round"; c.lineWidth = 4; c.strokeStyle = "#111214";
  const pos = (e) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  // 1本ずつ覚えとく（「1つ戻す」で最後の1本だけ消せるように）
  const strokes = []; let cur = null, col = "#111214", wd = 4;
  cv.addEventListener("pointerdown", (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); drPen = pos(e); cur = { col, wd, pts: [drPen] }; strokes.push(cur); c.beginPath(); c.moveTo(...drPen); c.lineTo(drPen[0] + 0.1, drPen[1]); c.stroke(); });
  cv.addEventListener("pointermove", (e) => { if (!drPen) return; const p = pos(e); cur?.pts.push(p); c.beginPath(); c.moveTo(...drPen); c.lineTo(...p); c.stroke(); drPen = p; });
  const up = () => { drPen = null; };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.drColor = (cl, w2) => { col = cl; wd = w2; c.strokeStyle = cl; c.lineWidth = w2; };
  cv.drCount = () => strokes.length; // 案8 白紙のまま「完成！」を止める
  cv.drClear = () => { strokes.length = 0; c.fillStyle = "#fff"; c.fillRect(0, 0, w, h); };
  cv.drUndo = () => {
    if (!strokes.length) return;
    strokes.pop();
    c.fillStyle = "#fff"; c.fillRect(0, 0, w, h);
    for (const st of strokes) { c.strokeStyle = st.col; c.lineWidth = st.wd; c.beginPath(); c.moveTo(...st.pts[0]); c.lineTo(st.pts[0][0] + 0.1, st.pts[0][1]); for (const q of st.pts.slice(1)) c.lineTo(...q); c.stroke(); }
    c.strokeStyle = col; c.lineWidth = wd;
  };
}
function drFinishPic() { const cv = document.getElementById("drCanvas"); drSubmit(cv ? cv.toDataURL("image/jpeg", 0.7) : ""); }

// ---------- ワニワニタップ ----------
// 1人15秒。穴から出てくるワニをタップで1点、ドクロを押したらマイナス1点。一番低い人が罰
const WK_SEC = 15;
const WK_LV = { yurume: { every: 650, life: 950, skull: 0.12 }, futsu: { every: 520, life: 780, skull: 0.18 }, jigoku: { every: 400, life: 620, skull: 0.26 } };
function wkRound() {
  const g = S.game, wk = g.wk;
  wk.round++; wk.k = 0; wk.score = Array(S.members.length).fill(0); wk.skull = Array(S.members.length).fill(0); wk.losers = [];
  wkTurn();
}
function wkTurn() { const g = S.game, wk = g.wk; wk.who = wk.k % S.members.length; g.doer = wk.who; wk.phase = "hand"; }
function wkGo() {
  const g = S.game, wk = g.wk, lv = WK_LV[S.level] || WK_LV.futsu;
  wk.phase = "play"; wk.holes = Array(9).fill(null); wk.cur = 0; play("coin");
  render(true);
  const alive = () => S.game?.wk === wk && wk.phase === "play";
  const spawn = () => {
    if (!alive()) return;
    const empty = wk.holes.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    if (empty.length) {
      const i = pick(empty), skull = Math.random() < lv.skull, id = Math.random();
      wk.holes[i] = { skull, id };
      wkPaint(i);
      setTimeout(() => { if (alive() && wk.holes[i]?.id === id) { wk.holes[i] = null; wkPaint(i); } }, lv.life * (0.8 + Math.random() * 0.4));
    }
    wk.spawnT = setTimeout(spawn, lv.every * (0.7 + Math.random() * 0.6));
  };
  wk.spawnT = setTimeout(spawn, 300);
  startTimer(WK_SEC, () => { if (alive()) wkEnd(); });
}
function wkPaint(i) {
  const el = document.querySelector(`[data-wk="${i}"]`); if (!el) return;
  const h = S.game.wk.holes[i];
  el.classList.toggle("up", !!h); el.classList.toggle("bad", !!h?.skull);
  el.innerHTML = h ? (h.skull ? `<span class="wk-face">${SKULL}</span>` : `<span class="wk-face">${WANI}</span>`) : "";
}
function wkTap(i) {
  const wk = S.game?.wk;
  if (!wk || wk.phase !== "play") return;
  const h = wk.holes[i]; if (!h) return;
  if (h.skull) { // ドクロは押すたびにマイナス1点（終わりにはならへん）
    wk.holes[i] = null; wk.skull[wk.who]++; wk.score[wk.who]--; wkPaint(i);
    const sc = document.getElementById("wkScore"); if (sc) sc.textContent = wk.score[wk.who];
    const el = document.querySelector(`[data-wk="${i}"]`); if (el) { el.classList.add("ouch"); setTimeout(() => el.classList.remove("ouch"), 300); }
    const sk = document.getElementById("wkSkull"); if (sk) { sk.hidden = false; const b = sk.querySelector("b"); if (b) b.textContent = wk.skull[wk.who]; sk.classList.remove("pop"); void sk.offsetWidth; sk.classList.add("pop"); }
    quakeFx(); play("buzzer"); // フチが赤く光るだけ（爆発は大げさなので）
    return;
  }
  wk.holes[i] = null; wk.score[wk.who]++;
  const el = document.querySelector(`[data-wk="${i}"]`); if (el) { el.classList.add("hit"); setTimeout(() => el.classList.remove("hit"), 300); }
  wkPaint(i);
  const sc = document.getElementById("wkScore"); if (sc) { sc.textContent = wk.score[wk.who]; sc.classList.remove("pop"); void sc.offsetWidth; sc.classList.add("pop"); }
  play("pop"); vib(10);
}
function wkEnd() {
  const g = S.game, wk = g.wk;
  stopTimer(); clearTimeout(wk.spawnT);
  play("timeup");
  wk.best[wk.who] = Math.max(wk.best[wk.who], wk.score[wk.who]);
  wk.phase = "turn"; g.turn++;
  render(true);
}
function wkAfter() {
  const wk = S.game.wk;
  wk.k++;
  if (wk.k < S.members.length) { wkTurn(); render(true); return; }
  const min = Math.min(...wk.score);
  wk.losers = S.members.map((_, i) => i).filter((i) => wk.score[i] === min);
  hold("結果は…", 1800, () => { wk.phase = "rank"; });
  render();
}

// ---------- おでこ当て ----------
// 番の人がスマホをおでこに当てる（画面は外向き）。周りのヒントで当てたら下に傾けて正解、上に傾けてパス。時間内の正解数が一番少ない人が罰
const DK_SEC = { yurume: 90, futsu: 60, jigoku: 45 };
const dkSec = () => DK_SEC[S.level] || 60;
const DK_ALL = () => Object.entries(DATA.deko).flatMap(([c, ws]) => ws.map((w) => ({ c, w })));
function dkRound() {
  const g = S.game, dk = g.dk;
  dk.round++; dk.k = 0; dk.score = Array(S.members.length).fill(0); dk.losers = [];
  dkTurn();
}
function dkTurn() {
  const g = S.game, dk = g.dk;
  dk.who = dk.k % S.members.length; g.doer = dk.who;
  dk.list = []; dk.phase = "hand";
}
function dkWord() { const dk = S.game.dk; dk.cur = draw("deko", DK_ALL()); dk.flash = null; }
function dkGo() {
  const dk = S.game.dk;
  dk.manual = !tiltLive();
  dk.base = dk.manual ? null : tiltSensor.beta; dk.armed = false;
  dkWord(); dk.phase = "play"; play("coin");
  render(true);
  startTimer(dkSec(), () => { if (S.game?.dk === dk && dk.phase === "play") dkEnd(); }, (ms) => String(Math.ceil(ms / 1000)));
}
function dkHit(ok) {
  const dk = S.game?.dk;
  if (!dk || dk.phase !== "play" || dk.flash) return;
  dk.list.push({ w: dk.cur.w, ok }); if (ok) dk.score[dk.who]++;
  dk.flash = ok ? "ok" : "pass"; dk.armed = false;
  play(ok ? "pinpon" : "tick"); vib(ok ? 40 : 15);
  render();
  setTimeout(() => { if (S.game?.dk === dk && dk.phase === "play") { dkWord(); render(); } }, 650);
}
// 傾き：始めた時の向きから、画面が床を向く方（beta が増える）＝正解、天井を向く方＝パス。いったん戻してから次を受け付ける
function dkTick() {
  const dk = S.game?.dk;
  if (!dk || dk.phase !== "play" || dk.manual || dk.base == null || S.screen !== "deko") return;
  const d = tiltSensor.beta - dk.base;
  if (!dk.armed) { if (Math.abs(d) < 15) dk.armed = true; return; }
  if (d > 35) dkHit(true); else if (d < -35) dkHit(false);
}
function dkEnd() {
  const g = S.game, dk = g.dk;
  stopTimer();
  dk.best[dk.who] = Math.max(dk.best[dk.who], dk.score[dk.who]);
  dk.phase = "turn"; g.turn++; play("timeup");
  render(true);
}
function dkAfter() {
  const g = S.game, dk = g.dk;
  dk.k++;
  if (dk.k < S.members.length) { dkTurn(); render(true); return; }
  const min = Math.min(...dk.score);
  dk.losers = S.members.map((_, i) => i).filter((i) => dk.score[i] === min);
  hold("結果は…", 1800, () => { dk.phase = "rank"; });
  render();
}

// ---------- ダウト ----------
// 番の人だけお題と「本当／嘘」を見て話す。ほかの人が本当か嘘か投票。外した人はいつも罰、半分以上が当てたら話した人も罰
function duRound() { const du = S.game.du; du.round++; du.k = 0; duTurn(); }
function duTurn() {
  const g = S.game, du = g.du;
  du.who = du.k % S.members.length; g.doer = du.who;
  du.topic = draw("doubt", DATA.doubt); du.lie = Math.random() < 0.5;
  du.votes = {}; du.losers = []; du.phase = "hand";
}
function duOpen() {
  const g = S.game, du = g.du;
  const voters = S.members.map((_, i) => i).filter((i) => i !== du.who);
  const right = voters.filter((i) => (du.votes[i] === "L") === du.lie);
  du.caught = right.length * 2 >= voters.length;
  const wrong = voters.filter((i) => !right.includes(i));
  du.wrong = wrong;
  du.losers = du.caught ? [du.who, ...wrong] : wrong; // 見破られたら話した人＋外した人、騙されたら外した人
  if (du.caught) right.forEach((i) => du.seen[i]++); else du.fooled[du.who]++;
  g.turn++;
  hold("正解は…", 1800, () => { du.phase = "reveal"; play(du.caught ? "buzzer" : "pinpon"); });
  render();
}

// ---------- 早押し雑学クイズ ----------
// スマホを真ん中に置いて、全員が自分のエリアで早押し。押した人が4択で答える。正解+1（地獄は不正解-1）。10問で一番低い人が罰
const QZ_N = 10;
const QZ_TIER = { yurume: "easy", futsu: "normal", jigoku: "hard" };
function qzRound() {
  const g = S.game, qz = g.qz;
  qz.round++; qz.k = 0; qz.score = Array(S.members.length).fill(0); qz.losers = [];
  qz.phase = "ready"; g.doer = -1;
}
function qzNext() {
  const qz = S.game.qz, tier = QZ_TIER[S.level] || "normal";
  const it = draw("quiz_" + tier, DATA.quiz[tier]);
  qz.q = it.q; qz.ans = it.a[0]; qz.opts = shuffle(it.a);
  qz.k++; qz.locked = []; qz.buzz = null; qz.pick = null; qz.phase = "q";
}
function qzBuzz(i) {
  const qz = S.game.qz;
  if (qz.phase !== "q" || qz.locked.includes(i)) return;
  qz.buzz = i; qz.phase = "ans"; S.game.doer = i;
  play("pop"); vib(30);
  render(true);
}
function qzAnswer(opt) {
  const g = S.game, qz = g.qz;
  if (qz.phase !== "ans") return;
  qz.pick = opt;
  if (opt === qz.ans) { qz.score[qz.buzz]++; qz.wins[qz.buzz]++; qz.phase = "res"; qz.ok = true; play("pinpon"); }
  else {
    if (S.level === "jigoku") qz.score[qz.buzz]--;
    qz.locked.push(qz.buzz); qz.miss = qz.buzz; play("buzzer"); vib([60, 40, 60]);
    // 「不正解」の画面をはさむ。まだ押せる人がおったら続き、全員アウトなら答え
    qz.phase = "wrong";
  }
  g.doer = -1; render(true);
}
function qzWrongNext() {
  const qz = S.game.qz;
  if (qz.locked.length >= S.members.length) { qz.phase = "res"; qz.ok = false; qz.buzz = null; }
  else { qz.phase = "q"; qz.buzz = null; }
  render(true);
}
function qzReveal() { const qz = S.game.qz; qz.phase = "res"; qz.ok = false; qz.buzz = null; render(true); }
function qzAfter() {
  const g = S.game, qz = g.qz;
  if (qz.k < QZ_N) { hold("次の問題", 1100, qzNext, { sub: `第${qz.k + 1}問 / ${QZ_N}`, quiet: true }); return; }
  const min = Math.min(...qz.score);
  qz.losers = S.members.map((_, i) => i).filter((i) => qz.score[i] === min);
  g.turn++;
  hold("結果は…", 1800, () => { qz.phase = "rank"; });
  render();
}

// ---------- テンション伝言（表情当て） ----------
// 番の人だけお題（気持ち）を見て、10秒間顔だけで演じる。周りが4択で当てる。伝わったら1点、1人2問ずつ。一番少ない人が罰
const FC_PER = 2, FC_SEC = 10;
function fcRound() {
  const g = S.game, fc = g.fc;
  fc.round++; fc.k = 0; fc.score = Array(S.members.length).fill(0); fc.losers = [];
  fcPrompt();
}
function fcPrompt() {
  const g = S.game, fc = g.fc, n = S.members.length;
  fc.who = Math.floor(fc.k / FC_PER) % n; g.doer = fc.who;
  fc.t = draw("faces", DATA.faces);
  fc.opts = shuffle([fc.t, ...shuffle(DATA.faces.filter((x) => x !== fc.t && contentOk(x))).slice(0, 3)]);
  fc.pick = null; fc.phase = "hand";
}
function fcGuess(opt) {
  const g = S.game, fc = g.fc;
  if (fc.phase !== "guess") return;
  fc.pick = opt; fc.ok = opt === fc.t;
  if (fc.ok) { fc.score[fc.who]++; fc.hits[fc.who]++; play("pinpon"); } else play("buzzer");
  fc.phase = "res"; render(true);
}
function fcAfter() {
  const g = S.game, fc = g.fc, n = S.members.length;
  fc.k++; g.turn++;
  if (fc.k < n * FC_PER) { fcPrompt(); render(true); return; }
  const min = Math.min(...fc.score);
  fc.losers = S.members.map((_, i) => i).filter((i) => fc.score[i] === min);
  hold("結果は…", 1800, () => { fc.phase = "rank"; });
  render();
}

// ---------- 深夜だけの接触系（目隠し当て・ポッキーゲーム） ----------
// 下ネタ・タッチNGの人は入らへん。組む相手はなるべく異性（sexPrefer）
const nightPool = () => S.members.map((_, i) => i).filter(okForYoru);
// 目隠し当て：番の人が目をつぶって、アプリが決めた人がそっと触る。誰やったか当てる。当てたら触った人、外したら当てた人が罰
const BL_SEC = 5; // 触る時間（秒）
const BL_TOUCH = ["両手で手を握る", "手のひらを合わせる", "頭をなでる", "ほっぺを指でつつく", "肩をもむ", "手の甲をなでる", "腕をつかむ", "耳たぶをつまむ", "背中をトントンする", "指を絡める", "肩に頭を乗せる", "首の後ろに息をかける"];
function blRound() {
  const g = S.game, bl = g.bl, pool = nightPool();
  bl.who = pool[bl.k % pool.length];
  const prev = bl.toucher;
  const c = sexPrefer(bl.who, pool.filter((i) => i !== bl.who));
  const c2 = c.filter((i) => i !== prev);
  bl.toucher = pick(c2.length ? c2 : c);
  bl.touch = pick(BL_TOUCH);
  bl.guess = null; bl.ok = null;
  g.doer = bl.who; bl.phase = "close";
}
function blGuess(i) {
  const g = S.game, bl = g.bl;
  bl.guess = i; bl.ok = i === bl.toucher; g.turn++;
  if (bl.ok) bl.hits[bl.who]++; else bl.fool[bl.toucher]++;
  bl.loser = bl.ok ? bl.toucher : bl.who;
  hold("正解は…", 1800, () => { bl.phase = "reveal"; play(bl.ok ? "pinpon" : "buzzer"); });
  render();
}
// ハグタイム当て：2人でハグして、目をつぶったまま「ちょうど○秒」で離れる。周りの人が離れた瞬間を押す。ズレが大きかったら2人とも罰
const HG_SEC = { yurume: 5, futsu: 10, jigoku: 15 };
const HG_TOL = { yurume: 1.5, futsu: 1, jigoku: 0.5 };
const hgSec = () => HG_SEC[S.level] || 10;
const hgTol = () => HG_TOL[S.level] || 1;
function hgRound() {
  const g = S.game, hg = g.hg, pool = nightPool();
  hg.who = pool[hg.k % pool.length];
  const prev = hg.mate;
  const c = sexPrefer(hg.who, pool.filter((i) => i !== hg.who));
  const c2 = c.filter((i) => i !== prev);
  hg.mate = pick(c2.length ? c2 : c);
  g.doer = hg.who; hg.phase = "ready"; hg.t = null;
}
function hgGo() {
  const hg = S.game.hg;
  hg.phase = "hug"; hg.start = performance.now(); play("coin");
  // 目標の3倍たっても離れへんかったら自動で止める
  clearTimeout(hg.cap); hg.cap = setTimeout(() => { if (S.game?.hg === hg && hg.phase === "hug") hgStop(); }, hgSec() * 3000);
}
function hgStop() {
  const g = S.game, hg = g.hg;
  if (hg.phase !== "hug") return;
  clearTimeout(hg.cap);
  hg.t = (performance.now() - hg.start) / 1000; g.turn++;
  hg.diff = Math.abs(hg.t - hgSec()); hg.ok = hg.diff <= hgTol();
  [hg.who, hg.mate].forEach((i) => { hg.best[i] = hg.best[i] == null ? hg.diff : Math.min(hg.best[i], hg.diff); });
  hg.phase = "judge";
  hold("結果は…", 1600, () => { hg.phase = "res"; play(hg.ok ? "pinpon" : "buzzer"); });
  render();
}
// こしょばし我慢：くすぐられる人（基本女性・3回に1回は逆転で男性）を、くすぐる人（異性）が10秒くすぐる。笑ったら罰、耐えたらセーフ
const TK_SEC = 10;
const TK_PART = ["脇腹", "首すじ", "足の裏", "膝の裏", "脇の下", "耳のうしろ", "おなか", "二の腕の内側"];
function tkRound() {
  const g = S.game, tk = g.tk, pool = nightPool();
  tk.swap = tk.k % 3 === 2; // 逆転ラウンド
  const want = tk.swap ? "m" : "f";
  let c = pool.filter((i) => S.members[i].sex === want);
  if (!c.length) c = pool.filter((i) => !S.members[i].sex);
  if (!c.length) c = pool;
  // 当たった回数が少ない人から。前回の人はなるべく外す
  const c2 = c.filter((i) => i !== tk.last); if (c2.length) c = c2;
  const min = Math.min(...c.map((i) => tk.got[i]));
  tk.who = pick(c.filter((i) => tk.got[i] === min));
  const rest = sexPrefer(tk.who, pool.filter((i) => i !== tk.who));
  tk.by = shuffle(rest).slice(0, S.level === "jigoku" ? 2 : 1);
  tk.part = pick(TK_PART);
  g.doer = tk.who; tk.phase = "ready";
}
function tkEnd(laughed) {
  const g = S.game, tk = g.tk;
  stopTimer();
  g.turn++; tk.got[tk.who]++; tk.last = tk.who;
  if (laughed) { tk.phase = "lose"; play("buzzer"); vib([80, 40, 160]); }
  else { tk.safe[tk.who]++; tk.phase = "safe"; play("fanfare"); }
}
// ポッキーゲーム：2人で両端をくわえて交互に食べ進める。先に離した方が罰、折れたら2人とも罰、最後まで行けたらセーフ
function pkRound() {
  const g = S.game, pk = g.pk, pool = nightPool();
  pk.who = pool[pk.k % pool.length];
  const prev = pk.mate;
  const c = sexPrefer(pk.who, pool.filter((i) => i !== pk.who));
  const c2 = c.filter((i) => i !== prev);
  pk.mate = pick(c2.length ? c2 : c);
  pk.losers = []; g.doer = pk.who; pk.phase = "ready";
}
function pkEnd(kind) {
  const g = S.game, pk = g.pk;
  g.turn++;
  pk.kind = kind;
  pk.losers = kind === "who" ? [pk.who] : kind === "mate" ? [pk.mate] : kind === "broke" ? [pk.who, pk.mate] : [];
  if (kind === "full") { pk.full[pk.who]++; pk.full[pk.mate]++; }
  pk.phase = pk.losers.length ? "lose" : "safe";
  play(pk.losers.length ? "buzzer" : "fanfare");
  if (pk.losers.length) vib([80, 40, 160]);
}

// ---------- ハイ&ロー ----------
// 次のカードが今より大きいか小さいかを当てる。当たったら次の人。外したら罰（続いた回数が多いと罰2倍）
const HL_X2 = { yurume: 99, futsu: 5, jigoku: 3 }; // これだけ続いたあとに外したら罰2倍
const HL_X2G = { yurume: 99, futsu: 3, jigoku: 2 }; // 駆け引きあり：1人の番の連続でこれだけ行ったあとに外したら罰2倍
const hlFace = (v) => ({ 1: "A", 11: "J", 12: "Q", 13: "K" }[v] || String(v));
function hlRound() {
  const g = S.game, hl = g.hl;
  hl.round++; hl.cur = 1 + rnd(13); hl.suit = rnd(4); hl.streak = 0; hl.loser = null;
  hl.gamble = S.gamble; hl.bank = 0; hl.bankWho = -1;
  hl.who = (hl.round - 1) % S.members.length; g.doer = hl.who; hl.phase = "guess";
}
function hlGuess(up) {
  const g = S.game, hl = g.hl;
  if (hl.phase !== "guess") return;
  hl.next = 1 + rnd(13); hl.nsuit = rnd(4); hl.up = up; g.turn++; hl.bank = 0;
  const same = hl.next === hl.cur;
  hl.same = same;
  hl.ok = same ? S.level !== "jigoku" : up ? hl.next > hl.cur : hl.next < hl.cur;
  // 1枚ごとにためると間延びするので、すぐめくる
  if (hl.ok) { hl.streak++; hl.hits[hl.who]++; if (hl.streak > hl.best) hl.best = hl.streak; play("pinpon"); }
  else { hl.loser = hl.who; hl.x = hl.streak >= ((hl.gamble ? HL_X2G : HL_X2)[S.level] || 5) ? 2 : 1; play("boom"); vib([120, 60, 200]); }
  hl.phase = "reveal";
  render(true);
}
function hlNext() {
  const g = S.game, hl = g.hl;
  hl.cur = hl.next; hl.suit = hl.nsuit; hl.who = (hl.who + 1) % S.members.length; g.doer = hl.who; hl.phase = "guess";
  if (hl.gamble) hl.streak = 0; // 駆け引きあり：連続は1人の番ごとに数え直す
}
// 駆け引きあり：当たった人が「続ける」（同じ人がもう1枚）
function hlCont() {
  const hl = S.game.hl;
  hl.cur = hl.next; hl.suit = hl.nsuit; hl.phase = "guess"; play("flip");
}
// 駆け引きあり：当たった人が「降りる」。ここまでの連続が点になって、次の人へ
function hlStop() {
  const hl = S.game.hl;
  hl.pts[hl.who] += hl.streak; hl.bank = hl.streak; hl.bankWho = hl.who;
  play("coin"); hlNext();
}

// ---------- 反射神経バトル ----------
// 1人ずつ。画面が緑になった瞬間にタップ。フライングした人は罰、おらへんかったら一番遅い人が罰。
// 普通はたまにフェイク、地獄はフェイクが何回も（地獄でも出えへん回がある）。緑になる時間も毎回バラバラ
const RF_LATE = 1500; // これより遅かったら「遅すぎ」で打ち切り
// みんな同時：4人までの組に分けて、組ごとに画面を区切って同時に押す（5人以上は 5→3+2、9→3+3+3 みたいに均等に）
function rfHeats() {
  const n = S.members.length, k = Math.ceil(n / 4), out = [];
  let i = 0;
  for (let h = 0; h < k; h++) { const size = Math.floor(n / k) + (h < n % k ? 1 : 0); out.push(Array.from({ length: size }, () => i++)); }
  return out;
}
function rfRound() {
  const rf = S.game.rf;
  rf.round++; rf.k = 0; rf.res = Array(S.members.length).fill(null); rf.losers = [];
  if (rf.style === "multi") { rf.heats = rfHeats(); rf.h = 0; rf.phase = "mhand"; S.game.doer = -1; return; }
  rfBegin();
}
// 緑の時間とフェイク（色・出る時間）を決める。フェイクは1.5秒以上ためてから0.8秒、緑の0.4秒前までに消える
function rfPlan(level) {
  const go = 5000 + Math.random() * 10000; // 5〜15秒
  const want = level === "yurume" ? 0 : level === "futsu" ? (Math.random() < 0.55 ? 1 : 0) : [0, 1, 1, 2, 2, 3][rnd(6)];
  const fakes = [];
  for (let t = 0; t < 40 && fakes.length < want; t++) {
    const at = 1500 + Math.random() * (go - 1500 - 1200);
    if (at < 1500 || fakes.some((f) => Math.abs(f.at - at) < 1100)) continue;
    fakes.push({ at, kind: level === "futsu" ? "yellow" : ["yellow", "red", "mada"][rnd(3)] });
  }
  return { go, fakes: fakes.sort((a, b) => a.at - b.at) };
}
const rfWho = (rf) => (rf.k + rf.round - 1) % S.members.length;
function rfBegin() { const rf = S.game.rf; rf.who = rfWho(rf); S.game.doer = rf.who; rf.phase = "hand"; }
// 「準備OK」のあと、3・2・1のカウントダウン（この間は押しても反応せえへん）。0になったら待ちが始まる
function rfGo() { count3(S.game.rf, rfLive, 800); }
function rfLive() {
  const rf = S.game.rf, now = Date.now();
  // フェイク（緑になる前に出る）
  const W = rf.style === "multi" ? "mwait" : "wait";
  // 緑になるのは毎回バラバラ（5〜15秒のどこか）。フェイクも数・時間・色がバラバラで、緑の直前とは限らへん
  const plan = rfPlan(S.level);
  rf.phase = W; rf.color = "wait"; rf.goAt = now + plan.go; rf.timers = [];
  plan.fakes.forEach(({ kind, at }) => {
    rf.timers.push(setTimeout(() => { if (S.game?.rf !== rf || rf.phase !== W) return; rf.color = kind; rfPaint(); rf.timers.push(setTimeout(() => { if (rf.phase === W && rf.color === kind) { rf.color = "wait"; rfPaint(); } }, 800)); }, at));
  });
  rf.timers.push(setTimeout(() => { if (S.game?.rf !== rf || rf.phase !== W) return; rf.color = "go"; rf.goShown = performance.now(); rfPaint(); play("pop"); }, rf.goAt - now));
  rf.timers.push(setTimeout(() => { if (S.game?.rf === rf && rf.phase === W && rf.color === "go") { if (W === "mwait") rfHeatEnd(); else rfTap(true); } }, rf.goAt - now + RF_LATE));
  render(true);
}
const rfLabel = (c) => (c === "go" ? "今！" : c === "mada" ? "まだ！" : c === "wait" ? "待って…" : "まだやで");
function rfPaint() {
  const box = document.getElementById("rfBox"); if (!box) return;
  const rf = S.game.rf;
  box.className = "rf-box " + rf.color + (rf.style === "multi" ? " multi" : "");
  box.querySelector(".rf-label").textContent = rfLabel(rf.color);
}
function rfTap(late = false) {
  const g = S.game, rf = g.rf;
  if (rf.phase !== "wait") return;
  rf.timers.forEach(clearTimeout);
  const fly = rf.color !== "go";
  const ms = fly ? null : late ? RF_LATE : Math.round(performance.now() - rf.goShown);
  rf.res[rf.who] = { fly, ms };
  if (!fly && (rf.best[rf.who] == null || ms < rf.best[rf.who])) rf.best[rf.who] = ms;
  g.turn++;
  play(fly ? "boom" : "coin");
  if (rf.k + 1 >= S.members.length) { rfFinal(); return; }
  rf.phase = "done";
  render(true);
}

// みんな同時：自分のエリアを押した瞬間。緑になる前ならその人だけフライング
function rfZoneTap(i, ts) {
  const g = S.game, rf = g.rf;
  if (rf.phase !== "mwait" || rf.res[i] || !rf.heats[rf.h].includes(i)) return;
  const fly = rf.color !== "go";
  const ms = fly ? null : Math.max(0, Math.round((ts ?? performance.now()) - rf.goShown));
  rf.res[i] = { fly, ms: fly ? null : Math.min(ms, RF_LATE) };
  play(fly ? "boom" : "coin");
  const z = document.querySelector(`[data-zone="${i}"]`);
  if (z) { z.classList.add(fly ? "fly" : "hit"); z.querySelector(".rf-zv").textContent = fly ? "フライング" : `${rf.res[i].ms}ms`; }
  if (rf.heats[rf.h].every((j) => rf.res[j])) rfHeatEnd();
}
// 組が終わった（全員押した or 緑から1.5秒）：押してへん人は「遅すぎ」
function rfHeatEnd() {
  const g = S.game, rf = g.rf;
  if (rf.phase !== "mwait") return;
  rf.timers.forEach(clearTimeout);
  for (const j of rf.heats[rf.h]) {
    if (!rf.res[j]) rf.res[j] = { fly: false, ms: RF_LATE };
    const r = rf.res[j];
    if (!r.fly && r.ms < RF_LATE && (rf.best[j] == null || r.ms < rf.best[j])) rf.best[j] = r.ms;
  }
  g.turn++;
  if (rf.h + 1 < rf.heats.length) { rf.phase = "mdone"; render(true); return; }
  rfFinal();
}
// 全員終わった：罰の人を決めて、ドラムロールでためてから順位発表
function rfFinal() {
  const g = S.game, rf = g.rf, idx = S.members.map((_, i) => i), flyers = idx.filter((i) => rf.res[i].fly || rf.res[i].ms >= RF_LATE); // フライングと遅すぎはアウト
  if (flyers.length) rf.losers = flyers;
  else { const worst = Math.max(...idx.map((i) => rf.res[i].ms)); rf.losers = idx.filter((i) => rf.res[i].ms === worst); }
  rf.phase = "tally";
  hold("結果は…", 1800, () => { rf.phase = "rank"; g.doer = -1; });
}

// ---------- 声デカ選手権 ----------
// 1人ずつ5秒間、スマホに向かって叫ぶ。声が一番小さかった人が罰（地獄は罰2倍）。マイクが使えへん時はみんなで判定
const VC_SEC = 5;
const vcMic = { stream: null, an: null, src: null, ctx: null, buf: null, perm: "unknown" };
// iPhone は「タップの中で起こした AudioContext」やないと音が来えへん（suspended のまま0になる）ので、
// 効果音と同じ AudioContext をタップの瞬間に起こして使う。マイクを開いた後に止まることがあるのでもう1回起こす
async function vcAsk() {
  if (vcMic.an) return true;
  const ctx = SFX.ctx(); // ← await より前（タップの中）で起こす
  try {
    if (!navigator.mediaDevices?.getUserMedia || !ctx) throw new Error("no mic");
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (ctx.state !== "running") { try { await ctx.resume(); } catch {} }
    const an = ctx.createAnalyser(); an.fftSize = 1024;
    const src = ctx.createMediaStreamSource(stream);
    src.connect(an);
    // Safari は出口（スピーカー）につながってへんと音を流さへんことがあるので、音量0でつないでおく
    const mute = ctx.createGain(); mute.gain.value = 0; an.connect(mute).connect(ctx.destination);
    Object.assign(vcMic, { stream, ctx, an, src, buf: new Uint8Array(an.fftSize), perm: "granted" });
    return true;
  } catch { vcMic.perm = "denied"; return false; }
}
function vcRelease() {
  try { vcMic.stream?.getTracks().forEach((t) => t.stop()); vcMic.src?.disconnect(); } catch {}
  Object.assign(vcMic, { stream: null, an: null, src: null, buf: null }); // AudioContext は効果音と共用なので閉じへん
}
// 今の声の大きさ 0〜100（dBFS -60〜0 をならす）
function vcLevel() {
  if (!vcMic.an) return 0;
  vcMic.an.getByteTimeDomainData(vcMic.buf); // Float版より古いiPhoneでも動く
  let sum = 0; for (const b of vcMic.buf) { const v = (b - 128) / 128; sum += v * v; }
  const db = 20 * Math.log10(Math.sqrt(sum / vcMic.buf.length) || 1e-6);
  return Math.max(0, Math.min(100, ((db + 60) / (S.vcQuiet ? 36 : 60)) * 100)); // 小声版は小さい音も大きめに拾う
}
S.vcQuiet = store.get("nd_vcquiet", false) === true;
function vcRound() {
  const vc = S.game.vc;
  vc.round++; vc.k = 0; vc.res = Array(S.members.length).fill(null); vc.losers = [];
  vcBegin();
}
const vcWho = (vc) => (vc.k + vc.round - 1) % S.members.length;
function vcBegin() { const vc = S.game.vc; vc.who = vcWho(vc); S.game.doer = vc.who; vc.phase = "hand"; }
// 「叫ぶ！」を押したら3・2・1で息を吸う時間をとってからスタート
function vcCount() {
  if (vcMic.ctx?.state !== "running") vcMic.ctx?.resume(); // タップの中で起こしなおす
  count3(S.game.vc, vcGo, 800);
}
function vcGo() {
  const vc = S.game.vc;
  vc.phase = "play"; vc.peak = 0; vc.cur = 0; vc.endAt = Date.now() + VC_SEC * 1000; vc.sec = VC_SEC;
  if (vcMic.ctx?.state === "suspended") vcMic.ctx.resume();
  play("coin"); render(true);
  secClock(vc, () => S.game?.vc === vc, vcDone);
  const loop = () => {
    if (S.game?.vc !== vc || vc.phase !== "play") return;
    const lv = vcLevel();
    vc.cur = vc.cur * 0.6 + lv * 0.4; // ちょっとならす
    if (vc.cur > vc.peak) vc.peak = vc.cur;
    const m = document.getElementById("vcMeter"); if (m) m.style.setProperty("--m", (vc.cur / 100).toFixed(3));
    const p = document.getElementById("vcPeak"); if (p) p.textContent = Math.round(vc.peak);
    vc.raf = requestAnimationFrame(loop);
  };
  vc.raf = requestAnimationFrame(loop);
}
function vcDone() {
  const g = S.game, vc = g.vc;
  cancelAnimationFrame(vc.raf); stopTimer();
  const score = Math.round(vc.peak);
  vc.res[vc.who] = score;
  if (score > (vc.best[vc.who] ?? -1)) vc.best[vc.who] = score;
  g.turn++;
  if (vc.k + 1 >= S.members.length) { vc.phase = "tally"; hold("結果は…", 1800, vcRank); return; }
  play("fanfare");
  vc.phase = "done";
  render(true);
}
function vcRank() {
  const g = S.game, vc = g.vc, idx = S.members.map((_, i) => i);
  g.doer = -1; vc.phase = "rank";
  const min = Math.min(...idx.map((i) => vc.res[i]));
  vc.losers = idx.filter((i) => vc.res[i] === min);
}

// ---------- ピッタリ予想 ----------
// 数字のお題に1人ずつこっそり予想を入れる。答え合わせで一番遠い人が罰。誰かがピッタリなら罰2倍
// 2人の時：「{P}の〜」は「2人の〜（合計）」に。合計にすると意味がないお題は外す
const PT_DUO_NG = /^\{P\}に|一番|個目|台目|何時何分|何年前|度合い|あと何日/;
const ptDuo = (t) => t.replace(/^\{P\}(の|が)/, "2人$1");
function ptRound() {
  const g = S.game, pt = g.pt, n = S.members.length;
  pt.round++;
  const pl = DATA.pittari[S.level], pOk = pl.filter((x) => !(S.sober && SOBER_NG.test(x.t)) && !(shyOn() && SHY_NG.test(x.t)) && !(n === 2 && (PT_DUO_NG.test(x.t) || ptDuo(x.t).includes("{P}")))); // お酒なしの時はお酒のお題を外す
  const q = deckPop("pit_" + S.level + (S.sober ? "_s" : "") + (n === 2 ? "_2" : ""), pOk.length ? pOk : pl);
  pt.duo = n === 2 && q.t.includes("{P}"); // 2人：名前入りのお題は「2人の合計」にして、2人とも予想
  pt.q = pt.duo ? ptDuo(q.t) : q.t; pt.u = q.u;
  pt.who = !pt.duo && q.t.includes("{P}") ? (pt.round - 1) % n : -1; // 答える人（予想はせえへん）
  const all = S.members.map((_, k) => (pt.round - 1 + k) % n);
  pt.order = all.filter((i) => i !== pt.who);
  pt.guess = Array(n).fill(null);
  pt.k = 0; pt.input = ""; pt.answer = null; pt.losers = []; pt.exact = [];
  pt.phase = "q";
  g.phase = "play"; g.gacha = []; g.doer = pt.who;
}
const PT_MAX = 7; // 入力できる桁数
// 案8 単位で決まる上限（睡眠7,288時間みたいなふざけた数字で毎回その人が罰になるのを止める）。全員の合計は人数分、2人の合計は2人分
const PT_CAP = { "時間": 24, "%": 100, "歳": 120, "cm": 250, "分": 1440, "県": 47, "点": 100 };
function ptCap(pt) {
  const c = PT_CAP[pt.u]; if (!c) return Infinity;
  return c * (/^(この中の)?全員/.test(pt.q) ? S.members.length : pt.duo ? 2 : 1);
}
const ptNext = (pt, v) => (pt.input === "0" ? v : pt.input + v);
function ptKey(v) {
  const pt = S.game.pt;
  if (v === "del") pt.input = pt.input.slice(0, -1);
  else if (v === "clr") pt.input = "";
  else if (pt.input.length < PT_MAX && +ptNext(pt, v) <= ptCap(pt)) pt.input = ptNext(pt, v);
}
function ptReveal() {
  const g = S.game, pt = g.pt;
  const d = pt.order.map((i) => Math.abs(pt.guess[i] - pt.answer));
  const max = Math.max(...d);
  pt.exact = pt.order.filter((i) => pt.guess[i] === pt.answer);
  pt.exact.forEach((i) => g.st.exact[i]++);
  // 全員同じ距離（全員ピッタリ含む）なら罰なし
  pt.losers = d.every((x) => x === max) ? [] : pt.order.filter((i, k) => d[k] === max);
  g.turn++;
  pt.phase = "reveal";
}

// ---------- 神経衰弱 ----------
// 裏向きのカードに「お題に関係するマーク」だけ（スマホのマークならスマホ系のお題）。同じお題の2枚を揃えたら全文が出て、答えたら+1点でもう1回。
// 答えられへんかったら罰ガチャ。ドクロはめくった瞬間に罰ガチャ（天使なら続けてめくれる）。最後に点数が一番低い人が罰
const MM_SKULLS = 2;
const MM_PAIRS_N = () => (S.members.length <= 2 ? 5 : S.members.length >= 6 ? 9 : 7); // 人数で枚数を自動で調整（12・16・20枚）
// マークにできるお題：「{P}、」で始まる1人用のお題で、マーク表のどれかの言葉が入ってるもの
const MARK_RE = DATA.marks.map(([re, m]) => [new RegExp(re), m]);
const MARK_COLOR = Object.fromEntries(DATA.marks.map(([, m, c]) => [m, c || "#111214"])); // マークの漢字ごとの色
function markOf(t) {
  const s = t.replace(/\{[PXY]\}/g, "誰か");
  const hit = MARK_RE.find(([re]) => re.test(s));
  return hit ? hit[1] : null;
}
const mmOk = (t) => /^\{P\}、/.test(t) && usable(t) && contentOk(t) && !blockedIds().has(cardId(t)) && !!markOf(t); // 01 神経衰弱もほかと同じしぼり込みを通す
function mmDeal() {
  const g = S.game, n = S.members.length;
  g.doer = 0; g.cur = 0;
  // 夜・深夜はお題も夜寄りに混ぜる（下ネタ・タッチNGの人がおる時は、誰が揃えるかわからへんので混ぜへん）
  const pools = [DATA.odai[S.level]];
  if (S.night && !S.members.some((m) => m.ng)) pools.push(DATA.odai.yoru);
  if (S.night === "shinya" && !S.members.some((m) => m.ng)) pools.push(DATA.odai.shinya, DATA.odai.shinya);
  const used = new Set(), pairs = [];
  for (let k = 0; k < 400 && pairs.length < MM_PAIRS_N(); k++) {
    const pool = pick(pools), t = pick(pool);
    if (!mmOk(t)) continue;
    const ch = markOf(t);
    if (used.has(ch)) continue;
    used.add(ch);
    pairs.push({ tpl: t, ch, yoru: pool === DATA.odai.yoru || pool === DATA.odai.shinya, deep: pool === DATA.odai.shinya });
  }
  const cards = [];
  pairs.forEach((p, id) => { cards.push({ id, ...p }, { id, ...p }); });
  for (let k = 0; k < MM_SKULLS; k++) cards.push({ id: -1 - k, skull: true, ch: "" });
  g.mm = { phase: "intro", cards: shuffle(cards).map((c) => ({ ...c, up: false, gone: false, owner: null })), open: [], score: Array(n).fill(0), pairs: pairs.length, done: 0, card: null, res: null, turns: 0 };
  g.turn = 0;
}
function mmNextPlayer() {
  const g = S.game;
  tickRule();
  g.cur = (g.cur + 1) % S.members.length;
  g.doer = g.cur;
  g.mm.turns++;
  g.mm.open = [];
  g.mm.phase = "pick";
}
function mmFlip(k) {
  const g = S.game, mm = g.mm, c = mm.cards[k];
  if (mm.phase !== "pick" || c.up || c.gone) return;
  c.up = true;
  mm.open.push(k);
  if (c.skull) {
    // ドクロ：まず札を1.4秒しっかり見せて（揺れて赤く光る）から罰ガチャへ
    mm.phase = "skullShow";
    setTimeout(() => { if (S.game?.mm === mm && mm.phase === "skullShow") { mmSkullGo(k); render(true); } }, 1400);
    return;
  }
  if (mm.open.length < 2) return;
  const [a, b] = mm.open.map((x) => mm.cards[x]);
  if (a.id === b.id) {
    // 揃った！お題の全文を出す（{P}はめくった人）
    mm.card = makeCard(a.deep ? "深夜お題" : a.yoru ? "夜お題" : `アホお題・${LV[S.level]}`, a.tpl, g.doer, { noNg: a.yoru }, { yoru: a.yoru });
    mm.phase = "matchShow"; // 揃った2枚をちょっと見せてから、お題の画面へ
    setTimeout(() => { if (S.game?.mm === mm && mm.phase === "matchShow") { mm.phase = "match"; render(true); } }, 1000);
  } else mm.phase = "miss";
}
// ドクロを見せ終わった：罰ガチャへ。開いてた1枚目は裏に戻す
function mmSkullGo(k) {
  const g = S.game, mm = g.mm;
  mm.cards[k].gone = true;
  mm.open.filter((x) => x !== k).forEach((x) => (mm.cards[x].up = false));
  mm.open = [];
  g.add = new Map([[g.doer, 1]]); g.addReason = "skull";
  g.gacha = [{ i: g.doer, n: 1, ...drawBatsu(g.doer) }];
  g.phase = "batsu"; mm.phase = "skull";
}
// 揃ったお題の結果。答えたら+1点でもう1回、答えられへんかったら罰ガチャで次の人へ
function mmAnswer(ok) {
  const g = S.game, mm = g.mm;
  mm.open.forEach((x) => { mm.cards[x].gone = true; mm.cards[x].owner = ok ? g.doer : -1; });
  mm.done++; g.turn = mm.done;
  if (ok) {
    mm.score[g.doer]++;
    // 「次の自分の番まで〜」のお題は上に出す
    if (PERSONAL.test(mm.card.tpl)) addRule({ html: mm.card.html, left: untilNext(g.doer), who: g.doer });
    mm.open = []; mm.card = null;
    mm.phase = mm.done >= mm.pairs ? "over" : "pick";
  } else {
    mm.open = [];
    g.add = new Map([[g.doer, 1]]); g.addReason = "mfail";
    g.gacha = [{ i: g.doer, n: 1, ...drawBatsu(g.doer) }];
    g.phase = "batsu"; mm.phase = "fail";
  }
}
// 罰ガチャを受け入れた後
function mmAfterBatsu() {
  const g = S.game, mm = g.mm;
  const lucky = g.gacha.every((x) => x.lucky);
  applyAdds();
  g.gacha = []; g.phase = "play";
  if (mm.phase === "low") { mm.phase = "end"; return; }
  if (mm.done >= mm.pairs) { mm.phase = "over"; return; }
  // ドクロで天使が出たら、そのまま続けてめくれる
  if (mm.phase === "skull" && lucky) { mm.phase = "pick"; mm.open = []; return; }
  mmNextPlayer();
}
// 全部揃ったら、点数が一番低い人が罰ガチャ
function mmLowest() {
  const sc = S.game.mm.score, m = Math.min(...sc);
  return sc.map((v, i) => (v === m ? i : -1)).filter((i) => i >= 0);
}

// ---------- 価値観ナンバー ----------
// 全員にこっそり1〜100の数字。お題（例：怖いもの）に合わせて自分の数字っぽいものを言って、全員で小さい順に並べる。
// 答え合わせで、隣どうしの順番が逆になってた2人が罰
function itRound() {
  const g = S.game, it = g.it, n = S.members.length;
  it.round++;
  it.coop = S.itCoop; it.punish = null; it.won = false; it.broke = -1;
  if (it.life == null || it.life <= 0) it.life = ITO_LIFE; // 協力型のライフ（0になったら罰のあと回復）
  // 夜・深夜はお題も夜寄りに（下ネタ・タッチNGの人がおる時は混ぜへん）
  let key = S.level;
  if (S.night && !S.members.some((m) => m.ng) && Math.random() < (S.night === "shinya" ? 0.6 : 0.3)) key = S.night === "shinya" && Math.random() < 0.6 ? "shinya" : "yoru";
  it.night = key === "yoru" || key === "shinya" ? key : false;
  it.topic = itTopic(key);
  const nums = shuffle(Array.from({ length: 100 }, (_, i) => i + 1)).slice(0, n);
  it.nums = nums;
  it.order = [];
  it.dealing = true;
  it.viewer = (it.round - 1) % n; // 配る順番も毎回ずらす
  it.seen = 0;
  it.phase = "hand";
  it.bad = [];
}
// お題の山札（文字列やないので普通の draw は使わへん）
function itTopic(key) {
  const k = "ito_" + key;
  if (!decks[k] || !decks[k].length) decks[k] = shuffle(DATA.ito[key]);
  return decks[k].pop();
}
// 並べた順で、隣どうしの数字が逆になってる2人
const ITO_LIFE = 3;
function itCheck() {
  const it = S.game.it, bad = new Set();
  for (let k = 1; k < it.order.length; k++) {
    const a = it.order[k - 1], b = it.order[k];
    if (it.nums[a] > it.nums[b]) { bad.add(a); bad.add(b); if (it.broke < 0) it.broke = b; }
  }
  it.bad = [...bad];
  if (it.coop) {
    // 協力型：誰かが罰になるんやなくて、ライフが減る。ゼロになったら全員に軽い罰
    it.won = !it.bad.length;
    if (!it.won) { it.life--; if (it.life <= 0) it.punish = S.members.map((_, i) => i); }
  }
  it.phase = "reveal";
  S.game.turn++;
}

// ---------- 時計（ジェスチャー・褒め殺し共通） ----------
// endAt まで数えて、0になったら onEnd を呼ぶ。画面は #modeTimer の数字だけ書き換える
let modeTimer = null, timerEnd = 0, clockPausedAt = 0;
function startTimer(sec, onEnd, fmt, quiet = false) {
  stopTimer();
  const endAt = Date.now() + sec * 1000;
  timerEnd = endAt;
  modeTimer = setInterval(() => {
    if (clockPausedAt) return; // メニューを開いてる間は止める
    const left = timerEnd - Date.now();
    const el = document.getElementById("modeTimer");
    if (!quiet) hurryFx(left);
    if (left <= 0) { stopTimer(); if (!quiet) play("timeup"); vib([80, 40, 160]); onEnd(); return; }
    if (el) { if (quiet) el.textContent = fmt ? fmt(left) : Math.ceil(left / 1000); else last10(el, left, fmt); el.classList.toggle("hurry", left < (fmt ? 30000 : 10000)); }
  }, 200);
  return endAt;
}
function stopTimer() { if (modeTimer) { clearInterval(modeTimer); modeTimer = null; } timerEnd = 0; hurryOff(); }
// 今の時計の残り秒（描き直しても数字が最初の秒数に戻らんように）。時計が動いてへん時は def
const timerSec = (def) => (modeTimer && timerEnd ? Math.max(0, Math.ceil((timerEnd - (clockPausedAt || Date.now())) / 1000)) : def);
// メニュー・設定・ルールを開いてる間は、話し合いや持ち時間の時計と爆弾を止める。閉じたら続きから
function clockHold(on) {
  const bp = S.game?.bp;
  if (on && !clockPausedAt) {
    clockPausedAt = Date.now();
    if (bp?.phase === "play") { clearTimeout(bp.boomT); clearTimeout(bp.t); }
    hurryOff();
  } else if (!on && clockPausedAt) {
    const d = Date.now() - clockPausedAt;
    clockPausedAt = 0;
    if (timerEnd) timerEnd += d;
    const g = S.game;
    if (g) for (const k of ["ng", "wf", "gs", "hm"]) if (g[k]?.endAt) g[k].endAt += d;
    if (bp?.phase === "play") { bp.endAt += d; bp.startAt += d; bpArm(bp); }
  }
}

// ---------- 最初の人ルーレット（ジェスチャー・褒め殺し） ----------
// 名前のタイルを光らせながら回して、だんだん遅くなって1人に止まる
function spinRoulette(onDone) {
  S.spinning = true;
  const n = S.members.length, goal = rnd(n);
  const base = 16 + rnd(n);
  const steps = base + ((goal - (base % n) + n) % n); // steps % n === goal で止まる
  let k = 0, idx = 0;
  const tick = () => {
    idx = k % n;
    document.querySelectorAll(".roul-chip").forEach((el, j) => el.classList.toggle("on", j === idx));
    play("tick");
    vib(5);
    if (k >= steps) { setTimeout(() => { S.spinning = false; onDone(idx); }, 450); return; }
    k++;
    const p = k / steps;
    setTimeout(tick, 55 + p * p * 330);
  };
  tick();
}

// ---------- 早押しジェスチャー ----------
// 番の人だけお題を見て、声を出さずに体で伝える。当てた人と演じた人に1点。
// 1人演じ終わるごとに罰：ノルマ（持ち時間15秒ごとに1問）に届かへんかったら演じた人、届いたら当てた数が一番少ない人
const gsQuota = (sec) => Math.max(1, Math.round(sec / 15));
function gsWord() {
  let key = S.level;
  if (S.night && !S.members.some((m) => m.ng) && Math.random() < (S.night === "shinya" ? 0.4 : 0.25)) key = S.night === "shinya" && Math.random() < 0.6 ? "shinya" : "yoru";
  return { text: draw("gs_" + key, DATA.gesture[key]), night: key === "yoru" || key === "shinya" ? key : false };
}
function gsStart() {
  const g = S.game, gs = g.gs;
  gs.phase = "act"; gs.got = 0; gs.word = gsWord(); gs.turnHits = Array(S.members.length).fill(0);
  gs.endAt = startTimer(gs.sec, () => { gs.phase = "timeup"; render(true); });
}
function gsHit(i) {
  const g = S.game, gs = g.gs;
  gs.score[i]++; gs.score[gs.actor]++; gs.got++; g.turn++;
  gs.turnHits[i]++;
  gs.last = i;
  gs.word = gsWord();
}
function gsNextActor() {
  const g = S.game, gs = g.gs;
  gs.acted++;
  if (gs.acted >= S.members.length) { gs.phase = "over"; return; }
  gs.actor = (gs.actor + 1) % S.members.length;
  g.doer = g.cur = gs.actor;
  gs.phase = "hand";
}
// このターンの罰の人：ノルマ未達なら演じた人、達成なら当てた数が一番少ない人（当てる側）
function gsTurnLosers() {
  const gs = S.game.gs, n = S.members.length;
  if (gs.got < gsQuota(gs.sec)) return { why: "quota", who: [gs.actor] };
  if (n === 2) return { why: "safe", who: [] }; // 2人：ノルマ達成なら2人ともセーフ（当てる人は1人しかおらんので）
  const guessers = S.members.map((_, i) => i).filter((i) => i !== gs.actor);
  const m = Math.min(...guessers.map((i) => gs.turnHits[i]));
  return { why: "few", who: guessers.filter((i) => gs.turnHits[i] === m), min: m, n };
}
function gsLowest() {
  const sc = S.game.gs.score, m = Math.min(...sc);
  return sc.map((v, i) => (v === m ? i : -1)).filter((i) => i >= 0);
}

// ---------- 褒め殺し ----------
// 番の人がランダムな1人を褒め続ける。褒められた側が笑ったり照れたりしたら褒められた側の負け、時間いっぱい耐えたら褒めた側の負け
function hmRound() {
  const g = S.game, hm = g.hm;
  hm.target = pick(others(hm.praiser));
  const night = S.night && okForYoru(hm.target) && okForYoru(hm.praiser) && Math.random() < (S.night === "shinya" ? 0.5 : 0.3);
  const key = night ? (S.night === "shinya" && Math.random() < 0.6 ? "shinya" : "yoru") : "normal";
  hm.theme = draw("hm_" + key, DATA.homeru[key]);
  hm.night = key === "normal" ? false : key;
  hm.loser = null;
  hm.phase = "ready";
  g.doer = g.cur = hm.praiser;
}
function hmLose(i) {
  const g = S.game, hm = g.hm;
  stopTimer();
  hm.loser = i;
  g.turn++;
  g.add = new Map([[i, 1]]); g.addReason = i === hm.target ? "hmlaugh" : "hmfail";
  g.gacha = [{ i, n: 1, ...drawBatsu(i) }];
  g.phase = "batsu"; hm.phase = "batsu";
}
