/** 網頁預覽：用瀏覽器內建的語音（沒有就安靜略過） */
function synth(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
    ? window.speechSynthesis
    : null;
}

export function say(text: string): void {
  const s = synth();
  if (!s) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-TW';
  s.speak(u);
}

export function hush(): void {
  synth()?.cancel();
}
