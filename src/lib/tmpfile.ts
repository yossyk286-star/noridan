import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import { RecordingPresets, type RecordingOptions } from 'expo-audio';

/** 26 声の大きさを測るだけの録音：一番小さい設定（音の中身は使わへん） */
export const METER_PRESET: RecordingOptions = { ...RecordingPresets.LOW_QUALITY, sampleRate: 16000, numberOfChannels: 1, bitRate: 16000, isMeteringEnabled: true };

/** 26 一時ファイル（測るための録音・罰カメラの写真）をスマホに残さんように消す */
export function dropFile(uri?: string | null) {
  if (!uri || Platform.OS === 'web') return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {}
}
