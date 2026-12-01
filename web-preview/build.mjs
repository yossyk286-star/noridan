// お試し版HTMLを組み立てる: src/data の JSON と script.js を template.html に埋め込む
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(here, p), 'utf8');
const data = (f) => JSON.parse(read(`../src/data/${f}`));
const DATA = { odai: data('odai.json'), events: data('events.json'), board: data('board.json'), batsu: data('batsu.json'), bombs: data('bombs.json'), ngwords: data('ngwords.json'), vote: data('vote.json'), ito: data('ito.json'), marks: data('marks.json').marks, gesture: data('gesture.json'), homeru: data('homeru.json'), help: data('help.json'), wolf: data('wolf.json'), pittari: data('pittari.json'), why: data('why.json'), bpass: data('bpass.json'), quiz: data('quiz.json'), faces: data('faces.json').list, deko: data('deko.json').cats, doubt: data('doubt.json').list, king: data('king.json'), yama: data('yama.json'), qr: data('qr.json'), live: data('live.json'), date: data('date.json'), aru: data('aru.json'), hiso: data('hiso.json'), jiko: data('jiko.json'), duo: data('duo.json').map };

// BudouX：日本語を文節の切れ目でだけ折り返すための部品（Safari でも効くように自前で入れる）
const script = (read('vendor/budoux-ja.js') + '\n' + read('script.js') + '\n' + read('extras.js') + '\n' + read('newgames.js') + '\n' + read('motion.js') + '\n' + read('live.js') + '\n' + read('views.js')).replace('/*DATA*/null', JSON.stringify(DATA));
const page = read('template.html').replace('/*SCRIPT*/', () => script);
writeFileSync(join(here, 'noridan.html'), page);
console.log('built web-preview/noridan.html');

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
<meta name="description" content="ノリで断れない、身内ノリの飲み会ゲーム。アホお題・王様ゲーム・ワードウルフ・罰ガチャなど30ゲーム">
<meta property="og:title" content="ノリダン">
<meta property="og:description" content="ノリで断れない、身内ノリの飲み会ゲーム">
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
<script>if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));</script>
`;
  writeFileSync(join(out, 'index.html'), head + page.replace('<div class="frame"', '</head>\n<body>\n<div class="frame"') + '\n</body>\n</html>\n');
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
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const key = u.pathname === "/index.html" ? "/" : u.pathname;
  // 覚えてる分をすぐ出して、裏で新しいのを取りにいく（電波がなかったら覚えてる分だけ）
  e.respondWith(caches.open(CACHE).then((c) => c.match(key).then((hit) => {
    const net = fetch(e.request).then((r) => { if (r && r.ok) c.put(key, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  })));
});
`);
  console.log('built dist/ (site)');
}
