// チラつき検査（Playwright）。node scripts/flicker.js [出力先] [odai,king,...]
// 1回押すごとに、押す前と押した0.8秒後のどっちにも見えてる字が、その間に消えた（不透明度0.5未満・画面から外れた・作り直しで一瞬なくなった）かを毎フレーム調べる。
// 同じ画面のまま（S.navKey が変わらん時）だけ数える。画面が変わる時のスライドは数えへん。ほかに横スクロール・設定のスクロール位置も見る
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const HTML = 'file://' + path.join(__dirname, '..', 'web-preview', 'noridan.html');
const OUT = process.argv[2] || path.join(require('os').tmpdir(), 'noridan-flicker');
const only = process.argv[3] ? process.argv[3].split(',') : null;
const STEPS = +(process.env.STEPS || 40);
const MODES = ["home","odai","king","sugoroku","memory","tilt","shake","stop","reflex","voice","rtap","yama","nyok","bpass","deko","whack","ngword","doubt","homeru","gesture","face","draw","wolf","quiz","ito","hilo","pittari","vote"];
fs.mkdirSync(OUT, { recursive: true });

// ページの中で動かす：押してから ms ミリ秒、毎フレーム見えてる字を集める
const WATCH = (ms) => new Promise((res) => {
  const sel = 'button,p,b,h1,h2,small,span,li,em,strong,i';
  const seen = () => {
    const out = new Map();
    for (const e of document.querySelectorAll(sel)) {
      if (e.closest('[aria-hidden="true"],svg,.deal-out')) continue;
      const own = [...e.childNodes].filter((c) => c.nodeType === 3).map((c) => c.nodeValue).join('').replace(/[​⁠\s]/g, '');
      if (!own || /\d/.test(own)) continue; // 数字は動くので見ない
      const b = e.getBoundingClientRect();
      if (b.width < 2 || b.height < 2 || b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth) continue;
      let op = 1, x = e; while (x && x.nodeType === 1) { const s = getComputedStyle(x); if (s.visibility === 'hidden' || s.display === 'none') { op = 0; break; } op *= +s.opacity; x = x.parentElement; }
      const key = own.slice(0, 24);
      out.set(key, Math.max(out.get(key) || 0, op));
    }
    return out;
  };
  const frames = []; const t0 = performance.now(); const nav0 = window.__nav ? window.__nav() : '';
  const tick = () => { frames.push(seen()); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res({ frames: frames.map((m) => [...m]), nav0, nav1: window.__nav ? window.__nav() : '' }); };
  tick();
});

