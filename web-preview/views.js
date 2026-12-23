// ---------- sound (WebAudio synth, no files) ----------
const VOL = { 1: 0.4, 2: 0.7, 3: 1 }; // 設定の音量（小・中・大）
const SFX = (() => {
  let ctx = null, master = null;
  let LV = 1; // その音だけの大きさの倍率（lv で包んだ音の中だけ変わる）
  const lv = (v, f) => (...a) => { LV = v; try { f(...a); } finally { LV = 1; } };
  const ac = () => {
    try {
      if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); master = ctx.createGain(); master.connect(ctx.destination); }
      if (ctx.state === "suspended") ctx.resume();
      master.gain.value = VOL[S.vol] ?? 1;
      return ctx;
    } catch { return null; }
  };
  function tone(freq, dur, type = "sine", vol = 0.2, slideTo = 0, delay = 0) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol * LV, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.3, cutoff = 2000, delay = 0) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + delay, len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = "lowpass"; f.frequency.value = cutoff; g.gain.value = vol * LV;
    s.connect(f).connect(g).connect(master); s.start(t);
  }
  // 声っぽい音：ふわっと立ち上がる＋フィルター＋ゆらぎ（天使の「ア〜」・ブーイング・笑い声）
  function voice(freq, dur, o = {}) {
    const c = ac(); if (!c) return;
    const { type = "sawtooth", vol = 0.1, delay = 0, att = 0.02, cut = 1200, bp = false, q = 1, vib = 0, rate = 5.5, slide = 0 } = o;
    const t = c.currentTime + delay, osc = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = rate; lg.gain.value = vib; l.connect(lg).connect(osc.frequency); l.start(t); l.stop(t + dur + 0.05); }
    f.type = bp ? "bandpass" : "lowpass"; f.frequency.value = cut; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(f).connect(g).connect(master); osc.start(t); osc.stop(t + dur + 0.05);
  }
  // 帯域をしぼった雑音（紙・木・火・息など、ものの音の元）。att 秒で立ち上がって消える。to を入れると帯域が動く
  function band(dur, vol, freq, q = 1, delay = 0, att = 0.003, to = 0) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + delay, len = Math.max(1, Math.floor(c.sampleRate * dur)), a = Math.max(1, Math.floor(c.sampleRate * att));
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (i < a ? i / a : Math.pow(0.001, (i - a) / Math.max(1, len - a)));
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = "bandpass"; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur); f.Q.value = q; g.gain.value = vol * LV;
    s.connect(f).connect(g).connect(master); s.start(t);
  }
  // 叩いた物の響き（金属・ベル・木）。倍音の比 rs を重ねて、高い倍音ほど早く消える
  function strike(freq, rs, vol, dur, delay = 0) { rs.forEach((r, i) => tone(freq * r, dur / (1 + i * 0.7), "sine", vol / (1 + i * 0.8), 0, delay)); }
  // 決まった乱数（毎回同じ聞こえ方にして、アプリ版のwavと揃える）
  const seeded = (n) => { let x = n; return () => ((x = (x * 16807) % 2147483647) / 2147483647); };
  return {
    unlock: () => ac(),
    ctx: () => ac(), // 声デカのマイクもこの（タップで起こした）AudioContext を使う
    flip: lv(0.56, () => { band(0.11, 0.9, 2000, 0.9, 0, 0.02, 5500); band(0.05, 0.7, 1300, 1.2, 0.1); tone(150, 0.06, "sine", 0.12, 90, 0.1); }), // 紙がこすれる「シュッ」＋置く「パサッ」
    tick: lv(0.26, () => { band(0.012, 1.0, 3200, 2.5); strike(1900, [1, 2.43], 0.06, 0.04); }), // 乾いた「カチッ」
    coin: lv(0.4, () => { const hit = (d, v) => { band(0.006, 0.8 * v, 6000, 2, d); strike(2794, [1, 1.52, 2.34, 2.95, 3.86], 0.09 * v, 0.9 * v + 0.1, d); }; hit(0, 1); hit(0.14, 0.6); hit(0.24, 0.35); hit(0.3, 0.2); }), // 硬貨が落ちてはねる「チャリン」
    pop: lv(1.3, () => { band(0.018, 1.2, 1000, 3); tone(620, 0.07, "sine", 0.22, 320); strike(1400, [1, 1.9], 0.04, 0.08, 0.01); }), // コルク栓の「ポンッ」
    alarm: lv(0.62, () => { [0, 0.3, 0.6].forEach((g) => { for (let k = 0; k < 7; k++) { strike(2600, [1, 1.48, 2.1], 0.05, 0.06, g + k * 0.035); band(0.004, 0.4, 5000, 2, g + k * 0.035); } }); }), // キッチンタイマーの「ジリリ」
    boom: lv(1.1, () => { band(0.03, 0.8, 1800, 1); tone(75, 0.55, "sine", 0.7, 38); band(0.35, 1.2, 220, 0.8, 0, 0.004); noise(1.3, 0.18, 450, 0.04); }), // 低い「ドンッ」＋部屋の余韻
    warn: () => { tone(660, 0.12, "sawtooth", 0.06); tone(440, 0.18, "sawtooth", 0.06, 0, 0.12); },
    lucky: lv(0.6, () => { [523, 587, 659, 784, 880, 1047, 1175, 1319].forEach((f, i) => { strike(f, [1, 2, 3], 0.07, 0.7, i * 0.045); band(0.004, 0.25, f * 3, 3, i * 0.045); }); strike(2637, [1, 2.76, 5.4], 0.04, 0.6, 0.38); }), // ハープの「ポロロン」＋鈴
    // ガラガラ…（だんだんゆっくり）→ ポン
    rattle: (T) => { const r = seeded(21); let t = 0, k = 0; while (t < T) { band(0.006, 0.9, 2600 + r() * 1800, 5, t); strike(1900 + r() * 700, [1, 2.3], 0.03, 0.03, t); t += 0.045 + k * 0.004; k++; } }, // カプセルが当たる「カラカラ」（だんだんゆっくり）
    // ガラガラ → コロン（カプセルが出る）→ パカッ（割れる）→ 結果
    gachaPop: lv(1.1, () => { SFX.rattle(0.5); band(0.01, 0.9, 1500, 3, 0.45); strike(900, [1, 2.3], 0.12, 0.12, 0.45); band(0.018, 1.2, 1800, 1.5, 0.76); band(0.04, 0.6, 3500, 2, 0.78); band(0.25, 1.0, 300, 0.8, GACHA_T); tone(140, 0.35, "sine", 0.4, 60, GACHA_T); }), // カラカラ→コロン→パカッ→ドン
    gachaLucky: lv(0.85, () => { SFX.rattle(0.5); band(0.01, 0.9, 1500, 3, 0.45); strike(900, [1, 2.3], 0.12, 0.12, 0.45); band(0.018, 1.0, 1800, 1.5, 0.76); [784, 880, 1047, 1175, 1319, 1568].forEach((f, i) => strike(f, [1, 2, 3], 0.07, 0.7, 0.8 + i * 0.045)); }), // カラカラ→コロン→パカッ→ハープ
    // ドラムロール（T秒）→ ジャーン
    drumroll: lv(0.4, (T = 2.4) => { let t = 0; while (t < T) { band(0.05, 0.35 + 0.6 * (t / T), 2600, 0.7, t); tone(190, 0.04, "sine", 0.05 + 0.05 * (t / T), 0, t); t += 0.05; } band(0.04, 1.2, 180, 1, T); tone(80, 0.4, "sine", 0.5, 50, T); band(1.6, 0.9, 6500, 0.4, T, 0.004); strike(420, [1, 1.47, 2.09, 2.56, 3.18], 0.06, 1.4, T); [523, 659, 784, 1047].forEach((f, i) => { voice(f, i === 3 ? 0.6 : 0.14, { type: "sawtooth", vol: 0.09, delay: T + i * 0.1, att: 0.03, cut: 2400 }); voice(f / 2, i === 3 ? 0.6 : 0.14, { type: "sawtooth", vol: 0.05, delay: T + i * 0.1, att: 0.03, cut: 1600 }); }); }), // スネアのロール→ドン＋シンバル＋ラッパ
    hurry: lv(0.65, () => { strike(2600, [1, 1.48, 2.1], 0.06, 0.08); band(0.005, 0.6, 5000, 2); }),
    fanfare: lv(0.38, () => { [[523, 0, 0.12], [523, 0.14, 0.12], [523, 0.28, 0.12], [784, 0.42, 0.55]].forEach(([f, d, l]) => { voice(f, l, { type: "sawtooth", vol: 0.1, delay: d, att: 0.025, cut: 2400 }); voice(f * 1.5, l, { type: "sawtooth", vol: 0.04, delay: d, att: 0.025, cut: 2000 }); voice(f / 2, l, { type: "sawtooth", vol: 0.05, delay: d, att: 0.025, cut: 1400 }); }); band(1.0, 0.5, 6500, 0.4, 0.42, 0.004); }), // ラッパの「パパパパーン」
    // ---- お題が出る「ジャン！」3種類（毎回ランダム）----
    jan1: lv(0.83, () => { band(0.012, 1.2, 2500, 3); strike(1650, [1, 2.76, 5.4], 0.25, 0.3); band(0.01, 0.7, 2700, 3, 0.11); strike(1720, [1, 2.76, 5.4], 0.16, 0.25, 0.11); }), // 拍子木「カン、カンッ」
    jan2: lv(0.3, () => { band(0.02, 0.9, 1800, 1); tone(110, 0.55, "sine", 0.7, 68); band(0.08, 1.1, 240, 1); band(0.3, 0.35, 700, 0.6, 0.005); }), // 太鼓「ドン」
    jan3: lv(0.15, () => { band(0.02, 1.0, 3000, 0.8); band(1.3, 0.8, 5200, 0.5, 0, 0.004); strike(320, [1, 1.47, 2.09, 2.56, 3.18, 3.9], 0.12, 1.6); band(0.9, 0.5, 1500, 0.7, 0.01, 0.01); }), // 銅鑼「ジャーン」
    // ---- 罰：情けない「ワワワワーン」／「チーン」----
    sad: lv(0.82, () => { [392, 370, 349].forEach((f, i) => { voice(f, 0.32, { type: "sawtooth", vol: 0.12, delay: i * 0.3, att: 0.06, cut: 1100 }); voice(f / 2, 0.32, { type: "sawtooth", vol: 0.06, delay: i * 0.3, att: 0.06, cut: 700 }); }); voice(330, 1.1, { type: "sawtooth", vol: 0.12, delay: 0.9, att: 0.06, cut: 1100, vib: 9, rate: 6, slide: 290 }); voice(165, 1.1, { type: "sawtooth", vol: 0.06, delay: 0.9, att: 0.06, cut: 700, vib: 4.5, rate: 6, slide: 145 }); }), // トロンボーンの「ワワワワーン」
    chin: lv(0.9, () => { band(0.008, 0.5, 6000, 2); strike(2093, [1, 2.76, 5.4, 8.93], 0.18, 2.2); tone(2093 * 1.004, 2.0, "sine", 0.08); }), // おりんの、ゆらぐ余韻
    // ---- ラッキー：キラキラ＋天使の「ア〜」----
    kira: lv(0.76, () => { [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568].forEach((f, i) => strike(f, [1, 2, 3], 0.06, 0.8, i * 0.05)); [0.45, 0.6, 0.75].forEach((d, i) => strike(2637 + i * 300, [1, 2.76, 5.4], 0.035, 0.5, d)); [523, 659, 784, 1047].forEach((f) => voice(f, 1.5, { type: "triangle", vol: 0.03, delay: 0.1, att: 0.35, cut: 3000, vib: 5, rate: 5 })); }), // ハープ＋鈴＋天使の「ア〜」
    // ---- すごろく：サイコロ・1マス進む「トン」・止まる「ポン」----
    clack: lv(1.4, () => { band(0.015, 0.9, 2200, 2.5); strike(950 + Math.random() * 250, [1, 2.76], 0.06, 0.04); }), // サイコロが木の机に当たる
    step: lv(1.2, () => { band(0.02, 0.8, 900, 2); strike(420, [1, 2.76], 0.12, 0.08); }), // コマを置く「コトッ」
    land: lv(1, () => { band(0.025, 0.9, 700, 1.6); strike(300, [1, 2.76], 0.16, 0.12); strike(1320, [1, 2, 3], 0.06, 0.35, 0.06); }), // 止まる「コトン」＋小さいチン
    // ---- 正解・ハズレ・時間切れ ----
    pinpon: lv(1, () => { strike(1319, [1, 2, 3.01, 4.2], 0.18, 0.7); strike(1047, [1, 2, 3.01, 4.2], 0.18, 1.0, 0.3); }), // ベルの響きの「ピンポーン」
    buzzer: () => { [0, 0.24].forEach((d, i) => { tone(140, i ? 0.45 : 0.17, "square", 0.07, 0, d); tone(143, i ? 0.45 : 0.17, "sawtooth", 0.05, 0, d); }); },
    timeup: () => { voice(110, 1.0, { type: "sawtooth", vol: 0.16, att: 0.01, cut: 1800 }); voice(113, 1.0, { type: "square", vol: 0.1, att: 0.01, cut: 1500 }); },
    // ---- 爆弾のチクタク・心臓の音 ----
    tik: lv(0.8, () => { band(0.01, 1.0, 5200, 4); strike(3400, [1, 2.7], 0.035, 0.03); }), // ゼンマイ時計の「チッ」
    tok: lv(0.87, () => { band(0.012, 1.0, 2600, 4); strike(1900, [1, 2.7], 0.035, 0.04); }), // 「タッ」
    heart: lv(1, () => { tone(58, 0.14, "sine", 0.8, 38); band(0.07, 0.9, 110, 1.2); tone(52, 0.16, "sine", 0.55, 35, 0.21); band(0.08, 0.6, 95, 1.2, 0.21); }), // 胸の「ドクン」
    // ---- 結果発表：ブーイングと笑い声 ----
    boo: () => { const r = seeded(5); for (let k = 0; k < 7; k++) voice(105 + r() * 60, 1.3, { type: "sawtooth", vol: 0.06, delay: r() * 0.12, att: 0.18, cut: 650, vib: 4, rate: 3 + r() * 3, slide: 90 + r() * 30 }); noise(1.2, 0.12, 500); },
    laugh: () => { const r = seeded(9); for (let v = 0; v < 4; v++) { const base = 210 + r() * 120, off = v * 0.05 + r() * 0.08; for (let k = 0; k < 6; k++) { const d = off + k * (0.12 + r() * 0.03); voice(base * (1 - k * 0.025), 0.09, { type: "sawtooth", vol: 0.09, delay: d, att: 0.01, cut: 950, bp: true, q: 2.2 }); noise(0.06, 0.05, 2500, d); } } },
    // ---- 爆弾パスの大爆発：ドッカーン＋ゴゴゴ…＋パラパラ ----
    bigboom: () => { band(0.05, 1.4, 2500, 0.7); noise(0.08, 0.9, 8000); noise(1.8, 0.85, 900, 0.02); tone(70, 1.4, "sine", 0.7, 28, 0.02); tone(140, 0.5, "sawtooth", 0.18, 40, 0.02); noise(1.2, 0.3, 300, 0.4); const r = seeded(3); for (let k = 0; k < 14; k++) noise(0.03, 0.18 + r() * 0.15, 3000 + r() * 3000, 0.5 + r() * 1.1); },
    // ---- 連続罰の「ボウッ」（炎）----
    streak: lv(1, () => { band(0.7, 1.0, 250, 0.7, 0, 0.12, 1800); band(0.5, 0.6, 600, 0.5, 0.1, 0.08, 2600); tone(80, 0.45, "sine", 0.4, 40, 0.25); }), // 火が燃え上がる「ゴォッ」
  };
})();
const play = (k) => {
  // 罰ガチャのマシンが回る時は、ガラガラ音のあとに結果の音
  if (S.gIntro && (k === "pop" || k === "lucky" || k === "boom")) k = k === "lucky" ? "gachaLucky" : "gachaPop";
  if (k === "jan") k = "jan" + (1 + Math.floor(Math.random() * 3)); // お題のジャン！は3種類からランダム
  if (S.sound) try { SFX[k](); } catch {}
};
// バイブ（設定でOFFにできる。iPhoneのブラウザは非対応）
const vib = (p) => { if (S.vibe && navigator.vibrate) try { navigator.vibrate(p); } catch {} };

// ---------- icons ----------
// 線のアイコン（1本のパスで描く）
const ico = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  cam: ico("M3 8h4l2-3h6l2 3h4v11H3zM12 17a4 4 0 1 0 0-8a4 4 0 0 0 0 8z"),
  chev: ico("M6 9l6 6 6-6"),
  play: ico("M8 5.5v13l10.5-6.5z"),
  gohome: ico("M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9"),
  drop: ico("M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11zM9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"),
  handoff: ico("M9 3h7a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H9a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 9 3zM11.5 18h2M2 12h3.5M4 10l2 2-2 2"),
  bomb: ico("M10.5 21.5a7 7 0 1 0 0-14a7 7 0 1 0 0 14zM12.5 7.8V5.5h3v3M14 5.5c0-2 1.5-3.2 3.5-3M20 2v.01M21.5 4.5v.01M19.5 5.5v.01M7.2 14.2a3.4 3.4 0 0 1 2.6-2.9"),
  cup: ico("M6 4h12l-1.5 16h-9zM6.4 9h11.2"),
  warn: ico("M12 3.5 2.5 20h19zM12 10v4.5M12 17.2h.01"),
  check: ico("M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M8 12.5l2.7 2.7L16 9.5"),
  pin: ico("M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10zM9.8 11a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0"),
  skull: ico("M12 3a7 7 0 0 0-7 7c0 2.4 1.2 4.2 3 5.3V19h8v-3.7c1.8-1.1 3-2.9 3-5.3a7 7 0 0 0-7-7zM7.9 10.5a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M13.299999999999999 10.5a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M10.5 19v2M13.5 19v2"),
  hash: ico("M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"),
  chat: ico("M4 5h16v11H9l-5 4z"),
  smile: ico("M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M8 14a4.5 4.5 0 0 0 8 0M9 9.5h.01M15 9.5h.01"),
  timer: ico("M4 13a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M12 9v4l2.5 2M9.5 2.5h5"),
  eye: ico("M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"),
  bang: ico("M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M12 7v6M12 16.5h.01"),
  question: ico("M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.4M12 16.8h.01"),
  scale: ico("M12 4v16M7 20h10M5 8h14M5 8l-2.5 6a3 3 0 0 0 5 0zM19 8l-2.5 6a3 3 0 0 0 5 0z"),
  cards: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="3" width="13" height="17" rx="2.5"/><path d="M3.5 7.5v11A2.5 2.5 0 0 0 6 21h9"/><path d="M10 9h5M10 13h5"/></svg>`,
  dice: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>`,
  book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M9 7h6M9 11h6"/></svg>`,
  gear: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`,
  flip: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16M7 4 3 8M7 4l4 4M17 20V4M17 20l-4-4M17 20l4-4"/></svg>`,
  back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`,
  more: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
  flag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>`,
  exit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h4v16h-4M10 16l4-4-4-4M14 12H4"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg>`,
  share: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 13v7h16v-7M12 3v12M7 8l5-5 5 5"/></svg>`,
  users: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.5-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.6c1.9.7 3.1 2.5 3.5 5.4"/></svg>`,
  wolf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17.5" cy="9" r="2.5"/><path d="M15.5 14.2A4.5 4.5 0 0 1 21 18.5"/><path d="M17.5 3.5v1"/></svg>`,
  rtap: ico("M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13.5a3 3 0 1 0 0 6a3 3 0 1 0 0-6zM18.6 13.2l1.4-1.4"),
  bpass: ico("M10.5 21.5a7 7 0 1 0 0-14a7 7 0 1 0 0 14zM12.5 7.8V5.5h3v3M14 5.5c0-2 1.5-3.2 3.5-3M20 2v.01M21.5 4.5v.01M19.5 5.5v.01M7.2 14.2a3.4 3.4 0 0 1 2.6-2.9"),
  blind: ico("M3 12s3.5-6 9-6c1.6 0 3 .5 4.3 1.2M21 12s-3.5 6-9 6c-1.6 0-3-.5-4.3-1.2M4 20L20 4M9.5 14.5a3 3 0 0 1 4.9-4.1"),
  king: ico("M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4zM5 21h14"),
  draw: ico("M4 20l4-1 11-11-3-3L5 16zM14 6l3 3M4 20h16"),
  yama: ico("M3 12a9 5 0 1 0 18 0a9 5 0 1 0 -18 0M7 12h.01M12 12h.01M17 12h.01"),
  nyok: ico("M12 21V9M12 9l-4 4M12 9l4 4M8 21l4-16 4 16M6 21h12"),
  whack: ico("M4 18a8 3 0 0 0 16 0a8 3 0 0 0 -16 0M8 15a4 4 0 0 1 8 0M10 11h.01M14 11h.01M15 3l4 4-6 6-4-4z"),
  deko: ico("M12 3a7 7 0 0 0-7 7v1h14v-1a7 7 0 0 0-7-7zM8 14h8v7H8zM10 17h4"),
  doubt: ico("M9 4h6l1 4H8zM6 8h12M8 12a2 2 0 1 0 0-.01M16 12a2 2 0 1 0 0-.01M9 18c1 1 5 1 6 0M4 21l3-2M20 21l-3-2"),
  quiz: ico("M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.4M12 16.8h.01M19 3l2 2M21 3l-2 2"),
  face: ico("M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M8 9.5l2 1M16 9.5l-2 1M8.5 15c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2"),
  hug: ico("M8 7a2.5 2.5 0 1 0 0-.01M16 7a2.5 2.5 0 1 0 0-.01M3 20c.5-4 2.5-7 5-7 1.5 0 2.8.9 4 2.5 1.2-1.6 2.5-2.5 4-2.5 2.5 0 4.5 3 5 7M6 15l6 3 6-3"),
  tickle: ico("M7 11V6a1.5 1.5 0 0 1 3 0v5M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10.5V6a1.5 1.5 0 0 1 3 0v6.5c0 4-2.5 7-6.5 7S4 17 3 14l-1-3a1.5 1.5 0 0 1 2.8-1L7 13M18 4l2-1M19 8h2M18 12l2 1"),
  pocky: ico("M5 19L17 7M7 21L19 9M17 7l2-2a1.4 1.4 0 0 1 2 2l-2 2M5 19l-1.5 1.5"),
  hilo: ico("M5 4h9a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM20 7l-2-3l-2 3M20 17l-2 3l-2-3M18 4v16"),
  reflex: ico("M13 2L4 14h7l-1 8l9-12h-7z"),
  voice: ico("M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"),
  stop: ico("M12 21.5a8 8 0 1 0 0-16a8 8 0 1 0 0 16zM12 9.5v4l2.6 1.6M9.5 2.5h5M12 2.5v3M18.6 6.4l1.6-1.6"),
  shake: ico("M10 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM4.6 8.6c-1 2.2-1 4.6 0 6.8M19.4 8.6c1 2.2 1 4.6 0 6.8M2.2 6.8c-1.5 3.3-1.5 7.1 0 10.4M21.8 6.8c1.5 3.3 1.5 7.1 0 10.4"),
  tilt: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2.5" transform="rotate(14 12 12)"/><path d="M3 20h18"/><circle cx="12.4" cy="11" r="1.6"/></svg>`,
  target: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/></svg>`,
  undo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>`,
  split: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="M4 12h16M9 7.5h6M9 16.5h6"/></svg>`,
  hand: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11V4.5a1.5 1.5 0 0 1 3 0V12M14 11.5V6a1.5 1.5 0 0 1 3 0v7.5c0 4-2.5 7-6.5 7S5 18 4 15l-1-3a1.5 1.5 0 0 1 2.8-1L8 14"/></svg>`,
  heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z"/></svg>`,
  num: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 18h16"/><path d="M6 14v4M10 11v7M14 8v10M18 5v13"/></svg>`,
  grid: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M15.5 16.5h3M17 15v3"/></svg>`,
  mute: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M9 8.5l6 4M15 8.5l-6 4"/></svg>`,
  vote: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 13h16v7H4z"/><path d="M8 13V5h8v8"/><path d="M10 9l1.5 1.5L14 8"/></svg>`,
  next: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`,
  up: ico("M6 15l6-6 6 6"),
  down: ico("M6 9l6 6 6-6"),
  rev: ico("M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5"),
  clock: ico("M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M12 8v4l2.5 2"),
  ppl: ico("M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7M3 20c.7-3.4 3.1-5.3 6-5.3s5.3 1.9 6 5.3M16.5 4.6a3.3 3.3 0 0 1 0 6.3M18.2 14.8c1.6.8 2.6 2.4 3 5.2"),
};
const BOMB_ART = `<svg class="bomb-art" viewBox="0 0 96 96" aria-hidden="true">
  <circle cx="42" cy="56" r="30" fill="#1a1a1a" stroke="#ff7a1a" stroke-width="3"/>
  <circle cx="32" cy="46" r="7" fill="#fff" opacity=".25"/>
  <rect x="50" y="20" width="14" height="12" rx="3" transform="rotate(35 57 26)" fill="#555"/>
  <path d="M60 22 C 64 14, 68 18, 70 14" fill="none" stroke="#c9a46a" stroke-width="3" stroke-linecap="round"/>
  <g class="spark"><circle cx="70" cy="14" r="6" fill="#ffd23f"/><path d="M70 2v6M70 20v6M58 14h6M76 14h6M62 6l4 4M74 18l4 4M62 22l4-4M74 10l4-4" stroke="#ff7a1a" stroke-width="2.5" stroke-linecap="round"/></g>
</svg>`;

const MOON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
const WANI = `<svg class="mole" viewBox="0 0 100 100" aria-hidden="true"><path d="M14 100V54q0-16 16-16h40q16 0 16 16v46z" fill="#3fa34d" stroke="#111214" stroke-width="4"/><path d="M16 71h68v11H16z" fill="#7a1020"/><path d="M16 82h68v16H16z" fill="#d4ec9e"/><path d="M16 71h68M16 82h68" stroke="#111214" stroke-width="2.5"/><path d="M20 71l4 6 4-6 4 6 4-6 4 6 4-6 4 6 4-6 4 6 4-6 4 6 4-6 4 6 4-6 4 6 4-6z" fill="#fff" stroke="#111214" stroke-width="1.6" stroke-linejoin="round"/><path d="M22 82l4-6 4 6 4-6 4 6 4-6 4 6 4-6 4 6 4-6 4 6 4-6 4 6 4-6 4 6 4-6 4 6z" fill="#fff" stroke="#111214" stroke-width="1.6" stroke-linejoin="round"/><ellipse cx="50" cy="58" rx="26" ry="8" fill="#5cc46a"/><ellipse cx="43" cy="57" rx="2.6" ry="2" fill="#111214"/><ellipse cx="57" cy="57" rx="2.6" ry="2" fill="#111214"/><circle cx="38" cy="46" r="2" fill="#2e7d3a"/><circle cx="50" cy="44" r="2" fill="#2e7d3a"/><circle cx="62" cy="46" r="2" fill="#2e7d3a"/><circle cx="31" cy="32" r="13" fill="#3fa34d" stroke="#111214" stroke-width="4"/><circle cx="69" cy="32" r="13" fill="#3fa34d" stroke="#111214" stroke-width="4"/><circle cx="31" cy="34" r="8" fill="#ffd23f"/><circle cx="69" cy="34" r="8" fill="#ffd23f"/><ellipse cx="31" cy="35" rx="2" ry="5" fill="#111214"/><ellipse cx="69" cy="35" rx="2" ry="5" fill="#111214"/><path d="M22 33a9 9 0 0 1 18 0z" fill="#3fa34d" stroke="#111214" stroke-width="2.5" stroke-linejoin="round"/><path d="M60 33a9 9 0 0 1 18 0z" fill="#3fa34d" stroke="#111214" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
const SKULL = `<svg class="skull" viewBox="0 0 100 100" aria-hidden="true">
  <path d="M50 6C25 6 10 23 10 45c0 14 8 23 17 27v11c0 4 3 7 7 7h32c4 0 7-3 7-7V72c9-4 17-13 17-27C90 23 75 6 50 6z" fill="#f4f4f5" stroke="#111214" stroke-width="3"/>
  <ellipse class="eye" cx="33" cy="47" rx="11" ry="12" fill="#e21d27"/>
  <ellipse class="eye" cx="67" cy="47" rx="11" ry="12" fill="#e21d27"/>
  <path d="M50 58l-6 10h12z" fill="#111214"/>
  <path d="M40 76v14M50 76v14M60 76v14" stroke="#111214" stroke-width="3"/>
</svg>`;

// 罰2倍のバッジ（ギザギザの爆発マーク）
const X2_BURST = (() => {
  const pts = Array.from({ length: 28 }, (_, k) => { const r = k % 2 ? 34 : 48, a = (k / 28) * Math.PI * 2 - Math.PI / 2; return `${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`; }).join(" ");
  return `<svg class="x2-burst" viewBox="0 0 100 100" aria-label="罰2倍"><polygon points="${pts}" fill="#ff2a2a" stroke="#111214" stroke-width="3" stroke-linejoin="round"/><polygon points="${pts}" fill="none" stroke="#ffd23f" stroke-width="2" stroke-linejoin="round" transform="translate(50 50) scale(.78) translate(-50 -50)"/><text x="50" y="62" text-anchor="middle" font-family="Dela Gothic One, sans-serif" font-size="34" fill="#ffd23f" stroke="#111214" stroke-width="1.5">×2</text></svg>`;
})();
// 罰2倍の「元の数 → 倍の数」のメーター
const x2Meter = (html, n) => doubleAll(html, n).map((d) => `<div class="x2-meter"><span class="old">${esc(d.from)}</span><i>${ICON.next}</i><span class="new">${esc(d.to)}</span></div>`).join("");
// 罰ガチャのマシン（札が出る前に1.4秒ガラガラ回る）
const GACHA_T = 1.0;
const CROWN = `<svg class="crown" viewBox="0 0 24 16" aria-label="罰が一番多い"><path d="M2 14 1 4l6 4 5-7 5 7 6-4-1 10z" fill="#ffd23f" stroke="#111214" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="10" r="1.6" fill="#e21d27"/></svg>`;
// 大きく見せる1語の文字サイズ（長い言葉ほど小さく、札からはみ出さんように）
const wordSize = (t, big = 46) => { const n = [...t].length; const v = n <= 4 ? big : n <= 6 ? big * 0.8 : n <= 8 ? big * 0.64 : n <= 10 ? big * 0.54 : big * 0.46; return `font-size:clamp(${Math.round(v * 0.6)}px, ${(v / 4).toFixed(1)}vw, ${Math.round(v)}px)`; };
// 案44 おでこ当て：言葉を札の横いっぱいまで（文字数に合わせて自動）
// 12/22 1つの言葉の大きい字（カタカナ禁止・20の扉）：札の幅に1行で入る大きさまで小さくする（「マッチングアプ／リ」にならんように）。うんと長い時だけ2行
const ddFit = (t) => { const n = Math.max(1, [...String(t)].length); return n <= 4 ? "" : `font-size:max(24px, min(52px, 11vw, calc((100vw - 112px) / ${n})))`; };
const fitWord = (t) => { const n = Math.max(2, [...t].length); return `font-size:min(${(80 / n).toFixed(1)}vw, ${Math.round(340 / n)}px, 30vw);white-space:nowrap;line-height:1.1`; };
// 長押ししてる間だけ中身が見える目隠し（スマホを渡して1人だけ見る画面用）
// 案48 札のどこを押しても見える（押してる間だけ）。説明の文は「カードのどこ押してもOK」の下に置く
const peekBox = (inner, label = `<span class="nw">ここを押してる間</span><span class="nw">だけ見える</span>`, cls = "") => `<div class="peek ${cls}" data-peek>
  <div class="peek-in">${inner}</div>
  <div class="peek-cover"><span class="peek-ic">${ICON.eye}</span><b>${label}</b><small>カードのどこ押してもOK</small></div>
</div>`;
// ドームの中のカプセル：ドクロ顔と天使顔（6:2）
const miniSkull = (x, y) => `<g><circle cx="${x}" cy="${y}" r="10" fill="#f4f4f5" stroke="#111214" stroke-width="2"/><circle cx="${x - 3.6}" cy="${y - 1}" r="2.8" fill="#e21d27"/><circle cx="${x + 3.6}" cy="${y - 1}" r="2.8" fill="#e21d27"/><path d="M${x - 3} ${y + 5}h6" stroke="#111214" stroke-width="1.6" stroke-linecap="round"/></g>`;
const miniAngel = (x, y) => `<g><ellipse cx="${x}" cy="${y - 12}" rx="6" ry="2" fill="none" stroke="#ffd23f" stroke-width="2"/><circle cx="${x}" cy="${y}" r="10" fill="#fff3d6" stroke="#111214" stroke-width="2"/><path d="M${x - 6} ${y - 1}q2.5-3 5 0M${x + 1} ${y - 1}q2.5-3 5 0" fill="none" stroke="#111214" stroke-width="1.6" stroke-linecap="round"/><circle cx="${x - 6}" cy="${y + 4}" r="1.6" fill="#ff9aa8"/><circle cx="${x + 6}" cy="${y + 4}" r="1.6" fill="#ff9aa8"/></g>`;
const CAP_SKULL = `<svg viewBox="0 0 100 100"><path d="M50 10C28 10 16 25 16 44c0 12 7 20 15 24v10c0 3 3 6 6 6h26c3 0 6-3 6-6V68c8-4 15-12 15-24C84 25 72 10 50 10z" fill="#f4f4f5" stroke="#111214" stroke-width="4"/><ellipse cx="36" cy="46" rx="9" ry="10" fill="#e21d27"/><ellipse cx="64" cy="46" rx="9" ry="10" fill="#e21d27"/><path d="M50 56l-5 8h10z" fill="#111214"/></svg>`;
const CAP_ANGEL = `<svg viewBox="0 0 100 100"><ellipse cx="50" cy="14" rx="20" ry="6" fill="none" stroke="#ffd23f" stroke-width="5"/><circle cx="50" cy="56" r="30" fill="#fff3d6" stroke="#111214" stroke-width="4"/><path d="M34 52q6-7 12 0M54 52q6-7 12 0" fill="none" stroke="#111214" stroke-width="4" stroke-linecap="round"/><path d="M42 68q8 7 16 0" fill="none" stroke="#111214" stroke-width="4" stroke-linecap="round"/></svg>`;
// 罰ガチャのマシン：ガタガタ回って、ドクロか天使のカプセルが出てきて、パカッと割れる（約1秒）
const gachaMachine = (lucky = false, cap = null, who = null) => {
  const balls = [[44, 40, 0], [70, 36, 0], [56, 58, 1], [36, 62, 0], [80, 60, 0], [60, 24, 0], [46, 78, 1], [74, 78, 0]];
  // 案57 ガチャが回ってる間も「誰の罰ガチャか」を出す（見てなかった人にも分かる）
  const ws = who ? [...new Set(who)] : [];
  const whoChip = ws.length ? `<div class="gm-who" style="--mc:${ws.length === 1 ? colorOf(ws[0]) : "#f4f4f5"}"><span>${ws.length === 1 ? `<i>${ini(ws[0])}</i>` : ""}${ws.length > 2 ? `${ws.slice(0, 2).map(mName).join("・")} ほか${ws.length - 2}人` : ws.map(mName).join("・")}の罰ガチャ</span><small>ガチャッ…何が出る？</small></div>` : "";
  return `<div class="g-machine ${lucky ? "lucky" : ""} ${cap ? "cap-" + cap.c : ""}" aria-hidden="true">${whoChip}${cap && CAP_LABEL[cap.c] ? `<b class="gm-rare">${CAP_LABEL[cap.c]}</b>` : ""}<svg viewBox="0 0 120 160">
    <g class="gm-body">
      <circle cx="60" cy="56" r="46" fill="rgba(255,255,255,.16)" stroke="currentColor" stroke-width="4"/>
      <g class="gm-balls">${balls.map(([x, y, a]) => (a ? miniAngel(x, y) : miniSkull(x, y))).join("")}</g>
      <path d="M30 34a34 34 0 0 1 22-14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/>
      <path d="M24 98h72l6 52H18z" fill="#e21d27" stroke="#111214" stroke-width="4" stroke-linejoin="round"/>
      <rect x="50" y="134" width="20" height="12" rx="3" fill="#111214"/>
      <g class="gm-handle"><circle cx="60" cy="116" r="11" fill="#f4f4f5" stroke="#111214" stroke-width="4"/><rect x="57" y="104" width="6" height="24" rx="3" fill="#111214"/></g>
    </g>
  </svg>
  <div class="gm-cap"><i class="t"></i><i class="b"></i><span class="ic">${lucky ? CAP_ANGEL : CAP_SKULL}</span></div>
  <i class="gm-burst"></i></div>`;
};
const ANGEL = `<svg class="angel" viewBox="0 0 120 100" aria-hidden="true">
  <ellipse class="halo" cx="60" cy="14" rx="22" ry="6" fill="none" stroke="#ffd23f" stroke-width="5"/>
  <path d="M38 52C20 36 4 40 6 56c2 12 18 18 32 10z" fill="#fff" stroke="#9ab0ff" stroke-width="2.5"/>
  <path d="M82 52c18-16 34-12 32 4-2 12-18 18-32 10z" fill="#fff" stroke="#9ab0ff" stroke-width="2.5"/>
  <circle cx="60" cy="54" r="27" fill="#fff3d6" stroke="#111214" stroke-width="3"/>
  <path d="M46 52q5-6 10 0M64 52q5-6 10 0" fill="none" stroke="#111214" stroke-width="3" stroke-linecap="round"/>
  <path d="M50 64q10 9 20 0" fill="none" stroke="#111214" stroke-width="3" stroke-linecap="round"/>
  <circle cx="44" cy="62" r="4" fill="#ff9ab8" opacity=".7"/><circle cx="76" cy="62" r="4" fill="#ff9ab8" opacity=".7"/>
</svg>`;

// ---------- views: home ----------
const LV_SUB = { yurume: "軽いお題・軽い罰", futsu: "ちょい恥ずかしい", jigoku: "容赦なし・重い罰" };
// 顔アイコンの文字：頭1文字。同じ頭文字の人がおる時だけ頭2文字
function iniOf(i) {
  const first = (nm) => Array.from(nm.trim())[0] || "";
  const nm = S.members[i]?.name || "";
  const f = first(nm);
  const clash = S.members.some((m, j) => j !== i && first(m.name) === f);
  return clash ? Array.from(nm.trim()).slice(0, 2).join("") : f;
}
const ini = (i) => { const t = iniOf(i); return Array.from(t).length > 1 ? `<span class="i2">${esc(t)}</span>` : esc(t); };
const dot = (i, size = "") => `<span class="dot" style="background:${colorOf(i)}">${ini(i)}</span>`;

function vHome() {
  if (S.nightAsk) return vNightAsk();
  return S.step === 2 ? vHome2() : vHome1();
}
function logoBlock() {
  const night = S.night === "shinya" ? "is-night is-deep" : S.night ? "is-night" : "";
  const tod = S.night ? null : todNow();
  const sub = S.night === "shinya" ? "深夜モード 発動中" : S.night ? "夜モード 発動中" : tod ? tod.line : "ノリで盛り上がる、集まりのゲーム";
  return `<div class="logo-wrap">${tod ? `<div class="tod-deco tod-${tod.k}" aria-hidden="true">${"<i></i>".repeat(14)}</div><small class="tod-sub">${esc(tod.sub)}</small>` : ""}<h1 class="logo ${night}" id="logo">ノリダン</h1><p class="catch">${esc(sub)}</p></div>`;
}
function vHome1() {
  const ms = S.members, ok = ms.length >= 2;
  const groups = loadGroups().filter((g) => g.map((m) => m.name).join() !== ms.map((m) => m.name).join());
  const last = S.restored && ms.length >= 2; // 前回のメンバーがそのまま残ってる
  const open = S.memOpen != null && ms[S.memOpen] ? S.memOpen : null;
  return `
  <div class="home-top">${logoBlock()}<button class="icon-btn" data-act="sheet" aria-label="設定">${ICON.gear}</button></div>
  ${S.a2hs ? `<div class="a2hs" role="note"><i aria-hidden="true">${ICON.share}</i><p><b>ホーム画面に置いとくと便利</b><small>下の <span class="a2hs-ic">${ICON.share}</span> →「ホーム画面に追加」で、アプリみたいに全画面で開ける</small></p><button data-act="a2hsLater">あとで</button></div>` : ""}
  ${last ? `<button class="last-group" data-act="step2">
    <small>前回のメンバー</small>
    <span class="lg-row">${ms.map((_, i) => dot(i)).join("")}<b>${ms.map((m) => esc(m.name)).join("・")}</b></span>
    ${tallyLine()}
    <span class="lg-go">このまま遊ぶ${ICON.play}</span>
  </button>
  <p class="h2">それか、メンバーを変える</p>` : ""}
  <div class="mem-head"><p class="step-h">メンバー<small>${ms.length}人</small></p>${S.isExample ? `<button class="text-btn" data-act="clearAll">例を全部消す</button>` : !ms.length ? `<button class="text-btn" data-act="tryEx">例の3人で試す</button>` : ""}</div>
  <form class="add1" id="addForm">
    <input id="inName" maxlength="10" placeholder="${ms.length ? "名前を入れて Enter" : "名前を入れてな"}" autocomplete="off" enterkeyhint="done">
    <button class="add-btn" type="submit" aria-label="追加">${ICON.plus}</button>
  </form>
  ${S.addMsg ? `<p class="add-msg" role="alert">${esc(S.addMsg)}</p>` : ""}
  ${!ms.length ? `<div class="hc-row" role="group" aria-label="名前なしで人数だけ選ぶ"><span>名前を打つのがめんどいなら、人数だけ選んで始める（あとで名前を押して変えられる）</span>${[2, 3, 4, 5, 6, 7, 8].map((n) => `<button data-act="headCount" data-n="${n}" aria-label="${n}人で始める">${n}</button>`).join("")}</div>` : ""}
  ${S.isExample ? `<p class="note">↓は例。自分らの名前に入れ替えてな</p>` : ""}
  <section class="mem-chips" aria-label="メンバー">
    ${ms.map((m, i) => `<span class="mem-chip ${open === i ? "open" : ""}" style="--mc:${colorOf(i)}"><button class="mc-name" data-act="memOpen" data-i="${i}" aria-expanded="${open === i}">${dot(i)}<b>${esc(m.name)}</b>${m.sex ? `<em>${m.sex === "m" ? "男" : "女"}</em>` : ""}${m.so || S.sober ? `<em class="som" aria-label="お酒なし">${ICON.cup}</em>` : ""}${S.night && m.ng ? `<em class="ngm">NG</em>` : ""}</button><button class="x" data-act="del" data-i="${i}" aria-label="${esc(m.name)}を外す">${ICON.close}</button></span>`).join("")}
  </section>
  ${open !== null ? `<div class="mem-detail" style="--mc:${colorOf(open)}">
    <form class="mem-rename" id="renameForm" data-i="${open}"><label for="renameIn" class="sr">名前を変える</label><input id="renameIn" maxlength="10" value="${esc(ms[open].name)}" autocomplete="off" enterkeyhint="done"><button type="submit">名前を変える</button></form>
    <div class="sex" role="group" aria-label="${esc(ms[open].name)}の性別">${[["m", "男"], ["f", "女"]].map(([v, t]) => `<button data-act="sex" data-i="${open}" data-v="${v}" aria-pressed="${ms[open].sex === v}" class="${v}">${t}</button>`).join("")}</div>
    <button class="ng so" data-act="so" data-i="${open}" aria-pressed="${!!(ms[open].so || S.sober)}" ${S.sober ? "disabled" : ""}>${ICON.cup}${S.sober ? "全員お酒なし（設定）" : ms[open].so ? "お酒なし" : "お酒を飲む"}</button>
    ${S.night ? `<button class="ng" data-act="ng" data-i="${open}" aria-pressed="${!!ms[open].ng}">${ms[open].ng ? "下ネタ・タッチNG" : "下ネタ・タッチOK"}</button>` : ""}
    ${ms.length >= 3 ? `<button class="ng mc-btn" data-act="mcSet" data-i="${open}"><i aria-hidden="true">司</i>司会にする<small>番も罰もなし。札を読んで判定する係</small></button>` : ""}
  </div>` : ""}
  ${S.mc ? `<div class="mc-chip"><span><i aria-hidden="true">司</i><b>${esc(S.mc.name)}</b>は司会（番も罰もなし）</span><button class="text-btn" data-act="mcOff">メンバーに戻す</button></div>` : ""}
  ${ms.length && !S.isExample ? `<p class="note">${S.night ? "名前を押すと 男/女・お酒なし・下ネタ・タッチNG を選べる（男/女は深夜のペアゲームだけで使う。入れんでもOK）" : "名前を押すと、その人だけ「お酒なし」にできる（飲む罰が出えへん）"}</p>` : ""}
  ${groups.length ? `<section class="groups">
    <p class="h2">ほかのメンバー</p>
    ${groups.map((g, k) => `<button class="group" data-act="loadGroup" data-i="${k}">${ICON.users}<span>${g.map((m) => esc(m.name)).join("・")}</span></button>`).join("")}
  </section>` : ""}
  ${ok && ms.length >= 3 && !S.isExample ? vShy() : ""}
  ${ok && !S.isExample ? vQuickPicks() : ""}
  ${vDaily()}
  <div class="dock">
    <button class="big" data-act="step2" ${ok ? "" : "disabled"}>${ok ? `この${ms.length}人で遊ぶ` : "2人以上入れてな"}</button>
  </div>`;
}

// 案12 人数に合うおすすめ3つ。押したらすぐ始まる
// 案28 今日の1問：全国みんな同じお題（日本の日付で決まる）。せーので答えて、そろったかをシェア
function dailyDay() { return Math.floor((Date.now() + 9 * 3600e3) / 86400e3); }
function dailyQ() { const list = DATA.icchi.futsu; return list[(dailyDay() * 7919) % list.length]; }
function dailyShare(r, n) {
  const d = new Date(dailyDay() * 86400e3);
  const sq = r === "ok" ? "🟩".repeat(n) : "🟨".repeat(n);
  return `ノリダン 今日の1問 ${d.getUTCMonth() + 1}/${d.getUTCDate()}\n${dailyQ()}\n${sq} ${r === "ok" ? `${n}人で全員一致！` : `${n}人でずれた…`}\nhttps://noridan.vercel.app`;
}
function vDaily() {
  const st = store.get("nd_daily", null), n = Math.max(2, S.members.length);
  const done = st && st.day === dailyDay() ? st.r : null;
  return `<section class="daily" aria-label="今日の1問">
    <p class="daily-h"><b>今日の1問</b><small>全国みんな同じお題。日付が変わると新しくなる</small></p>
    <p class="daily-q">${esc(dailyQ())}</p>
    ${done ? `${vEmpty("done", "今日の1問はおしまい。また明日", "日付が変わったら新しいお題が出るで")}<p class="daily-r"><span class="sqs ${done}" aria-hidden="true">${"<i></i>".repeat(n)}</span>${done === "ok" ? "全員一致！" : "ずれた…"}</p>
      <button class="ghost share-ghost" data-act="dailyShare">${ICON.share}<span>結果をシェア</span></button>`
    : `<p class="daily-how">せーので答えを言うて、そろったか押してな</p>
      <div class="row2"><button class="ghost" data-act="daily" data-v="ng">ずれた</button><button class="ghost daily-ok" data-act="daily" data-v="ok">全員そろった！</button></div>`}
    ${S.dailyMsg ? `<p class="note" role="status">${esc(S.dailyMsg)}</p>` : ""}
  </section>`;
}

// 案11 「初めましての人がおる」スイッチ（デートモードと同じ形）
function vShy() {
  return `<button class="date-switch shy-switch" data-act="shyToggle" role="switch" aria-checked="${!!S.shy}"><i aria-hidden="true">${ICON.users}</i><span><b>初めましての人がおる</b><small>${S.shy ? `${nwJoin("身内ネタ・キツい指名・元恋人の札")}を外してる` : `オンにすると、${nwJoin("身内ネタ・キツい指名・元恋人の札")}を外す`}</small></span><em class="sw" aria-hidden="true"></em></button>`;
}
function quickPicks(n = S.members.length) {
  if (dateOn() || n === 2) return ["odai", "ito", "hilo"];
  if (S.shy && n >= 3) return ["jiko", "aru", "ito"]; // 初めましてなら、自己紹介から
  if (n >= 6) return ["wolf", "vote", "odai"];
  return ["odai", "king", "wolf"];
}
function vQuickPicks() {
  const n = S.members.length;
  const rows = quickPicks(n).map((m) => MODE_LIST.find((x) => x.m === m)).filter((x) => x && !(x.min && n < x.min) && !placeNg(x.m));
  if (!rows.length) return "";
  return `<section class="quick-picks" aria-label="この${n}人のおすすめ"><p class="h2">この${n}人なら、まずこれ</p>
    ${rows.map((x) => `<button class="qp cat-${x.cat}" data-act="start" data-m="${x.m}"><i class="tab-dot cat-${x.cat}" aria-hidden="true"></i><span><b>${esc(MODE_NAME[x.m])}</b><small>${esc(HELP[x.m]?.desc || "")}</small></span><em>すぐ始める${ICON.next}</em></button>`).join("")}
    ${n === 2 ? `<p class="note">2人の時は、次の画面で「デートモード」も選べる</p>` : ""}</section>`;
}

// ---------- 遊び方の一覧（タブで分ける） ----------
// cat: 定番 / phone=スマホで勝負 / talk=話す・ノリ / brain=頭を使う / deep=深夜。min=最低人数、ok=下ネタ・タッチOKの人の最低人数（深夜）、t=目安時間
const MODE_LIST = [
  { m: "odai", ic: "cards", cat: "basic", t: "好きなだけ" },
  { m: "king", ic: "king", cat: "basic", t: "1回 2分", min: 3 },
  { m: "sugoroku", ic: "dice", cat: "basic", t: "15〜30分" },
  { m: "memory", ic: "grid", cat: "basic", t: "10分" },
  { m: "tilt", ic: "tilt", cat: "phone", t: "1人 30秒" },
  { m: "shake", ic: "shake", cat: "phone", t: "1人 15秒" },
  { m: "stop", ic: "stop", cat: "phone", t: "1人 20秒" },
  { m: "reflex", ic: "reflex", cat: "phone", t: "1回 3分" },
  { m: "voice", ic: "voice", cat: "phone", t: "1回 3分" },
  { m: "rtap", ic: "rtap", cat: "phone", t: "1回 2分" },
  { m: "yama", ic: "yama", cat: "basic", t: "1回 2分" },
  { m: "nyok", ic: "nyok", cat: "basic", t: "1回 1分", min: 3 },
  { m: "bpass", ic: "bpass", cat: "phone", t: "1回 2分" },
  { m: "deko", ic: "deko", cat: "phone", t: "1人 60秒" },
  { m: "whack", ic: "whack", cat: "phone", t: "1人 15秒" },
  { m: "ngword", ic: "mute", cat: "talk", t: "10分〜" },
  { m: "doubt", ic: "doubt", cat: "talk", t: "1人 2分" },
  { m: "homeru", ic: "heart", cat: "talk", t: "1回 2分" },
  { m: "gesture", ic: "hand", cat: "talk", t: "1人 60秒" },
  { m: "face", ic: "face", cat: "talk", t: "1回 5分", min: 3 },
  { m: "draw", ic: "draw", cat: "talk", t: "1回 5分", min: 3 },
  { m: "wolf", ic: "wolf", cat: "talk", t: "1回 5分", min: 3 },
  { m: "quiz", ic: "quiz", cat: "brain", t: "1回 5分" },
  { m: "ito", ic: "num", cat: "brain", t: "1回 3分" },
  { m: "hilo", ic: "hilo", cat: "brain", t: "1回 2分" },
  { m: "pittari", ic: "target", cat: "brain", t: "1回 3分" },
  { m: "vote", ic: "vote", cat: "brain", t: "1回 2分" },
  { m: "aru", ic: "check", cat: "talk", t: "1回 2分" },
  { m: "hiso", ic: "eye", cat: "talk", t: "1回 1分", min: 3 },
  { m: "jiko", ic: "users", cat: "talk", t: "1人 30秒" },
  { m: "ogiri", ic: "smile", cat: "talk", t: "1問 1分", min: 3 },
  { m: "icchi", ic: "ppl", cat: "brain", t: "1問 30秒" },
  { m: "door", ic: "question", cat: "brain", t: "1問 5分" },
  { m: "kata", ic: "bang", cat: "brain", t: "1人 60秒" },
  { m: "dotchi", ic: "vote", cat: "talk", t: "1問 1分" },
  { m: "donohen", ic: "target", cat: "brain", t: "1問 2分" },
  { m: "nazo", ic: "question", cat: "brain", t: "1問 5分" },
  { m: "dare", ic: "users", cat: "talk", t: "1問 3分", min: 3 },
  { m: "hint", ic: "chat", cat: "brain", t: "1問 2分", min: 3 },
  { m: "round3", ic: "hand", cat: "talk", t: "15分", min: 4 },
  { m: "chin", ic: "dice", cat: "phone", t: "1回 2分" },
  { m: "sessha", ic: "cam", cat: "phone", t: "1問 2分" },
  { m: "gyaku", ic: "voice", cat: "phone", t: "1回 1分" },
  { m: "blind", ic: "blind", cat: "deep", t: "1回 1分", ok: 3 },
  { m: "pocky", ic: "pocky", cat: "deep", t: "1回 1分", ok: 2 },
  { m: "tickle", ic: "tickle", cat: "deep", t: "1回 30秒", ok: 2 },
  { m: "hug", ic: "hug", cat: "deep", t: "1回 30秒", ok: 2 },
];
// デートモードの時だけ出す「デート向け」（2人で気まずくならへん遊び方）
const DATE_MODES = ["odai", "ito", "homeru", "quiz", "hilo", "stop", "deko", "rtap", "reflex", "bpass", "aru", "icchi", "door", "kata", "dotchi", "donohen", "nazo", "chin", "sessha", "gyaku"];
const MODE_TABS = [["date", "デート向け"], ["fav", "よく遊ぶ"], ["all", "すべて"], ["basic", "定番"], ["phone", "スマホで勝負"], ["talk", "話す・ノリ"], ["brain", "頭を使う"], ["deep", "深夜"]];
const CAT_DOT = ["basic", "phone", "talk", "brain", "deep"];
const modePlays = () => { const v = store.get("nd_plays", {}); return v && typeof v === "object" ? v : {}; };
function vModeTabs() {
  const deep = S.night === "shinya" && !S.noTouch, plays = modePlays();
  const list = MODE_LIST.filter((x) => (x.cat !== "deep" || deep) && !placeNg(x.m)); // 12/24 いまどこ？で合わへん遊びは出さへん
  const favs = list.filter((x) => plays[x.m] > 0).sort((a, b) => plays[b.m] - plays[a.m]).slice(0, 6);
  const dl = dateOn() ? DATE_MODES.map((m) => list.find((x) => x.m === m)).filter(Boolean) : [];
  const tabs = MODE_TABS.filter(([k]) => (k !== "deep" || deep) && (k !== "fav" || favs.length) && (k !== "date" || dl.length));
  let tab = tabs.some(([k]) => k === S.modeTab) ? S.modeTab : dl.length ? "date" : favs.length ? "fav" : "all";
  // 改善13 「すべて」では上の大きいカードと同じゲームを外す（1画面に同じのが2つ並ばんように）
  const heroM = dateOn() ? "odai" : todHero().m;
  const shown = tab === "date" ? dl : tab === "fav" ? favs : tab === "all" ? list.filter((x) => x.m !== heroM) : list.filter((x) => x.cat === tab);
  const okN = S.members.filter((m) => !m.ng).length;
  const tabFx = !!S.tabFx && !calmMotion(); S.tabFx = false;
  // 色面のタイル（種類ごとに色を決めて、タイル全体とアイコンの色で見分ける）。よく遊ぶタブの1番目だけ大きく
  const card = (x, k) => {
    const why = x.min && S.members.length < x.min ? `${x.min}人から遊べる` : x.ok && okN < x.ok ? `下ネタ・タッチOKの人が${x.ok}人から` : "";
    const ppl = x.ok ? `OK${x.ok}人〜` : `${x.min || 2}人〜`;
    // 案3 どのタブでも上の2つ（すべて・定番ならアホお題と王様）を横長で大きく。よく遊ぶは1番目だけ
    const big = tab === "fav" ? k === 0 && shown.length > 1 : k < 2 && shown.length > 4;
    return `<button class="mode-row cat-${x.cat} ${big ? "big-tile" : ""}" style="--i:${k}" data-act="start" data-m="${x.m}" ${why ? "disabled" : ""}><i class="mode-ic">${ICON[x.ic] || ""}</i><span class="mr-tx"><b>${esc(MODE_NAME[x.m])}</b><span class="mr-d">${esc(HELP[x.m]?.desc || "")}</span><span class="mr-m">${why || `<i>${ICON.clock}${esc(x.t.replace(/^1回 /, ""))}</i><i>${ICON.ppl}${ppl}</i>`}</span></span></button>`;
  };
  const count = (k) => (k === "date" ? dl.length : k === "fav" ? favs.length : k === "all" ? list.length : list.filter((x) => x.cat === k).length);
  return `${vPlace(deep)}<div class="mode-tabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" class="${k === "deep" ? "deep" : k === "date" ? "date" : ""}" data-act="modeTab" data-v="${k}" aria-selected="${k === tab}">${k === "fav" ? "★ " : ""}${CAT_DOT.includes(k) ? `<i class="tab-dot cat-${k}" aria-hidden="true"></i>` : ""}${t}<em>${count(k)}</em></button>`).join("")}</div>
    <div class="mode-list ${tabFx ? "tiles-in" : ""}">${shown.map(card).join("")}</div>${shown.length && shown.every((x) => (x.min && S.members.length < x.min) || (x.ok && okN < x.ok)) ? vEmpty("none", "この人数で遊べるのがない", `あと${Math.min(...shown.map((x) => Math.max((x.min || 2) - S.members.length, x.ok ? x.ok - okN : 0)))}人入れるか、ほかのタブを見てな`, `<button class="ghost" data-act="modeTab" data-v="all">すべてを見る</button>`) : ""}`;
}

// 改善09 その日最初にゲームを選ぶ時だけ「罰はどうする？」（中身は設定の「お酒なし」と同じ。あとで設定から変えられる）。12/22 前は「今日は飲む？」。審査で最初に目に入る字なので罰の選び方として聞く
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function vDrinkAsk() {
  if (store.get("nd_drinkday", "") === todayKey()) return "";
  return `<section class="drink-ask" aria-label="罰はどうする？">
    <p class="h2">罰はどうする？</p>
    <div class="row2">
      <button data-act="drinkPick" data-v="yes"><b>ひと口もあり</b><small>ソフドリOK</small></button>
      <button data-act="drinkPick" data-v="no"><b>飲まへん罰だけ</b><small>飲む罰なし</small></button>
    </div>
    <p class="note">あとで設定の「お酒なし」で変えられる</p>
  </section>`;
}
function vHome2() {
  return `
  <div class="home-top bar2">
    <button class="icon-btn" data-act="step1" aria-label="メンバーに戻る">${ICON.back}</button>
    <button class="mem-pill" data-act="step1" aria-label="メンバーを変える">${S.members.slice(0, 6).map((_, i) => dot(i)).join("")}<b>${S.members.length}人</b><small>変える</small></button>
    <button class="icon-btn" data-act="sheet" aria-label="設定">${ICON.gear}</button>
  </div>
  <p class="lv-note">地獄度：お題と罰のキツさ<em>${LV_SUB[S.level]}</em></p>
  <div class="seg-lv" role="group" aria-label="地獄度（お題・罰の攻め具合）">
    ${Object.entries(LV).map(([k, v]) => `<button class="lv-${k}" data-act="lv" data-v="${k}" aria-pressed="${S.level === k}">${v}</button>`).join("")}
  </div>
  ${S.members.length === 2 && S.mc ? `<p class="note">${esc(S.mc.name)}が司会なので、デートモードは出さへん</p>` : S.members.length === 2 ? `<button class="date-switch" data-act="dateToggle" role="switch" aria-checked="${!!S.date}"><i aria-hidden="true">${ICON.heart}</i><span><b>デートモード</b><small>${S.date ? `2人用のお題と罰（${esc(DATE_REL[S.dateRel].label)}：${esc(DATE_REL[S.dateRel].sub)}）` : "オフ：いつものお題と罰で遊ぶ"}</small></span><em class="sw" aria-hidden="true"></em></button>
  ${S.date ? `<div class="date-rel" role="group" aria-label="2人の関係"><span>2人の関係</span>${Object.entries(DATE_REL).map(([k, r]) => `<button data-act="dateRel" data-v="${k}" aria-pressed="${S.dateRel === k}">${esc(r.label)}</button>`).join("")}</div>` : ""}` : ""}
  ${vDrinkAsk()}
  ${vResume()}
  ${(() => { const h = dateOn() ? { m: "odai", label: "デートのおすすめ" } : todHero(); return `<button class="hero-mode" data-act="start" data-m="${h.m}">
    <span><small>${h.label}</small><b>${esc(MODE_NAME[h.m])}</b><em>${esc(HELP[h.m].desc)}</em></span>`; })()}
    <i aria-hidden="true">${ICON.play}</i>
  </button>
  <div class="quick-row" role="group" aria-label="ゲーム以外の道具">
    <button data-act="medOpen" aria-pressed="${!!S.medOpen}">メドレー</button>
    <button data-act="kanji" data-v="seat">幹事の道具</button>
    ${S.members.length >= 4 ? `<button data-act="team" aria-pressed="${teamOn()}">チーム戦${teamOn() ? " ON" : ""}</button>` : ""}
  </div>
  ${S.medOpen ? vMedBox() : ""}
  ${teamOn() && S.members.length >= 4 ? vTeamCols() : ""}
  ${vModeTabs()}
  ${S.night ? `<section class="night-switch">
    <p class="h2">夜の深さ</p>
    <div class="night-lv three">
      <button data-act="nightPick" data-v="off">通常<small>夜モードをやめる</small></button>
      <button data-act="nightPick" data-v="yoru" aria-pressed="${S.night === "yoru"}">夜<small>たまに下ネタ</small></button>
      <button data-act="nightPick" data-v="shinya" aria-pressed="${S.night === "shinya"}">深夜<small>全部下ネタ</small></button>
    </div>
  </section>` : ""}
  <p class="note">お酒は20歳になってから。飲めへん人はソフドリでOK、無理は絶対させんこと。</p>`;
}

function vNightAsk() {
  if (S.nightAsk === "shinya") return `
  <div class="night-ask deep">
    <p class="h2">20歳以上だけ・さらに奥へ…</p>
    <h1 class="night-title is-deep">深夜モード<small>（エロがりモード）</small></h1>
    <p class="night-lead">お題が<b>全部</b>下ネタになる。ハグや手つなぎくらいの軽いタッチもあり（脱ぐ系はなし）。嫌なお題は罰なしでパスできる。</p>
    <ul class="night-rules">
      <li>全員20歳以上で、全員がOKしてること</li>
      <li>触られるのが嫌な人は「下ネタ・タッチNG」に。NGの人には振られへん</li>
      <li>戻りたくなったらモード選択の「夜」「通常」で戻れる</li>
    </ul>
    <div class="row2"><button class="ghost" data-act="nightCancel">やめとく</button><button class="big" data-act="nightOn">全員OK</button></div>
  </div>`;
  return `
  <div class="night-ask">
    <p class="h2">20歳以上だけ</p>
    <h1 class="night-title">夜モード</h1>
    <p class="night-lead">恋愛・下ネタ寄りのお題が混ざるモード。夜はしゃべるだけ、深夜はハグや手つなぎくらいの軽いタッチもあり（脱ぐ系はなし）。嫌なお題は罰なしでパスできる。</p>
    <ul class="night-rules">
      <li>全員20歳以上で、全員がOKしてること</li>
      <li>夜お題は「無理」を押したら罰なしでパスできる</li>
      <li>メンバーごとに「下ネタ・タッチNG」にできる。NGの人には振られへん</li>
    </ul>
    <div class="row2"><button class="ghost" data-act="nightCancel">やめとく</button><button class="big" data-act="nightOn">全員OK</button></div>
  </div>`;
}

// 改善07 メニューの「この札はもう出さん」の対象：罰ガチャ中はその罰、それ以外は今の札
function menuBlockTarget() {
  const g = S.game; if (!g) return null;
  if (g.phase === "batsu") { const x = (g.gacha || []).find((y) => y.tpl && !y.lucky); return x ? { t: x.tpl, batsu: true } : null; }
  return g.card && g.card.tpl && !g.card.ev ? { t: g.card.tpl, batsu: false } : null;
}
// next: 空の画面は4種類（first はじめて／done やり終えた／none 0件／err エラー）を専用の見せ方で
const EMPTY_IC = { first: '<path d="M12 5v14M5 12h14"/>', done: '<path class="ck-d" d="M5 12.5l4.5 4.5L19 7.5"/>', none: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>', err: '<path d="M12 7v6M12 17h.01"/><circle cx="12" cy="12" r="9"/>' };
function vEmpty(kind, title, body, act = "") {
  return `<div class="empty empty-${kind}" role="${kind === "err" ? "alert" : "status"}"><svg viewBox="0 0 24 24" aria-hidden="true">${EMPTY_IC[kind]}</svg><b>${title}</b>${body ? `<p>${body}</p>` : ""}${act}</div>`;
}
// 改善06・07・08 設定の「お題と罰の札」
const myShow = (t) => esc(t).replace(/\{P\}/g, "〈番の人〉").replace(/\{[XY]\}/g, "〈誰か〉");
function vMyList(kind) {
  const list = kind === "odai" ? S.myOdai : S.myBatsu;
  return `<div class="my-box">
    <p class="my-h">${kind === "odai" ? "マイお題" : "マイ罰"}<em>${list.length}枚</em></p>
    ${list.length ? `<ul class="my-list">${list.map((t, k) => `<li><span>${myShow(t)}</span><button class="my-del" data-act="myDel" data-v="${kind}" data-i="${k}" aria-label="消す">${ICON.x || "×"}</button></li>`).join("")}</ul>` : vEmpty("first", kind === "odai" ? "まだ0枚。身内ネタを1つ書いてみよ" : "まだ0枚。オリジナルの罰を1つ", kind === "odai" ? "例：部長のモノマネで乾杯の音頭" : "例：次の乾杯の音頭をとる")}
    <div class="my-add"><input id="my-${kind}-in" type="text" maxlength="120" placeholder="${kind === "odai" ? "お題を書く" : "罰を書く"}" autocomplete="off"><button data-act="myAdd" data-v="${kind}">足す</button></div>
    <button class="my-x" data-act="myX" data-v="${kind}">＋〈誰か〉を入れる<small>遊ぶ時にほかの人の名前に変わる</small></button>
  </div>`;
}
function vCardSettings() {
  const n = usedCount();
  return `${vMyList("odai")}${vMyList("batsu")}
    <div class="vol-row" role="group" aria-label="マイお題の混ぜ方"><span>混ぜ方</span>${[["some", "ときどき"], ["more", "多め"], ["only", "マイだけ"]].map(([v, t]) => `<button data-act="myMix" data-v="${v}" aria-pressed="${S.myMix === v}">${t}</button>`).join("")}</div>
    <p class="note">マイお題はアホお題・すごろくに、マイ罰は罰ガチャに混ざる。このスマホの中だけに残って、外には送らへん</p>
    <div class="my-box">
      <p class="my-h">もう出さん札<em>${S.blocked.length}枚</em></p>
      ${S.blocked.length ? `<ul class="my-list">${S.blocked.map((x) => `<li><span>${esc(x.t)}</span><button class="my-back" data-act="unblock" data-v="${esc(x.id)}">戻す</button></li>`).join("")}</ul>` : `<p class="note">ゲーム中の「⋯」から「この札はもう出さん」で外せる</p>`}
    </div>
    <div class="my-box">
      <p class="my-h">出たお題の記録<em>${n}枚</em></p>
      <p class="note">まだ出てへんお題から先に出す。全部出たら最初から</p>
      ${n ? `<button class="ghost" data-act="usedClear">記録を消す</button>` : ""}
    </div>`;
}
function vPackSettings() {
  return `<p class="my-h">お題パック<small>アホお題に4枚に1枚くらいまざる</small></p>
    ${Object.entries(PACK_NAME).map(([k, t]) => `<button class="toggle" data-act="packSet" data-v="${k}" role="switch" aria-checked="${!!S.packs[k]}"><span>${t}<small>${k === "aru" ? "ガラケー・着メロ・プロフ帳みたいな、平成のあるある" : k === "asobi" ? "ケンケンパ・ゴム跳び・秘密基地みたいな、平成の遊び" : "「チョー」「超ウケる」みたいな、平成のことば"}</small></span><b>${S.packs[k] ? "ON" : "OFF"}</b></button>`).join("")}
    <button class="toggle" data-act="ryukoSet" role="switch" aria-checked="${S.ryuko}"><span>NGワードに${DATA.ryuko.year}年の流行語<small>「言語化」「ギルティ」みたいな、${DATA.ryuko.year}年によう聞いた言葉がまざる。説明つき</small></span><b>${S.ryuko ? "ON" : "OFF"}</b></button>`;
}
function sgGroup(id, title, n, sub, body) {
  const open = !!(S.sgOpen && S.sgOpen[id]);
  return `<section class="sg-grp ${open ? "open" : ""}"><button class="sg-head" data-act="sgToggle" data-v="${id}" aria-expanded="${open}"><span>${title}<em>${n}こ</em><small>${sub}</small></span>${ICON.chev}</button><div class="sg-body"><div class="sg-in">${body}</div></div></section>`;
}
function vSheet() {
  return `
  <div class="sheet-back" data-act="sheetClose">
    <div class="sheet" role="dialog" aria-label="設定" data-stop>
      <div class="sheet-grip"></div>
      <h2>設定</h2>
      ${vPresets()}
      <p class="sheet-sec">よく変えるもの</p>
      <button class="toggle" data-act="sound" role="switch" aria-checked="${S.sound}"><span>効果音<small>めくる音・ガチャ・爆発</small></span><b>${S.sound ? "ON" : "OFF"}</b></button>
      ${S.sound ? `<div class="vol-row" role="group" aria-label="音量"><span>音量</span>${[[1, "小"], [2, "中"], [3, "大"]].map(([v, t]) => `<button data-act="vol" data-v="${v}" aria-pressed="${S.vol === v}">${t}</button>`).join("")}</div>` : ""}
      ${navigator.vibrate ? `<button class="toggle" data-act="vibe" role="switch" aria-checked="${S.vibe}"><span>振動<small>アウト・セーフ・罰が決まった時にブルッ</small></span><b>${S.vibe ? "ON" : "OFF"}</b></button>` : ""}
      <button class="toggle" data-act="sober" role="switch" aria-checked="${S.sober}"><span>お酒なし（全員）<small>「飲む」罰やお題を出さへん。1人だけならメンバーの名前を押す</small></span><b>${S.sober ? "ON" : "OFF"}</b></button>
      <button class="toggle" data-act="voice" role="switch" aria-checked="${S.voice}"><span>お題の読み上げ<small>札が出たら声で読む（爆弾の中身は読まへん）</small></span><b>${S.voice ? "ON" : "OFF"}</b></button>
      <p class="sheet-sec">まとまりごと</p>
      ${sgGroup("rule", "遊びのルール", 11, "ダブルチャンス・練習1周・もうひと押し・天丼・空気を読む・古今東西・体に触るのなし・パス券・駆け引き・帰る時間・お水タイム", `
      <button class="toggle" data-act="tendonSet" role="switch" aria-checked="${S.tendonOn}"><span>天丼<small>その夜の投票・王様の命令・罰を覚えといて、あとのお題で「さっきのあれ」がもう1回来る。初めまして・デートはほめる投票だけ</small></span><b>${S.tendonOn ? "ON" : "OFF"}</b></button>
      <button class="toggle" data-act="airSet" role="switch" aria-checked="${S.airOn}"><span>空気を読む<small>パスが2回続いたら次の3枚をゆるめに。10枚パスなしなら「地獄をまぜる？」と聞く（勝手には上げへん）</small></span><b>${S.airOn ? "ON" : "OFF"}</b></button>
      <button class="toggle" data-act="dblOn" role="switch" aria-checked="${S.dblOn}"><span>ダブルチャンス<small>お題の前にたまに「ダブルチャンスに挑戦するか？」が出る</small></span><b>${S.dblOn ? "ON" : "OFF"}</b></button>
      <button class="toggle" data-act="kokon" role="switch" aria-checked="${S.kokon}"><span>古今東西<small>お題に「古今東西」「山手線ゲーム」の札を出す</small></span><b>${S.kokon ? "ON" : "OFF"}</b></button>
      <button class="toggle" data-act="gamble" role="switch" aria-checked="${S.gamble}"><span>駆け引きあり<small>ハイ&ローで降りられる・ロシアンタップで1回パス</small></span><b>${S.gamble ? "ON" : "OFF"}</b></button>
      <button class="toggle" data-act="noTouch" role="switch" aria-checked="${S.noTouch}"><span>体に触るのなし<small>くすぐり・ハグ・肩もみ系の罰と命令を出さへん</small></span><b>${S.noTouch ? "ON" : "OFF"}</b></button>
      <button class="toggle" data-act="practiceSet" role="switch" aria-checked="${S.practiceOn}"><span>初めてのゲームは練習1周<small>初めて遊ぶゲームは、最初の1周（1回戦）を罰なしの練習にする</small></span><b>${S.practiceOn ? "ON" : "OFF"}</b></button>
      <button class="toggle" data-act="oshiSet" role="switch" aria-checked="${S.oshi}"><span>もうひと押しの質問<small>話すお題の下に聞き手の質問を3つ出す。初めまして・デートの時はいつも出る</small></span><b>${S.oshi ? "ON" : "OFF"}</b></button>
      <button class="toggle" data-act="passOn" role="switch" aria-checked="${S.passOn}"><span>パス券<small>1人1回、罰をゆるい罰に替えられる</small></span><b>${S.passOn ? "ON" : "OFF"}</b></button>
      ${vGoHome()}
      <button class="toggle" data-act="water" role="switch" aria-checked="${S.water}"><span>お水タイム<small>30分ごとに「全員お水をひと口」のお知らせ</small></span><b>${S.water ? "ON" : "OFF"}</b></button>`)}
      ${sgGroup("cards", "お題と罰の札", 8, "お題パック（平成）・流行語・マイお題・マイ罰・もう出さん札・出たお題の記録", vPackSettings() + vCardSettings())}
      ${sgGroup("seal", "シール帳", SEALS.filter((s) => S.seals[s[0]]).length + "/" + SEALS.length, "遊ぶとたまるシール。このスマホの中だけ", vSealBook())}
      ${sgGroup("live", "演出", 6, "実況・入場・伏せて出す・振ってガチャ・カメラ・メーター", vLiveSettings())}
      ${sgGroup("view", "画面", 6, "番の交代・今やること・考える時間・向かい合わせ・暗い店・大画面", `
      <button class="toggle" data-act="handoff" role="switch" aria-checked="${S.handoff}"><span>番の交代<small>アホお題で札が飛んで、次の人の名前つき札が来る</small></span><b>${S.handoff ? "ON" : "OFF"}</b></button>
      <button class="toggle" data-act="nowLine" role="switch" aria-checked="${S.nowLine}"><span>今やることを1行で<small>アホお題の札に「たろうがやる・みんなで判定」みたいに出す</small></span><b>${S.nowLine ? "ON" : "OFF"}</b></button>
      <div class="vol-row think-row" role="group" aria-label="考える時間のバー"><span>考える時間</span>${[[0, "なし"], [20, "20秒"], [30, "30秒"], [60, "60秒"]].map(([v, t]) => `<button data-act="think" data-v="${v}" aria-pressed="${S.think === v}">${t}</button>`).join("")}</div>
      <button class="toggle" data-act="dual" role="switch" aria-checked="${S.dual}"><span>向かい合わせ表示<small>机の真ん中に置いて両側から読める</small></span><b>${S.dual ? "ON" : "OFF"}</b></button>
      <button class="toggle" data-act="dim" role="switch" aria-checked="${S.dim}"><span>暗い店モード<small>居酒屋やバーの暗い席で、白い札とボタンをまぶしくしない</small></span><b>${S.dim ? "ON" : "OFF"}</b></button>
      <button class="toggle" data-act="big" role="switch" aria-checked="${S.big}"><span>大画面モード<small>テレビやパソコンに映す時。文字を大きく、横に罰ランキング</small></span><b>${S.big ? "ON" : "OFF"}</b></button>`)}
      ${!S.night ? `<div class="night-box off">
        <p class="h2">夜モード<span class="age">20歳以上</span></p>
        <p class="note">恋愛・下ネタ寄りのお題が混ざる。全員が20歳以上で、全員OKの時だけ。選んだら確認画面が出る。</p>
        ${S.screen === "home" ? `<div class="night-lv pick">
          <button data-act="nightAskOpen" data-v="yoru">夜をオン<small><span class="nw">たまに下ネタ</span>・<span class="nw">しゃべるだけ</span></small></button>
          <button data-act="nightAskOpen" data-v="shinya">深夜をオン<small><span class="nw">全部下ネタ</span>・<span class="nw">軽いタッチあり</span></small></button>
        </div>` : `<p class="note">ゲームが終わってから、最初の画面の設定でオンにできる</p>`}
      </div>` : ""}
      ${S.night ? `<div class="night-box">
        <p class="h2">夜モード<span class="age">20歳以上</span></p>
        <div class="night-lv">
          <button data-act="nightLv" data-v="yoru" aria-pressed="${S.night === "yoru"}">夜<small>たまに下ネタ</small></button>
          <button data-act="nightLv" data-v="shinya" aria-pressed="${S.night === "shinya"}"${S.night !== "shinya" && S.screen !== "home" ? " disabled" : ""}>深夜<small>${S.night !== "shinya" && S.screen !== "home" ? "最初の画面で選べる" : "全部下ネタ"}</small></button>
        </div>
        <p class="note">夜はしゃべるだけ、深夜は軽いタッチあり（脱ぐ系はなし）。下ネタ・タッチNGの人には振られへん。夜お題は「無理」で罰なしパス。</p>
        <button class="ghost" data-act="nightOff">夜モードをやめる</button>
      </div>` : ""}
      <button class="ghost" data-act="coachReset">ひと言説明をもう1回出す<small class="ghost-sub">ゲーム中に出る「わかった」の説明がまた出る</small></button>
      <button class="ghost" data-act="sheetClose">閉じる</button>
      <p class="sheet-foot"><a href="/privacy.html" target="_blank" rel="noopener">プライバシーポリシー</a>・お酒は20歳から。飲めへん人はソフドリでOK</p>
    </div>
  </div>`;
}


// ---------- views: stage ----------
function vChips(head, act, list, showCount = true) {
  const g = S.game;
  return `
  <div class="pen">
    <h3>${head}</h3>
    <div class="chips">
      ${list.map((i) => {
        const on = g.add.has(i) && act === "pen";
        return `<button class="chip" style="--mc:${colorOf(i)}" data-act="${act}" data-i="${i}" aria-pressed="${on}"><span class="dot"></span>${esc(S.members[i].name)}${showCount ? `<span class="n">${g.pen[i]}</span>` : ""}${g.rev[i] ? `<span class="rv" title="リベンジ権あり">${ICON.rev}</span>` : ""}</button>`;
      }).join("")}
    </div>
  </div>`;
}

// 罰をつける人を選ぶタイル。押すと赤くなって「罰」のハンコ
// 罰の人を選ぶ時の聞き方（お題に合わせる）
function penQuestion() {
  const g = S.game, c = g.card || {};
  if (c.bombCond) return `${c.bombCond}人は？`;
  if (g.penOpen === c && c.solo && !needsPick(c.tpl)) return "罰をつける人は？";
  return penHead(c.tpl);
}
function vPenGrid() {
  const g = S.game;
  return `
  <div class="pen-grid-wrap">
    <p class="pen-q">${esc(penQuestion())}<span>タップで罰</span></p>
    <div class="pen-grid ${S.members.length > 6 ? "many" : ""}">
      ${S.members.map((m, i) => {
        const on = g.add.has(i);
        return `<button class="pen-tile ${i === g.doer ? "is-doer" : ""}" style="--mc:${colorOf(i)}" data-act="pen" data-i="${i}" aria-pressed="${on}">
          <span class="bar">${ini(i)}</span>
          <span class="nm">${esc(m.name)}</span>
          <span class="meta">${i === g.doer ? `<span class="doer-lbl">いまの番</span>` : ""}${g.rev[i] ? `<i class="rv-ic" aria-label="リベンジ権あり">${ICON.rev}</i>` : ""}<em>罰${g.pen[i]}</em></span>
          ${on ? `<span class="stamp">罰</span>` : ""}
        </button>`;
      }).join("")}
    </div>
  </div>`;
}
function nextText(base) {
  const g = S.game;
  if (!g.add.size && mustPick(g.card?.tpl)) return `${penHead(g.card.tpl).replace(/は？$/, "")}を選んで`;
  if (!g.add.size) return `${clearText(g.card?.tpl) || "アウトなし"}・${base}`;
  const names = [...g.add.keys()].map((i) => esc(S.members[i].name));
  return names.length > 2 ? `${names.length}人に罰・${base}<small class="big-who">${names.map((x) => `<span class="nw">${x}</span>`).join("・")}</small>` : `${names.join("・")}に罰・${base}`;
}

function vControls() {
  const g = S.game, all = S.members.map((_, i) => i);
  // 案40 ボタンに次に何が起きるかを書く（お題モードは次の人の名前）
  const nextLabel = g.mode === "sugoroku" ? (g.done ? "結果発表へ" : "次の人へ") : g.mode === "odai" ? `${mName((g.cur + 1) % S.members.length)}の番へ` : "次へ";
  switch (g.phase) {
    case "offer":
      return `<div class="choices">
        <button class="choice hot" data-act="double" data-v="1">ダブルチャンス<small><span class="nw">成功なら誰かに罰</span><span class="nw">失敗なら罰2倍</span></small></button>
        <button class="choice" data-act="double" data-v="0">普通に見る<small>いつも通り</small></button>
      </div>`;
    case "revenge":
      return `${vChips(`${esc(S.members[g.doer].name)}のリベンジ。誰に押し付ける？`, "revTo", others(g.doer).filter((i) => !g.card.yoru || okForYoru(i)), false)}
        <button class="ghost" data-act="revCancel">やっぱやめる</button>`;
    case "push":
      return vChips("成功！罰を押し付ける相手をタップ", "pushTo", others(g.doer), false);
    case "batsu":
      return `${vOutToast()}${vAccept("accept", nextLabel)}`;
    case "bombSet":
      return `<button class="big" data-act="bombPeek">${esc(S.members[g.doer].name)}が見る</button>`;
    case "bombPeek":
      return `<button class="big" data-act="bombHide">見た！隠して続ける</button>`;
    default: {
      if (g.double) {
        return `<div class="choices">
          <button class="choice hot" data-act="dWin">成功！<small>誰かに罰を押し付ける</small></button>
          <button class="choice" data-act="dLose">失敗…<small>罰2倍</small></button>
        </div>`;
      }
      // 続くルールを出した指令は、今は誰も罰にならへん。上に出しといて、破った時に「違反者に罰」
      if (g.card.ruleCard) return `<button class="big" data-act="next">ルール開始・${nextLabel}</button>`;
      const subs = [
        g.mode !== "odai" && g.card.solo && !g.card.passed && isSituational(g.card.tpl) ? `<button data-act="notme">当てはまらん（誰かに回す）</button>` : "",
        g.card.yoru ? `<button data-act="pass">無理！罰なしでパス</button>` : "",
        g.card.solo && g.rev[g.doer] ? `<button class="revenge" data-act="revenge">${ICON.rev}<span>リベンジ権を使う<small>このお題を1回だけ誰かに回せる</small></span></button>` : "",
      ].join("");
      // 1人用のお題は「やった／できへんかった」の2択（札のスワイプでもOK）。他の人に罰をつけたい時だけ一覧を開く
      if (g.card.solo && !needsPick(g.card.tpl) && g.penOpen !== g.card) {
        return `
        ${subs ? `<div class="sub-acts">${subs}</div>` : ""}
        <div class="verdict">
          <button class="vd ng" data-act="fail"><b>${MARK.ng}アウト</b><small>${g.practice > 0 ? "練習やから罰なし" : `${esc(S.members[g.doer].name)}が罰ガチャ`}</small></button>
          <button class="vd ok" data-act="clear"><b>${MARK.ok}セーフ！</b><small>${nextLabel}</small></button>
        </div>
        ${earlyTurns() ? `<p class="swipe-hint"><span>左へ払うとアウト</span><span>右へ払うとセーフ</span></p>` : ""}
        <p class="verdict-foot">${canUndoNow() ? `<button class="foot-undo" data-act="undo">${ICON.undo}<span>1手戻す</span></button>` : "<span></span>"}<button class="link" data-act="penOpen">ほかの人に罰をつける</button><span></span></p>`;
      }
      return `
        ${subs ? `<div class="sub-acts">${subs}</div>` : ""}
        ${vPenGrid()}
        <button class="big ${g.add.size ? "has-pen" : ""}" data-act="next" ${!g.add.size && mustPick(g.card.tpl) ? "disabled" : ""}>${nextText(nextLabel)}</button>`;
    }
  }
}
// 操作のヒントは最初の3枚だけ（慣れたら消えてスッキリ）
const earlyTurns = () => (S.game?.cards ?? 0) < 1; // 案8 払う案内は最初の1枚だけ
// 案32 アウト＝✕、セーフ＝○（色だけに頼らへん）
const MARK = {
  ng: `<svg class="vd-mk" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>`,
  ok: `<svg class="vd-mk" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="3.2"/></svg>`,
};
const canUndoNow = () => S.hist.length > 0 && !busyGame();
// 案34 押した所から色が広がる（アウト＝赤、セーフ＝緑）。画面を描き直しても残るように body に置く
function spreadFx(x, y, ng) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const d = document.createElement("i");
  d.className = "spread-fx " + (ng ? "ng" : "ok");
  d.style.left = x + "px"; d.style.top = y + "px";
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 520);
}
// 案36 アウトのあと5秒だけ「取り消す」
function outToast() {
  const g = S.game;
  if (!g || g.doer < 0) return;
  S.outToast = { name: S.members[g.doer].name, until: Date.now() + 5000 };
  clearTimeout(S.outToastT);
  S.outToastT = setTimeout(() => { S.outToast = null; document.querySelector(".undo-toast")?.classList.add("gone"); }, 5000);
}
function clearOutToast() { S.outToast = null; clearTimeout(S.outToastT); }
function vOutToast() {
  const t = S.outToast;
  if (!t || Date.now() > t.until || !canUndoNow()) return "";
  const left = ((t.until - Date.now()) / 1000).toFixed(2);
  return `<div class="undo-toast" role="status" style="--left:${left}s"><span>${esc(t.name)}をアウトにした</span><button data-act="undoOut">取り消す</button><svg class="ut-ring" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/></svg></div>`;
}
// アウト/セーフの2択が出てる画面か（この時は「1手戻す」を下に出すので、上のバーの「戻す」は出さへん）
function isVerdictView() {
  const g = S.game;
  return !!(g && (g.mode === "odai" || g.mode === "sugoroku") && (g.phase === "play" || !g.phase) && !g.double && g.card?.solo && !g.card.ruleCard && !needsPick(g.card.tpl) && g.penOpen !== g.card);
}
// 罰の画面の「受け入れた」。案43 罰ガチャの中身が出るまでは押せへん（ラッキーの文字でネタバレもせえへん）
function vAccept(act, next, lucky) {
  const g = S.game;
  if (lucky === undefined) lucky = !!g.gacha?.length && g.gacha.every((x) => x.lucky);
  const prac = !!g.gacha?.length && g.gacha.some((x) => x.practice); // 案06 練習の罰ガチャ
  const label = prac ? `練習おわり・${next}` : lucky ? `ラッキー！${next}` : `受け入れた・${next}`;
  // 画面が切り替わった時だけ待つ（ガラガラ→カプセルが1つずつ開くまで）。メニュー開閉の描き直しでは待たへん
  if (S.anim && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const ms = GACHA_T * 1000 + Math.max(0, (g.gacha?.length || 1) - 1) * 350 + 500;
    clearTimeout(S.accT);
    S.accT = setTimeout(() => document.querySelectorAll("[data-wait]").forEach((b) => { b.disabled = false; b.removeAttribute("data-wait"); b.classList.remove("wait-btn"); b.innerHTML = b.dataset.label; b.classList.add("ready-pop"); jaWrap(b); }), ms);
    return `<button class="big wait-btn" data-act="${act}" disabled data-wait data-label="${esc(label)}">${WAIT_DOTS}罰が出るまで待ってな</button>`;
  }
  return `<button class="big" data-act="${act}">${label}</button>`;
}

function cardClass(c) {
  if (c.bomb) return "bombc";
  if (c.kind?.includes("深夜")) return "deep";
  if (c.yoru) return "yoru";
  if (c.alert) return "event";
  return "";
}
function vCard() {
  const g = S.game, anim = S.anim ? (g.card?.alert ? "shake" : "in") : "";
  if (g.phase === "batsu" && g.pick) return vPick();
  if (g.phase === "batsu") {
    const allLucky = g.gacha.every((x) => x.lucky);
    const mixed = !allLucky && g.gacha.some((x) => x.lucky);
    if (spinWaitNow(g.gacha)) { S.spinWait = true; return vSpinWait(allLucky); }
    const drum = S.anim; // 画面が切り替わった時だけマシンを回す（メニュー開閉などの再描画では回さへん）
    if (drum) S.gIntro = true;
    return `<div class="odai ${allLucky ? "lucky" : "batsu"} ${g.gacha.length === 1 && !S.dual ? "one" : ""} ${drum ? "drum" : anim}" id="card">
      ${drum ? gachaMachine(allLucky, capOf(g.gacha), g.gacha.map((x) => x.i)) : ""}
      <div class="head"><span>罰ガチャ</span></div>
      ${S.dual ? `<div class="mirror-list">${g.gacha.map((x) => `<p><b>${esc(S.members[x.i].name)}${x.lucky ? (x.practice ? "は練習" : "はセーフ") : "の罰"}</b>${x.lucky ? x.html : doubledPlain(x.html, x.n)}</p>`).join("")}</div><hr class="dual-line">` : ""}
      ${(() => { const dbl = !allLucky && g.gacha.some((x) => x.n > 1 && !x.lucky); return `<div class="skull-wrap ${dbl ? "x2" : ""}">${allLucky ? `${ANGEL}<b>${g.gacha.some((x) => x.practice) ? "練習やからセーフ" : "ラッキー！セーフ"}</b><small class="quip">${esc(g.gacha.some((x) => x.practice) ? "次から本番やで" : luckyQuip(g.gacha))}</small>` : dbl ? `<div class="x2-skulls">${SKULL}${SKULL}${X2_BURST}</div><b>罰ゲーム2倍！</b>` : `${SKULL}<b>罰ゲーム確定</b>`}</div>`; })()}
      ${(helpCheck(g), "")}<div class="gacha">${g.gacha.map((x, k) => `
        <div class="gacha-item ${x.night ? "night " + x.night : ""}" style="--d:calc(var(--gt, 0s) + ${(k * 0.35).toFixed(2)}s);--mc:${colorOf(x.i)}">
          <div class="capsule"><i class="top"></i><i class="bot"></i><i class="res ${x.lucky ? "ok" : ""}">${x.practice ? "練" : x.lucky ? "天" : "罰"}</i></div>
          <div class="gacha-txt"><b>${mixed ? `<span class="mark ${x.lucky ? "ok" : "ng"}">${x.practice ? "練習" : x.lucky ? "天使" : "ドクロ"}</span>` : ""}<span class="who-chip"><i>${ini(x.i)}</i>${esc(S.members[x.i].name)}${x.lucky ? (x.practice ? "は練習" : "はセーフ") : x.night === "shinya" ? "の深夜の罰" : x.night ? "の夜の罰" : "の罰"}</span> ${x.n > 1 && !x.lucky ? `<span class="x2-badge">×${x.n}</span>` : ""}</b><p>${x.lucky ? x.html : doubleHtml(x.html, x.n)}</p>${!x.lucky && x.n > 1 ? x2Meter(x.html, x.n) : ""}${x.help ? vHelp(x, k) : ""}${x.sub != null ? `<span class="pass-done">${esc(S.members[x.sub].name)}が代わりにやる（助っ人）</span>` : ""}${canPass(x) && !x.help ? `<button class="pass-btn" data-act="pass" data-k="${k}">パス券を使う<small>あと1枚・ゆるい罰に替わる</small></button>` : x.passed ? `<span class="pass-done">パス券を使った</span>` : ""}${S.camera && !x.lucky ? `<button class="cam-btn ${x.photo ? "done" : ""}" data-act="camShot" data-i="${k}">${ICON.cam}${x.photo ? "撮った！もう1回" : "罰の瞬間を撮る"}</button>` : ""}</div>
        </div>`).join("")}</div>
    </div>`;
  }
  const c = g.card;
  const badge = g.double && g.phase === "play" ? `<span class="badge">ダブルチャンス中</span>` : "";
  const art = g.phase === "bombSet" || g.phase === "bombPeek" ? BOMB_ART
    : g.phase === "offer" ? `<div class="coin-wrap"><div class="coin">倍</div></div>` : "";
  // 向かい合わせ：同じお題を上下逆さにもう1枚（仕掛け人だけが見る爆弾の中身は出さない）
  const dual = S.dual && g.phase !== "bombPeek" && g.phase !== "bombSet";
  const deal = g.deal && !g.face; // 番の交代：名前つきで札がすべって来て、名前がスッと消えてお題になる
  const playing = g.phase === "play" && !g.double && g.mode === "odai";
  const edge = g.mode === "odai" && g.doer >= 0 && !c.bomb ? `--card-edge:${colorOf(g.doer)};` : "";
  if (playing && S.think && !c.thinkAt) c.thinkAt = Date.now();
  const thinkLeft = playing && S.think ? Math.max(0, S.think - (Date.now() - c.thinkAt) / 1000) : 0;
  return `<div class="odai ${cardClass(c)} ${deal ? "deal" : anim} ${edge ? "turn-edge" : ""}" id="card" style="${edge}">
    ${deal ? `<div class="deal-name" style="--mc:${colorOf(g.doer)}" aria-hidden="true"><small>次は</small><i>${ini(g.doer)}</i><b>${mName(g.doer)}</b><small class="deal-pass">${ICON.handoff}スマホ渡してな</small></div>` : ""}
    <div class="head">${vWho()}<span class="meta">${plainKind(c) ? "" : `<span class="kind">${esc(shortKind(c.kind))}</span>`}${cardTag(c) && g.phase === "play" ? `<i class="tag" data-t="${cardTag(c)}" style="--mc:${g.doer >= 0 ? colorOf(g.doer) : "#ff5d8f"}">${esc(tagLabel(cardTag(c), g.doer))}</i>` : ""}${badge}</span></div>
    ${playing && S.nowLine && !dual ? nowLine(c) : ""}
    ${c.solo && !needsPick(c.tpl) && g.phase === "play" && !g.double ? `<i class="sw-stamp ok">${MARK.ok}セーフ</i><i class="sw-stamp ng">${MARK.ng}アウト</i>` : ""}
    ${art}
    ${dual ? `<p class="txt mirror" aria-hidden="true" style="font-size:${fitSize(c.html, g.mode === "sugoroku", 0.74)}"><span>${c.html}</span></p><hr class="dual-line">` : ""}
    ${g.practice > 0 && PRACTICE_TURN.has(g.mode) && g.phase === "play" ? `<p class="practice-bar">練習中 罰なし・あと${g.practice}人で本番</p>` : ""}
    <p class="txt" style="font-size:${fitSize(c.html, g.mode === "sugoroku", dual ? 0.74 : 1)}"><span>${c.html}</span></p>
    ${playing && !dual && oshiOn() && oshiQs(c) ? vOshi(c) : ""}
    ${playing && !dual && S.airOn && (g.mode === "odai" || g.mode === "sugoroku") ? vAir() : ""}
    ${playing && !dual && S.mc ? mcLine(c) : ""}
    ${playing && (S.think || (c.solo && !c.passed && isSituational(c.tpl))) ? `<div class="card-foot">
      ${S.think ? `<div class="think ${thinkLeft <= 0 ? (isTalk(c.tpl || c.text) ? "talk" : "done") : ""}" id="think" style="--think:${S.think}s;--past:${(S.think - thinkLeft).toFixed(2)}s"><span>考える時間</span><em id="thinkLeft">${thinkLeft > 0 ? `残り${Math.ceil(thinkLeft)}秒` : isTalk(c.tpl || c.text) ? "盛り上がってるから、時計は止めとくで" : "時間やで！"}</em><i><b></b></i></div>` : "<span></span>"}
      ${c.solo && !c.passed && isSituational(c.tpl) ? `<button class="card-notme" data-act="notme">当てはまらん・回す</button>` : ""}
    </div>` : ""}
  </div>`;
}
// 案02 もうひと押し：答えたあとに聞き手が押せる質問3つ。押したら札の上に大きく出る
function vOshi(c) {
  const qs = oshiQs(c), g = S.game, k = c.oshiOpen;
  return `<div class="oshi"><small>もうひと押し（聞いても流してもOK）</small><div class="oshi-row">${qs.map((q, j) => `<button data-act="oshi" data-k="${j}" aria-pressed="${k === j}">${esc(q)}</button>`).join("")}</div></div>
  ${k != null && qs[k] ? `<div class="oshi-big" role="dialog" aria-label="もうひと押し"><small>みんなから ${mName(g.doer)}へ</small><b>${esc(qs[k])}</b><p>答えても、答えへんでもOK。罰はなし<br>話が続いたら、そのまま話してな</p><button class="ghost" data-act="oshiClose">もどる</button></div>` : ""}`;
}
// 案06 初めて遊ぶゲームは「練習1周」：始める前のスイッチ（設定の「初めてのゲームは練習1周」がオンで、初めての時だけ最初からオン）
function vPracticeSw() {
  const g = S.game, turn = PRACTICE_TURN.has(g.mode), on = turn ? g.practice > 0 : !!g.prac1;
  return `<button class="date-switch practice-sw" data-act="practiceSw" role="switch" aria-checked="${on}"><span><b>${turn ? "最初の1周は練習" : "最初の1回戦は練習"}</b><small>${turn ? "罰なしで1周回して、やり方を覚える" : "最初の罰ガチャだけ罰なし。やり方を覚える"}</small></span><em class="sw" aria-hidden="true"></em></button>
  <p class="practice-note">初めて遊ぶゲームの時だけ、最初からオン</p>`;
}
// 案24 今やること：だれが何をして、だれが決めるか（お題を読む前に流れが分かる）
function nowLine(c) {
  const g = S.game, who = g.doer >= 0 ? mName(g.doer) : "", t = cardTag(c);
  const arr = `<i class="nl-arr">${ICON.next}</i>`;
  const body = t === "ルール" ? `ルールを始める${arr}破った人に罰`
    : t === "緊急" ? `みんなでやる${arr}アウトの人を選ぶ`
    : t === "勝負" && !mustPick(c.tpl) ? `2人でやる${arr}できたらそのまま次へ`
    : t === "勝負" ? `勝負する${arr}負けた人を選ぶ`
    : t === "全員" ? `みんなでやる${arr}できへんかった人を選ぶ`
    : t === "みんなで判定" ? `${who}がやる${arr}みんなが判定して選ぶ`
    : `${who}がやる${arr}みんなで判定`;
  return `<p class="now-line"><small>今やること</small><span>${body}</span></p>`;
}
// 案24 「話してな」「発表しろ」みたいな話す系のお題（勝負ものは今のまま急かす）
const TALK_RE = /話(して|せ|そう)|発表|語(れ|って)|言え|言うて|答え(ろ|て)|白状|教えて|暴露|告白|説明|エピソード|思い出/;
const isTalk = (t) => typeof t === "string" && TALK_RE.test(t);
// 案25 考える時間：のこり秒を書きかえて、0になったら合図だけ（罰にはせえへん）
setInterval(() => {
  const el = document.getElementById("thinkLeft"), c = S.game?.card;
  if (!el || !c?.thinkAt || !S.think) return;
  if (S.menu || S.sheet || S.rules || S.away) { c.thinkAt += 250; return; } // メニューを開いてる間は止める
  const left = S.think - (Date.now() - c.thinkAt) / 1000;
  const box = document.getElementById("think");
  if (box) box.style.setProperty("--past", Math.min(S.think, S.think - left).toFixed(2) + "s");
  if (left > 0) { el.textContent = `残り${Math.ceil(left)}秒`; return; }
  // 案24 話す系のお題は急かさへん：時計を止めて、次へのボタンがゆっくり光るだけ（音も振動もなし）
  if (isTalk(c.tpl || c.text)) {
    el.textContent = "盛り上がってるから、時計は止めとくで";
    if (!c.thinkDone) { c.thinkDone = true; box?.classList.add("talk"); document.querySelector(".dock .big:not(:disabled), .controls .big:not(:disabled)")?.classList.add("glow-soft"); }
    return;
  }
  el.textContent = "時間やで！";
  if (!c.thinkDone) { c.thinkDone = true; box?.classList.add("done"); play("tik"); vib([20, 40, 20]); }
}, 250);
// 1位の特権：罰を2つ並べて、1位が最下位にやらせる方を選ぶ
function vPick() {
  const p = S.game.pick, who = p.losers.map(mName).join("・");
  return `<div class="odai batsu pick-card ${S.anim ? "in" : ""}" id="card">
    <div class="head"><span>1位の特権</span></div>
    <p class="pick-lead"><b>${mName(p.winner)}</b>が1位！<br>${who}にやらせる罰を選んでな</p>
    <div class="pick-opts">${p.opts.map((o, k) => `<button class="pick-opt ${o.night ? "night " + o.night : ""}" data-act="pickBatsu" data-k="${k}"><small>${k ? "B" : "A"}</small><span>${p.n > 1 ? doubleHtml(o.htmls[0], p.n) : o.htmls[0]}</span></button>`).join("")}</div>
  </div>`;
}
// お題の長さで文字サイズを決める（短いほど大きく）
function fitSize(html, small, scale = 1) {
  const n = html.replace(/<[^>]+>/g, "").length;
  const px = n <= 12 ? 46 : n <= 20 ? 40 : n <= 30 ? 34 : n <= 42 ? 29 : n <= 56 ? 25 : 22;
  const v = (small ? px * 0.88 : px) * scale;
  return `clamp(${Math.round(v * 0.62)}px, ${(v / 3.9).toFixed(1)}vw, ${Math.round(v)}px)`;
}
function vRule() {
  const g = S.game;
  const bomb = g.bomb && !g.phase.startsWith("bomb")
    ? `<div class="rule bomb"><span class="fuse" aria-hidden="true"></span><span><b>時限爆弾 作動中</b><br><span class="nowrap">仕掛け人：${esc(S.members[g.bomb.owner].name)}</span></span><button class="rule-out look" data-act="bombLook">中身を見る</button></div>` : "";
  // ルールが出た札そのものを見てる間は、上の枠は出さへん（同じ文が2回並ぶので）
  // 新しい順に2つまで（画面を圧迫せんように）
  const list = g.rules.map((r, k) => ({ r, k })).filter(({ r }) => !(r.card && r.card === g.card && g.phase === "play")).reverse();
  // 小さい画面で時限爆弾も出てる時は1つまで（札が潰れんように）。残りは「ほか○件」
  const room = window.innerHeight < 740 && bomb ? 1 : 2;
  const shown = list.slice(0, room);
  return bomb + shown.map(({ r, k }, j) => `<div class="rule"><span class="rule-txt"><b>${r.who != null ? `${esc(S.members[r.who].name)}の次の番まで` : `発動中 残り${r.left}ターン`}${j === 0 && list.length > room ? `<em>ほか${list.length - room}件</em>` : ""}</b><span>${r.html}</span></span><button class="rule-out" data-act="ruleOpen" data-k="${k}">違反者に罰</button></div>`).join("");
}
// 誰の番か（札の上に1行でまとめる）
function vWho() {
  const g = S.game;
  const label = g.card?.bomb ? "が仕掛け人" : g.card?.passed ? "に回ってきた" : g.doer !== g.cur ? "に押し付けられた" : "の番";
  return `<span class="who" style="--mc:${colorOf(g.doer)}"><i></i><b>${esc(S.members[g.doer].name)}</b><small>${label}</small></span>`;
}
// 上のバー：左に罰スコアの顔アイコン列、右に「⋯」メニューだけ
function vBar() {
  const g = S.game, n = S.members.length;
  // 右のボタン（結果・⋯）の分をよけて、入る人数だけ顔を出す。入りきらん分は「…」にまとめる
  const frameW = Math.min(window.innerWidth, 560) - 32;
  // 右：結果(74)・⋯(38)とすき間6px。上下反転・向かい合わせは⋯の中へ。顔は1人34px＋すき間6px
  // 「戻す」(66)が出てる時はその分もよける
  // 案19 上のバーは全ゲームで同じ並び：丸・戻す・結果・⋯。戻すは押せへん時も薄くして置いとく（出たり消えたりでガタッとならんように）
  // 戻す58・結果74・⋯44・すき間6×3・丸の列の左右4×2。丸は30px＋すき間6px
  const fit = Math.max(2, Math.floor((frameW - 58 - 74 - 44 - 18 - 8 + 6) / 36));
  let shown = S.members.map((_, i) => i);
  if (n > fit) {
    shown = shown.slice(0, fit - 1);
    if (g.doer >= 0 && !shown.includes(g.doer)) shown[shown.length - 1] = g.doer; // 今の番の人は必ず見せる
  }
  // 罰が一番多い人に王冠（同点なら全員）。入りきらん時も王冠の人は顔を出す
  const maxPen = Math.max(...g.pen);
  const kings = maxPen > 0 ? g.pen.map((v, i) => (v === maxPen ? i : -1)).filter((i) => i >= 0) : [];
  if (n > fit) kings.forEach((kI) => { if (!shown.includes(kI) && shown.length >= 2) { const slot = shown.length - (shown[shown.length - 1] === g.doer ? 2 : 1); if (slot >= 0 && shown[slot] !== g.doer) shown[slot] = kI; } });
  // 罰が増えた人はポンと跳ねる
  // 案28 罰ガチャの時は、罰が出てから「罰+1」が札から顔へ飛んでいって、着いたら数字が増える（受け入れる前でも）
  const saved = new Set((g.gacha || []).filter((x) => x.lucky).map((x) => x.i));
  const pend = (i) => (g.phase === "batsu" && !g.pick && !saved.has(i) ? g.add?.get?.(i) || 0 : 0);
  const landed = g.phase === "batsu" && S.flyLanded === g.gacha;
  const pen = g.pen.map((v, i) => v + (landed ? pend(i) : 0));
  const prev = S.prevPen && S.prevPen.length === n ? S.prevPen : pen;
  const bump = (i) => pen[i] > prev[i];
  const flyL = g.phase === "batsu" && S.anim && !landed && !matchMedia("(prefers-reduced-motion: reduce)").matches ? S.members.map((_, i) => i).filter((i) => pend(i) > 0) : [];
  if (flyL.length) { const gs = g.gacha; setTimeout(() => flyPlus(flyL, gs), GACHA_T * 1000 + 1300); }
  S.prevPen = [...pen];
  // 王冠は新しくついた時だけポンと出す（ボタンを押すたびに描き直しても跳ねへんように）
  const prevKings = S.prevKings || [];
  S.prevKings = kings.slice();
  const hidden = n - shown.length;
  const rv = (i) => g.rev[i] && (g.mode === "odai" || g.mode === "sugoroku");
  return `<div class="bar">
    <div class="score" aria-label="罰スコア">${shown.map((i) => `
      <span class="av ${i === g.doer ? "is-turn" : ""} ${bump(i) ? "bump" : ""} ${teamOf(i) >= 0 ? "tm" : ""}" ${flyL.includes(i) ? `data-fly="${i}"` : ""} style="--mc:${colorOf(i)};--tc:${teamOf(i) >= 0 ? TEAM[teamOf(i)].color : "transparent"}" title="${esc(S.members[i].name)} 罰${pen[i]}" role="img" aria-label="${esc(S.members[i].name)}${i === g.doer ? "、今やる人" : ""}、罰${pen[i]}回">
        ${kings.includes(i) ? (prevKings.includes(i) ? CROWN.replace('class="crown"', 'class="crown still"') : CROWN) : ""}${ini(i)}${bump(i) ? `<i class="plus1">+1</i>` : ""}${pen[i] ? `<b class="cnt">×${pen[i]}</b>` : ""}${rv(i) ? `<i class="rv">${ICON.rev}</i>` : ""}
      </span>`).join("")}${hidden ? `<button class="av more" data-act="scores" aria-label="全員の罰を見る（ほか${hidden}人）">+${hidden}</button>` : ""}</div>
    ${canUndoNow() && !isVerdictView() ? `<button class="bar-undo" data-act="undo" aria-label="1手戻す">${ICON.undo}<span>戻す</span></button>` : `<button class="bar-undo" disabled aria-label="1手戻す（いまは戻せへん）">${ICON.undo}<span>戻す</span></button>`}
    ${S.medley && !medLast() ? `<button class="bar-res" data-act="medArm" aria-label="次のゲームへ">${ICON.play}<span>次へ</span></button>` : `<button class="bar-res" data-act="endArm" aria-label="結果発表">${ICON.flag}<span>結果</span></button>`}
    <button class="icon-btn menu-btn" data-act="menu" aria-label="メニュー">${ICON.more}</button>
  </div>`;
}
// 時限爆弾の中身を仕掛け人だけ見直す（1段目で他の人に目をそらさせる）
function vBombLook() {
  const g = S.game, b = g.bomb;
  if (!b) return "";
  const nm = esc(S.members[b.owner].name);
  return `
  <div class="sheet-back" data-act="bombLookClose">
    <div class="sheet bomb-look" role="dialog" aria-label="時限爆弾の中身" data-stop>
      <div class="sheet-grip"></div>
      ${S.bombLook === 1
        ? `<h2>${nm}だけ見て</h2><p class="sheet-note">ほかの人は目そらして！</p>
           <button class="big" data-act="bombLookShow">${nm}が見る</button>`
        : `<h2>時限爆弾の中身</h2>
           <p class="bomb-cond"><mark style="--mc:#ff7a1a">${esc(b.cond)}</mark>奴を、こっそり監視</p>
           <p class="sheet-note">見たらすぐ閉じてな</p>`}
      <button class="ghost" data-act="bombLookClose">閉じる</button>
    </div>
  </div>`;
}
// 「…」から開く、全員の罰の一覧
// 誰が罰か決める1画面ルーレット（ゲームを始めへんでも使える）
function vPrl() {
  const r = S.prl, done = r.phase === "done";
  return `
  <div class="sheet-back" data-act="prlClose">
    <div class="sheet prl-sheet" role="dialog" aria-label="誰が罰か決める" data-stop>
      <div class="sheet-grip"></div>
      <h2>誰が罰か決める</h2>
      <ul class="rl-list">${S.members.map((m, i) => `<li class="rl-item ${i === r.cur ? "on" : ""} ${done && i === r.cur ? "win" : ""}"><i class="pc" style="background:${colorOf(i)}"></i><span>${esc(m.name)}</span></li>`).join("")}</ul>
      <p class="rl-msg" aria-live="polite">${done ? `${nm(r.cur)}が罰！` : r.phase === "spin" ? "どーれーにーしーよーうーかーな…" : "ボタンを押したら回るで"}</p>
      <button class="big" data-act="prlGo" ${r.phase === "spin" ? "disabled" : ""}>${done ? "もう1回" : "回す"}</button>
      <button class="ghost" data-act="prlClose">閉じる</button>
    </div>
  </div>`;
}
function prlSpin() {
  const r = S.prl, n = S.members.length;
  if (r.phase === "spin" || n < 1) return;
  r.phase = "spin";
  const calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const win = Math.floor(Math.random() * n);
  // 止まる場所から逆算して、だんだん遅くなる
  const steps = calm ? 1 : 14 + ((win - r.cur + n * 3) % n);
  let k = 0;
  const tick = () => {
    if (!S.prl) return;
    r.cur = (r.cur + 1) % n;
    k++;
    const items = overlay.querySelectorAll(".rl-item");
    items.forEach((el, i) => el.classList.toggle("on", i === r.cur));
    play("tick"); vib(8);
    if (k >= steps) { r.phase = "done"; r.cur = win; play("buzzer"); vib([60, 30, 120]); render(); return; }
    setTimeout(tick, 70 + k * k * 1.4);
  };
  render();
  tick();
}
function vScores() {
  const g = S.game;
  const rows = S.members.map((m, i) => ({ m, i, n: g.pen[i] })).sort((a, b) => b.n - a.n);
  return `
  <div class="sheet-back" data-act="scoresClose">
    <div class="sheet" role="dialog" aria-label="全員の罰" data-stop>
      <div class="sheet-grip"></div>
      <h2>全員の罰</h2>
      <ol class="rank">${rows.map((r, k) => `<li><span class="no">${k + 1}</span><i class="pc" style="background:${colorOf(r.i)}"></i><span class="nm">${esc(r.m.name)}${r.i === g.doer ? "<small>いまの番</small>" : ""}</span><span class="ct">${r.n}</span></li>`).join("")}</ol>
      <button class="ghost" data-act="scoresClose">閉じる</button>
    </div>
  </div>`;
}
function vMenu() {
  const g = S.game;
  // 結果発表・やめるは押し間違えたら戻れへんので、1回だけ確認を挟む
  if (S.ask === "med") {
    const md = S.medley, nx = md.list[md.idx + 1];
    return `
  <div class="sheet-back" data-act="menuClose">
    <div class="sheet menu" role="dialog" aria-label="確認" data-stop>
      <div class="sheet-grip"></div>
      <h2>次のゲームへ進む？</h2>
      <p class="sheet-note">次は「${esc(MODE_NAME[nx])}」。今の罰はそのまま引き継ぐ</p>
      <button class="big" data-act="medNext">次へ進む</button>
      <button class="ghost" data-act="askNo">まだ続ける</button>
    </div>
  </div>`;
  }
  if (S.ask) {
    const end = S.ask === "end";
    return `
  <div class="sheet-back" data-act="menuClose">
    <div class="sheet menu" role="dialog" aria-label="確認" data-stop>
      <div class="sheet-grip"></div>
      <h2>${end ? "もう結果出す？" : "ゲームをやめる？"}</h2>
      <p class="sheet-note">${end ? "ゲームはここで終わり。罰が一番多い人を発表するで" : "罰の記録は消えて、最初の画面に戻る"}</p>
      <button class="${end ? "big" : "big danger-btn"}" data-act="${end ? "end" : "home"}">${end ? "結果発表する" : "やめる"}</button>
      <button class="ghost" data-act="askNo">${end ? "まだ続ける" : "続ける"}</button>
    </div>
  </div>`;
  }
  const canUndo = S.hist.length > 0 && !busyGame();
  return `
  <div class="sheet-back" data-act="menuClose">
    <div class="sheet menu" role="dialog" aria-label="メニュー" data-stop>
      <div class="sheet-grip"></div>
      <p class="menu-meta">${esc(modeLine(g))}</p>
      ${modeTimer || (g.bp?.phase === "play") || (g.ng?.phase === "play" && g.ng.minutes) ? `<p class="menu-pause">${ICON.timer}時計は止めてる。閉じたら続きから</p>` : ""}
      <div class="menu-big">
        <button class="mb hot" data-act="ask" data-v="end">${ICON.flag}<span>結果発表</span></button>
        <button class="mb" data-act="undo" ${canUndo ? "" : "disabled"}>${ICON.undo}<span>1手戻す</span></button>
        <button class="mb" data-act="rules">${ICON.book}<span>ルール</span></button>
      </div>
      ${(() => { const b = menuBlockTarget(); return b ? `<button class="menu-item" data-act="blockCard">${ICON.exit}<span>${b.batsu ? "この罰" : "この札"}はもう出さん<small>次から出えへん。設定の「お題と罰の札」で戻せる</small></span></button>` : ""; })()}
      <button class="menu-item" data-act="inout">${ICON.users}<span>メンバーの出入り<small>今来た人を入れる・先に帰る人を外す</small></span></button>
      <button class="menu-item" data-act="flip" aria-pressed="${S.flip}">${ICON.flip}<span>上下反転${S.flip ? "（オン）" : ""}<small>向かいの人に画面を向ける</small></span></button>
      <button class="menu-item" data-act="dual" aria-pressed="${S.dual}">${ICON.split}<span>向かい合わせ表示${S.dual ? "（オン）" : ""}<small>机の真ん中に置いて、両側から読める</small></span></button>
      <button class="menu-item" data-act="sheet">${ICON.gear}<span>設定<small>効果音・読み上げ・遊び方</small></span></button>
      <button class="menu-item danger hold-btn" data-hold="home" aria-label="ゲームをやめる（長押し）">${ICON.exit}<span>ゲームをやめる<small class="hold-sub">長押しでやめる・罰の記録は消える</small></span><i class="hold-fill" aria-hidden="true"></i></button>
      <button class="ghost" data-act="menuClose">閉じる</button>
    </div>
  </div>`;
}
// ---------- 分かりやすさ ----------
// 押し付け・当てはまらんの時は（）の中だけ出す（「〜の番」と同じ情報が並ばんように）
function shortKind(k) {
  const m = k.match(/（(.*)）$/);
  return m ? m[1] : k;
}
// 普通のお題は種類名を出さへん（地獄度は画面の色でわかる）。夜・緊急・押し付けなどの時だけ出す
function plainKind(c) {
  return !!c.kind && !c.kind.includes("（") && /^(\d+マス目・)?(アホお題|全員参加)/.test(c.kind);
}
// 札の種類タグ（誰が動くお題か）
function cardTag(c) {
  if (!c || c.bomb || !c.tpl) return "";
  if (c.ruleCard) return "ルール";
  if (c.alert) return "緊急";
  if (isDuel(c.tpl)) return "勝負";
  if (!c.solo) return "全員";
  return needsPick(c.tpl) ? "みんなで判定" : "ひとり";
}
// 札の右上に出す言葉：だれが何をするか分かるように（「ひとり」は名前を入れて「よしだけ」）
const TAG_LABEL = { 全員: "みんなでやる", 勝負: "誰かと勝負", みんなで判定: "みんなが判定" };
function tagLabel(t, doer) {
  if (t === "ひとり") return doer >= 0 && S.members[doer] ? `${S.members[doer].name}だけ` : "ひとりで";
  return TAG_LABEL[t] || t;
}
// 初めて出てきた仕組みだけ、札の下にひとこと説明（1回見たら二度と出えへん）
const COACH = {
  double: "ダブルチャンス：できたら誰かに罰、できへんかったら罰2倍",
  bomb: "時限爆弾：仕掛け人だけがNG行動を知ってる。やった人は後で全員罰",
  rule: "このルールは上に出しとく。破った人が出たら「違反者に罰」",
  event: "緊急指令：アウトの人を下で選ぶ",
  contest: "負けた人を下で選んでから「次へ」",
  swipe: "できたらセーフ、できへんかったらアウト。札を左右にスワイプでもOK",
  notme: "当てはまらん時は、罰なしで誰かに回せる",
  pass: "夜のお題は「無理！」で罰なしパスできる",
  revenge: "リベンジ権：このお題を1回だけ誰かに押し付けられる",
};
function coachKey() {
  const g = S.game, c = g.card || {};
  const keys = [];
  if (g.phase === "offer") keys.push("double");
  if (g.phase === "bombSet") keys.push("bomb");
  if (g.phase === "play" && !g.double) {
    if (c.ruleCard) keys.push("rule");
    else if (c.alert && !c.bomb) keys.push("event");
    if (mustPick(c.tpl)) keys.push("contest");
    if (c.solo && !needsPick(c.tpl) && g.penOpen !== c) keys.push("swipe");
    if (c.solo && !c.passed && isSituational(c.tpl)) keys.push("notme");
    if (c.yoru) keys.push("pass");
  }
  return keys.find((k) => !S.seen[k]) || null;
}
function vCoach() {
  const k = coachKey();
  if (!k) return "";
  return `<div class="coach" role="note"><span>${esc(COACH[k])}</span><button data-act="coachOk" data-k="${k}">わかった</button></div>`;
}
// ルール早見表（⋯メニューから）
function vRules() {
  const md = S.rulesMode || S.game?.mode || "odai";
  const h = HELP[md] || HELP.odai;
  const items = [...h.rules];
  if (S.night && md !== "vote") items.push(["夜モード", "夜・深夜のお題や罰も混ざる。下ネタ・タッチNGの人には振られへん。夜お題は「無理！」で罰なしパス"]);
  return `
  <div class="sheet-back" data-act="rulesClose">
    <div class="sheet rules-sheet" role="dialog" aria-label="ルール早見表" data-stop>
      <div class="sheet-grip"></div>
      <h2>ルール早見表</h2>
      <p class="rules-lead">大事なのはこの3つだけ</p>
      <ol class="rules-key">${h.how.map(([ic, big, sub]) => `<li><span class="rk-ic">${ICON[ic] || ""}</span><span><b>${duoText(big)}</b>${sub ? `<small>${duoText(sub)}</small>` : ""}</span></li>`).join("")}</ol>
      <details class="rules-more"><summary><span>${esc(items.slice(0, 3).map(([t]) => t).join("・"))}など細かいルール</span><i aria-hidden="true">＋</i></summary>
      <dl class="rules">${items.map(([h, t]) => `<div><dt>${h}</dt><dd>${duoText(t)}</dd></div>`).join("")}</dl></details>
      <button class="ghost" data-act="rulesClose">閉じる</button>
    </div>
  </div>`;
}
// 結果発表の罰の内訳
const WHY = DATA.why; // 罰の理由（src/data/why.json。アプリ版と共通）
function whyText(i) {
  const w = S.game.st?.why?.[i];
  if (!w) return "";
  return Object.entries(WHY).filter(([k]) => w[k]).map(([k, l]) => `${l}\u2060${w[k]}`).join("・"); // 数字だけ次の行に落ちんように
}
// ルール違反：いつでも誰かに罰をつけられるシート（その場で罰ガチャ）
function vRuleSheet() {
  const g = S.game, r = S.ruleSheet;
  if (r === "pick") return `
  <div class="sheet-back" data-act="ruleClose">
    <div class="sheet rule-sheet" role="dialog" aria-label="ルール違反" data-stop>
      <div class="sheet-grip"></div>
      <p class="h2">ルール違反</p>
      <p class="rule-now">${g.rules[S.ruleK]?.html || ""}</p>
      <h2>破ったのは誰？</h2>
      <div class="chips">${S.members.map((m, i) => `<button class="chip" style="--mc:${colorOf(i)}" data-act="ruleTo" data-i="${i}"><span class="dot"></span>${esc(m.name)}</button>`).join("")}</div>
      <button class="ghost" data-act="ruleClose">やっぱやめる</button>
    </div>
  </div>`;
  return `
  <div class="sheet-back" data-act="ruleClose">
    <div class="sheet rule-sheet ${r.lucky ? "lucky" : "out"}" role="dialog" aria-label="ルール違反の罰" data-stop>
      <div class="skull-wrap">${r.lucky ? `${ANGEL}<b>天使が出た！セーフ</b>` : `${SKULL}<b>${esc(S.members[r.i].name)}、ルール違反</b>`}</div>
      <p class="rule-pen">${r.html}</p>
      <button class="big" data-act="ruleClose">${r.lucky ? "ラッキー！" : "受け入れた"}</button>
    </div>
  </div>`;
}
const nextIdx = () => (S.game.cur + 1) % S.members.length;
function vNextUp() {
  const n = nextIdx();
  return `<p class="next-up">次の番 ${ICON.next}<span class="av sm" style="--mc:${colorOf(n)}">${ini(n)}</span>${esc(S.members[n].name)}</p>`;
}

function vOdai() {
  const g = S.game;
  if (g.intro) return vIntroStage("odai", { extra: lvBox("", false), btn: `${mName(0)}からスタート`, act: "introGo" });
  if (g.handoff) return vHandoff(g.cur, `${MODE_NAME.odai}・${LV[S.level]}`, `${g.turn}枚目`, "タップでお題を見る");
  if (g.face) return vFaceDeal();
  return `<div id="stage" class="${S.flip ? "flipped" : ""}">
    ${vBar()}
    ${vRule()}
    <div class="deck">${vCard()}</div>
    ${vCoach()}
    ${vControls()}
  </div>`;
}

// 番の交代画面：画面ぜんぶをその人の色にして「スマホ渡してな」。タップでお題へ
function vHandoff(i, left, right, btn) {
  const n = S.members.length;
  const after = [1, 2].slice(0, n - 1).map((k) => (i + k) % n);
  return `<button class="handoff" data-act="handoffGo" style="--mc:${colorOf(i)}">
    <span class="ho-top"><span>${left}</span><span>${right}</span></span>
    <span class="ho-mid"><span class="ho-next">次は</span><span class="ho-dot">${ini(i)}</span><b class="ho-name">${mName(i)}</b><span class="ho-pass">${ICON.handoff}スマホ渡してな</span></span>
    <span class="ho-btn">${btn}</span>
    <span class="ho-after"><small>そのあと</small>${after.map((j) => `<span class="ho-av" style="--mc:${colorOf(j)}">${ini(j)}</span>${mName(j)}`).join(`<small class="ho-arr">${ICON.next}</small>`)}</span>
  </button>`;
}

// ---------- NGワード（画面） ----------
const NG_MIN = [3, 5, 10, 15, 0];
const mName = (i) => esc(S.members[i].name);
// 改善03 下のボタンで3人以上に罰の時は「3人に罰ガチャ」を大きく、名前は2行目に小さく（字が切れへんように）
const penWho = (list, tail, pre = "") => list.length >= 3 ? `${pre}${list.length}人に${tail}<small class="big-who">${list.map((i) => `<span class="nw">${mName(i)}</span>`).join("・")}</small>` : `${pre}${list.map(mName).join("・")}に${tail}`;
const bigWho = (i, sub) => `<div class="hand-who" style="--mc:${colorOf(i)}"><span class="hand-dot">${ini(i)}</span><b>${mName(i)}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
function ngWordsFor(viewer) {
  const ng = S.game.ng;
  return `<ul class="ng-list">${S.members.map((m, j) => j === viewer ? "" : `<li style="--mc:${colorOf(j)}"><span class="nm"><i></i>${esc(m.name)}</span><b class="${ng.words[j].length >= 7 ? "l3" : ng.words[j].length >= 5 ? "l2" : ""}">${esc(ng.words[j])}</b>${ryukoNote(ng.words[j])}</li>`).join("")}</ul>`;
}
function vNgCard() {
  const g = S.game, ng = g.ng, n = S.members.length;
  switch (ng.phase) {
    case "hand": return `<div class="odai mode-card center" id="card">
      ${ng.dealing ? `<p class="prog">ワード配り ${ng.viewer + 1} / ${n}</p>` : `<p class="prog">ワードの見直し</p>`}
      ${bigWho(ng.viewer, "だけ見て")}
      <p class="hand-note">スマホを${mName(ng.viewer)}に渡して。<br>ほかの人は画面を見たらアカン</p>
    </div>`;
    case "look": return `<div class="odai mode-card mid" id="card">
      <div class="head"><span class="who" style="--mc:${colorOf(ng.viewer)}"><i></i><b>${mName(ng.viewer)}</b><small>以外のNGワード</small></span></div>
      <div class="mid-body">
      ${peekBox(ngWordsFor(ng.viewer), undefined, n > 5 ? "many" : "")}
      <p class="how-note">自分のワードはここに出えへん。覚えたら指を離してな</p>
      </div>
    </div>`;
    case "play": case "who": return `<div class="odai mode-card center" id="card">
      ${ng.minutes ? `<p class="ng-timer ${ng.left < 30000 ? "hurry" : ""}" id="ngTimer">${fmtTime(ng.endAt ? ng.endAt - (clockPausedAt || Date.now()) : ng.left)}</p>` : `<p class="ng-timer free">∞</p>`}
      <p class="ng-lead">相手にNGワードを<br>言わせろ！</p>
      ${ng.topic ? `<p class="ng-topic"><small>話題</small>${esc(ng.topic)}</p>` : ""}
    </div>`;
    case "confirm": return `<div class="odai mode-card center" id="card">
      ${bigWho(ng.out, "")}
      <p class="ng-lead">NGワード、言うた？</p>
      <p class="hand-note">アウトにしたら、${mName(ng.out)}のワードを発表する</p>
    </div>`;
    case "out": return `<div class="odai ${ng.res.lucky ? "lucky" : "batsu"} mode-card center ${S.anim ? "shake" : ""}" id="card">
      <p class="prog">${mName(ng.out)} アウト！</p>
      <p class="ng-reveal"><small>NGワードは</small><b style="${wordSize("「" + ng.words[ng.out] + "」")}">「${esc(ng.words[ng.out])}」</b></p>
      <div class="skull-wrap sm">${ng.res.lucky ? `${ANGEL}<b>${ng.res.practice ? "練習！罰なし" : "天使！罰なし"}</b>` : `${SKULL}<b>罰ゲーム</b>`}</div>
      <p class="rule-pen">${ng.res.html}</p>
    </div>`;
    case "eyes": return `<div class="odai mode-card center" id="card">
      ${bigWho(ng.out, "は目をつぶれ！")}
      <p class="hand-note">${mName(ng.out)}の新しいNGワードを、<br>${mName(ng.out)}以外の全員で見る</p>
    </div>`;
    case "newword": return `<div class="odai mode-card center" id="card">
      <p class="prog">${mName(ng.out)}の新しいNGワード</p>
      <p class="ng-reveal"><b style="${wordSize("「" + ng.words[ng.out] + "」")}">「${esc(ng.words[ng.out])}」</b></p>
      <p class="hand-note">${mName(ng.out)}には見せたらアカン</p>
    </div>`;
    case "over": return `<div class="odai mode-card center" id="card">
      <p class="ng-timer">0:00</p>
      <p class="ng-lead">タイムアップ！</p>
      <p class="hand-note">最後に<b>自分のNGワード当てタイム。</b><br>自分のワードを当てたら勝ち、外したら罰</p>
    </div>`;
    // タイムアップ後：1人ずつ自分のワードを当てる。当てたら勝ち、外したら罰
    case "guess": return `<div class="odai mode-card center" id="card">
      <p class="prog">自分のワード当て ${ng.gk + 1} / ${n}</p>
      ${bigWho(ng.gk, "の番")}
      <p class="ng-lead">自分のNGワードは<br>何やと思う？</p>
      <p class="hand-note">声に出して答えて。合ってるかはほかのみんなが判定</p>
    </div>`;
    case "gres": {
      const rows = S.members.map((_, i) => i);
      return `<div class="odai mode-card board-card ${n >= 7 ? "dense" : ""}" id="card" ${rvCard(n)}>
        <div class="head"><span class="who"><b>ワード当ての結果</b></span></div>
        <ul class="pt-list ng-gres">${rows.map((i, k) => `<li class="rv-item ${ng.ghit[i] ? "hit" : "lose"}" style="--mc:${colorOf(i)};--d:${rvD(k)}s"><span class="nm"><i></i>${mName(i)}</span><span class="stamp">${ng.ghit[i] ? "勝ち" : "罰"}</span><b>「${esc(ng.words[i])}」</b><em>${ng.ghit[i] ? "当てた！" : "外した"}</em></li>`).join("")}</ul>
        <p class="vote-rule ${ng.ghit.every(Boolean) ? "good" : "bad"} ${rvLate(n)}">${ng.ghit.every(Boolean) ? "全員当てた！罰なし" : `外した${rows.filter((i) => !ng.ghit[i]).map(mName).join("・")}に罰`}</p>
      </div>`;
    }
    case "gbatsu": return vCard();
  }
  return "";
}
function vNgControls() {
  const g = S.game, ng = g.ng, n = S.members.length;
  switch (ng.phase) {
    case "hand": return `<button class="big" data-act="ngSee">${mName(ng.viewer)}が見る</button>${ng.dealing ? "" : `<button class="ghost" data-act="ngBack">やっぱやめる</button>`}`;
    case "look": return `<button class="big" data-act="ngNext">${!ng.dealing ? "覚えた、隠す" : ng.viewer + 1 < n ? `覚えた、${mName(ng.viewer + 1)}に渡す` : "覚えた、スタート"}</button>`;
    case "play": return `
      <div class="pen-grid-wrap"><p class="pen-q">言うてもうたのは？<span>タップでアウト</span></p>
      <div class="pen-grid ${n > 6 ? "many" : ""}">${S.members.map((m, i) => `<button class="pen-tile" style="--mc:${colorOf(i)}" data-act="ngTap" data-i="${i}"><span class="bar">${ini(i)}</span><span class="nm">${esc(m.name)}</span><span class="meta"><em>アウト${g.pen[i]}</em></span></button>`).join("")}</div></div>
      <div class="sub-acts two"><button data-act="ngPeek">ワードを見直す</button><button data-act="ngTopic">話題を出す</button></div>
      <button class="ghost" data-act="ngGive">ギブアップ（ここでワード当てへ）</button>`;
    case "who": return `${vChipsSimple("誰がワードを見直す？", "ngWho", S.members.map((_, i) => i))}<button class="ghost" data-act="ngBack">やめる</button>`;
    case "confirm": return `<div class="verdict"><button class="vd ok" data-act="ngNo"><b>言うてない</b><small>戻る</small></button><button class="vd ng" data-act="ngYes"><b>アウト！</b><small>罰ガチャ</small></button></div>`;
    case "out": return `${vAccept("ngNew", `新しいワードを配る`, ng.res.lucky)}`;
    case "eyes": return `<button class="big" data-act="ngEyes">${mName(ng.out)}以外で見る</button>`;
    case "newword": return `<button class="big" data-act="ngHide">見た、隠して再開</button>`;
    case "over": return `<button class="big" data-act="ngGuess">自分のワード当てタイム</button><button class="ghost" data-act="end">当てずに結果発表</button>`;
    case "guess": return `<div class="verdict"><button class="vd ng" data-act="ngGMiss"><b>ハズレ</b><small>罰</small></button><button class="vd ok" data-act="ngGHit"><b>当たり！</b><small>勝ち</small></button></div>`;
    case "gres": return ng.ghit.every(Boolean) ? `<button class="big" data-act="end">結果発表</button>` : `<button class="big has-pen" data-act="ngGGacha">外した人に罰ガチャ</button>`;
    case "gbatsu": return `${vAccept("end", `結果発表`, g.gacha.every((x) => x.lucky))}`;
  }
  return "";
}
function vChipsSimple(head, act, list) {
  return `<div class="pen"><h3>${head}</h3><div class="chips">${list.map((i) => `<button class="chip" style="--mc:${colorOf(i)}" data-act="${act}" data-i="${i}"><span class="dot"></span>${esc(S.members[i].name)}</button>`).join("")}</div></div>`;
}
function vNg() {
  const ng = S.game.ng;
  if (ng.phase === "setup") return vIntroStage("ngword", { extra: `${lvBox(NG_LV[S.level])}<div class="ng-min-wrap"><p class="ng-min-h">制限時間</p><div class="ng-min">${NG_MIN.map((m) => `<button data-act="ngMin" data-v="${m}" aria-pressed="${ng.minutes === m}">${m ? m + "分" : "なし"}</button>`).join("")}</div></div>`, btn: "ワードを配る", act: "ngDeal" });
  return `<div id="stage" class="${S.flip ? "flipped" : ""}">
    ${vBar()}
    <div class="deck">${vNgCard()}</div>
    ${vNgControls()}
  </div>`;
}

// 票のバー。画面が切り替わった時は 0 から1票ずつ数え上げる（postFx が動かす）
function vbars(rows, max, isTop, stamp) {
  const count = S.anim && rows.some((r) => r.v > 0);
  return `<ul class="vbars ${count ? "count" : ""}" data-max="${max}">${rows.map((r, k) => `<li class="${isTop(r.i) ? "top" : ""} ${r.i < 0 ? "none" : ""}" data-v="${r.v}" style="--mc:${r.i < 0 ? "#81858e" : colorOf(r.i)};--d:${(0.15 + (rows.length - k) * 0.12).toFixed(2)}s"><span class="nm">${r.i < 0 ? "ウルフはおらん" : mName(r.i)}</span><span class="bar"><i style="--w:${count ? 0 : max ? (r.v / max) * 100 : 0}%"></i></span><b>${count ? 0 : r.v}</b>${stamp && isTop(r.i) ? `<span class="stamp">罰</span>` : ""}</li>`).join("")}</ul>`;
}
// 数え上げにかかる時間（秒）
const voteStep = (total) => Math.max(0.12, Math.min(0.42, 3.2 / Math.max(1, total)));
const voteFxTime = (counts) => { const t = (counts || []).reduce((a, b) => a + b, 0); return t ? 0.3 + t * voteStep(t) : 0; };

// ---------- ぶっちゃけ投票（画面） ----------
function vVoteCard() {
  const g = S.game, vt = g.vt, n = S.members.length;
  const nc = vt.night === "shinya" ? "deep" : vt.night ? "yoru" : "";
  const qHead = `<div class="head"><span class="who"><b>第${vt.round}問</b></span><span class="meta">${vt.night ? `<span class="kind">${vt.night === "shinya" ? "深夜" : "夜"}の質問</span>` : ""}<i class="tag">投票</i></span></div>`;
  switch (vt.phase) {
    case "q": return `<div class="odai ${nc} mode-card ${S.anim ? "in" : ""}" id="card">
      ${qHead}
      <p class="txt" style="font-size:${fitSize(vt.q, false)}"><span>${esc(vt.q)}</span></p>
      <p class="vote-rule ${vt.good ? "good" : "bad"}">${vt.duo ? (vt.good ? "2人が同じ人を選んだら、<b>選ばれへんかった方</b>が罰" : "2人が同じ人を選んだら、<b>その人</b>が罰") + "。割れたらセーフ" : vt.good ? "褒める系：票が一番<b>少ない</b>人が罰" : "イジる系：票が一番<b>多い</b>人が罰"}</p>
      <p class="how-note">${vt.duo ? "自分も選べる。" : "自分以外の誰かに、"}こっそり1票${vt.night ? "（下ネタ・タッチNGの人は候補に出えへん）" : ""}</p>
    </div>`;
    case "hand": { const v = vt.order[vt.k]; return `<div class="odai ${nc} mode-card center" id="card">
      <p class="prog">${vt.runoff ? "決選投票 " : "投票 "}${vt.k + 1} / ${n}</p>
      ${bigWho(v, "の番")}
      <p class="hand-note">スマホを${mName(v)}に渡して。<br>ほかの人は画面を見たらアカン</p>
    </div>`; }
    case "vote": { const v = vt.order[vt.k]; return `<div class="odai ${nc} mode-card" id="card">
      <div class="head"><span class="who" style="--mc:${colorOf(v)}"><i></i><b>${mName(v)}</b><small>の投票</small></span></div>
      ${vt.runoff ? `<p class="vote-rule bad">決選投票：同票やった${vt.cands.length}人だけ</p>` : ""}<p class="vote-q">${esc(vt.q)}</p>
      <div class="pen-grid vote-grid ${n > 6 ? "many" : ""}">${vt.cands.filter((i) => vt.duo || i !== v).map((i) => `<button class="pen-tile" style="--mc:${colorOf(i)}" data-act="vPick" data-i="${i}"><span class="bar">${ini(i)}</span><span class="nm">${mName(i)}</span></button>`).join("")}</div>
    </div>`; }
    case "done": return `<div class="odai ${nc} mode-card center" id="card">
      <p class="prog">${esc(vt.q)}</p>
      <p class="ng-lead">全員投票した！</p>
      <p class="hand-note">スマホをみんなが見える所に置いて</p>
    </div>`;
    case "count": { // 案52 開票は1票ずつめくる
      const list = vt.cnt.list, k = Math.min(vt.cnt.k, list.length), t = Array(n).fill(0);
      list.slice(0, k).forEach((x) => t[x]++);
      const cur = k ? list[k - 1] : -1, last = k === list.length;
      return `<div class="odai ${nc} mode-card center vcn-card" id="card" data-act="vcSkip">
        <p class="vcn-q">${esc(vt.q)}</p>
        <p class="vcn-no">${k ? `${k}票目${last ? "…決定！" : ""}` : "開票…"}</p>
        <div class="vcn-slot">${cur >= 0 ? `<b class="vcn-name" style="--mc:${colorOf(cur)}" key="${k}">${mName(cur)}</b>` : `<b class="vcn-name blank">？</b>`}</div>
        <p class="vcn-chips">${vt.cands.map((i) => `<span class="${t[i] ? "on" : ""}" style="--mc:${colorOf(i)}">${mName(i)}${t[i] ? ` ${t[i]}` : ""}</span>`).join("")}</p>
        <p class="hand-note">タップで飛ばす</p>
      </div>`;
    }
    case "reveal": {
      const c = voteCounts(), max = Math.max(...c);
      const rows = vt.cands.map((i) => ({ i, v: c[i] })).sort((a, b) => b.v - a.v);
      const rule = vt.tie ? `<p class="vote-rule bad"><b>同票！</b>${vt.top.map(mName).join("・")}が${c[vt.top[0]]}票ずつ。この${vt.top.length}人だけで、もう1回投票（また同票ならくじで1人）</p>`
        : vt.lot ? `<p class="vote-rule bad">決選投票もまた同票！くじで<b>${mName(vt.top[0])}</b>が罰</p>`
        : `<p class="vote-rule ${vt.good ? "good" : "bad"}">${vt.runoff ? "決選投票：" : ""}${vt.duo ? (vt.top.length ? (vt.good ? "2人とも同じ人を選んだので、選ばれへんかった方が罰" : "2人とも同じ人を選んだので、その人が罰") : "意見が割れた！2人ともセーフ") : vt.good ? "褒める系なので、票が一番少ない人が罰" : "イジる系なので、票が一番多い人が罰"}</p>`;
      return `<div class="odai ${nc} mode-card" id="card">
        ${qHead}
        <p class="vote-q">${esc(vt.q)}</p>
        ${rule}
        ${vbars(rows, max, (i) => !vt.tie && vt.top.includes(i), true)}
      </div>`;
    }
    case "batsu": return vCard();
  }
  return "";
}
function vVoteControls() {
  const g = S.game, vt = g.vt;
  switch (vt.phase) {
    case "q": return `<button class="big" data-act="vStart">投票スタート</button><button class="ghost" data-act="vSkip">この質問はパス</button>`;
    case "hand": return `<button class="big" data-act="vHand">${mName(vt.order[vt.k])}です。投票する</button>`;
    case "vote": return `<p class="hint">押したらすぐ次の人へ。誰に入れたかは出えへん</p>`;
    case "done": return `<button class="big" data-act="vReveal">結果発表</button>`;
    case "count": return waitBar("1票ずつ開けてる");
    case "reveal": if (!vt.top.length) return `<button class="big" data-act="vSafe">次の質問</button>`;
      if (vt.tie) return `<button class="big" data-act="vRunoff">決選投票へ</button>`;
      return `<button class="big has-pen" data-act="vGacha">${penWho(vt.top, "罰ガチャ")}</button>`;
    case "batsu": return `${vAccept("vNext", `次の質問`, g.gacha.every((x) => x.lucky))}`;
  }
  return "";
}
function vVote() {
  if (S.game.vt.phase === "intro") return vIntroStage("vote", { extra: lvBox(), btn: "1問目へ", act: "vBegin" });
  return `<div id="stage" class="${S.flip ? "flipped" : ""}">
    ${vBar()}
    <div class="deck">${vVoteCard()}</div>
    ${vVoteControls()}
  </div>`;
}

// ---------- ワードウルフ（画面） ----------
// ウルフの顔（cls: "caught" つかまった / "win" 逃げ切り）
// ウルフの顔（cls: "caught" つかまって泣いてる / "win" 逃げ切りでニヤリ）
const WOLF_FACE = {
  normal: `<path d="M22 40 45 47M78 40 55 47" stroke="#0b0d12" stroke-width="5" stroke-linecap="round"/>
  <ellipse class="w-glow" cx="35" cy="52" rx="12" ry="7" fill="#ffd23f" opacity=".22"/><ellipse class="w-glow" cx="65" cy="52" rx="12" ry="7" fill="#ffd23f" opacity=".22"/>
  <path class="w-eye" d="M25 45 45 50.5 41 58 28 53.5z" fill="url(#eg)" stroke="#0b0d12" stroke-width="2" stroke-linejoin="round"/>
  <path class="w-eye" d="M75 45 55 50.5 59 58 72 53.5z" fill="url(#eg)" stroke="#0b0d12" stroke-width="2" stroke-linejoin="round"/>
  <path d="M37 49v7.5M63 49v7.5" stroke="#0b0d12" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M41 75q9 5 18 0" fill="none" stroke="#0b0d12" stroke-width="2.2" stroke-linecap="round"/>
  <path d="M42.5 76 45 85 47.5 77.5M57.5 76 55 85 52.5 77.5" fill="#fff" stroke="#0b0d12" stroke-width="1.4" stroke-linejoin="round"/>`,
  // 泣き顔：眉は八の字、目は「＞＜」でぎゅっとつぶって、涙がぽろぽろ、口はへの字でふるえる
  caught: `<path d="M24 45 44 39M76 45 56 39" stroke="#0b0d12" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M29 47.5 41 53 29 58.5M71 47.5 59 53 71 58.5" fill="none" stroke="#0b0d12" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
  <path class="w-tear-stream" d="M33 58q-2 7 0 14M67 58q2 7 0 14" fill="none" stroke="#6cc7ff" stroke-width="4" stroke-linecap="round" opacity=".85"/>
  <path class="w-tear" d="M31 58c-3 5-4.5 8-4.5 10.5a4.5 4.5 0 0 0 9 0c0-2.5-1.5-5.5-4.5-10.5z" fill="#8fd8ff" stroke="#0b0d12" stroke-width="1.5"/>
  <path class="w-tear r" d="M69 58c-3 5-4.5 8-4.5 10.5a4.5 4.5 0 0 0 9 0c0-2.5-1.5-5.5-4.5-10.5z" fill="#8fd8ff" stroke="#0b0d12" stroke-width="1.5"/>
  <path class="w-mouth" d="M40 80q2.5-4 5 0t5 0 5 0 5 0" fill="none" stroke="#0b0d12" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
};
const WOLF = (cls = "") => `<svg class="wolf ${cls}" viewBox="0 0 100 100" aria-hidden="true">
  <defs>
  <radialGradient id="eg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff6b0"/><stop offset=".55" stop-color="#ffd23f"/><stop offset="1" stop-color="#ff8a1a"/></radialGradient>
  <linearGradient id="fur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b556e"/><stop offset="1" stop-color="#262c3b"/></linearGradient>
  </defs>
  <path d="M50 19 35 23 21 38 12 58l11 1-6 11 14 2 8 16 11 9 11-9 8-16 14-2-6-11 11-1-9-20-14-15zM19 47 25 3l23 26zM81 47 75 3 52 29z" fill="none" stroke="#9fb2e6" stroke-opacity=".35" stroke-width="8" stroke-linejoin="round"/>
  <path d="M19 47 25 3l23 26zM81 47 75 3 52 29z" fill="#262c3b" stroke="#0b0d12" stroke-width="3" stroke-linejoin="round"/>
  <path d="M25 37 27 14l12 14zM75 37 73 14 61 28z" fill="#5d6782"/>
  <path d="M50 19 35 23 21 38 12 58l11 1-6 11 14 2 8 16 11 9 11-9 8-16 14-2-6-11 11-1-9-20-14-15z" fill="url(#fur)" stroke="#0b0d12" stroke-width="3" stroke-linejoin="round"/>
  <path d="M50 21 43 38 50 57 57 38z" fill="#6b7590" opacity=".9"/>
  <path d="M23 58 33 56 38 64M77 58 67 56 62 64" fill="none" stroke="#7d87a3" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M37 63 50 58 63 63 59 80 50 90 41 80z" fill="#d7dcea" stroke="#0b0d12" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M43 61.5h14l-7 7.5z" fill="#0b0d12"/>
  ${cls === "caught" ? WOLF_FACE.caught : WOLF_FACE.normal}
</svg>`;
function vWfCard() {
  const g = S.game, wf = g.wf, n = S.members.length;
  const nc = wf.night === "shinya" ? "deep" : wf.night ? "yoru" : "";
  const late = wf.phase === "reveal" && S.anim ? "late" : "";
  const lateD = `--late:${(voteFxTime([...(wf.counts || []), wf.none || 0]) + 0.2).toFixed(2)}s`;
  const words = (showMaj = true) => wf.allCit
    ? `<div class="wf-words one ${late}" style="${lateD}"><p class="c"><small>全員市民</small><b>${esc(wf.maj)}</b><span>ウルフはおらへんかった</span></p></div>`
    : `<div class="wf-words ${late}" style="${lateD}">
      <p class="w"><small>${WOLF()}ウルフ${wf.wolves.length > 1 ? `${wf.wolves.length}人` : ""}</small><b>${esc(wf.min)}</b><span class="wn">${wf.wolves.map((i) => `<span style="--mc:${colorOf(i)}"><i></i>${mName(i)}</span>`).join("")}</span></p>
      <p class="c"><small>市民</small><b>${showMaj ? esc(wf.maj) : "？？？"}</b><span>ほか${n - wf.wolves.length}人</span></p>
    </div>`;
  const wolfRow = (mood) => `<div class="wf-row n${Math.max(1, wf.wolves.length)}">${(wf.wolves.length ? wf.wolves : [-1]).map(() => WOLF(mood)).join("")}</div>`;
  const kTxt = `${wfCount(wf, n)}人${wfPeaceOk(wf, n) ? "（全員市民の回もある）" : ""}`;
  switch (wf.phase) {
    case "hand": return `<div class="odai mode-card center" id="card">
      <p class="prog">${wf.dealing ? `お題配り ${wf.dealt + 1} / ${n}` : "お題の見直し"}</p>
      ${bigWho(wf.viewer, "だけ見て")}
      <p class="hand-note">スマホを${mName(wf.viewer)}に渡して。<br>ほかの人は画面を見たらアカン</p>
    </div>`;
    case "look": return `<div class="odai ${nc} mode-card center" id="card">
      <p class="prog">${mName(wf.viewer)}のお題</p>
      ${peekBox(`<p class="ng-reveal wf-word"><b style="${wordSize(wfWord(wf.viewer), 52)}">${esc(wfWord(wf.viewer))}</b></p>`)}
      <p class="hand-note">自分が市民かウルフかはわからへん。<br>お題そのものは言うたらアカン</p>
    </div>`;
    case "talk": case "who": return `<div class="odai mode-card center" id="card">
      <p class="ng-timer ${wf.timeUp ? "" : "run"}" id="${wf.timeUp ? "" : "modeTimer"}">${wf.timeUp ? "0:00" : fmtTime(wf.endAt ? Math.max(0, wf.endAt - (clockPausedAt || Date.now())) : wf.minutes * 60000)}</p>
      <p class="ng-lead">${wf.timeUp ? "時間切れ！<br>投票へ" : "お題の話をして<br>ウルフを探せ！"}</p>
      <p class="hand-note">${n}人のうちウルフは${kTxt}。<br>自分がウルフかもしれへん</p>
    </div>`;
    case "vhand": { const v = wf.order[wf.k]; return `<div class="odai mode-card center" id="card">
      <p class="prog">投票 ${wf.k + 1} / ${n}</p>
      ${bigWho(v, "の番")}
      <p class="hand-note">スマホを${mName(v)}に渡して。<br>ほかの人は画面を見たらアカン</p>
    </div>`; }
    case "vote": { const v = wf.order[wf.k]; return `<div class="odai mode-card" id="card">
      <div class="head"><span class="who" style="--mc:${colorOf(v)}"><i></i><b>${mName(v)}</b><small>の投票</small></span></div>
      <p class="vote-q">ウルフやと思うのは？</p>
      <div class="pen-grid vote-grid ${n > 6 ? "many" : ""}">${S.members.map((_, i) => i).filter((i) => i !== v).map((i) => `<button class="pen-tile" style="--mc:${colorOf(i)}" data-act="wfPick" data-i="${i}"><span class="bar">${ini(i)}</span><span class="nm">${mName(i)}</span></button>`).join("")}${wfPeaceOk(wf, n) ? `<button class="pen-tile none" style="--mc:#81858e" data-act="wfPick" data-i="-1"><span class="bar"></span><span class="nm">ウルフはおらん</span></button>` : ""}</div>
    </div>`; }
    case "done": return `<div class="odai mode-card center" id="card">
      <p class="ng-lead">全員投票した！</p>
      <p class="hand-note">スマホをみんなが見える所に置いて</p>
    </div>`;
    case "reveal": {
      const c = wf.counts, max = Math.max(...c, wf.none || 0);
      const rows = S.members.map((_, i) => ({ i, v: c[i] }));
      if (wfPeaceOk(wf, n) || wf.none) rows.push({ i: WF_NONE, v: wf.none || 0 });
      rows.sort((a, b) => b.v - a.v);
      const lose = wfLosers();
      const res = wf.allCit ? (lose.length ? "実は全員市民！疑った人の負け" : "実は全員市民！全員見抜いた")
        : wf.caught ? `ウルフを見つけた！でも${wolfNames()}に逆転チャンス`
        : wf.top.length > 1 ? "同票で決まらず。ウルフの逃げ切り！"
        : wf.top[0] === WF_NONE ? "「おらん」が一番。ウルフの逃げ切り！"
        : `${mName(wf.top[0])}は市民。ウルフの逃げ切り！`;
      return `<div class="odai mode-card" id="card">
        <div class="head"><span class="who"><b>第${wf.round}回戦</b></span><span class="meta"><i class="tag">結果</i></span></div>
        ${vbars(rows, max, (i) => isWolf(i), false)}
        ${words(!wf.caught)}
        <p class="vote-rule ${wf.caught || (wf.allCit && !lose.length) ? "good" : "bad"}">${res}</p>
      </div>`;
    }
    case "guess": return `<div class="odai mode-card center" id="card">
      <p class="prog">逆転チャンス</p>
      <div class="wf-wolf">${wolfRow("")}<span><i style="--mc:${colorOf(wf.wolves[0])}"></i>ウルフ：${wolfNames()}</span></div>
      <p class="ng-lead">市民のお題を<br>当てろ！</p>
      <p class="hand-note">${wf.wolves.length > 1 ? `${wolfNames()}で相談して、1回だけ答える。` : `${wolfNames()}が声に出して答える。`}<br>合ってるかは市民のみんなが判定</p>
    </div>`;
    case "result": {
      const lose = wfLosers();
      if (wf.allCit) {
        const ok = !lose.length;
        return `<div class="odai mode-card center wf-res ${ok ? "cit" : "wolf"}" id="card">
          <p class="prog">第${wf.round}回戦</p>
          <div class="wf-wolf ghost">${WOLF("ghost")}<em class="wf-stamp">不在！</em><span>ウルフはおらへんかった</span></div>
          <p class="wf-win">${ok ? "全員見抜いた！" : "全員市民やった！"}</p>
          <p class="hand-note">${ok ? "全員が「ウルフはおらん」に入れた。全員セーフ" : "誰かを疑った人の負け"}</p>
          ${words(true)}
          <p class="vote-rule ${ok ? "good" : "bad"}">${ok ? "今回は罰なし" : `${lose.map(mName).join("・")}に罰`}</p>
        </div>`;
      }
      const wolfLose = wf.caught && !wf.guessed;
      const how = wolfLose ? "ウルフをつかまえた" : wf.caught ? "ウルフが市民のお題を当てた" : wf.top.length > 1 ? "同票でウルフを決められへんかった" : wf.top[0] === WF_NONE ? "「ウルフはおらん」にだまされた" : "ウルフを見抜けへんかった";
      return `<div class="odai mode-card center wf-res ${wolfLose ? "cit" : "wolf"}" id="card">
        <p class="prog">第${wf.round}回戦</p>
        <div class="wf-wolf ${wolfLose ? "caught" : "win"}">${wolfRow(wolfLose ? "caught" : "win")}<em class="wf-stamp">${wolfLose ? "御用！" : wf.caught ? "逆転！" : "逃げ切り！"}</em><span>ウルフは${wolfNames()}</span></div>
        <p class="wf-win">${wolfLose ? "市民の勝ち！" : wf.caught ? "ウルフの逆転勝ち！" : "ウルフの勝ち！"}</p>
        <p class="hand-note">${how}</p>
        ${words(true)}
        <p class="vote-rule bad">${wolfLose ? `ウルフの${wolfNames()}に罰` : `市民の${lose.length}人全員に罰`}</p>
      </div>`;
    }
    case "group": { const r = wf.res; if (S.anim) S.gIntro = true; return `<div class="odai ${r.lucky ? "lucky" : "batsu"} mode-card center ${S.anim ? "drum" : ""}" id="card">
      ${S.anim ? gachaMachine(r.lucky) : ""}
      <p class="prog">市民全員の罰</p>
      <div class="skull-wrap sm">${r.lucky ? `${ANGEL}<b>${r.practice ? "練習！全員セーフ" : "天使！全員セーフ"}</b>` : `${SKULL}<b>罰ゲーム</b>`}</div>
      <p class="rule-pen">${r.html}</p>
      <p class="hand-note">${wfLosers().map(mName).join("・")}</p>
    </div>`; }
    case "batsu": return vCard();
  }
  return "";
}
function vWfControls() {
  const g = S.game, wf = g.wf, n = S.members.length;
  const nextIdx = wf.order[wf.dealt + 1];
  switch (wf.phase) {
    case "hand": return `<button class="big" data-act="wfSee">${mName(wf.viewer)}が見る</button>${wf.dealing ? "" : `<button class="ghost" data-act="wfBack">やっぱやめる</button>`}`;
    case "look": return `<button class="big" data-act="wfNext">${!wf.dealing ? "覚えた、隠す" : wf.dealt + 1 < n ? `覚えた、${mName(nextIdx)}に渡す` : "覚えた、話し合いスタート"}</button>`;
    case "talk": return `<button class="big" data-act="wfVote">${wf.timeUp ? "投票へ" : "話し終わった、投票へ"}</button><div class="sub-acts"><button data-act="wfPeek">お題を見直す</button></div>`;
    case "who": return `${vChipsSimple("誰がお題を見直す？", "wfWho", S.members.map((_, i) => i))}<button class="ghost" data-act="wfBack">やめる</button>`;
    case "vhand": return `<button class="big" data-act="wfVHand">${mName(wf.order[wf.k])}です。投票する</button>`;
    case "vote": return `<p class="hint">押したらすぐ次の人へ。誰に入れたかは出えへん</p>`;
    case "done": return `<button class="big" data-act="wfReveal">結果発表</button>`;
    case "reveal": return wf.caught ? `<button class="big" data-act="wfGuess">逆転チャンスへ</button>` : `<button class="big ${wfLosers().length ? "has-pen" : ""}" data-act="wfResult">${wf.allCit ? "結果を見る" : "罰を決める"}</button>`;
    case "guess": return `<div class="verdict"><button class="vd ng" data-act="wfMiss"><b>ハズレ</b><small>ウルフに罰</small></button><button class="vd ok" data-act="wfHit"><b>当たり！</b><small>市民に罰</small></button></div>`;
    case "result": return wfLosers().length ? `<button class="big has-pen" data-act="wfGacha">罰ガチャ</button>` : `<button class="big" data-act="wfDone">次の回戦</button>`;
    case "group": return `${vAccept("wfDone", `次の回戦`, wf.res.lucky)}`;
    case "batsu": return `${vAccept("wfDone", `次の回戦`, g.gacha.every((x) => x.lucky))}`;
  }
  return "";
}
function vWolf() {
  const wf = S.game.wf;
  if (wf.phase === "intro") {
    const n = S.members.length, mx = wfMax(n);
    // 設定は1行ずつ：左に見出し、右に小さいボタン
    const sel = (h, act, opts) => `<div class="wf-set"><span>${h}</span><div class="seg">${opts.map(([v, l, on, dis]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${on}" ${dis ? "disabled" : ""}>${l}</button>`).join("")}</div></div>`;
    // 設定は「おまかせ」ひとつに畳む。変えたい人だけ開く
    const sum = `おまかせ：話し合い${wf.minutes}分・ウルフ${Math.min(wfCount(wf, n), mx)}人${n >= 4 && wf.peace ? "・全員市民の回もたまにある" : ""}`;
    return vIntroStage("wolf", { extra: `${lvBox("", true)}<div class="wf-sets"><p class="wf-sum">${esc(sum)}</p>${wf.setOpen ? `
      ${sel("話し合い", "wfMin", WF_MIN.map((m) => [m, `${m}分`, wf.minutes === m]))}
      ${sel("ウルフ", "wfN", [[0, `おまかせ(${Math.min(wfAuto(n), mx)})`, !wf.count], ...[1, 2, 3].filter((k) => k <= mx).map((k) => [k, `${k}人`, wf.count === k])])}
      ${n >= 4 ? sel("全員市民の回", "wfPeace", [[1, "たまに", wf.peace], [0, "なし", !wf.peace]]) : ""}` : `<button class="text-btn" data-act="wfOpen">細かく変える</button>`}</div>`, btn: "お題を配る", act: "wfBegin" });
  }
  return `<div id="stage" class="${S.flip ? "flipped" : ""}">
    ${vBar()}
    <div class="deck">${vWfCard()}</div>
    ${vWfControls()}
  </div>`;
}

// 1回戦が終わった時：もう1回戦か、ここで結果発表か（罰ガチャのあとは「受け入れて」）
function roundEnd(nextAct, batsu = false) {
  if (batsu && S.game.pick) return `<p class="hint">選んだ方が罰になる</p>`;
  const g = S.game, lucky = batsu && g.gacha.every((x) => x.lucky), unit = g.mode === "king" ? "回" : "回戦";
  const label = `${batsu ? `<small>${lucky ? "ラッキー！" : "受け入れて"}</small>` : ""}もう1${unit}`;
  // 案43 罰ガチャの中身が出るまでは押せへん
  const wait = batsu && S.anim && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (wait) { clearTimeout(S.accT); S.accT = setTimeout(() => document.querySelectorAll("[data-wait]").forEach((b) => { b.disabled = false; b.removeAttribute("data-wait"); b.classList.remove("wait-btn"); b.innerHTML = b.dataset.label; b.classList.add("ready-pop"); }), GACHA_T * 1000 + Math.max(0, (g.gacha?.length || 1) - 1) * 350 + 500); }
  return `<div class="row2 round-end"><button class="ghost" data-act="end">${ICON.flag}<span>結果発表へ</span></button><button class="big ${wait ? "wait-btn" : ""}" data-act="${nextAct}" ${wait ? `disabled data-wait data-label="${esc(label)}"` : ""}>${wait ? `${WAIT_DOTS}罰が出るまで待ってな` : label}</button></div>`;
}

// ---------- ため：結果の前にドラムロール（タップで飛ばせる） ----------
// hold("結果は…", 1800, () => { 次の画面にする }) で、その間「結果は…」を出してドラムロール
function hold(text, ms, then, opt = {}) {
  clearTimeout(S.holdT);
  S.hold = { text, then, sc: S.screen, ms, sub: opt.sub || "", quiet: !!opt.quiet };
  if (S.hold.quiet) play("flip");
  else if (S.sound) try { SFX.drumroll(Math.max(0.4, ms / 1000 - 0.35)); } catch {}
  S.holdT = setTimeout(holdDone, ms);
  render(true);
}
function holdDone() {
  const h = S.hold; if (!h) return;
  clearTimeout(S.holdT); S.hold = null;
  if (S.screen !== h.sc) return;
  h.then(); render(true);
}
const vHold = () => stageWrap(`<div class="odai mode-card center hold-card" id="card" data-act="holdSkip" style="--hold:${(S.hold.ms / 1000).toFixed(2)}s"><p class="hold-t">${esc(S.hold.text)}</p>${S.hold.sub ? `<p class="hold-sub">${esc(S.hold.sub)}</p>` : `<p class="hold-dots" aria-hidden="true"><i></i><i></i><i></i></p>`}<i class="hold-bar" aria-hidden="true"></i><p class="hand-note">タップで飛ばす</p></div>`, S.hold.quiet ? "" : `<p class="hint">ドゥルルルル…</p>`);
// 1人ずつ出す演出：順位表の行に rv-item と --d（何秒後に出るか）。最後の人（罰の人）が出た瞬間に画面が赤く光る
const RV_STEP = 0.55, RV_START = 0.25;
const rvD = (k) => (RV_START + k * RV_STEP).toFixed(2);
// 札につける：data-rv=全部出るまでの秒数、data-rv-lose=罰の人が出る秒数
const rvCard = (count) => `data-act="rvSkip" data-rv="${(RV_START + count * RV_STEP + 0.15).toFixed(2)}"`;
const rvLate = (count) => `rv-late" style="--d:${(RV_START + count * RV_STEP).toFixed(2)}s`;

// ---------- ピタッとストップ（画面） ----------
const SP_RATE_TXT = { 0.5: "ゆっくり進む", 1.5: "ちょっと速く進む", 2: "倍の速さで進む", 3: "3倍の速さで進む" };
const spRateBox = (sp) => `<p class="sp-rate-box ${sp.rate > 1 ? "fast" : "slow"}"><small>今回の速さ</small><b>×${sp.rate}</b><span>${SP_RATE_TXT[sp.rate] || ""}（最後までこの速さ）</span></p>`;
const spGoal = (sp) => sp.dir === "down" ? "0" : `${sp.target}.00`;
const spDiffText = (r) => r.exact ? "ピッタリ！" : r.over ? `${Math.abs(r.diff).toFixed(2)}秒オーバー` : `あと${r.diff.toFixed(2)}秒`;
function spBoard(hi, rv = false) {
  const sp = S.game.sp;
  const rows = S.members.map((_, i) => i).filter((i) => sp.res[i]).sort((a, b) => {
    const A = sp.res[a], B = sp.res[b];
    if (A.over !== B.over) return A.over ? 1 : -1;
    return Math.abs(A.diff) - Math.abs(B.diff);
  });
  const lose = sp.phase === "rank" || sp.phase === "batsu" ? sp.losers : [];
  return `<ol class="sk-board sp-board">${rows.map((i, r) => { const x = sp.res[i]; return `<li class="${rv ? "rv-item" : ""} ${lose.includes(i) ? "lose" : ""} ${i === hi ? "me" : ""} ${x.exact ? "exact" : ""}" style="--mc:${colorOf(i)}${rv ? `;--d:${rvD(r)}s` : ""}">
      <span class="sk-rk">${x.over ? "×" : r + 1}</span><span class="sk-nm">${esc(S.members[i].name)}</span><span class="sp-v">${spNum(sp, x.v)}</span><b>${spDiffText(x)}</b>
    </li>`; }).join("")}${S.members.map((_, i) => i).filter((i) => !sp.res[i]).map((i) => `<li class="wait" style="--mc:${colorOf(i)}"><span class="sk-rk">-</span><span class="sk-nm">${esc(S.members[i].name)}</span><span class="sp-v"></span><b>?</b></li>`).join("")}</ol>`;
}
function vStopCard() {
  const g = S.game, sp = g.sp, n = S.members.length;
  switch (sp.phase) {
    case "hand": return `<div class="odai mode-card center board-card sp-hand" id="card">
      <p class="prog">第${sp.round}回戦・${sp.k + 1}/${n}人目</p>
      ${bigWho(sp.who, "の番")}
      <p class="sp-goal">${sp.dir === "down" ? `${sp.target}.00 から減っていく` : sp.dir === "blind" ? `${SP_PEEK[S.level] ? `数字が見えるのは最初の${SP_PEEK[S.level]}秒だけ` : "数字は最初から見えへん"}。頭の中で数えて` : "0.00 から増えていく"}<br><b>${spGoal(sp)}</b>ちょうどで止めろ</p>
      ${sp.rate !== 1 ? spRateBox(sp) : ""}
      <p class="hand-note">${S.level === "jigoku" ? "数字が消えたり邪魔が入ったりする。" : ""}行き過ぎたらオーバーでアウト</p>
    </div>`;
    case "count": return `<div class="odai mode-card center" id="card">
      <p class="prog">${mName(sp.who)}、準備して…</p>
      <p class="tl-count">${sp.n}</p>
      <p class="hand-note"><b>${spGoal(sp)}</b>で止める${sp.rate !== 1 ? `・速さは<b>×${sp.rate}</b>` : ""}<br>下のボタンに指を置いて待って</p>
    </div>`;
    case "play": return `<div class="odai mode-card center sp-play" id="card">
      <p class="prog">${mName(sp.who)}・<b>${spGoal(sp)}</b>で止めろ</p>
      <div class="sp-box ${sp.dir === "blind" && !SP_PEEK[S.level] ? "hide" : ""}" id="spBox"><p class="sp-num" id="spNum">${sp.dir === "blind" && !SP_PEEK[S.level] ? "??.??" : spNum(sp, spShown(sp, 0))}</p></div>
      ${sp.rate !== 1 ? `<p class="sp-rate" id="spRate">速さ ×${sp.rate}</p>` : ""}
      <p class="hand-note">${sp.dir === "down" ? "0を過ぎたらオーバー" : `${sp.target}秒を過ぎたらオーバー`}</p>
    </div>`;
    case "check": { const r = sp.res[sp.who]; return `<div class="odai mode-card center" id="card">
      <p class="prog">${mName(sp.who)}が止めた秒数は…</p>
      <p class="sp-num sp-res sp-check">${spNum(sp, r.v)}</p>
      <p class="hand-note">目標は <b>${spGoal(sp)}</b></p>
    </div>`; }
    case "done": { const r = sp.res[sp.who]; return `<div class="odai mode-card center board-card ${n >= 7 ? "dense" : ""} ${r.over ? "batsu" : ""}" id="card">
      <p class="prog">${mName(sp.who)}の記録</p>
      <p class="sp-num sp-res ${r.over ? "over" : r.exact ? "exact" : ""}">${spNum(sp, r.v)}</p>
      <p class="tl-big ${r.over ? "q-ng" : "q-ok"} sp-verdict">${spDiffText(r)}</p>
      ${spBoard(sp.who)}
    </div>`; }
    case "rank": return `<div class="odai batsu mode-card center board-card ${n >= 7 ? "dense" : ""}" id="card" ${rvCard(n)}>
      <p class="prog">第${sp.round}回戦の結果</p>
      ${spBoard(-1, true)}
      <p class="ng-lead ${rvLate(n)}">${sp.losers.length ? `${sp.losers.map(mName).join("・")}が${sp.losers.some((i) => sp.res[i].over) ? "オーバー" : "一番遠い"}${sp.exactAny ? "（ピッタリが出たので罰2倍）" : ""}` : "全員ピッタリ！罰なし"}</p>
    </div>`;
    case "batsu": return vCard();
  }
  return "";
}
function vStopControls() {
  const g = S.game, sp = g.sp;
  switch (sp.phase) {
    case "hand": return `<button class="big" data-act="spReady">スタート</button>`;
    case "count": return waitBar("まだやで");
    case "play": return `<button class="big sp-stop" data-tap="stop">ストップ！</button>`;
    case "check": return `<button class="big" data-act="spReveal">結果を見る</button>`;
    case "done": return `<button class="big" data-act="spNext">次は${mName(spWho({ k: sp.k + 1, round: sp.round }))}</button>`;
    case "rank": return sp.losers.length ? `<button class="big has-pen" data-act="spGacha">${penWho(sp.losers, "罰ガチャ")}</button>` : roundEnd("spAgain");
    case "batsu": return roundEnd("spAccept", true);
  }
  return "";
}
function vStop() {
  const sp = S.game.sp;
  if (sp.phase === "intro") {
    const lv = S.level === "yurume" ? "ふつうの速さ" : S.level === "futsu" ? "番ごとに速さが×0.5・×1.5・×2のどれか" : "番ごとに速さが変わる（×0.5〜×3）＋数字が消える＋邪魔が入る";
    return vIntroStage("stop", { extra: `${lvBox(lv, false)}<div class="sp-dir" role="group" aria-label="モード">
        <button data-act="spDir" data-v="down" aria-pressed="${sp.dir === "down"}"><b>減る</b><small>0.00で止める</small></button>
        <button data-act="spDir" data-v="up" aria-pressed="${sp.dir === "up"}"><b>増える</b><small>目標の秒数で<span style="white-space:nowrap">止める</span></small></button>
        <button data-act="spDir" data-v="blind" aria-pressed="${sp.dir === "blind"}"><b>体内時計</b><small>数字が見えへん</small></button>
      </div>`, btn: "スタート", act: "spStart" });
  }
  return `<div id="stage" class="${S.flip ? "flipped" : ""}">
    ${vBar()}
    <div class="deck">${vStopCard()}</div>
    ${vStopControls()}
  </div>`;
}

// ---------- 新しい5つ（ロシアンタップ・爆弾パス・ハイ&ロー・反射神経バトル・声デカ選手権） ----------
// 罰ガチャまでの共通の流れ：losers に罰ガチャ → 受け入れたら「もう1回戦／結果発表へ」
function startGacha(losers, n, reason, st, winner = -1) {
  const g = S.game;
  g.add = new Map(losers.map((t) => [t, n])); g.addReason = reason;
  makeGacha(losers, n, winner);
  g.doer = -1; g.phase = "batsu"; st.phase = "batsu";
}
const stageWrap = (card, controls) => `<div id="stage" class="${S.flip ? "flipped" : ""}">${vBar()}<div class="deck">${card}</div>${controls}</div>`;
// 3・2・1のカウント中の画面（count3 とセット。どのモードも同じ見た目）
const countCard = (n, prog, note = "", cls = "") => `<div class="odai mode-card center ${cls}" id="card"><p class="prog">${prog}</p><p class="tl-count">${n}</p>${note ? `<p class="hand-note">${note}</p>` : ""}</div>`;
// 案22 「待ってる時」の下の段は全部この形：点線の箱＋左に点3つ（押せるボタンと見分けがつく）
const WAIT_DOTS = `<i class="wd" aria-hidden="true"><b></b><b></b><b></b></i>`;
const waitBar = (t, sub = "") => `<div class="wait-bar" role="status">${WAIT_DOTS}<span>${esc(t)}</span>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
const countStage = (n, prog, note, hint = "まだやで…", cls = "") => stageWrap(countCard(n, prog, note, cls), waitBar(hint.replace(/…$/, "")));
// 順位表（反射神経・声デカ）：rows = [{i, v(表示), bad, sub}]
function rankList(rows, hi = -1, rv = false) {
  return `<ol class="sk-board sp-board">${rows.map((r, k) => `<li class="${rv ? "rv-item" : ""} ${r.bad ? "lose" : ""} ${r.i === hi ? "me" : ""} ${r.wait ? "wait" : ""}" style="--mc:${colorOf(r.i)}${rv ? `;--d:${rvD(k)}s` : ""}"><span class="sk-rk">${r.wait ? "-" : r.rk ?? k + 1}</span><span class="sk-nm">${esc(S.members[r.i].name)}</span><span class="sp-v">${r.sub || ""}</span><b>${r.v}</b></li>`).join("")}</ol>`;
}

// ロシアンタップ
function vRtap() {
  const g = S.game, rt = g.rt;
  if (rt.phase === "intro") return vIntroStage("rtap", { extra: lvBox(`パネル${RT_TILES[S.level]}枚の中に爆弾が1つ${S.gamble ? "。1人1回だけパスできる" : ""}`, false), btn: "スタート", act: "rtStart" });
  if (rt.phase === "batsu") return stageWrap(vCard(), roundEnd("rtAccept", true));
  const boom = rt.phase === "boom", cols = rt.tiles <= 12 ? 3 : 4, rows = Math.ceil(rt.tiles / cols);
  // 案50 パネルは札の真ん中に大きく（札の高さに収まる一番大きい幅）
  const card = `<div class="odai mode-card center rt-card ${boom ? "batsu" : ""}" id="card">
    <p class="prog">第${rt.round}回戦・残り${rt.tiles - rt.open.length}枚</p>
    <p class="rt-who">${boom ? `${mName(rt.loser)}がドカン！` : `${mName(rt.who)}の番。1枚めくって`}</p>
    <div class="rt-grid" style="grid-template-columns:repeat(${cols},1fr);--cr:${(cols / rows).toFixed(3)}">${Array.from({ length: rt.tiles }, (_, t) => {
      const open = rt.open.includes(t), bomb = t === rt.bomb && (open || boom);
      return `<button class="rt-tile ${open ? "open" : ""} ${bomb ? "bomb" : ""}" data-act="rtTap" data-i="${t}" ${open || boom ? "disabled" : ""} aria-label="${open ? "めくった" : "パネル"}">${bomb ? ICON.bomb : open ? ICON.cup : "?"}</button>`;
    }).join("")}</div>
  </div>`;
  const passNote = rt.gamble && !boom ? (rt.recv === rt.who ? `${mName(rt.passedBy >= 0 ? rt.passedBy : (rt.who + S.members.length - 1) % S.members.length)}からパスされた。この番はパスで返せへん` : rtCanPass() ? "パスは1人1回。使いどころを考えて" : "") : "";
  const controls = boom ? `<button class="big has-pen" data-act="rtGacha">${mName(rt.loser)}に罰ガチャ</button>` : `${rtCanPass() ? `<button class="rt-pass" data-act="rtPass">1回だけパスして${mName((rt.who + 1) % S.members.length)}へ</button>` : ""}<p class="hint">${passNote || "1枚だけ爆弾。めくった人が罰"}</p>`;
  return stageWrap(card, controls);
}

// 山手線ゲーム
function vYama() {
  const g = S.game, ya = g.ya;
  if (ya.phase === "intro") return vIntroStage("yama", { extra: lvBox("上げるほどお題が難しくなる。手拍子はみんなでやる", false), btn: "スタート", act: "yaStart" });
  if (ya.phase === "batsu") return stageWrap(vCard(), roundEnd("yaAccept", true));
  const topic = `<div class="ya-topic"><small>お題</small><b>${esc(ya.topic)}</b></div>`;
  if (ya.phase === "ready") {
    const card = `<div class="odai mode-card center" id="card"><p class="prog">第${ya.round}回戦・準備</p>${topic}
      <button class="ya-swap" data-act="yaSwap">${ICON.flip}お題を変える</button>
      <p class="hand-note">${mName(ya.start)}から時計回り。<br>準備できたら押して、<b>「パン・パン」は自分らで</b></p></div>`;
    return stageWrap(card, `<button class="big" data-act="yaGo">準備OK、はじめ！</button>`);
  }
  if (ya.phase === "who") {
    const card = `<div class="odai mode-card center batsu" id="card"><p class="prog">第${ya.round}回戦</p>${topic}<p class="ng-lead">誰が詰まった？</p>
      <div class="vc-pick big2">${S.members.map((m, i) => `<button class="vc-name ${i === ya.loser ? "sel" : ""}" style="--mc:${colorOf(i)}" data-act="yaPick" data-i="${i}">${esc(m.name)}</button>`).join("")}</div></div>`;
    return stageWrap(card, `<button class="big has-pen" data-act="yaGacha">${mName(ya.loser)}に罰ガチャ</button>`);
  }
  const card = `<div class="odai mode-card center" id="card"><p class="prog">第${ya.round}回戦</p>${topic}
    <p class="ya-who"><b style="--mc:${colorOf(ya.start)}">${mName(ya.start)}</b><small>から時計回り</small></p>
    <p class="hand-note">詰まった・かぶった・リズムに遅れた人が出たら押す</p></div>`;
  return stageWrap(card, `<button class="big has-pen ya-stuck" data-act="yaStuck">詰まった！</button>`);
}

// たけのこニョッキ
function vNyok() {
  const g = S.game, ny = g.ny;
  if (ny.phase === "intro") return vIntroStage("nyok", { extra: `<p class="ng-lv">0.6秒以内に押したら「かぶり」。${S.members.length > NY_MAX ? `${NY_MAX}人ずつ遊ぶ（毎回入れ替え）` : "全員で遊ぶ"}</p>`, btn: "スタート", act: "nyStart" });
  if (ny.phase === "batsu") return stageWrap(vCard(), roundEnd("nyAccept", true));
  const zones = (live) => {
    const m = ny.heat.length, cols = m <= 2 ? 1 : 2, rows = Math.ceil(m / cols);
    return `<div class="rf-zones" style="grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr)">${ny.heat.map((i, k) => {
      const t = ny.taps.find((x) => x.i === i), out = ny.losers.includes(i), top = k < cols && rows > 1;
      return `<div class="rf-zone ${top ? "top" : ""} ${out ? "fly" : t ? "hit" : ""}" ${live ? `data-ny="${i}"` : ""} style="--mc:${colorOf(i)}"><span><b>${esc(S.members[i].name)}</b><i class="rf-zv">${out ? "アウト" : t ? `${t.no}ニョッキ` : ""}</i></span></div>`;
    }).join("")}</div>`;
  };
  if (ny.phase === "hand") {
    const card = `<div class="odai mode-card center board-card" id="card"><p class="prog">第${ny.round}回戦</p>${tableArt(S.members.length)}${zones(false)}<p class="hand-note">スマホを真ん中に置いて、<b>自分に近い角に指を置いて待つ。</b><br>「1ニョッキ！」と言いながら押す</p></div>`;
    return stageWrap(card, `<button class="big" data-act="nyGo">準備OK</button>`);
  }
  if (ny.phase === "play") {
    const card = `<div class="odai mode-card center rf-play rf-multi" id="card"><div class="rf-box multi go" id="nyBox">${zones(true)}<b class="rf-label" id="nyCount">${ny.taps.length ? `${ny.taps.length}ニョッキ！` : "ニョッキ！"}</b></div></div>`;
    return stageWrap(card, `<p class="hint">言いながら自分のエリアを押す。かぶったらアウト</p>`);
  }
  const card = `<div class="odai mode-card center board-card batsu" id="card"><p class="prog">第${ny.round}回戦</p><p class="sp-num sp-res over rf-fly">${ny.why}</p>${zones(false)}<p class="ng-lead">${ny.losers.map(mName).join("・")}がアウト</p></div>`;
  return stageWrap(card, `<button class="big has-pen" data-act="nyGacha">${penWho(ny.losers, "罰ガチャ")}</button>`);
}

// 爆弾パス
function vBpass() {
  const g = S.game, bp = g.bp;
  if (bp.phase === "intro") return vIntroStage("bpass", { extra: `${lvBox(`爆発まで${BP_SEC[S.level][0]}〜${BP_SEC[S.level][1]}秒のどこか`, false)}<div class="sk-safe" role="note"><b>${ICON.warn}スマホは手渡しで</b><span>投げたらアカン。落とさんように両手で渡す</span></div>`, btn: "スタート", act: "bpStart" });
  if (bp.phase === "batsu") return stageWrap(vCard(), roundEnd("bpAccept", true));
  if (bp.phase === "count") return countStage(bp.n, `${mName(bp.holder)}から、構えて…`, "0になったらお題が出る");
  let card, controls;
  if (bp.phase === "ready") {
    card = `<div class="odai mode-card center board-card bp-card" id="card"><p class="prog">第${bp.round}回戦</p><p class="bp-topic-l"><span>お題</span></p><p class="bp-topic bp-hidden">？？？</p><p class="hand-note">1つ言えたら「パス」で${mName((bp.holder + 1) % S.members.length)}へ。<br>お題はスタートで出る。だんだん難しくなる</p>${bigWho(bp.holder, "から")}</div>`;
    controls = `<button class="big" data-act="bpGo">3・2・1でスタート</button>`;
  } else if (bp.phase === "play") {
    card = `<div class="odai mode-card center board-card bp-card bp-play" id="card"><p class="bp-topic-l"><span>お題</span><span class="bp-tier ${bp.tier}">${BP_TIER_LABEL[bp.tier] || ""}</span></p><p class="bp-topic">${esc(bp.topic)}</p><div class="bp-bomb" aria-hidden="true">${BOMB_ART}</div>${bigWho(bp.holder, "が持ってる")}<p class="hand-note">${bp.passes}回パス</p></div>`;
    controls = `<button class="big bp-pass" data-act="bpPass">言えた！${mName((bp.holder + 1) % S.members.length)}にパス</button>`;
  } else {
    card = `<div class="odai batsu mode-card center bp-burnt ${S.anim ? "bp-blast" : ""}" id="card"><div class="bp-scorch" aria-hidden="true"></div><p class="tl-big q-ng bp-boom-t">ドカーン！</p>${bigWho(bp.loser, "が持ってた")}<p class="hand-note">${bp.passes}回パスで爆発</p></div>`;
    controls = `<button class="big has-pen" data-act="bpGacha">${mName(bp.loser)}に罰ガチャ</button>`;
  }
  return stageWrap(card, controls);
}

// ハイ&ロー
const HL_SUITS = ["♠", "♥", "♦", "♣"];
const hlCard = (v, s, cls = "") => `<div class="hl-card ${s === 1 || s === 2 ? "red" : ""} ${cls}"><span>${hlFace(v)}</span><i>${HL_SUITS[s]}</i></div>`;
function vHilo() {
  const g = S.game, hl = g.hl;
  if (hl.phase === "intro") return vIntroStage("hilo", { extra: lvBox(S.gamble ? (S.level === "jigoku" ? "同じ数字もアウト。当たったら続けるか降りるか選べる。2連続のあとに外したら罰2倍" : S.level === "futsu" ? "当たったら続けるか降りるか選べる。3連続のあとに外したら罰2倍" : "当たったら続けるか降りるか選べる。同じ数字はセーフ") : S.level === "jigoku" ? "同じ数字もアウト。3連続のあとに外したら罰2倍" : S.level === "futsu" ? "5連続のあとに外したら罰2倍" : "同じ数字はセーフ", false), btn: "スタート", act: "hlStart" });
  if (hl.phase === "batsu") return stageWrap(vCard(), roundEnd("hlAccept", true));
  let card, controls;
  if (hl.phase === "guess") {
    card = `<div class="odai mode-card center board-card hl-cardwrap" id="card"><p class="prog">第${hl.round}回戦・${hl.streak}連続中</p>${bigWho(hl.who, "の番")}${hl.gamble ? `<div class="hl-dots" aria-label="${hl.streak}連続">${Array.from({ length: 5 }, (_, k) => `<i class="${k < hl.streak ? "on" : ""}"></i>`).join("")}</div>` : ""}<div class="hl-row">${hlCard(hl.cur, hl.suit)}<div class="hl-card back">?</div></div><p class="hand-note">次のカードは<b>${hlFace(hl.cur)}</b>より大きい？小さい？${S.level === "jigoku" ? "（同じ数字はアウト）" : "（同じ数字はセーフ）"}</p>${hl.gamble ? `<p class="hl-pts">${hl.bankWho >= 0 && hl.bank ? `<b>${mName(hl.bankWho)}</b>が降りて${hl.bank}点ゲット。` : ""}貯めた点：${S.members.map((m, i) => `${esc(m.name)} ${hl.pts[i]}`).join("・")}</p>` : ""}</div>`;
    // 案53 ロー＝青で↓、ハイ＝赤で↑。下に「2より小さい／大きい」（数字は今のカード）
    const f = hlFace(hl.cur);
    controls = `<div class="row2"><button class="big hl-btn lo" data-act="hlGuess" data-v="down" aria-label="ロー、${f}より小さい">${ICON.down}<span>ロー</span><small><span class="nw">${f}より</span><span class="nw">小さい</span></small></button><button class="big hl-btn hi" data-act="hlGuess" data-v="up" aria-label="ハイ、${f}より大きい">${ICON.up}<span>ハイ</span><small><span class="nw">${f}より</span><span class="nw">大きい</span></small></button></div>`;
  } else {
    card = `<div class="odai mode-card center ${hl.ok ? "" : "batsu"}" id="card"><p class="prog">${mName(hl.who)}は「${hl.up ? "ハイ" : "ロー"}」</p><div class="hl-row">${hlCard(hl.cur, hl.suit, "dim")}${hlCard(hl.next, hl.nsuit, "flip")}</div><p class="tl-big sp-verdict ${hl.ok ? "q-ok" : "q-ng"}">${hl.ok ? (hl.same ? "同じでセーフ" : "当たり！") : hl.same ? "同じでアウト" : "ハズレ！"}</p><p class="hand-note">${hl.ok ? `${hl.streak}連続` : `${hl.streak}連続で止まった${hl.x > 1 ? "（罰2倍）" : hl.gamble && hl.streak ? `（貯めた${hl.streak}点はゼロ）` : ""}`}</p></div>`;
    controls = hl.ok && hl.gamble ? `<button class="big" data-act="hlCont">続ける（もう1枚）</button><button class="hl-stop" data-act="hlStop">降りる（ここまでの${hl.streak}点をもらう）<small>外したら点はゼロ＋罰。${HL_X2G[S.level] < 99 ? `${HL_X2G[S.level]}連続のあとは罰2倍` : "ゆるめは罰2倍なし"}</small></button>` : hl.ok ? `<button class="big" data-act="hlNext">次は${mName((hl.who + 1) % S.members.length)}</button>` : `<button class="big has-pen" data-act="hlGacha">${mName(hl.loser)}に罰ガチャ</button>`;
  }
  return stageWrap(card, controls);
}

// 目隠し当て
function vBlind() {
  const g = S.game, bl = g.bl;
  if (bl.phase === "intro") return vIntroStage("blind", { extra: lvBox("", false), btn: "スタート", act: "blStart" });
  if (bl.phase === "batsu") return stageWrap(vCard(), roundEnd("blAccept", true));
  let card, controls;
  if (bl.phase === "close") {
    card = `<div class="odai mode-card center deep" id="card"><p class="prog">第${bl.k + 1}回戦</p>${bigWho(bl.who, "の番")}<p class="ng-lead">目をつぶって</p><p class="hand-note">${mName(bl.who)}は目をつぶって、手を前に出して座る。<br>スマホはほかの人だけで見てな</p></div>`;
    controls = `<button class="big" data-act="blClosed">${mName(bl.who)}が目をつぶった</button>`;
  } else if (bl.phase === "secret") {
    card = `<div class="odai mode-card center deep" id="card"><p class="prog">${mName(bl.who)}は見たらアカン</p><p class="bl-l">触る人</p>${bigWho(bl.toucher)}<p class="bl-l">やること</p><p class="bl-touch">${esc(bl.touch)}</p><p class="hand-note">${BL_SEC}秒間、そっと。声・笑い声でバレんように<br>ほかの人もシーッ</p></div>`;
    controls = `<button class="big" data-act="blTouch">3・2・1で触り始める（${BL_SEC}秒）</button>`;
  } else if (bl.phase === "count") {
    card = countCard(bl.n, `${mName(bl.toucher)}、そーっと構えて…`, `0になったら${BL_SEC}秒間「${esc(bl.touch)}」`, "deep");
    controls = waitBar("シーッ…");
  } else if (bl.phase === "touch") {
    card = `<div class="odai mode-card center deep" id="card"><p class="prog">${mName(bl.toucher)}が「${esc(bl.touch)}」</p><p class="tl-count" id="modeTimer">${timerSec(BL_SEC)}</p><p class="hand-note">${mName(bl.who)}はまだ目をつぶったまま。<br>ブザーが鳴ったら目を開けて</p></div>`;
    controls = waitBar("シーッ…");
  } else if (bl.phase === "guess") {
    const c = nightPool().filter((i) => i !== bl.who);
    card = `<div class="odai mode-card center board-card deep" id="card"><p class="prog">${mName(bl.who)}、目を開けて</p><p class="ng-lead">誰に触られた？</p><div class="pen-grid bl-grid">${c.map((i) => `<button class="pen-tile" style="--mc:${colorOf(i)}" data-act="blGuess" data-i="${i}"><span class="bar">${ini(i)}</span><span class="nm">${mName(i)}</span></button>`).join("")}</div></div>`;
    controls = `<p class="hint">当てたら${"触った人"}、外したら${mName(bl.who)}が罰</p>`;
  } else {
    card = `<div class="odai mode-card center ${bl.ok ? "lucky" : "batsu"}" id="card"><p class="prog">正解は…</p>${bigWho(bl.toucher, `が「${esc(bl.touch)}」`)}<p class="tl-big sp-verdict ${bl.ok ? "q-ok" : "q-ng"}">${bl.ok ? "当たり！" : "ハズレ！"}</p><p class="hand-note">${bl.ok ? `バレたので${mName(bl.toucher)}が罰` : `${mName(bl.guess)}やと思った${mName(bl.who)}が罰`}</p></div>`;
    controls = `<button class="big has-pen" data-act="blGacha">${mName(bl.loser)}に罰ガチャ</button>`;
  }
  return stageWrap(card, controls);
}
// 王様ゲーム
function vKing() {
  const g = S.game, kg = g.kg, n = S.members.length;
  if (kg.phase === "intro") return vIntroStage("king", { extra: lvBox(S.night ? `${S.night === "shinya" ? "深夜" : "夜"}の命令も出る` : "", false), btn: "番号を配る", act: "kgStart" });
  if (kg.phase === "batsu") return stageWrap(vCard(), roundEnd("kgAccept", true));
  let card, controls;
  if (kg.phase === "deal") {
    const i = kg.k;
    card = `<div class="odai mode-card center" id="card"><p class="prog">番号を配る・${i + 1}/${n}人目</p>${bigWho(i, "だけ見て")}${peekBox(i === kg.king ? `<p class="kg-big king">王様</p><p class="hand-note">「王様だーれだ！」で名乗り出て</p>` : `<p class="kg-big">${kg.num[i]}<small>番</small></p>`)}<p class="hand-note">自分の番号を見て、覚えたら次の人へ</p></div>`;
    controls = `<button class="big" data-act="kgNext">${i + 1 < n ? `覚えた、${mName(i + 1)}に渡す` : "覚えた、王様だーれだ！"}</button>`;
  } else if (kg.phase === "call") {
    card = `<div class="odai mode-card center" id="card"><p class="kg-call">せーの<br>王様だーれだ！</p><p class="hand-note">みんなで言ってから、王様が名乗り出る</p></div>`;
    controls = `<button class="big" data-act="kgReveal">王様を見る</button>`;
  } else if (kg.phase === "order") {
    card = `<div class="odai mode-card center kg-card" id="card"><p class="prog">第${kg.round}回</p><p class="kg-king">${CROWN}<b>${mName(kg.king)}</b>が王様！</p>${kg.cmd ? `<p class="bl-l">おすすめの命令</p><p class="kg-cmd">${kgText(kg.cmd)}</p>` : `<p class="kg-cmd">王様が自由に命令して<br><small>「○番が○○」「○番と○番が○○」</small></p>`}<p class="hand-note">王様が大きい声で命令を読み上げて。<br>番号の人はまだ名乗らんといて</p></div>`;
    controls = `<div class="sub-acts two"><button data-act="kgReroll">別の命令</button><button data-act="kgFree">${kg.cmd ? "自分で考える" : "おすすめを出す"}</button></div><button class="big" data-act="kgOpen">番号を公開</button>`;
  } else {
    const nos = kg.cmd ? [kg.cmd.A, kg.cmd.B].filter((x) => x != null) : S.members.map((_, i) => kg.num[i]).filter((x) => x > 0).sort((a, b) => a - b);
    card = `<div class="odai mode-card center board-card" id="card"><p class="prog">${kg.cmd ? kgText(kg.cmd) : "番号の答え"}</p><ul class="kg-list">${nos.map((no) => { const w = kgWho(kg, no); return `<li style="--mc:${colorOf(w)}"><b>${no}番</b><span>${mName(w)}</span></li>`; }).join("")}</ul><p class="hand-note">命令を実行！できへんかった人は下で選んで罰ガチャ<b>2倍</b></p><div class="kg-refuse">${(kg.cmd ? nos.map((no) => kgWho(kg, no)) : S.members.map((_, i) => i).filter((i) => i !== kg.king)).map((w) => `<button data-act="kgRefuse" data-i="${w}" aria-pressed="${kg.refuse.includes(w)}" style="--mc:${colorOf(w)}">${mName(w)}</button>`).join("")}</div></div>`;
    controls = kg.refuse.length ? `<button class="big has-pen" data-act="kgGacha">${penWho(kg.refuse, "罰ガチャ×2", "できへんかった")}</button>` : roundEnd("kgNextRound");
  }
  return stageWrap(card, controls);
}
// お絵かき伝言
function vDraw() {
  const g = S.game, dr = g.dr, n = S.members.length;
  if (dr.phase === "intro") return vIntroStage("draw", { extra: lvBox(`絵を描く時間は${drSec()}秒`, false), btn: "スタート", act: "drStart" });
  if (dr.phase === "batsu") return stageWrap(vCard(), roundEnd("drAccept", true));
  const who = dr.order?.[dr.step];
  let card, controls;
  if (dr.phase === "hand") {
    const kind = drKind(dr.step);
    card = `<div class="odai mode-card center" id="card"><p class="prog">第${dr.round}回戦・${dr.step + 1}/${dr.order.length}番目</p>${bigWho(who, kind === "pic" ? "が絵を描く" : "が言葉で答える")}<p class="hand-note">${dr.step === 0 ? "お題を見て絵を描く。文字は書いたらアカン" : kind === "pic" ? "前の人の言葉だけ見て、絵を描く" : "前の人の絵だけ見て、何の絵か書く"}<br>ほかの人は見たらアカン</p></div>`;
    controls = `<button class="big" data-act="drGo">${mName(who)}が受け取った</button>`;
  } else if (dr.phase === "pic") {
    const src = dr.step === 0 ? `お題：<b>${esc(dr.word)}</b>` : `「<b>${esc(dr.chain[dr.step - 1].val)}</b>」を描いて`;
    card = `<div class="odai mode-card center dr-card" id="card"><p class="dr-src">${src}</p><canvas id="drCanvas" class="dr-canvas"></canvas><p class="dr-time">残り <b id="modeTimer">${timerSec(drSec())}</b> 秒</p></div>`;
    controls = `<div class="row3"><button class="ghost" data-act="drUndo">${ICON.undo}<span>戻す</span></button><button class="ghost" data-act="drClear">全部消す</button><button class="big" data-act="drDone">完成！</button></div>`;
  } else if (dr.phase === "guess") {
    card = `<div class="odai mode-card center dr-card" id="card"><p class="dr-src">これは何の絵？</p><img class="dr-img" src="${dr.chain[dr.step - 1].val}" alt="前の人の絵"><input id="drIn" class="dr-in" maxlength="20" placeholder="1語で書いて" autocomplete="off" enterkeyhint="done"></div>`;
    controls = `<button class="big" data-act="drGuess">決定</button>`;
  } else if (dr.phase === "reveal") {
    const items = [{ type: "word", val: dr.word, by: -1 }, ...dr.chain];
    const last = dr.chain[dr.chain.length - 1], same = last.type === "guess" && drNorm(last.val) === drNorm(dr.word);
    card = `<div class="odai mode-card board-card dr-reveal" id="card"><p class="prog">答え合わせ</p><ol class="dr-chain">${items.map((x) => `<li>${x.by < 0 ? `<span class="dr-by">お題</span>` : `<span class="dr-by" style="--mc:${colorOf(x.by)}">${mName(x.by)}</span>`}${x.type === "pic" ? `<img src="${x.val}" alt="">` : `<b>${esc(x.val)}</b>`}</li>`).join("")}</ol>${same ? `<p class="tl-big sp-verdict q-ok">完璧！</p>` : ""}</div>`;
    controls = `<button class="ghost dr-save" data-act="drSave">${ICON.share}流れを1枚の画像で保存</button>${S.drMsg ? `<p class="hint" role="status">${esc(S.drMsg)}</p>` : ""}` + (same ? roundEnd("drNext") : `<button class="big" data-act="drJudge">戦犯を決める</button>`);
  } else if (dr.phase === "judge") {
    // お題が終わるたびに「戦犯は誰？」。ズラした人を何人でも選べる。だれも選ばんかったら全員セーフ
    const last = dr.chain[dr.chain.length - 1];
    const who = [...new Set(dr.chain.map((x) => x.by))];
    const did = (w) => dr.chain.filter((x) => x.by === w).map((x) => (x.type === "pic" ? "絵" : `「${esc(x.val)}」`)).join("・");
    card = `<div class="odai mode-card center dr-judge" id="card"><p class="prog">第${dr.round}回戦</p><p class="dr-flow">お題「<b>${esc(dr.word)}</b>」→ 最後は「<b>${esc(last.type === "guess" ? last.val : "絵")}</b>」</p><p class="dr-q">戦犯は誰？</p><p class="hand-note">ズラしたと思う人を押して（何人でも）</p><div class="dr-pick">${who.map((w) => `<button data-act="drBlame" data-i="${w}" aria-pressed="${dr.culprits.includes(w)}" style="--mc:${colorOf(w)}"><b>${mName(w)}</b><small>${did(w)}</small></button>`).join("")}</div><button class="link dr-back" data-act="drBack">答えをもう1回見る</button></div>`;
    controls = dr.culprits.length ? `<button class="big has-pen" data-act="drGacha">${penWho(dr.culprits, "罰ガチャ", "戦犯の")}</button>` : `<button class="big" data-act="drNext">戦犯なし！全員セーフ、次の回戦</button>`;
  }
  return stageWrap(card, controls);
}
// ワニワニタップ
function vWhack() {
  const g = S.game, wk = g.wk, n = S.members.length;
  if (wk.phase === "intro") return vIntroStage("whack", { extra: lvBox(S.level === "jigoku" ? "速い・ドクロ多め" : S.level === "futsu" ? "ふつうの速さ" : "ゆっくり・ドクロ少なめ", false), btn: "スタート", act: "wkStart" });
  if (wk.phase === "batsu") return stageWrap(vCard(), roundEnd("wkAccept", true));
  if (wk.phase === "count") return countStage(wk.n, `${mName(wk.who)}、構えて…`, "0になったらワニが出てくる", "まだ出てこおへんで");
  let card, controls;
  if (wk.phase === "hand") {
    card = `<div class="odai mode-card center" id="card"><p class="prog">第${wk.round}回戦・${wk.k + 1}/${n}人目</p>${bigWho(wk.who, "の番")}<p class="hand-note">出てきたワニをタップで1点。<br><b>ドクロを押したらマイナス1点</b></p><p class="tl-lim">${WK_SEC}秒</p></div>`;
    controls = `<button class="big" data-act="wkGo">3・2・1でスタート</button>`;
  } else if (wk.phase === "play") {
    card = `<div class="odai mode-card center wk-card" id="card"><div class="wk-hud"><div class="wk-pill wk-time"><span class="wk-lbl">残り</span><b id="modeTimer">${timerSec(WK_SEC)}</b><i class="wk-tbar"><i style="animation-duration:${WK_SEC}s"></i></i></div><div class="wk-pill wk-pt" style="--mc:${colorOf(wk.who)}"><span class="wk-lbl">${mName(wk.who)}</span><b id="wkScore">${wk.score[wk.who]}</b><small>点</small></div><div class="wk-pill wk-skp" id="wkSkull" ${wk.skull[wk.who] ? "" : "hidden"}>${SKULL}<b>${wk.skull[wk.who]}</b></div></div><div class="wk-board"><div class="wk-grid">${Array.from({ length: 9 }, (_, i) => `<div class="wk-hole" data-wk="${i}"></div>`).join("")}</div></div></div>`;
    controls = `<p class="hint">ワニだけタップ！ドクロはアカン</p>`;
  } else if (wk.phase === "turn") {
    const sk = wk.skull[wk.who];
    card = `<div class="odai mode-card center ${sk ? "batsu" : ""}" id="card"><p class="prog">${mName(wk.who)}の結果</p><p class="sp-num sp-res">${wk.score[wk.who]}<small>点</small></p>${sk ? `<p class="tl-big q-ng wk-skn">ドクロ ${sk}回</p><p class="hand-note">${sk}点マイナス</p>` : `<p class="hand-note">ドクロはセーフ！</p>`}</div>`;
    controls = `<button class="big" data-act="wkAfter">${wk.k + 1 < n ? `次は${mName((wk.who + 1) % n)}` : "結果発表"}</button>`;
  } else {
    const idx = S.members.map((_, i) => i).sort((a, b) => wk.score[b] - wk.score[a]);
    card = `<div class="odai mode-card center board-card batsu" id="card" ${rvCard(n)}><p class="prog">第${wk.round}回戦の結果</p>${rankList(idx.map((i) => ({ i, v: `${wk.score[i]}点`, sub: wk.skull[i] ? `ドクロ${wk.skull[i]}` : "", bad: wk.losers.includes(i) })), -1, true)}<p class="ng-lead ${rvLate(n)}">${wk.losers.map(mName).join("・")}が最下位</p></div>`;
    controls = `<button class="big has-pen" data-act="wkGacha">${penWho(wk.losers, "罰ガチャ")}</button>`;
  }
  return stageWrap(card, controls);
}
// おでこ当て
function vDeko() {
  const g = S.game, dk = g.dk, n = S.members.length;
  if (dk.phase === "intro") {
    const none = typeof window.DeviceOrientationEvent === "undefined";
    return vIntroStage("deko", { extra: `${lvBox(`1人${dkSec()}秒（ゆるめ90秒・普通60秒・地獄45秒）`, false)}<p class="how-note">${none ? "このブラウザは傾きがとられへんので、周りの人が「正解」「パス」を押すモードになる" : "iPhoneは次に「動きと方向へのアクセス」を聞かれるので「許可」を押してな"}</p>`, btn: "スタート", act: "dkStart" });
  }
  if (dk.phase === "batsu") return stageWrap(vCard(), roundEnd("dkAccept", true));
  let card, controls;
  if (dk.phase === "hand") {
    card = `<div class="odai mode-card center" id="card"><p class="prog">第${dk.round}回戦・${dk.k + 1}/${n}人目</p>${bigWho(dk.who, "の番")}<p class="hand-note"><b>おでこに当てる</b>（画面は外向き）。<br>当てたら<b>下に傾ける</b>、パスは<b>上に傾ける</b></p><p class="tl-lim">${dkSec()}秒</p></div>`;
    controls = `<button class="big" data-act="dkReady">おでこに当てた、3・2・1</button>`;
  } else if (dk.phase === "count") {
    card = countCard(dk.n, `${mName(dk.who)}、構えて…`);
    controls = `<p class="hint">0の瞬間の向きがまっすぐ</p>`;
  } else if (dk.phase === "play") {
    card = `<div class="odai mode-card center dk-play ${dk.flash || ""}" id="card"><p class="dk-time"><b id="modeTimer">${timerSec(dkSec())}</b>秒・<span>${dk.score[dk.who]}問正解</span></p><p class="dk-cat">${esc(dk.cur.c)}</p><p class="dk-word" style="${dk.flash ? wordSize("正解！", 64) : fitWord(dk.cur.w)}">${dk.flash === "ok" ? "正解！" : dk.flash === "pass" ? "パス" : esc(dk.cur.w)}</p><p class="hand-note">${dk.manual ? "周りの人が下のボタンを押して" : "下に傾けたら正解・上に傾けたらパス"}</p></div>`;
    controls = `<div class="row2"><button class="ghost" data-act="dkHit" data-v="0">パス</button><button class="big" data-act="dkHit" data-v="1">正解</button></div>`;
  } else if (dk.phase === "turn") {
    card = `<div class="odai mode-card center board-card" id="card"><p class="prog">${mName(dk.who)}の結果</p><p class="sp-num sp-res">${dk.score[dk.who]}<small>問正解</small></p><ul class="dk-list">${dk.list.map((x) => `<li class="${x.ok ? "ok" : ""}"><i>${x.ok ? "○" : "×"}</i>${esc(x.w)}</li>`).join("") || "<li>なし</li>"}</ul></div>`;
    controls = `<button class="big" data-act="dkAfter">${dk.k + 1 < n ? `次は${mName((dk.who + 1) % n)}` : "結果発表"}</button>`;
  } else {
    const idx = S.members.map((_, i) => i).sort((a, b) => dk.score[b] - dk.score[a]);
    card = `<div class="odai mode-card center board-card batsu" id="card" ${rvCard(n)}><p class="prog">第${dk.round}回戦の結果</p>${rankList(idx.map((i) => ({ i, v: `${dk.score[i]}問`, bad: dk.losers.includes(i) })), -1, true)}<p class="ng-lead ${rvLate(n)}">${dk.losers.map(mName).join("・")}が最下位</p></div>`;
    controls = `<button class="big has-pen" data-act="dkGacha">${penWho(dk.losers, "罰ガチャ")}</button>`;
  }
  return stageWrap(card, controls);
}
// ダウト
function vDoubt() {
  const g = S.game, du = g.du, n = S.members.length;
  if (du.phase === "intro") return vIntroStage("doubt", { extra: lvBox("", false), btn: "スタート", act: "duStart" });
  const last = du.k + 1 >= n;
  if (du.phase === "batsu") return stageWrap(vCard(), last ? roundEnd("duAccept", true) : `${vAccept("duAccept", `次は${mName((du.who + 1) % n)}`, g.gacha.every((x) => x.lucky))}`);
  let card, controls;
  if (du.phase === "hand") {
    card = `<div class="odai mode-card center" id="card"><p class="prog">第${du.round}回戦・${du.k + 1}/${n}人目</p>${bigWho(du.who, "が話す")}${peekBox(`<p class="bl-l">お題</p><p class="fc-t">${esc(du.topic)}</p><p class="du-mode ${du.lie ? "lie" : ""}">${du.lie ? "嘘をつく" : "本当のことを言う"}</p>`)}<p class="hand-note">${mName(du.who)}だけ見て。ほかの人は見たらアカン<br>話を考える準備は<b>15秒</b>の目安</p></div>`;
    controls = `<button class="big" data-act="duTalk">覚えた、話す</button>`;
  } else if (du.phase === "talk") {
    card = `<div class="odai mode-card center" id="card"><p class="prog">${mName(du.who)}が話す</p><p class="bl-l">お題</p><p class="fc-t">${esc(du.topic)}</p><p class="hand-note">30秒くらいでそれっぽく話して。<br>周りは質問してもOK。本当か嘘か見破れ</p></div>`;
    controls = `<button class="big" data-act="duVote">話し終わった、投票</button>`;
  } else if (du.phase === "vote") {
    const voters = S.members.map((_, i) => i).filter((i) => i !== du.who), done = voters.every((i) => du.votes[i]);
    // 案58 判定は1人ずつ大きく：「はなこ は？」→ ○本当 / ×嘘 → 押したら次の人へ
    const cur = voters.find((i) => !du.votes[i]);
    card = done
      ? `<div class="odai mode-card center" id="card"><p class="prog">「${esc(du.topic)}」</p><p class="ng-lead">全員判定した！</p><p class="hand-note">スマホをみんなが見える所に置いて</p></div>`
      : `<div class="odai mode-card center du-judge" id="card" style="--mc:${colorOf(cur)}"><p class="prog">「${esc(du.topic)}」</p><p class="du-dots" role="img" aria-label="${voters.indexOf(cur) + 1}人目 / ${voters.length}人">${voters.map((i) => `<i class="${du.votes[i] ? "done" : i === cur ? "now" : ""}"></i>`).join("")}</p><span class="du-av">${ini(cur)}</span><p class="du-who">${mName(cur)} は？</p><p class="hand-note">${mName(du.who)}の話は本当？嘘？</p><div class="du-btns"><button class="du-t" data-act="duPick" data-i="${cur}" data-v="T"><i aria-hidden="true">○</i>本当</button><button class="du-l" data-act="duPick" data-i="${cur}" data-v="L"><i aria-hidden="true">×</i>嘘</button></div></div>`;
    controls = done ? `<button class="big" data-act="duOpen">開票</button>` : waitBar(`あと${voters.filter((i) => !du.votes[i]).length}人`, "投票待ち");
  } else {
    card = `<div class="odai mode-card center ${du.caught ? "batsu" : "lucky"}" id="card"><p class="prog">「${esc(du.topic)}」は…</p><p class="tl-big sp-verdict ${du.lie ? "q-ng" : "q-ok"}">${du.lie ? "嘘！" : "本当！"}</p><p class="ng-lead">${du.caught ? "見破られた！" : "騙された！"}</p><p class="hand-note">${du.caught ? `見破られた${mName(du.who)}${du.wrong.length ? `と、外した${du.wrong.map(mName).join("・")}` : ""}が罰` : `外した${du.losers.map(mName).join("・")}が罰`}</p></div>`;
    controls = `<button class="big has-pen" data-act="duGacha">${penWho(du.losers, "罰ガチャ")}</button>`;
  }
  return stageWrap(card, controls);
}
// 早押し雑学クイズ
const qzScoreRows = (qz, rv = false) => { const idx = S.members.map((_, i) => i).sort((a, b) => qz.score[b] - qz.score[a]); return rankList(idx.map((i) => ({ i, v: `${qz.score[i]}点`, bad: qz.phase === "rank" && qz.losers.includes(i) })), -1, rv); };
function vQuiz() {
  const g = S.game, qz = g.qz, n = S.members.length;
  if (qz.phase === "intro") return vIntroStage("quiz", { extra: lvBox(S.level === "jigoku" ? "難しい問題・間違えたら-1点" : S.level === "futsu" ? "ふつうの問題" : "かんたんな問題", false), btn: "スタート", act: "qzStart" });
  if (qz.phase === "batsu") return stageWrap(vCard(), roundEnd("qzAccept", true));
  const cols = n <= 2 ? 1 : n <= 8 ? 2 : 3;
  const zones = (live, c = cols) => `<div class="qz-zones" style="grid-template-columns:repeat(${c},minmax(0,1fr))">${S.members.map((m, i) => `<div class="rf-zone qz-zone ${qz.locked?.includes(i) ? "out" : ""}" ${live && !qz.locked.includes(i) ? `data-qz="${i}"` : ""} style="--mc:${colorOf(i)}"><span><b>${esc(m.name)}</b><i class="rf-zv">${qz.score[i]}点${qz.locked?.includes(i) ? "・×" : ""}</i></span></div>`).join("")}</div>`;
  let card, controls;
  if (qz.phase === "ready") {
    card = `<div class="odai mode-card center board-card qz-ready ${n >= 6 ? "many" : ""}" id="card"><p class="prog">第${qz.round}回戦・全${QZ_N}問</p><p class="ng-lead">スマホを真ん中に置いて</p>${tableArt(S.members.length)}<p class="hand-note"><b>自分に近い角に指を置いて待つ</b>${S.level === "jigoku" ? "（地獄は間違えたら-1点）" : ""}</p>${zones(false, n >= 6 ? 4 : cols)}</div>`;
    controls = `<button class="big" data-act="qzGo">1問目</button>`;
  } else if (qz.phase === "q") {
    card = `<div class="odai mode-card center qz-card" id="card"><p class="prog">第${qz.k}問 / ${QZ_N}</p><p class="qz-q">${esc(qz.q)}</p><p class="qz-tip">${qz.locked.length ? `${qz.locked.map(mName).join("・")}は×。<b>ほかの人、わかったら押して！</b>` : "<b>わかった人は自分の名前を押して！</b>"}</p>${zones(true)}</div>`;
    controls = `<button class="ghost" data-act="qzReveal">誰もわからへん、答えを見る</button>`;
  } else if (qz.phase === "ans") {
    card = `<div class="odai mode-card center qz-card" id="card"><p class="qz-who" style="--mc:${colorOf(qz.buzz)}"><b>${mName(qz.buzz)}</b>が答える！</p><p class="qz-q">${esc(qz.q)}</p><p class="qz-tip">${mName(qz.buzz)}、下の4つから<b>答えを1つ押して</b></p><div class="qz-opts">${qz.opts.map((o) => `<button class="pen-tile qz-opt" style="--mc:${colorOf(qz.buzz)}" data-act="qzAns" data-v="${esc(o)}"><span class="bar"></span><span class="nm">${esc(o)}</span></button>`).join("")}</div></div>`;
    controls = `<p class="hint">ほかの人は口出し禁止</p>`;
  } else if (qz.phase === "wrong") {
    const left = S.members.length - qz.locked.length;
    card = `<div class="odai mode-card center batsu" id="card"><p class="tl-big sp-verdict q-ng">ブッブー！</p><p class="ng-lead">${mName(qz.miss)}は不正解</p><p class="hand-note">「${esc(qz.pick)}」は違う${S.level === "jigoku" ? "（-1点）" : ""}<br>${left ? `この問題はまだ${left}人が押せる` : "全員×なので答えを見る"}</p></div>`;
    controls = `<button class="big" data-act="qzWrongNext">${left ? "続ける（ほかの人が押せる）" : "答えを見る"}</button>`;
  } else if (qz.phase === "res") {
    card = `<div class="odai mode-card center ${qz.ok ? "lucky" : ""}" id="card"><p class="prog">第${qz.k}問の答え</p><p class="qz-q small">${esc(qz.q)}</p><p class="bl-l">正解は</p><p class="qz-ans">${esc(qz.ans)}</p><p class="qz-res ${qz.ok ? "q-ok" : "q-ng"}">${qz.ok ? `${mName(qz.buzz)}正解！+1点` : "誰も正解できず"}</p></div>`;
    controls = `<button class="big" data-act="qzAfter">${qz.k < QZ_N ? `次の問題（${qz.k + 1}/${QZ_N}）` : "結果発表"}</button>`;
  } else {
    card = `<div class="odai mode-card center board-card batsu" id="card" ${rvCard(n)}><p class="prog">第${qz.round}回戦の結果</p>${qzScoreRows(qz, true)}<p class="ng-lead ${rvLate(n)}">${qz.losers.map(mName).join("・")}が最下位</p></div>`;
    controls = `<button class="big has-pen" data-act="qzGacha">${penWho(qz.losers, "罰ガチャ")}</button>`;
  }
  return stageWrap(card, controls);
}
// テンション伝言（表情当て）
function vFace() {
  const g = S.game, fc = g.fc, n = S.members.length;
  if (fc.phase === "intro") return vIntroStage("face", { extra: lvBox(`1人${FC_PER}問・顔だけで${FC_SEC}秒`, false), btn: "スタート", act: "fcStart" });
  if (fc.phase === "batsu") return stageWrap(vCard(), roundEnd("fcAccept", true));
  const prog = `第${fc.round}回戦・${fc.k + 1}/${n * FC_PER}問`;
  let card, controls;
  if (fc.phase === "hand") {
    card = `<div class="odai mode-card center" id="card"><p class="prog">${prog}</p>${bigWho(fc.who, "が演じる")}${peekBox(`<p class="fc-t">${esc(fc.t)}</p>`)}<p class="hand-note">${mName(fc.who)}だけお題を見て。<br>ほかの人は見たらアカン</p></div>`;
    controls = `<button class="big" data-act="fcAct">覚えた、3・2・1で演じる（${FC_SEC}秒）</button>`;
  } else if (fc.phase === "count") {
    card = countCard(fc.n, `${mName(fc.who)}、顔をつくって…`, `0になったら${FC_SEC}秒、顔だけで演じる`);
    controls = waitBar("まだやで");
  } else if (fc.phase === "act") {
    card = `<div class="odai mode-card center" id="card"><p class="prog">${mName(fc.who)}が演じてる</p><p class="tl-count" id="modeTimer">${timerSec(FC_SEC)}</p><p class="ng-lead">顔だけで！</p><p class="hand-note">声・手・身ぶりはナシ。<br>スマホは周りの人が持って見てて</p></div>`;
    controls = `<button class="ghost" data-act="fcStop">もうわかった、答える</button>`;
  } else if (fc.phase === "guess") {
    card = `<div class="odai mode-card center board-card" id="card"><p class="prog">${prog}</p><p class="ng-lead">${mName(fc.who)}の気持ちは？</p><div class="qz-opts">${fc.opts.map((o) => `<button class="pen-tile qz-opt" style="--mc:${colorOf(fc.who)}" data-act="fcGuess" data-v="${esc(o)}"><span class="bar"></span><span class="nm">${esc(o)}</span></button>`).join("")}</div></div>`;
    controls = `<p class="hint">周りの人で相談して1つ選んで</p>`;
  } else if (fc.phase === "res") {
    card = `<div class="odai mode-card center ${fc.ok ? "lucky" : ""}" id="card"><p class="prog">正解は…</p><p class="qz-ans">${esc(fc.t)}</p><p class="tl-big sp-verdict ${fc.ok ? "q-ok" : "q-ng"}">${fc.ok ? "伝わった！" : "伝わらん！"}</p><p class="hand-note">${fc.ok ? `${mName(fc.who)}に1点` : `「${esc(fc.pick)}」に見えたらしい`}</p></div>`;
    const last = fc.k + 1 >= n * FC_PER;
    controls = `<button class="big" data-act="fcAfter">${last ? "結果発表" : (fc.k + 1) % FC_PER === 0 ? `次は${mName((fc.who + 1) % n)}` : `${mName(fc.who)}の2問目`}</button>`;
  } else {
    const idx = S.members.map((_, i) => i).sort((a, b) => fc.score[b] - fc.score[a]);
    card = `<div class="odai mode-card center board-card batsu" id="card" ${rvCard(n)}><p class="prog">第${fc.round}回戦の結果</p>${rankList(idx.map((i) => ({ i, v: `${fc.score[i]}点`, bad: fc.losers.includes(i) })), -1, true)}<p class="ng-lead ${rvLate(n)}">${fc.losers.map(mName).join("・")}が一番伝わらへんかった</p></div>`;
    controls = `<button class="big has-pen" data-act="fcGacha">${penWho(fc.losers, "罰ガチャ")}</button>`;
  }
  return stageWrap(card, controls);
}
// ハグタイム当て
function vHug() {
  const g = S.game, hg = g.hg, sec = hgSec();
  if (hg.phase === "intro") return vIntroStage("hug", { extra: lvBox(`ちょうど${sec}秒（±${hgTol()}秒ならセーフ）`, false), btn: "スタート", act: "hgStart" });
  if (hg.phase === "batsu") return stageWrap(vCard(), roundEnd("hgAccept", true));
  const duo = `<div class="tl-duo">${bigWho(hg.who)}<span class="tl-x">×</span>${bigWho(hg.mate)}</div>`;
  let card, controls;
  if (hg.phase === "ready") {
    card = `<div class="odai mode-card center deep" id="card"><p class="prog">第${hg.k + 1}回戦</p>${duo}<p class="tl-lim">${sec}秒<small>ちょうどで離れる</small></p><p class="hand-note">3・2・1でハグ。目をつぶって心の中で数える。<br>2人で「今や」と思ったら離れる。<br>スマホは周りの人が持ってな</p></div>`;
    controls = `<button class="big" data-act="hgGo">3・2・1でハグ</button>`;
  } else if (hg.phase === "count") {
    card = countCard(hg.n, "くっついて…", "", "deep");
    controls = `<p class="hint">0でハグ開始</p>`;
  } else if (hg.phase === "hug" || hg.phase === "judge") {
    card = `<div class="odai mode-card center deep hg-play" id="card"><p class="tl-big pk-go">ハグ中…</p>${duo}<p class="ng-lead">目標 ${sec}秒</p><p class="hand-note">時間は出えへん。周りの人は、2人が離れた瞬間に押して</p></div>`;
    controls = `<button class="big has-pen hg-stop" data-act="hgStop">離れた！</button>`;
  } else {
    card = `<div class="odai mode-card center ${hg.ok ? "lucky" : "batsu"}" id="card"><p class="prog">目標 ${sec}秒</p><p class="sp-num sp-res ${hg.ok ? "" : "over"}">${hg.t.toFixed(2)}<small>秒</small></p><p class="tl-big sp-verdict ${hg.ok ? "q-ok" : "q-ng"}">${hg.ok ? (hg.diff <= 0.2 ? "ピッタリ！" : "セーフ！") : "ズレすぎ！"}</p><p class="hand-note">ズレ ${hg.diff.toFixed(2)}秒（±${hgTol()}秒まで）${hg.ok ? "" : `<br>${mName(hg.who)}と${mName(hg.mate)}は2人とも罰`}</p></div>`;
    controls = hg.ok ? roundEnd("hgNext") : `<button class="big has-pen" data-act="hgGacha">${mName(hg.who)}と${mName(hg.mate)}に罰ガチャ</button>`;
  }
  return stageWrap(card, controls);
}
// こしょばし我慢
function vTickle() {
  const g = S.game, tk = g.tk;
  if (tk.phase === "intro") return vIntroStage("tickle", { extra: lvBox(S.level === "jigoku" ? "くすぐる人が2人" : "くすぐる人は1人", false), btn: "スタート", act: "tkStart" });
  if (tk.phase === "batsu") return stageWrap(vCard(), roundEnd("tkAccept", true));
  const byNames = tk.by.map(mName).join("と");
  let card, controls;
  if (tk.phase === "ready") {
    card = `<div class="odai mode-card center deep" id="card"><p class="prog">第${tk.k + 1}回戦${tk.swap ? "・逆転ラウンド" : ""}</p><p class="bl-l">くすぐられる人</p>${bigWho(tk.who)}<p class="bl-l">くすぐる人</p><p class="tk-by">${byNames}</p><p class="bl-l">場所</p><p class="bl-touch">${esc(tk.part)}</p><p class="hand-note">${TK_SEC}秒、声を出して笑ったらアウト。<br>出た場所以外はアカン</p></div>`;
    controls = `<div class="intro-acts"><button class="intro-back tk-pass" data-act="tkPass" aria-label="パス（罰なし）">${ICON.next}<span>パス</span></button><button class="big" data-act="tkGo">3・2・1でスタート（${TK_SEC}秒）</button></div>`;
  } else if (tk.phase === "count") {
    card = countCard(tk.n, `${byNames}、構えて…`, `${mName(tk.who)}、覚悟して`, "deep");
    controls = waitBar("まだくすぐったらアカン");
  } else if (tk.phase === "play") {
    card = `<div class="odai mode-card center deep" id="card"><p class="prog">${byNames} → ${mName(tk.who)}の${esc(tk.part)}</p><p class="tl-count" id="modeTimer">${timerSec(TK_SEC)}</p><p class="ng-lead">笑うな…！</p></div>`;
    controls = `<button class="big has-pen" data-act="tkLaugh">笑った！アウト</button>`;
  } else if (tk.phase === "safe") {
    card = `<div class="odai mode-card center lucky" id="card"><p class="tl-big q-ok">耐えた！</p>${bigWho(tk.who)}<p class="hand-note">${TK_SEC}秒笑わへんかったので罰なし</p></div>`;
    controls = roundEnd("tkNext");
  } else {
    card = `<div class="odai mode-card center batsu ${S.anim ? "shake" : ""}" id="card"><p class="tl-big q-ng">笑った！</p>${bigWho(tk.who, "の負け")}<p class="hand-note">${esc(tk.part)}をこしょばされて笑ったので罰</p></div>`;
    controls = `<button class="big has-pen" data-act="tkGacha">${mName(tk.who)}に罰ガチャ</button>`;
  }
  return stageWrap(card, controls);
}
// ポッキーゲーム
function vPocky() {
  const g = S.game, pk = g.pk;
  if (pk.phase === "intro") return vIntroStage("pocky", { extra: `${lvBox("", false)}<p class="how-note">ポッキー（細長いお菓子なら何でも）を用意してな</p>`, btn: "スタート", act: "pkStart" });
  if (pk.phase === "batsu") return stageWrap(vCard(), roundEnd("pkAccept", true));
  const duo = `<div class="tl-duo">${bigWho(pk.who)}<span class="tl-x">×</span>${bigWho(pk.mate)}</div>`;
  let card, controls;
  if (pk.phase === "ready") {
    card = `<div class="odai mode-card center deep" id="card"><p class="prog">第${pk.k + 1}回戦</p>${duo}<p class="hand-note">ポッキーの<b>両端をくわえて</b>向かい合う。<br>3・2・1で交互に食べ進める。<br><b>先に離した方が罰</b>、折れたら2人とも罰</p></div>`;
    controls = `<button class="big" data-act="pkGo">3・2・1でスタート</button>`;
  } else if (pk.phase === "count") {
    card = countCard(pk.n, "くわえて…", "", "deep");
    controls = waitBar("まだ食べたらアカン");
  } else if (pk.phase === "play") {
    card = `<div class="odai mode-card center deep pk-play" id="card"><p class="tl-big pk-go">食べ進めろ！</p>${duo}<p class="hand-note">どうなった？（周りの人が押して）</p></div>`;
    controls = `<div class="pk-res"><button class="big has-pen" data-act="pkEnd" data-v="who">${mName(pk.who)}が離した</button><button class="big has-pen" data-act="pkEnd" data-v="mate">${mName(pk.mate)}が離した</button><button class="ghost" data-act="pkEnd" data-v="broke">折れた</button><button class="big pk-full" data-act="pkEnd" data-v="full">最後まで！</button></div>`;
  } else if (pk.phase === "safe") {
    card = `<div class="odai mode-card center lucky" id="card"><p class="tl-big q-ok">完走！</p>${duo}<p class="hand-note">最後まで行ったので2人とも罰なし</p></div>`;
    controls = roundEnd("pkNext");
  } else {
    card = `<div class="odai mode-card center batsu ${S.anim ? "shake" : ""}" id="card"><p class="tl-big q-ng">${pk.kind === "broke" ? "折れた！" : "離した！"}</p>${pk.losers.length > 1 ? duo : bigWho(pk.losers[0], "の負け")}<p class="hand-note">${pk.kind === "broke" ? "折れたので2人とも罰" : `先に離した${mName(pk.losers[0])}が罰`}</p></div>`;
    controls = `<button class="big has-pen" data-act="pkGacha">${pk.losers.map(mName).join("と")}に罰ガチャ</button>`;
  }
  return stageWrap(card, controls);
}
// 反射神経：アウトの理由（フライング・遅すぎ）
const rfOutWord = (rf) => { const f = rf.losers.some((i) => rf.res[i].fly), l = rf.losers.some((i) => !rf.res[i].fly && rf.res[i].ms >= RF_LATE); return f && l ? "フライング・遅すぎでアウト" : f ? "フライング" : "遅すぎでアウト"; };
// 反射神経バトル
function rfRows(rf) {
  const idx = S.members.map((_, i) => i), lose = rf.phase === "rank" || rf.phase === "batsu" ? rf.losers : [];
  const done = idx.filter((i) => rf.res[i]).sort((a, b) => (rf.res[a].fly ? 1e9 : rf.res[a].ms) - (rf.res[b].fly ? 1e9 : rf.res[b].ms));
  return [...done.map((i) => ({ i, v: rf.res[i].fly ? "フライング" : rf.res[i].ms >= RF_LATE ? "遅すぎ" : `${rf.res[i].ms}ms`, bad: lose.includes(i), rk: rf.res[i].fly || rf.res[i].ms >= RF_LATE ? "×" : undefined })), ...idx.filter((i) => !rf.res[i]).map((i) => ({ i, v: "?", wait: true }))];
}
function vReflex() {
  const g = S.game, rf = g.rf, n = S.members.length;
  if (rf.phase === "intro") return vIntroStage("reflex", { extra: `${lvBox(S.level === "yurume" ? "フェイクなし" : S.level === "futsu" ? "たまにフェイクが出る" : "フェイクが何回も出る", false)}<div class="sp-dir" role="group" aria-label="やり方">
        <button data-act="rfStyle" data-v="solo" aria-pressed="${rf.style !== "multi"}"><b>1人ずつ</b><small>${n >= 5 ? "5人以上はこっちがおすすめ" : "順番にじっくり"}</small></button>
        <button data-act="rfStyle" data-v="multi" aria-pressed="${rf.style === "multi"}"><b>みんな同時</b><small>${n > 4 ? `4人までの${rfHeats().length}組に分けて` : "画面を分けて一斉に"}</small></button>
      </div>`, btn: "スタート", act: "rfStart" });
  if (rf.phase === "count") return countStage(rf.n, rf.style === "multi" ? `${rf.heats[rf.h].map(mName).join("・")}、構えて…` : `${mName(rf.who)}、構えて…`, "<b class=\"rf-g\">緑</b>になったらタップ。それまでは押したらアカン", "まだ押さんといて");
  if (rf.phase === "mhand" || rf.phase === "mwait" || rf.phase === "mdone") return vReflexMulti();
  if (rf.phase === "batsu") return stageWrap(vCard(), roundEnd("rfAccept", true));
  let card, controls;
  if (rf.phase === "hand") {
    card = `<div class="odai mode-card center" id="card"><p class="prog">第${rf.round}回戦・${rf.k + 1}/${n}人目</p>${bigWho(rf.who, "の番")}<p class="hand-note">画面が<b class="rf-g">緑</b>になった瞬間にタップ。<br>緑になる前に押したらフライングで罰</p></div>`;
    controls = `<button class="big" data-act="rfGo">準備OK</button>`;
  } else if (rf.phase === "wait") {
    card = `<div class="odai mode-card center rf-play" id="card" data-tap="rf"><div class="rf-box ${rf.color}" id="rfBox"><b class="rf-label">${rfLabel(rf.color)}</b></div><p class="hand-note">${mName(rf.who)}・緑になったらタップ</p></div>`;
    controls = `<p class="hint">画面のどこを押してもOK</p>`;
  } else {
    const r = rf.res[rf.who];
    card = `<div class="odai mode-card center board-card ${n >= 7 ? "dense" : ""} ${rf.phase === "rank" || r.fly || r.ms >= RF_LATE ? "batsu" : ""}" id="card" ${rf.phase === "rank" ? rvCard(n) : ""}><p class="prog">${rf.phase === "rank" ? `第${rf.round}回戦の結果` : `${mName(rf.who)}の記録`}</p>${rf.phase === "done" ? `<p class="sp-num sp-res ${r.fly || r.ms >= RF_LATE ? "over rf-fly" : ""}">${r.fly ? "フライング" : r.ms >= RF_LATE ? "遅すぎ" : r.ms + "<small>ms</small>"}</p>` : ""}${rankList(rfRows(rf), rf.phase === "done" ? rf.who : -1, rf.phase === "rank")}${rf.phase === "rank" ? `<p class="ng-lead ${rvLate(n)}">${rf.losers.map(mName).join("・")}が${rf.losers.some((i) => rf.res[i].fly || rf.res[i].ms >= RF_LATE) ? rfOutWord(rf) : "一番遅い"}</p>` : ""}</div>`;
    controls = rf.phase === "rank" ? `<button class="big has-pen" data-act="rfGacha">${penWho(rf.losers, "罰ガチャ")}</button>` : `<button class="big" data-act="rfNext">次は${mName(rfWho({ k: rf.k + 1, round: rf.round }))}</button>`;
  }
  return stageWrap(card, controls);
}

// 反射神経バトル（みんな同時）：組ごとに画面を区切る。向かいの人が読めるように上の段は逆さま
function rfZones(heat, live) {
  const rf = S.game.rf, m = heat.length, cols = m <= 2 ? 1 : 2, rows = Math.ceil(m / cols);
  return `<div class="rf-zones" style="grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr)">${heat.map((i, k) => {
    const r = rf.res[i], top = k < cols && rows > 1;
    return `<div class="rf-zone ${top ? "top" : ""} ${r ? (r.fly ? "fly" : "hit") : ""}" ${live ? `data-zone="${i}"` : ""} style="--mc:${colorOf(i)}"><span><b>${esc(S.members[i].name)}</b><i class="rf-zv">${r ? (r.fly ? "フライング" : r.ms >= RF_LATE ? "遅すぎ" : `${r.ms}ms`) : ""}</i></span></div>`;
  }).join("")}</div>`;
}
function vReflexMulti() {
  const g = S.game, rf = g.rf, heat = rf.heats[rf.h], many = rf.heats.length > 1;
  const head = `第${rf.round}回戦${many ? `・${rf.h + 1}組目（全${rf.heats.length}組）` : ""}`;
  let card, controls;
  if (rf.phase === "mhand") {
    card = `<div class="odai mode-card center board-card" id="card"><p class="prog">${head}</p><p class="ng-lead">${heat.map(mName).join("・")}</p>${tableArt(S.members.length)}${rfZones(heat, false)}<p class="hand-note">スマホを真ん中に置いて、<b>自分に近い角に指を置いて待つ。</b><br>緑になる前に触ったらフライング</p></div>`;
    controls = `<button class="big" data-act="rfGo">準備OK</button>`;
  } else if (rf.phase === "mwait") {
    card = `<div class="odai mode-card center rf-play rf-multi" id="card"><div class="rf-box ${rf.color} multi" id="rfBox">${rfZones(heat, true)}<b class="rf-label">${rfLabel(rf.color)}</b></div></div>`;
    controls = `<p class="hint">緑になったら自分のエリアをタップ（隙間は数えへん）</p>`;
  } else {
    const rows = heat.map((i) => ({ i, r: rf.res[i] })).sort((a, b) => (a.r.fly ? 1e9 : a.r.ms) - (b.r.fly ? 1e9 : b.r.ms)).map(({ i, r }) => ({ i, v: r.fly ? "フライング" : r.ms >= RF_LATE ? "遅すぎ" : `${r.ms}ms`, rk: r.fly ? "×" : undefined }));
    const next = rf.heats[rf.h + 1];
    card = `<div class="odai mode-card center board-card" id="card"><p class="prog">${head}の記録</p>${rankList(rows)}<p class="hand-note">次の組：${next.map(mName).join("・")}</p></div>`;
    controls = `<button class="big" data-act="rfMNext">次の組へ</button>`;
  }
  return stageWrap(card, controls);
}

// 声デカ選手権
function vVoice() {
  const g = S.game, vc = g.vc, n = S.members.length;
  if (vc.phase === "intro") return vIntroStage("voice", { extra: `${lvBox(S.level === "jigoku" ? "一番小さい人の罰が2倍" : "一番小さい人が罰", false)}<div class="med-n sg-size" role="group" aria-label="声の出し方"><button data-act="vcQuiet" data-v="0" aria-pressed="${!S.vcQuiet}">叫ぶ<small>全力で大声</small></button><button data-act="vcQuiet" data-v="1" aria-pressed="${S.vcQuiet}">小声版<small>お店や個室で。ささやき声でOK</small></button></div><p class="how-note">次にマイクの許可を聞かれるので「許可」を押してな。録音はせえへん（大きさを測るだけ）</p>`, btn: "スタート", act: "vcStart" });
  if (vc.phase === "batsu") return stageWrap(vCard(), roundEnd("vcAccept", true));
  const rows = () => { const idx = S.members.map((_, i) => i), lose = vc.phase === "rank" ? vc.losers : []; return [...idx.filter((i) => vc.res[i] != null).sort((a, b) => vc.res[b] - vc.res[a]).map((i) => ({ i, v: vc.res[i], bad: lose.includes(i) })), ...idx.filter((i) => vc.res[i] == null).map((i) => ({ i, v: "?", wait: true }))]; };
  let card, controls;
  if (vc.noMic && vc.phase !== "pick") vc.phase = vc.phase === "hand" || vc.phase === "play" || vc.phase === "done" ? "pick" : vc.phase;
  if (vc.phase === "pick") {
    card = `<div class="odai mode-card center" id="card"><p class="prog">第${vc.round}回戦（マイクが使えへんのでみんなで判定）</p><p class="ng-lead">1人ずつ5秒叫んで、<br>一番小さかった人をタップ</p><div class="vc-pick">${S.members.map((m, i) => `<button class="vc-name" data-act="vcPick" data-i="${i}" style="--mc:${colorOf(i)}">${esc(m.name)}</button>`).join("")}</div></div>`;
    controls = `<p class="hint">マイクの許可を「許可しない」にしてたら、設定から許可すると測れる</p>`;
  } else if (vc.phase === "hand") {
    card = `<div class="odai mode-card center" id="card"><p class="prog">第${vc.round}回戦・${vc.k + 1}/${n}人目</p>${bigWho(vc.who, "の番")}<p class="hand-note">${S.vcQuiet ? `スマホに向かって${VC_SEC}秒間、ささやく。<br>息だけでもOK（「ノリダン…」とか）` : `スマホに向かって${VC_SEC}秒間、全力で叫ぶ。<br>なんでもOK（「ノリダーン！」とか）`}</p></div>`;
    controls = `<button class="big" data-act="vcGo">${S.vcQuiet ? "ささやく！スタート" : "叫ぶ！スタート"}</button>`;
  } else if (vc.phase === "count") {
    card = countCard(vc.n, `${mName(vc.who)}、息を吸って…`, `0になったら${VC_SEC}秒間叫ぶ`);
    controls = `<p class="hint">スマホを口の前に</p>`;
  } else if (vc.phase === "play") {
    card = `<div class="odai mode-card center tl-play" id="card"><div class="tl-clock" id="tlClock"><p class="tl-sec"><b id="tlSec">${VC_SEC}</b><span id="tlFrac">.0</span><small>秒</small></p><div class="tl-pips">${Array.from({ length: VC_SEC }, (_, i) => `<i class="tl-pip${i < VC_SEC - 1 ? " on" : " now"}"></i>`).join("")}</div></div><div class="tl-mid"><div class="vc-meter" id="vcMeter"><i></i></div><p class="sk-cnt"><b id="vcPeak">0</b><small>最大</small></p><p class="hand-note">${mName(vc.who)}、叫べ！</p></div></div>`;
    controls = `<p class="hint">大きさだけ測ってる（録音はしてへん）</p>`;
  } else {
    card = `<div class="odai mode-card center board-card ${n >= 7 ? "dense" : ""} ${vc.phase === "rank" ? "batsu" : ""}" id="card" ${vc.phase === "rank" ? rvCard(n) : ""}><p class="prog">${vc.phase === "rank" ? `第${vc.round}回戦の結果` : `${mName(vc.who)}の記録`}</p>${vc.phase === "done" ? `<p class="sk-cnt sk-cnt-l"><b>${vc.res[vc.who]}</b><small>点</small></p>` : ""}${rankList(rows(), vc.phase === "done" ? vc.who : -1, vc.phase === "rank")}${vc.phase === "rank" ? `<p class="ng-lead ${rvLate(n)}">${vc.losers.map(mName).join("・")}が一番小さい${S.level === "jigoku" ? "（罰2倍）" : ""}</p>` : ""}</div>`;
    controls = vc.phase === "rank" ? `<button class="big has-pen" data-act="vcGacha">${penWho(vc.losers, "罰ガチャ")}</button>` : `<button class="big" data-act="vcNext">次は${mName(vcWho({ k: vc.k + 1, round: vc.round }))}</button>`;
  }
  return stageWrap(card, controls);
}

// ---------- 全力シェイク（画面） ----------
const skSafe = () => `<div class="sk-safe" role="note"><b>${ICON.warn}スマホが飛ばんように</b><span>ガッチリ握る（ストラップは手首に）・周りの人やグラスから離れる・濡れた手はNG・手は絶対に離さへん</span></div>`;
function skBoard(hi, rv = false) {
  const sk = S.game.sk, n = S.members.length;
  const rows = S.members.map((_, i) => i).filter((i) => sk.cnt[i] != null).sort((a, b) => sk.cnt[b] - sk.cnt[a]);
  const max = Math.max(1, ...rows.map((i) => sk.cnt[i]));
  const lose = sk.phase === "rank" || sk.phase === "batsu" ? sk.losers : [];
  return `<ol class="sk-board">${rows.map((i, r) => `<li class="${rv ? "rv-item" : ""} ${lose.includes(i) ? "lose" : ""} ${i === hi ? "me" : ""}" style="--mc:${colorOf(i)};--w:${(sk.cnt[i] / max).toFixed(3)}${rv ? `;--d:${rvD(r)}s` : ""}">
      <span class="sk-rk">${r + 1}</span><span class="sk-nm">${esc(S.members[i].name)}</span><i class="sk-bar"></i><b>${sk.cnt[i]}</b>${sk.tapped[i] ? `<small>連打</small>` : ""}
    </li>`).join("")}${S.members.map((_, i) => i).filter((i) => sk.cnt[i] == null).map((i) => `<li class="wait" style="--mc:${colorOf(i)}"><span class="sk-rk">-</span><span class="sk-nm">${esc(S.members[i].name)}</span><i class="sk-bar"></i><b>?</b></li>`).join("")}</ol>`;
}
function vShakeCard() {
  const g = S.game, sk = g.sk, n = S.members.length;
  switch (sk.phase) {
    case "hand": return `<div class="odai mode-card center sk-hand" id="card">
      <p class="prog">第${sk.round}回戦・${sk.k + 1}/${n}人目</p>
      ${bigWho(sk.who, "の番")}
      ${skSafe()}
      <p class="hand-note">3・2・1のあと${SK_SEC}秒間、ひたすら振る</p>
    </div>`;
    case "count": return `<div class="odai mode-card center" id="card">
      <p class="prog">${mName(sk.who)}、ガッチリ握って…</p>
      <p class="tl-count">${sk.n}</p>
      <p class="hand-note">手は絶対に離さへんこと</p>
    </div>`;
    case "play": return `<div class="odai mode-card center tl-play sk-play" id="card" ${sk.manual ? `data-tap="sk"` : ""}>
      <div class="tl-clock" id="tlClock">
        <p class="tl-sec"><b id="tlSec">${SK_SEC}</b><span id="tlFrac">.0</span><small>秒</small></p>
        <div class="tl-pips">${Array.from({ length: SK_SEC }, (_, i) => `<i class="tl-pip${i < SK_SEC - 1 ? " on" : " now"}"></i>`).join("")}</div>
      </div>
      <div class="tl-mid">
        <i class="sk-phone" id="skPhone">${ICON.shake}</i>
        <p class="sk-cnt"><b id="skCnt">0</b><small>回</small></p>
        ${sk.manual ? `<p class="hand-note">このスマホは振ったのがとられへんので、<b>画面を連打</b>した回数で勝負</p>` : `<div class="sk-meter" id="skMeter"><i></i></div>`}
      </div>
    </div>`;
    case "done": return `<div class="odai mode-card center board-card ${n >= 7 ? "dense" : ""}" id="card">
      <p class="prog">${mName(sk.who)}の記録</p>
      <p class="sk-cnt sk-cnt-l"><b>${sk.cnt[sk.who]}</b><small>回</small></p>
      ${skBoard(sk.who)}
    </div>`;
    case "rank": return `<div class="odai ${sk.losers.length >= n ? "" : "batsu"} mode-card center board-card ${n >= 7 ? "dense" : ""}" id="card" ${rvCard(n)}>
      <p class="prog">第${sk.round}回戦の結果</p>
      ${skBoard(-1, true)}
      <p class="ng-lead ${rvLate(n)}">${sk.losers.length >= n ? "全員同じ回数！引き分け" : `${sk.losers.map(mName).join("・")}が最下位${S.level === "jigoku" ? "（罰2倍）" : ""}`}</p>
    </div>`;
    case "batsu": return vCard();
  }
  return "";
}
function vShakeControls() {
  const g = S.game, sk = g.sk, n = S.members.length;
  switch (sk.phase) {
    case "hand": return `<button class="big" data-act="skReady">ガッチリ握った、カウントダウン</button>`;
    case "count": return waitBar("まだ振らんといて");
    case "play": return `<p class="hint">${sk.manual ? "画面を連打！" : "振れ振れ振れ！（手は離さへん）"}</p>`;
    case "done": return `<button class="big" data-act="skNext">次は${mName(skWho({ k: sk.k + 1, round: sk.round }))}</button>`;
    case "rank": return sk.losers.length >= n ? `<button class="big" data-act="skRetry">罰なしで、もう1回戦</button>` : `<button class="big has-pen" data-act="skGacha">${penWho(sk.losers, "罰ガチャ")}</button>`;
    case "batsu": return roundEnd("skAccept", true);
  }
  return "";
}
function vShake() {
  const sk = S.game.sk;
  if (sk.phase === "intro") {
    const none = typeof window.DeviceMotionEvent === "undefined";
    return vIntroStage("shake", { extra: `${lvBox(S.level === "jigoku" ? "最下位の罰が2倍" : "最下位が罰", false)}${skSafe()}<p class="how-note">${none ? "このブラウザは振ったのがとられへんので、画面の連打で勝負するモードになる" : "iPhoneは次に「動きと方向へのアクセス」を聞かれるので「許可」を押してな"}</p>`, btn: "スタート", act: "skStart" });
  }
  return `<div id="stage" class="${S.flip ? "flipped" : ""}">
    ${vBar()}
    <div class="deck">${vShakeCard()}</div>
    ${vShakeControls()}
  </div>`;
}

// ---------- 傾けたらアウト（画面） ----------
function vTiltCard() {
  const g = S.game, tl = g.tl, lim = tiltLimit();
  switch (tl.phase) {
    case "hand": { const pn = tiltPool().length; return tl.mate != null ? `<div class="odai mode-card center deep" id="card">
      <p class="prog">第${tl.round}回戦・${tl.pass + 1}回目・${tl.k % pn + 1}/${pn}組目</p>
      <div class="tl-duo">${bigWho(tl.who)}<span class="tl-x">×</span>${bigWho(tl.mate)}</div>
      <p class="hand-note">2人で向かい合って、片手ずつ<b>手のひらをぴったり合わせて</b>並べる。<br>その上にスマホを平らに乗せて10秒キープ。<br>どっちが傾けても<b>2人ともアウト</b></p>
${tiltScale(lim, "2人ともアウト")}
    </div>` : `<div class="odai mode-card center" id="card">
      <p class="prog">第${tl.round}回戦・${tl.pass + 1}回目・${tl.k % pn + 1}/${pn}人目</p>
      ${bigWho(tl.who, "の番")}
      <p class="hand-note">画面を上にして、手のひらに平らに乗せて。<br>周りは触らへんかったら、しゃべって邪魔してOK</p>
${tiltScale(lim, "アウト")}
    </div>`; }
    case "count": return `<div class="odai mode-card center" id="card">
      <p class="prog">${tiltNames(tl)}、動くな…</p>
      <p class="tl-count">${tl.n}</p>
      <p class="hand-note">0になった瞬間の向きが0°</p>
    </div>`;
    case "play": return `<div class="odai mode-card center tl-play" id="card">
      <div class="tl-clock" id="tlClock">
        <p class="tl-sec"><b id="tlSec">${TILT_SEC}</b><span id="tlFrac">.0</span><small>秒</small></p>
        <div class="tl-pips">${Array.from({ length: TILT_SEC }, (_, i) => `<i class="tl-pip${i < TILT_SEC - 1 ? " on" : " now"}"></i>`).join("")}</div>
      </div>
      <div class="tl-mid">
      ${tl.manual
        ? `<p class="ng-lead">傾けんように<br>キープ！</p><p class="hand-note">このスマホでは角度がとられへんので、<br>傾いたらみんなで判定して押して</p>`
        : `<div class="tl-level" style="--lim:${lim}"><i class="tl-ring"></i><i class="tl-cross"></i><b id="tiltDot" class="tl-dot"></b></div>
           <p class="tl-deg"><b id="tiltDeg">0.0</b>°<small> / ${lim}°</small></p>`}
      </div>
    </div>`;
    case "out": return `<div class="odai batsu mode-card center ${S.anim ? "shake" : ""}" id="card">
      <p class="tl-big q-ng">アウト！</p>
      ${tl.manual ? "" : `<p class="tl-deg"><b>${tl.peak.toFixed(1)}</b>°<small> 傾いた</small></p>`}
      <p class="hand-note">${tl.manual ? "みんなの判定でアウト" : `${((tl.outAt - tl.startAt) / 1000).toFixed(1)}秒で${lim}°を超えた`}${tl.mate != null ? `<br>${tiltNames(tl)}は2人とも罰` : ""}</p>
    </div>`;
    case "safe": return `<div class="odai lucky mode-card center" id="card">
      <p class="tl-big q-ok">セーフ！</p>
      ${tl.manual ? "" : `<p class="tl-deg"><b>${tl.peak.toFixed(1)}</b>°<small> まで（最大）</small></p>`}
      <p class="hand-note">${TILT_SEC}秒キープ成功。${tl.manual ? `${tiltNames(tl)}は罰なし` : `${tl.pass + 1}回目の記録は${tl.peak.toFixed(1)}°`}</p>
    </div>`;
    case "total": { const rows = tiltAvg(tl), mx = Math.max(lim, ...rows.map((r) => r.avg)); return `<div class="odai batsu mode-card center" id="card">
      <p class="tl-big q-ng">${tl.losers.map(mName).join("と")}</p>
      <p class="hand-note">2回の平均が一番アウトに近かった</p>
      <ul class="tl-rank">${rows.map((r) => `<li class="${tl.losers.includes(r.i) ? "worst" : ""}"><span class="tl-rn">${esc(mName(r.i))}</span><span class="tl-rb"><i style="width:${Math.max(4, (r.avg / mx) * 100)}%"></i></span><b>${r.avg.toFixed(1)}°</b><small>${r.a.map((v) => v.toFixed(1)).join(" / ")}</small></li>`).join("")}</ul>
    </div>`; }
    case "batsu": return vCard();
  }
  return "";
}
// 案01(review-11) ○°がピンとこない → 横から見たスマホの絵で「片側が約○ミリ浮いたら」を見せる（幅71mmのスマホ、絵は3倍に大げさ）
const TILT_MM = { 1: 1, 3: 4, 5: 6 };
function tiltScale(lim, who) {
  const one = (d) => `<span class="tl-sc${d === lim ? " on" : ""}"><svg viewBox="0 0 92 40" aria-hidden="true"><line x1="4" y1="34" x2="88" y2="34" class="tl-sc-floor"/><rect x="10" y="26" width="72" height="7" rx="3" class="tl-sc-ph" transform="rotate(${-d * 3} 10 32)"/></svg><b>${d}°<span class="tl-sc-mm">＝約${TILT_MM[d]}ミリ</span></b></span>`;
  return `<div class="tl-scale"><p class="tl-lim">${lim}°<small>超えたら${who}</small></p><div class="tl-sc-row">${[1, 3, 5].map(one).join("")}</div><p class="tl-sc-note">横から見て、スマホの片側がこれだけ浮いたらアウト（絵は3倍に大げさにしてる）</p></div>`;
}
function vTiltControls() {
  const g = S.game, tl = g.tl, pool = tiltPool(), n = pool.length, last = tl.k % n === n - 1; // その回戦の最後の人（組）
  const nextName = mName(pool[(tl.k + 1) % n]) + (tl.pair ? "の組" : "");
  switch (tl.phase) {
    case "hand": return `<button class="big" data-act="tiltReady">準備OK、カウントダウン</button>${g.turn === 0 && typeof window.DeviceOrientationEvent !== "undefined" ? `<button class="ghost" data-act="tiltPractice">0°合わせの練習（罰なし・5秒）</button>` : ""}`;
    case "count": return waitBar("スマホを動かさんといて");
    case "play": return tl.manual ? `<button class="big has-pen" data-act="tiltManualOut">傾いた！アウト</button>` : `<p class="hint">${lim0()}</p>`;
    case "out": return `<button class="big has-pen" data-act="tiltGacha">${tiltNames(tl)}に罰ガチャ</button>`;
    case "safe": return last ? (!tl.missed && !tl.manual ? (tl.pass === 0 ? `<button class="big" data-act="tiltNext">全員セーフ、2回目いくで（${nextName}から）</button>` : `<button class="big" data-act="tiltTotal">2回の平均を見る</button>`) : roundEnd("tiltNext")) : `<button class="big" data-act="tiltNext">次は${nextName}</button>`;
    case "total": return `<button class="big has-pen" data-act="tiltGacha">${tl.losers.map(mName).join("と")}に罰ガチャ</button>`;
    case "batsu": return last ? roundEnd("tiltAccept", true) : `${vAccept("tiltAccept", `次は${nextName}`, g.gacha.every((x) => x.lucky))}`;
  }
  return "";
  function lim0() { return `${tiltLimit()}°を超えたら即アウト`; }
}
function vTilt() {
  const tl = S.game.tl;
  if (tl.phase === "intro") {
    const none = typeof window.DeviceOrientationEvent === "undefined";
    const pairSel = tiltPairOk() ? `<div class="tl-pairsel" role="group" aria-label="遊び方"><button data-act="tiltPair" data-v="0" aria-pressed="${!tl.pair}">ひとりで</button><button data-act="tiltPair" data-v="1" aria-pressed="${tl.pair}">ふたりで手を合わせて</button></div>` : "";
    return vIntroStage("tilt", { extra: `${pairSel}${lvBox(`${tiltLimit()}°を超えたらアウト（ゆるめ5°・普通3°・地獄1°）`, false)}<p class="how-note">超えたらその場でアウト。全員セーフやったら2回目をやって、2回の平均が一番アウトに近い人が罰</p><p class="how-note">${none ? "このブラウザは角度がとられへんので、みんなの目で判定するモードになる" : "iPhoneは次に「動きと方向へのアクセス」を聞かれるので「許可」を押してな"}</p>`, btn: "スタート", act: "tiltStart" });
  }
  return `<div id="stage" class="${S.flip ? "flipped" : ""}">
    ${vBar()}
    <div class="deck">${vTiltCard()}</div>
    ${vTiltControls()}
  </div>`;
}

// ---------- ピッタリ予想（画面） ----------
const ptQ = (pt) => (pt.who >= 0 ? fill(pt.q, pt.who) : esc(pt.q));
const ptNum = (v) => Number(v).toLocaleString("ja-JP");
// 20 大きい数字も1行に収める（けた数で字を小さく）
const ptFit = (v) => { const n = String(v).length; return `style="font-size:min(17vw,72px,${Math.floor(230 / (Math.max(3, n) * 0.72))}px)"`; };
function vPtPad(act) {
  const pt = S.game.pt;
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clr", "0", "del"];
  const cap = ptCap(pt), over = (k) => /\d/.test(k) && +ptNext(pt, k) > cap, anyOver = keys.some(over);
  return `${anyOver ? `<p class="pt-cap">${ptNum(cap)}${esc(pt.u)}まで</p>` : ""}<div class="pt-pad">${keys.map((k) => `<button data-act="ptKey" data-v="${k}" ${over(k) ? "disabled" : ""} ${k === "clr" || k === "del" ? `class="fn" aria-label="${k === "del" ? "1文字消す" : "全部消す"}"` : ""}>${k === "del" ? "⌫" : k === "clr" ? "C" : k}</button>`).join("")}</div>
    <button class="big" data-act="${act}" ${pt.input === "" ? "disabled" : ""}>${pt.input === "" ? "数字を入れてな" : act === "ptAnsOk" ? "答え合わせ" : "決定"}</button>`;
}
function vPtCard() {
  const g = S.game, pt = g.pt, n = S.members.length;
  const head = `<div class="head"><span class="who"><b>第${pt.round}問</b></span><span class="meta"><i class="tag">予想</i></span></div>`;
  const disp = (lab) => `<p class="pt-disp"><small>${lab}</small><b ${pt.input === "" ? "" : ptFit(ptNum(pt.input))}>${pt.input === "" ? "<i>?</i>" : ptNum(pt.input)}</b><span>${esc(pt.u)}</span></p>`;
  switch (pt.phase) {
    case "q": return `<div class="odai mode-card ${S.anim ? "in" : ""}" id="card">
      ${head}
      <p class="txt" style="font-size:${fitSize(pt.q, false)}"><span>${ptQ(pt)}</span></p>
      <p class="how-note">${pt.who >= 0 ? `${mName(pt.who)}は答える人なので予想せえへん。ほかの人が1人ずつこっそり予想` : pt.duo ? "2人の合計の数字を、1人ずつこっそり予想" : "全員1人ずつ、こっそり数字を予想"}（単位：${esc(pt.u)}）</p>
    </div>`;
    case "hand": { const v = pt.order[pt.k]; return `<div class="odai mode-card center" id="card">
      <p class="prog">予想 ${pt.k + 1} / ${pt.order.length}</p>
      ${bigWho(v, "の番")}
      <p class="hand-note">スマホを${mName(v)}に渡して。<br>ほかの人は画面を見たらアカン</p>
    </div>`; }
    case "input": { const v = pt.order[pt.k]; return `<div class="odai mode-card pt-card" id="card">
      <div class="head"><span class="who" style="--mc:${colorOf(v)}"><i></i><b>${mName(v)}</b><small>の予想</small></span></div>
      <p class="vote-q">${ptQ(pt)}</p>
      ${disp("予想")}
    </div>`; }
    case "done": return `<div class="odai mode-card center" id="card">
      <p class="ng-lead">全員予想した！</p>
      <p class="hand-note">${pt.who >= 0 ? `${mName(pt.who)}、本当の数字を調べて入れて` : pt.duo ? "2人とも本当の数字を調べて、足した数を入れて" : "スマホや財布を見て、本当の数字を調べよう"}</p>
    </div>`;
    case "answer": return `<div class="odai mode-card pt-card" id="card">
      <div class="head"><span class="who"><b>答え</b></span></div>
      <p class="vote-q">${ptQ(pt)}</p>
      ${disp("本当の数字")}
    </div>`;
    case "reveal": {
      const rows = pt.order.map((i) => ({ i, v: pt.guess[i], d: Math.abs(pt.guess[i] - pt.answer) })).sort((a, b) => b.d - a.d); // 罰の人（一番遠い）が上に来るように
      return `<div class="odai mode-card" id="card" ${rvCard(rows.length)}>
        ${head}
        <p class="vote-q">${ptQ(pt)}</p>
        <p class="pt-ans"><small>答え</small><b ${ptFit(ptNum(pt.answer))}>${ptNum(pt.answer)}</b><span>${esc(pt.u)}</span></p>
        ${ptLine(pt, rows)}
        <p class="vote-rule ${pt.losers.length ? "bad" : "good"} ${rvLate(rows.length)}">${pt.losers.length ? `一番遠い${pt.losers.map(mName).join("・")}に罰${pt.exact.length ? "（ピッタリが出たので2倍）" : ""}` : "全員同じ差なので、今回は罰なし"}</p>
      </div>`;
    }
    case "batsu": return vCard();
  }
  return "";
}
function vPtControls() {
  const g = S.game, pt = g.pt;
  switch (pt.phase) {
    case "q": return `<button class="big" data-act="ptStart">予想スタート</button><button class="ghost" data-act="ptSkip">このお題はパス</button>`;
    case "hand": return `<button class="big" data-act="ptHand">${mName(pt.order[pt.k])}です。予想する</button>`;
    case "input": return vPtPad("ptOk");
    case "done": return `<button class="big" data-act="ptAns">答えを入れる</button>`;
    case "answer": return vPtPad("ptAnsOk");
    case "reveal": return pt.losers.length ? `<button class="big has-pen" data-act="ptGacha">${penWho(pt.losers, "罰ガチャ")}</button>` : `<button class="big" data-act="ptNext">次のお題</button>`;
    case "batsu": return `${vAccept("ptNext", `次のお題`, g.gacha.every((x) => x.lucky))}`;
  }
  return "";
}
// 案61 全員の予想を1本の線の上に。本当の数字との近さが一目で分かる
function ptLine(pt, rows) {
  const vals = [...rows.map((r) => r.v), pt.answer], lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const pos = (v) => 6 + ((v - lo) / span) * 88;
  const marks = rows.map((r) => ({ x: pos(r.v), t: `${esc(S.members[r.i].name)} ${ptNum(r.v)}`, c: colorOf(r.i), a: false, lose: pt.losers.includes(r.i) }));
  marks.push({ x: pos(pt.answer), t: `本当 ${ptNum(pt.answer)}`, c: "#e21d27", a: true });
  marks.sort((a, b) => a.x - b.x);
  let lastX = -99, lane = 0; // 近い印は上下にずらして重ならんように
  const lanes = marks.map((m) => { lane = m.x - lastX < 22 ? (lane + 1) % 3 : 0; lastX = m.x; return lane; });
  const near = rows.reduce((a, b) => (b.d < a.d ? b : a)), far = rows.reduce((a, b) => (b.d > a.d ? b : a));
  return `<div class="pt-line" style="--n:${marks.length}"><div class="pt-axis">${marks.map((m, k) => `<span class="pt-mk ${m.a ? "ans" : ""} ${m.lose ? "lose" : ""} l${lanes[k]}" style="left:${m.x.toFixed(1)}%;--mc:${m.c}"><em>${m.t}</em><i></i></span>`).join("")}</div>
  <p class="pt-nf"><span><small>一番近い</small><b style="--mc:${colorOf(near.i)}">${mName(near.i)}${near.d === 0 ? "（ピッタリ！）" : `（あと${ptNum(near.d)}）`}</b></span>${far.d !== near.d ? `<span><small>一番遠い</small><b style="--mc:${colorOf(far.i)}">${mName(far.i)}（${ptNum(far.d)}ズレ）${pt.losers.includes(far.i) ? "→ 罰" : ""}</b></span>` : ""}</p></div>`;
}
// 案60 スマホの置き方を絵で：机の真ん中にスマホ、まわりに人数ぶんの丸
function tableArt(n) {
  const pts = Array.from({ length: n }, (_, i) => { const a = (-90 + (360 / n) * (i + 0.5)) * Math.PI / 180; return [50 + 40 * Math.cos(a), 50 + 38 * Math.sin(a)]; });
  return `<svg class="table-art" viewBox="0 0 100 100" role="img" aria-label="スマホを真ん中に置いて、自分に近い所に指を置く"><ellipse cx="50" cy="50" rx="46" ry="42" fill="currentColor" opacity=".1"/>${pts.map(([x, y], i) => `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="50" y2="50" stroke="currentColor" stroke-width="1.2" stroke-dasharray="1.5 3" opacity=".45"/>`).join("")}<rect x="42" y="36" width="16" height="28" rx="3.5" fill="#fff" stroke="#111214" stroke-width="3"/>${pts.map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6.5" fill="${colorOf(i)}" stroke="#111214" stroke-width="1.5"/><text x="${x.toFixed(1)}" y="${(y + 2.4).toFixed(1)}" text-anchor="middle" font-size="7" font-weight="900" fill="#111214">${esc(Array.from(iniOf(i))[0] || "")}</text>`).join("")}</svg>`;
}
function vPittari() {
  if (S.game.pt.phase === "intro") return vIntroStage("pittari", { extra: lvBox(), btn: "1問目へ", act: "ptBegin" });
  return `<div id="stage" class="${S.flip ? "flipped" : ""}">
    ${vBar()}
    <div class="deck">${vPtCard()}</div>
    ${vPtControls()}
  </div>`;
}

// ---------- 神経衰弱（画面） ----------
function vMmCell(c, k) {
  const g = S.game;
  // 案55 取ったカードは取った人の色・名前・マークで盤に残す
  if (c.gone) return c.owner != null && c.owner >= 0
    ? `<div class="mm-card gone own" style="--mc:${colorOf(c.owner)}">${c.skull ? "" : `<b class="mm-gm">${esc(c.ch || "")}</b>`}<small>${mName(c.owner)}</small></div>`
    : `<div class="mm-card gone"></div>`;
  if (c.up) return `<div class="mm-card up ${c.skull ? "is-skull" : ""} ${c.skull && g.mm.phase === "skullShow" ? "show" : ""} ${c.yoru ? "yoru" : ""}">${c.skull ? SKULL : `<b class="mm-mk" style="--mk:${MARK_COLOR[c.ch] || "#111214"}">${esc(c.ch)}</b>`}</div>`;
  return `<button class="mm-card down" data-act="mmFlip" data-i="${k}" ${g.mm.phase !== "pick" ? "disabled" : ""} aria-label="カードをめくる"><span>?</span></button>`;
}
function vMmInfo() {
  const g = S.game, mm = g.mm;
  const hint = mm.phase === "pick" ? (mm.open.length ? "もう1枚めくれ" : "2枚めくれ") : mm.phase === "miss" ? "ハズレ…場所を覚えとけ" : "";
  return `<div class="mm-info">
    <span class="who" style="--mc:${colorOf(g.doer)}"><i></i><b>${esc(S.members[g.doer].name)}</b><small>の番</small></span>
    <span class="mm-hint">${hint}</span>
  </div>
  <div class="mm-scores">${S.members.map((m, i) => `<span class="${i === g.doer ? "on" : ""}" style="--mc:${colorOf(i)}"><i></i>${esc(m.name)}<b>${mm.score[i]}</b></span>`).join("")}</div>`;
}
function vMemory() {
  const g = S.game, mm = g.mm;
  if (mm.phase === "intro") return vIntroStage("memory", { tag: `${MM_PAIRS_N()}ペア`, extra: lvBox(), btn: `${mName(0)}からスタート`, act: "mmStart" });
  const ended = mm.phase === "over" || mm.phase === "end" || mm.phase === "low";
  const sheet = mm.phase === "match" || mm.phase === "fail" || mm.phase === "skull" || mm.phase === "low";
  let controls = "";
  if (mm.phase === "miss") controls = `<button class="big" data-act="mmNext">覚えた、${esc(S.members[(g.cur + 1) % S.members.length].name)}の番</button>`;
  else if (mm.phase === "over") { const low = mmLowest(); controls = `<button class="big has-pen" data-act="mmLow">${low.map((i) => esc(S.members[i].name)).join("・")}に罰ガチャ</button>`; }
  else if (mm.phase === "end") controls = `<button class="big" data-act="end">結果発表</button>`;
  else controls = `<p class="hint mm-foot">${mm.done} / ${mm.pairs} ペア揃った</p>`;
  const body = ended ? vMmOver() : `<div class="mm-grid" style="--mmr:${Math.ceil(mm.cards.length / 4)}">${mm.cards.map(vMmCell).join("")}</div>`;
  return `<div id="stage" class="mm ${S.flip ? "flipped" : ""}">
    ${vBar()}
    ${vRule()}
    ${vMmInfo()}
    ${body}
    ${controls}
  </div>
  ${sheet ? `<div class="sg-sheet-back"></div><div class="sg-sheet ${S.flip ? "flipped" : ""}">${vMmSheet()}</div>` : ""}`;
}
function vMmOver() {
  const g = S.game, mm = g.mm, low = mmLowest();
  const rows = S.members.map((m, i) => ({ m, i, v: mm.score[i] })).sort((a, b) => b.v - a.v);
  return `<div class="deck"><div class="odai mode-card" id="card">
    <div class="head"><span class="who"><b>全部揃った！</b></span><span class="meta"><i class="tag">点数</i></span></div>
    <ul class="vbars">${rows.map((r, k) => `<li class="${low.includes(r.i) ? "top" : ""}" style="--mc:${colorOf(r.i)};--d:${(0.15 + (rows.length - k) * 0.12).toFixed(2)}s"><span class="nm">${esc(r.m.name)}</span><span class="bar"><i style="--w:${Math.max(...mm.score) ? (r.v / Math.max(...mm.score)) * 100 : 0}%"></i></span><b>${r.v}</b>${low.includes(r.i) ? `<span class="stamp">罰</span>` : ""}</li>`).join("")}</ul>
    <p class="vote-rule bad">点数が一番低い人が罰</p>
  </div></div>`;
}
function vMmSheet() {
  const g = S.game, mm = g.mm;
  if (mm.phase === "match") {
    const c = mm.card;
    return `<div class="deck"><div class="odai ${c.kind.includes("深夜") ? "deep" : c.yoru ? "yoru" : ""} ${S.anim ? "in" : ""}" id="card">
      <div class="head">${vWho()}<span class="meta"><i class="tag">揃った！</i></span></div>
      <p class="txt" style="font-size:${fitSize(c.html, true)}"><span>${c.html}</span></p>
    </div></div>
    <div class="verdict">
      <button class="vd ng" data-act="mmNo"><b>答えられへん</b><small>罰ガチャ</small></button>
      <button class="vd ok" data-act="mmYes"><b>答えた！</b><small>+1点でもう1回</small></button>
    </div>`;
  }
  const lucky = g.gacha.every((x) => x.lucky);
  const label = mm.phase === "low" ? "結果発表へ" : mm.phase === "skull" && lucky ? "続けてめくる" : mm.done >= mm.pairs ? "点数発表へ" : `${esc(S.members[(g.cur + 1) % S.members.length].name)}の番へ`;
  return `<div class="deck">${mm.phase === "skull" ? vCard().replace('<span>罰ガチャ</span>', '<span>ドクロをめくった！</span>') : vCard()}</div>
    ${vAccept("mmAccept", `${label}`, lucky)}`;
}

// ---------- 価値観ナンバー（画面） ----------
function itScale(t) {
  return `<div class="it-scale"><span><b>1</b>${esc(t.lo)}</span><i></i><span><b>100</b>${esc(t.hi)}</span></div>`;
}
const itLife = (it) => `<p class="it-life" aria-label="ライフ${it.life}">${Array.from({ length: ITO_LIFE }, (_, k) => `<i class="${k < it.life ? "on" : ""}">${ICON.heart}</i>`).join("")}</p>`;
function vItCard() {
  const g = S.game, it = g.it, n = S.members.length;
  const nc = it.night === "shinya" ? "deep" : it.night ? "yoru" : "";
  switch (it.phase) {
    case "hand": return `<div class="odai mode-card center" id="card">
      <p class="prog">${it.dealing ? `数字配り ${it.seen + 1} / ${n}` : "数字の見直し"}</p>
      ${bigWho(it.viewer, "だけ見て")}
      <p class="hand-note">スマホを${mName(it.viewer)}に渡して。<br>ほかの人は画面を見たらアカン</p>
    </div>`;
    case "look": return `<div class="odai ${nc} mode-card center" id="card">
      <p class="prog">${mName(it.viewer)}の数字</p>
      ${peekBox(`<p class="it-num">${it.nums[it.viewer]}</p>`)}
      <p class="it-topic">お題：${esc(it.topic.t)}</p>
      ${itScale(it.topic)}
    </div>`;
    case "talk": case "who": return `<div class="odai ${nc} mode-card mid" id="card">
      <div class="head"><span class="who"><b>第${it.round}問</b></span><span class="meta">${it.night ? `<span class="kind">${it.night === "shinya" ? "深夜" : "夜"}のお題</span>` : ""}<i class="tag">お題</i></span></div>
      <div class="mid-body">
        <p class="it-big ${[...it.topic.t].length > 9 ? "long" : ""}">${esc(it.topic.t)}</p>
        ${itScale(it.topic)}
        <p class="how-note">1人ずつ、自分の数字っぽい「${esc(it.topic.t)}」を言え。数字は言うたらアカン</p>${it.coop ? itLife(it) : ""}
      </div>
    </div>`;
    case "order": {
      const left = S.members.map((_, i) => i).filter((i) => !it.order.includes(i));
      return `<div class="odai ${nc} mode-card" id="card">
        <div class="head"><span class="who"><b>${it.coop ? "みんなで小さい順に並べる" : "小さい順に並べる"}</b></span><span class="meta"><i class="tag">${esc(it.topic.t)}</i></span></div>${it.coop ? itLife(it) : ""}
        <ol class="it-line">${it.order.map((i, k) => `<li style="--mc:${colorOf(i)}"><em>${k + 1}</em><span>${mName(i)}</span></li>`).join("")}${left.length ? `<li class="empty"><em>${it.order.length + 1}</em><span>${it.order.length ? "次に小さい人をタップ" : "一番小さい人をタップ"}</span></li>` : ""}</ol>
        <div class="pen-grid vote-grid">${left.map((i) => `<button class="pen-tile" style="--mc:${colorOf(i)}" data-act="itPut" data-i="${i}"><span class="bar">${ini(i)}</span><span class="nm">${mName(i)}</span></button>`).join("")}</div>
      </div>`;
    }
    case "reveal": {
      const ok = !it.bad.length;
      const verdict = it.coop ? (ok ? "全員成功！ライフはそのまま" : it.punish ? `${mName(it.broke)}で崩れた… ライフがなくなった` : `${mName(it.broke)}で崩れた… ライフが1つ減った`) : ok ? "完璧！全員セーフ" : `順番が逆：${it.bad.map(mName).join("・")}に罰`;
      return `<div class="odai ${nc} mode-card" id="card">
        <div class="head"><span class="who"><b>答え合わせ</b></span><span class="meta"><i class="tag">${esc(it.topic.t)}</i></span></div>${it.coop ? itLife(it) : ""}
        <ol class="it-line reveal">${it.order.map((i, k) => `<li class="${it.bad.includes(i) ? "bad" : ""}" style="--mc:${colorOf(i)};--d:${(0.2 + k * 0.35).toFixed(2)}s"><em>${k + 1}</em><span>${mName(i)}</span><b>${it.nums[i]}</b></li>`).join("")}</ol>
        <p class="vote-rule ${ok ? "good" : "bad"}" style="--d:${(0.3 + it.order.length * 0.35).toFixed(2)}s">${verdict}</p>
      </div>`;
    }
    case "batsu": return vCard();
  }
  return "";
}
function vItControls() {
  const g = S.game, it = g.it, n = S.members.length;
  switch (it.phase) {
    case "hand": return `<button class="big" data-act="itSee">${mName(it.viewer)}が見る</button>${it.dealing ? "" : `<button class="ghost" data-act="itBack">やっぱやめる</button>`}`;
    case "look": return `<button class="big" data-act="itNext">${!it.dealing ? "覚えた、隠す" : it.seen + 1 < n ? `覚えた、${mName((it.viewer + 1) % n)}に渡す` : "覚えた、スタート"}</button>`;
    case "talk": return `<div class="sub-acts two"><button data-act="itPeek">数字を見直す</button><button data-act="itSkip">お題を変える</button></div><button class="big" data-act="itOrder">言い終わった、並べる</button>`;
    case "who": return `${vChipsSimple("誰が数字を見直す？", "itWho", S.members.map((_, i) => i))}<button class="ghost" data-act="itBack">やめる</button>`;
    case "order": return it.order.length === n ? `<div class="sub-acts two"><button data-act="itUndo">1つ戻す</button><button data-act="itClear">やり直す</button></div><button class="big" data-act="itCheck">この順で答え合わせ</button>` : `<div class="sub-acts two"><button data-act="itUndo" ${it.order.length ? "" : "disabled"}>1つ戻す</button><button data-act="itTalk">お題に戻る</button></div>`;
    case "reveal": return it.punish ? `<button class="big has-pen" data-act="itGacha">全員に罰ガチャ（みんなで軽く）</button>` : it.coop || !it.bad.length ? `<button class="big" data-act="itNew">次のお題へ</button>` : `<button class="big has-pen" data-act="itGacha">${penWho(it.bad, "罰ガチャ")}</button>`;
    case "batsu": return `${vAccept("itAccept", `次のお題へ`, g.gacha.every((x) => x.lucky))}`;
  }
  return "";
}
function vIto() {
  if (S.game.it.phase === "intro") return vIntroStage("ito", { tag: S.itCoop ? "協力" : "対戦", extra: `<div class="it-mode" role="group" aria-label="遊び方">${[[false, "対戦", "間違えた人が罰"], [true, "協力", "みんなでライフ3つ"]].map(([v, t, sub]) => `<button data-act="itMode" data-v="${v}" aria-pressed="${S.itCoop === v}"><b>${t}</b><small>${sub}</small></button>`).join("")}</div>` + lvBox(), btn: "数字を配る", act: "itStart" });
  return `<div id="stage" class="${S.flip ? "flipped" : ""}">
    ${vBar()}
    <div class="deck">${vItCard()}</div>
    ${vItControls()}
  </div>`;
}

// ---------- 説明（全モード共通の中身） ----------
// ホームのひとこと（desc）、始める前の説明（how）、ルール早見表（rules）を1か所にまとめる
const HELP = DATA.help;
// 始める前の説明画面（どのモードも同じ形）。extra に地獄度の説明や時間の選択などを入れる
function vIntroStage(mode, { tag = "", extra = "", btn, act, disabled = false }) {
  const h = HELP[mode];
  return `<div id="stage" class="${S.flip ? "flipped" : ""}">
    ${vBar()}
    <div class="deck"><div class="odai mode-card mid" id="card">
      <div class="head"><span class="who"><b>${MODE_NAME[mode]}</b></span><span class="meta"><i class="tag">${tag || `${S.members.length}人`}</i></span></div>
      <div class="mid-body">
        <ol class="koma">${h.how.map(([ic, big, sub], i) => `<li class="k${i + 1}"><span class="k-ic">${ICON[ic] || ""}<b>${i + 1}</b></span><span class="k-tx"><b>${duoText(big)}</b>${sub ? `<small>${duoText(sub)}</small>` : ""}</span></li>`).join("")}</ol>
        ${extra}
        ${S.game?.pracOffer ? vPracticeSw() : ""}
        ${vMedIntro()}
        <button class="koma-more" data-act="rules" data-m="${mode}">細かいルール${ICON.next}</button>
      </div>
    </div></div>
    <div class="intro-acts"><button class="intro-back" data-act="home" aria-label="遊び方を選び直す">${ICON.back}<span>戻る</span></button><button class="big" data-act="${act}" ${disabled ? "disabled" : ""}>${btn}</button></div>
  </div>`;
}
const nightNote = (noNg) => (S.night ? `<small>${S.night === "shinya" ? "深夜" : "夜"}モードのお題も出る${noNg && S.members.some((m) => m.ng) ? "（下ネタ・タッチNGの人がおるので今回は混ぜへん）" : ""}</small>` : "");
const lvBox = (text = "", noNg = true) => `<p class="ng-lv">地獄度は「${LV[S.level]}」${text ? `：${duoText(text)}` : ""}${nightNote(noNg)}</p>`;
// 28 2人の時は説明の「一番〇〇な人」→「〇〇な方」、「全員」→「2人とも」
const duoText = (t) => (S.members.length === 2 && t ? String(t).replace(/一番([^、。「」（）()\s<>]{1,10}?)人/g, "$1方").replace(/全員の/g, "2人の").replace(/全員/g, "2人とも") : t);

// ---------- 最初の人ルーレット（画面） ----------
function vRoulette(title, picked, label) {
  return `<div class="odai mode-card center" id="card">
    <p class="prog">${title}</p>
    <div class="roul" style="grid-template-columns:repeat(${S.members.length <= 4 ? 2 : S.members.length <= 6 || S.members.length === 9 ? 3 : 4}, minmax(0,1fr))">${S.members.map((m, i) => `<span class="roul-chip ${picked === i ? "on hit" : ""}" style="--mc:${colorOf(i)}"><i>${ini(i)}</i><b>${esc(m.name)}</b></span>`).join("")}</div>
    <p class="ng-lead roul-res">${picked != null ? `${mName(picked)}${label}` : "ルーレット中…"}</p>
  </div>`;
}

// ---------- 早押しジェスチャー（画面） ----------
const GS_SEC = [30, 60, 90];
function vGsCard() {
  const g = S.game, gs = g.gs, n = S.members.length;
  switch (gs.phase) {
    case "roul": return vRoulette("最初に演じる人は…", gs.picked, "から演じる！");
    case "count": return countCard(gs.n, `${mName(gs.actor)}、構えて…`, "0になったらお題が出る");
    case "hand": return `<div class="odai mode-card center" id="card">
      <p class="prog">演じる人 ${gs.acted + 1} / ${n}</p>
      ${bigWho(gs.actor, "が演じる番")}
      <p class="hand-note">スマホを${mName(gs.actor)}に渡して。<br>お題は${mName(gs.actor)}だけが見る</p>
    </div>`;
    case "act": return `<div class="odai ${gs.word.night === "shinya" ? "deep" : gs.word.night ? "yoru" : ""} mode-card center" id="card">
      <p class="gs-timer" id="modeTimer">${timerSec(gs.sec)}</p>
      <p class="prog">${mName(gs.actor)}だけ見て、体で伝えろ</p>
      <p class="gs-word" style="${wordSize(gs.word.text, 60)}">${esc(gs.word.text)}</p>
      <p class="hand-note">正解 ${gs.got}問${gs.last != null && gs.got ? `（さっきは${mName(gs.last)}）` : ""}</p>
    </div>`;
    case "timeup": {
      const q = gsQuota(gs.sec), L = gsTurnLosers();
      return `<div class="odai mode-card center" id="card">
      <p class="ng-lead">タイムアップ！</p>
      <div class="gs-quota ${L.why === "quota" ? "q-ng" : "q-ok"}"><small>ノルマ ${q}問</small><b>${gs.got}<span>問正解</span></b><em>${L.why === "quota" ? `未達成…あと${q - gs.got}問` : "達成！"}</em></div>
      <p class="hand-note">${L.why === "quota" ? `ノルマに届かへんかったので、演じた${mName(gs.actor)}に罰` : L.why === "safe" ? "ノルマ達成！2人ともセーフ" : `当てた数が一番少ない${L.who.map(mName).join("・")}に罰${L.min ? `（${L.min}問）` : "（0問）"}`}</p>
    </div>`;
    }
    case "over": case "low": case "end": {
      const low = gsLowest(), max = Math.max(...gs.score);
      const rows = S.members.map((m, i) => ({ i, v: gs.score[i] })).sort((a, b) => b.v - a.v);
      return `<div class="odai mode-card" id="card">
        <div class="head"><span class="who"><b>全員演じた！</b></span><span class="meta"><i class="tag">点数</i></span></div>
        <ul class="vbars">${rows.map((r, k) => `<li style="--mc:${colorOf(r.i)};--d:${(0.15 + (rows.length - k) * 0.12).toFixed(2)}s"><span class="nm">${mName(r.i)}</span><span class="bar"><i style="--w:${max ? (r.v / max) * 100 : 0}%"></i></span><b>${r.v}</b></li>`).join("")}</ul>
        <p class="vote-rule good">全員演じ終わった！罰は1人ずつもう済んでる</p>
      </div>`;
    }
  }
  return "";
}
function vGsControls() {
  const g = S.game, gs = g.gs;
  switch (gs.phase) {
    case "roul": return gs.picked != null ? `<button class="big" data-act="gsBegin">${mName(gs.picked)}から始める</button>` : waitBar("ルーレット中");
    case "hand": return `<button class="big" data-act="gsGo">3・2・1でスタート（${gs.sec}秒）</button>`;
    case "count": return waitBar("まだお題は出えへんで");
    case "act": return `<div class="pen-grid-wrap"><p class="pen-q">当てたのは？<span>タップで1点</span></p>
      <div class="pen-grid ${S.members.length > 7 ? "many" : ""}">${others(gs.actor).map((i) => `<button class="pen-tile" style="--mc:${colorOf(i)}" data-act="gsHit" data-i="${i}"><span class="bar">${ini(i)}</span><span class="nm">${mName(i)}</span><span class="meta"><em>${gs.score[i]}点</em></span></button>`).join("")}</div></div>
      <button class="ghost" data-act="gsPass">パス（次のお題）</button>`;
    case "timeup": if (gsTurnLosers().why === "safe") return `<button class="big" data-act="gsNext">セーフ！次へ</button>`;
      return `<button class="big has-pen" data-act="gsTurnGacha">${gsTurnLosers().who.map(mName).join("・")}に罰ガチャ</button>`;
    case "over": return `<button class="big" data-act="end">結果発表</button>`;
    case "end": return `<button class="big" data-act="end">結果発表</button>`;
  }
  return "";
}
function vGesture() {
  const g = S.game, gs = g.gs;
  if (gs.phase === "intro") return vIntroStage("gesture", { extra: `${lvBox({ yurume: "かんたんなお題", futsu: "ふつうのお題", jigoku: "むずいお題" }[S.level])}<div class="ng-min-wrap"><p class="ng-min-h">1人の持ち時間</p><div class="ng-min three">${GS_SEC.map((v) => `<button data-act="gsSec" data-v="${v}" aria-pressed="${gs.sec === v}">${v}秒</button>`).join("")}</div></div>`, btn: "最初の人を決める", act: "gsRoul" });
  if (gs.phase === "low") return `<div id="stage" class="${S.flip ? "flipped" : ""}">${vBar()}<div class="deck">${vCard()}</div>${vAccept("gsAccept", `${gs.acted + 1 >= S.members.length ? "点数を見る" : `次は${mName((gs.actor + 1) % S.members.length)}が演じる`}`, g.gacha.every((x) => x.lucky))}</div>`;
  return `<div id="stage" class="${S.flip ? "flipped" : ""}">
    ${vBar()}
    <div class="deck">${vGsCard()}</div>
    ${vGsControls()}
  </div>`;
}

// ---------- 褒め殺し（画面） ----------
function vHmCard() {
  const g = S.game, hm = g.hm;
  const nc = hm.night === "shinya" ? "deep" : hm.night ? "yoru" : "";
  switch (hm.phase) {
    case "roul": return vRoulette("最初に褒める人は…", hm.picked, "から褒める！");
    case "count": return countCard(hm.n, `${mName(hm.praiser)}、息を吸って…`, `${mName(hm.target)}は真顔で構えて`, nc);
    case "ready": case "go": return `<div class="odai ${nc} mode-card center" id="card">
      ${hm.phase === "go" ? `<p class="gs-timer" id="modeTimer">${timerSec(hm.sec)}</p>` : `<p class="prog">第${g.turn + 1}回戦</p>`}
      <div class="hm-vs">
        <span style="--mc:${colorOf(hm.praiser)}"><i>${ini(hm.praiser)}</i><b>${mName(hm.praiser)}</b><small>褒める</small></span>
        <em>${ICON.next}</em>
        <span style="--mc:${colorOf(hm.target)}"><i>${ini(hm.target)}</i><b>${mName(hm.target)}</b><small>耐える</small></span>
      </div>
      <p class="ng-topic"><small>褒めるところ</small>${esc(hm.theme)}</p>
      <p class="hand-note">${hm.phase === "go" ? `${mName(hm.target)}、笑ったら負けやで` : `${mName(hm.target)}は真顔で耐えろ`}</p>
    </div>`;
    case "batsu": return vCard();
  }
  return "";
}
function vHmControls() {
  const g = S.game, hm = g.hm;
  switch (hm.phase) {
    case "roul": return hm.picked != null ? `<button class="big" data-act="hmBegin">${mName(hm.picked)}から始める</button>` : waitBar("ルーレット中");
    case "ready": return `<div class="sub-acts two"><button data-act="hmShuffle">相手を変える</button><button data-act="hmTheme">テーマを変える</button></div><button class="big" data-act="hmGo">3・2・1でスタート（${hm.sec}秒）</button>`;
    case "count": return waitBar("まだやで");
    case "go": return `<div class="verdict">
      <button class="vd ng" data-act="hmLaugh"><b>笑った・照れた</b><small>${mName(hm.target)}に罰</small></button>
      <button class="vd ok" data-act="hmGiveUp"><b>もう褒められへん</b><small>${mName(hm.praiser)}に罰</small></button>
    </div><p class="hint">${hm.sec}秒耐えたら${mName(hm.praiser)}に罰</p>`;
    case "batsu": return `${vAccept("hmAccept", `次は${mName((hm.praiser + 1) % S.members.length)}が褒める`, g.gacha.every((x) => x.lucky))}`;
  }
  return "";
}
function vHomeru() {
  const g = S.game, hm = g.hm;
  if (hm.phase === "intro") return vIntroStage("homeru", { tag: `${hm.sec}秒`, btn: "最初の人を決める", act: "hmRoul" });
  const top = hm.phase === "batsu" ? `<p class="hm-result">${hm.loser === hm.target ? `${mName(hm.target)}が笑ってもうた！` : `${mName(hm.target)}が耐え切った！`}</p>` : "";
  return `<div id="stage" class="${S.flip ? "flipped" : ""}">
    ${vBar()}
    ${vRule()}
    ${top}
    <div class="deck">${vHmCard()}</div>
    ${vHmControls()}
  </div>`;
}

// ---------- すごろく盤 ----------
let COLS = 6; // 横のマス数。画面に余裕がある時は sgFit で減らしてマスを大きくする
let ROWS = Math.ceil(DATA.board.length / COLS);
// すごろくの盤：ふつう（31マス）かミニ（20マス）
S.sgMini = store.get("nd_sgmini", false) === true;
function sgSetBoard() { DATA.board = S.sgMini ? BOARD_MINI : BOARD_FULL; GOAL = DATA.board.length - 1; ROWS = Math.ceil(DATA.board.length / COLS); }
{ const ng0 = newGame; newGame = function (mode, again) { if (mode === "sugoroku") sgSetBoard(); ng0(mode, again); }; }
// ヘビ型：偶数行は左→右、奇数行は右→左
const cellXY = (i) => { const r = Math.floor(i / COLS), c = r % 2 === 0 ? i % COLS : COLS - 1 - (i % COLS); return { r, c }; };
const pct = (i) => { const { r, c } = cellXY(i); return { x: ((c + 0.5) / COLS) * 100, y: ((r + 0.5) / ROWS) * 100 }; };
function cellFace(c) {
  switch (c.type) {
    case "start": return { cls: "c-start", g: "START" };
    case "goal": return { cls: "c-goal", g: "GOAL" };
    case "odai": return { cls: "c-odai", g: "お題" };
    case "move": return { cls: c.value > 0 ? "c-plus" : "c-minus", g: (c.value > 0 ? "+" : "−") + Math.abs(c.value) };
    case "skip": return { cls: "c-skip", g: "休" };
    case "swap": return { cls: "c-swap", g: "⇄" };
    case "event": return { cls: "c-event", g: "！" };
    default: return { cls: "c-text", g: c.short || c.label };
  }
}
function tokenStyle(i) {
  const g = S.game, p = g.vpos[i];
  const same = g.vpos.map((q, k) => (q === p ? k : -1)).filter((k) => k >= 0);
  const k = same.indexOf(i), n = same.length;
  // STARTはコマを下に横並び（「START」の字が隠れんように）。それ以外は重なったら少しずらす
  const off = p === 0 ? [(k - (n - 1) / 2) * Math.min(14, 44 / Math.max(1, n - 1)), 18]
    : n === 1 ? [0, 0] : [((k % 2) - 0.5) * 18, (Math.floor(k / 2) - (n > 2 ? 0.5 : 0)) * 18];
  const { x, y } = pct(p);
  return `left:calc(${x}% + ${off[0]}px);top:calc(${y}% + ${off[1]}px);--mc:${colorOf(i)}${p === 0 ? ";--s:.62" : ""}`;
}
function vBoard() {
  const g = S.game;
  const pts = DATA.board.map((_, i) => { const { x, y } = pct(i); return `${x * 6},${y * ROWS}`; }).join(" ");
  return `<div class="sg-board" id="board" style="aspect-ratio:${COLS}/${ROWS};--rows:${ROWS}" aria-label="すごろく盤">
    <svg class="sg-path" viewBox="0 0 600 ${ROWS * 100}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}"/></svg>
    ${DATA.board.map((c, i) => {
      const { r, c: col } = cellXY(i), f = cellFace(c);
      return `<div class="sg-cell ${f.cls}" style="left:${(col / COLS) * 100}%;top:${(r / ROWS) * 100}%;width:${100 / COLS}%;height:${100 / ROWS}%" title="${esc(c.label || "お題")}">
        <div class="in"><span class="no">${c.type === "start" || c.type === "goal" ? "" : i}</span><b>${esc(f.g)}</b></div></div>`;
    }).join("")}
    ${sgArrows()}
    ${S.members.map((m, i) => `<div class="sg-tok ${i === g.cur ? "is-cur" : ""}" id="tok${i}" style="${tokenStyle(i)}">${ini(i)}</div>`).join("")}
  </div>`;
}
// 進む向きの矢印：マスとマスの間に「›」。曲がり角でも向きがわかるように線の向きに回す
function sgArrows() {
  return DATA.board.slice(0, -1).map((_, i) => {
    const a = pct(i), b = pct(i + 1);
    const deg = (Math.atan2((b.y - a.y) * ROWS, (b.x - a.x) * COLS) * 180) / Math.PI;
    return `<i class="sg-arrow" style="left:${((a.x + b.x) / 2).toFixed(2)}%;top:${((a.y + b.y) / 2).toFixed(2)}%;--a:${deg.toFixed(0)}deg" aria-hidden="true"></i>`;
  }).join("");
}
// 盤の大きさを画面に合わせる：横に何マス並べるか（3〜6）を、マスが一番大きくなる数にする。
// マスが少ない（ミニ）・人数が少ない・背の高いスマホでは横4つなどにして大きく、マスが多い・場所がない時は今まで通り横6つ
function sgFit() {
  const bd = document.getElementById("board");
  if (!bd || !document.body.classList.contains("stage")) return;
  bd.style.maxHeight = "none";
  const W = bd.clientWidth, H = bd.clientHeight, N = DATA.board.length;
  if (!W || !H) return;
  const size = (c) => Math.min(W / c, H / Math.ceil(N / c) / 1.15); // マスは少し縦長くらいがちょうどいい
  let best = 6;
  for (let c = 5; c >= 3; c--) if (size(c) > size(best) * 1.08) best = c; // はっきり大きくなる時だけ減らす
  if (best !== COLS) { COLS = best; ROWS = Math.ceil(N / COLS); const nb = document.createElement("div"); nb.innerHTML = vBoard(); bd.replaceWith(nb.firstElementChild); return sgFit(); }
  const cw = W / COLS;
  bd.style.maxHeight = Math.round(ROWS * cw * 1.5) + "px";
  bd.style.setProperty("--cw", cw.toFixed(1) + "px");
  bd.style.setProperty("--k", Math.min(1.45, Math.max(1, cw / 62)).toFixed(2)); // コマもマスに合わせて少し大きく
}
// コマだけ動かす（DOMを作り直さないのでスッと動く）
function paintBoard() {
  S.members.forEach((_, i) => {
    const el = document.getElementById("tok" + i);
    if (!el) return;
    el.setAttribute("style", tokenStyle(i));
    if (i === S.game.cur) { el.classList.remove("hop"); void el.offsetWidth; el.classList.add("hop"); }
  });
  const r = document.getElementById("ranks");
  if (r) r.outerHTML = vRanks();
}
function vRanks() {
  const g = S.game;
  const order = S.members.map((m, i) => ({ m, i, p: g.vpos[i] })).sort((a, b) => b.p - a.p);
  return `<div class="sg-ranks ${S.members.length > 6 ? "many" : ""}" id="ranks">${order.map((o) => `
    <div class="sg-rank ${o.i === g.cur ? "is-cur" : ""}" style="--mc:${colorOf(o.i)}">
      <span class="nm">${esc(o.m.name)}${g.skip[o.i] ? "<small>休</small>" : ""}</span>
      <span class="bar"><i style="width:${(o.p / GOAL) * 100}%"></i></span>
      <span class="ps">${o.p === GOAL ? "GOAL" : o.p}</span>
    </div>`).join("")}</div>`;
}
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dieFace = (n) => (n ? Array.from({ length: 9 }, (_, k) => `<i class="${PIPS[n].includes(k) ? "on" : ""}"></i>`).join("") : `<em>?</em>`);
function vSugo() {
  const g = S.game;
  if (g.intro) return vIntroStage("sugoroku", { tag: `${GOAL}マス`, extra: lvBox("", false) + `<div class="med-n sg-size" role="group" aria-label="盤の長さ"><button data-act="sgMini" data-v="0" aria-pressed="${!S.sgMini}">ふつう<small>30マス</small></button><button data-act="sgMini" data-v="1" aria-pressed="${S.sgMini}">ミニ<small>20マス・約15分</small></button></div>`, btn: `${mName(0)}からスタート`, act: "introGo" });
  const busy = g.rolling || g.hopping;
  const sheet = g.rolled && !g.hopping;
  const label = g.rolling ? "コロコロ…" : g.hopping ? `${g.die}マス進む！` : g.skip[g.cur] ? "1回休み（タップで確認）" : "タップで振る";
  return `<div id="stage" class="sugo2 ${S.flip ? "flipped" : ""}">
    ${vBar()}
    ${vRule()}
    ${vBoard()}
    ${vRanks()}
    <div class="dice-dock">
      <button class="die3d ${g.rolling ? "roll" : ""}" id="die" data-act="roll" ${busy || g.rolled ? "disabled" : ""} aria-label="サイコロを振る">${dieFace(g.die)}</button>
      <div class="dice-txt"><span class="who" style="--mc:${colorOf(g.cur)}"><i></i><b>${esc(S.members[g.cur].name)}</b><small>の番</small></span><b>${label}</b></div>
    </div>
  </div>
  ${sheet ? `<div class="sg-sheet-back"></div><div class="sg-sheet ${S.flip ? "flipped" : ""}">
    <div class="deck">${vCard()}</div>
    ${vCoach()}
    ${vControls()}
  </div>` : ""}`;
}

function vResult() {
  const g = S.game;
  sealsAtResult();
  const rows = S.members.map((m, i) => ({ m, i, n: g.pen[i] })).sort((a, b) => b.n - a.n);
  const top = rows[0];
  const tie = rows.filter((r) => r.n === top.n);
  const who = top.n === 0 ? "該当者なし" : tie.length > 2 ? `${tie[0].m.name} ほか${tie.length - 1}人` : tie.map((r) => r.m.name).join("・"); // 22 同点が多い時は「ほか○人」
  const slot = S.anim && top.n > 0 && S.members.length > 2; // 2人やとスロットで回しても意味ないので、すぐ出す
  const even = S.members.length === 2 && tie.length === 2 && top.n > 0; // 2人で同点＝引き分け（戦犯2人・王冠1人にせえへん）
  const rankOf = (n) => 1 + rows.filter((r) => r.n > n).length; // 同点は同じ順位
  const maxN = Math.max(1, top.n);
  // 表彰台：真ん中が1位、左が2位、右が3位
  const podN = Math.min(3, rows.length);
  const order = podN === 3 ? [1, 0, 2] : podN === 2 ? [1, 0] : [0];
  const pod = (k) => {
    const r = rows[k], rk = rankOf(r.n), first = k === 0;
    return `<div class="pod p${Math.min(rk, 3)} ${first ? "first" : ""}" style="--mc:${colorOf(r.i)};--d:${(0.15 + (podN - 1 - k) * 0.35).toFixed(2)}s">
      ${first && !even ? `<div class="pod-skull">${CROWN}${SKULL}</div>` : ""}
      <div class="pod-av"><span class="real">${ini(r.i)}</span>${first && slot ? `<span class="q">？</span>` : ""}</div>
      <b class="pod-nm">${first && slot ? `<span class="q">？？？</span>` : ""}<span class="real">${esc(r.m.name)}</span></b>
      <div class="pod-block"><em>${rk}</em><span>罰${r.n}</span></div>
    </div>`;
  };
  const hero = top.n === 0
    ? `<div class="res-safe">${ANGEL}<b>全員セーフ</b><span>平和すぎる。もう1回いっとく？</span></div>`
    : `<div class="podium n${podN}">${order.map(pod).join("")}</div>
       <div class="mvp" ${slot ? "data-slot" : ""}><small>${even ? "決着つかず" : "MVP（悪い意味で）"}</small><b data-final="${esc(who)}">${slot ? "？？？" : esc(who)}</b><span>罰 ${top.n}回${even ? "ずつ。決着つけるならもう1回" : ""}${tie.length === 1 && whyText(top.i) ? `（${esc(whyText(top.i))}）` : ""}</span></div>`;
  const aw = S.members.length > 1 && !dateOn() ? awards(titles()) : null; // 案30 罰0の時も1人1枚
  const MEDAL = (k) => `<i class="medal" style="--m:${["#ffd23f", "#ff5aa5", "#3ec7ff", "#7be36b", "#ff8a1a", "#b48cff"][k % 6]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2h4l1 5-3 2zM17 2h-4l-1 5 3 2z" fill="currentColor" opacity=".55"/><circle cx="12" cy="15" r="7" fill="var(--m)" stroke="#111214" stroke-width="1.6"/><path d="m12 11 1.2 2.5 2.7.3-2 1.9.6 2.7-2.5-1.4-2.5 1.4.6-2.7-2-1.9 2.7-.3z" fill="#fff"/></svg></i>`;
  return `<div class="result ${slot ? "wait" : ""}">
  <button class="icon-btn res-back" data-act="home" aria-label="遊び方の選択に戻る">${ICON.back}</button>
  <section class="res-hero">
    <div class="rays" aria-hidden="true"></div>
    <p class="res-sub">${esc(modeLine(g))}</p>
    <h1 class="res-head ${top.n === 0 ? "peace" : ""}"><span>${top.n === 0 ? "本日は平和" : even ? "引き分け" : "本日の戦犯"}</span></h1>
    ${hero}
  </section>
  ${vEndCards(aw)}
  ${vNextPick()}
  <div class="res-actions">
    <button class="big again-btn" data-act="again">もう1回<small>同じメンバー・同じ遊び方</small></button>
    <div class="row2"><button class="ghost" data-act="home">${ICON.back}<span>別の遊び方</span></button><button class="ghost share-ghost" data-act="shareOpen">${ICON.share}<span>画像でシェア</span></button></div>
    ${S.shareMsg ? `<p class="note" role="status">${esc(S.shareMsg)}</p>` : ""}
    <button class="ghost qr-btn" data-act="qr">${ICON.share}<span>隣の人にもノリダン（QR）</span></button>
  </div>
  ${vTeamResult()}
  ${vSealNew()}
  ${(() => { const ts = titles().filter((t, k) => !aw?.used.has(k)); return ts.length ? `<h2 class="res-h2">ほかの称号</h2><ul class="titles">${ts.map((t, k) => `<li style="--d:${(0.3 + k * 0.12).toFixed(2)}s">${MEDAL(k)}<div><small>${esc(t.title)}</small><b>${titleNames(t).split("・").map((x) => `<span class="nw">${esc(x)}</span>`).join("・<wbr>")}</b><span>${esc(t.desc)}</span></div></li>`).join("")}</ul>` : ""; })()}
  ${g.mode === "gesture" && g.gs ? `<h2 class="res-h2">ジェスチャーの点数</h2><ul class="ng-list res">${S.members.map((m, j) => ({ m, j })).sort((a, b) => g.gs.score[b.j] - g.gs.score[a.j]).map(({ m, j }) => `<li style="--mc:${colorOf(j)}"><span class="nm"><i></i>${esc(m.name)}</span><b>${g.gs.score[j]}点</b></li>`).join("")}</ul>` : ""}
  ${g.mode === "memory" && g.mm ? `<h2 class="res-h2">神経衰弱の点数</h2><ul class="ng-list res">${S.members.map((m, j) => ({ m, j })).sort((a, b) => g.mm.score[b.j] - g.mm.score[a.j]).map(({ m, j }) => `<li style="--mc:${colorOf(j)}"><span class="nm"><i></i>${esc(m.name)}</span><b>${g.mm.score[j]}点</b></li>`).join("")}</ul>` : ""}
  ${g.mode === "ngword" && g.ng?.words.length ? `<h2 class="res-h2">みんなのNGワード</h2><ul class="ng-list res">${S.members.map((m, j) => `<li style="--mc:${colorOf(j)}"><span class="nm"><i></i>${esc(m.name)}</span><b>${esc(g.ng.words[j])}</b></li>`).join("")}</ul>` : ""}
  <h2 class="res-h2">罰ランキング</h2>
  <ol class="rank">${(top.n === 0 ? [] : rows.filter((r) => r.n > 0)).map((r, k) => `<li style="--mc:${colorOf(r.i)};--w:${(r.n / maxN) * 100}%;--d:${(0.2 + k * 0.06).toFixed(2)}s"><span class="no ${rankOf(r.n) === 1 && r.n > 0 ? "top" : ""}">${rankOf(r.n)}</span><span class="r-av">${ini(r.i)}</span><span class="nm">${esc(r.m.name)}${whyText(r.i) ? `<small>${esc(whyText(r.i))}</small>` : ""}</span><span class="r-bar"><i></i></span><span class="ct">${r.n}</span></li>`).join("")}${(() => { const safe = rows.filter((r) => r.n === 0); return safe.length ? `<li class="rank-safe"><span class="no">${top.n === 0 ? "罰0" : "セーフ"}</span><span class="nm">${safe.map((r) => esc(r.m.name)).join("・")}</span></li>` : ""; })()}</ol>
  ${vPhotos()}
  ${vMeterResult()}
  ${vLeftResult()}
  ${vTallyResult()}
  <p class="tip">${MOON}<span>${esc(resultTip())}</span></p>
  <button class="res-link" data-act="members">メンバーを変える</button>
  </div>`;
}

// 案30 遊び終わりのカード：1人1枚（スクショして持って帰れる大きさ）。デートは2人で1枚「今日のふたり」
function endDate() { const d = new Date(); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; }
const DUO_LINE = ["また遊ぼな", "次は決着つけよ", "今日もおもろかった", "ええ夜やった"];
function vEndCards(aw) {
  const g = S.game;
  if (dateOn()) {
    const [a, b] = g.pen, n0 = S.members[0].name, n1 = S.members[1].name;
    const line = a === b ? (a ? "引き分け。息ぴったり" : "2人ともセーフ。平和") : `${a < b ? n0 : n1}の勝ち`;
    return `<h2 class="res-h2">遊び終わりのカード</h2><div class="end-cards one"><article class="end-card duo" style="--mc:${colorOf(0)};--mc2:${colorOf(1)}">
      <small class="ec-top">今日のふたり<span>${endDate()}</span></small>
      <b class="ec-name">${esc(n0)}<i>&amp;</i>${esc(n1)}</b>
      <p class="ec-title">${esc(line)}</p>
      <p class="ec-desc">${esc(MODE_NAME[g.mode] || "")}・罰 ${esc(n0)} ${a} / ${esc(n1)} ${b}</p>
      <p class="ec-foot">${esc(DUO_LINE[(a * 7 + b * 3 + g.turn) % DUO_LINE.length])}<span>ノリダン</span></p></article></div>`;
  }
  if (!aw) return "";
  return `<h2 class="res-h2">遊び終わりのカード<small>1人1枚。スクショして持って帰ってな</small></h2>
  <div class="end-cards" aria-label="全員のカード">${aw.list.map((x, k) => `<article class="end-card" style="--mc:${colorOf(x.i)};--d:${(0.1 + k * 0.08).toFixed(2)}s">
    <small class="ec-top">${esc(MODE_NAME[g.mode] || "")}<span>${endDate()}</span></small>
    <b class="ec-name">${esc(S.members[x.i].name)}</b>
    <p class="ec-title">${esc(x.title)}</p><p class="ec-desc">${esc(x.desc)}</p>
    <p class="ec-foot">${g.pen[x.i] ? `罰 ${g.pen[x.i]}回・${1 + g.pen.filter((v) => v > g.pen[x.i]).length}位` : "罰なし"}<span>ノリダン</span></p></article>`).join("")}</div>`;
}

// 結果画面のひとこと（豆知識）
const TIPS = ["罰ガチャの天使はだいたい7回に1回", "リベンジ権は罰を食らった人だけのご褒美", "ダブルチャンスは勝てば誰かに罰、負けたら罰2倍", "⋯の「向かい合わせ表示」で机の真ん中に置ける", "20歳以上だけなら、設定から夜モードをオンにできる"];
let tipCache = null;
function resultTip() {
  if (tipCache && tipCache.key === S.game) return tipCache.t;
  const t = "豆知識：" + pick(TIPS);
  tipCache = { key: S.game, t };
  return t;
}
// 結果を1枚の画像にする（インスタのストーリーに貼れる縦長）
// 名前を出さん時は「Aさん」「Bさん」に差し替えて描く（描き終わったら戻す）
async function resultImage() {
  if (!S.shareAnon) return resultImageDraw();
  const orig = S.members.map((m) => m.name);
  S.members.forEach((m, i) => { m.name = `${String.fromCharCode(65 + (i % 26))}さん`; });
  try { return await resultImageDraw(); } finally { S.members.forEach((m, i) => { m.name = orig[i]; }); }
}
function resultImageDraw() {
  const g = S.game, W = 1080, H = 1920;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d");
  const disp = '"Dela Gothic One", "Hiragino Sans", "Yu Gothic", sans-serif';
  const body = '"Zen Kaku Gothic New", "Hiragino Sans", "Yu Gothic", sans-serif';
  const fit = (text, font, size, maxW, min = 28) => { let fs = size; x.font = `${font.replace("@", fs)}`; while (x.measureText(text).width > maxW && fs > min) { fs -= 4; x.font = font.replace("@", fs); } return fs; };
  // 背景：黒地に赤い光、黄色の斜めストライプ、下に水玉
  x.fillStyle = "#111214"; x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(W / 2, 520, 40, W / 2, 520, 900);
  glow.addColorStop(0, "rgba(232,32,42,.42)"); glow.addColorStop(1, "rgba(232,32,42,0)");
  x.fillStyle = glow; x.fillRect(0, 0, W, H);
  x.save(); x.globalAlpha = 0.05; x.fillStyle = "#ffd23f";
  for (let k = -H; k < W + H; k += 120) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 60, 0); x.lineTo(k + 60 - H, H); x.lineTo(k - H, H); x.fill(); }
  x.restore();
  x.save(); x.fillStyle = "rgba(244,244,245,.05)";
  for (let yy = 1500; yy < H; yy += 34) for (let xx = (yy / 34) % 2 ? 17 : 0; xx < W; xx += 34) { x.beginPath(); x.arc(xx, yy, 5 * ((yy - 1500) / 420), 0, Math.PI * 2); x.fill(); }
  x.restore();
  // 上：ロゴ・日付・モード（ストーリーの上の帯に隠れても困らん情報）
  const d = new Date();
  x.fillStyle = "#ffd23f"; x.font = `72px ${disp}`; x.fillText("ノリダン", 90, 170);
  x.fillStyle = "#81858e"; x.font = `900 34px ${body}`;
  const ds = `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
  x.fillText(ds, W - 90 - x.measureText(ds).width, 160);
  x.fillText(`${S.members.length}人・${modeLine(g)}`, 90, 230);
  // タイトル
  x.save(); x.translate(90, 410); x.rotate(-0.04);
  x.font = `150px ${disp}`; x.lineWidth = 14; x.strokeStyle = "#ffd23f"; x.lineJoin = "round"; x.strokeText("本日の戦犯", 0, 0);
  x.fillStyle = "#e21d27"; x.fillText("本日の戦犯", 0, 0);
  x.restore();
  const rows = S.members.map((m, i) => ({ m, i, n: g.pen[i] })).sort((a, b) => b.n - a.n);
  const top = rows[0], tie = rows.filter((r) => r.n === top.n);
  const who = top.n === 0 ? "該当者なし" : tie.length > 2 ? `${tie[0].m.name} ほか${tie.length - 1}人` : tie.map((r) => r.m.name).join("・"); // 22 同点が多い時は「ほか○人」
  // MVPのステッカー（少し傾ける）
  x.save(); x.translate(W / 2, 700); x.rotate(-0.025);
  const cw = W - 180, ch = 380;
  x.fillStyle = "rgba(0,0,0,.5)"; roundRect(x, -cw / 2 + 10, -ch / 2 + 22, cw, ch, 44); x.fill();
  x.fillStyle = "#ffd23f"; roundRect(x, -cw / 2, -ch / 2, cw, ch, 44); x.fill();
  x.lineWidth = 6; x.strokeStyle = "#111214"; x.stroke();
  x.fillStyle = "#111214"; x.font = `900 38px ${body}`; x.fillText("MVP（悪い意味で）", -cw / 2 + 60, -ch / 2 + 84);
  fit(who, `@px ${disp}`, 130, cw - 330, 56); x.fillText(who, -cw / 2 + 60, 40);
  x.font = `900 46px ${body}`; x.fillText(top.n === 0 ? "全員セーフ。平和すぎる" : `罰 ${top.n}回`, -cw / 2 + 60, 120);
  const why = top.n > 0 && tie.length === 1 ? whyText(top.i) : "";
  if (why) { x.fillStyle = "rgba(17,18,20,.6)"; fit(why, `900 @px ${body}`, 30, cw - 120, 20); x.fillText(why, -cw / 2 + 60, 168); }
  // ドクロ（MVPの右上にはみ出す）
  x.save(); x.translate(cw / 2 - 150, -ch / 2 - 30); x.rotate(0.18); x.scale(2.3, 2.3);
  x.fillStyle = "#f4f4f5"; x.strokeStyle = "#111214"; x.lineWidth = 3;
  const skull = new Path2D("M50 6C25 6 10 23 10 45c0 14 8 23 17 27v11c0 4 3 7 7 7h32c4 0 7-3 7-7V72c9-4 17-13 17-27C90 23 75 6 50 6z");
  x.fill(skull); x.stroke(skull);
  x.fillStyle = "#e21d27"; [[33, 47], [67, 47]].forEach(([ex, ey]) => { x.beginPath(); x.ellipse(ex, ey, 11, 12, 0, 0, Math.PI * 2); x.fill(); });
  x.fillStyle = "#111214"; x.fill(new Path2D("M50 58l-6 10h12z"));
  x.beginPath(); [40, 50, 60].forEach((tx) => { x.moveTo(tx, 76); x.lineTo(tx, 90); }); x.stroke();
  x.restore();
  x.restore();
  // ランキング：罰の数をバーで
  const pol = !S.shareAnon && S.photos.some((p) => p.img?.complete && p.img.naturalWidth); // 21 名前を出さん時は顔写真も入れへん
  const ts = pol ? [] : titles().slice(0, 4);
  const maxRows = pol ? 3 : ts.length > 2 ? 5 : ts.length ? 6 : 8; // 22 写真がある時はランキング3人まで
  const maxN = Math.max(1, top.n), rowH = 66;
  let y = 1000;
  x.fillStyle = "#81858e"; x.font = `900 32px ${body}`; x.fillText("罰ランキング", 90, y - 20);
  rows.slice(0, maxRows).forEach((r, k) => {
    const cy = y + k * rowH + 30;
    x.fillStyle = k === 0 && r.n > 0 ? "#e21d27" : "rgba(244,244,245,.12)"; x.beginPath(); x.arc(118, cy - 12, 26, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#f4f4f5"; x.font = `36px ${disp}`; const no = String(k + 1); x.fillText(no, 118 - x.measureText(no).width / 2, cy);
    x.fillStyle = colorOf(r.i); x.beginPath(); x.arc(186, cy - 12, 14, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#f4f4f5"; fit(r.m.name, `900 @px ${body}`, 44, 300, 24); x.fillText(r.m.name, 216, cy);
    const bx = 540, bw = W - 200 - bx;
    x.fillStyle = "rgba(244,244,245,.1)"; roundRect(x, bx, cy - 30, bw, 28, 14); x.fill();
    if (r.n) { x.fillStyle = colorOf(r.i); roundRect(x, bx, cy - 30, Math.max(28, (bw * r.n) / maxN), 28, 14); x.fill(); }
    x.fillStyle = "#f4f4f5"; x.font = `52px ${disp}`; const sN = String(r.n); x.fillText(sN, W - 90 - x.measureText(sN).width, cy + 4);
  });
  if (rows.length > maxRows) { x.fillStyle = "#81858e"; x.font = `900 30px ${body}`; x.fillText(`ほか${rows.length - maxRows}人`, 216, y + maxRows * rowH + 24); }
  y += Math.min(rows.length, maxRows) * rowH + (rows.length > maxRows ? 56 : 30);
  if (pol) drawPolas(x, y + 50, W);
  // 称号のバッジ
  if (ts.length) {
    y += 30;
    x.fillStyle = "#ffd23f"; x.font = `48px ${disp}`; x.fillText("称号", 90, y);
    y += 26;
    const w = (W - 200) / 2;
    ts.forEach((t, k) => {
      const cx = 90 + (k % 2) * (w + 20), cy = y + Math.floor(k / 2) * 142;
      x.fillStyle = "rgba(244,244,245,.08)"; roundRect(x, cx, cy, w, 124, 24); x.fill();
      x.strokeStyle = "rgba(255,210,63,.45)"; x.lineWidth = 3; x.stroke();
      x.fillStyle = "#ffd23f"; fit(t.title, `900 @px ${body}`, 32, w - 56, 20); x.fillText(t.title, cx + 28, cy + 48);
      const nmz = titleNames(t);
      x.fillStyle = "#f4f4f5"; fit(nmz, `900 @px ${body}`, 46, w - 56, 24); x.fillText(nmz, cx + 28, cy + 102);
    });
  }
  // 下：アプリ名（ストーリーの下の帯の上に収まる位置）
  x.fillStyle = "rgba(244,244,245,.18)"; x.fillRect(90, H - 210, W - 180, 3);
  x.fillStyle = "#f4f4f5"; x.font = `52px ${disp}`; x.fillText("ノリダン", 90, H - 128);
  x.fillStyle = "#81858e"; x.font = `900 32px ${body}`; x.fillText("ノリで盛り上がる、集まりのゲーム", 360, H - 140);
  drawCapsule(x, W - 140, H - 150, 46); // 案26 すみに罰ガチャのカプセル（ノリダンの看板）
  return new Promise((res) => cv.toBlob(res, "image/png"));
}
// 案26 罰ガチャのカプセル（アイコンと同じ絵）：上が黄色、下がピンクに「罰」、斜めの継ぎ目
function drawCapsule(x, cx, cy, r) {
  x.save(); x.translate(cx, cy); x.rotate(-22 * Math.PI / 180);
  x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fillStyle = "#ff4f8b"; x.fill();
  x.beginPath(); x.arc(0, 0, r, Math.PI, Math.PI * 2); x.fillStyle = "#ffd23f"; x.fill();
  x.lineWidth = r * 0.08; x.strokeStyle = "#111214"; x.beginPath(); x.moveTo(-r, 0); x.lineTo(r, 0); x.stroke();
  x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke();
  x.fillStyle = "#111214"; x.font = `900 ${Math.round(r * 0.8)}px sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("罰", 0, r * 0.48);
  x.restore();
}
function roundRect(x, l, t, w, h, r) {
  x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath();
}
// 結果の画像シェア用のシート：プレビュー・名前を出す/出さん・保存・LINEなどで送る
function vShareSheet() {
  return `<div class="sheet-back" data-act="shareClose">
    <div class="sheet share-sheet" role="dialog" aria-label="画像でシェア" data-stop>
      <div class="sheet-grip"></div>
      <h2>結果を画像にする</h2>
      <div class="share-prev">${S.sharePrev ? `<img src="${S.sharePrev}" alt="できる画像のプレビュー（縦長）">` : S.sharePrev === "err" ? vEmpty("err", "画像にできへんかった", "もう1回押すか、スクショで撮ってな", `<button class="ghost" data-act="shareRetry">もう1回</button>`) : `<div class="sk-img" role="status" aria-label="画像を作ってる"><i class="sk-bar"></i></div>`}</div>
      <div class="it-mode share-anon" role="group" aria-label="名前">${[[false, "名前を出す", "みんなの名前そのまま"], [true, "名前を出さん", "Aさん・Bさんにする"]].map(([v, t, sub]) => `<button data-act="shareAnon" data-v="${v}" aria-pressed="${!!S.shareAnon === v}"><b>${t}</b><small>${sub}</small></button>`).join("")}</div>
      <button class="big" data-act="share" data-v="save">画像にして保存</button>
      <button class="ghost" data-act="share" data-v="send">LINEなどで送る</button>
      ${S.shareMsg ? `<p class="note" role="status">${esc(S.shareMsg)}</p>` : ""}
      <button class="ghost" data-act="shareClose">閉じる</button>
    </div>
  </div>`;
}
async function sharePreview() {
  S.sharePrev = "";
  try {
    const blob = await resultImage();
    const r = new FileReader();
    S.sharePrev = await new Promise((res) => { r.onload = () => res(r.result); r.readAsDataURL(blob); });
  } catch { S.sharePrev = "err"; }
  if (S.shareSheet) render();
}
async function shareResult(how = "send") {
  const blob = await resultImage();
  const name = `noridan-${new Date().toISOString().slice(0, 10)}.png`;
  const say = (m) => { S.shareMsg = m; render(); };
  try {
    const dl = window.claude?.use ? await window.claude.use("downloads") : null;
    if (dl) { await dl.save({ filename: name, data: blob }); say("保存したで。ストーリーに貼ってな"); return; }
  } catch (e) { if (e?.code === "declined") return; }
  try {
    const file = new File([blob], name, { type: "image/png" });
    if (how === "send" && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: "本日の戦犯" }); return; }
  } catch { return; }
  // 共有できへんブラウザ（パソコン等）は画像をダウンロード
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    say("画像を保存したで"); return;
  } catch {}
  say("この画面では保存できへんかった。スクショで撮ってな");
}

// ---------- render ----------
// 画面を描き直す時、前と同じ形の所はそのまま残して、変わった所だけ書きかえる（全部入れ替えると、アニメが最初から再生されたり、
// スクロールが一番上に戻ったり、タブの横スクロールが左端に飛んだりしてチラつく）。並びが変わった所・タグや id・遊び方（data-m）が違う所は作り直す
const ZW_RE = /[​⁠]/g, ZW_ANY = /[​⁠]/;
let morphDirty = null; // 字が変わった文のかたまり（あとで改行を入れ直す）
function wrapBlock(el) { let b = el; while (b && b.parentElement && WRAP_INLINE.test(b.tagName)) b = b.parentElement; return b; }
function morphKids(old, neu) {
  const a = [...old.childNodes].filter((x) => !(x.nodeType === 1 && x.dataset.fx)), b = [...neu.childNodes]; // 動きの途中で足した飾り（タブの黄色い丸など）は描き直しで消さへん
  let changed = a.length !== b.length;
  for (let i = 0; i < b.length; i++) {
    const o = a[i], n = b[i];
    if (!o) { old.appendChild(n); continue; }
    if (o.nodeType !== n.nodeType || (o.nodeType === 1 && (o.tagName !== n.tagName || o.id !== n.id || o.dataset.m !== n.dataset.m))) { old.replaceChild(n, o); changed = true; continue; }
    if (o.nodeType !== 1) { if (o.nodeValue.replace(ZW_RE, "") !== n.nodeValue.replace(ZW_RE, "")) { o.nodeValue = n.nodeValue; changed = true; } continue; } // 改行用の見えへん字は無視して比べる
    morphEl(o, n);
  }
  for (let i = a.length - 1; i >= b.length; i--) a[i].remove();
  if (changed && morphDirty) morphDirty.add(wrapBlock(old));
}
function morphEl(o, n) {
  if (o.tagName === "CANVAS" && o.dataset.on) return; // お絵かき中の絵は消さへん
  for (const at of [...o.attributes]) if (!n.hasAttribute(at.name)) o.removeAttribute(at.name);
  const pillOn = o.classList.contains("pill-on");
  for (const at of [...n.attributes]) if (o.getAttribute(at.name) !== at.value) o.setAttribute(at.name, at.value);
  if (pillOn && n.getAttribute("aria-selected") === "true") o.classList.add("pill-on"); // 丸がすべってる途中のタブは、そのまま
  if (o.tagName === "INPUT" || o.tagName === "TEXTAREA" || o.tagName === "SELECT") { if (o.value !== n.value) o.value = n.value; if (o.checked !== n.checked) o.checked = n.checked; }
  if (o.tagName === "TEXTAREA") return;
  morphKids(o, n);
}
function morph(root, html) {
  const t = document.createElement("template");
  t.innerHTML = html;
  morphDirty = new Set();
  morphKids(root, t.content);
  // 字が変わった文は、かたまりごと改行の印を消して jaWrap で最初から入れ直す（一部だけ入れ直すと切れ目がずれる）
  for (const blk of morphDirty) {
    const w = document.createTreeWalker(blk, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) if (ZW_ANY.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(ZW_RE, "");
  }
  morphDirty = null;
}
// 前に描いた HTML と同じなら何もしない。同じ画面のままなら変わった所だけ。画面が変わる時・演出つきの時は全部入れ替える
function paint(root, html, keep) {
  if (root._html === html && keep) return;
  if (keep && root._html !== undefined) morph(root, html); else root.innerHTML = html;
  root._html = html;
}
document.documentElement.lang = "ja"; // 日本語の改行ルール（小さい「ッ」などを行頭に置かへん）を効かせる
const app = document.getElementById("app");
const overlay = document.getElementById("overlay");
let lastSoundKey = "";
// 画面ごとの描き方（新しい遊び方はここと MODE_NAME に足す）
const VIEWS = { chin: () => vChin(), sessha: () => vSessha(), gyaku: () => vGyaku(), dare: () => vDare(), hint: () => vHint(), round3: () => vRound3(), dotchi: () => vDotchi(), donohen: () => vDonohen(), nazo: () => vNazo(), icchi: () => vIcchi(), door: () => vDoor(), ogiri: () => vOgiri(), kata: () => vKata(), aru: () => vAru(), hiso: () => vHiso(), jiko: () => vJiko(), king: () => vKing(), draw: () => vDraw(), whack: () => vWhack(), deko: () => vDeko(), doubt: () => vDoubt(), quiz: () => vQuiz(), face: () => vFace(), hug: () => vHug(), tickle: () => vTickle(), blind: () => vBlind(), pocky: () => vPocky(), home: () => vHome(), odai: () => vOdai(), sugoroku: () => vSugo(), memory: () => vMemory(), ito: () => vIto(), gesture: () => vGesture(), homeru: () => vHomeru(), ngword: () => vNg(), vote: () => vVote(), wolf: () => vWolf(), pittari: () => vPittari(), tilt: () => vTilt(), shake: () => vShake(), stop: () => vStop(), rtap: () => vRtap(), yama: () => vYama(), nyok: () => vNyok(), bpass: () => vBpass(), hilo: () => vHilo(), reflex: () => vReflex(), voice: () => vVoice() };
function render(anim) {
  const sc = S.screen;
  const onStage = isStage(sc);
  if (onStage) resumeSave();
  document.body.classList.toggle("dim", !!S.dim);
  // スマホの「戻る」で遊びの途中からサイトを出てしまわんように、遊び中だけ履歴を1つ足しとく
  try {
    if (onStage && !S._gh) { history.pushState({ nd: 1 }, ""); S._gh = true; }
    else if (!onStage && S._gh) { S._gh = false; S._skipPop = true; history.back(); }
  } catch {}
  document.body.dataset.level = S.level;
  document.body.classList.toggle("stage", onStage);
  document.body.dataset.sc = sc; // 32 横向きの時に「縦にしてな」を出すのに使う
  if (S.game?.mode !== "tilt" && tiltHeatNow > 0) tiltHeat(0);
  if (vcMic.stream && S.screen !== "voice" && S.screen !== "gyaku") vcRelease(); // 声デカ・逆さまものまねを出たらマイクを止める
  if (S.screen !== "gyaku" && (gyA || gyB || gyRec)) gyDrop(); // 声と写真は、その遊びを出たら消す
  if (S.screen !== "sessha" && ssPic) ssDrop();
  if (onStage) document.body.style.setProperty("--pc", S.game.doer >= 0 ? colorOf(S.game.doer) : modeFrame());
  // 夜お題の間だけ照明が落ちてネオン看板に。ホームも夜モード中はネオン
  const c = onStage ? S.game.card : null;
  const vtNight = sc === "vote" && S.game.vt.phase !== "batsu" ? S.game.vt.night : false; // 投票の夜の質問もネオンに
  const neon = !!(c && c.yoru && S.game.phase !== "batsu") || !!vtNight;
  document.body.classList.toggle("neon", neon);
  // 画面の外側（下のホームバーの所など）も同じ色にして、黒い帯が出んようにする
  document.documentElement.style.backgroundColor = getComputedStyle(document.body).getPropertyValue("--bg").trim() || "";
  document.body.classList.toggle("night-home", sc === "home" && !!(S.night || S.nightAsk));
  document.body.classList.toggle("deep", (neon && (vtNight ? vtNight === "shinya" : c.kind?.includes("深夜"))) || (sc === "home" && (S.nightAsk ? S.nightAsk === "shinya" : S.night === "shinya")));
  clockHold(onStage && !!(S.menu || S.sheet || S.rules || S.scores || S.ruleSheet || S.inout || S.away));
  S.anim = !!anim;
  S.gIntro = false;
  S.spinWait = false;
  document.body.dataset.tod = sc === "home" && !S.night ? todNow()?.k || "" : "";
  // 画面が変わった時だけスライドして入ってくる
  const key = sc === "home" ? (S.nightAsk ? "night" : "home" + S.step) : sc;
  const ORDER = { home1: 0, night: 1, home2: 1, result: 3, ...Object.fromEntries(Object.keys(MODE_NAME).map((m) => [m, 2])) };
  const moved = S.navKey && S.navKey !== key;
  const dir = moved && ORDER[key] < ORDER[S.navKey] ? "back" : "fwd";
  S.navFrom = S.navKey; S.navKey = key;
  if (S.hold && S.hold.sc !== sc) { clearTimeout(S.holdT); S.hold = null; }
  // 番の交代：前の札を写しとって、新しい札が来る間に横へ飛ばす
  const gm = onStage ? S.game : null;
  let dealGhost = null;
  if (sc === "odai" && gm?.dealFly) {
    const old = document.getElementById("card");
    if (old) { const r = old.getBoundingClientRect(); dealGhost = old.cloneNode(true); dealGhost.removeAttribute("id"); dealGhost.classList.remove("in", "deal", "shake"); dealGhost.classList.add("deal-out"); Object.assign(dealGhost.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }); }
    gm.dealFly = false;
  }
  // ゲーム中は同じ中身なら触らん（メニューや設定を開け閉めした時に裏で札が描き直されへんように）。ホームと結果は変わった所だけ書きかえる
  { const html = onStage && S.hold ? vHold() : (VIEWS[sc] || vResult)();
    if (moved || anim) { app.innerHTML = html; app._html = html; } else paint(app, html, true); }
  if (sc === "odai" && gm?.deal && !gm.intro) {
    gm.deal = false; // 次の再描画ではもう出さへん
    document.body.classList.add("dealing"); clearTimeout(S.dealT);
    S.dealT = setTimeout(() => document.body.classList.remove("dealing"), 1100); // 渡す人の押しまちがい防止
    if (dealGhost) { document.body.appendChild(dealGhost); setTimeout(() => dealGhost.remove(), 600); }
  }
  jaWrap(app); fitNames(app);
  rvSetup(anim);
  drSetup();
  if (moved) { app.classList.remove("enter-fwd", "enter-back"); void app.offsetWidth; app.classList.add("enter-" + dir); window.scrollTo(0, 0); if (mvFrom && S.navFrom === "home" + 2 && key !== "home2" && dir === "fwd") mvExpand("fwd"); else if (mvFrom && key === "home2" && dir === "back") { mvExpand("back"); mvFrom = null; } }
  if (anim && sc === "result") countUpRank(app);
  // 上に出る画面（設定・メニューなど）は、同じものを開いたままなら変わった所だけ書きかえる。下から出てくる動きを毎回やり直さへん・スクロールも上に戻さへん
  { const kind = S.inout && onStage ? "inout" : S.kanji ? "kanji" : S.prl ? "prl" : S.qr ? "qr" : S.shareSheet ? "share" : S.sheet ? "sheet" : S.menu ? "menu" : S.scores && onStage ? "scores" : S.bombLook && onStage ? "bomb" : S.ruleSheet && onStage ? "ruleSheet" : S.rules ? "rules" : "";
    const V = { inout: vInout, kanji: vKanji, prl: vPrl, qr: vQr, share: vShareSheet, sheet: vSheet, menu: vMenu, scores: vScores, bomb: vBombLook, ruleSheet: vRuleSheet, rules: vRules };
    const html = kind ? V[kind]() : "";
    const reopen = kind === "sheet" && overlay._kind !== "sheet";
    paint(overlay, html, !!kind && overlay._kind === kind); overlay._kind = kind;
    if (reopen && S.sheetY) { const sh = overlay.querySelector(".sheet"); if (sh) sh.scrollTop = S.sheetY; } } // 設定を開き直した時も、前に触ってた所から
  jaWrap(overlay); fitNames(overlay);
  if (onStage) { fixHeight(); fitCard(); fitIntro(); if (sc === "sugoroku") sgFit(); }
  if (anim) { window.scrollTo(0, 0); cue(); if (S.gIntro) { clearTimeout(S.speakT); S.speakT = setTimeout(speakNow, GACHA_T * 1000); } else speakNow(); postFx(); }
  if (!onStage && sc !== "result") stopSpeak();
  bigLayout();
  syncWake();
  const f = document.getElementById("addForm");
  if (f) f.addEventListener("submit", onAdd);
  const rf = document.getElementById("renameForm");
  if (rf) rf.addEventListener("submit", onRename);
}
// 日本語の文を「読みやすい切れ目」にだけ折り返す。BudouX で文節に分けたあと、読みにくい切れ目をつぶして、折り返し位置（ゼロ幅スペース）を入れる。
// 文ごとに（名前の <mark> や <b> をまたいで）まとめて分けるので、「、」や助詞だけ行頭に残ったり、名前が割れたりしにくい。
// CSS の word-break: keep-all とセット。短い文字・入力欄・絵は触らへん
const JA_RE = /[぀-ヿ一-鿿]/;
const WRAP_INLINE = /^(MARK|B|I|EM|STRONG|SPAN|SMALL|U|S)$/;
const WRAP_CLOSE = /^[？！?!。、，．」』）〕…ー～〜]/;
const WRAP_UNIT = /^[秒回個つ周°％%分円人枚年度日時間件杯本問番歳]/;
const WRAP_TAIL = /^[とをにがはもでへのや]|^(って|から|まで|より|だけ|など|ほど|ので|のに|けど)/;
// chunks（文節の配列）を読みやすい単位にまとめ直す。cap = 1行に入る文字数の目安
function jaMerge(parts, cap) {
  const vis = (s) => [...s.replace(/[、。，．！？!?」』）〕…ー～〜\s]/g, "")].length;
  const a = [], q = [...parts];
  while (q.length) {
    let p = q.shift();
    const prev = a[a.length - 1];
    if (prev !== undefined) {
      const m = p.match(WRAP_CLOSE);
      if (m) { a[a.length - 1] += m[0]; if (p.length > m[0].length) q.unshift(p.slice(m[0].length)); continue; } // 「？」「、」「」」だけの切れ端は前にくっつける
      if (/^(へん|ど[、。]?$)/.test(p)) { a[a.length - 1] += p; continue; }                                    // 関西弁の「〜へん」
      if (/\d$/.test(prev) && WRAP_UNIT.test(p)) { a[a.length - 1] += p; continue; }                           // 10|秒間 を割らん
      if (/[」』）]$/.test(prev) && WRAP_TAIL.test(p)) { a[a.length - 1] += p; continue; }                      // 「…」|と言う を割らん
    }
    a.push(p);
  }
  // かぎ括弧の中身は、1行に入る長さなら1かたまり（「さすが|やわ」「結婚してくださ|い」を割らん）。入らんほど長いなら文節のまま
  const out = []; let buf = null;
  for (const p of a) {
    if (buf === null) { const i = p.lastIndexOf("「"); if (i >= 0 && !p.includes("」", i)) { buf = [p]; continue; } out.push(p); }
    else { buf.push(p); const j = buf.join(""); if (j.includes("」", j.lastIndexOf("「"))) { const q = j.length - j.lastIndexOf("「"); if (q <= cap + 2) out.push(j); else out.push(...buf); buf = null; } }
  }
  if (buf !== null) out.push(...buf);
  // 1字だけの切れ端と、最後の1〜2字（「は？」「つぐ」「OK」）は隣とくっつける。読点・句点で終わる切れ端はそのまま独立
  const r = [];
  for (let k = 0; k < out.length; k++) {
    const p = out[k], last = k === out.length - 1;
    if (r.length && last && vis(p) <= 2) { r[r.length - 1] += p; continue; }
    if (vis(p) <= 1 && !/[、。！？!?]$/.test(p)) { if (!last) { out[k + 1] = p + out[k + 1]; continue; } if (r.length) { r[r.length - 1] += p; continue; } }
    r.push(p);
  }
  while (r.length > 1 && vis(r[r.length - 1]) <= 3 && !/[、。]$/.test(r[r.length - 2]) && r[r.length - 2].length + r[r.length - 1].length <= cap) r.splice(r.length - 2, 2, r[r.length - 2] + r[r.length - 1]);
  // 1行に入らんほど長い切れ端は、行に入る長さで割る。割る所は「助詞の後ろ」「カタカナ→ひらがな」「ひらがな→漢字・カタカナ」の変わり目か「閉じかっこの後ろ」（漢字→ひらがなは、後ろにひらがなが3字以上続く時だけ「無視／したことある」。「言／う」「変／わる」にはせえへん）。
  // 「？」「。」「」」・小さい字・のばし棒の前と、最後の1字の前では割らへん（12/22「なのは／？」「マッチングアプ／リ」の直し）
  const fin = [];
  const ok = (p, i) => i >= 2 && p.slice(i).replace(/[、。，．？！?!」』）…]+$/, "").length >= 2 && !/[、。，．？！?!」』）〕…ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ]/.test(p[i]) &&
    ((/[をにがはでともへの]/.test(p[i - 1]) && /[一-龥ァ-ヶー0-9A-Za-z]/.test(p[i - 2])) || (/[ァ-ヶー]/.test(p[i - 1]) && /[ぁ-ゖ]/.test(p[i])) || (/[ぁ-ゖ]/.test(p[i - 1]) && /[一-龥ァ-ヶ]/.test(p[i])) || (/[一-龥]/.test(p[i - 1]) && /[ァ-ヶ]/.test(p[i])) || (/[ァ-ヶー]/.test(p[i - 1]) && /[一-龥]/.test(p[i])) || (/[一-龥]/.test(p[i - 1]) && /^[ぁ-ゖ]{3}/.test(p.slice(i))) || /[」』）]/.test(p[i - 1]));
  for (const p of r) {
    if (p.length <= cap) { fin.push(p); continue; }
    let st = 0, cand = -1;
    for (let i = 1; i <= p.length; i++) {
      if (i < p.length && i > st && ok(p, i)) cand = i;
      if (i - st > cap && cand > st) { fin.push(p.slice(st, cand)); st = cand; cand = -1; }
    }
    fin.push(p.slice(st));
  }
  return fin;
}
// 12/22 名前の札・チップで長い名前が「けんた…」と切れる時は、まず字を小さくして入れる（12pxまで。それでも入らん時だけ…）
const FIT_SEL = ".pen-tile .nm, .vc-name, .sk-nm, .roul-chip b, .who b, .meta .kind, .mem-chip .mc-name";
function fitNames(root) {
  if (!root) return;
  for (const el of root.querySelectorAll(FIT_SEL)) {
    if (el.style.fontSize) el.style.fontSize = "";
    if (!el.clientWidth || el.scrollWidth <= el.clientWidth + 1) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize) || 16;
    el.style.fontSize = Math.max(12, Math.floor(fs * el.clientWidth / el.scrollWidth * 10) / 10) + "px";
  }
}
const WRAP_MEMO = new Map();
function jaWrap(root) {
  if (!root || !window.BUDOUX) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (!JA_RE.test(n.nodeValue) || /[\u200b\u2060]/.test(n.nodeValue) || n.parentElement?.closest("textarea,script,style,svg,.no-bx") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const blocks = new Map(); let n;
  while ((n = w.nextNode())) {
    let b = n.parentElement;
    while (b && b !== root && WRAP_INLINE.test(b.tagName)) b = b.parentElement;
    if (!blocks.has(b)) blocks.set(b, []);
    blocks.get(b).push(n);
  }
  for (const [blk, nodes] of blocks) {
    const S = nodes.map((t) => t.nodeValue).join("");
    if (S.length < 7) continue;
    // 12/22 字の大きさは中の字（<b>や<small>）の一番大きいので、幅は内側（余白を引く）で測る。前はかたまりの外側で測ってたので、1行に入る字数を多く見てた
    const bs = getComputedStyle(blk);
    const fs = Math.max(...nodes.map((t) => parseFloat(getComputedStyle(t.parentElement || blk).fontSize) || 0), parseFloat(bs.fontSize) || 16);
    const boxW = (el) => { while (el && el !== blk && getComputedStyle(el).display === "inline") el = el.parentElement; el = el || blk; const s = getComputedStyle(el); return el.clientWidth - (parseFloat(s.paddingLeft) || 0) - (parseFloat(s.paddingRight) || 0); };
    const cw = Math.min(...nodes.map((t) => boxW(t.parentElement)).filter((w) => w > 0), boxW(blk) || 1e9);
    const ls = parseFloat(bs.letterSpacing) || 0;
    const cap = cw > 0 ? Math.max(4, Math.floor(cw / (fs + ls))) : 99;   // 1行に入る文字数の目安（字間も入れる）
    const P = nodes.map((t) => (t.parentElement?.closest("mark") && t.nodeValue.length >= 2 ? "名".repeat(t.nodeValue.length) : t.nodeValue)).join(""); // 名前は「名名名」にして分ける（名前の中で分けられんように）
    const key = cap + "|" + P;   // 15 同じ文と幅なら切れ目は同じ → 覚えておいて BudouX を何回も回さへん
    let parts = WRAP_MEMO.get(key);
    if (!parts) { parts = jaMerge(window.BUDOUX.parse(P), cap); if (WRAP_MEMO.size > 800) WRAP_MEMO.clear(); WRAP_MEMO.set(key, parts); }
    const cut = new Set(); let pos = 0;
    for (let k = 0; k < parts.length - 1; k++) { pos += parts[k].length; cut.add(pos); }
    let off = 0;
    nodes.forEach((t, idx) => {
      const v = t.nodeValue, inName = !!t.parentElement?.closest("mark"); let res = "";
      for (let i = 0; i < v.length; i++) {
        if (cut.has(off + i) && !inName && !/[、。，．？！?!」』）]/.test(v[i])) res += "\u200b";   // 名前（mark）の中では切らへん。「。」「？」の前でも切らへん（12/22）
        else if (i > 0 && ((/[」』）]/.test(v[i - 1]) && WRAP_TAIL.test(v.slice(i))) || /[〜～・]/.test(v[i - 1]))) res += "\u2060"; // 「…」と の間はブラウザ標準でも折れるので、糊（WJ）で止める
        else if (i > 0 && /[、。，．？！?!」』）]/.test(v[i]) && !/[\s\u200b\u2060]/.test(v[i - 1])) res += "\u2060"; // 12/22 「？」「」」「。」だけが次の行に落ちんように、前の字とくっつける（はみ出す時の折り返しでも）
        res += v[i];
      }
      // 次のノードの頭が切れ目で、そっちが名前の中なら、こっちの最後に置く
      if (cut.has(off + v.length) && nodes[idx + 1]?.parentElement?.closest("mark") && !inName) res += "\u200b";
      off += v.length;
      if (res !== v) t.nodeValue = res;
    });
  }
}
// 1人ずつ出す演出の準備：ボタンも全部出てから押せるように。描き直しの時（anim なし）は最初から全部出しとく
function rvSetup(anim) {
  clearTimeout(S.rvT); S.rvFn = null; (S.rvTicks || []).forEach(clearTimeout); S.rvTicks = [];
  const rv = app.querySelector("[data-rv]"), st = document.getElementById("stage");
  if (!rv || !st) return;
  if (!anim) { st.classList.add("rv-skip"); return; }
  const total = +rv.dataset.rv;
  st.querySelectorAll(":scope > .big, :scope > .row2, :scope > .ghost, :scope > .hint").forEach((el) => { el.classList.add("rv-late"); el.style.setProperty("--d", total + "s"); });
  // 行が出るたびにカチッ、罰の人でドカン
  S.rvTicks = [...rv.querySelectorAll(".rv-item")].filter((el) => !el.classList.contains("lose")).map((el) => setTimeout(() => play("tick"), parseFloat(el.style.getPropertyValue("--d")) * 1000));
  const lose = rv.querySelector(".rv-item.lose");
  if (lose) {
    S.rvFn = () => { S.rvFn = null; boomFlash(); play("boom"); };
    S.rvT = setTimeout(() => S.rvFn && S.rvFn(), parseFloat(lose.style.getPropertyValue("--d")) * 1000);
  }
}
function rvSkip() {
  const st = document.getElementById("stage"); if (!st || st.classList.contains("rv-skip")) return;
  st.classList.add("rv-skip");
  (S.rvTicks || []).forEach(clearTimeout); S.rvTicks = [];
  clearTimeout(S.rvT); if (S.rvFn) S.rvFn();
}
// 描画のあとに動かす演出（票の数え上げ・結果発表のドラムロール）
function postFx() {
  (S.fxTs || []).forEach(clearTimeout); S.fxTs = [];
  const later = (fn, ms) => S.fxTs.push(setTimeout(fn, ms));
  // 票の数え上げ：1票ずつランダムな順に、ポン、ポン
  const ul = app.querySelector(".vbars.count");
  if (ul) {
    const lis = [...ul.children], max = +ul.dataset.max || 1;
    const seq = [];
    lis.forEach((li, k) => { for (let j = 0; j < +li.dataset.v; j++) seq.push(k); });
    for (let a = seq.length - 1; a > 0; a--) { const b = Math.floor(Math.random() * (a + 1)); [seq[a], seq[b]] = [seq[b], seq[a]]; }
    const step = voteStep(seq.length) * 1000, cnt = lis.map(() => 0);
    seq.forEach((k, j) => later(() => {
      cnt[k]++;
      const li = lis[k];
      li.querySelector("b").textContent = cnt[k];
      li.querySelector(".bar i").style.setProperty("--w", `${(cnt[k] / max) * 100}%`);
      li.classList.remove("hit"); void li.offsetWidth; li.classList.add("hit");
      play("tick");
    }, 300 + j * step));
    later(() => { ul.classList.add("done"); play("warn"); vib([30, 30, 60]); }, 300 + seq.length * step + 150);
  }
  // 結果発表：戦犯の名前がスロットみたいに回って、止まったら揺れて紙吹雪
  const slot = app.querySelector(".mvp[data-slot]");
  if (slot) {
    const b = slot.querySelector("b"), final = b.dataset.final, names = S.members.map((m) => m.name);
    const T = 2.4;
    play("drumroll");
    let t = 0, k = 0;
    while (t < T * 1000) { const nm = names[k % names.length]; later(() => { b.textContent = nm; }, t); t += 60 + (t / (T * 1000)) ** 2 * 260; k++; }
    later(() => { b.textContent = final; slot.classList.add("landed"); app.querySelector(".result")?.classList.add("landed"); confetti(); vib([60, 40, 120]); }, T * 1000);
    // 戦犯がおったらブーイングと笑い声（該当者なしは拍手がわりのファンファーレ）
    if (Math.max(0, ...(S.game?.pen || [0])) > 0) { later(() => play("boo"), T * 1000 + 450); later(() => play("laugh"), T * 1000 + 1100); }
    else later(() => play("fanfare"), T * 1000 + 450);
  }
}
// 案56 紙吹雪は画面の上の方だけ・2秒で消える。動きを減らす設定の人には出さへん
function confetti(cols = ["#ffd23f", "#ff5aa5", "#3ec7ff", "#7be36b", "#ff8a1a", "#e21d27", "#b48cff"], count = 56) {
  if (!S.anim || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div");
  box.className = "confetti";
  box.setAttribute("aria-hidden", "true");
  box.innerHTML = Array.from({ length: count }, (_, k) => `<i style="left:${(Math.random() * 100).toFixed(1)}%;background:${cols[k % cols.length]};--x:${((Math.random() * 2 - 1) * 90).toFixed(0)}px;--r:${(Math.random() * 540 - 270).toFixed(0)}deg;--t:${(1.2 + Math.random() * 0.5).toFixed(2)}s;--d:${(Math.random() * 0.3).toFixed(2)}s;width:${(6 + Math.random() * 6).toFixed(0)}px;height:${(10 + Math.random() * 8).toFixed(0)}px"></i>`).join("");
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2100);
}

// 罰が決まった瞬間：情けない音＋フチが赤く光る／ラッキーはキラキラ＋金の紙吹雪。
// 同じ人が続けて罰やったら「2連続！」。ガチャのマシンが回る時は、カプセルが割れてから
const cuedGacha = new WeakSet();
function batsuCue() {
  const g = S.game, gs = g.gacha || [];
  if (!gs.length || S.spinWait) return ""; // 振ってガチャの待ちの間は鳴らさへん
  const lucky = gs.every((x) => x.lucky), intro = S.gIntro, cap = capOf(gs);
  if (intro) play(lucky ? "lucky" : "pop"); // ガラガラ → パカッ
  else if (lucky) play("lucky");
  // 連続で罰の人を数える（描き直しで2回数えへんように）
  let streak = null, say = null;
  if (!cuedGacha.has(gs)) {
    cuedGacha.add(gs);
    const losers = gs.filter((x) => !x.lucky).map((x) => x.i);
    g.stk = S.members.map((_, i) => (losers.includes(i) ? ((g.stk && g.stk[i]) || 0) + 1 : 0));
    const top = losers.filter((i) => g.stk[i] >= 2).sort((a, b) => g.stk[b] - g.stk[a])[0];
    if (top != null) streak = { i: top, n: g.stk[top] };
    say = jikkyoPick(gs, streak);
  }
  // 案1 盛り上がる瞬間は3段：ふつう（セーフ）＜罰確定（画面全体が赤く光る・ハンコ・強い振動）＜レア（天使・レアのカプセル：金色が2回光る・ファンファーレ・紙吹雪）
  const rare = lucky || !!CAP_LABEL[cap.c];
  const fx = () => {
    if (lucky) { play("kira"); goldFx(); }
    else { play(Math.random() < 0.5 ? "sad" : "chin"); quakeFx(); hitFx(); }
    if (rare) { tierFlash(); S.cueTs.push(setTimeout(() => play("fanfare"), 250)); if (!lucky) goldFx(); }
    if (streak) S.cueTs.push(setTimeout(() => streakFx(streak), 700));
    if (say) S.cueTs.push(setTimeout(() => hostSay(say), streak ? 2700 : 900));
  };
  if (intro && CAP_LABEL[cap.c]) S.cueTs.push(setTimeout(rareFlash, 760));
  if (intro) S.cueTs.push(setTimeout(fx, GACHA_T * 1000 + 60)); else fx();
  return "";
}
// 罰：フチが赤く光る（罰ガチャの画面は揺らさへん）
function quakeFx() {
  const el = document.createElement("div");
  el.className = "redflash"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<i class="rf-full"></i><b class="rf-stamp">罰</b>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 900);
  vib([60, 40, 120]);
}
// 案28 「罰+1」が札の真ん中から、その人の顔アイコンへ飛ぶ。着いたら数字がポン
function flyPlus(list, gs) {
  const card = document.getElementById("card");
  if (!card || !isStage(S.screen) || S.game?.gacha !== gs || S.game.phase !== "batsu") return;
  S.flyLanded = gs;
  const c = card.getBoundingClientRect();
  list.forEach((i, k) => {
    const av = document.querySelector(`.av[data-fly="${i}"]`) || document.querySelector(".av.more");
    const el = document.createElement("b");
    el.className = "fly-plus"; el.setAttribute("aria-hidden", "true"); el.textContent = "罰 +1";
    el.style.left = c.left + c.width / 2 + "px"; el.style.top = c.top + c.height * 0.42 + "px";
    document.body.appendChild(el);
    const land = () => {
      el.remove();
      if (!av || S.game?.gacha !== gs) return;
      // 着いたら数字を1つ増やしてポン（受け入れた時にもう1回跳ねへんように、覚えてる数も増やす）
      const g = S.game, add = g.add?.get?.(i) || 0, now = g.pen[i] + add;
      if (S.prevPen) S.prevPen[i] = now;
      if (av.dataset.fly != null) {
        let c = av.querySelector(".cnt");
        if (!c) { c = document.createElement("b"); c.className = "cnt"; av.appendChild(c); }
        c.textContent = `×${now}`;
        av.removeAttribute("data-fly");
      }
      av.classList.remove("bump"); void av.offsetWidth; av.classList.add("bump");
    };
    if (!av) { setTimeout(land, 500); return; }
    const a = av.getBoundingClientRect();
    const dx = a.left + a.width / 2 - (c.left + c.width / 2), dy = a.top + a.height / 2 - (c.top + c.height * 0.42);
    el.animate([{ transform: "translate(-50%,-50%) scale(.6)", opacity: 0 }, { transform: "translate(-50%,-50%) scale(1.15)", opacity: 1, offset: 0.25 }, { transform: "translate(-50%,-50%) scale(1)", opacity: 1, offset: 0.45 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.45)`, opacity: 0.9 }], { duration: 650, delay: k * 120, easing: "cubic-bezier(.77,0,.175,1)", fill: "forwards" }).onfinish = land;
  });
}
// 案1 レアの時だけ：画面全体が金色に2回光る
function tierFlash() {
  const el = document.createElement("div");
  el.className = "goldflash"; el.setAttribute("aria-hidden", "true");
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 900);
  vib([30, 40, 30, 40, 80]);
}
// ラッキー：金色の紙吹雪
function goldFx() {
  confetti(["#ffd23f", "#ffe680", "#fff3b0", "#f5b700", "#ffffff"], 50);
  vib(30);
}
// 連続罰：「たく 3連続！」を炎つきでドーン
function streakFx({ i, n }) {
  if (!isStage(S.screen)) return;
  play("streak");
  const el = document.createElement("div");
  el.className = "streak"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<div class="streak-in"><i class="fl"></i><i class="fl"></i><i class="fl"></i><b>${esc(S.members[i]?.name || "")}</b><strong>${n}連続！</strong></div>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1900);
  vib([40, 30, 40, 30, 90]);
}
// 爆弾パスの大爆発：白く光る → 火の玉が広がる → 衝撃波 → 破片と煙が飛び散る → 画面がガタガタ揺れる
function bigBoom() {
  const box = document.createElement("div");
  box.className = "bigboom"; box.setAttribute("aria-hidden", "true");
  const spikes = Array.from({ length: 22 }, (_, k) => { const r = k % 2 ? 30 : 50, a = (k / 22) * Math.PI * 2; return `${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`; }).join(" ");
  const bits = Array.from({ length: 26 }, (_, k) => { const a = (k / 26) * Math.PI * 2 + Math.random() * 0.3, d = 140 + Math.random() * 220; return `<i class="bb-bit" style="--x:${(Math.cos(a) * d).toFixed(0)}px;--y:${(Math.sin(a) * d).toFixed(0)}px;--r:${(Math.random() * 900 - 450).toFixed(0)}deg;--s:${(6 + Math.random() * 10).toFixed(0)}px;--c:${["#2a1a10", "#ff7a1a", "#ffd23f", "#4a3a30"][k % 4]};--t:${(0.6 + Math.random() * 0.5).toFixed(2)}s"></i>`; }).join("");
  const smoke = Array.from({ length: 9 }, (_, k) => { const a = (k / 9) * Math.PI * 2, d = 60 + Math.random() * 70; return `<i class="bb-smoke" style="--x:${(Math.cos(a) * d).toFixed(0)}px;--y:${(Math.sin(a) * d - 30).toFixed(0)}px;--d:${(0.15 + Math.random() * 0.2).toFixed(2)}s;--s:${(90 + Math.random() * 70).toFixed(0)}px"></i>`; }).join("");
  box.innerHTML = `<div class="bb-white"></div><div class="bb-ball"><svg viewBox="0 0 100 100"><polygon points="${spikes}" fill="#ffd23f" stroke="#ff4a00" stroke-width="5" stroke-linejoin="round"/><polygon points="${spikes}" fill="#fff6c0" transform="translate(50 50) scale(.55) translate(-50 -50)"/></svg></div><div class="bb-ring"></div><div class="bb-ring r2"></div>${smoke}${bits}`;
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2200);
  app.classList.remove("bb-shake"); void app.offsetWidth; app.classList.add("bb-shake");
  setTimeout(() => app.classList.remove("bb-shake"), 900);
}
// 画面が変わった時の効果音と演出
function cue() {
  (S.cueTs || []).forEach(clearTimeout); S.cueTs = [];
  const sc = S.screen;
  if (sc === "result") { if (!app.querySelector(".mvp[data-slot]")) play("fanfare"); return; }
  if (sc === "ngword") { const p = S.game.ng.phase; if (p === "gbatsu") { batsuCue(); return; } play(p === "out" ? (S.game.ng.res.lucky ? "lucky" : "boom") : p === "over" ? "timeup" : p === "confirm" ? "warn" : "flip"); if (p === "out" && !S.game.ng.res.lucky) boomFlash(); return; }
  if (sc === "gesture") { const p = S.game.gs.phase; play(p === "low" ? batsuCue() : p === "over" ? "fanfare" : p === "act" ? "coin" : "flip"); return; }
  if (sc === "homeru") { const p = S.game.hm.phase; play(p === "batsu" ? batsuCue() : p === "go" ? "coin" : "flip"); return; }
  if (sc === "ito") { const p = S.game.it.phase; play(p === "batsu" ? batsuCue() : p === "reveal" ? (S.game.it.bad.length ? "buzzer" : "pinpon") : "flip"); return; }
  if (sc === "memory") { const p = S.game.mm.phase; play(p === "skullShow" ? "boom" : p === "fail" || p === "low" ? batsuCue() : p === "matchShow" ? "pinpon" : p === "miss" ? "buzzer" : p === "over" ? "fanfare" : "flip"); if (p === "skullShow") boomFlash(); return; }
  if (["rtap", "yama", "nyok", "bpass", "hilo", "reflex", "voice", "aru", "hiso", "jiko", "icchi", "door", "ogiri", "kata", "dotchi", "donohen", "nazo", "dare", "hint", "round3", "chin", "sessha", "gyaku"].includes(sc)) { if (S.game.phase === "batsu") batsuCue(); return; }
  if (sc === "blind") { const p = S.game.bl.phase; if (p === "batsu") batsuCue(); else if (p === "close" || p === "secret") play("flip"); return; }
  if (sc === "king") { const p = S.game.kg.phase; if (p === "batsu") batsuCue(); else if (p === "order") play("fanfare"); else if (p === "call") play("drumroll"); return; }
  if (sc === "draw") { const p = S.game.dr.phase; if (p === "batsu") batsuCue(); else if (p === "hand") play("flip"); return; }
  if (sc === "whack") { const p = S.game.wk.phase; if (p === "batsu") batsuCue(); return; }
  if (sc === "deko") { const p = S.game.dk.phase; if (p === "batsu") batsuCue(); return; }
  if (sc === "doubt") { const p = S.game.du.phase; if (p === "batsu") batsuCue(); else if (p === "hand") play("flip"); return; }
  if (sc === "quiz") { const p = S.game.qz.phase; if (p === "batsu") batsuCue(); else if (p === "q" && !S.game.qz.locked.length) play("jan"); return; }
  if (sc === "face") { const p = S.game.fc.phase; if (p === "batsu") batsuCue(); else if (p === "hand") play("flip"); return; }
  if (sc === "hug") { const p = S.game.hg.phase; if (p === "batsu") batsuCue(); else if (p === "ready") play("jan"); return; }
  if (sc === "tickle") { const p = S.game.tk.phase; if (p === "batsu") batsuCue(); else if (p === "ready") play("jan"); return; }
  if (sc === "pocky") { const p = S.game.pk.phase; if (p === "batsu") batsuCue(); else if (p === "ready") play("jan"); return; }
  if (sc === "stop") { if (S.game.sp.phase === "batsu") batsuCue(); return; }
  if (sc === "shake") { if (S.game.sk.phase === "batsu") batsuCue(); return; }
  if (sc === "tilt") { if (S.game.tl.phase === "batsu") batsuCue(); return; }
  if (sc === "wolf") { const p = S.game.wf.phase; play(p === "batsu" ? batsuCue() : p === "group" ? (S.game.wf.res.lucky ? "lucky" : "pop") : p === "reveal" || p === "result" ? "fanfare" : "flip"); return; }
  if (sc === "pittari") { const p = S.game.pt.phase; if (p === "input" || p === "answer") return; play(p === "batsu" ? batsuCue() : p === "reveal" ? "fanfare" : "flip"); return; }
  if (sc === "vote") { const p = S.game.vt.phase; play(p === "batsu" ? batsuCue() : p === "reveal" ? "fanfare" : "flip"); return; }
  if (sc !== "odai" && sc !== "sugoroku") return;
  const g = S.game, c = g.card || {};
  if (g.intro) { play("flip"); return; }
  if (sc === "sugoroku" && !g.rolled) return; // サイコロ待ちの時は鳴らさない
  if (g.phase === "batsu") batsuCue();
  else if (c.kind?.includes("ドカン")) { play("boom"); boomFlash(); }
  else if (g.phase === "bombSet") play("alarm");
  else if (g.phase === "offer") play("coin");
  else if (c.alert) play("warn");
  else play("jan"); // お題が出る「ジャン！」
}
// 1画面に固定してるので、お題が札からはみ出す時は文字を小さくして収める
// 08 遊び方の説明カードが入りきらん時は詰める。それでもはみ出したら下をぼかしてスクロールの合図
function fitIntro() {
  const body = document.querySelector("#card.mid .mid-body"); if (!body) return;
  const card = body.closest("#card");
  if (body.scrollHeight > body.clientHeight + 2) card.classList.add("tight");
  const hint = () => body.classList.toggle("more-below", body.scrollHeight - body.scrollTop - body.clientHeight > 6);
  hint(); if (!body.dataset.mb) { body.dataset.mb = "1"; body.addEventListener("scroll", hint, { passive: true }); }
}
function fitCard() {
  document.querySelectorAll("#card .txt").forEach((t) => {
    let px = parseFloat(getComputedStyle(t).fontSize);
    const px0 = px;
    let guard = 0;
    // 1行に入らん長い文節（「…」ごと）は、字を4割までなら縮めてでも割らずに収める。それ以上縮めるくらいなら途中で割る
    while (t.scrollWidth > t.clientWidth + 1 && px > Math.max(13, px0 * 0.62) && guard++ < 30) { px -= 1; t.style.fontSize = px + "px"; }
    if (t.scrollWidth > t.clientWidth + 1) t.style.overflowWrap = "anywhere";
    while (t.scrollHeight > t.clientHeight + 1 && px > 13 && guard++ < 60) { px -= 1.5; t.style.fontSize = px + "px"; }
  });
}
window.addEventListener("resize", () => { if (document.body.classList.contains("stage")) { document.querySelectorAll("#card .txt").forEach((t) => (t.style.fontSize = "")); render(); } });
// 札が変わった時に声で読む
function speakNow() {
  if (!S.voice) return;
  if (S.screen === "result") {
    const g = S.game, m = Math.max(...g.pen);
    speak(m === 0 ? "本日の戦犯は、該当者なし。平和すぎる" : S.members.length === 2 && g.pen[0] === g.pen[1] ? `引き分け。2人とも罰${m}回` : `本日の戦犯は、${S.members.filter((_, i) => g.pen[i] === m).map((x) => x.name).join("と")}。罰${m}回`);
  } else if ((S.screen === "odai" || S.screen === "sugoroku") && !S.game.intro) speak(cardSpeech());
  else if (S.screen === "homeru") { const hm = S.game.hm; if (hm.phase === "ready") speak(`${S.members[hm.praiser].name}が${S.members[hm.target].name}を褒め殺し。テーマは${hm.theme}`); else if (S.game.phase === "batsu") speak(cardSpeech()); }
  // ジェスチャーのお題は読み上げへん（当てる人に聞こえてまう）
  else if (S.screen === "ito") { const it = S.game.it; if (it.phase === "talk") speak(`お題は、${it.topic.t}`); else if (S.game.phase === "batsu") speak(cardSpeech()); }
  else if (S.screen === "memory") { const mm = S.game.mm; if (mm.phase === "match") speak(plain(mm.card.html)); else if (S.game.phase === "batsu") speak(cardSpeech()); }
  else if (S.screen === "pittari") { const pt = S.game.pt; if (pt.phase === "q") speak(pt.q.replace("{P}", pt.who >= 0 ? S.members[pt.who].name : "")); else if (pt.phase === "batsu") speak(cardSpeech()); }
  else if (S.screen === "wolf") { const wf = S.game.wf; if (wf.phase === "batsu") speak(cardSpeech()); }
  else if (S.screen === "vote") { const vt = S.game.vt; if (vt.phase === "q") speak(vt.q); else if (vt.phase === "batsu") speak(cardSpeech()); }
  // NGワードは絶対に読み上げへん（ワードがバレる）
}
// フチの色：番の人がおらんモードは、その時に画面を見てる人の色
function modeFrame() {
  const g = S.game;
  if (g.ng && ["hand", "look"].includes(g.ng.phase)) return colorOf(g.ng.viewer);
  if (g.ng && ["confirm", "out", "eyes", "newword"].includes(g.ng.phase)) return colorOf(g.ng.out);
  if (g.vt && ["hand", "vote"].includes(g.vt.phase)) return colorOf(g.vt.order[g.vt.k]);
  if (g.wf && ["hand", "look"].includes(g.wf.phase)) return colorOf(g.wf.viewer);
  if (g.wf && ["vhand", "vote"].includes(g.wf.phase)) return colorOf(g.wf.order[g.wf.k]);
  if (g.wf && g.wf.phase === "guess" && g.wf.wolves.length) return colorOf(g.wf.wolves[0]);
  if (g.pt && ["hand", "input"].includes(g.pt.phase)) return colorOf(g.pt.order[g.pt.k]);
  if ((g.rf && g.rf.phase === "rank") || (g.vc && g.vc.phase === "rank") || (g.rt && g.rt.phase === "boom") || (g.ya && g.ya.phase === "who") || (g.ny && g.ny.phase === "out") || (g.bp && g.bp.phase === "boom") || (g.hl && g.hl.phase === "reveal" && !g.hl.ok)) return "#ff2a2a";
  if (g.sp && g.sp.phase === "rank" && g.sp.losers.length) return "#ff2a2a";
  if (g.sp && g.sp.phase === "done" && g.sp.res[g.sp.who]?.over) return "#ff2a2a";
  if (g.sp && g.sp.who != null && g.sp.phase !== "intro") return colorOf(g.sp.who);
  if (g.sk && g.sk.phase === "rank" && g.sk.losers.length && g.sk.losers.length < S.members.length) return "#ff2a2a";
  if (g.sk && g.sk.who != null && g.sk.phase !== "intro") return colorOf(g.sk.who);
  if (g.tl && g.tl.who != null && g.tl.phase !== "intro") return g.tl.phase === "out" ? "#ff2a2a" : colorOf(g.tl.who);
  if (g.it && ["hand", "look"].includes(g.it.phase)) return colorOf(g.it.viewer);
  if (g.hm && g.hm.phase === "batsu" && g.hm.loser != null) return colorOf(g.hm.loser);
  return "#81858e";
}
function boomFlash() {
  const el = document.createElement("div");
  el.className = "flash";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 950);
  vib([80, 40, 160]);
}
function paintDie() { const d = document.getElementById("die"); if (d) d.innerHTML = dieFace(S.game.die); play("clack"); }

function saveMembers() { S.isExample = false; S.restored = false; store.set("nd_members", S.members); nightCheck(); }
// 案10 名前を変える（人数だけで始めた「1番さん」をあとから名前に）
function onRename(e) {
  e.preventDefault();
  const i = +e.currentTarget.dataset.i, m = S.members[i];
  const name = document.getElementById("renameIn").value.trim().slice(0, 10);
  if (!m || !name || name === m.name) return;
  if (S.members.some((x, k) => k !== i && x.name === name)) { S.addMsg = `「${name}」はもうおるで。ちょっと変えて入れて`; render(); return; }
  S.addMsg = ""; m.name = name; S.memOpen = null; saveMembers(); play("tick"); render();
}
function onAdd(e) {
  e.preventDefault();
  const input = document.getElementById("inName");
  const name = input.value.trim().slice(0, 10);
  if (!name) return;
  if (S.isExample) S.members = [];
  // 同じ名前・13人目は入れへん（投票や順位で誰かわからへんようになるので）。理由はひとこと出す
  const err = S.members.length >= 12 ? "12人までやで" : S.members.some((m) => m.name === name) ? `「${name}」はもうおるで。ちょっと変えて入れて` : "";
  S.addMsg = err;
  if (err) { render(); const el = document.getElementById("inName"); el.value = name; el.focus(); el.select(); return; }
  S.members.push({ name });
  saveMembers(); play("tick"); render();
  document.getElementById("inName").focus();
}
// ゲームを始めた時のメンバーを「前回のメンバー」として3組まで覚えておく
function rememberGroup() {
  if (S.isExample) return;
  const key = S.members.map((m) => m.name).join();
  const gs = loadGroups().filter((g) => g.map((m) => m.name).join() !== key);
  gs.unshift(S.members.map((m) => ({ ...m })));
  store.set("nd_groups", gs.slice(0, 3));
}

// ---------- 案14 お助け ----------
// 同じ人が3回続けて罰（か、みんなの平均より3つ多い）になったら、1ゲームに1回だけ「お助け」を出す。
// パス券をもう1枚／誰かが代わりにやる（手を挙げた人）／いらん、やる。いつもの友だち＋地獄（初めましてオフ）の時は出さへん
const helpSeen = new WeakSet();
function helpCheck(g) {
  const gs = g.gacha;
  if (!gs || !gs.length || helpSeen.has(gs) || !g.hstk) return;
  helpSeen.add(gs);
  const losers = gs.filter((x) => !x.lucky).map((x) => x.i);
  g.hstk = S.members.map((_, i) => (losers.includes(i) ? (g.hstk[i] || 0) + 1 : 0));
  if (S.level === "jigoku" && !S.shy) return;
  const avg = g.pen.reduce((a, b) => a + b, 0) / Math.max(1, g.pen.length);
  for (const x of gs) if (!x.lucky && !g.helpUsed[x.i] && S.members.length >= 2 && (g.hstk[x.i] >= 3 || g.pen[x.i] - avg >= 3)) x.help = true;
}
function vHelp(x, k) {
  const g = S.game, nm = esc(S.members[x.i].name);
  if (x.subPick) return `<div class="help-box" role="group" aria-label="代わりにやる人"><b>代わりにやる人は？</b><small>手を挙げた人を押してな</small><div class="help-who">${S.members.map((m, j) => (j === x.i ? "" : `<button data-act="helpSub" data-k="${k}" data-j="${j}" style="--mc:${colorOf(j)}">${dot(j)}${esc(m.name)}</button>`)).join("")}</div><button class="help-no" data-act="helpBack" data-k="${k}">やめる</button></div>`;
  return `<div class="help-box" role="group" aria-label="お助け"><small>${nm} ${g.hstk[x.i] >= 3 ? `${g.hstk[x.i]}回連続で罰` : "罰が多め"}</small><b>${nm}にお助けが来た</b>
    ${S.passOn && g.passUsed[x.i] ? `<button class="help-main" data-act="helpPass" data-k="${k}">パス券をもう1枚もらう</button>` : ""}
    <button class="help-alt" data-act="helpPick" data-k="${k}">誰かが代わりにやる（手を挙げた人）</button>
    <button class="help-alt" data-act="helpNo" data-k="${k}">いらん、やる</button>
    <small class="help-note">1人に罰が集まりすぎた時だけ出る</small></div>`;
}
function useHelp(act, k, j) {
  const g = S.game, x = g?.gacha?.[k];
  if (!x || !x.help) return;
  if (act === "helpPick") { x.subPick = true; return; }
  if (act === "helpBack") { x.subPick = false; return; }
  g.helpUsed[x.i] = true; x.help = false; x.subPick = false;
  if (act === "helpPass") { g.passUsed[x.i] = false; play("pop"); }
  else if (act === "helpSub" && j != null) {
    x.sub = j;
    if (x.tpl) x.html = fill(x.tpl, j, x.fo || {});
    if (g.st.helper) g.st.helper[j]++;
    play("kira");
  }
}

// ---------- パス券 ----------
// 1人1回、罰ガチャの罰をゆるい罰（batsu.pass）に替える。罰の数はそのまま
const canPass = (x) => S.passOn && !x.lucky && !x.passed && S.game?.passUsed && !S.game.passUsed[x.i];
function usePass(k) {
  const g = S.game, x = g?.gacha?.[k];
  if (!x || !canPass(x)) return;
  g.passUsed[x.i] = true;
  Object.assign(x, { passed: true, n: 1, night: false, html: fill(draw("passb", DATA.batsu.pass), x.i) });
  play("pop");
}

// ---------- 1手戻す ----------
// ゲームの中身が変わる操作の直前を覚えとく（最大20手）。タイマー・サイコロ・ルーレットの途中は戻さへん
const snapKey = (g) => { try { return JSON.stringify(g, (k, v) => (v instanceof Map || v instanceof Set ? [...v] : v)); } catch { return ""; } };
function busyGame() { const g = S.game; return !!(g && (g.rolling || g.hopping || S.spinning || modeTimer || g.ya?.phase === "play" || g.ny?.phase === "play")); }
function rememberStep(act) {
  if (act === "undo" || !S.game || !isStage(S.screen) || busyGame()) return;
  const g = S.game, key = snapKey(g);
  let snap;
  try { snap = structuredClone(g); } catch { return; }
  queueMicrotask(() => {
    if (S.game !== g || !isStage(S.screen) || snapKey(g) === key) return;
    S.hist.push(snap);
    if (S.hist.length > 20) S.hist.shift();
  });
}
function undoGame() {
  if (!S.hist.length || busyGame()) return;
  stopTimer();
  S.game = S.hist.pop();
  S.menu = false; S.scores = false; S.bombLook = 0; S.ruleSheet = null;
  render(true);
}

function endGame() { stopTimer(); clearTimeout(S.holdT); S.hold = null; S.menu = false; S.ask = null; S.askBar = false; S.inout = false; applyAdds(); tallyRecord(); S.shareMsg = ""; hideToast(); S.screen = "result"; render(true); requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, 0))); } // next: 結果発表が途中から始まってた（メニューを閉じた後にずれる）ので、描いた後にもう一度いちばん上へ
function onClick(e) {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  // 先に進む系のボタンは、連打しても2回進まんように（0.35秒は次の「進む」を受け付けへん）
  if (/Gacha$|Next$|Go$|Hand$|After$|Reveal$|^(clear|fail|next|again|introGo|handoffGo|medNext|kgAgain)$/.test(b.dataset.act || "")) {
    const now = Date.now();
    if (S._advT && now - S._advT < 350) return;
    S._advT = now;
  }
  // シートの中身をタップしても閉じないように
  if ((b.dataset.act === "sheetClose" || b.dataset.act === "menuClose" || b.dataset.act === "scoresClose" || b.dataset.act === "rulesClose" || b.dataset.act === "bombLookClose" || b.dataset.act === "inoutClose" || b.dataset.act === "kanjiClose" || b.dataset.act === "prlClose" || b.dataset.act === "qrClose") && b.classList.contains("sheet-back") && e.target.closest("[data-stop]")) return;
  SFX.unlock();
  // 案37 振動は大事な時だけ（ふつうのボタンでは鳴らさへん）。アウト＝強め、セーフ＝軽く、罰ガチャ・確定＝ドンッ
  { const a = b.dataset.act || ""; if (/Gacha$|^(ngYes|end|medNext)$/.test(a)) vib([30, 20, 50]); else if (a === "fail") vib(40); else if (a === "clear") vib(12);
    // 案34 アウト／セーフは押した所から色が広がる
    if ((a === "fail" || a === "clear") && b.classList.contains("vd")) spreadFx(e.clientX || 0, e.clientY || 0, a === "fail"); }
  const act = b.dataset.act, g = S.game, i = +b.dataset.i;
  rememberStep(act);
  switch (act) {
    case "pickBatsu": choosePick(+b.dataset.k); play("buzzer"); vib([60, 30, 120]); render(); break;
    // home
    case "del": S.members.splice(i, 1); S.addMsg = ""; S.memOpen = null; saveMembers(); render(); break;
    case "memOpen": S.memOpen = S.memOpen === i ? null : i; render(); break;
    case "modeTab": {
      const old = document.querySelector(".mode-tabs [aria-selected=true]");
      const from = old ? { x: old.offsetLeft, w: old.offsetWidth } : null;
      S.tabFx = true; S.modeTab = b.dataset.v; store.set("nd_tab", S.modeTab); render();
      const now = document.querySelector(".mode-tabs [aria-selected=true]");
      { const l = document.querySelector(".mode-list.tiles-in"); if (l) { l.classList.remove("tiles-in", "from-l"); void l.offsetWidth; l.classList.add("tiles-in"); if (from && now && now.offsetLeft < from.x) l.classList.add("from-l"); } } // 札は残したまま、押したタブの向きから入ってくる動きだけやり直す
      if (from && now) tabSlide(now, from);
      now?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
      break;
    }
    case "preset": applyPreset(b.dataset.v); break;
    case "resume": resumeGame(); break;
    case "lv": S.level = b.dataset.v; store.set("nd_level", S.level); render(); break;
    case "step1": S.step = 1; render(); break;
    case "members": stopTimer(); S.screen = "home"; S.step = 1; render(); window.scrollTo(0, 0); break;
    case "a2hsLater": S.a2hs = false; store.set("nd_a2hs_until", Date.now() + 7 * 864e5); render(); break;
    case "step2": S.step = 2; render(); window.scrollTo(0, 0); break;
    case "start": rememberGroup(); mvRemember(b); newGame(b.dataset.m); break;
    case "home": stopTimer(); S.menu = false; S.ask = null; S.screen = "home"; S.step = 2; render(); break;
    case "again": S.shareMsg = ""; newGame(g.mode, true); break;
    // 上のバーの「結果」：「もう結果出す？」の確認を出す
    case "sgMini": S.sgMini = b.dataset.v === "1"; store.set("nd_sgmini", S.sgMini); sgSetBoard(); render(); break;
    case "medOpen": S.medOpen = !S.medOpen; render(); break;
    case "medStart": medStart(); break;
    case "medN": S.medN = +b.dataset.v; store.set("nd_medn", S.medN); render(); break;
    case "medNext": medNext(); break;
    case "medArm": S.menu = true; S.ask = "med"; S.askBar = true; render(); break;
    case "endArm": S.menu = true; S.ask = "end"; S.askBar = true; render(); break;
    case "end": endGame(); break;
    case "menu": S.menu = true; S.ask = null; render(); break;
    case "ask": S.ask = b.dataset.v; render(); break;
    case "askNo": S.ask = null; if (S.askBar) S.menu = false; S.askBar = false; render(); break;
    case "undo": undoGame(); break;
    case "prl": S.prl = { phase: "idle", cur: -1 }; render(); break;
    case "prlGo": prlSpin(); break;
    case "prlClose": S.prl = null; render(); break;
    case "scores": S.scores = true; render(); break;
    case "bombLook": S.bombLook = 1; render(); break;
    case "bombLookShow": S.bombLook = 2; render(); break;
    case "bombLookClose": S.bombLook = 0; render(); break;
    case "scoresClose": S.scores = false; render(); break;
    case "menuClose": S.menu = false; S.ask = null; S.askBar = false; render(); break;
    case "share": shareResult(b.dataset.v || "send"); break;
    case "shareOpen": S.shareSheet = true; S.shareMsg = ""; render(); sharePreview(); break;
    case "shareRetry": render(); sharePreview(); break;
    case "shareClose": S.shareSheet = false; S.shareMsg = ""; render(); break;
    case "shareAnon": S.shareAnon = b.dataset.v === "true"; store.set("nd_shareanon", S.shareAnon); render(); sharePreview(); break;
    case "headCount": { const n = +b.dataset.n; S.members = Array.from({ length: n }, (_, k) => ({ name: `${k + 1}番さん` })); S.addMsg = ""; saveMembers(); play("tick"); S.step = 2; render(); window.scrollTo(0, 0); break; }
    case "tryEx": S.members = EXAMPLE.map((m) => ({ ...m })); S.isExample = true; S.restored = false; render(); break;
    case "clearAll": S.members = []; saveMembers(); render(); document.getElementById("inName")?.focus(); break;
    case "loadGroup": {
      const gs = loadGroups().filter((x) => x.map((m) => m.name).join() !== S.members.map((m) => m.name).join());
      if (gs[i]) { S.members = gs[i].map((m) => ({ name: m.name, ...(m.ng ? { ng: true } : {}), ...(m.so ? { so: true } : {}), ...(m.sex ? { sex: m.sex } : {}) })); saveMembers(); render(); }
      break;
    }

    // settings / tutorial
    case "sheet": S.menu = false; S.sheet = true; render(); break;
    case "sheetClose": S.sheet = false; render(); break;
    case "sgToggle": { const v = b.dataset.v; S.sgOpen = S.sgOpen || {}; S.sgOpen[v] = !S.sgOpen[v]; const sec = b.closest(".sg-grp"); if (sec) { sec.classList.toggle("open", S.sgOpen[v]); b.setAttribute("aria-expanded", S.sgOpen[v]); } else render(); break; }
    case "sound": S.sound = !S.sound; store.set("nd_sound", S.sound); render(); if (S.sound) play("pop"); break;
    case "vol": S.vol = +b.dataset.v; store.set("nd_vol", S.vol); SFX.unlock(); render(); play("jan"); break;
    case "vibe": S.vibe = !S.vibe; store.set("nd_vibe", S.vibe); render(); vib(40); break;
    case "voice": S.voice = !S.voice; store.set("nd_voice", S.voice); render(); if (S.voice) speak("読み上げオン"); else stopSpeak(); break;
    case "dual": S.dual = !S.dual; store.set("nd_dual", S.dual); S.menu = false; render(); break;
    case "flip": S.flip = !S.flip; S.menu = false; render(); break;

    // play
    case "pen": {
      g.add.has(i) ? g.add.delete(i) : g.add.set(i, 1);
      play(g.add.has(i) ? "warn" : "tick");
      if (g.add.has(i)) vib(30);
      const y = window.scrollY;
      render(); window.scrollTo(0, y);
      break;
    }
    case "next": finishCard(); break;
    case "coachReset": S.seen = {}; store.set("nd_seen", {}); S.sheet = false; render(); break;
    case "coachOk": S.seen[b.dataset.k] = 1; store.set("nd_seen", S.seen); render(); break;
    case "rules": S.menu = false; S.rules = true; S.rulesMode = b.dataset.m || null; render(); break;
    case "rulesClose": S.rules = false; S.rulesMode = null; render(); break;
    case "ruleOpen": S.ruleK = +b.dataset.k; S.ruleSheet = "pick"; render(); break;
    case "ruleClose": S.ruleSheet = null; render(); break;
    case "ruleTo": {
      const { lucky, html, practice } = drawBatsu(i);
      if (lucky) { if (!practice) g.st.lucky[i]++; }
      else { g.pen[i]++; g.rev[i] = true; g.st.why[i].rule = (g.st.why[i].rule || 0) + 1; }
      S.ruleSheet = { i, lucky, html };
      if (!lucky && PERSONAL.test(html)) addRule({ html: `${nm(i)}の罰：${html}`, left: untilNext(i), who: i });
      play(lucky ? "lucky" : "pop");
      vib(lucky ? 30 : [60, 40, 60]);
      render(); break;
    }
    case "clear": g.add = new Map(); finishCard(); break;
    case "fail": outToast(); g.add = new Map([[g.doer, 1]]); finishCard(); break;
    case "undoOut": clearOutToast(); undoGame(); break;
    case "penOpen": g.penOpen = g.card; render(); break;
    case "accept": clearOutToast(); advance(); break;
    case "roll": rollDice(); break;

    // ダブルアップ
    case "double":
      g.double = b.dataset.v === "1";
      if (g.double) g.st.dbl[g.doer]++;
      g.card = g.pending; g.pending = null; g.phase = "play";
      render(true); break;
    case "dWin": g.st.dwin[g.doer]++; g.phase = "push"; render(); break;
    case "dLose": g.addReason = "double"; addPen(g.doer, 2); finishCard(); break;
    case "pushTo": g.st.hit[i]++; g.addReason = "push"; addPen(i, 1); finishCard(); break;

    // NGワード
    case "ngMin": g.ng.minutes = +b.dataset.v; store.set("nd_ng_min", g.ng.minutes); render(); break;
    case "ngDeal": ngDeal(); render(true); break;
    case "ngSee": g.ng.phase = "look"; render(true); break;
    case "ngNext":
      if (g.ng.dealing && g.ng.viewer + 1 < S.members.length) { g.ng.viewer++; g.ng.phase = "hand"; }
      else { g.ng.dealing = false; ngPlay(); }
      render(true); break;
    case "ngBack": ngPlay(); render(); break;
    case "ngPeek": ngPause(); g.ng.phase = "who"; render(); break;
    case "ngWho": g.ng.viewer = i; g.ng.phase = "hand"; render(true); break;
    case "ngTopic": g.ng.topic = draw("ngt", DATA.ngwords.topics); render(); break;
    case "ngTap": ngPause(); g.ng.out = i; g.ng.phase = "confirm"; render(true); break;
    case "ngNo": ngPlay(); render(); break;
    case "ngYes": ngOut(g.ng.out); render(true); vib([80, 40, 160]); break;
    case "ngNew": g.ng.phase = "eyes"; render(true); break;
    // タイムアップ後の自分のワード当て
    case "ngGive": { const ng = g.ng; ng.left = 0; ng.endAt = 0; ng.phase = "over"; play("timeup"); render(true); break; }
    case "ngGuess": g.ng.gk = 0; g.ng.ghit = Array(S.members.length).fill(null); g.ng.phase = "guess"; g.doer = 0; render(true); break;
    case "ngGHit": case "ngGMiss": {
      const ng = g.ng; ng.ghit[ng.gk] = act === "ngGHit"; play(act === "ngGHit" ? "coin" : "warn");
      if (ng.gk + 1 < S.members.length) { ng.gk++; g.doer = ng.gk; render(true); }
      else { g.doer = -1; hold("結果は…", 1600, () => { ng.phase = "gres"; }); }
      break;
    }
    case "ngGGacha": {
      const lose = S.members.map((_, j) => j).filter((j) => !g.ng.ghit[j]);
      g.add = new Map(lose.map((t) => [t, 1])); g.addReason = "ng";
      g.gacha = lose.map((t) => ({ i: t, n: 1, ...drawBatsu(t) }));
      g.phase = "batsu"; g.ng.phase = "gbatsu"; render(true); break;
    }
    case "ngEyes": g.ng.words[g.ng.out] = ngPick(g.ng.words, g.ng.out); g.ng.phase = "newword"; render(true); break;
    case "ngHide": ngPlay(); render(true); break;

    // 早押しジェスチャー
    case "gsSec": g.gs.sec = +b.dataset.v; store.set("nd_gs_sec", g.gs.sec); render(); break;
    case "gsRoul": g.gs.phase = "roul"; g.gs.picked = null; render(true); spinRoulette((i) => { g.gs.picked = i; g.gs.actor = i; g.doer = g.cur = i; play("coin"); render(true); }); break;
    case "gsBegin": g.gs.phase = "hand"; render(true); break;
    case "gsGo": count3(g.gs, () => { gsStart(); render(true); }, 800); render(true); break;
    case "gsHit": gsHit(i); play("pinpon"); vib(30); render(true); break;
    case "gsPass": g.gs.word = gsWord(); play("tick"); render(true); break;
    case "gsNext": gsNextActor(); render(true); break;
    case "gsLow": {
      const low = gsLowest();
      g.add = new Map(low.map((t) => [t, 1])); g.addReason = "glow";
      g.gacha = low.map((t) => ({ i: t, n: 1, ...drawBatsu(t) }));
      g.phase = "batsu"; g.gs.phase = "low"; render(true); break;
    }
    case "gsTurnGacha": {
      const L = gsTurnLosers();
      g.add = new Map(L.who.map((t) => [t, 1])); g.addReason = L.why === "quota" ? "gquota" : "glow";
      g.gacha = L.who.map((t) => ({ i: t, n: 1, ...drawBatsu(t) }));
      g.phase = "batsu"; g.gs.phase = "low"; render(true); break;
    }
    case "gsAccept": applyAdds(); g.gacha = []; g.phase = "play"; gsNextActor(); render(true); break;

    // 褒め殺し
    case "hmRoul": g.hm.phase = "roul"; g.hm.picked = null; render(true); spinRoulette((i) => { g.hm.picked = i; g.hm.praiser = i; g.doer = g.cur = i; play("coin"); render(true); }); break;
    case "hmBegin": hmRound(); render(true); break;
    case "hmShuffle": { const t = g.hm.target, pool = others(g.hm.praiser).filter((x) => x !== t); if (pool.length) g.hm.target = pick(pool); render(true); break; }
    case "hmTheme": g.hm.theme = draw("hm_" + (g.hm.night || "normal"), DATA.homeru[g.hm.night || "normal"]); render(true); break;
    case "hmGo": count3(g.hm, () => { g.hm.phase = "go"; g.hm.endAt = startTimer(g.hm.sec, () => { hmLose(g.hm.praiser); render(true); }); play("coin"); render(true); }, 800); render(true); break;
    case "hmLaugh": hmLose(g.hm.target); render(true); break;
    case "hmGiveUp": hmLose(g.hm.praiser); render(true); break;
    case "hmAccept": applyAdds(); g.gacha = []; g.phase = "play"; tickRule(); g.hm.praiser = (g.hm.praiser + 1) % S.members.length; hmRound(); render(true); break;

    // 価値観ナンバー
    case "itStart": itRound(); render(true); break;
    case "itMode": S.itCoop = b.dataset.v === "true"; store.set("nd_itcoop", S.itCoop); render(); break;
    case "itSee": g.it.phase = "look"; render(true); break;
    case "itNext": {
      const it = g.it, n = S.members.length;
      if (it.dealing && it.seen + 1 < n) { it.seen++; it.viewer = (it.viewer + 1) % n; it.phase = "hand"; }
      else { it.dealing = false; it.phase = "talk"; }
      render(true); break;
    }
    case "itBack": g.it.phase = "talk"; render(); break;
    case "itPeek": g.it.phase = "who"; render(); break;
    case "itWho": g.it.viewer = i; g.it.phase = "hand"; render(true); break;
    case "itSkip": g.it.topic = itTopic(g.it.night || S.level); render(true); break;
    case "itOrder": g.it.phase = "order"; render(true); break;
    case "itTalk": g.it.phase = "talk"; render(); break;
    case "itPut": g.it.order.push(i); play("tick"); render(); break;
    case "itUndo": g.it.order.pop(); render(); break;
    case "itClear": g.it.order = []; render(); break;
    case "itCheck": hold("答え合わせ…", 1800, itCheck); break;
    case "itGacha":
      { const who = g.it.punish || g.it.bad;
      g.add = new Map(who.map((t) => [t, 1])); g.addReason = "ito";
      g.gacha = who.map((t) => ({ i: t, n: 1, ...drawBatsu(t) })); }
      g.phase = "batsu"; g.it.phase = "batsu"; render(true); break;
    case "itAccept": applyAdds(); g.gacha = []; g.phase = "play"; itRound(); render(true); break;
    case "itNew": itRound(); render(true); break;

    case "introGo": g.intro = false; render(true); break;
    case "handoffGo": if (S.game) S.game.handoff = false; play("pop"); render(true); break;
    case "nowLine": S.nowLine = !S.nowLine; store.set("nd_nowline", S.nowLine); render(); break;
    case "think": S.think = +b.dataset.v; store.set("nd_think", S.think); if (S.game?.card) S.game.card.thinkAt = 0; render(); break;
    case "dim": S.dim = !S.dim; store.set("nd_dim", S.dim); document.body.classList.toggle("dim", S.dim); render(); break;
    case "handoff": S.handoff = !S.handoff; store.set("nd_handoff", S.handoff); render(); break;
    case "blockCard": { const t = menuBlockTarget(); if (t && blockCard(t.t)) toast(t.batsu ? "この罰はもう出えへん" : "この札はもう出えへん"); S.menu = false; render(); break; }
    case "unblock": unblockCard(b.dataset.v); render(); break;
    case "usedClear": clearUsed(); toast("出たお題の記録を消した"); render(); break;
    case "myMix": S.myMix = b.dataset.v; store.set("nd_mymix", S.myMix); resetDecks(); render(); break;
    case "myAdd": case "myX": {
      const kind = b.dataset.v, inp = document.getElementById(`my-${kind}-in`);
      if (!inp) break;
      if (act === "myX") { inp.value = (inp.value + "{X}").slice(0, 120); inp.focus(); break; }
      const t = inp.value.trim().slice(0, 120); if (!t) { inp.focus(); break; }
      const list = kind === "odai" ? S.myOdai : S.myBatsu;
      if (list.length >= 200) { toast("200枚までやで"); break; }
      if (!list.includes(t)) list.push(t);
      store.set(kind === "odai" ? "nd_myodai" : "nd_mybatsu", list); inp.value = ""; resetDecks(); render(); break;
    }
    case "myDel": { const kind = b.dataset.v, list = kind === "odai" ? S.myOdai : S.myBatsu; list.splice(+b.dataset.i, 1); store.set(kind === "odai" ? "nd_myodai" : "nd_mybatsu", list); resetDecks(); render(); break; }
    case "drinkPick": S.sober = b.dataset.v === "no"; store.set("nd_sober", S.sober); store.set("nd_drinkday", todayKey()); resetDecks(); render(); break;
    case "oshi": { const c = S.game?.card; if (c) { c.oshiOpen = +b.dataset.k; play("tick"); render(); } break; }
    case "oshiClose": { const c = S.game?.card; if (c) { c.oshiOpen = null; render(); } break; }
    case "practiceSw": { const g = S.game; if (PRACTICE_TURN.has(g.mode)) g.practice = g.practice > 0 ? 0 : S.members.length; else g.prac1 = !g.prac1; play("tick"); render(); break; }
    case "oshiSet": S.oshi = !S.oshi; store.set("nd_oshi", S.oshi); render(); break;
    case "practiceSet": S.practiceOn = !S.practiceOn; store.set("nd_practice", S.practiceOn); render(); break;
    case "shyToggle": S.shy = !S.shy; store.set("nd_shy", S.shy); resetDecks(); render(); break;
    case "sober": S.sober = !S.sober; store.set("nd_sober", S.sober); resetDecks(); render(); break;
    case "noTouch": S.noTouch = !S.noTouch; store.set("nd_notouch", S.noTouch); resetDecks(); render(); break;
    case "kokon": S.kokon = !S.kokon; store.set("nd_kokon", S.kokon); resetDecks(); render(); break;
    case "dblOn": S.dblOn = !S.dblOn; store.set("nd_double", S.dblOn); render(); break;
    case "passOn": S.passOn = !S.passOn; store.set("nd_pass", S.passOn); render(); break;
    case "pass": usePass(+b.dataset.k); render(); break;
    case "helpPass": case "helpPick": case "helpBack": case "helpNo": case "helpSub": useHelp(act, +b.dataset.k, b.dataset.j != null ? +b.dataset.j : null); render(); break;
    case "vBegin": startVoteRound(); render(true); break;

    // 神経衰弱
    case "mmStart": g.mm.phase = "pick"; render(true); break;
    case "mmFlip": mmFlip(i); render(g.mm.phase !== "pick"); if (g.mm.phase === "pick") play("tick"); break;
    case "mmNext": g.mm.cards.forEach((c) => { if (!c.gone) c.up = false; }); mmNextPlayer(); render(true); break;
    case "mmYes": mmAnswer(true); render(true); break;
    case "mmNo": mmAnswer(false); render(true); break;
    case "mmAccept": mmAfterBatsu(); render(true); break;
    case "mmLow": {
      const low = mmLowest();
      g.add = new Map(low.map((t) => [t, 1])); g.addReason = "mlow";
      g.gacha = low.map((t) => ({ i: t, n: 1, ...drawBatsu(t) }));
      g.phase = "batsu"; g.mm.phase = "low"; render(true); break;
    }

    // ワードウルフ
    case "wfOpen": g.wf.setOpen = true; render(); break;
    case "wfMin": g.wf.minutes = +b.dataset.v; store.set("nd_wf_min", g.wf.minutes); render(); break;
    case "wfN": g.wf.count = +b.dataset.v; store.set("nd_wf_n", g.wf.count); render(); break;
    case "wfPeace": g.wf.peace = b.dataset.v === "1"; store.set("nd_wf_peace", g.wf.peace); render(); break;
    case "wfBegin": wfRound(); render(true); break;
    case "wfSee": g.wf.phase = "look"; render(true); break;
    case "wfNext": {
      const wf = g.wf;
      if (wf.dealing && wf.dealt + 1 < S.members.length) { wf.dealt++; wf.viewer = wf.order[wf.dealt]; wf.phase = "hand"; }
      else wfTalk();
      render(true); break;
    }
    case "wfBack": g.wf.phase = "talk"; render(); break;
    case "wfPeek": g.wf.phase = "who"; render(); break;
    case "wfWho": g.wf.viewer = i; g.wf.phase = "hand"; render(true); break;
    case "wfVote": stopTimer(); g.wf.endAt = 0; g.wf.k = 0; g.wf.phase = "vhand"; render(true); break;
    case "wfVHand": g.wf.phase = "vote"; render(true); break;
    case "wfPick":
      g.wf.votes[g.wf.order[g.wf.k]] = i; g.wf.k++;
      g.wf.phase = g.wf.k < S.members.length ? "vhand" : "done";
      play("tick"); vib(20);
      render(true); break;
    case "wfReveal": hold("開票…", 1800, wfReveal); break;
    case "wfGuess": g.wf.phase = "guess"; render(true); break;
    case "wfHit": g.wf.guessed = true; g.wf.phase = "result"; render(true); break;
    case "wfMiss": g.wf.guessed = false; g.wf.phase = "result"; render(true); break;
    case "wfResult": g.wf.phase = "result"; render(true); break;
    case "wfGacha": {
      const wf = g.wf, lose = wfLosers();
      if (!wf.allCit && !wf.caught) wf.wolves.forEach((w) => g.st.wolf[w]++);
      g.add = new Map(lose.map((t) => [t, 1])); g.addReason = "wolf";
      if (lose.length === 1) { g.gacha = lose.map((t) => ({ i: t, n: 1, ...drawBatsu(t) })); g.phase = "batsu"; wf.phase = "batsu"; }
      else { wf.res = wfGroupBatsu(); g.gacha = wf.res.lucky ? lose.map((t) => ({ i: t, n: 1, lucky: true, html: "" })) : []; wf.phase = "group"; }
      render(true); break;
    }
    case "wfDone": applyAdds(); g.gacha = []; g.phase = "play"; wfRound(); render(true); break;

    // 傾けたらアウト
    case "tiltStart": tiltAsk().finally(() => { g.tl.k = 0; tiltBegin(); render(true); }); break;
    case "tiltPractice": S.game.tl.practice = true; tiltCount(); render(true); break;
    case "tiltReady": S.game.tl.practice = false; tiltCount(); render(true); break;
    case "tiltManualOut": if (g.tl.phase === "play") tiltOut(); break;
    case "tiltPair": g.tl.pair = b.dataset.v === "1" && tiltPairOk(); render(); break;
    case "tiltGacha": {
      const duo = g.tl.phase === "total" ? g.tl.losers : tiltDuo(g.tl); // ふたりモードは2人とも罰
      g.add = new Map(duo.map((t) => [t, 1])); g.addReason = "tilt";
      g.gacha = duo.map((t) => ({ i: t, n: 1, ...drawBatsu(t) }));
      g.phase = "batsu"; g.tl.phase = "batsu"; render(true); break;
    }
    case "tiltNext": tiltAdvance(); render(true); break;
    case "tiltTotal": g.tl.phase = "total"; play("drumroll"); render(true); break;
    case "tiltAccept": applyAdds(); g.gacha = []; g.phase = "play"; tiltAdvance(); render(true); break;

    // ロシアンタップ
    case "rtStart": rtRound(); render(true); break;
    case "yaStart": yaRound(); render(true); break;
    case "yaGo": yaGo(); break;
    case "yaSwap": yaSwap(); break;
    case "yaStuck": yaStuck(); break;
    case "yaPick": g.ya.loser = i; render(); break;
    case "yaGacha": startGacha([g.ya.loser], 1, "yama", g.ya); render(true); break;
    case "yaAccept": applyAdds(); g.gacha = []; g.phase = "play"; yaRound(); render(true); break;
    case "nyStart": nyRound(); render(true); break;
    case "nyGo": nyGo(); break;
    case "nyGacha": startGacha(g.ny.losers, 1, "nyok", g.ny); render(true); break;
    case "nyAccept": applyAdds(); g.gacha = []; g.phase = "play"; nyRound(); render(true); break;
    case "rtTap": rtTap(i); break;
    case "rtGacha": startGacha([g.rt.loser], 1, "rtap", g.rt); render(true); break;
    case "rtAccept": applyAdds(); g.gacha = []; g.phase = "play"; rtRound(); render(true); break;
    // 爆弾パス
    case "bpStart": bpRound(); render(true); break;
    case "bpGo": count3(g.bp, bpGo, 800); render(true); break;
    case "bpPass": bpPass(); break;
    case "bpGacha": startGacha([g.bp.loser], 1, "bpass", g.bp); render(true); break;
    case "bpAccept": applyAdds(); g.gacha = []; g.phase = "play"; bpRound(); render(true); break;
    // ハイ&ロー
    // 目隠し当て
    case "blStart": blRound(); render(true); break;
    case "blClosed": g.bl.phase = "secret"; render(true); break;
    case "blTouch": count3(g.bl, () => { g.bl.phase = "touch"; play("coin"); render(true); startTimer(BL_SEC, () => { if (S.game?.bl?.phase === "touch") { g.bl.phase = "guess"; render(true); } }); }, 800); render(true); break;
    case "blGuess": if (g.bl.phase === "guess") blGuess(i); break;
    case "blGacha": startGacha([g.bl.loser], 1, "blind", g.bl); render(true); break;
    case "blAccept": applyAdds(); g.gacha = []; g.phase = "play"; g.bl.k++; blRound(); render(true); break;
    // 王様ゲーム
    case "kgStart": kgRound(); render(true); break;
    case "kgNext": if (g.kg.k + 1 < S.members.length) { g.kg.k++; g.doer = g.kg.k; } else { g.kg.phase = "call"; g.doer = -1; } render(true); break;
    case "kgReveal": g.kg.phase = "order"; g.kg.kings[g.kg.king]++; g.doer = g.kg.king; kgPick(); render(true); break;
    case "kgReroll": kgPick(); render(); break;
    case "kgFree": if (g.kg.cmd) g.kg.cmd = null; else kgPick(); render(); break;
    case "kgOpen": g.kg.phase = "open"; g.turn++; if (g.kg.cmd && g.kg.cmd.kind === "normal") tenAdd({ t: "king", key: g.kg.cmd.tpl, c: g.kg.cmd.tpl.replaceAll("{A}", "番号の人").replaceAll("{B}", "もう1人") }); g.kg.kings = g.kg.kings || {}; g.kg.kings[g.kg.king] = (g.kg.kings[g.kg.king] || 0) + 1; if (g.kg.kings[g.kg.king] >= 3) sealHit("king3"); play("pop"); render(true); break;
    case "kgRefuse": { const r = g.kg.refuse, k = r.indexOf(i); if (k >= 0) r.splice(k, 1); else r.push(i); render(); break; }
    case "kgGacha": startGacha(g.kg.refuse, 2, "king", g.kg); render(true); break;
    case "kgNextRound": kgRound(); render(true); break;
    case "kgAccept": applyAdds(); g.gacha = []; g.phase = "play"; kgRound(); render(true); break;
    // お絵かき伝言
    case "drStart": drRound(); render(true); break;
    case "drGo": { const dr = g.dr; dr.phase = drKind(dr.step); render(true); if (dr.phase === "pic") startTimer(drSec(), () => { if (S.game?.dr === dr && dr.phase === "pic") drFinishPic(); }); else setTimeout(() => document.getElementById("drIn")?.focus(), 50); break; }
    case "drUndo": document.getElementById("drCanvas")?.drUndo?.(); break;
    case "drClear": document.getElementById("drCanvas")?.drClear?.(); break;
    case "drDone": { if (g.dr.phase !== "pic") break; const cv = document.getElementById("drCanvas"); if (cv?.drCount && !cv.drCount()) { toast("まだ何も描いてへんで"); vib(40); break; } drFinishPic(); break; }
    case "drGuess": { const v = (document.getElementById("drIn")?.value || "").trim().slice(0, 20); if (!v) { document.getElementById("drIn")?.focus(); break; } drSubmit(v); break; }
    case "drJudge": g.dr.phase = "judge"; g.dr.culprits = []; render(true); break;
    case "drBack": g.dr.phase = "reveal"; render(); break;
    case "drBlame": { const c = g.dr.culprits; g.dr.culprits = c.includes(i) ? c.filter((x) => x !== i) : [...c, i]; play("tick"); render(); break; }
    case "drGacha": if (g.dr.culprits.length) { startGacha([...g.dr.culprits], 1, "draw", g.dr); render(true); } break;
    case "drNext": drRound(); render(true); break;
    case "drAccept": applyAdds(); g.gacha = []; g.phase = "play"; drRound(); render(true); break;
    // ワニワニタップ
    case "wkStart": wkRound(); render(true); break;
    case "wkGo": count3(g.wk, wkGo, 800); render(true); break;
    case "wkAfter": wkAfter(); break;
    case "wkGacha": startGacha(g.wk.losers, 1, "whack", g.wk, soleBest(S.members.map((_, i) => i), (i) => g.wk.score[i])); render(true); break;
    case "wkAccept": applyAdds(); g.gacha = []; g.phase = "play"; wkRound(); render(true); break;
    // おでこ当て
    case "dkStart": tiltAsk().finally(() => { dkRound(); render(true); }); break;
    case "dkReady": count3(g.dk, dkGo, 800); render(true); break;
    case "dkHit": dkHit(b.dataset.v === "1"); break;
    case "dkAfter": dkAfter(); break;
    case "dkGacha": startGacha(g.dk.losers, 1, "deko", g.dk, soleBest(S.members.map((_, i) => i), (i) => g.dk.score[i])); render(true); break;
    case "dkAccept": applyAdds(); g.gacha = []; g.phase = "play"; dkRound(); render(true); break;
    // ダウト
    case "duStart": duRound(); render(true); break;
    case "duTalk": g.du.phase = "talk"; render(true); break;
    case "duVote": g.du.phase = "vote"; render(true); break;
    case "duPick": g.du.votes[i] = b.dataset.v; render(); break;
    case "duOpen": duOpen(); break;
    case "duGacha": startGacha(g.du.losers, 1, "doubt", g.du); render(true); break;
    case "duAccept": { applyAdds(); g.gacha = []; g.phase = "play"; const last = g.du.k + 1 >= S.members.length; if (last) duRound(); else { g.du.k++; duTurn(); } render(true); break; }
    // 早押し雑学クイズ
    case "qzStart": qzRound(); render(true); break;
    case "qzGo": qzNext(); render(true); break;
    case "qzAns": qzAnswer(b.dataset.v); break;
    case "qzReveal": qzReveal(); break;
    case "qzWrongNext": qzWrongNext(); break;
    case "qzAfter": qzAfter(); break;
    case "qzGacha": startGacha(g.qz.losers, 1, "quiz", g.qz, soleBest(S.members.map((_, i) => i), (i) => g.qz.score[i])); render(true); break;
    case "qzAccept": applyAdds(); g.gacha = []; g.phase = "play"; qzRound(); render(true); break;
    // テンション伝言
    case "fcStart": fcRound(); render(true); break;
    case "fcAct": count3(g.fc, () => { g.fc.phase = "act"; play("coin"); render(true); startTimer(FC_SEC, () => { if (S.game?.fc?.phase === "act") { g.fc.phase = "guess"; render(true); } }); }, 800); render(true); break;
    case "fcStop": if (g.fc.phase === "act") { stopTimer(); g.fc.phase = "guess"; render(true); } break;
    case "fcGuess": fcGuess(b.dataset.v); break;
    case "fcAfter": fcAfter(); break;
    case "fcGacha": startGacha(g.fc.losers, 1, "face", g.fc, soleBest(S.members.map((_, i) => i), (i) => g.fc.score[i])); render(true); break;
    case "fcAccept": applyAdds(); g.gacha = []; g.phase = "play"; fcRound(); render(true); break;
    // ハグタイム当て
    case "hgStart": hgRound(); render(true); break;
    case "hgGo": count3(g.hg, () => { hgGo(); render(true); }, 800); render(true); break;
    case "hgStop": hgStop(); break;
    case "hgGacha": startGacha([g.hg.who, g.hg.mate], 1, "hug", g.hg); render(true); break;
    case "hgNext": g.hg.k++; hgRound(); render(true); break;
    case "hgAccept": applyAdds(); g.gacha = []; g.phase = "play"; g.hg.k++; hgRound(); render(true); break;
    // こしょばし我慢
    case "tkStart": tkRound(); render(true); break;
    case "tkPass": g.tk.last = g.tk.who; g.tk.k++; tkRound(); render(true); break;
    case "tkGo": count3(g.tk, () => { g.tk.phase = "play"; play("coin"); render(true); startTimer(TK_SEC, () => { if (S.game?.tk?.phase === "play") { tkEnd(false); render(true); } }); }, 800); render(true); break;
    case "tkLaugh": if (g.tk.phase === "play") { tkEnd(true); render(true); } break;
    case "tkGacha": startGacha([g.tk.who], 1, "tickle", g.tk); render(true); break;
    case "tkNext": g.tk.k++; tkRound(); render(true); break;
    case "tkAccept": applyAdds(); g.gacha = []; g.phase = "play"; g.tk.k++; tkRound(); render(true); break;
    // ポッキーゲーム
    case "pkStart": pkRound(); render(true); break;
    case "pkGo": count3(g.pk, () => { g.pk.phase = "play"; play("coin"); render(true); }, 800); render(true); break;
    case "pkEnd": if (g.pk.phase === "play") { pkEnd(b.dataset.v); render(true); } break;
    case "pkGacha": startGacha(g.pk.losers, 1, "pocky", g.pk); render(true); break;
    case "pkNext": g.pk.k++; pkRound(); render(true); break;
    case "pkAccept": applyAdds(); g.gacha = []; g.phase = "play"; g.pk.k++; pkRound(); render(true); break;
    case "hlStart": hlRound(); render(true); break;
    case "hlGuess": hlGuess(b.dataset.v === "up"); break;
    case "hlNext": hlNext(); render(true); break;
    case "hlCont": hlCont(); render(true); break;
    case "hlStop": hlStop(); render(true); break;
    case "rtPass": rtPass(); break;
    case "dateRel": S.dateRel = oneOf(b.dataset.v, Object.keys(DATE_REL), "first"); store.set("nd_daterel", S.dateRel); render(); break;
    case "dateToggle": S.date = !S.date; store.set("nd_date", S.date); if (S.modeTab === "date") S.modeTab = null; render(); break;
    case "gamble": S.gamble = !S.gamble; store.set("nd_gamble", S.gamble); render(); break;
    case "hlGacha": startGacha([g.hl.loser], g.hl.x || 1, "hilo", g.hl); render(true); break;
    case "hlAccept": applyAdds(); g.gacha = []; g.phase = "play"; hlRound(); render(true); break;
    // 反射神経バトル
    case "rfStyle": g.rf.style = b.dataset.v === "multi" ? "multi" : "solo"; store.set("nd_rfstyle", g.rf.style); render(); break;
    case "rfStart": rfRound(); render(true); break;
    case "rfMNext": g.rf.h++; g.rf.phase = "mhand"; render(true); break;
    case "rfGo": rfGo(); render(true); break;
    case "rfNext": g.rf.k++; rfBegin(); render(true); break;
    case "rfGacha": startGacha(g.rf.losers, 1, "reflex", g.rf, soleBest(S.members.map((_, i) => i), (i) => (g.rf.res[i] && !g.rf.res[i].fly && g.rf.res[i].ms < RF_LATE ? -g.rf.res[i].ms : null))); render(true); break;
    case "rfAccept": applyAdds(); g.gacha = []; g.phase = "play"; rfRound(); render(true); break;
    // 声デカ選手権
    case "vcStart": vcAsk().then((ok) => { g.vc.noMic = !ok; vcRound(); render(true); }); break;
    case "vcQuiet": S.vcQuiet = b.dataset.v === "1"; store.set("nd_vcquiet", S.vcQuiet); render(); break;
    case "vcGo": vcCount(); render(true); break;
    case "vcNext": g.vc.k++; vcBegin(); render(true); break;
    case "vcPick": g.vc.res = S.members.map((_, j) => (j === i ? 0 : 1)); g.vc.k = S.members.length - 1; g.turn++; vcRank(); render(true); break;
    case "vcGacha": startGacha(g.vc.losers, S.level === "jigoku" ? 2 : 1, "voice", g.vc, soleBest(S.members.map((_, i) => i), (i) => g.vc.res[i])); render(true); break;
    case "vcAccept": applyAdds(); g.gacha = []; g.phase = "play"; vcRound(); render(true); break;

    // ため・1人ずつの演出をタップで飛ばす
    case "holdSkip": holdDone(); break;
    case "rvSkip": rvSkip(); break;

    // ピタッとストップ
    case "spDir": g.sp.dir = ["up", "blind"].includes(b.dataset.v) ? b.dataset.v : "down"; store.set("nd_spdir", g.sp.dir); render(); break;
    case "spStart": spRound(); render(true); break;
    case "spReady": spCount(); render(true); break;
    case "spNext": g.sp.k++; spBegin(); render(true); break;
    case "spReveal": spReveal(); render(true); break;
    case "spGacha": {
      const sp = g.sp, n = sp.exactAny ? 2 : 1;
      g.add = new Map(sp.losers.map((t) => [t, n])); g.addReason = "stop";
      makeGacha(sp.losers, n, soleBest(S.members.map((_, i) => i), (i) => (sp.res[i].over ? null : -sp.res[i].diff)));
      g.doer = -1; g.phase = "batsu"; sp.phase = "batsu"; render(true); break;
    }
    case "spAccept": applyAdds(); g.gacha = []; g.phase = "play"; spRound(); render(true); break;
    case "spAgain": spRound(); render(true); break;

    // 全力シェイク
    case "skStart": skAsk().finally(() => { skRound(); render(true); }); break;
    case "skReady": skCount(); render(true); break;
    case "skNext": g.sk.k++; skBegin(); render(true); break;
    case "skRetry": skRound(); render(true); break;
    case "skGacha": {
      const sk = g.sk, n = S.level === "jigoku" ? 2 : 1;
      g.add = new Map(sk.losers.map((t) => [t, n])); g.addReason = "shake";
      makeGacha(sk.losers, n, soleBest(S.members.map((_, i) => i), (i) => sk.cnt[i]));
      g.doer = -1; g.phase = "batsu"; sk.phase = "batsu"; render(true); break;
    }
    case "skAccept": applyAdds(); g.gacha = []; g.phase = "play"; skRound(); render(true); break;

    // ピッタリ予想
    case "ptBegin": ptRound(); render(true); break;
    case "ptSkip": g.pt.round--; ptRound(); render(true); break;
    case "ptStart": g.pt.phase = "hand"; render(true); break;
    case "ptHand": g.pt.input = ""; g.pt.phase = "input"; render(true); break;
    case "ptKey": ptKey(b.dataset.v); play("tick"); render(); break;
    case "ptOk": {
      const pt = g.pt;
      if (pt.input === "") break;
      pt.guess[pt.order[pt.k]] = +pt.input; pt.input = ""; pt.k++;
      pt.phase = pt.k < pt.order.length ? "hand" : "done";
      vib(20);
      render(true); break;
    }
    case "ptAns": g.pt.input = ""; g.pt.phase = "answer"; render(true); break;
    case "ptAnsOk": if (g.pt.input === "") break; g.pt.answer = +g.pt.input; g.pt.input = ""; hold("一番遠いのは…", 1800, ptReveal); break;
    case "ptGacha": {
      const pt = g.pt, x = pt.exact.length ? 2 : 1;
      g.add = new Map(pt.losers.map((t) => [t, x])); g.addReason = "pit";
      makeGacha(pt.losers, x, soleBest(pt.order, (i) => -Math.abs(pt.guess[i] - pt.answer)));
      g.phase = "batsu"; pt.phase = "batsu"; render(true); break;
    }
    case "ptNext": applyAdds(); g.gacha = []; g.phase = "play"; ptRound(); render(true); break;

    // ぶっちゃけ投票
    case "vStart": g.vt.phase = "hand"; render(true); break;
    case "vSkip": g.vt.round--; startVoteRound(); render(true); break;
    case "vHand": g.vt.phase = "vote"; render(true); break;
    case "vPick":
      g.vt.votes[g.vt.order[g.vt.k]] = i; g.vt.k++;
      g.vt.phase = g.vt.k < S.members.length ? "hand" : "done";
      play("tick"); vib(20);
      render(true); break;
    case "vReveal": voteCountStart(); break;
    case "vcSkip": voteCountEnd(); break;
    case "vGacha":
      g.add = new Map(g.vt.top.map((t) => [t, 1])); g.addReason = "vote";
      g.gacha = [...g.add].map(([t, n]) => ({ i: t, n, ...drawBatsu(t) }));
      g.phase = "batsu"; g.vt.phase = "batsu"; render(true); break;
    case "vNext": applyAdds(); g.gacha = []; startVoteRound(); render(true); break;
    case "vSafe": g.gacha = []; startVoteRound(); render(true); break;
    case "vRunoff": voteRunoff(); render(true); break;

    // 夜モード
    case "nightPick":
      if (b.dataset.v === "off") { S.night = false; nightSave(false); render(); break; }
      if (b.dataset.v === "shinya" && S.night !== "shinya") { S.nightAsk = "shinya"; render(); window.scrollTo(0, 0); }
      else { S.night = b.dataset.v; nightSave(S.night); render(); }
      break;
    case "nightAskOpen": S.sheet = false; S.nightAsk = b.dataset.v === "shinya" ? "shinya" : "yoru"; render(); window.scrollTo(0, 0); break;
    case "nightOn": S.night = S.nightAsk || "yoru"; S.nightAsk = false; nightSave(S.night); render(); break;
    case "nightLv": // 深夜に上げる時は確認画面をはさむ（最初の画面だけ）
      if (b.dataset.v === "shinya" && S.night !== "shinya") { if (S.screen === "home") { S.sheet = false; S.nightAsk = "shinya"; render(); window.scrollTo(0, 0); } break; }
      S.night = b.dataset.v; nightSave(S.night); render(); break;
    case "nightOff": S.night = false; S.nightAsk = false; S.sheet = false; nightSave(false); render(); break;
    case "nightCancel": S.nightAsk = false; render(); break;
    case "ng": S.members[i].ng = !S.members[i].ng; saveMembers(); render(); break;
    // 案09 人ごとのお酒なし（全員なら設定の「お酒なし」と同じ）
    case "so": if (S.members[i].so) delete S.members[i].so; else S.members[i].so = true; saveMembers(); render(); break;
    // 性別：押したらその性別、もう1回押したら未設定に戻る
    case "sex": { const m = S.members[i]; if (m.sex === b.dataset.v) delete m.sex; else m.sex = b.dataset.v; saveMembers(); render(); break; }
    case "pass": g.st.pass[g.doer]++; airPass(); g.add = new Map(); advance(); break;

    // 時限爆弾
    case "bombPeek":
      g.phase = "bombPeek";
      g.card = { kind: `${S.members[g.doer].name}だけ見てええ`, bomb: true,
        html: `今から<mark style="--mc:#ff7a1a">${esc(g.bomb.cond)}</mark>奴を、こっそり監視しろ。爆発したら発表してもらう` };
      render(true); break;
    case "bombHide": g.bombJust = false; proceed(); break;

    // 当てはまらん → ランダムで別の人に回す（1枚につき1回、NGの人には夜お題を回さない）
    case "notme": {
      const c = g.card, from = g.doer;
      const pool = others(from).filter((j) => !c.yoru || okForYoru(j));
      if (!pool.length || !c.tpl) break;
      const to = pick(pool);
      g.st.notme[from]++;
      g.doer = to;
      g.card = makeCard(c.kind.replace(/（.*）$/, "") + `（${S.members[from].name}は当てはまらん）`, c.tpl, to, c.opts, { yoru: c.yoru, passed: true });
      render(true); break;
    }

    // リベンジ権
    case "revenge": g.phase = "revenge"; render(); break;
    case "revCancel": g.phase = "play"; render(); break;
    case "revTo": {
      const from = g.doer, c = g.card;
      g.rev[from] = false;
      g.st.rev[from]++; g.st.hit[i]++;
      g.doer = i;
      g.card = makeCard(c.kind.replace(/（.*押し付け）$/, "") + `（${S.members[from].name}から押し付け）`, c.tpl, i, c.opts, { alert: true, yoru: c.yoru });
      g.phase = "play";
      render(true); break;
    }
    default: liveClick(act, b, g, i) || extraClick(act, b, g, i) || newClick(act, b, g, i) || newClick2(act, b, g, i) || newClick3(act, b, g, i) || newClick4(act, b, g, i) || newClick5(act, b, g, i, e) || tonightClick(act, b, g, i);
  }
}
app.addEventListener("click", onClick);
// 全力シェイクの連打モード：click だと遅いので押した瞬間に数える
// ピタッとストップ：パソコンはスペース（かEnter）でも止められる
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "kjNextIn" && !e.isComposing) { e.preventDefault(); kjAddNext(); return; }
  if ((e.code === "Space" || e.key === "Enter") && S.game?.sp?.phase === "play" && S.screen === "stop" && !e.target.closest?.("input,textarea")) { e.preventDefault(); spStop(); }
});
// 反射神経バトル：押した瞬間に判定
// 反射神経（みんな同時）：指ごとに自分のエリアで数える。押した瞬間の時刻（e.timeStamp）で測る
app.addEventListener("pointerdown", (e) => { const z = e.target.closest("[data-wk]"); if (z && S.game?.wk?.phase === "play") { e.preventDefault(); wkTap(+z.dataset.wk); } });
app.addEventListener("pointerdown", (e) => { const z = e.target.closest("[data-qz]"); if (z && S.game?.qz?.phase === "q") { e.preventDefault(); qzBuzz(+z.dataset.qz); } });
app.addEventListener("pointerdown", (e) => { const z = e.target.closest("[data-ny]"); if (z && S.game?.ny?.phase === "play") { e.preventDefault(); nyTap(+z.dataset.ny, e.timeStamp); } });
app.addEventListener("pointerdown", (e) => { const z = e.target.closest("[data-zone]"); if (z && S.game?.rf?.phase === "mwait") { e.preventDefault(); rfZoneTap(+z.dataset.zone, e.timeStamp); } });
app.addEventListener("pointerdown", (e) => { if (e.target.closest('[data-tap="rf"]') && S.game?.rf?.phase === "wait") { e.preventDefault(); rfTap(); } });
// ピタッとストップ：押した瞬間に止める（click を待つと遅れる）
app.addEventListener("pointerdown", (e) => { if (e.target.closest('[data-tap="stop"]') && S.game?.sp?.phase === "play") { e.preventDefault(); spStop(); } });
app.addEventListener("pointerdown", (e) => { if (e.target.closest('[data-tap="sk"]') && S.game?.sk?.phase === "play" && S.game.sk.manual) { e.preventDefault(); skHit(); } });
// 長押しで見る：押してる間だけ .on
app.addEventListener("pointerdown", (e) => {
  const pk = e.target.closest("[data-peek]") || (!e.target.closest("button, a, input") && e.target.closest("#card")?.querySelector("[data-peek]"));
  if (!pk) return;
  e.preventDefault();
  pk.classList.add("on", "seen");
  try { pk.setPointerCapture(e.pointerId); } catch {}
  play("flip");
  vib(12);
});
const peekOff = () => document.querySelectorAll("[data-peek].on").forEach((el) => el.classList.remove("on"));
["pointerup", "pointercancel", "blur"].forEach((ev) => window.addEventListener(ev, peekOff));
app.addEventListener("contextmenu", (e) => { if (e.target.closest("[data-peek]") || e.target.closest("#card")?.querySelector("[data-peek]")) e.preventDefault(); });

// ---------- 画面の高さ ----------
// ホーム画面に追加して全画面で開くと、iPhoneが高さを時計の分だけ短く数えることがある。
// 時計の裏まで描いてる時（上の安全領域がある時）は、画面そのものの高さを使う
function fixHeight() {
  let h = window.innerHeight;
  try {
    const standalone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;top:0;height:0;padding-top:env(safe-area-inset-top,0px);visibility:hidden";
    document.body.appendChild(probe);
    const top = probe.offsetHeight; probe.remove();
    const portrait = window.innerHeight > window.innerWidth;
    if (standalone && top > 0 && portrait) h = Math.max(h, screen.height);
  } catch {}
  document.documentElement.style.setProperty("--app-h", h + "px");
}
// 起動直後は上の安全領域がまだ0のことがあるので、少し後にも測り直す
fixHeight();
[150, 600, 1500].forEach((ms) => setTimeout(fixHeight, ms));
window.addEventListener("popstate", () => {
  if (S._skipPop) { S._skipPop = false; return; }
  if (!S._gh || !isStage(S.screen)) return;
  try { history.pushState({ nd: 1 }, ""); } catch {}
  if (S.menu && S.ask === "home") return;
  S.menu = true; S.ask = "home"; S.askBar = true; render();
});
window.addEventListener("resize", fixHeight);
window.addEventListener("pageshow", fixHeight);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") setTimeout(fixHeight, 100); });
window.addEventListener("orientationchange", () => setTimeout(fixHeight, 300));

// ---------- 札のスワイプ：右でクリア、左で番の人に罰 ----------
let drag = null;
const canSwipe = () => {
  const g = S.game;
  return g && !g.intro && (S.screen === "odai" || S.screen === "sugoroku") && g.phase === "play" && !g.double && g.card?.solo && !needsPick(g.card.tpl) && g.penOpen !== g.card && !(S.screen === "sugoroku" && !g.rolled);
};
app.addEventListener("pointerdown", (e) => {
  const card = e.target.closest("#card");
  if (!card || !canSwipe() || e.target.closest("button")) return;
  drag = { x: e.clientX, y: e.clientY, card, dx: 0, on: false };
});
window.addEventListener("pointermove", (e) => {
  if (!drag) return;
  let dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (!drag.on) {
    if (Math.abs(dx) < 8) return;
    if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; } // 縦の動きはスワイプ扱いしない
    drag.on = true; drag.card.classList.add("dragging");
  }
  if (S.flip) dx = -dx; // 上下反転中は左右も逆
  drag.dx = dx;
  const p = Math.max(-1, Math.min(1, dx / 110));
  drag.card.style.transform = `translateX(${S.flip ? -dx : dx}px) rotate(${(S.flip ? -dx : dx) / 18}deg)`;
  drag.card.style.setProperty("--sw-ok", Math.max(0, p).toFixed(2));
  drag.card.style.setProperty("--sw-ng", Math.max(0, -p).toFixed(2));
});
const endDrag = () => {
  if (!drag) return;
  const { card, dx, on } = drag;
  drag = null;
  card.classList.remove("dragging");
  if (!on) return;
  if (Math.abs(dx) > 90) {
    const g = S.game;
    const out = (S.flip ? -dx : dx) > 0 ? 1 : -1;
    card.style.transition = "transform .22s ease-in";
    card.style.transform = `translateX(${out * 520}px) rotate(${out * 24}deg)`;
    vib(dx > 0 ? 20 : [30, 30, 30]);
    const r = card.getBoundingClientRect();
    spreadFx(dx > 0 ? r.right : r.left, r.top + r.height / 2, dx < 0);
    if (dx < 0) outToast();
    setTimeout(() => { if (!busyGame()) try { S.hist.push(structuredClone(g)); if (S.hist.length > 20) S.hist.shift(); } catch {} g.add = dx > 0 ? new Map() : new Map([[g.doer, 1]]); finishCard(); }, 200);
  } else {
    card.style.transition = "transform .3s cubic-bezier(.3,1.6,.5,1)";
    card.style.transform = "";
    card.style.setProperty("--sw-ok", 0); card.style.setProperty("--sw-ng", 0);
  }
};
window.addEventListener("pointerup", endDrag);
window.addEventListener("pointercancel", endDrag);
overlay.addEventListener("click", onClick);
overlay.addEventListener("scroll", (e) => { if (overlay._kind === "sheet" && e.target.classList?.contains("sheet")) S.sheetY = e.target.scrollTop; }, true); // 設定のスクロール位置を覚えとく
sheetSwipeInit(overlay);

render();
bootAnim();

// 案35 「ゲームをやめる」は長押し（1.2秒）。確認画面を挟まんでも、うっかり押しではやめへん
{
  let hb = null, hT = 0;
  const HOLD_MS = 1200;
  const stop = (done) => {
    if (!hb) return;
    clearTimeout(hT);
    hb.classList.remove("holding");
    if (!done) { const sm = hb.querySelector(".hold-sub"); if (sm) { sm.textContent = "もうちょい長く押して"; hb.classList.add("hold-hint"); } }
    hb = null;
  };
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("[data-hold]");
    if (!b) return;
    hb = b; b.classList.remove("hold-hint"); b.classList.add("holding");
    hT = setTimeout(() => {
      const v = b.dataset.hold; stop(true); vib([30, 20, 50]);
      if (v === "home") { stopTimer(); S.menu = false; S.ask = null; S.screen = "home"; S.step = 2; render(); }
    }, HOLD_MS);
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((t) => document.addEventListener(t, (e) => { if (hb && (t !== "pointerleave" || e.target === hb)) stop(false); }, true));
  document.addEventListener("contextmenu", (e) => { if (e.target.closest("[data-hold]")) e.preventDefault(); });
}

// 案14 LINEや電話で他のアプリに行ったら時計を止める。戻ったら続きから（ひとこと出す）
document.addEventListener("visibilitychange", () => {
  if (!isStage(S.screen)) return;
  if (document.visibilityState === "hidden") { S.away = true; clockHold(true); return; }
  if (!S.away) return;
  S.away = false;
  if (!(S.menu || S.sheet || S.rules || S.scores || S.ruleSheet || S.inout)) clockHold(false);
  if (modeTimer || S.game?.bp?.phase === "play" || ["ng", "wf", "gs", "hm"].some((k) => S.game?.[k]?.endAt)) {
    const t = document.createElement("div");
    t.className = "away-toast"; t.setAttribute("role", "status");
    t.innerHTML = `${ICON.timer}<span>離れてる間は時計を止めてた。続きから</span>`;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }
});

// 案42 タブの選択（黄色い丸）が前のタブから、すーっと動いてくる
function tabSlide(btn, from) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (from.x === btn.offsetLeft) return;
  // 色は変わり終わった後の色を取る。タブを作り直さず書きかえるようになってから、押した直後は色がまだ灰色→黄色の途中で、丸が見えへんかった
  btn.style.transition = "none"; const bg = getComputedStyle(btn).backgroundColor; btn.style.removeProperty("transition");
  const pill = document.createElement("i");
  pill.className = "tab-pill"; pill.dataset.fx = "1";
  Object.assign(pill.style, { left: from.x + "px", width: from.w + "px", top: btn.offsetTop + "px", height: btn.offsetHeight + "px", background: bg });
  btn.parentElement.appendChild(pill);
  btn.classList.add("pill-on");
  requestAnimationFrame(() => requestAnimationFrame(() => { pill.style.left = btn.offsetLeft + "px"; pill.style.width = btn.offsetWidth + "px"; }));
  btn.parentElement.querySelectorAll(".tab-pill").forEach((x) => x !== pill && x.remove()); btn.parentElement.querySelectorAll(".pill-on").forEach((x) => x !== btn && x.classList.remove("pill-on")); // 続けて押した時、前の丸は消す
  setTimeout(() => { pill.remove(); btn.classList.remove("pill-on"); }, 360);
}

// 案41 下から出てくるシートは、上の方をつかんで下へ払うと閉じる
{
  let sd = null;
  document.addEventListener("pointerdown", (e) => {
    const sh = e.target.closest(".sheet");
    if (!sh || e.target.closest("button:not(.sheet-grip),input,textarea,select,[data-hold]")) return;
    const r = sh.getBoundingClientRect();
    if (e.clientY - r.top > 64 || sh.scrollTop > 0) return;
    sd = { sh, y: e.clientY, dy: 0, t: Date.now() };
  });
  window.addEventListener("pointermove", (e) => {
    if (!sd) return;
    sd.dy = Math.max(0, e.clientY - sd.y);
    if (sd.dy > 4) { sd.sh.style.transition = "none"; sd.sh.style.transform = `translateY(${sd.dy}px)`; }
  });
  const end = () => {
    if (!sd) return;
    const { sh, dy, t } = sd; sd = null;
    if (dy > 8) { const kill = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; window.addEventListener("click", kill, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", kill, { capture: true }), 60); }
    const fast = dy > 40 && dy / Math.max(1, Date.now() - t) > 0.5;
    if (dy > 110 || fast) {
      sh.style.transition = "transform .2s var(--ease-out)"; sh.style.transform = "translateY(110%)";
      setTimeout(() => sh.closest(".sheet-back")?.click(), 180);
    } else if (dy > 4) {
      sh.style.transition = "transform .3s var(--ease-out)"; sh.style.transform = "";
    }
  };
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}
