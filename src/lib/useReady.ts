import { useEffect, useRef, useState } from 'react';
import { play } from './sound';
import { isClockPaused } from './useCountdown';

/** 3・2・1のカウントダウン（タイマーでいきなり始まるモード共通）。run(go) で 3→2→1 と心臓の音でドクンと数えて、0で go。数えてない間 count は 0 */
export function useReady(ms = 800) {
  const [count, setCount] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const run = (go: () => void) => {
    clear();
    let n = 3;
    setCount(3);
    play('heart');
    // 34 メニュー・結果シートを開いてる間は3・2・1も止める
    const step = () => {
      if (isClockPaused()) { timers.current = [setTimeout(step, 200)]; return; }
      n--;
      if (n <= 0) { timers.current = []; setCount(0); go(); return; }
      setCount(n);
      play('heart');
      timers.current = [setTimeout(step, ms)];
    };
    timers.current = [setTimeout(step, ms)];
  };
  useEffect(() => clear, []);
  return { count, run };
}
