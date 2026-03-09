/**
 * 일정 출력 문장 포맷 유틸
 * - 0개:  "이번 주 목요일은 등록된 일정이 없습니다."
 * - 1개:  "이번 주 목요일 18시에 대흥회 모임이 있습니다."
 * - 2개+: "이번 주 목요일 18시에 대흥회 모임, 20시에 친구약속이 있습니다."
 */

export function formatTimeKoreanHHMM(hhmm) {
  const [hhStr, mmStr] = String(hhmm || "").split(":");
  const hh = Number(hhStr);
  const mm = Number(mmStr);

  if (!Number.isFinite(hh)) return "";
  if (!Number.isFinite(mm) || mm === 0) return `${hh}시`;
  return `${hh}시 ${mm}분`;
}

/**
 * 항목 shape 예시:
 * { time: "18:00", title: "대흥회 모임" }
 * { time: "20:00", title: "친구약속" }
 */
export function formatScheduleSentence(dateLabel, items) {
  if (!Array.isArray(items) || items.length === 0) {
    return `${dateLabel}은 등록된 일정이 없습니다.`;
  }

  const sorted = [...items].sort((a, b) =>
    String(a?.time || "").localeCompare(String(b?.time || ""))
  );

  const parts = sorted.map((it) => {
    const t = formatTimeKoreanHHMM(it?.time);
    const title = String(it?.title ?? it?.text ?? "").trim();
    return `${t}에 ${title}`.replace(/\s+/g, " ").trim();
  });

  if (parts.length === 1) return `${dateLabel} ${parts[0]}이 있습니다.`;
  return `${dateLabel} ${parts.join(", ")}이 있습니다.`;
}

/**
 * 일정 저장 시 제목 정리
 * 예) "대흥회 모임 해 놔" -> "대흥회 모임"
 */
export function cleanScheduleTitle(raw) {
  return String(raw || "")
    .replace(/(해\s*놔|해줘|추가해|등록해|등록해줘|넣어줘|잡아줘)\s*$/g, "")
    .trim();
}
