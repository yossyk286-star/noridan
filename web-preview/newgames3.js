// ---------- 前に選んだ新しい遊び（12/16 第1・2弾とOpusの案から）：どっち派？・どのへん？・なぞの話 ----------
// script.js の startMode から *Init、views.js の VIEWS から v*、クリックは newClick3 で受ける

const dotchiKey = () => (dateOn() ? "date" : S.level);
const othersOf = (h) => S.members.map((_, k) => k).filter((k) => k !== h);
// 2択のボタンの字：長い言葉は縮めて1つの言葉を折らん
const dcFit = (t) => { const n = Math.max(1, [...String(t)].length); return n <= 4 ? "" : `font-size:max(13px, min(26px, 5.6vw, calc((50vw - 76px) / ${n})))`; };
const pickName = (list) => (list.length === S.members.length - 1 && S.members.length > 2 ? "答えた人みんな" : list.map(mName).join("・"));

// ===== どっち派？ =====
// 2択を1人ずつこっそり選ぶ。少ない方が罰。罰の前に30秒「なんでそっち？」を話して、説得できたら罰なし。2人の時は罰なし
const DC_TALK = 30;
function dcInit(again) { S.game.doer = -1; S.game.dc = { phase: "intro", round: 0 }; if (again) dcRound(); }
function dcRound() {
  const g = S.game, dc = g.dc, n = S.members.length;
  dc.round++; g.turn = dc.round;
  const key = dotchiKey();
  dc.q = draw("dotchi_" + key, DATA.dotchi[key] || DATA.dotchi.futsu);
  dc.start = (dc.round - 1) % n; dc.k = 0; dc.ans = Array(n).fill(-1); dc.persuaded = false;
  dc.phase = "hand"; g.doer = dc.start; g.phase = "play"; g.gacha = [];
}
const dcWho = (dc) => (dc.start + dc.k) % S.members.length;
// 少ない方の人たち（同じ数・全員同じなら空）
function dcMinor(dc) {
  const a = dc.ans.filter((x) => x === 0).length, b = dc.ans.filter((x) => x === 1).length;
  if (a === b || !a || !b) return [];
  const lo = a < b ? 0 : 1;
  return dc.ans.map((x, i) => (x === lo ? i : -1)).filter((i) => i >= 0);
}
function vDotchi() {
  const g = S.game, dc = g.dc, n = S.members.length;
  if (dc.phase === "intro") return vIntroStage("dotchi", { extra: lvBox(dateOn() ? "2人用のお題になる" : "上げるほど恋愛・本音のお題が混ざる。夜でも下ネタはなし", false) + (n === 2 ? `<p class="hand-note">2人の時は罰なし。ちがったら「なんでそっち？」を話すだけ</p>` : ""), btn: "1問目へ", act: "dcStart" });
  if (dc.phase === "batsu") return stageWrap(vCard(), roundEnd("dcAccept", true));
  const [q, A, B] = dc.q, W = dcWho(dc);
  switch (dc.phase) {
    case "hand": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">どっち派？・第${dc.round}問　${dc.k + 1}/${n}人目</p>${bigWho(W, "の番")}
      <p class="hand-note">スマホを${mName(W)}に渡して。<br>ほかの人は画面を見たらアカン</p></div>`,
      `<button class="big" data-act="dcSee">${mName(W)}です。選ぶ</button>`);
    case "pick": return stageWrap(`<div class="odai mode-card" id="card">
      <div class="head"><span class="prog">どっち派？・第${dc.round}問</span><span class="meta">${mName(W)}の番</span></div>
      <p class="txt dc-q" style="font-size:${fitSize(q, false, 0.8)}"><span>${esc(q)}</span></p>
      <div class="dc-ch">${[A, B].map((t, k) => `<button class="dc-opt" data-act="dcPick" data-v="${k}" style="${dcFit(t)}">${esc(t)}</button>`).join("")}</div>
      <p class="how-note">こっそり押してな。押したらすぐ次の人の画面になる<br>${n === 2 ? "2人の時は罰なし" : "少ない方が罰。同じ数・全員同じならみんなセーフ"}</p></div>`,
      waitBar("押したら次の人へ"));
    case "reveal": {
      const lo = dcMinor(dc), cnt = [0, 1].map((k) => dc.ans.filter((x) => x === k).length);
      const bar = (k) => `<div class="dc-bar ${lo.length && dc.ans[lo[0]] === k ? "lo" : ""}"><span>${esc([A, B][k])}</span><i style="--w:${Math.round((cnt[k] / n) * 100)}%"></i><b>${cnt[k]}人</b><small>${dc.ans.map((x, i) => (x === k ? esc(S.members[i].name) : "")).filter(Boolean).join("・")}</small></div>`;
      const head = `<p class="prog">どっち派？・結果</p><p class="txt dc-q sm"><span>${esc(q)}</span></p>${bar(0)}${bar(1)}`;
      if (n === 2) return stageWrap(`<div class="odai mode-card center" id="card">${head}
        <p class="vote-rule good">${cnt[0] === 1 ? "分かれた！「なんでそっち？」を話してな" : "息ぴったり！"}</p><p class="hand-note">2人の時は罰なし</p></div>`, roundEnd("dcNext"));
      if (!lo.length) return stageWrap(`<div class="odai mode-card center" id="card">${head}
        <p class="vote-rule good">${cnt[0] === cnt[1] ? "同じ数！みんなセーフ" : "全員同じ！みんなセーフ"}</p></div>`, roundEnd("dcNext"));
      return stageWrap(`<div class="odai mode-card center batsu" id="card">${head}
        <p class="vote-rule bad">少ない方は ${lo.map((i) => `<span class="nw">${mName(i)}</span>`).join("・")}</p>
        <p class="hand-note">${lo.map((i) => `<span class="nw">${mName(i)}</span>`).join("・")}は、罰の前に「なんでそっち？」を${DC_TALK}秒で話して。<br>多い方の誰か1人でも説得されたら罰なし</p>
        <button class="ya-swap" data-act="dcTalk">${ICON.play}${DC_TALK}秒はかる</button></div>`,
        `<div class="row2"><button class="big ghost" data-act="dcSafe">説得された！</button><button class="big has-pen" data-act="dcGacha">罰ガチャへ</button></div>`);
    }
    case "talk": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">「なんでそっち？」</p><p class="ar-big ng-clock"><b id="dcClock">${clockTxt(dc.left ?? DC_TALK)}</b></p>
      <p class="hand-note">${dcMinor(dc).map(mName).join("・")}がしゃべる番。<br>多い方は黙って聞く</p></div>`,
      `<div class="row2"><button class="big ghost" data-act="dcSafe">説得された！</button><button class="big has-pen" data-act="dcGacha">罰ガチャへ</button></div>`);
    case "safe": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">どっち派？・第${dc.round}問</p><p class="ar-big"><b>セーフ</b></p>
      <p class="vote-rule good">説得成功！罰なし</p></div>`, roundEnd("dcNext"));
  }
  return "";
}

// ===== どのへん？ =====
// 左右に言葉があるメーター。出題者だけ的（0〜100）を見て、その場所をあらわす「もの」を1つだけ言う。みんなで相談して針を合わせる
// 10以内＝出題者に1点・罰なし／20以上ずれ＝出題者が罰／それ以外＝答えた人が罰
const DH_WIN = 10, DH_FAR = 20;
function dhInit(again) { S.game.doer = -1; S.game.dh = { phase: "intro", round: 0, pts: Array(S.members.length).fill(0) }; if (again) dhRound(); }
function dhPair() {
  const pool = S.level === "jigoku" && !dateOn() ? [...DATA.donohen.all, ...DATA.donohen.jigoku] : DATA.donohen.all;
  return draw("donohen_" + (S.level === "jigoku" && !dateOn() ? "j" : "a"), pool);
}
function dhRound() {
  const g = S.game, dh = g.dh, n = S.members.length;
  dh.round++; g.turn = dh.round;
  dh.host = (dh.round - 1) % n; dh.pair = dhPair();
  dh.target = 5 + Math.floor(Math.random() * 91); dh.guess = 50;
  dh.phase = "hand"; g.doer = dh.host; g.phase = "play"; g.gacha = [];
}
const dhMeter = (dh, { target = false, guess = false } = {}) => `<div class="dh-ends"><span>${esc(dh.pair[0])}</span><span>${esc(dh.pair[1])}</span></div>
  <div class="dh-meter" role="img" aria-label="${target ? `的は${dh.target}` : ""}${guess ? ` みんなの答えは${dh.guess}` : ""}">
    ${target ? `<i class="dh-zone" style="--l:${Math.max(0, dh.target - DH_WIN)}%;--r:${Math.min(100, dh.target + DH_WIN)}%"></i><i class="dh-pin t" style="--x:${dh.target}%"><b>${dh.target}</b></i>` : ""}
    ${guess ? `<i class="dh-pin g" style="--x:${dh.guess}%"><b>${dh.guess}</b></i>` : ""}</div>`;
function vDonohen() {
  const g = S.game, dh = g.dh, H = dh.host;
  if (dh.phase === "intro") return vIntroStage("donohen", { extra: lvBox("地獄にすると恋愛・本音のメーターが混ざる", false), btn: "1問目へ", act: "dhStart" });
  if (dh.phase === "batsu") return stageWrap(vCard(), roundEnd("dhAccept", true));
  switch (dh.phase) {
    case "hand": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">どのへん？・第${dh.round}問</p>${bigWho(H, "が出題者")}
      <p class="hand-note">スマホを${mName(H)}に渡して。<br>ほかの人は画面を見たらアカン</p></div>`,
      `<button class="big" data-act="dhSee">${mName(H)}です。的を見る</button>`);
    case "see": return stageWrap(`<div class="odai mode-card" id="card">
      <p class="prog">${mName(H)}だけ見て</p>${dhMeter(dh, { target: true })}
      <p class="ng-lead dh-at">的は <b>${dh.target}</b></p>
      <p class="how-note">この場所をあらわす「もの」を1つだけ言うてな。<br>例：「${esc(dh.pair[2])}」なら${esc(dh.pair[0])}寄り、「${esc(dh.pair[3])}」なら${esc(dh.pair[1])}寄り</p>
      <button class="ya-swap" data-act="dhSwap">${ICON.flip}メーターを変える</button></div>`,
      `<button class="big" data-act="dhGo">言うた → 隠してみんなに渡す</button>`);
    case "guess": return stageWrap(`<div class="odai mode-card" id="card">
      <p class="prog">${mName(H)}のヒントは、どのへん？</p>${dhMeter(dh, { guess: true })}
      <label class="dh-range"><span class="sr">針の場所</span><input type="range" min="0" max="100" step="1" value="${dh.guess}" id="dhRange" aria-label="針の場所"></label>
      <div class="dh-step"><button data-act="dhNudge" data-v="-5" aria-label="5つ左へ">−5</button><button data-act="dhNudge" data-v="-1" aria-label="1つ左へ">−1</button><b id="dhVal">${dh.guess}</b><button data-act="dhNudge" data-v="1" aria-label="1つ右へ">+1</button><button data-act="dhNudge" data-v="5" aria-label="5つ右へ">+5</button></div>
      <p class="how-note">みんなで相談して針を合わせてな。${mName(H)}はしゃべったらアカン</p></div>`,
      `<button class="big" data-act="dhLock">これで決定</button>`);
    case "result": {
      const diff = Math.abs(dh.target - dh.guess), win = diff <= DH_WIN, far = diff >= DH_FAR;
      const losers = win ? [] : far ? [H] : othersOf(H);
      return stageWrap(`<div class="odai mode-card center ${win ? "" : "batsu"}" id="card">
        <p class="prog">答え合わせ</p>${dhMeter(dh, { target: true, guess: true })}
        <p class="ar-big">ずれ <b>${diff}</b></p>
        <p class="vote-rule ${win ? "good" : "bad"}">${win ? `ぴったり！${mName(H)}に1点・罰なし` : far ? `ずれすぎ！ヒントを出した${mName(H)}が罰` : `おしい！${pickName(losers)}が罰`}</p>
        <p class="hand-note">10以内＝出題者に1点／20以上ずれ＝出題者が罰／それ以外＝針を合わせたみんなが罰</p></div>`,
        win ? `<button class="big" data-act="dhNext">次の問題（出題者：${mName(dh.round % S.members.length)}）</button>` : `<button class="big has-pen" data-act="dhGacha">${pickName(losers)}に罰ガチャ</button>`);
    }
  }
  return "";
}

