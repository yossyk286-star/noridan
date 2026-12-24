// ---------- 12/24 選んだ案：チンチロ・接写クイズ・逆さまものまね・いまどこ？ ----------
// script.js の startMode から *Init、views.js の VIEWS から v*、クリックは newClick5 で受ける

// ===== チンチロ =====
// 1人ずつサイコロ3つ、役が出るまで3回まで。一番弱い人が罰（ヒフミは2倍）。お金やお酒の量は賭けへん
const CC_TRY = 3, CC_HI = 13, CC_LOW = 4, CC_STILL = 300; // CC_LOW より小さい揺れが CC_STILL ミリ秒続いたら、手が止まったとみなす
// 強さ：ピンゾロ 300 ＞ ゾロ目 200+目 ＞ シゴロ 100 ＞ 目 1〜6 ＞ 目なし 0 ＞ ヒフミ -1
function ccJudge(d) {
  const [a, b, c] = [...d].sort((x, y) => x - y);
  if (a === c) return a === 1 ? { t: "ピンゾロ", v: 300 } : { t: `${a}のゾロ目`, v: 200 + a };
  if (a === 4 && b === 5 && c === 6) return { t: "シゴロ", v: 100 };
  if (a === 1 && b === 2 && c === 3) return { t: "ヒフミ", v: -1 };
  if (a === b) return { t: `目は${c}`, v: c };
  if (b === c) return { t: `目は${a}`, v: a };
  return { t: "目なし", v: 0 };
}
function ccInit(again) { S.game.doer = -1; S.game.cc = { phase: "intro", round: 0 }; if (again) ccRound(); }
function ccRound() {
  const g = S.game, cc = g.cc;
  cc.round++; g.turn = cc.round; cc.k = 0; cc.res = S.members.map(() => null); cc.losers = [];
  g.phase = "play"; g.gacha = []; ccTurn();
}
function ccTurn() { const g = S.game, cc = g.cc; cc.who = (cc.k + cc.round - 1) % S.members.length; g.doer = cc.who; cc.dice = null; cc.tries = 0; cc.phase = "roll"; }
function ccThrow() {
  const g = S.game, cc = g?.cc;
  if (S.screen !== "chin" || !cc || cc.phase !== "roll" || clockPausedAt || S.menu) return;
  cc.phase = "rolling"; cc.tries++; cc.hot = true; cc.moved = Date.now(); vib(30); render();
  let k = 0;
  const step = () => {
    if (S.game?.cc !== cc || cc.phase !== "rolling") return;
    if (clockPausedAt) { cc.t = setTimeout(step, 200); return; }
    cc.dice = [1 + rnd(6), 1 + rnd(6), 1 + rnd(6)];
    document.querySelectorAll(".cc-die").forEach((el, j) => { el.innerHTML = dieFace(cc.dice[j]); });
    if (++k < 10) { play("clack"); cc.t = setTimeout(step, 90); return; }
    const r = ccJudge(cc.dice);
    cc.now = r;
    if (r.v === 0 && cc.tries < CC_TRY) { cc.phase = "roll"; play("tick"); render(); return; }
    cc.res[cc.who] = r; cc.phase = "done";
    play(r.v >= 100 ? "fanfare" : r.v < 0 ? "buzzer" : "pinpon"); vib(r.v >= 100 || r.v < 0 ? [40, 30, 80] : 20);
    render(true);
  };
  step();
}
// 投げたあとは、いっぺん手が止まるまで次を投げへん（振り続けてると勝手に2投目が始まるから）
function ccTick(x, y, z) {
  const cc = S.game?.cc, m = Math.hypot(x, y, z);
  if (!cc) return;
  if (m > CC_LOW) cc.moved = Date.now(); else if (cc.hot && Date.now() - cc.moved > CC_STILL) cc.hot = false;
  if (cc.phase === "roll" && !cc.hot && m > CC_HI) ccThrow();
}
const ccDice = (cc, roll) => `<div class="cc-dice" role="img" aria-label="${cc.dice && !roll ? cc.dice.join("・") : "サイコロ3つ"}">${[0, 1, 2].map((j) => `<span class="die3d cc-die ${roll ? "roll" : ""}">${dieFace(cc.dice ? cc.dice[j] : 0)}</span>`).join("")}</div>`;
const ccRows = (cc) => S.members.map((_, i) => i).filter((i) => cc.res[i]).sort((a, b) => cc.res[b].v - cc.res[a].v).map((i) => ({ i, v: cc.res[i].t, bad: cc.phase === "rank" && cc.losers.includes(i) }));
function vChin() {
  const g = S.game, cc = g.cc, n = S.members.length;
  if (cc.phase === "intro") return vIntroStage("chin", { extra: `<p class="ng-lv">強い順：ピンゾロ、ゾロ目、シゴロ、目、目なし、ヒフミ</p>`, btn: "サイコロを持つ", act: "ccStart" });
  if (cc.phase === "batsu") return stageWrap(vCard(), roundEnd("ccAccept", true));
  const head = `<p class="prog">第${cc.round}回戦・${cc.k + 1}/${n}人目</p>`;
  switch (cc.phase) {
    case "roll": case "rolling": {
      const roll = cc.phase === "rolling";
      return stageWrap(`<div class="odai mode-card center" id="card">${head}${bigWho(cc.who, "の番")}${ccDice(cc, roll)}
        <p class="hand-note">${roll ? "コロコロ…" : cc.tries ? `目なし！あと${CC_TRY - cc.tries}回投げられる` : skSensor.perm === "granted" ? "スマホを軽く振るか、下を押して投げる" : "下を押して投げる"}</p></div>`,
        roll ? waitBar("コロコロ") : `<button class="big" data-act="ccThrow">${cc.tries ? "もう1回投げる" : "投げる"}</button>`);
    }
    case "done": return stageWrap(`<div class="odai mode-card center" id="card">${head}<p class="ng-lead">${mName(cc.who)}</p>${ccDice(cc)}
        <p class="ar-big"><b class="nw">${cc.now.t}</b></p><p class="hand-note">${cc.now.v === 300 ? "一番強い役！" : cc.now.v < 0 ? "一番弱い役…負けたら罰2倍" : cc.now.v === 0 ? `${CC_TRY}回とも役なし` : ""}</p></div>`,
      `<button class="big" data-act="ccNext">${cc.k + 1 < n ? `次は${mName((cc.k + cc.round) % n)}` : "結果を見る"}</button>`);
    case "rank": {
      const x2 = cc.losers.some((i) => cc.res[i].v < 0);
      return stageWrap(`<div class="odai mode-card center ${cc.losers.length ? "batsu" : ""}" id="card"><p class="prog">第${cc.round}回戦の結果</p>${rankList(ccRows(cc))}
        <p class="vote-rule mid5 ${cc.losers.length ? "bad" : "good"}">${cc.losers.length ? `一番弱いのは ${cc.losers.map(mName).join("・")}${x2 ? "（ヒフミで罰2倍）" : ""}` : "全員同じ強さ！罰なし"}</p></div>`,
        cc.losers.length ? `<button class="big has-pen" data-act="ccGacha">${cc.losers.length > 2 ? `${cc.losers.length}人` : cc.losers.map(mName).join("・")}に罰ガチャ</button>` : roundEnd("ccAgain"));
    }
  }
  return "";
}

