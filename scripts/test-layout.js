// 案3（12/22）崩れの自動チェック：全ゲームを短く押して回って、字の崩れ・押しにくいボタン・はみ出しを見つける（Playwright）
// node scripts/test-layout.js   （先に node web-preview/build.mjs）。失敗したら終了コード1
// 見る組み合わせ: 390px×4人・320px×8人（長い名前）・375px×2人。ONLY=odai,king で一部だけ、STEPS=押す回数（既定14）、JOBS=同時に回す数（既定3）
// 見ること:
//   字   … 行の頭に「、。？！」』）」が来る・最後の行が1字だけ・文字が「…」で切れてる
//   44px … 押せる所が44px四方より小さい（周りまで押せる広さで測る）
//   はみ出し … 画面の横にスクロールが出る・札やボタンが画面の外にはみ出す
// 動いてる途中の字（回る「本日の戦犯」・入場の帯など）は、動きを最後まで進めてから測る。わざとの物は ALLOW に書く
const { chromium } = require('playwright');
const path = require('path');
const HTML = 'file://' + path.join(__dirname, '..', 'web-preview', 'noridan.html');
const STEPS = +(process.env.STEPS || 14);
const JOBS = +(process.env.JOBS || 3);
const SKIP = /^(quit|home|menu|sheet|step1|reset|endGame|toHome|back|endArm|members|again|other|share|qr|nextPick|scores|undo|rules|end|drSave)$/i;
// わざとそうしてる所（理由つき）。文字列の一部が合えば外す
const ALLOW = [
  /^字: (START|GOAL)/,          // すごろくの盤のマス（小さいマスに入れる字）
  /sg-cell/,                    // すごろくの盤のマスは盤の大きさに合わせて小さい
  /\(del\) 32×32/,              // メンバーの名前の×：見た目32px・押せる所は周り44px（隣の名前の押せる所と少し重なるので測ると小さく出る）
  /\(scores\) 30×30/,           // 上の「+N」：見た目30px・押せる所は周り44px（隣の丸と重なる）
];
const CONFIGS = [
  { w: 390, h: 844, mem: ['たろう', 'はなこ', 'じろう', 'さくら'] },
  { w: 320, h: 568, mem: ['けんたろう', 'ゆうすけ', 'はなこ', 'じろう', 'さくら', 'みさき', 'こうへい', 'あやか'] },
  { w: 375, h: 667, mem: ['ゆう', 'あや'] },
];

const AUDIT = () => {
  const process_sel = (e) => { const c = (x) => x.tagName.toLowerCase() + (typeof x.className === 'string' && x.className ? '.' + x.className.trim().split(/\s+/)[0] : ''); return (e.parentElement ? c(e.parentElement) + '>' : '') + c(e); };
  try { document.getAnimations().forEach((a) => { try { a.finish(); } catch { a.cancel(); } }); } catch {}
  const out = [];
  const vis = (e) => { const b = e.getBoundingClientRect(); const s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth; };
  const hidden = (e) => e.closest('[aria-hidden="true"],svg,script,style,.sg-board,.ent,.entrance,[inert]');
  const name = (e) => (e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 16);
  const sel = (e) => process_sel(e);
  // はみ出し
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('はみ出し: 画面が横にスクロールする');
  for (const e of document.querySelectorAll('#card, .big, .row2 > button, .pen-tile, .mode-card')) {
    if (!vis(e) || hidden(e)) continue;
    const b = e.getBoundingClientRect();
    if (b.right > innerWidth + 2 || b.left < -2) out.push(`はみ出し: ${name(e)} が画面の外（${Math.round(b.left)}〜${Math.round(b.right)}px）`);
  }
  // 44px
  for (const e of document.querySelectorAll('button,[data-act],input,a')) {
    if (!vis(e) || hidden(e) || e.disabled) continue;
    const b = e.getBoundingClientRect();
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const hit = (x, y) => { if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return true; const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t) || t.contains(e)); };
    const okW = b.width >= 43.5 || (hit(cx - 21, cy) && hit(cx + 21, cy));
    const okH = b.height >= 43.5 || (hit(cx, cy - 21) && hit(cx, cy + 21));
    if (!okW || !okH) out.push(`44px: 「${name(e)}」(${e.getAttribute('data-act') || e.tagName.toLowerCase()}) ${b.width | 0}×${b.height | 0}`);
  }
  // 字
  for (const el of document.querySelectorAll('p,b,span,small,em,h1,h2,h3,button,dt,dd,li,strong,i,div')) {
    if (!vis(el) || hidden(el)) continue;
    const tn = [...el.childNodes].filter((c) => c.nodeType === 3 && c.textContent.trim());
    if (!tn.length) continue;
    const st = getComputedStyle(el);
    if (st.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1 && parseFloat(st.fontSize) > 12.5) out.push(`字: 「${name(el)}」が…で切れてる [${sel(el)}]`);
    const lines = new Map();
    for (const t of tn) for (let k = 0; k < t.textContent.length; k++) {
      const ch = t.textContent[k]; if (/\s|\u200b|\u2060/.test(ch)) continue;
      const rg = document.createRange(); rg.setStart(t, k); rg.setEnd(t, k + 1); const rc = rg.getClientRects()[0]; if (!rc || !rc.width) continue;
      const key = Math.round((rc.top + rc.height / 2) / 6); lines.set(key, (lines.get(key) || '') + ch);
    }
    const L = [...lines.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    if (L.length < 2) continue;
    const head = L.slice(1).find((l) => /^[、。，．？！?!」』）〕]/.test(l));
    const last = L[L.length - 1].replace(/[、。！？!?）」』…]/g, '');
    if (head) out.push(`字: 行の頭に「${head[0]}」 ${L.join('／').slice(0, 40)} [${sel(el)}]`);
    else if ([...last].length === 1 && /[ぁ-んァ-ヶ一-龥]/.test(last)) out.push(`字: 最後の行が1字 ${L.join('／').slice(0, 40)} [${sel(el)}]`);
  }
  return [...new Set(out)];
};

