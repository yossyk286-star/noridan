import { File, Paths } from 'expo-file-system';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { dropFile } from './tmpfile';

/** 逆さまものまね：録った声（16bit・モノラル）。Web版の gyClean と同じ整え方 */
export type Clip = { x: Int16Array; rate: number };

/** 前後の無音を切って、大きさをそろえる。声が入ってへんかったら null */
export function cleanClip(chunks: Int16Array[], rate: number): Clip | null {
  const len = chunks.reduce((s, c) => s + c.length, 0);
  const x = new Int16Array(len);
  let o = 0;
  for (const c of chunks) { x.set(c, o); o += c.length; }
  let pk = 0;
  for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(x[i]));
  if (pk < 0.02 * 32768) return null;
  const th = pk * 0.08, pad = Math.round(rate * 0.06);
  let s = 0, e = len - 1;
  while (s < e && Math.abs(x[s]) < th) s++;
  while (e > s && Math.abs(x[e]) < th) e--;
  s = Math.max(0, s - pad);
  e = Math.min(len, e + pad);
  if (e - s < rate * 0.15) return null;
  const out = x.slice(s, e), k = (0.9 * 32767) / pk;
  for (let i = 0; i < out.length; i++) out[i] = Math.round(out[i] * k);
  return { x: out, rate };
}

/** WAV にする（rev で前後をひっくり返す） */
export function toWav({ x, rate }: Clip, rev: boolean): Uint8Array {
  const n = x.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const tag = (at: number, t: string) => { for (let i = 0; i < 4; i++) v.setUint8(at + i, t.charCodeAt(i)); };
  tag(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); tag(8, 'WAVE'); tag(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  tag(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, x[rev ? n - 1 - i : i], true);
  return new Uint8Array(buf);
}

let player: AudioPlayer | null = null;
let uri: string | null = null;
let no = 0;
/** 鳴らすのを止めて、鳴らすために作った一時ファイルを消す */
export function stopClip() {
  try { player?.pause(); player?.remove(); } catch {}
  player = null;
  dropFile(uri);
  uri = null;
}
export function playClip(c: Clip, rev: boolean) {
  stopClip();
  try {
    const f = new File(Paths.cache, `gyaku-${Date.now()}-${++no}.wav`);
    f.create({ overwrite: true });
    uri = f.uri;
    f.write(toWav(c, rev));
    player = createAudioPlayer({ uri: f.uri });
    player.play();
  } catch { stopClip(); }
}
