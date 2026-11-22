// 折り返しチェック：お題・罰・クイズなど全部の文を、実際のカードと同じ字・幅に流し込んで、読みにくい折れ方を洗い出す
// node scripts/wraplab.js <出力json> [幅,幅...]   例: node scripts/wraplab.js /tmp/wl.json 320,390
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const HTML = 'file://' + path.join(__dirname, '..', 'web-preview', 'noridan.html');
const D = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'data', n + '.json'), 'utf8'));
const strs = [];
const add = (kind, arr) => { for (const t of arr) { const s = typeof t === 'string' ? t : t && (t.text || t.q || t.t); if (s) strs.push([kind, s]); } };
const odai = D('odai'); for (const k of Object.keys(odai)) if (!k.startsWith('_')) add('odai:' + k, odai[k]);
const bs = D('batsu'); for (const k of Object.keys(bs)) add('batsu:' + k, bs[k]);
const dt = D('date'); add('date:odai', dt.odai.filter ? dt.odai : Object.values(dt.odai).flat()); add('date:batsu', dt.batsu.filter ? dt.batsu : Object.values(dt.batsu).flat());
const kg = D('king'); for (const k of Object.keys(kg)) if (!k.startsWith('_')) add('king:' + k, kg[k]);
const vt = D('vote'); for (const k of Object.keys(vt)) if (!k.startsWith('_')) add('vote:' + k, vt[k]);
const ev = D('events'); add('event', ev);
const walk = (o, kind, out) => { if (typeof o === 'string') { if (o.length >= 7 && /[\u3040-\u30ff\u4e00-\u9fff]/.test(o)) out.push([kind, o]); } else if (Array.isArray(o)) o.forEach((x) => walk(x, kind, out)); else if (o && typeof o === 'object') for (const k of Object.keys(o)) if (!k.startsWith('_')) walk(o[k], kind, out); };
const noteStr = []; walk(D('help'), 'note:help', noteStr); walk(D('why'), 'note:why', noteStr);
const qStr = []; for (const f of ['quiz', 'doubt', 'pittari', 'ito', 'wolf', 'ngwords', 'faces', 'gesture', 'homeru', 'deko', 'yama', 'bpass']) walk(D(f), 'q:' + f, qStr);
strs.push(...noteStr, ...qStr);
const NAMES = [['たろう', 'はなこ', 'じろう'], ['ゆうたろう', 'あやのさん', 'みかこちゃん']];
const widths = (process.argv[3] || '320,390').split(',').map(Number);
const LAB = (strs, names) => {
  const out = [];
  const card = document.querySelector('#card .txt'); const cw = card.clientWidth;
  const host = document.createElement('div'); host.id = 'lab';
  host.style.cssText = `position:fixed;left:0;top:0;width:${cw}px;visibility:hidden;pointer-events:none;z-index:-1`;
  document.body.appendChild(host);
  const lines = (el) => { const m = new Map(); const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const inMark = !!n.parentElement.closest('mark'); for (let k = 0; k < n.textContent.length; k++) { const ch = n.textContent[k]; if (/\s|\u200b|\u2060/.test(ch)) continue; const r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + 1); const rc = r.getClientRects()[0]; if (!rc || !rc.width) continue; const key = Math.round(rc.top / 4); const e = m.get(key) || { t: '', mk: new Set() }; e.t += ch; if (inMark) e.mk.add(n.parentElement.closest('mark')); m.set(key, e); } }
    return [...m.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1]); };
  for (const [kind, tpl] of strs) {
    const html = fill(tpl.replace(/\{A\}/g, '3').replace(/\{B\}/g, '5'), 0);
    const prof = /^batsu|^date:batsu/.test(kind) ? 'gacha' : /^note:/.test(kind) ? 'note' : /^q:/.test(kind) ? 'q' : 'card';
    const p = document.createElement('p'); p.className = prof === 'gacha' ? '' : 'txt';
    if (prof === 'note') { host.className = ''; p.style.cssText = 'font-family:var(--body);font-weight:700;font-size:15px;line-height:1.55;margin:0;overflow-wrap:anywhere;line-break:strict'; }
    else if (prof === 'q') { host.className = 'odai'; p.style.cssText = 'font-family:var(--body);font-weight:900;font-size:clamp(18px,5.6vw,23px);line-height:1.5;margin:0;overflow-wrap:anywhere;line-break:strict;text-wrap:balance'; }
    else if (prof === 'gacha') { host.className = 'gacha-txt'; p.style.cssText = 'font-family:var(--display);font-size:clamp(19px,5.6vw,24px);line-height:1.4;margin:0;overflow-wrap:anywhere'; }
    else { host.className = 'odai'; p.style.cssText = `font-size:${fitSize(html, false)};flex:none;display:block;margin:0`; }
    p.innerHTML = `<span>${html}</span>`; host.innerHTML = ''; host.appendChild(p); jaWrap(host);
    if (prof === 'card') { let px = parseFloat(getComputedStyle(p).fontSize), g = 0; const px0 = px; while (p.scrollWidth > p.clientWidth + 1 && px > Math.max(13, px0 * 0.62) && g++ < 30) { px -= 1; p.style.fontSize = px + 'px'; } if (p.scrollWidth > p.clientWidth + 1) p.style.overflowWrap = 'anywhere'; }
    if (prof === 'card') { let px = parseFloat(getComputedStyle(p).fontSize), g = 0; const px0 = px; while (p.scrollWidth > p.clientWidth + 1 && px > Math.max(13, px0 * 0.62) && g++ < 30) { px -= 1; p.style.fontSize = px + 'px'; } if (p.scrollWidth > p.clientWidth + 1) p.style.overflowWrap = 'anywhere'; }
    const L = lines(p); const T = L.map((x) => x.t);
    const flags = [];
    if (L.length > 1) {
      const strip = (s) => s.replace(/[、。！？!?」』）…ー〜～]/g, '');
      T.forEach((l, i) => { if (!i) return; const pv = T[i - 1];
        if (/^(は|が|を|に|で|と|も|へ|の|や|から|まで|より|って|だけ|など|ほど|ので|のに|けど|ね|よ|ます|です|ない|した|する|てる|てな|やで|やん)/.test(l) && /[一-龥ァ-ヶー0-9」』）]$/.test(pv)) flags.push('行頭が助詞/語尾:' + l.slice(0, 4));
        if (/\d$/.test(pv) && /^[秒回個つ周％%分円人枚年度日時間件杯本問番歳]/.test(l)) flags.push('数字と単位が別行');
        if (/[「『（]$/.test(pv)) flags.push('かぎ括弧の開きだけ行末');
        if (/^[、。！？!?」』）…ー〜～ぁぃぅぇぉっゃゅょ]/.test(l)) flags.push('行頭に約物/小書き');
      });
      const last = strip(T[T.length - 1]); if ([...last].length <= 2) flags.push('最終行が' + [...last].length + '字:' + last);
      const lens = T.map((l) => [...l].length); const mx = Math.max(...lens);
      if (L.length >= 3 && lens[lens.length - 1] < mx * 0.3) flags.push('最終行が短い(' + lens.join('/') + ')');
      if (lens.length > 2 && Math.min(...lens.slice(0, -1)) < mx * 0.3) flags.push('行の長さがガタガタ(' + lens.join('/') + ')');
      L.forEach((x, i) => { if (x.mk.size) for (const m of x.mk) { const spans = L.filter((y) => y.mk.has(m)).length; if (spans > 1) flags.push('名前が2行にまたがる'); } });
      // かぎ括弧の中身が短いのに割れた
      const q = /「([^」]{1,9})」/g; let mm; const joined = T.join('|'); while ((mm = q.exec(joined.replace(/\|/g, '\u0001')))) { if (mm[1].includes('\u0001')) flags.push('短い「」が割れた:' + mm[1].replace('\u0001', '/')); }
    }
    out.push({ kind, tpl, px: parseFloat(getComputedStyle(p).fontSize), lines: T, flags: [...new Set(flags)], prof });
  }
  host.remove(); return out;
};
(async () => {
  const browser = await chromium.launch(); const res = {};
  for (const w of widths) for (let ni = 0; ni < NAMES.length; ni++) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 350 ? 640 : 844 }, deviceScaleFactor: 1, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(HTML); await page.waitForTimeout(800);
    for (const nm of NAMES[ni]) { await page.fill('#inName', nm); await page.press('#inName', 'Enter'); await page.waitForTimeout(100); }
    await page.click('[data-act=step2]'); await page.waitForTimeout(300);
    await page.click('[data-act=start][data-m=odai]'); await page.waitForTimeout(600);
    await page.evaluate(() => document.querySelector('[data-act=introGo]')?.click()); await page.waitForTimeout(1500);
    await page.waitForSelector('#card .txt',{timeout:5000}).catch(async()=>{await page.screenshot({path:'/tmp/claude-0/lab_err.png'});});
    const r = await page.evaluate(`(${LAB.toString()})(${JSON.stringify(strs)})`);
    res[`${w}_${ni}`] = r; console.log(w, ni, r.length, 'strings', r.filter((x) => x.flags.length).length, 'flagged');
    await ctx.close();
  }
  fs.writeFileSync(process.argv[2] || '/tmp/wraplab.json', JSON.stringify(res)); await browser.close();
})();