async function runOne(browser, cfg, m) {
  const ctx = await browser.newContext({ viewport: { width: cfg.w, height: cfg.h }, hasTouch: true });
  const page = await ctx.newPage();
  const errs = new Set(), probs = new Map();
  page.on('pageerror', (e) => errs.add(e.message.split('\n')[0]));
  await page.addInitScript(() => {
    let s = 4242; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    try { localStorage.setItem('nd_entrance', 'false'); } catch {}
  });
  const audit = async (where) => {
    const r = await page.evaluate(AUDIT).catch(() => []);
    for (const x of r) if (!ALLOW.some((a) => a.test(x)) && !probs.has(x)) probs.set(x, where);
  };
  try {
    await page.goto(HTML);
    await page.waitForTimeout(400);
    for (const nm of cfg.mem) { await page.fill('#inName', nm); await page.press('#inName', 'Enter'); }
    await audit('メンバー');
    await page.click('[data-act=step2]');
    await page.waitForTimeout(300);
    await audit('ホーム');
    if (!(await page.$(`[data-act=start][data-m=${m}]`))) { await page.click('[data-act=modeTab][data-v=all]'); await page.waitForTimeout(300); }
    await page.click(`[data-act=start][data-m=${m}]`, { timeout: 3000, force: true });
    await page.waitForTimeout(500);
    await audit('説明');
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
      await audit(`${i + 1}回目`);
    }
  } catch (e) { errs.add('crawl: ' + e.message.split('\n')[0]); }
  await ctx.close();
  return { errs: [...errs], probs: [...probs.entries()] };
}

module.exports = { AUDIT, ALLOW, HTML, CONFIGS };
if (require.main === module) (async () => {
  const browser = await chromium.launch();
  const all = await (async () => { const p = await browser.newPage(); await p.goto(HTML); const r = await p.evaluate(() => MODE_LIST.filter((x) => x.cat !== 'deep').map((x) => ({ m: x.m, min: x.min || 2 }))); await p.close(); return r; })();
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const jobs = [];
  for (const cfg of CONFIGS) for (const { m, min } of all) if (cfg.mem.length >= min && (!only || only.includes(m))) jobs.push({ cfg, m });
  let fails = 0, next = 0;
  const seen = new Set();
  const work = async () => {
    while (next < jobs.length) {
      const { cfg, m } = jobs[next++];
      const r = await runOne(browser, cfg, m);
      const tag = `${m}(${cfg.w}px・${cfg.mem.length}人)`;
      const fresh = r.probs.filter(([x]) => !seen.has(x)); fresh.forEach(([x]) => seen.add(x)); // 同じ崩れ（ホームなど）は1回だけ出す
      if (r.errs.length || fresh.length) { fails++; console.log(`NG  ${tag}`); r.errs.forEach((e) => console.log('    JSエラー: ' + e)); fresh.forEach(([x, w]) => console.log(`    ${x}（${w}）`)); }
      else console.log(`ok  ${tag}`);
    }
  };
  await Promise.all(Array.from({ length: JOBS }, work));
  await browser.close();
  console.log(fails ? `\n${fails} こ崩れあり` : '\n崩れなし');
  process.exit(fails ? 1 : 0);
})();
