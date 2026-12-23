// 12/22 新しい遊びのお題を1枚ずつ全部出して、字の崩れ・はみ出しを見る（test-layout.js は押す場所がランダムなので、お題の全部は通らん）
// node scripts/test-layout-data.js   （先に node web-preview/build.mjs）。失敗したら終了コード1
const { chromium } = require('playwright');
const { AUDIT, ALLOW, HTML } = require('./test-layout');
const SIZES = [{ w: 320, h: 568 }, { w: 375, h: 667 }, { w: 390, h: 844 }];
const MEM = ['けんたろう', 'ゆうすけ', 'はなこ', 'さくら'];
// mode: どのゲームか / items: ページの中で配る札の一覧 / views: 札ごとに見る画面（state を書きかえて描く）
const CASES = [
  { mode: 'dotchi', items: () => Object.entries(DATA.dotchi).filter(([k]) => k[0] !== '_').flatMap(([, v]) => v), views: [
    (x) => { const dc = S.game.dc; dc.q = x; dc.phase = 'pick'; },
    (x) => { const dc = S.game.dc; dc.q = x; dc.ans = [0, 0, 1, 1].map((v, i) => (i < S.members.length ? v : -1)).slice(0, S.members.length); dc.phase = 'reveal'; },
    (x) => { const dc = S.game.dc; dc.q = x; dc.ans = S.members.map((_, i) => (i === 0 ? 1 : 0)); dc.phase = 'reveal'; },
  ] },
  { mode: 'donohen', items: () => [...DATA.donohen.all, ...DATA.donohen.jigoku], views: [
    (x) => { const d = S.game.dh; d.pair = x; d.target = 50; d.phase = 'see'; },
    (x) => { const d = S.game.dh; d.pair = x; d.guess = 50; d.phase = 'guess'; },
    (x) => { const d = S.game.dh; d.pair = x; d.target = 97; d.guess = 3; d.phase = 'result'; },
  ] },
  { mode: 'nazo', items: () => DATA.nazo.list, views: [
    (x) => { const d = S.game.nz; d.item = x; d.showA = true; d.phase = 'see'; },
    (x) => { const d = S.game.nz; d.item = x; d.hint = 2; d.last = '関係ない'; d.cnt = { y: 9, n: 9, x: 9 }; d.phase = 'ask'; },
    (x) => { const d = S.game.nz; d.item = x; d.phase = 'hitWho'; },
    (x) => { const d = S.game.nz; d.item = x; d.phase = 'lose'; },
  ] },
  { mode: 'dare', items: () => [...DATA.dare.hajime, ...DATA.dare.miuchi], views: [
    (x) => { const d = S.game.da; d.q = x; d.k = 1; d.err = '答えを書いてな'; d.phase = 'write'; },
    (x) => { const d = S.game.da; d.q = x; d.ans = S.members.map(() => 'ゴリラみたいなやつ'); d.order = S.members.map((_, i) => i); d.r = 0; d.shown = true; d.phase = 'read'; },
    (x) => { const d = S.game.da; d.q = x; d.king = [0]; d.caught = [1, 2]; d.phase = 'end'; },
  ] },
  { mode: 'hint', items: () => Object.values(DATA.deko).flat(), views: [
    (x) => { const h = S.game.hk; h.word = x; h.err = 'お題そのもの・その一部はアカン'; h.phase = 'write'; },
    (x) => { const h = S.game.hk; h.word = x; h.writers.forEach((i, k) => { h.hints[i] = k ? 'しろくてまるい' : 'ふわふわ'; }); h.phase = 'check'; },
    (x) => { const h = S.game.hk; h.word = x; h.ok = false; h.phase = 'result'; },
  ] },
  { mode: 'gyaku', items: () => Object.entries(DATA.gyaku).filter(([k]) => k[0] !== '_').flatMap(([, v]) => v), views: [
    (x) => { const d = S.game.gy; d.word = x; d.err = 'マイクが使えへん。スマホの設定でマイクを許可してな'; d.phase = 'handA'; },
    (x) => { const d = S.game.gy; gyA = gyB = { x: new Float32Array(9), rate: 9 }; d.word = x; d.phase = 'judge'; },
    (x) => { const d = S.game.gy; d.word = x; d.ok = false; d.phase = 'result'; },
  ] },
  { mode: 'round3', items: () => Object.values(DATA.deko).flat(), views: [
    (x) => { const r = S.game.r3; r.round = 1; r.deck = [x, 'a']; r.left = 40; r.phase = 'play'; },
  ] },
];
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;

(async () => {
  const browser = await chromium.launch();
  let fails = 0;
  for (const c of CASES) {
    if (ONLY && !ONLY.includes(c.mode)) continue;
    for (const sz of SIZES) {
      const page = await browser.newPage({ viewport: { width: sz.w, height: sz.h } });
      const errs = [];
      page.on('pageerror', (e) => errs.push(e.message.split('\n')[0]));
      await page.addInitScript(() => { try { localStorage.setItem('nd_entrance', 'false'); } catch {} });
      await page.goto(HTML);
      await page.waitForTimeout(300);
      for (const nm of MEM) { await page.fill('#inName', nm); await page.press('#inName', 'Enter'); }
      await page.click('[data-act=step2]');
      await page.waitForTimeout(200);
      const probs = await page.evaluate(async ({ mode, items, views, audit }) => {
        S.anim = false;
        newGame(mode, true);
        const list = eval(items)(), out = [];
        const A = eval(audit), V = views.map((v) => eval(v));
        for (let i = 0; i < list.length; i++) for (let k = 0; k < V.length; k++) {
          V[k](list[i]); render();
          await new Promise((r) => requestAnimationFrame(() => r()));
          for (const p of A()) out.push(`${p}（${i + 1}枚目・画面${k + 1}）`);
        }
        return out;
      }, { mode: c.mode, items: '(' + c.items.toString() + ')', views: c.views.map((v) => '(' + v.toString() + ')'), audit: '(' + AUDIT.toString() + ')' });
      const bad = [...new Set(probs.filter((p) => !ALLOW.some((a) => a.test(p))))].concat(errs.map((e) => 'エラー: ' + e));
      if (bad.length) { fails += bad.length; console.log(`NG  ${c.mode}(${sz.w}px)`); bad.slice(0, 12).forEach((b) => console.log('    ' + b)); if (bad.length > 12) console.log(`    ほか ${bad.length - 12} こ`); }
      else console.log(`ok  ${c.mode}(${sz.w}px)`);
      await page.close();
    }
  }
  await browser.close();
  console.log(fails ? `\n${fails} こ崩れあり` : '\n崩れなし');
  process.exit(fails ? 1 : 0);
})();
