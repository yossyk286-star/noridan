// 案30 2つ目のテスト（1〜2分）：全ゲームを短く押して回って、JSエラーと「設定のしぼり込みをすり抜けた札」を見つける
// 「お酒なし」「体に触るのなし」ON・「古今東西」OFF で遊んで、札（#card）に出た文を SOBER_NG / TOUCH_NG / KOKON_NG で確かめる
// node scripts/test-play.js   （先に node web-preview/build.mjs）。STEPS=押す回数（既定25）。失敗したら終了コード1
const { chromium } = require('playwright');
const path = require('path');
const HTML = 'file://' + path.join(__dirname, '..', 'web-preview', 'noridan.html');
const STEPS = +(process.env.STEPS || 25);
const SKIP = /^(quit|home|menu|sheet|step1|reset|endGame|toHome|back|endArm|members|again|other|share|qr|nextPick|scores|undo|rules|end|drSave)$/i;
(async () => {
  const browser = await chromium.launch();
  const modes = await (async () => { const p = await browser.newPage(); await p.goto(HTML); const m = await p.evaluate(() => MODE_LIST.filter((x) => x.cat !== 'deep').map((x) => x.m)); await p.close(); return m; })();
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null; // ONLY=tilt,deko で一部だけ
  const runs = [{ mem: ['たろう', 'はなこ', 'じろう', 'さくら'], modes }, { mem: ['ゆう', 'あや'], modes: ['odai', 'aru', 'vote', 'pittari'] }].map((r) => ({ ...r, modes: only ? r.modes.filter((m) => only.includes(m)) : r.modes }));
  let fails = 0;
  for (const run of runs) for (const m of run.modes) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await ctx.newPage();
    const errs = new Set(), leaks = new Set();
    page.on('pageerror', (e) => errs.add(e.message.split('\n')[0]));
    await page.addInitScript(() => {
      let s = 4242; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      try { localStorage.setItem('nd_sober', 'true'); localStorage.setItem('nd_notouch', 'true'); localStorage.setItem('nd_kokon', 'false'); localStorage.setItem('nd_entrance', 'false'); } catch {}
    });
    await page.goto(HTML);
    await page.waitForTimeout(500);
    const check = async () => {
      const hit = await page.evaluate(() => {
        const c = document.querySelector('#card:not(.mid)');
        if (!c || c.closest('[aria-hidden="true"]')) return null;
        const t = c.innerText.replace(/[​⁠]/g, '');
        // 遊び方の説明（「手のひらに乗せて」「おでこに当てる」）は札やないので外す
        const u = t.replace(/手のひらに(平らに)?乗せ|おでこに当て/g, '');
        const re = [SOBER_NG, TOUCH_NG, KOKON_NG].find((r) => r.test(u));
        return re ? `${u.replace(/\s+/g, ' ').slice(0, 70)}（${u.match(re)[0]}）` : null;
      }).catch(() => null);
      if (hit) leaks.add(hit);
    };
    try {
      for (const nm of run.mem) { await page.fill('#inName', nm); await page.press('#inName', 'Enter'); }
      await page.click('[data-act=step2]');
      await page.waitForTimeout(300);
      if (!(await page.$(`[data-act=start][data-m=${m}]`))) { await page.click('[data-act=modeTab][data-v=all]'); await page.waitForTimeout(300); }
      await page.click(`[data-act=start][data-m=${m}]`, { timeout: 3000, force: true });
      await page.waitForTimeout(500);
      for (let i = 0; i < STEPS; i++) {
        const k = await page.evaluate((skip) => {
          const re = new RegExp(skip, 'i');
          const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight && !e.disabled; };
          const c = [...document.querySelectorAll('[data-act],button')].filter((e) => vis(e) && !re.test(e.getAttribute('data-act') || '') && !/やめる|ホーム|結果発表/.test(e.innerText || ''));
          c.forEach((e, j) => e.setAttribute('data-t', j));
          return c.length ? Math.floor(Math.random() * c.length) : -1;
        }, SKIP.source);
        if (k < 0) { await page.waitForTimeout(800); continue; }
        await page.click(`[data-t="${k}"]`, { timeout: 1000, force: true }).catch(() => {});
        await page.waitForTimeout(250);
        await check();
      }
    } catch (e) { errs.add('crawl: ' + e.message.split('\n')[0]); }
    const tag = `${m}(${run.mem.length}人)`;
    if (errs.size || leaks.size) { fails++; console.log(`NG  ${tag}`); errs.forEach((e) => console.log('    JSエラー: ' + e)); leaks.forEach((l) => console.log('    すり抜け: ' + l)); }
    else console.log(`ok  ${tag}`);
    await ctx.close();
  }
  await browser.close();
  console.log(fails ? `\n${fails} こ失敗` : '\nぜんぶ ok');
  process.exit(fails ? 1 : 0);
})();