(async () => {
  const browser = await chromium.launch();
  const report = {}; let total = 0;
  for (const m of (only || MODES)) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
    const page = await ctx.newPage();
    const errs = []; const hits = [];
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    await page.addInitScript(() => { let s = 4242; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); });
    await page.goto(HTML); await page.waitForTimeout(700);
    await page.evaluate(() => { window.__nav = () => { try { return (S.navKey || '') + '|' + (S.game?.phase || '') + '|' + (overlay._kind || ''); } catch { return ''; } }; });
    // 押して、チラついた字を記録
    const press = async (selector, label) => {
      const w = page.evaluate(WATCH, 800);
      try { await page.click(selector, { timeout: 1500, force: true }); } catch { await w; return; }
      const r = await w;
      if (r.nav0.split('|')[0] !== r.nav1.split('|')[0]) return; // 画面が変わった
      const F = r.frames.map((f) => new Map(f));
      const first = F[0], last = F[F.length - 1];
      const blink = [];
      for (const [k, v] of first) {
        if (v < 0.9 || (last.get(k) || 0) < 0.9) continue;
        const low = Math.min(...F.map((f) => f.get(k) ?? 0));
        if (low < 0.5) blink.push(`${k}(${low.toFixed(2)})`);
      }
      if (blink.length) { hits.push({ step: label, nav: r.nav0 + ' -> ' + r.nav1, blink: blink.slice(0, 8) }); total++;
        if (hits.length <= 6) await page.screenshot({ path: path.join(OUT, `${m}_${hits.length}.png`) }); }
    };
    try {
      for (const nm of ['たろう', 'はなこ', 'じろう', 'さくら']) { await page.fill('#inName', nm); await page.press('#inName', 'Enter'); await page.waitForTimeout(60); }
      if (m === 'home') {
        await press('[data-act=step2]', 'step2'); await page.waitForTimeout(500);
        for (const v of ['all', 'basic', 'talk', 'brain', 'phone', 'fav']) await press(`[data-act=modeTab][data-v=${v}]`, 'tab ' + v);
        await press('[data-act=sheet]', 'sheet open'); await page.waitForTimeout(500);
        // 設定シート：下の方のスイッチを押してスクロール位置が戻らんか
        const sw = await page.$$('.sheet [role=switch]');
        for (let k = 0; k < sw.length; k++) {
          const y0 = await page.evaluate(() => document.querySelector('.sheet')?.scrollTop || 0);
          await page.evaluate((k) => { const b = document.querySelectorAll('.sheet [role=switch]')[k]; b.scrollIntoView({ block: 'center' }); }, k);
          const y1 = await page.evaluate(() => document.querySelector('.sheet')?.scrollTop || 0);
          const lbl = await page.evaluate((k) => document.querySelectorAll('.sheet [role=switch]')[k].innerText.split('\n')[0], k);
          await page.evaluate((k) => document.querySelectorAll('.sheet [role=switch]')[k].setAttribute('data-fk', k), k);
          await press(`[data-fk="${k}"]`, 'switch ' + lbl);
          await page.waitForTimeout(250);
          const y2 = await page.evaluate(() => document.querySelector('.sheet')?.scrollTop || 0);
          if (Math.abs(y2 - y1) > 4 && !(await page.$('.confirm, .night-ask'))) hits.push({ step: 'switch ' + lbl, scroll: `${y1}->${y2}` });
          await press(`[data-fk="${k}"]`, 'switch back ' + lbl); await page.waitForTimeout(200);
          if (await page.$('[data-act=nightAskNo], [data-act=nightAskCancel]')) await page.click('[data-act=nightAskNo], [data-act=nightAskCancel]').catch(() => {});
        }
      } else {
        await page.click('[data-act=step2]'); await page.waitForTimeout(400);
        if (!(await page.$(`[data-act=start][data-m=${m}]`))) { await page.click('[data-act=modeTab][data-v=all]'); await page.waitForTimeout(400); }
        await page.click(`[data-act=start][data-m=${m}]`, { timeout: 3000 }); await page.waitForTimeout(700);
        for (let i = 0; i < STEPS; i++) {
          const cands = await page.evaluate(() => {
            const vis = (e) => { const b = e.getBoundingClientRect(); const s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && b.bottom > 0 && b.top < innerHeight && !e.disabled; };
            return [...document.querySelectorAll('[data-act],button')].filter(vis).map((e, k) => { e.setAttribute('data-fl', k); return { k, act: e.getAttribute('data-act') || '', t: (e.innerText || '').trim().slice(0, 12) }; });
          });
          const pool = cands.filter((c) => !/^(quit|home|step1|reset|endGame|toHome|back|members|share|qr|nextPick|undo|endArm|medArm)$/i.test(c.act) && !/やめる|ホーム/.test(c.t));
          if (!pool.length) { await page.waitForTimeout(1200); continue; }
          const c = pool[Math.floor(Math.random() * pool.length)];
          await press(`[data-fl="${c.k}"]`, `${c.act}:${c.t}`);
          await page.waitForTimeout(200);
        }
      }
    } catch (e) { errs.push('run: ' + e.message.split('\n')[0]); }
    report[m] = { errs: [...new Set(errs)], hits };
    console.log(m, hits.length, 'flicker', errs.length, 'errs');
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'flicker_' + (only ? only[0] : 'all') + '.json'), JSON.stringify(report, null, 1));
  console.log('total', total);
  await browser.close();
})();