// ===== 接写クイズ =====
// 1人がテーブルの物をめっちゃ近くで撮る。拡大した所から少しずつ引いて当てる。写真は S.game に入れず、この変数だけ（その問題が終わったら消す）
const SS_ZOOM = [7, 4.5, 3, 1.9, 1];
let ssPic = null;
// わくの真ん中（%）を、拡大の中心に直す。端の方でも、わくで囲んだ所がそのまま最初の1枚になる
const ssOrg = (v) => { const h = 50 / SS_ZOOM[0]; return Math.max(0, Math.min(100, ((v - h) / (100 - 2 * h)) * 100)); };
const ssDrop = () => { ssPic = null; };
function ssInit(again) { ssDrop(); S.game.doer = -1; S.game.ss = { phase: "intro", round: 0 }; if (again) ssRound(); }
function ssRound() {
  const g = S.game, ss = g.ss;
  ssDrop();
  ss.round++; g.turn = ss.round; ss.who = (ss.round - 1) % S.members.length; ss.z = 0; ss.cx = 50; ss.cy = 50; ss.err = ""; ss.losers = []; ss.msg = "";
  ss.phase = "hand"; g.doer = ss.who; g.phase = "play"; g.gacha = [];
}
async function ssLoad(file) {
  const g = S.game, ss = g?.ss;
  if (!file || !ss) return;
  const u = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = u; await img.decode();
    const r = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement("canvas");
    cv.width = Math.round(img.naturalWidth * r); cv.height = Math.round(img.naturalHeight * r);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    if (S.game?.ss !== ss) return;
    ssPic = cv.toDataURL("image/jpeg", 0.88); ss.err = ""; ss.cx = 50; ss.cy = 50; ss.phase = "aim"; play("chin");
  } catch { ss.err = "写真を読めへんかった。もう1回撮ってな"; }
  URL.revokeObjectURL(u);
  if (S.game?.ss === ss && S.screen === "sessha") render(true);
}
const ssImg = (ss, z, act = "") => `<div class="ss-pic" ${act ? `data-act="${act}"` : ""}><img src="${ssPic}" alt="${act ? "撮った写真" : "拡大した写真"}" draggable="false" style="transform-origin:${ssOrg(ss.cx)}% ${ssOrg(ss.cy)}%;transform:scale(${z})">${act ? `<i class="ss-aim" style="left:${ss.cx}%;top:${ss.cy}%;width:${(100 / SS_ZOOM[0]).toFixed(1)}%;height:${(100 / SS_ZOOM[0]).toFixed(1)}%"></i>` : ""}</div>`;
const ssCam = (label, cls = "big") => `<label class="${cls} ss-cam">${ICON.cam || ""}<span>${label}</span><input type="file" accept="image/*" capture="environment" data-ss="1" aria-label="${label}"></label>`;
function vSessha() {
  const g = S.game, ss = g.ss;
  if (ss.phase === "intro") return vIntroStage("sessha", { extra: `<p class="ng-lv">人の顔と、ほかのお客さんは撮らんといてな。写真は1問ごとに消して、どこにも送らへん</p>`, btn: "1問目へ", act: "ssStart" });
  if (ss.phase === "batsu") return stageWrap(vCard(), roundEnd("ssAccept", true));
  if (["aim", "quiz"].includes(ss.phase) && !ssPic) { ss.phase = "hand"; ss.z = 0; } // 1手戻した時、写真はもう無い
  switch (ss.phase) {
    case "hand": return stageWrap(`<div class="odai mode-card center" id="card"><p class="prog">接写クイズ・第${ss.round}問</p>${bigWho(ss.who, "が撮る人")}
        <p class="hand-note">ほかの人は目をつぶってな。<br>近くの物を1つ、10cmくらいまで寄って撮る</p>${ss.err ? `<p class="kt-rule">${esc(ss.err)}</p>` : ""}<p class="how-note">人の顔・ほかのお客さん・名前や番号が書いてある物は撮らん</p></div>`,
      ssCam("カメラを開く"));
    case "aim": return stageWrap(`<div class="odai mode-card center" id="card"><p class="prog">${mName(ss.who)}だけ見て</p>${ssImg(ss, 1, "ssAim")}
        <p class="hand-note">写真を押すと、最初に見せる所（黄色のわく）が動く</p></div>`,
      `<div class="row2">${ssCam("撮り直す", "ghost")}<button class="big" data-act="ssGo">これで出す</button></div>`);
    case "quiz": {
      const last = ss.z >= SS_ZOOM.length - 1;
      return stageWrap(`<div class="odai mode-card center" id="card"><p class="prog">第${ss.round}問・これ何？（${ss.z + 1}/${SS_ZOOM.length}）</p>${ssImg(ss, SS_ZOOM[ss.z])}
          <p class="hand-note">${ss.z === 0 ? `この1枚で当てられたら ${mName(ss.who)} が罰` : last ? "これで全体。最後のチャンス" : "わかった人から言うてな"}</p></div>`,
        last ? `<div class="ss-end"><button class="big" data-act="ssHit">当たった！</button><div class="row2"><button class="ghost" data-act="ssNone">誰もわからん</button><button class="ghost" data-act="ssBad">これは無理やろ</button></div></div>`
          : `<div class="row2"><button class="ghost" data-act="ssOut">もうちょっと引く</button><button class="big" data-act="ssHit">当たった！</button></div>`);
    }
    case "result": return stageWrap(`<div class="odai mode-card center ${ss.losers.length ? "batsu" : ""}" id="card"><p class="prog">第${ss.round}問の結果</p>
        <p class="ng-lead">${ss.msg}</p><p class="vote-rule mid5 ${ss.losers.length ? "bad" : "good"}">${ss.sub}</p><p class="how-note">写真はもう消した</p></div>`,
      ss.losers.length ? `<button class="big has-pen" data-act="ssGacha">${ss.losers.length > 2 ? `${ss.losers.length}人` : ss.losers.map(mName).join("・")}に罰ガチャ</button>` : roundEnd("ssAgain"));
  }
  return "";
}
function ssEnd(losers, msg, sub) { const g = S.game, ss = g.ss; ssDrop(); ss.losers = losers; ss.msg = msg; ss.sub = sub; ss.phase = "result"; g.doer = -1; play(losers.length ? "buzzer" : "fanfare"); vib(losers.length ? 60 : 30); render(true); }
document.addEventListener("change", (e) => { if (e.target?.dataset?.ss) { const f = e.target.files?.[0]; ssLoad(f); e.target.value = ""; } });

