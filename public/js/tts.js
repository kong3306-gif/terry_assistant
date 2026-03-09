let speaking = false;

export function stripForTTS(text) {
  return String(text || "")
    .replace(/출처:.*$/s, " ")   // 🔥 출처 음성 제거
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function speak(text) {

  if (!("speechSynthesis" in window)) return;
  if (!text) return;

  const cleaned = stripForTTS(text);
  if (!cleaned) return;

  window.speechSynthesis.cancel();

  const utter = new SpeechSynthesisUtterance(cleaned);
  utter.lang = "ko-KR";
  utter.rate = 1;
  utter.pitch = 1;

  speaking = true;
  utter.onend = () => speaking = false;

  setTimeout(() => {
    window.speechSynthesis.speak(utter);
  }, 100);

}