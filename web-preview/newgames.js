// ---------- 新しい3つ（案11 したことある？・案12 ひそひそ指名・案13 自己紹介ルーレット） ----------
// script.js の startMode から *Init、views.js の VIEWS から v*、クリックは newClick で受ける

// ===== 案11 したことある？ =====
// 番の人以外がこっそり「ある・ない」。番の人が「何人ある？」を当てる。外れたら番の人が罰。誰が押したかは出えへん
function arInit(again) { S.game.doer = -1; S.game.ar = { phase: "intro", round: 0 }; if (again) arRound(); }
function arRound() {
  const g = S.game, ar = g.ar, n = S.members.length;
  ar.round++; g.turn = ar.round;
  ar.guesser = (ar.round - 1) % n;
  ar.q = draw("aru_" + S.level, DATA.aru[S.level]);
  ar.order = S.members.map((_, k) => (ar.guesser + 1 + k) % n).filter((i) => i !== ar.guesser);
  ar.k = 0; ar.yes = 0; ar.guess = null; ar.phase = "q";
  g.doer = ar.guesser; g.phase = "play"; g.gacha = [];
}
function vAru() {
  const g = S.game, ar = g.ar, duo = S.members.length === 2;
  if (ar.phase === "intro") return vIntroStage("aru", { extra: lvBox("地獄度で質問の踏み込み方が変わる", false), btn: "1問目へ", act: "arStart" });
  if (ar.phase === "batsu") return stageWrap(vCard(), roundEnd("arAccept", true));
  const G = ar.guesser, qTxt = `<p class="txt" style="font-size:${fitSize(ar.q, false)}"><span>${esc(ar.q)}</span></p>`;
  const head = `<div class="head"><span class="who" style="--mc:${colorOf(G)}"><i></i><b>${mName(G)}</b><small>が当てる</small></span><span class="meta"><i class="tag">第${ar.round}問</i></span></div>`;
  switch (ar.phase) {
    case "q": return stageWrap(`<div class="odai mode-card ${S.anim ? "in" : ""}" id="card">${head}${qTxt}
      <p class="how-note">${duo ? `${mName(ar.order[0])}がこっそり「ある・ない」を押して、${mName(G)}が当てる` : `${mName(G)}以外が1人ずつこっそり「ある・ない」を押す。誰が押したかは出えへん`}</p></div>`,
      `<button class="big" data-act="arGo">こっそり答えてもらう</button><button class="ghost" data-act="arSkip">この質問はパス</button>`);
    case "hand": { const v = ar.order[ar.k]; return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">${ar.k + 1} / ${ar.order.length}</p>${bigWho(v, "の番")}
      <p class="hand-note">スマホを${mName(v)}に渡して。<br>ほかの人は画面を見たらアカン</p></div>`,
      `<button class="big" data-act="arHand">${mName(v)}です。答える</button>`); }
    case "ans": { const v = ar.order[ar.k]; return stageWrap(`<div class="odai mode-card" id="card">
      <div class="head"><span class="who" style="--mc:${colorOf(v)}"><i></i><b>${mName(v)}</b><small>の答え</small></span></div>
      ${qTxt}<div class="ar-ans"><button class="ar-yes" data-act="arAns" data-v="1">ある</button><button class="ar-no" data-act="arAns" data-v="0">ない</button></div></div>`,
      `<p class="hint">押したらすぐ次の人へ。どっちを押したかは出えへん</p>`); }
    case "guess": return stageWrap(`<div class="odai mode-card" id="card">${head}${qTxt}
      <p class="ng-lead">${duo ? `${mName(ar.order[0])}は、ある？ない？` : `${mName(G)}以外の${ar.order.length}人のうち、何人「ある」？`}</p>
      <p class="hand-note">スマホを${mName(G)}に戻して、声に出して当ててから押して</p>
      <div class="ar-nums ${ar.order.length > 6 ? "many" : ""}">${duo ? `<button data-act="arGuess" data-i="1">ある</button><button data-act="arGuess" data-i="0">ない</button>` : Array.from({ length: ar.order.length + 1 }, (_, k) => `<button data-act="arGuess" data-i="${k}">${k}<small>人</small></button>`).join("")}</div></div>`,
      `<p class="hint">当てるのは${mName(G)}</p>`);
    case "reveal": { const hit = ar.guess === ar.yes; return stageWrap(`<div class="odai mode-card center ${hit ? "" : "batsu"}" id="card">
      <p class="prog">${esc(ar.q)}</p>
      <p class="ar-big">${duo ? (ar.yes ? "ある" : "ない") : `<b>${ar.yes}</b>人`}</p>
      <p class="vote-rule ${hit ? "good" : "bad"}">${hit ? `ピッタリ！${mName(G)}はセーフ` : `${mName(G)}の予想は${duo ? (ar.guess ? "ある" : "ない") : `${ar.guess}人`}。外れたので罰`}</p>
      ${duo ? "" : `<p class="hand-note">誰が「ある」かはないしょ。言いたい人だけ自分から</p>`}</div>`,
      hit ? `<button class="big" data-act="arNext">次の質問</button>` : `<button class="big has-pen" data-act="arGacha">${mName(G)}に罰ガチャ</button>`); }
  }
  return "";
}

// ===== 案12 ひそひそ指名 =====
// スマホを持った人だけ質問を見て、答えの名前だけ声に出す。言われた人が質問を知りたかったら罰を受けて見る。言われた人が次の番
function hsInit(again) { S.game.doer = -1; S.game.hs = { phase: "intro", round: 0, holder: 0 }; if (again) hsRound(0); }
function hsRound(holder) {
  const g = S.game, hs = g.hs;
  hs.round++; g.turn = hs.round;
  hs.holder = holder; hs.q = draw("hiso_" + S.level, DATA.hiso[S.level]); hs.named = null; hs.phase = "hand";
  g.doer = holder; g.phase = "play"; g.gacha = [];
}
function vHiso() {
  const g = S.game, hs = g.hs, H = hs.holder;
  if (hs.phase === "intro") return vIntroStage("hiso", { extra: lvBox("地獄度で質問のドキドキ度が変わる。悪口になる質問は出えへん", false), btn: "はじめる", act: "hsStart" });
  if (hs.phase === "batsu") return stageWrap(vCard(), roundEnd("hsAccept", true));
  switch (hs.phase) {
    case "hand": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">第${hs.round}問</p>${bigWho(H, "の番")}
      <p class="hand-note">スマホを${mName(H)}に渡して。<br>ほかの人は画面を見たらアカン</p></div>`,
      `<button class="big" data-act="hsSee">${mName(H)}です。質問を見る</button>`);
    case "q": return stageWrap(`<div class="odai mode-card" id="card">
      <div class="head"><span class="who" style="--mc:${colorOf(H)}"><i></i><b>${mName(H)}</b><small>だけ見る</small></span><span class="meta"><i class="tag">ないしょ</i></span></div>
      <p class="vote-q">${esc(hs.q)}</p>
      <p class="how-note">答えの名前を声に出して言うてから、その人を押して</p>
      <div class="vc-pick big2">${S.members.map((m, i) => i === H ? "" : `<button class="vc-name" style="--mc:${colorOf(i)}" data-act="hsPick" data-i="${i}">${esc(m.name)}</button>`).join("")}</div>
      <button class="ya-swap" data-act="hsSwap">${ICON.flip}この質問は変える</button></div>`,
      `<p class="hint">ほかの人は画面を見たらアカン</p>`);
    case "named": { const Y = hs.named; return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">${mName(H)}が選んだのは…</p>${bigWho(Y, "")}
      <p class="ng-lead">${mName(Y)}、何の質問か知りたい？</p>
      <p class="hand-note">知りたかったら罰を受けたら見られる。見んかったら${mName(Y)}が次の番</p></div>`,
      `<div class="row2"><button class="ghost" data-act="hsPass">見ない</button><button class="big has-pen" data-act="hsOpen">罰を受けて見る</button></div>`); }
    case "open": { const Y = hs.named; return stageWrap(`<div class="odai mode-card batsu" id="card">
      <div class="head"><span class="who" style="--mc:${colorOf(Y)}"><i></i><b>${mName(Y)}</b><small>が見た</small></span><span class="meta"><i class="tag">質問はこれ</i></span></div>
      <p class="txt" style="font-size:${fitSize(hs.q, false)}"><span>${esc(hs.q)}</span></p>
      <p class="how-note">${mName(H)}の答えは${mName(Y)}やった</p></div>`,
      `<button class="big has-pen" data-act="hsGacha">${mName(Y)}に罰ガチャ</button>`); }
  }
  return "";
}

// ===== 案13 自己紹介ルーレット =====
// 1人30秒、名前＋お題。2人目からは前の人の名前を呼んでから。最後に「この人はだれ？」で名前チェック
const JK_SEC = 30;
function jkInit(again) { S.game.doer = -1; S.game.jk = { phase: "intro", round: 0 }; if (again) jkRound(); }
function jkRound() {
  const g = S.game, jk = g.jk, n = S.members.length;
  jk.round++; g.turn = jk.round;
  const s0 = (jk.round - 1) % n;
  jk.order = S.members.map((_, k) => (s0 + k) % n);
  jk.k = 0; jk.miss = []; jk.phase = "talk";
  jkTopic(); jkClock();
  g.doer = jk.order[0]; g.phase = "play"; g.gacha = [];
}
function jkTopic() { const jk = S.game.jk; jk.topic = draw("jiko_" + S.level, DATA.jiko[S.level]); }
function jkClock() {
  const jk = S.game.jk;
  clearInterval(jk.t); jk.left = JK_SEC;
  jk.t = setInterval(() => {
    if (!S.game || S.game.jk !== jk || jk.phase !== "talk") { clearInterval(jk.t); return; }
    if (clockPausedAt) return;
    jk.left = Math.max(0, jk.left - 1);
    const el = document.getElementById("jkTime");
    if (el) { el.textContent = jk.left ? `${jk.left}` : "時間！"; el.classList.toggle("last10", jk.left <= 5); }
    if (!jk.left) { clearInterval(jk.t); play("buzzer"); vib(60); }
  }, 1000);
}
function jkNext() {
  const g = S.game, jk = g.jk;
  jk.k++;
  if (jk.k < jk.order.length) { jkTopic(); jkClock(); g.doer = jk.order[jk.k]; play("flip"); return; }
  clearInterval(jk.t);
  jk.ck = shuffle(S.members.map((_, i) => i)); jk.ci = 0; jk.phase = "check"; g.doer = -1; play("fanfare");
}
function jkCheckNext() {
  const jk = S.game.jk;
  jk.ci++; jk.sel = [];
  if (jk.ci < jk.ck.length) { jk.phase = "check"; return; }
  jk.phase = jk.miss.length ? "miss" : "safe";
}
function vJiko() {
  const g = S.game, jk = g.jk, n = S.members.length;
  if (jk.phase === "intro") return vIntroStage("jiko", { extra: lvBox("地獄度でお題の踏み込み方が変わる", false), btn: "1人目から", act: "jkStart" });
  if (jk.phase === "batsu") return stageWrap(vCard(), roundEnd("jkAccept", true));
  switch (jk.phase) {
    case "talk": { const v = jk.order[jk.k], prev = jk.k ? jk.order[jk.k - 1] : -1; return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">自己紹介 ${jk.k + 1} / ${n}</p>${bigWho(v, "の番")}
      <div class="ya-topic"><small>お題</small><b>${esc(jk.topic)}</b></div>${prev < 0 ? `<button class="ya-swap" data-act="jkSwap">${ICON.flip}お題を変える</button>` : ""}
      <p class="jk-time" id="jkTime" aria-live="off">${jk.left || "時間！"}</p>
      <p class="hand-note">${prev >= 0 ? `まず「<b>${mName(prev)}</b>の次の、〇〇です」と、前の人の名前を呼んでから` : "名前とお題について、30秒で話して"}</p></div>`,
      `${prev >= 0 ? `<button class="ghost" data-act="jkMiss">${mName(prev)}の名前を呼べへんかった</button>` : ""}<button class="big" data-act="jkNext">${jk.k + 1 < n ? `話し終わった。次は${mName(jk.order[jk.k + 1])}` : "全員終わった。名前チェックへ"}</button>`); }
    case "check": { const v = jk.ck[jk.ci]; return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">名前チェック ${jk.ci + 1} / ${n}</p>
      <p class="ng-lead">「${mName(v)}」はだれ？</p>
      <p class="jk-321">せーので指さして！</p>
      <p class="hand-note">${mName(v)}本人は、自分を指さす</p></div>`,
      `<div class="row2"><button class="ghost" data-act="jkCkNg">まちがえた人がいた</button><button class="big" data-act="jkCkOk">全員あってた</button></div>`); }
    case "who": { const v = jk.ck[jk.ci]; return stageWrap(`<div class="odai mode-card center batsu" id="card">
      <p class="prog">「${mName(v)}」をまちがえたのは？</p>
      <div class="vc-pick big2">${S.members.map((m, i) => `<button class="vc-name ${jk.sel.includes(i) ? "sel" : ""}" style="--mc:${colorOf(i)}" data-act="jkSel" data-i="${i}" aria-pressed="${jk.sel.includes(i)}">${esc(m.name)}</button>`).join("")}</div>
      <p class="hand-note">何人でも選べる</p></div>`,
      `<button class="big" data-act="jkWhoOk" ${jk.sel.length ? "" : "disabled"}>${jk.sel.length ? `${jk.sel.length}人が罰` : "まちがえた人を押して"}</button>`); }
    case "miss": return stageWrap(`<div class="odai mode-card center batsu" id="card">
      <p class="prog">名前チェック おしまい</p>
      <p class="ng-lead">名前をまちがえた・呼べへんかった人</p>
      <p class="vcn-chips">${[...new Set(jk.miss)].map((i) => `<span class="on" style="--mc:${colorOf(i)}">${mName(i)}${jk.miss.filter((x) => x === i).length > 1 ? ` ×${jk.miss.filter((x) => x === i).length}` : ""}</span>`).join("")}</p></div>`,
      `<button class="big has-pen" data-act="jkGacha">罰ガチャ</button>`);
    case "safe": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">名前チェック おしまい</p><p class="ar-big"><b>全員</b>セーフ</p>
      <p class="vote-rule good">全員の名前、バッチリ覚えた！</p></div>`, roundEnd("jkAgain"));
  }
  return "";
}

