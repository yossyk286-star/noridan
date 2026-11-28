import * as Speech from 'expo-speech';
import type { Segment } from '../types';

/** お題の読み上げ（端末の日本語音声を使う） */
export function speak(text: string) {
  if (!text) return;
  try {
    Speech.stop();
    Speech.speak(text, { language: 'ja-JP', rate: 1.05, pitch: 1.1 });
  } catch {}
}
/** 案7 結果・罰が決まった時の読み上げ（設定の読み上げがオンの時だけ。App が切り替える） */
let voiceOn = false;
export const setVoiceOn = (on: boolean) => { voiceOn = on; };
export const speakResult = (text: string) => { if (voiceOn) speak(text); };
export function stopSpeak() {
  try {
    Speech.stop();
  } catch {}
}
export const plain = (segs: Segment[]) => segs.map((s) => s.text).join('');
