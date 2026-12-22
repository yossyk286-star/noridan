// ---------- 新しい4つ（案31 全員一致・案32 20の扉・案33 大喜利・案34 カタカナ禁止） ----------
// script.js の startMode から *Init、views.js の VIEWS から v*、クリックは newClick2 で受ける

// 1人ずつ回すタイマー（メニューを開いてる間は止まる）。0になったら onEnd
function ngClock(obj, sec, elId, onEnd) {
  clearInterval(obj.t); obj.left = sec;
  obj.t = setInterval(() => {
    if (!S.game || !Object.values(S.game).includes(obj)) { clearInterval(obj.t); return; }
    if (clockPausedAt) return;
    obj.left = Math.max(0, obj.left - 1);
    const el = document.getElementById(elId);
    if (el) { el.textContent = obj.left ? `${Math.floor(obj.left / 60)}:${String(obj.left % 60).padStart(2, "0")}` : "時間！"; el.classList.toggle("last10", obj.left <= 10); }
    if (!obj.left) { clearInterval(obj.t); onEnd && onEnd(); }
  }, 1000);
}
const clockTxt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// ===== 案31 全員一致ゲーム =====
// 「〇〇といえば？」にせーので口で答えて、全員そろったら1点。ライフ3つ。ずれた人が罰（答えの入力はなし）
const IC_LIFE = 3;
function icInit(again) { S.game.doer = -1; S.game.ic = { phase: "intro", round: 0, score: 0, life: IC_LIFE, best: 0 }; if (again) icRound(); }
function icRound() {
  const g = S.game, ic = g.ic;
  ic.round++; g.turn = ic.round;
  const key = dateOn() ? "date" : S.level;
  ic.q = draw("icchi_" + key, DATA.icchi[key] || DATA.icchi.futsu);
  ic.sel = []; ic.phase = "q"; g.doer = -1; g.phase = "play"; g.gacha = [];
}
function vIcchi() {
  const g = S.game, ic = g.ic;
  if (ic.phase === "intro") return vIntroStage("icchi", { extra: lvBox("上げるほど「この中で一番〜」みたいなお題が混ざる", false), btn: "1問目へ", act: "icStart" });
  if (ic.phase === "batsu") return stageWrap(vCard(), roundEnd(ic.life > 0 ? "icAccept" : "icOver", true));
  const hearts = `<span class="ic-life" aria-label="ライフ${ic.life}">${"♥".repeat(ic.life)}<i>${"♡".repeat(IC_LIFE - ic.life)}</i></span>`;
  const head = `<div class="head"><span class="prog">全員一致・第${ic.round}問</span><span class="meta">${hearts}</span></div>`;
  switch (ic.phase) {
    case "q": return stageWrap(`<div class="odai mode-card ${S.anim ? "in" : ""}" id="card">${head}
      <p class="how-note">せーので言うてな。全員そろったら1点</p>
      <p class="txt" style="font-size:${fitSize(ic.q, false)}"><span>${esc(ic.q)}</span></p>
      <p class="how-note">みんなが言いそうな答えを読み合う協力ゲーム。ずれた人が罰<br>いまの点数 <b>${ic.score}</b></p>
      <button class="ya-swap" data-act="icSwap">${ICON.flip}このお題は変える</button></div>`,
      `<div class="row2"><button class="big has-pen" data-act="icMiss">ずれた</button><button class="big" data-act="icHit">全員そろった！</button></div>`);
    case "who": return stageWrap(`<div class="odai mode-card center batsu" id="card">
      <p class="prog">${esc(ic.q)}</p><p class="ng-lead">ずれたのは誰？</p>
      <div class="vc-pick big2">${S.members.map((m, i) => `<button class="vc-name ${ic.sel.includes(i) ? "sel" : ""}" style="--mc:${colorOf(i)}" data-act="icSel" data-i="${i}" aria-pressed="${ic.sel.includes(i)}">${esc(m.name)}</button>`).join("")}</div>
      <p class="hand-note">何人でも選べる。バラバラやったら全員でもOK</p></div>`,
      `<button class="big" data-act="icWhoOk" ${ic.sel.length ? "" : "disabled"}>${ic.sel.length ? `${ic.sel.length}人が罰・ライフ −1` : "ずれた人を押して"}</button>`);
    case "over": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">ライフがなくなった</p><p class="ar-big"><b>${ic.score}</b>問</p>
      <p class="vote-rule good">${ic.score >= 5 ? "息ぴったり！" : ic.score >= 2 ? "なかなかの一致" : "バラバラやった…"}${ic.best ? `（今日の最高 ${ic.best}問）` : ""}</p></div>`, roundEnd("icAgain"));
  }
  return "";
}

// ===== 案32 20の扉 =====
// 出題者だけお題を見て、ほかの人が「はい・いいえ」で答えられる質問を20回までして当てる。スマホは残りの回数と履歴を数える
const DR_MAX = 20;
function drInit2(again) { S.game.doer = -1; S.game.dr2 = { phase: "intro", round: 0, wins: Array(S.members.length).fill(0) }; if (again) drRound2(); }
function drRound2() {
  const g = S.game, d = g.dr2, n = S.members.length;
  d.round++; g.turn = d.round;
  d.host = (d.round - 1) % n;
  drWord2(); d.log = []; d.phase = "hand";
  g.doer = d.host; g.phase = "play"; g.gacha = [];
}
function drWord2() { const all = Object.values(DATA.deko).flat(); S.game.dr2.word = draw("door_words", all); }
function vDoor() {
  const g = S.game, d = g.dr2, H = d.host;
  if (d.phase === "intro") return vIntroStage("door", { btn: "1問目へ", act: "drStart2" });
  if (d.phase === "batsu") return stageWrap(vCard(), roundEnd("drAccept2", true));
  const left = DR_MAX - d.log.length;
  switch (d.phase) {
    case "hand": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">第${d.round}問</p>${bigWho(H, "が出題者")}
      <p class="hand-note">スマホを${mName(H)}に渡して。<br>ほかの人は画面を見たらアカン</p></div>`,
      `<button class="big" data-act="drSee2">${mName(H)}です。お題を見る</button>`);
    case "word": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">${mName(H)}だけ見て</p><small class="dd-lbl">お題</small>
      <p class="ar-big dd-word"><b style="${ddFit(d.word)}">${esc(d.word)}</b></p>
      <p class="hand-note">ほかの人は「はい・いいえ」で答えられる質問をして当てる。${mName(H)}は答えるだけ</p>
      <button class="ya-swap" data-act="drSwap2">${ICON.flip}お題を変える</button></div>`,
      `<button class="big" data-act="drGo2">覚えた、みんなに見せる</button>`);
    case "ask": return stageWrap(`<div class="odai mode-card" id="card">
      <p class="prog">${mName(H)}に質問できるのは</p>
      <p class="ar-big dd-left ${left <= 5 ? "last" : ""}">あと<b>${left}</b>回</p>
      <ol class="dd-log">${d.log.map((a, k) => `<li><small>${k + 1}</small>${a === "y" ? "はい" : a === "n" ? "いいえ" : "びみょう"}</li>`).join("")}</ol>
      <div class="dd-ans"><button class="y" data-act="drAns2" data-v="y">はい</button><button class="n" data-act="drAns2" data-v="n">いいえ</button><button class="m" data-act="drAns2" data-v="m">びみょう</button></div></div>`,
      `<button class="big" data-act="drHit2">当てた！</button>`);
    case "hitWho": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">答えは「${esc(d.word)}」</p><p class="ng-lead">当てたのは誰？</p>
      <div class="vc-pick big2">${S.members.map((m, i) => i === H ? "" : `<button class="vc-name" style="--mc:${colorOf(i)}" data-act="drWho2" data-i="${i}">${esc(m.name)}</button>`).join("")}</div>
      <p class="hand-note">${d.log.length}回目で当てた</p></div>`, `<button class="ghost" data-act="drBack2">まだ当ててへん</button>`);
    case "hit": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">答えは「${esc(d.word)}」</p><p class="ar-big"><b>${d.log.length}</b>回で正解</p>
      <p class="vote-rule good">${mName(d.winner)}の勝ち！</p></div>`, `<button class="big" data-act="drNext2">次の問題（出題者：${mName((d.round) % S.members.length)}）</button>`);
    case "lose": return stageWrap(`<div class="odai mode-card center batsu" id="card">
      <p class="prog">20回使い切った</p><p class="ar-big">答えは<b>${esc(d.word)}</b></p>
      <p class="vote-rule bad">${mName(H)}の勝ち。質問した人みんなが罰</p></div>`,
      `<button class="big has-pen" data-act="drGacha2">${S.members.length === 2 ? mName(1 - H) : "質問した人みんな"}に罰ガチャ</button>`);
  }
  return "";
}

// ===== 案33 大喜利 =====
// 読む人がお題を読んで、ほかの人は思いついたら手を挙げて口で答える。読む人が一番おもろかった人に★。1周して★0の人が罰
const OG_SEC = 60;
function ogInit(again) { S.game.doer = -1; S.game.og = { phase: "intro", round: 0, stars: Array(S.members.length).fill(0), lap: Array(S.members.length).fill(0) }; if (again) ogRound(); }
function ogRound() {
  const g = S.game, og = g.og, n = S.members.length;
  og.round++; g.turn = og.round;
  og.reader = (og.round - 1) % n;
  og.q = draw("ogiri_" + S.level, DATA.ogiri[S.level]);
  og.pick = null; og.phase = "q"; g.doer = og.reader; g.phase = "play"; g.gacha = [];
  ngClock(og, OG_SEC, "ogTime");
}
function vOgiri() {
  const g = S.game, og = g.og, R = og.reader, n = S.members.length;
  if (og.phase === "intro") return vIntroStage("ogiri", { extra: lvBox("上げるほど恋愛寄りのお題になる", false), btn: "1問目へ", act: "ogStart" });
  if (og.phase === "batsu") return stageWrap(vCard(), roundEnd("ogAccept", true));
  const head = `<div class="head"><span class="who" style="--mc:${colorOf(R)}"><i></i><b>${mName(R)}</b><small>が読む</small></span><span class="meta"><i class="tag">第${og.round}問</i></span></div>`;
  switch (og.phase) {
    case "q": return stageWrap(`<div class="odai mode-card ${S.anim ? "in" : ""}" id="card">${head}
      <p class="txt" style="font-size:${fitSize(og.q, false)}"><span>${esc(og.q)}</span></p>
      <p class="jk-time og-time" id="ogTime" aria-live="off">${og.left ? clockTxt(og.left) : "時間！"}</p>
      <p class="how-note">思いついた人から手を挙げて言う。${mName(R)}が一番おもろかった人を選ぶ</p>
      <button class="ya-swap" data-act="ogSwap">${ICON.flip}このお題は変える</button></div>`,
      `<button class="big" data-act="ogDone">言い終わった、選ぶ</button>`);
    case "pick": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">${mName(R)}が選ぶ：一番おもろかったのは？</p>
      <div class="vc-pick big2">${S.members.map((m, i) => i === R ? "" : `<button class="vc-name ${og.pick === i ? "sel" : ""}" style="--mc:${colorOf(i)}" data-act="ogPick" data-i="${i}" aria-pressed="${og.pick === i}">${esc(m.name)}${og.pick === i ? `<small class="og-plus">★+1</small>` : ""}</button>`).join("")}</div>
      <p class="hand-note">★を一番集めた人の勝ち。1周して★0の人が罰</p>
      <p class="vcn-chips">${S.members.map((m, i) => `<span style="--mc:${colorOf(i)}">${esc(m.name)} ★${og.stars[i]}</span>`).join("")}</p></div>`,
      `<button class="big" data-act="ogNext" ${og.pick == null ? "disabled" : ""}>${og.round % n === 0 ? "1周おわり・★0の人を見る" : `次のお題（読む人：${mName(og.round % n)}）`}</button>`);
    case "lapSafe": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">1周おわり</p><p class="ar-big"><b>全員</b>★あり</p>
      <p class="vote-rule good">全員1回は笑わせた！罰なし</p></div>`, roundEnd("ogAgain"));
    case "lapLose": return stageWrap(`<div class="odai mode-card center batsu" id="card">
      <p class="prog">1周おわり</p><p class="ng-lead">★0の人</p>
      <p class="vcn-chips">${og.losers.map((i) => `<span class="on" style="--mc:${colorOf(i)}">${mName(i)}</span>`).join("")}</p></div>`,
      `<button class="big has-pen" data-act="ogGacha">罰ガチャ</button>`);
  }
  return "";
}

// ===== 案34 カタカナ禁止で説明する =====
// 説明する人が60秒で、カタカナの言葉をカタカナを使わずに説明。当たったら+1、カタカナを言うたら「言うた！」で次の言葉。1周して一番少ない人が罰
const KT_SEC = 60;
function ktInit(again) { S.game.doer = -1; S.game.kt = { phase: "intro", round: 0, got: Array(S.members.length).fill(0) }; if (again) ktRound(); }
function ktRound() {
  const g = S.game, kt = g.kt, n = S.members.length;
  kt.round++; g.turn = kt.round;
  kt.who = (kt.round - 1) % n;
  kt.log = []; kt.phase = "hand"; g.doer = kt.who; g.phase = "play"; g.gacha = [];
}
function ktWord() { S.game.kt.word = draw("kata_words", DATA.katakana); }
function ktStartClock() {
  const kt = S.game.kt;
  kt.phase = "play"; ktWord();
  ngClock(kt, KT_SEC, "ktTime", () => { kt.phase = "done"; kt.got[kt.who] = Math.max(kt.got[kt.who], 0); play("buzzer"); vib(80); render(true); });
}
function vKata() {
  const g = S.game, kt = g.kt, W = kt.who, n = S.members.length;
  if (kt.phase === "intro") return vIntroStage("kata", { btn: "1人目から", act: "ktStart" });
  if (kt.phase === "batsu") return stageWrap(vCard(), roundEnd("ktAccept", true));
  const hits = kt.log.filter((x) => x.ok).length;
  switch (kt.phase) {
    case "hand": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">${kt.round <= n ? `${kt.round} / ${n}人目` : `第${kt.round}回`}</p>${bigWho(W, "が説明する")}
      <p class="hand-note">${mName(W)}だけ画面を見て、ほかの人は当てる。<br>60秒で何問当ててもらえるか</p></div>`,
      `<button class="big" data-act="ktGo">${mName(W)}です。スタート</button>`);
    case "play": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">説明する人：${mName(W)}（ほかの人は当てる）</p><small class="dd-lbl">お題</small>
      <p class="ar-big dd-word"><b style="${ddFit(kt.word)}">${esc(kt.word)}</b></p>
      <p class="kt-rule">カタカナを言うたらアウト</p>
      <p class="jk-time" id="ktTime" aria-live="off">${clockTxt(kt.left || 0)}</p>
      <p class="hand-note">当たったら「当たった」。カタカナを言うたら、聞いてた人が「言うた！」を押す<br>いま ${hits}問</p></div>`,
      `<div class="row2"><button class="big" data-act="ktHit">当たった +1</button><button class="big has-pen" data-act="ktOut">言うた！</button></div>`);
    case "done": return stageWrap(`<div class="odai mode-card center" id="card">
      <p class="prog">60秒おわり・${mName(W)}の結果</p><p class="ar-big"><b>${hits}</b>問</p>
      <ul class="kt-log">${kt.log.map((x) => `<li class="${x.ok ? "ok" : "ng"}">${x.ok ? "○" : "×"} ${esc(x.w)}${x.ok ? "" : " <em>言うた</em>"}</li>`).join("")}</ul>
      <p class="hand-note">1周して一番少なかった人が罰。言うてもうた回数は笑いどころ</p></div>`,
      `<button class="big" data-act="ktNext">${kt.round % n === 0 ? "1周おわり・結果を見る" : `次は${mName(kt.round % n)}`}</button>`);
    case "lap": return stageWrap(`<div class="odai mode-card center ${kt.losers.length ? "batsu" : ""}" id="card">
      <p class="prog">1周おわり</p>
      <ol class="kt-rank">${S.members.map((m, i) => ({ m, i })).sort((a, b) => kt.lapGot[b.i] - kt.lapGot[a.i]).map(({ m, i }) => `<li style="--mc:${colorOf(i)}"><b>${esc(m.name)}</b><span>${kt.lapGot[i]}問</span></li>`).join("")}</ol>
      <p class="vote-rule ${kt.losers.length ? "bad" : "good"}">${kt.losers.length ? `一番少なかった ${kt.losers.map(mName).join("・")} が罰` : "全員同じ！罰なし"}</p></div>`,
      kt.losers.length ? `<button class="big has-pen" data-act="ktGacha">罰ガチャ</button>` : roundEnd("ktAgain"));
  }
  return "";
}

function newClick2(act, b, g, i) {
  switch (act) {
    // 今日の1問
    case "daily": store.set("nd_daily", { day: dailyDay(), r: b.dataset.v }); play(b.dataset.v === "ok" ? "fanfare" : "buzzer"); render(); return true;
    case "dailyShare": {
      const st = store.get("nd_daily", null), t = dailyShare(st?.r || "ok", Math.max(2, S.members.length));
      if (navigator.share) navigator.share({ text: t }).catch(() => {});
      else navigator.clipboard?.writeText(t).then(() => { S.dailyMsg = "コピーした。LINEとかに貼ってな"; render(); }).catch(() => {});
      return true;
    }
    // 全員一致
    case "icStart": icRound(); render(true); return true;
    case "icSwap": g.ic.q = draw("icchi_" + (dateOn() ? "date" : S.level), DATA.icchi[dateOn() ? "date" : S.level]); play("flip"); render(); return true;
    case "icHit": g.ic.score++; g.ic.best = Math.max(g.ic.best, g.ic.score); sealHit("icchi"); if (g.ic.score >= 5) sealHit("icchi5"); play("pinpon"); vib(20); icRound(); render(true); return true;
    case "icMiss": g.ic.sel = []; g.ic.phase = "who"; play("buzzer"); vib(60); render(true); return true;
    case "icSel": { const s = g.ic.sel; const k = s.indexOf(i); if (k >= 0) s.splice(k, 1); else s.push(i); render(); return true; }
    case "icWhoOk": g.ic.life--; startGacha([...g.ic.sel], 1, "icchi", g.ic); render(true); return true;
    case "icAccept": applyAdds(); g.gacha = []; icRound(); render(true); return true;
    case "icOver": applyAdds(); g.gacha = []; g.ic.phase = "over"; play("fanfare"); render(true); return true;
    case "icAgain": g.ic.score = 0; g.ic.life = IC_LIFE; icRound(); render(true); return true;
    // 20の扉
    case "drStart2": drRound2(); render(true); return true;
    case "drSee2": g.dr2.phase = "word"; render(true); return true;
    case "drSwap2": drWord2(); play("flip"); render(); return true;
    case "drGo2": g.dr2.phase = "ask"; g.doer = g.dr2.host; render(true); return true;
    case "drAns2": g.dr2.log.push(b.dataset.v); play("tick"); vib(15); if (g.dr2.log.length >= DR_MAX) { g.dr2.phase = "lose"; play("buzzer"); } render(true); return true;
    case "drHit2": g.dr2.phase = "hitWho"; render(true); return true;
    case "drBack2": g.dr2.phase = "ask"; render(true); return true;
    case "drWho2": sealHit("door"); g.dr2.winner = i; g.dr2.wins[i]++; g.dr2.phase = "hit"; play("fanfare"); vib(30); render(true); return true;
    case "drNext2": drRound2(); render(true); return true;
    case "drGacha2": startGacha(S.members.map((_, k) => k).filter((k) => k !== g.dr2.host), 1, "door", g.dr2); render(true); return true;
    case "drAccept2": applyAdds(); g.gacha = []; drRound2(); render(true); return true;
    // 大喜利
    case "ogStart": ogRound(); render(true); return true;
    case "ogSwap": g.og.q = draw("ogiri_" + S.level, DATA.ogiri[S.level]); play("flip"); render(); return true;
    case "ogDone": clearInterval(g.og.t); g.og.phase = "pick"; render(true); return true;
    case "ogPick": g.og.pick = i; play("pop"); render(); return true;
    case "ogNext": {
      const og = g.og, n = S.members.length;
      og.stars[og.pick]++; og.lap[og.pick]++;
      if (og.round % n !== 0) { ogRound(); render(true); return true; }
      og.losers = S.members.map((_, k) => k).filter((k) => og.lap[k] === 0);
      og.lap = Array(n).fill(0);
      og.phase = og.losers.length ? "lapLose" : "lapSafe"; play(og.losers.length ? "buzzer" : "fanfare"); render(true); return true;
    }
    case "ogGacha": startGacha(g.og.losers, 1, "ogiri", g.og); render(true); return true;
    case "ogAccept": case "ogAgain": applyAdds(); g.gacha = []; ogRound(); render(true); return true;
    // カタカナ禁止
    case "ktStart": ktRound(); render(true); return true;
    case "ktGo": ktStartClock(); play("flip"); render(true); return true;
    case "ktHit": { const kt = g.kt; kt.log.push({ w: kt.word, ok: true }); kt.got[kt.who]++; ktWord(); play("pinpon"); vib(15); render(); return true; }
    case "ktOut": { const kt = g.kt; kt.log.push({ w: kt.word, ok: false }); ktWord(); play("buzzer"); vib(60); render(); return true; }
    case "ktNext": {
      const kt = g.kt, n = S.members.length;
      if (kt.round % n !== 0) { ktRound(); render(true); return true; }
      // 1周分（この周の各自の点）で一番少ない人
      kt.lapGot = S.members.map((_, k) => kt.got[k] - (kt.base?.[k] || 0));
      const min = Math.min(...kt.lapGot), max = Math.max(...kt.lapGot);
      kt.losers = min === max ? [] : S.members.map((_, k) => k).filter((k) => kt.lapGot[k] === min);
      kt.base = [...kt.got]; kt.phase = "lap"; play(kt.losers.length ? "buzzer" : "fanfare"); render(true); return true;
    }
    case "ktGacha": startGacha(g.kt.losers, 1, "kata", g.kt); render(true); return true;
    case "ktAccept": case "ktAgain": applyAdds(); g.gacha = []; ktRound(); render(true); return true;
  }
  return false;
}
