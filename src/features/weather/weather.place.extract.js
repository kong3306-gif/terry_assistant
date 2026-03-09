// Place extraction/normalization for KR weather queries
export function normalizeSidoAbbrev(s) {
  let t = String(s || "").trim();
  const repl = [
    ["전북", "전북특별자치도"],
    ["전남", "전라남도"],
    ["경북", "경상북도"],
    ["경남", "경상남도"],
    ["충북", "충청북도"],
    ["충남", "충청남도"],
    ["경기", "경기도"],
    ["강원", "강원특별자치도"],
    ["제주", "제주특별자치도"],
    ["서울", "서울특별시"],
    ["부산", "부산광역시"],
    ["대구", "대구광역시"],
    ["인천", "인천광역시"],
    ["광주", "광주광역시"],
    ["대전", "대전광역시"],
    ["울산", "울산광역시"],
    ["세종", "세종특별자치시"],
  ];
  for (const [a, b] of repl) {
    t = t.replace(new RegExp(`^${a}\s*`, "g"), `${b} `);
  }
  return t.replace(/\s+/g, " ").trim();
}

export function extractPlaceFromWeatherText(text) {
  const raw = String(text || "");
  let t = raw
    .replace(/(현재|지금|오늘|내일|모레|이번\s*주말|주말|날씨|어때|어떄|알려줘|알려\s*줘|말해줘|궁금해|기온|미세먼지|공기질)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  t = t.replace(/([가-힣]{2,})(?:의)?\s*$/g, "$1").trim();
  t = normalizeSidoAbbrev(t);

  if (!t) return null;

  t = t.replace(/\b(대한민국|한국|Korea|KR)\b/gi, " ").replace(/\s+/g, " ").trim();

  return t || null;
}