// ===== なぞの話 =====
// 出題者だけ本当の話を見る。みんなは「はい・いいえ」で答えられる質問をして当てる。5分・ヒント2つ。当てられへんかったら出題者以外みんな罰
const NZ_SEC = 300;
function nzInit(again) { S.game.doer = -1; S.game.nz = { phase: "intro", round: 0 }; if (again) nzRound(); }
function nzRound() {
  const g = S.game, nz = g.nz, n = S.members.length;
  nz.round++; g.turn = nz.round;
  nz.host = (nz.round - 1) % n; nz.item = draw("nazo", DATA.nazo.list);
  nz.cnt = { y: 0, n: 0, x: 0 }; nz.last = ""; nz.hint = 0; nz.showA = false; nz.left = NZ_SEC;
  nz.phase = "hand"; g.doer = nz.host; g.phase = "play"; g.gacha = [];
}
function vNazo() {
  const g = S.game, nz = g.nz, H = nz.host, it = nz.item;
  if (nz.phase === "intro") return vIntroStage("nazo", { btn: "1問目へ", act: "nzStart" });
  if (nz.phase === "batsu") return stageWrap(vCard(), roundEnd("nzAccept", true));
  const total = nz.cnt.y + nz.cnt.n + nz.cnt.x;
  switch (nz.phase) {
    case "hand": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">なぞの話・第${nz.round}問</p>${bigWho(H, "が出題者")}
      <p class="hand-note">スマホを${mName(H)}に渡して。<br>ほかの人は画面を見たらアカン</p></div>`,
      `<button class="big" data-act="nzSee">${mName(H)}です。問題を見る</button>`);
    case "see": return stageWrap(`<div class="odai mode-card" id="card">
      <p class="prog">${mName(H)}だけ見て</p><small class="dd-lbl">問題</small>
      <p class="txt nz-q"><span>${esc(it.q)}</span></p>
      <small class="dd-lbl">本当の話（${mName(H)}だけ）</small>
      ${nz.showA ? `<p class="nz-a">${esc(it.a)}</p>` : `<button class="nz-cover" data-act="nzShowA">${ICON.eye || ""}押して答えを見る</button>`}
      <button class="ya-swap" data-act="nzSwap">${ICON.flip}問題を変える</button></div>`,
      `<button class="big" data-act="nzGo" ${nz.showA ? "" : "disabled"}>${nz.showA ? "覚えた、問題をみんなに見せる" : "先に答えを見てな"}</button>`);
    case "ask": return stageWrap(`<div class="odai mode-card" id="card">
      <div class="head"><span class="prog">なぞの話・質問 ${total}回</span><span class="meta"><b id="nzClock" class="nz-clock ${nz.left <= 10 ? "last10" : ""}">${clockTxt(nz.left)}</b></span></div>
      <p class="txt nz-q sm"><span>${esc(it.q)}</span></p>
      <p class="how-note">${mName(H)}は「はい・いいえ・関係ない」だけで答える。答えたらボタンを押して数えてな${nz.last ? `<br>さっきの答え：<b>${nz.last}</b>` : ""}</p>
      ${nz.hint ? `<ol class="nz-hints">${it.h.slice(0, nz.hint).map((h) => `<li>${esc(h)}</li>`).join("")}</ol>` : ""}
      <div class="dd-ans"><button class="y" data-act="nzAns" data-v="y">はい <small>${nz.cnt.y}</small></button><button class="n" data-act="nzAns" data-v="n">いいえ <small>${nz.cnt.n}</small></button><button class="m" data-act="nzAns" data-v="x">関係ない <small>${nz.cnt.x}</small></button></div></div>`,
      `<div class="row2"><button class="big ghost" data-act="nzHint" ${nz.hint >= it.h.length ? "disabled" : ""}>ヒント（あと${it.h.length - nz.hint}）</button><button class="big" data-act="nzHit">当てた！</button></div>`);
    case "hitWho": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">本当の話</p><p class="nz-a">${esc(it.a)}</p><p class="ng-lead">当てたのは誰？</p>
      <div class="vc-pick big2">${othersOf(H).map((i) => `<button class="vc-name" style="--mc:${colorOf(i)}" data-act="nzWho" data-i="${i}">${esc(S.members[i].name)}</button>`).join("")}</div></div>`,
      `<button class="ghost" data-act="nzBack">まだ当ててへん</button>`);
    case "hit": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">なぞの話・第${nz.round}問</p><p class="ar-big"><b>${total}</b>回の質問で正解</p>
      <p class="vote-rule good">${mName(nz.winner)}の勝ち！${nz.hint ? `（ヒント${nz.hint}つ）` : ""}</p></div>`,
      `<button class="big" data-act="nzNext">次の問題（出題者：${mName(nz.round % S.members.length)}）</button>`);
    case "lose": return stageWrap(`<div class="odai mode-card center batsu" id="card">
      <p class="prog">時間切れ</p><p class="nz-a">${esc(it.a)}</p>
      <p class="vote-rule bad">${mName(H)}の勝ち。当てられへんかったみんなが罰</p></div>`,
      `<button class="big has-pen" data-act="nzGacha">${pickName(othersOf(H))}に罰ガチャ</button>`);
  }
  return "";
}
function nzClockStart(nz) { ngClock(nz, nz.left, "nzClock", () => { if (S.game?.nz === nz && nz.phase === "ask") { nz.phase = "lose"; play("buzzer"); vib(80); render(true); } }); }

function newClick3(act, b, g, i) {
  switch (act) {
    // どっち派？
    case "dcStart": dcRound(); render(true); return true;
    case "dcSee": g.dc.phase = "pick"; render(true); return true;
    case "dcPick": {
      const dc = g.dc, n = S.members.length;
      dc.ans[dcWho(dc)] = +b.dataset.v; play("pop"); vib(15);
      dc.k++;
      if (dc.k >= n) { dc.phase = "reveal"; g.doer = -1; play(dcMinor(dc).length ? "buzzer" : "pinpon"); }
      else { dc.phase = "hand"; g.doer = dcWho(dc); }
      render(true); return true;
    }
    case "dcTalk": g.dc.phase = "talk"; g.dc.left = DC_TALK; render(true); ngClock(g.dc, DC_TALK, "dcClock", () => { play("buzzer"); vib(60); }); return true;
    case "dcSafe": sealHit("dotchi"); clearInterval(g.dc.t); g.dc.phase = "safe"; play("fanfare"); render(true); return true;
    case "dcGacha": clearInterval(g.dc.t); startGacha(dcMinor(g.dc), 1, "dotchi", g.dc); render(true); return true;
    case "dcAccept": applyAdds(); g.gacha = []; dcRound(); render(true); return true;
    case "dcNext": dcRound(); render(true); return true;
    // どのへん？
    case "dhStart": dhRound(); render(true); return true;
    case "dhSee": g.dh.phase = "see"; render(true); return true;
    case "dhSwap": g.dh.pair = dhPair(); play("flip"); render(); return true;
    case "dhGo": g.dh.phase = "guess"; g.doer = -1; render(true); return true;
    case "dhNudge": { const dh = g.dh; dh.guess = Math.max(0, Math.min(100, dh.guess + +b.dataset.v)); play("tick"); render(); return true; }
    case "dhLock": { const dh = g.dh, d = Math.abs(dh.target - dh.guess); dh.phase = "result"; if (d <= 3) sealHit("donohen"); if (d <= DH_WIN) { dh.pts[dh.host]++; play("fanfare"); vib(30); } else play("buzzer"); render(true); return true; }
    case "dhGacha": { const dh = g.dh, d = Math.abs(dh.target - dh.guess); startGacha(d >= DH_FAR ? [dh.host] : othersOf(dh.host), 1, "donohen", dh); render(true); return true; }
    case "dhNext": dhRound(); render(true); return true;
    case "dhAccept": applyAdds(); g.gacha = []; dhRound(); render(true); return true;
    // なぞの話
    case "nzStart": nzRound(); render(true); return true;
    case "nzSee": g.nz.phase = "see"; render(true); return true;
    case "nzShowA": g.nz.showA = true; play("flip"); render(); return true;
    case "nzSwap": g.nz.item = draw("nazo", DATA.nazo.list); g.nz.showA = false; play("flip"); render(); return true;
    case "nzGo": g.nz.phase = "ask"; render(true); nzClockStart(g.nz); return true;
    case "nzAns": { const nz = g.nz, v = b.dataset.v; nz.cnt[v]++; nz.last = v === "y" ? "はい" : v === "n" ? "いいえ" : "関係ない"; play("tick"); vib(15); render(); return true; }
    case "nzHint": g.nz.hint = Math.min(g.nz.item.h.length, g.nz.hint + 1); play("flip"); render(); return true;
    case "nzHit": clearInterval(g.nz.t); g.nz.phase = "hitWho"; render(true); return true;
    case "nzBack": g.nz.phase = "ask"; render(true); nzClockStart(g.nz); return true;
    case "nzWho": sealHit("nazo"); clearInterval(g.nz.t); g.nz.winner = i; g.nz.phase = "hit"; play("fanfare"); vib(30); render(true); return true;
    case "nzNext": nzRound(); render(true); return true;
    case "nzGacha": startGacha(othersOf(g.nz.host), 1, "nazo", g.nz); render(true); return true;
    case "nzAccept": applyAdds(); g.gacha = []; nzRound(); render(true); return true;
  }
  return false;
}
// どのへん？の針（スライダー）は押すたびに描き直さず、数字と針だけ動かす
document.addEventListener("input", (e) => {
  if (e.target?.id !== "dhRange" || !S.game?.dh) return;
  const dh = S.game.dh; dh.guess = +e.target.value;
  const v = document.getElementById("dhVal"); if (v) v.textContent = dh.guess;
  const pin = document.querySelector(".dh-pin.g"); if (pin) { pin.style.setProperty("--x", dh.guess + "%"); pin.querySelector("b").textContent = dh.guess; }
});
