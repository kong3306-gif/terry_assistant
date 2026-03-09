const STOP = [
  "주가","주식","가격","현재","지금","얼마","얼마야","알려줘","조회","좀","은","는","이","가","어때",
  "시세","종목","전일대비","기준","상태","야","원","넘으면","이상이면","초과하면","되면","알림","목록","삭제","모두","전체",
  "아래로","이하","미만","밑으로","내려가면"
];

// 자주 쓰는 별칭 → 정식 종목명(Resolve 단계에서 유리)
const ALIAS = {
  "삼전": "삼성전자",
  "현차": "현대차",
  "엘화": "LG화학",
  "하이닉스": "SK하이닉스",
  "네이버": "NAVER", // 사용자가 네이버라고 입력해도 통과 (resolveStock에서 매칭되면 OK)
  "삼성SDI": "삼성SDI",
  "sdi": "삼성SDI",
};

export function extractCompanyName(msg) {
  let s = (msg ?? "").trim();

  // 알림/주가 관련 단어 제거
  for (const w of STOP) s = s.split(w).join(" ");

  // 특수문자 제거(한글/영문/숫자/공백만)
  s = s
    .replace(/[^가-힣A-Za-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // 별칭 보정 (공백 제거 후 비교)
  const key = s.replace(/\s+/g, "");
  if (ALIAS[key]) return ALIAS[key];

  // 숫자 제거 (가격 숫자 제거)
  const companyOnly = s.replace(/\d+/g, "").trim();

  return companyOnly.length >= 2 ? companyOnly : null;
}