// ===== 逆さまものまね =====
// 1人がお題を録る → 逆さまに流す → 次の人がまねして録る → それをまた逆さまに。声はこの変数だけに置いて、その回で消す
const GY_SEC = 4;
let gyA = null, gyB = null, gySrc = null, gyRec = null;
const gyStop = () => { try { gySrc?.stop(); } catch {} gySrc = null; };
function gyDrop() { gyStop(); gyRec = null; gyA = gyB = null; }
function gyInit(again) { gyDrop(); S.game.doer = -1; S.game.gy = { phase: "intro", round: 0 }; if (again) gyRound(); }
function gyRound() {
  const g = S.game, gy = g.gy, n = S.members.length;
  gyDrop();
  gy.round++; g.turn = gy.round; gy.a = (gy.round - 1) % n; gy.b = gy.round % n; gy.err = ""; gy.word = draw("gyaku_" + S.level, DATA.gyaku[S.level]);
  gy.phase = "handA"; g.doer = gy.a; g.phase = "play"; g.gacha = [];
}
// 前後の無音を切って、大きさをそろえる。声が入ってへんかったら null
function gyClean(chunks, rate) {
  const len = chunks.reduce((s, c) => s + c.length, 0), x = new Float32Array(len);
  let o = 0; for (const c of chunks) { x.set(c, o); o += c.length; }
  let pk = 0; for (const v of x) { const a = Math.abs(v); if (a > pk) pk = a; }
  if (pk < 0.02) return null;
  const th = pk * 0.08, pad = Math.round(rate * 0.06);
  let s = 0, e = len - 1;
  while (s < e && Math.abs(x[s]) < th) s++;
  while (e > s && Math.abs(x[e]) < th) e--;
  s = Math.max(0, s - pad); e = Math.min(len, e + pad);
  if (e - s < rate * 0.15) return null;
  const out = x.slice(s, e), k = 0.9 / pk;
  for (let i = 0; i < out.length; i++) out[i] *= k;
  return { x: out, rate };
}
async function gyRecord(which) {
  const g = S.game, gy = g.gy;
  if (gy.busy) return;
  gyStop(); gy.busy = true;
  const ok = await vcAsk();
  gy.busy = false;
  if (S.game?.gy !== gy || S.screen !== "gyaku") { vcRelease(); return; }
  if (!ok) { gy.err = "マイクが使えへん。スマホの設定でマイクを許可してな"; render(); return; }
  const ctx = vcMic.ctx, node = ctx.createScriptProcessor(4096, 1, 1), chunks = [];
  node.onaudioprocess = (e) => { if (gyRec === rec && !clockPausedAt) chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
  vcMic.src.connect(node); node.connect(ctx.destination); // 出口につながんと動かへんブラウザがある（音は出さへん）
  const rec = { stop: () => {
    if (gyRec !== rec) return;
    gyRec = null; clearInterval(gy.t); node.onaudioprocess = null;
    try { vcMic.src?.disconnect(node); node.disconnect(); } catch {}
    vcRelease(); // 録り終わったらマイクは閉じる（開けたままやと音が小さくなるスマホがある）
    if (S.game?.gy !== gy) return;
    const a = gyClean(chunks, ctx.sampleRate);
    if (!a) { gy.err = "声が入ってへんかった。もうちょい大きい声で"; gy.phase = which === "a" ? "handA" : "listen"; render(true); return; }
    gy.err = "";
    if (which === "a") { gyA = a; gy.phase = "listen"; g.doer = gy.b; } else { gyB = a; gy.phase = "judge"; g.doer = -1; }
    play("pinpon"); render(true);
  } };
  gyRec = rec; gy.err = ""; gy.phase = which === "a" ? "recA" : "recB"; render(true); vib(20);
  ngClock(gy, GY_SEC, "gyClock", () => rec.stop());
}
function gyPlay(a, rev) {
  const ctx = SFX.ctx(); if (!a || !ctx) return;
  gyStop();
  if (ctx.state !== "running") ctx.resume?.();
  const buf = ctx.createBuffer(1, a.x.length, a.rate), d = buf.getChannelData(0);
  if (rev) for (let i = 0, n = a.x.length; i < n; i++) d[i] = a.x[n - 1 - i]; else d.set(a.x);
  gySrc = ctx.createBufferSource(); gySrc.buffer = buf; gySrc.connect(ctx.destination); gySrc.start();
}
function vGyaku() {
  const g = S.game, gy = g.gy;
  if (gy.phase === "intro") return vIntroStage("gyaku", { extra: `<p class="ng-lv">声を数秒だけ録る。その回が終わったら消して、どこにも送らへん。次にマイクの許可を聞かれる</p>`, btn: "1回目へ", act: "gyStart" });
  if (gy.phase === "batsu") return stageWrap(vCard(), roundEnd("gyAccept", true));
  if ((["listen", "judge"].includes(gy.phase) && !gyA) || (gy.phase === "judge" && !gyB) || (/^rec/.test(gy.phase) && !gyRec)) { gy.phase = "handA"; g.doer = gy.a; } // 1手戻した時、声はもう無い
  const err = gy.err ? `<p class="kt-rule">${esc(gy.err)}</p>` : "", word = `<p class="ar-big dd-word"><b style="${ddFit(gy.word)}">${esc(gy.word)}</b></p>`;
  const rec = (who, note) => stageWrap(`<div class="odai mode-card center" id="card"><p class="prog">録ってる… <b id="gyClock" class="nz-clock">${clockTxt(gy.left ?? GY_SEC)}</b></p>${bigWho(who, "の声を録ってる")}${note}<p class="hand-note">スマホの下に向かって、はっきりと</p></div>`, `<button class="big" data-act="gyStop">言い終わった</button>`);
  switch (gy.phase) {
    case "handA": return stageWrap(`<div class="odai mode-card center" id="card"><p class="prog">逆さまものまね・${gy.round}回目</p>${bigWho(gy.a, "が録る人")}<small class="dd-lbl">お題</small>${word}
        <p class="hand-note">押したらすぐ、声に出して言うてな</p>${err}</div>`, `<button class="big" data-act="gyRecA">お題を言う（録る）</button>`);
    case "recA": return rec(gy.a, word);
    case "listen": return stageWrap(`<div class="odai mode-card center" id="card"><p class="prog">まねする番</p>${bigWho(gy.b, "がまねする人")}
        <button class="gy-play" data-act="gyHearRev">${ICON.play || ""}<span>逆さまの音を聞く</span></button><p class="hand-note">聞こえた通りに、声でまねしてな。何回聞いてもOK</p>${err}</div>`,
      `<button class="big" data-act="gyRecB">まねする（録る）</button>`);
    case "recB": return rec(gy.b, "");
    case "judge": return stageWrap(`<div class="odai mode-card center" id="card"><p class="prog">${mName(gy.b)}のまねを、ひっくり返すと…</p>
        <button class="gy-play" data-act="gyHearB">${ICON.play || ""}<span>ひっくり返して聞く</span></button>
        <button class="text-btn" data-act="gyHearA">元の声も聞く</button><small class="dd-lbl">お題</small>${word}<p class="hand-note">みんなで決めてな。元の言葉に聞こえた？</p></div>`,
      `<div class="row2"><button class="big has-pen" data-act="gyJudge" data-v="ng" ${gy.heard ? "" : "disabled"}>聞こえへん</button><button class="big" data-act="gyJudge" data-v="ok" ${gy.heard ? "" : "disabled"}>聞こえた！</button></div>`);
    case "result": return stageWrap(`<div class="odai mode-card center ${gy.ok ? "" : "batsu"}" id="card"><p class="prog">お題は「${esc(gy.word)}」</p><p class="ar-big"><b class="nw">${gy.ok ? "お見事！" : "ざんねん"}</b></p>
        <p class="vote-rule mid5 ${gy.ok ? "good" : "bad"}">${gy.ok ? `${mName(gy.b)}はセーフ` : `${mName(gy.b)}が罰`}</p><p class="how-note">声はもう消した</p></div>`,
      gy.ok ? roundEnd("gyAgain") : `<button class="big has-pen" data-act="gyGacha">${mName(gy.b)}に罰ガチャ</button>`);
  }
  return "";
}

// ===== いまどこ？ =====
// 場所を選ぶと、合わへん遊びを一覧・おすすめ・メドレーから外す。朝5時になったら選び直し。表は src/data/place.json
const PLACE = DATA.place, plDay = () => new Date(Date.now() - 5 * 3600000).toDateString();
S.place = (() => { const v = store.get("nd_place", null); return v && v.day === plDay() && PLACE.hide[v.v] ? v.v : ""; })();
const placeNg = (m) => (S.place && PLACE.hide[S.place]?.[m]) || "";
function vPlace(deep) {
  const hid = MODE_LIST.filter((x) => (x.cat !== "deep" || deep) && placeNg(x.m));
  return `<section class="place-box" aria-label="いまどこ？"><p class="h2">いまどこ？</p>
    <div class="place-row" role="group" aria-label="場所">${PLACE.list.map(([k, t]) => `<button data-act="placePick" data-v="${k}" aria-pressed="${S.place === k}">${t}</button>`).join("")}</div>
    ${S.place && hid.length ? `<button class="place-note" data-act="placeOpen" aria-expanded="${!!S.placeOpen}">合わへん${hid.length}こを隠してる<b>${S.placeOpen ? "とじる" : "見る"}</b></button>${S.placeOpen ? `<ul class="place-list">${hid.map((x) => `<li><b>${esc(MODE_NAME[x.m])}</b><span>${esc(placeNg(x.m))}</span></li>`).join("")}</ul>` : ""}` : S.place ? `<p class="note">ここなら全部遊べる</p>` : ""}</section>`;
}

function newClick5(act, b, g, i, e) {
  switch (act) {
    case "placePick": S.place = S.place === b.dataset.v ? "" : b.dataset.v; S.placeOpen = false; store.set("nd_place", { v: S.place, day: plDay() }); play("tick"); render(); return true;
    case "placeOpen": S.placeOpen = !S.placeOpen; render(); return true;
    // チンチロ
    case "ccStart": skAsk().finally(() => { if (S.game?.cc === g.cc && g.cc.phase === "intro") { ccRound(); render(true); } }); return true;
    case "ccThrow": ccThrow(); return true;
    case "ccNext": {
      const cc = g.cc;
      if (cc.k + 1 < S.members.length) { cc.k++; ccTurn(); play("flip"); render(true); return true; }
      const v = cc.res.map((r) => r.v), min = Math.min(...v);
      cc.losers = min === Math.max(...v) ? [] : S.members.map((_, k) => k).filter((k) => v[k] === min);
      if (v.includes(300)) sealHit("chin");
      g.doer = -1; cc.phase = "rank"; play(cc.losers.length ? "buzzer" : "fanfare"); render(true); return true;
    }
    case "ccGacha": startGacha([...g.cc.losers], g.cc.losers.some((k) => g.cc.res[k].v < 0) ? 2 : 1, "chin", g.cc); render(true); return true;
    case "ccAccept": applyAdds(); g.gacha = []; ccRound(); render(true); return true;
    case "ccAgain": ccRound(); render(true); return true;
    // 接写クイズ
    case "ssStart": case "ssAgain": ssRound(); render(true); return true;
    case "ssAim": {
      const r = b.getBoundingClientRect(), h = 50 / SS_ZOOM[0];
      const p = (v) => Math.round(Math.max(h, Math.min(100 - h, v * 100)));
      if (!e?.clientX) return true;
      g.ss.cx = p(S.flip ? 1 - (e.clientX - r.left) / r.width : (e.clientX - r.left) / r.width); g.ss.cy = p(S.flip ? 1 - (e.clientY - r.top) / r.height : (e.clientY - r.top) / r.height);
      render(); return true;
    }
    case "ssGo": g.ss.phase = "quiz"; g.ss.z = 0; g.doer = -1; play("jan"); render(true); return true;
    case "ssOut": { const ss = g.ss; ss.z = Math.min(SS_ZOOM.length - 1, ss.z + 1); play("flip"); render(); return true; }
    case "ssHit": { const ss = g.ss; if (ss.z === 0) ssEnd([ss.who], "簡単すぎた", `最初の1枚で当てられた ${mName(ss.who)} が罰`); else { sealHit("sessha"); ssEnd([], "正解！", "ちょうどええ問題やった。みんなセーフ"); } return true; }
    case "ssNone": ssEnd(othersOf(g.ss.who), "誰もわからん", `${mName(g.ss.who)}の勝ち。当てる側が罰`); return true;
    case "ssBad": ssEnd([g.ss.who], "これは無理", `全体を見てもわからん写真を撮った ${mName(g.ss.who)} が罰`); return true;
    case "ssGacha": startGacha([...g.ss.losers], 1, "sessha", g.ss); render(true); return true;
    case "ssAccept": applyAdds(); g.gacha = []; ssRound(); render(true); return true;
    // 逆さまものまね
    case "gyStart": case "gyAgain": gyRound(); render(true); return true;
    case "gyRecA": gyRecord("a"); return true;
    case "gyRecB": g.gy.heard = false; gyRecord("b"); return true;
    case "gyStop": gyRec?.stop(); return true;
    case "gyHearRev": gyPlay(gyA, true); return true;
    case "gyHearA": gyPlay(gyA, false); return true;
    case "gyHearB": gyPlay(gyB, true); if (!g.gy.heard) { g.gy.heard = true; render(); } return true;
    case "gyJudge": { const gy = g.gy; gy.ok = b.dataset.v === "ok"; gyDrop(); if (gy.ok) sealHit("gyaku"); gy.phase = "result"; g.doer = -1; play(gy.ok ? "fanfare" : "buzzer"); vib(gy.ok ? 30 : 60); render(true); return true; }
    case "gyGacha": startGacha([g.gy.b], 1, "gyaku", g.gy); render(true); return true;
    case "gyAccept": applyAdds(); g.gacha = []; gyRound(); render(true); return true;
  }
  return false;
}
