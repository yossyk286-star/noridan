// 案30 1つ目のテスト（数秒）：Web版とアプリ版で同じはずの判定の正規表現がそろってるか、お題のデータが壊れてへんか
// node scripts/test-content.js   失敗したら終了コード1
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const web = fs.readFileSync(path.join(root, 'web-preview/script.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'src/lib/game.ts'), 'utf8');
let fails = 0;
const ng = (msg) => { fails++; console.log('NG  ' + msg); };
const ok = (msg) => console.log('ok  ' + msg);

// 1) 同じ名前の正規表現は Web とアプリで1文字も違わへんこと
const re = (src, name) => { const m = src.match(new RegExp(`(?:const|export const) ${name}\\s*=\\s*(/(?:\\\\/|[^/\\n])+/[a-z]*)`)); return m ? m[1] : null; };
for (const name of ['SOBER_NG', 'TOUCH_NG', 'KOKON_NG', 'NO_2X', 'PT_DUO_NG', 'VT_DUO_NG', 'SHY_NG']) {
  const a = re(web, name), b = re(app, name);
  if (!a && !b) continue;
  if (!a || !b) ng(`${name} が片方にしかない（Web:${!!a} アプリ:${!!b}）`);
  else if (a !== b) ng(`${name} が Web とアプリでちがう`);
  else ok(`${name} 同じ`);
}
// 2) しぼり込む山札の名前（CONTENT_KEY）：アプリにある名前は Web にもあること
const keys = (src) => (src.match(/CONTENT_KEY = \/\^\(([^)]+)\)\//) || [])[1]?.split('|') || [];
const wk = keys(web), ak = keys(app);
const miss = ak.filter((k) => !wk.includes(k));
miss.length ? ng(`CONTENT_KEY: アプリだけにある ${miss.join(',')}`) : ok(`CONTENT_KEY アプリ ${ak.length}こ ⊂ Web ${wk.length}こ`);
for (const k of ['aru', 'hiso', 'jiko', 'date', 'vote', 'faces', 'hm_']) if (!wk.includes(k) || !ak.includes(k)) ng(`CONTENT_KEY に ${k} がない`);

// 3) データ：空の札・前後の空白・同じレベルの中のかぶり・{P}{X} 以外の差し込み
const data = path.join(root, 'src/data');
const walk = (v, where, cb) => { if (typeof v === 'string') cb(v, where); else if (Array.isArray(v)) v.forEach((x, i) => walk(x, where, cb)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!k.startsWith('_') && k !== 'relNg') walk(x, where + '.' + k, cb); };
for (const f of ['odai.json', 'batsu.json', 'vote.json', 'date.json', 'king.json', 'homeru.json', 'aru.json', 'hiso.json', 'jiko.json', 'duo.json']) {
  const j = JSON.parse(fs.readFileSync(path.join(data, f), 'utf8'));
  let bad = 0; const lists = new Map();
  walk(j, f, (t, w) => {
    if (f.startsWith('duo') && t === '') return; // duo.json の "" は「2人では出さへん」の印
    if (!t.trim() || t !== t.trim()) { bad++; ng(`${w}: 空か前後に空白「${t}」`); }
    const odd = (t.match(/\{[^}]*\}/g) || []).filter((x) => !/^\{(P|X|N|A|B|M|Y|Z|n|NAME|K)\}$/.test(x));
    if (odd.length && !f.startsWith('duo')) { bad++; ng(`${w}: 知らん差し込み ${odd.join(',')}「${t.slice(0, 30)}」`); }
    if (!lists.has(w)) lists.set(w, new Set());
    const s = lists.get(w);
    if (s.has(t) && !f.startsWith('duo')) { bad++; ng(`${w}: かぶり「${t.slice(0, 30)}」`); }
    s.add(t);
  });
  if (!bad) ok(`${f} 札 ${[...lists.values()].reduce((a, s) => a + s.size, 0)} こ`);
}
// 4) 新しいゲームとデートの関係：各レベルの数
const need = { 'aru.json': 40, 'hiso.json': 40, 'jiko.json': 20 };
for (const [f, n] of Object.entries(need)) {
  const j = JSON.parse(fs.readFileSync(path.join(data, f), 'utf8'));
  for (const lv of ['yurume', 'futsu', 'jigoku']) if ((j[lv] || []).length < n) ng(`${f} ${lv} が ${n} こ未満`);
}
const help = JSON.parse(fs.readFileSync(path.join(data, 'help.json'), 'utf8'));
for (const m of ['aru', 'hiso', 'jiko']) if (!help[m]?.how?.length || !help[m]?.rules?.length) ng(`help.json に ${m} の説明がない`);

// 12/24 いまどこ？の表：知らんゲーム名がないこと
const place = JSON.parse(fs.readFileSync(path.join(data, 'place.json'), 'utf8'));
for (const [k, l] of Object.entries(place.hide)) for (const m of Object.keys(l)) if (!help[m]) ng(`place.json ${k} に知らん遊び ${m}`);
// 5) 案7 お酒の話は「お酒なし」で必ず外れること（投票・ピッタリ・褒め殺しも）／2人のピッタリに {P} が残らんこと
const SOBER = new RegExp(re(web, 'SOBER_NG').slice(1, -1));
const ALC = /酒|飲み(?!物|会)|飲ん|酔/; // 「飲み会」の話は飲ませへんので残す
for (const f of ['vote.json', 'pittari.json', 'homeru.json', 'odai.json', 'batsu.json']) {
  const j = JSON.parse(fs.readFileSync(path.join(data, f), 'utf8')); let leak = 0;
  walk(j, f, (t, w) => { if (ALC.test(t) && !SOBER.test(t) && !/乾杯|お酒なし|ソフドリ/.test(t)) { leak++; ng(`${w}: お酒なしをすり抜ける「${t.slice(0, 30)}」`); } });
  if (!leak) ok(`${f} お酒なしのすり抜けなし`);
}
const PT_NG = new RegExp(re(web, 'PT_DUO_NG').slice(1, -1));
const pit = JSON.parse(fs.readFileSync(path.join(data, 'pittari.json'), 'utf8'));
const ptLeft = Object.entries(pit).filter(([k]) => !k.startsWith('_')).flatMap(([, l]) => l).filter((x) => !PT_NG.test(x.t) && x.t.replace(/^\{P\}(の|が)/, '2人$1').includes('{P}'));
ok(`2人のピッタリで外すお題 ${ptLeft.length}こ（{P} が残るもの）`);
if (!/ptDuo\(x\.t\)\.includes\(["']\{P\}["']\)/.test(web) || !/ptDuo\(x\.t\)\.includes\(["']\{P\}["']\)/.test(app)) ng('2人のピッタリで {P} が残るお題を外してない');

console.log(fails ? `\n${fails} こ失敗` : '\nぜんぶ ok');
process.exit(fails ? 1 : 0);
