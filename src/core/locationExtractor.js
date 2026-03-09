const STOP = [
  // time/intent words (put longer phrases too; we'll sort by length anyway)
  "이번주말","이번 주말","이번주","이번 주","이번",
  "주말",
  "날씨","현재","지금","어때","알려줘","내일","모레","요약","예보",
  // weather-related tokens users might include
  "기온","비","눈","바람","습도","강수","미세먼지","pm2.5","pm10"
];

function stripParticles(s) {
  return String(s || "")
    .replace(/(은|는|이|가|을|를|에|에서|으로|로)\s*$/g, "")
    .trim();
}

export function extractLocation(msg) {
  let s = String(msg ?? "").trim();

  // Remove stop phrases (longer first to avoid leaving remnants like '이번')
  const stopSorted = [...STOP].sort((a, b) => b.length - a.length);
  for (const w of stopSorted) s = s.split(w).join(" ");

  // keep only Korean/latin/numbers/spaces
  s = s.replace(/[^\uAC00-\uD7A3A-Za-z0-9\s]/g, " ");
  s = s.replace(/\s+/g, " ").trim();

  s = stripParticles(s);

  // if user still has leading fillers like '이번', drop them
  s = s.replace(/^이번\s*/g, "").trim();

  return s.length >= 2 ? s : null;
}