function newClick(act, b, g, i) {
  switch (act) {
    // したことある？
    case "arStart": arRound(); render(true); return true;
    case "arSkip": g.ar.round--; arRound(); render(true); return true;
    case "arGo": g.ar.phase = "hand"; render(true); return true;
    case "arHand": g.ar.phase = "ans"; render(true); return true;
    case "arAns": g.ar.yes += +b.dataset.v; g.ar.k++; g.ar.phase = g.ar.k < g.ar.order.length ? "hand" : "guess"; play("tick"); vib(20); render(true); return true;
    case "arGuess": g.ar.guess = i; g.ar.phase = "reveal"; play(i === g.ar.yes ? "fanfare" : "buzzer"); vib(i === g.ar.yes ? 20 : 80); render(true); return true;
    case "arNext": arRound(); render(true); return true;
    case "arGacha": startGacha([g.ar.guesser], 1, "aru", g.ar); render(true); return true;
    case "arAccept": applyAdds(); g.gacha = []; arRound(); render(true); return true;
    // ひそひそ指名
    case "hsStart": hsRound(0); render(true); return true;
    case "hsSee": g.hs.phase = "q"; render(true); return true;
    case "hsSwap": g.hs.q = draw("hiso_" + S.level, DATA.hiso[S.level]); play("flip"); render(); return true;
    case "hsPick": g.hs.named = i; g.hs.phase = "named"; g.doer = i; play("jan"); vib(30); render(true); return true;
    case "hsPass": hsRound(g.hs.named); render(true); return true;
    case "hsOpen": g.hs.phase = "open"; play("flip"); render(true); return true;
    case "hsGacha": startGacha([g.hs.named], 1, "hiso", g.hs); render(true); return true;
    case "hsAccept": applyAdds(); g.gacha = []; hsRound(g.hs.named); render(true); return true;
    // 自己紹介ルーレット
    case "jkStart": jkRound(); render(true); return true;
    case "jkSwap": jkTopic(); play("flip"); render(); return true;
    case "jkNext": jkNext(); render(true); return true;
    case "jkMiss": g.jk.miss.push(g.jk.order[g.jk.k]); play("buzzer"); vib(60); jkNext(); render(true); return true;
    case "jkCkOk": jkCheckNext(); play("tick"); render(true); return true;
    case "jkCkNg": g.jk.sel = []; g.jk.phase = "who"; render(true); return true;
    case "jkSel": { const s = g.jk.sel; const k = s.indexOf(i); if (k >= 0) s.splice(k, 1); else s.push(i); render(); return true; }
    case "jkWhoOk": g.jk.miss.push(...g.jk.sel); jkCheckNext(); render(true); return true;
    case "jkGacha": startGacha([...new Set(g.jk.miss)], 1, "jiko", g.jk); render(true); return true;
    case "jkAccept": applyAdds(); g.gacha = []; jkRound(); render(true); return true;
    case "jkAgain": jkRound(); render(true); return true;
  }
  return false;
}
