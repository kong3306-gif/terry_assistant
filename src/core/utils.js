/**
 * 공통 유틸
 */
export function normalizeIncomingText(payload) {
  if (typeof payload === "string") return payload;
  if (payload && typeof payload === "object") {
    return payload.text || payload.message || payload.content || payload.msg || "";
  }
  return "";
}

export function appendSourceLine(text, sourceLabel) {
  const t = String(text || "");
  if (!sourceLabel) return t;
  if (t.includes("[출처:")) return t;
  return `${t} [출처: ${sourceLabel}]`;
}
