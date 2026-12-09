/**
 * 語音播報（走路倒數、天氣、每公里；跟練報動作名稱）。
 * 用 expo-speech 的原生模組（Expo Go 內建）。2026-12-09 以前打包的 Android APK 沒有這個模組
 * → 先問有沒有，沒有就安靜略過、不當機（所以不直接 import 'expo-speech'，它一載入就會要求模組存在）。
 */
import { requireOptionalNativeModule } from 'expo';

type NativeSpeech = {
  speak(id: string, text: string, options: { language?: string; rate?: number }): void;
  stop(): Promise<void>;
};

const native = requireOptionalNativeModule<NativeSpeech>('ExpoSpeech');
let nextId = 1;

/** 唸一句（中文）；前一句還沒唸完就排在後面。失敗一律安靜略過 */
export function say(text: string): void {
  try {
    native?.speak(String(nextId++), text, { language: 'zh-TW', rate: 1 });
  } catch {
    // 沒有語音也不影響走路紀錄
  }
}

/** 停止所有播報（離開畫面、按結束時） */
export function hush(): void {
  native?.stop().catch(() => undefined);
}
