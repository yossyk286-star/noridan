// ---------- 前に選んだ新しい遊び 2回目：誰が書いた？・ヒントかぶり消し・3ラウンド伝言 ----------
// script.js の startMode から *Init、views.js の VIEWS から v*、クリックは newClick4 で受ける

const inVal = (id) => (document.getElementById(id)?.value || "").trim();
const inBox = (id, ph, max = 20, v = "") => `<input id="${id}" class="nd-in" maxlength="${max}" placeholder="${ph}" value="${esc(v)}" autocomplete="off" enterkeyhint="done" aria-label="${ph}">`;
const dekoWords = () => Object.values(DATA.deko).flat();

// ===== 誰が書いた？ =====
// お題に1人ずつこっそり答えを書く。1つずつ読んで、誰が書いたか当てる。全員に当てられたら書いた人が罰、誰にもバレへんかったら書いた人が王様
function daInit(again) { S.game.doer = -1; S.game.da = { phase: "intro", round: 0, pack: shyOn() || dateOn() ? "hajime" : "miuchi", kings: Array(S.members.length).fill(0) }; if (again) daRound(); }
function daRound() {
  const g = S.game, da = g.da, n = S.members.length;
  da.round++; g.turn = da.round;
  da.q = draw("dare_" + da.pack, DATA.dare[da.pack]);
  da.k = 0; da.ans = Array(n).fill(""); da.order = []; da.r = 0; da.caught = []; da.king = []; da.shown = false; da.err = "";
  da.phase = "hand"; g.doer = 0; g.phase = "play"; g.gacha = [];
}
function vDare() {
  const g = S.game, da = g.da, n = S.members.length;
  if (da.phase === "intro") return vIntroStage("dare", {
    extra: `<div class="seg da-pack" role="group" aria-label="お題の種類">${[["hajime", "初めまして用"], ["miuchi", "身内用"]].map(([k, t]) => `<button data-act="daPack" data-v="${k}" aria-pressed="${da.pack === k}" class="${da.pack === k ? "on" : ""}">${t}</button>`).join("")}</div><p class="hand-note">${da.pack === "hajime" ? "自分のことだけ書くお題。人のことは聞かへん" : "この中の誰かのことも書くお題。仲ええ人どうし向け"}</p>`,
    btn: "1問目へ", act: "daStart" });
  if (da.phase === "batsu") return stageWrap(vCard(), roundEnd("daAccept", true));
  switch (da.phase) {
    case "hand": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">誰が書いた？・第${da.round}問　${da.k + 1}/${n}人目</p>${bigWho(da.k, "が書く番")}
      <p class="hand-note">スマホを${mName(da.k)}に渡して。<br>ほかの人は画面を見たらアカン</p></div>`,
      `<button class="big" data-act="daSee">${mName(da.k)}です。書く</button>`);
    case "write": return stageWrap(`<div class="odai mode-card" id="card">
      <div class="head"><span class="prog">誰が書いた？・${da.k + 1}人目</span><span class="meta">${mName(da.k)}の番</span></div>
      <small class="dd-lbl">お題</small><p class="txt nz-q"><span>${esc(da.q)}</span></p>
      ${inBox("daIn", "答えを書く（20字まで）")}
      ${da.err ? `<p class="kt-rule">${esc(da.err)}</p>` : ""}
      <p class="how-note">ほかの人に見られんように書いてな。<br>ウソでもOK、バレへんかったら王様</p></div>`,
      `<button class="big" data-act="daWrite">書けた → ${da.k + 1 < n ? "次の人へ" : "読み上げへ"}</button>`);
    case "read": {
      const w = da.order[da.r], a = da.ans[w];
      return stageWrap(`<div class="odai mode-card center" id="card">
        <p class="prog">誰が書いた？・答え ${da.r + 1}/${n}</p><p class="txt nz-q sm"><span>${esc(da.q)}</span></p>
        <p class="ar-big da-ans"><b style="${ddFit(a)}">「${esc(a)}」</b></p>
        ${da.shown ? `<p class="vote-rule">書いたのは <span class="nw">${mName(w)}</span></p><p class="hand-note">何人に当てられた？</p>` : `<p class="hand-note">これ誰？せーので指さしてな。<br>全員に当てられたら書いた人が罰。誰にもバレへんかったら王様</p>`}</div>`,
        da.shown ? `<div class="da-res"><button class="big has-pen" data-act="daJudge" data-v="all">全員当てた</button><button class="big ghost" data-act="daJudge" data-v="some">何人か当てた</button><button class="big" data-act="daJudge" data-v="none">誰も当ててへん</button></div>`
          : `<button class="big" data-act="daShow">指さした → 書いた人を見る</button>`);
    }
    case "end": {
      const kings = da.king.map(mName).join("・"), caught = da.caught.map(mName).join("・");
      return stageWrap(`<div class="odai mode-card center ${da.caught.length ? "batsu" : ""}" id="card">
        <p class="prog">誰が書いた？・第${da.round}問の結果</p>
        ${da.king.length ? `<p class="vote-rule good">王様：${kings}</p><p class="hand-note">王様は、好きな人に1つだけ命令してな（その場でできる軽いやつ）</p>` : ""}
        ${da.caught.length ? `<p class="vote-rule bad">バレバレ：${caught}</p>` : `<p class="vote-rule good">全員に当てられた人はおらん。罰なし</p>`}</div>`,
        da.caught.length ? `<button class="big has-pen" data-act="daGacha">${caught}に罰ガチャ</button>` : `<button class="big" data-act="daNext">次の問題</button>`);
    }
  }
  return "";
}

// ===== ヒントかぶり消し =====
// 当てる人が1人。ほかの人はお題を見て、ヒントを1語ずつこっそり書く。ほかの人とかぶったヒントは消える。当たればみんなセーフ、外れたらかぶった人が罰
const hkNorm = (s) => s.normalize("NFKC").replace(/\s+/g, "").toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
function hkInit(again) { S.game.doer = -1; S.game.hk = { phase: "intro", round: 0, hit: 0 }; if (again) hkRound(); }
function hkRound() {
  const g = S.game, hk = g.hk, n = S.members.length;
  hk.round++; g.turn = hk.round;
  hk.guesser = (hk.round - 1) % n; hk.word = draw("hint_words", dekoWords());
  hk.writers = othersOf(hk.guesser); hk.k = 0; hk.hints = Array(n).fill(""); hk.off = []; hk.err = "";
  hk.phase = "eyes"; g.doer = hk.guesser; g.phase = "play"; g.gacha = [];
}
function hkDupes(hk) {
  const m = new Map();
  hk.writers.forEach((i) => { const k = hkNorm(hk.hints[i]); m.set(k, [...(m.get(k) || []), i]); });
  return hk.writers.filter((i) => m.get(hkNorm(hk.hints[i])).length > 1);
}
function vHint() {
  const g = S.game, hk = g.hk, G = hk.guesser;
  if (hk.phase === "intro") return vIntroStage("hint", { btn: "1問目へ", act: "hkStart" });
  if (hk.phase === "batsu") return stageWrap(vCard(), roundEnd("hkAccept", true));
  const W = hk.writers[hk.k];
  switch (hk.phase) {
    case "eyes": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">ヒントかぶり消し・第${hk.round}問</p>${bigWho(G, "が当てる人")}
      <p class="hand-note">${mName(G)}は目をつぶるか、後ろを向いてな。<br>ほかの人がヒントを書く</p></div>`,
      `<button class="big" data-act="hkGo">${mName(G)}は見てへん。始める</button>`);
    case "hand": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">ヒント ${hk.k + 1}/${hk.writers.length}人目</p>${bigWho(W, "がヒントを書く")}
      <p class="hand-note">スマホを${mName(W)}に渡して。${mName(G)}は見たらアカン</p></div>`,
      `<button class="big" data-act="hkSee">${mName(W)}です。書く</button>`);
    case "write": return stageWrap(`<div class="odai mode-card" id="card">
      <p class="prog">${mName(W)}だけ見て</p><small class="dd-lbl">お題</small>
      <p class="ar-big dd-word"><b style="${ddFit(hk.word)}">${esc(hk.word)}</b></p>
      ${inBox("hkIn", "ヒントを1語だけ", 12, hk.draft || "")}
      ${hk.err ? `<p class="kt-rule">${esc(hk.err)}</p>` : ""}
      <p class="how-note">お題そのものと、その一部は書いたらアカン。ほかの人と同じヒントは消えるで</p></div>`,
      `<button class="big" data-act="hkWrite">書けた → ${hk.k + 1 < hk.writers.length ? "次の人へ" : "みんなで見る"}</button>`);
    case "check": {
      const dup = hkDupes(hk);
      return stageWrap(`<div class="odai mode-card" id="card">
        <p class="prog">${mName(G)}以外で見て</p><small class="dd-lbl">お題</small><p class="ng-lead">${esc(hk.word)}</p>
        <ul class="hk-list">${hk.writers.map((i) => { const off = dup.includes(i) || hk.off.includes(i); return `<li style="--mc:${colorOf(i)}"><button data-act="hkOff" data-i="${i}" class="${off ? "off" : ""}" ${dup.includes(i) ? "disabled" : ""} aria-pressed="${off}"><span class="nm">${esc(S.members[i].name)}</span><b>${esc(hk.hints[i])}</b><small>${dup.includes(i) ? "かぶり" : off ? "消した" : ""}</small></button></li>`; }).join("")}</ul>
        <p class="how-note">同じ字のヒントは消えた。意味が同じ（「ネコ」と「猫ちゃん」など）なら押して消してな</p></div>`,
        `<button class="big" data-act="hkShow">消し終わった → ${mName(G)}に見せる</button>`);
    }
    case "show": {
      const out = [...hkDupes(hk), ...hk.off];
      const left = hk.writers.filter((i) => !out.includes(i));
      return stageWrap(`<div class="odai mode-card center" id="card">
        <p class="prog">${mName(G)}、目を開けてな</p><p class="ng-lead">残ったヒント</p>
        <ul class="hk-show">${left.length ? left.map((i) => `<li>${esc(hk.hints[i])}</li>`).join("") : `<li class="none">全部消えた…</li>`}</ul>
        <p class="hand-note">${out.length}こ消えた。${mName(G)}は答えを1回だけ言うてな</p></div>`,
        `<div class="row2"><button class="big has-pen" data-act="hkJudge" data-v="ng">外れた</button><button class="big" data-act="hkJudge" data-v="ok">当たった！</button></div>`);
    }
    case "result": {
      const out = [...new Set([...hkDupes(hk), ...hk.off])];
      return stageWrap(`<div class="odai mode-card center ${hk.ok ? "" : "batsu"}" id="card">
        <p class="prog">お題は「${esc(hk.word)}」</p><p class="ar-big"><b class="nw">${hk.ok ? "正解" : "ざんねん"}</b></p>
        <p class="vote-rule ${hk.ok ? "good" : "bad"}">${hk.ok ? "みんなセーフ！" : out.length ? `かぶった ${out.map(mName).join("・")} が罰` : "かぶりはなかったので、みんなセーフ"}</p></div>`,
        !hk.ok && out.length ? `<button class="big has-pen" data-act="hkGacha">${out.map(mName).join("・")}に罰ガチャ</button>` : `<button class="big" data-act="hkNext">次の問題（当てる人：${mName(hk.round % S.members.length)}）</button>`);
    }
  }
  return "";
}

// ===== 3ラウンド伝言 =====
// 2チーム。同じ30枚を、1回目＝ふつうに説明、2回目＝ひとことだけ、3回目＝ジェスチャーだけで当てる。1人40秒。3回の合計で負けたチームが罰
const R3_SEC = 40, R3_CARDS = 30;
const R3_RULE = [["説明", "ふつうに説明してOK。お題の言葉そのものはアカン"], ["ひとこと", "言うてええのは1語だけ。1回目を思い出して"], ["ジェスチャー", "声はなし。身ぶりだけで伝える"]];
function r3Init(again) {
  const n = S.members.length, teams = [[], []];
  S.members.forEach((_, i) => teams[i % 2].push(i));
  S.game.doer = -1;
  S.game.r3 = { phase: "intro", round: 0, teams, pts: [[0, 0, 0], [0, 0, 0]], cards: shuffle(dekoWords()).slice(0, R3_CARDS), turnNo: [0, 0], team: 0 };
  if (again) r3Start(1);
}
function r3Start(r) { const r3 = S.game.r3; r3.round = r; r3.deck = shuffle(r3.cards); r3.phase = "rule"; S.game.turn = r; S.game.gacha = []; S.game.phase = "play"; }
const r3Player = (r3) => { const t = r3.teams[r3.team]; return t[r3.turnNo[r3.team] % t.length]; };
function vRound3() {
  const g = S.game, r3 = g.r3;
  if (r3.phase === "intro") return vIntroStage("round3", { extra: `<p class="ng-lv">チームは ${r3.teams.map((t, k) => `<b>${k ? "B" : "A"}</b>：${t.map(mName).join("・")}`).join("　")}</p>`, btn: "1回目へ", act: "r3Go" });
  if (r3.phase === "batsu") return stageWrap(vCard(), roundEnd("r3Accept", true));
  const sum = (k) => r3.pts[k].reduce((a, b) => a + b, 0);
  const score = `<div class="r3-score">${[0, 1].map((k) => `<span class="${r3.team === k && r3.phase !== "rule" ? "on" : ""}">チーム${k ? "B" : "A"} <b>${sum(k)}</b></span>`).join("")}</div>`;
  const [rn, rt] = R3_RULE[r3.round - 1] || R3_RULE[0], P = r3Player(r3);
  switch (r3.phase) {
    case "rule": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">3ラウンド伝言・${r3.round}回目</p><p class="ar-big"><b>${rn}</b></p>
      <p class="hand-note">${rt}<br>同じ${r3.cards.length}枚がなくなるまで、チームで交代しながら当てる</p>${score}</div>`,
      `<button class="big" data-act="r3Turn">${mName(P)}（チーム${r3.team ? "B" : "A"}）から始める</button>`);
    case "ready": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">${r3.round}回目・${rn}　のこり${r3.deck.length}枚</p>${bigWho(P, `チーム${r3.team ? "B" : "A"}が伝える`)}
      <p class="hand-note">当てるのは同じチームの人だけ。${R3_SEC}秒</p>${score}</div>`,
      `<button class="big" data-act="r3Play">${mName(P)}です。始める</button>`);
    case "play": return stageWrap(`<div class="odai mode-card" id="card">
      <div class="head"><span class="prog">${rn}・のこり${r3.deck.length}枚</span><span class="meta"><b id="r3Clock" class="nz-clock">${clockTxt(r3.left ?? R3_SEC)}</b></span></div>
      <p class="ar-big dd-word"><b style="${ddFit(r3.deck[0])}">${esc(r3.deck[0])}</b></p>
      <p class="how-note">${rt}</p>${score}</div>`,
      `<div class="row2"><button class="big ghost" data-act="r3Pass">パス（山の下へ）</button><button class="big" data-act="r3Hit">当たった！</button></div>`);
    case "time": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">${mName(r3.last)}の番おわり</p><p class="ar-big"><b>${r3.got}</b>枚</p>
      <p class="hand-note">のこり${r3.deck.length}枚。次はチーム${r3.team ? "B" : "A"}</p>${score}</div>`,
      `<button class="big" data-act="r3Next">次の人（${mName(P)}）へ</button>`);
    case "roundEnd": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">${r3.round}回目おわり</p><p class="ng-lead">${r3.round < 3 ? `次は「${R3_RULE[r3.round][0]}」。同じ札やで` : "3回とも終わった"}</p>${score}
      <p class="hand-note">${[0, 1].map((k) => `チーム${k ? "B" : "A"}：${r3.pts[k].map((x, j) => (j < r3.round ? x : "-")).join(" / ")}`).join("<br>")}</p></div>`,
      r3.round < 3 ? `<button class="big" data-act="r3Go">${r3.round + 1}回目へ</button>` : `<button class="big" data-act="r3Final">結果を見る</button>`);
    case "final": {
      const a = sum(0), b = sum(1), lose = a === b ? -1 : a < b ? 0 : 1;
      return stageWrap(`<div class="odai mode-card center ${lose >= 0 ? "batsu" : ""}" id="card">
        <p class="prog">3ラウンド伝言・結果</p>${score}
        <p class="vote-rule ${lose >= 0 ? "bad" : "good"}">${lose < 0 ? "引き分け！みんなセーフ" : `チーム${lose ? "B" : "A"}の負け。${r3.teams[lose].map(mName).join("・")}が罰`}</p></div>`,
        lose >= 0 ? `<button class="big has-pen" data-act="r3Gacha">チーム${lose ? "B" : "A"}に罰ガチャ</button>` : roundEnd("r3Again"));
    }
  }
  return "";
}
function r3EndTurn(r3) {
  clearInterval(r3.t);
  r3.last = r3Player(r3); r3.turnNo[r3.team]++; r3.team = 1 - r3.team;
  if (!r3.deck.length) { r3.phase = "roundEnd"; play("fanfare"); } else { r3.phase = "time"; play("buzzer"); vib(60); }
  S.game.doer = -1;
}

function newClick4(act, b, g, i) {
  switch (act) {
    // 誰が書いた？
    case "daPack": g.da.pack = b.dataset.v; play("pop"); render(); return true;
    case "daStart": daRound(); render(true); return true;
    case "daSee": g.da.phase = "write"; g.da.err = ""; render(true); setTimeout(() => document.getElementById("daIn")?.focus(), 50); return true;
    case "daWrite": {
      const da = g.da, v = inVal("daIn"), n = S.members.length;
      if (!v) { da.err = "答えを書いてな"; render(); return true; }
      da.ans[da.k] = v; da.k++; play("pop"); vib(15);
      if (da.k >= n) { da.order = shuffle(S.members.map((_, k) => k)); da.r = 0; da.shown = false; da.phase = "read"; g.doer = -1; }
      else { da.phase = "hand"; g.doer = da.k; }
      render(true); return true;
    }
    case "daShow": g.da.shown = true; play("flip"); render(); return true;
    case "daJudge": {
      const da = g.da, w = da.order[da.r], v = b.dataset.v;
      if (v === "all") { da.caught.push(w); play("buzzer"); } else if (v === "none") { sealHit("dare"); da.king.push(w); da.kings[w]++; play("fanfare"); } else play("pop");
      da.r++; da.shown = false;
      if (da.r >= S.members.length) da.phase = "end";
      render(true); return true;
    }
    case "daGacha": startGacha([...g.da.caught], 1, "dare", g.da); render(true); return true;
    case "daNext": daRound(); render(true); return true;
    case "daAccept": applyAdds(); g.gacha = []; daRound(); render(true); return true;
    // ヒントかぶり消し
    case "hkStart": hkRound(); render(true); return true;
    case "hkGo": g.hk.phase = "hand"; g.doer = g.hk.writers[0]; render(true); return true;
    case "hkSee": g.hk.phase = "write"; g.hk.err = ""; render(true); setTimeout(() => document.getElementById("hkIn")?.focus(), 50); return true;
    case "hkWrite": {
      const hk = g.hk, v = inVal("hkIn");
      hk.draft = v;
      if (!v) { hk.err = "ヒントを書いてな"; render(); return true; }
      if (/\s/.test(v.replace(/^\s+|\s+$/g, ""))) { hk.err = "1語だけ（空白なし）で書いてな"; render(); return true; }
      if (hkNorm(v).includes(hkNorm(hk.word)) || (hkNorm(hk.word).length >= 2 && hkNorm(hk.word).includes(hkNorm(v)) && hkNorm(v).length >= 2)) { hk.err = "お題そのもの・その一部はアカン"; render(); return true; }
      hk.hints[hk.writers[hk.k]] = v; hk.draft = ""; hk.k++; play("pop"); vib(15);
      if (hk.k >= hk.writers.length) { hk.phase = "check"; g.doer = -1; } else { hk.phase = "hand"; g.doer = hk.writers[hk.k]; }
      render(true); return true;
    }
    case "hkOff": { const o = g.hk.off, k = o.indexOf(i); if (k >= 0) o.splice(k, 1); else o.push(i); play("tick"); render(); return true; }
    case "hkShow": g.hk.phase = "show"; g.doer = g.hk.guesser; play("flip"); render(true); return true;
    case "hkJudge": g.hk.ok = b.dataset.v === "ok"; if (g.hk.ok && !hkDupes(g.hk).length && !g.hk.off.length) sealHit("hint"); if (g.hk.ok) g.hk.hit++; g.hk.phase = "result"; g.doer = -1; play(g.hk.ok ? "fanfare" : "buzzer"); vib(g.hk.ok ? 30 : 60); render(true); return true;
    case "hkGacha": startGacha([...new Set([...hkDupes(g.hk), ...g.hk.off])], 1, "hint", g.hk); render(true); return true;
    case "hkNext": hkRound(); render(true); return true;
    case "hkAccept": applyAdds(); g.gacha = []; hkRound(); render(true); return true;
    // 3ラウンド伝言
    case "r3Go": r3Start(g.r3.round + 1); render(true); return true;
    case "r3Turn": case "r3Next": g.r3.phase = "ready"; g.doer = r3Player(g.r3); render(true); return true;
    case "r3Play": {
      const r3 = g.r3; r3.phase = "play"; r3.got = 0; r3.left = R3_SEC; render(true);
      ngClock(r3, R3_SEC, "r3Clock", () => { if (S.game?.r3 === r3 && r3.phase === "play") { r3EndTurn(r3); render(true); } });
      return true;
    }
    case "r3Hit": { const r3 = g.r3; r3.deck.shift(); r3.pts[r3.team][r3.round - 1]++; r3.got++; play("pinpon"); vib(20); if (!r3.deck.length) r3EndTurn(r3); render(true); return true; }
    case "r3Pass": { const r3 = g.r3; r3.deck.push(r3.deck.shift()); play("flip"); render(); return true; }
    case "r3Final": sealHit("round3"); g.r3.phase = "final"; play("fanfare"); render(true); return true;
    case "r3Gacha": { const r3 = g.r3, a = r3.pts[0].reduce((x, y) => x + y, 0), bb = r3.pts[1].reduce((x, y) => x + y, 0); startGacha([...r3.teams[a < bb ? 0 : 1]], 1, "round3", r3); render(true); return true; }
    case "r3Accept": applyAdds(); g.gacha = []; r3Init(true); render(true); return true;
    case "r3Again": r3Init(true); render(true); return true;
  }
  return false;
}
// 字を打つ所で Enter を押したら「書けた」
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  const id = e.target?.id;
  if (id === "daIn" || id === "hkIn") { e.preventDefault(); document.querySelector(`[data-act=${id === "daIn" ? "daWrite" : "hkWrite"}]`)?.click(); }
});
