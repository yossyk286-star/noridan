// お試し版HTMLを組み立てる: src/data の JSON と script.js を template.html に埋め込む
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(here, p), 'utf8');
const data = (f) => JSON.parse(read(`../src/data/${f}`));
const DATA = { odai: data('odai.json'), events: data('events.json'), board: data('board.json'), batsu: data('batsu.json'), bombs: data('bombs.json'), ngwords: data('ngwords.json'), vote: data('vote.json'), ito: data('ito.json'), marks: data('marks.json').marks, gesture: data('gesture.json'), homeru: data('homeru.json'), help: data('help.json'), wolf: data('wolf.json'), pittari: data('pittari.json'), why: data('why.json'), bpass: data('bpass.json'), quiz: data('quiz.json'), faces: data('faces.json').list, deko: data('deko.json').cats, doubt: data('doubt.json').list, king: data('king.json'), yama: data('yama.json'), qr: data('qr.json'), live: data('live.json'), date: data('date.json'), aru: data('aru.json'), hiso: data('hiso.json'), jiko: data('jiko.json'), duo: data('duo.json').map, icchi: data('icchi.json'), ogiri: data('ogiri.json'), katakana: data('katakana.json').list, oshi: data('oshi.json'), dotchi: data('dotchi.json'), donohen: data('donohen.json'), nazo: data('nazo.json'), dare: data('dare.json'), tendon: data('tendon.json'), heisei: data('heisei.json'), ryuko: data('ryuko.json'), gyaku: data('gyaku.json'), place: data('place.json') };

// BudouX：日本語を文節の切れ目でだけ折り返すための部品（Safari でも効くように自前で入れる）
const script = (read('vendor/budoux-ja.js') + '\n' + read('script.js') + '\n' + read('extras.js') + '\n' + read('newgames.js') + '\n' + read('newgames2.js') + '\n' + read('newgames3.js') + '\n' + read('newgames4.js') + '\n' + read('newgames5.js') + '\n' + read('tonight.js') + '\n' + read('motion.js') + '\n' + read('live.js') + '\n' + read('views.js')).replace('/*DATA*/null', JSON.stringify(DATA));
const page = read('template.html').replace('/*SCRIPT*/', () => script);
writeFileSync(join(here, 'noridan.html'), page);
console.log('built web-preview/noridan.html');

