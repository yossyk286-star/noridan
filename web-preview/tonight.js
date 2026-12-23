// ---------- 12/16 に選んでもらった「その夜まわり」：天丼・空気を読む・司会役・お題パック（平成・流行語）・シール帳 ----------
// どれもこのスマホの中だけ。天丼と空気はページを閉じたら消える（次の日に持ち越さへん）

// ===== お題パック（設定でオンオフ） =====
S.packs = Object.assign({ aru: false, asobi: false, kotoba: false }, store.get("nd_packs", {}));
S.ryuko = store.get("nd_ryuko", true) !== false; // 流行語NG：NGワードに今年の流行語をまぜる
S.tendonOn = store.get("nd_tendon", true) !== false;
S.airOn = store.get("nd_air", true) !== false;
const PACK_NAME = { aru: "平成あるある", asobi: "平成の遊び", kotoba: "平成のことば" };
const packList = () => Object.keys(PACK_NAME).filter((k) => S.packs[k]);
// アホお題に4枚に1枚くらい、オンのパックからまぜる
function packOdai(p) {
  const on = packList();
  if (!on.length || Math.random() >= 0.25) return null;
  const k = on[Math.floor(Math.random() * on.length)];
  const t = draw("heisei_" + k, DATA.heisei[k], p);
  return t ? makeCard(PACK_NAME[k], t, p) : null;
}
const RYUKO = new Map(DATA.ryuko.list);
const ryukoNote = (w) => (RYUKO.has(w) ? `<small class="ry-note">${DATA.ryuko.year}年の流行語：${esc(RYUKO.get(w))}</small>` : "");

