/**
 * KMA 중기예보 regId 매핑 (확장용)
 * - landRegId: MidFcstInfoService/getMidLandFcst (권역 단위)
 * - taRegId  : MidFcstInfoService/getMidTa       (지점 단위)
 *
 * 현재 포함: 수도권(서울/인천/경기) + 6대도시(부산/대구/인천/광주/대전/울산) + 제주
 */

export const KMA_REGID_MAP = [
  // ===== 수도권 =====
  { key: "서울", landRegId: "11B00000", taRegId: "11B10101", aliases: ["서울", "서울시", "서울특별시"] },
  { key: "인천", landRegId: "11B00000", taRegId: "11B20201", aliases: ["인천", "인천시", "인천광역시"] },
  // 경기 대표지점은 수원(필요 시 세분화)
  { key: "경기", landRegId: "11B00000", taRegId: "11B20601", aliases: ["경기", "경기도", "수원", "성남", "고양", "용인", "부천", "안양", "평택", "파주", "의정부", "광명", "남양주", "하남", "시흥", "김포"] },

  // ===== 6대도시 =====
  // 부산/울산은 권역(부산/울산/경남) 공유
  { key: "부산", landRegId: "11H20000", taRegId: "11H20201", aliases: ["부산", "부산시", "부산광역시"] },
  { key: "울산", landRegId: "11H20000", taRegId: "11H20101", aliases: ["울산", "울산시", "울산광역시"] },

  // 대구(대구/경북)
  { key: "대구", landRegId: "11H10000", taRegId: "11H10701", aliases: ["대구", "대구시", "대구광역시"] },

  // 광주(광주/전남)
  { key: "광주", landRegId: "11F20000", taRegId: "11F20501", aliases: ["광주", "광주시", "광주광역시"] },

  // 대전(대전/세종/충남)
  { key: "대전", landRegId: "11C20000", taRegId: "11C20401", aliases: ["대전", "대전시", "대전광역시"] },

  // ===== 제주 =====
  { key: "제주", landRegId: "11G00000", taRegId: "11G00201", aliases: ["제주", "제주도", "제주특별자치도"] },
];

/**
 * 장소 텍스트에서 KMA 중기예보 regId(land/ta) 찾기
 * @param {string} placeText 예: "서울 성수동", "부산 해운대"
 * @returns {{ landRegId: string, taRegId: string } | null}
 */
export function lookupKmaRegIds(placeText = "") {
  const p = String(placeText || "").trim();
  if (!p) return null;

  // 1) includes 기반 빠른 매칭
  const hit = KMA_REGID_MAP.find(row =>
    Array.isArray(row.aliases) && row.aliases.some(a => a && p.includes(a))
  );
  if (hit) return { landRegId: hit.landRegId, taRegId: hit.taRegId };

  // 2) 공백/구두점 제거 후 느슨한 매칭
  const norm = p.replace(/[\s/·,()]+/g, "");
  const hit2 = KMA_REGID_MAP.find(row => {
    const keys = [row.key, ...(row.aliases || [])].filter(Boolean);
    return keys.some(k => norm.includes(String(k).replace(/[\s/·,()]+/g, "")));
  });
  if (hit2) return { landRegId: hit2.landRegId, taRegId: hit2.taRegId };

  return null;
}