// 案5 Web版のフォントを自分のサイトに置く。Google Fonts の CSS と字のファイルを、組み立てる時（Vercel のビルド）に
// dist/fonts/ に落として、CSS の中の場所を自分のサイトに書き換える。遊んでる人のスマホは Google に取りにいかへん
// （電波が弱くてもロゴが普通の字にならへん・プラポリの「外に送らへん」とも合う）。
// 案07 いまは web-preview/fonts/ に @fontsource の字を同梱してる（docs/FONTS.md）。無い時だけ組み立てる時に Google から落とす。
// どっちも無理やったら、スマホの字のまま出す（Google には取りにいかへん）
const GOOGLE_FONTS = /<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\n<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin>\n<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)">/;
const FONT_CSS = read('template.html').match(GOOGLE_FONTS)?.[1];
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'; // woff2 を返してもらう
async function fetchFonts(dir) {
  mkdirSync(dir, { recursive: true });
  let css = await (await fetch(FONT_CSS, { headers: { 'User-Agent': UA } })).text();
  const urls = [...new Set(css.match(/https:\/\/fonts\.gstatic\.com\/[^)\s]+/g) || [])];
  if (!urls.length) throw new Error('字のファイルが見つからへん');
  let k = 0;
  for (let i = 0; i < urls.length; i += 16) {
    await Promise.all(urls.slice(i, i + 16).map(async (u) => {
      const name = createHash('sha1').update(u).digest('hex').slice(0, 12) + '.woff2';
      const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`);
      writeFileSync(join(dir, name), Buffer.from(await r.arrayBuffer()));
      css = css.split(u).join('/fonts/' + name); k++;
    }));
  }
  writeFileSync(join(dir, 'fonts.css'), css);
  console.log(`fonts: ${k} ファイルを ${dir} に置いた`);
  return css;
}
async function selfFonts(out) {
  const dir = join(out, 'fonts'), pre = join(here, 'fonts');
  try {
    if (existsSync(join(pre, 'fonts.css'))) { mkdirSync(dir, { recursive: true }); for (const f of readdirSync(pre)) copyFileSync(join(pre, f), join(dir, f)); return `<style>${read('fonts/fonts.css')}</style>`; }
    return `<style>${await fetchFonts(dir)}</style>`;
  } catch (e) {
    console.warn('fonts: 取ってこれへんかった（スマホの字で出す）:', e.message);
    return '';
  }
}
if (process.argv.includes('--fetch-fonts')) await fetchFonts(join(here, 'fonts'));

// Web公開用（Vercel）：ちゃんとしたHTMLの頭をつけて dist/ に出す。アイコン類は web-preview/public から
if (process.argv.includes('--site')) {
  const out = join(here, '..', 'dist');
  mkdirSync(out, { recursive: true });
  const head = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#141210">
<meta name="description" content="ノリで盛り上がる、みんなで遊べるパーティーゲーム。アホお題・王様ゲーム・ワードウルフ・罰ガチャなど30ゲーム">
<meta property="og:title" content="ノリダン">
<meta property="og:description" content="ノリで盛り上がる、みんなで遊べるパーティーゲーム">
<meta property="og:type" content="website">
<meta property="og:url" content="https://noridan.vercel.app/">
<meta property="og:image" content="https://noridan.vercel.app/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://noridan.vercel.app/og.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="ノリダン">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" type="image/png" href="/icon-192.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<script>
// r7 どのゲームが遊ばれてるかだけ数える（Vercel Web Analytics。名前・お題・結果は送らへん）。
// ゲームを始めたら住所を /g/ゲーム名 に変えて、そのページを見た数として数える。? や # のうしろは消してから送る
window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
window.va("beforeSend", (ev) => { try { if (localStorage.getItem("va-disable")) return null; const u = new URL(ev.url); u.search = ""; u.hash = ""; return { ...ev, url: u.toString() }; } catch { return ev; } });
</script>
<script defer src="/_vercel/insights/script.js"></script>
<script>if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));</script>
`;
  const sitePage = page.replace(GOOGLE_FONTS, await selfFonts(out));
  writeFileSync(join(out, 'index.html'), head + sitePage.replace('<div class="frame"', '</head>\n<body>\n<div class="frame"') + '\n</body>\n</html>\n');
  const pub = join(here, 'public');
  for (const f of readdirSync(pub)) copyFileSync(join(pub, f), join(out, f));
  // 改善12 電波なしでも開けるように：1回開いたらページとアイコンを端末に覚える（service worker）。
  // 開くたびに裏で新しい版を取りにいって、あったら次に開いた時に入れ替わる。版の名前は中身から作る
  const ver = createHash('sha1').update(page).digest('hex').slice(0, 10);
  const files = ['/', '/manifest.webmanifest', '/privacy.html', ...readdirSync(pub).filter((f) => /\.(png|webmanifest)$/.test(f)).map((f) => '/' + f)];
  writeFileSync(join(out, 'sw.js'), `// 自動で作る（web-preview/build.mjs）。電波なしでも開けるように
const CACHE = "noridan-${ver}";
const FILES = ${JSON.stringify([...new Set(files)])};
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/_vercel/")) return;
  const key = u.pathname === "/index.html" || u.pathname.startsWith("/g/") ? "/" : u.pathname;
  // 覚えてる分をすぐ出して、裏で新しいのを取りにいく（電波がなかったら覚えてる分だけ）
  e.respondWith(caches.open(CACHE).then((c) => c.match(key).then((hit) => {
    const net = fetch(e.request).then((r) => { if (r && r.ok) c.put(key, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  })));
});
`);
  console.log('built dist/ (site)');
}