// ===== 天丼 =====
// その夜に起きたこと（投票で選ばれた人・王様の命令・罰の中身）を覚えといて、あとのアホお題に10枚に1枚くらいまぜる。同じネタは1回だけ
const TEN = { memo: [], cards: 0 };
const plainOf = (h) => String(h || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
function tenAdd(m) {
  if (!S.tendonOn || !m) return;
  if (m.t === "batsu" && (!m.b || m.b.length > 40)) return;
  if (TEN.memo.some((x) => x.t === m.t && x.key === m.key)) return;
  TEN.memo.push({ ...m, nm: m.who != null ? S.members[m.who].name : "", at: TEN.cards, used: false });
  if (TEN.memo.length > 30) TEN.memo.shift();
}
function tenTake(p) {
  if (!S.tendonOn || S.night === "shinya") return null;
  TEN.cards++;
  const shy = shyOn() || dateOn();
  const ok = TEN.memo.filter((m) => !m.used && TEN.cards - m.at >= 6 && (!shy || (m.t === "vote" && m.good))
    && (m.t !== "batsu" || !SOBER_NG.test(m.b) || !(S.sober || S.members[p]?.so))
    && (m.who == null || S.members.some((x, i) => x.name === m.nm && i !== p))); // 選ばれた本人の番には出さへん
  if (!ok.length || Math.random() >= 0.1) return null;
  const m = ok[Math.floor(Math.random() * ok.length)];
  m.used = true;
  const tpl = DATA.tendon[m.t][Math.floor(Math.random() * DATA.tendon[m.t].length)];
  const t = tpl.replaceAll("{N}", m.nm).replaceAll("{Q}", m.q || "").replaceAll("{C}", m.c || "").replaceAll("{B}", m.b || "");
  if (t.includes("{X}") && S.members.length < 2) return null;
  S.game.st.tendon = (S.game.st.tendon || 0) + 1;
  sealHit("tendon");
  return makeCard("天丼", t, p, {}, { tendon: true });
}

// ===== 空気を読む =====
// パスが2回続いたら次の3枚をゆるめから。10枚パスなしなら「地獄を半分まぜる？」と聞く。その夜に2回パスした人の番は上げへん
const airOf = () => { const g = S.game; if (!g.air) g.air = { run: 0, soft: 0, clean: 0, asked: false, mix: false, ask: false, note: "" }; return g.air; };
function airPass() {
  if (!S.airOn || !S.game) return;
  const a = airOf();
  a.run++; a.clean = 0;
  if (a.run >= 2) { a.run = 0; a.soft = 3; a.note = "ちょっと空気を読んで、ゆるめの札を3枚出すで"; a.noteLeft = 1; }
}
function airLevel(p) {
  if (!S.airOn || !S.game) return S.level;
  const a = airOf(), passed2 = (S.game.st.pass?.[p] || 0) >= 2;
  a.clean++;
  if (a.noteLeft > 0) a.noteLeft--; else a.note = "";
  if (a.clean >= 10 && !a.asked && S.level !== "jigoku" && !shyOn() && !dateOn()) { a.asked = true; a.ask = true; }
  if (a.soft > 0) { a.soft--; return "yurume"; }
  if (a.mix && !passed2 && Math.random() < 0.5) return "jigoku";
  return S.level;
}
function vAir() {
  const a = S.game?.air;
  if (!a) return "";
  if (a.ask) return `<div class="air-ask" role="group" aria-label="地獄をまぜる？"><p><b>盛り上がってるな！</b>地獄の札を半分まぜる？<small>2回パスした人の番は上げへん</small></p><div class="row2"><button data-act="airMix" data-v="no">今のまま</button><button data-act="airMix" data-v="yes">まぜる</button></div></div>`;
  if (a.note) return `<p class="air-note">${esc(a.note)}</p>`;
  return "";
}

// ===== 司会役 =====
// 名前を押したメニューの「司会にする」。司会はメンバーから外れて、番も罰ガチャもなし。札の下に司会へのひと言を出す
S.mc = store.get("nd_mc", null);
if (S.mc && typeof S.mc.name !== "string") S.mc = null;
function mcLine(c) {
  if (!S.mc || !c) return "";
  const t = c.tpl || "";
  const say = c.tendon ? "「さっきのあれ」を思い出させて、ツッコんで"
    : needsPick(t) ? "誰がアウトか、司会が決めてな"
    : /秒|数え|カウント|以内/.test(t) ? "時間を数えて、終わったら「そこまで！」"
    : isTalk(t) ? "話が終わったら、ひと言ツッコんで次へ"
    : c.ruleCard ? "ルールを破った人を見張って、言うてな"
    : "札を大きい声で読み上げて、できたか判定して";
  return `<p class="mc-line"><i aria-hidden="true">司</i><span><b>${esc(S.mc.name)}（司会）へ</b>${say}</span></p>`;
}
function mcSet(i) {
  const m = S.members[i];
  if (!m || S.members.length < 3) return;
  if (S.mc) S.members.push(S.mc);
  S.mc = { name: m.name };
  S.members.splice(i, 1);
  store.set("nd_mc", S.mc); saveMembers();
}
function mcOff() {
  if (!S.mc) return;
  if (!S.members.some((m) => m.name === S.mc.name)) S.members.push({ name: S.mc.name });
  S.mc = null; store.set("nd_mc", null); saveMembers();
}

// ===== シール帳 =====
// 遊ぶとシールがたまる。飲んだ量のシールはなし。このスマホの中だけ。結果発表で「新しいシール！」
const SEALS = [
  ["first", "はじめの一歩", "ゲームを1回最後まで遊んだ"],
  ["ten", "常連さん", "結果発表まで10回いった"],
  ["many", "なんでも屋", "違うゲームを10種類遊んだ"],
  ["big", "大所帯", "8人で遊んだ"],
  ["duo", "ふたりの時間", "デートモードで遊んだ"],
  ["zero", "無傷の帰還", "罰0のまま結果発表（5回以上遊んで）"],
  ["king3", "王様の器", "王様ゲームで同じ人が3回王様になった"],
  ["icchi", "以心伝心", "全員一致ゲームで全員そろった"],
  ["icchi5", "息ぴったり", "全員一致ゲームで5問続けてそろった"],
  ["nazo", "名探偵", "なぞの話を解いた"],
  ["donohen", "ど真ん中", "どのへん？でずれ3以内"],
  ["dotchi", "口がうまい", "どっち派？で説得に成功した"],
  ["dare", "ポーカーフェイス", "誰が書いた？で誰にもバレへんかった"],
  ["hint", "ことばの達人", "ヒントかぶり消しで、かぶりなしで正解"],
  ["chin", "ピンゾロ", "チンチロでピンゾロが出た"],
  ["sessha", "名カメラマン", "接写クイズで、ちょうどええ問題を出した"],
  ["gyaku", "逆さま名人", "逆さまものまねが元の言葉に聞こえた"],
  ["round3", "3ラウンド完走", "3ラウンド伝言を最後まで遊んだ"],
  ["tendon", "天丼", "天丼の札が出た"],
  ["mc", "名司会", "司会をおいて遊んだ"],
  ["door", "質問の名人", "20の扉で当てた"],
  ["medley", "メドレー", "おまかせメドレーで遊んだ"],
  ["night", "夜ふかし", "夜モードで遊んだ"],
];
S.seals = store.get("nd_seals", {});
S.newSeals = [];
function sealHit(id) {
  if (S.seals[id] || !SEALS.some((s) => s[0] === id)) return;
  S.seals[id] = new Date().toISOString().slice(0, 10);
  store.set("nd_seals", S.seals);
  if (!S.newSeals.includes(id)) S.newSeals.push(id);
}
// 結果発表を出す時に、そのゲームの中身を見てシールを決める
function sealsAtResult() {
  const g = S.game;
  if (!g || g.sealDone) return;
  g.sealDone = true;
  sealHit("first");
  const st = store.get("nd_seal_cnt", { res: 0, modes: [] });
  st.res++; if (!st.modes.includes(g.mode)) st.modes.push(g.mode);
  store.set("nd_seal_cnt", st);
  if (st.res >= 10) sealHit("ten");
  if (st.modes.length >= 10) sealHit("many");
  if (S.members.length >= 8) sealHit("big");
  if (dateOn()) sealHit("duo");
  if (S.mc) sealHit("mc");
  if (S.night) sealHit("night");
  if (S.medley) sealHit("medley");
  if ((g.turn || 0) >= 5 && g.pen.some((x) => x === 0)) sealHit("zero");
}
function vSealNew() {
  if (!S.newSeals.length) return "";
  const list = S.newSeals.map((id) => SEALS.find((s) => s[0] === id)).filter(Boolean);
  return `<section class="seal-new" aria-label="新しいシール"><p class="h2">新しいシール！</p><div class="seal-row">${list.map(([id, t, d]) => `<span class="seal on" data-s="${id}"><b>${esc(t)}</b><small>${esc(d)}</small></span>`).join("")}</div></section>`;
}
function vSealBook() {
  const n = SEALS.filter((s) => S.seals[s[0]]).length;
  return `<p class="note">シール ${n} / ${SEALS.length}枚。遊ぶと増える。このスマホの中だけ</p><div class="seal-grid">${SEALS.map(([id, t, d]) => `<span class="seal ${S.seals[id] ? "on" : ""}" data-s="${id}"><b>${S.seals[id] ? esc(t) : "？？？"}</b><small>${esc(d)}</small></span>`).join("")}</div>`;
}

// ===== お絵かき伝言の流れを1枚の縦長画像に =====
async function drSaveImage() {
  const dr = S.game?.dr; if (!dr) return;
  const items = [{ type: "word", val: dr.word, by: -1 }, ...dr.chain];
  const W = 720, PAD = 32, PIC = 420, ROW = 96, HEAD = 120, FOOT = 64;
  const imgs = await Promise.all(items.map((x) => (x.type === "pic" ? new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = x.val; }) : null)));
  const H = HEAD + items.reduce((a, x) => a + (x.type === "pic" ? PIC + 56 : ROW), 0) + FOOT;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d");
  const font = (px, w = 900) => `${w} ${px}px "M PLUS 1p", "Hiragino Sans", sans-serif`;
  c.fillStyle = "#fff7e0"; c.fillRect(0, 0, W, H);
  c.fillStyle = "#111214"; c.font = font(40); c.fillText("お絵かき伝言", PAD, 64);
  c.font = font(22, 700); c.fillStyle = "#555"; c.fillText(`「${dr.word}」はどう伝わった？`, PAD, 100);
  let y = HEAD;
  items.forEach((x, k) => {
    const name = x.by < 0 ? "お題" : S.members[x.by]?.name || "";
    const col = x.by < 0 ? "#111214" : colorOf(x.by);
    c.fillStyle = col; c.beginPath(); c.arc(PAD + 14, y + 24, 14, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#111214"; c.font = font(22); c.fillText(name, PAD + 40, y + 32);
    if (x.type === "pic") {
      const im = imgs[k];
      c.fillStyle = "#fff"; c.fillRect(PAD, y + 48, W - PAD * 2, PIC); c.strokeStyle = "#111214"; c.lineWidth = 3; c.strokeRect(PAD, y + 48, W - PAD * 2, PIC);
      if (im) { const s = Math.min((W - PAD * 2 - 16) / im.width, (PIC - 16) / im.height); const w = im.width * s, h = im.height * s; c.drawImage(im, (W - w) / 2, y + 48 + (PIC - h) / 2, w, h); }
      y += PIC + 56;
    } else {
      c.font = font(36); c.fillText(x.val, PAD + 40, y + 76); y += ROW;
    }
  });
  c.font = font(20, 700); c.fillStyle = "#777"; c.fillText("ノリダン  noridan.vercel.app", PAD, H - 24);
  const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
  if (!blob) return;
  const file = new File([blob], "noridan-oekaki.png", { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: "お絵かき伝言" }).catch(() => {}); return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "noridan-oekaki.png"; document.body.appendChild(a); a.click(); a.remove();
  S.drMsg = "画像を保存した"; render(); setTimeout(() => { S.drMsg = ""; }, 3000);
}

function tonightClick(act, b, g, i) {
  switch (act) {
    case "drSave": drSaveImage(); play("pop"); return true;
    case "packSet": { const k = b.dataset.v; S.packs[k] = !S.packs[k]; store.set("nd_packs", S.packs); render(); return true; }
    case "ryukoSet": S.ryuko = !S.ryuko; store.set("nd_ryuko", S.ryuko); render(); return true;
    case "tendonSet": S.tendonOn = !S.tendonOn; store.set("nd_tendon", S.tendonOn); render(); return true;
    case "airSet": S.airOn = !S.airOn; store.set("nd_air", S.airOn); render(); return true;
    case "airMix": { const a = airOf(); a.ask = false; a.mix = b.dataset.v === "yes"; a.note = a.mix ? "地獄の札を半分まぜるで" : ""; a.noteLeft = 0; play("pop"); render(); return true; }
    case "mcSet": mcSet(i); S.memOpen = null; play("pop"); render(); return true;
    case "mcOff": mcOff(); play("pop"); render(); return true;
  }
  return false;
}
