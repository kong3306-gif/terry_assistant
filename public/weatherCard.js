function safe(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) => ({
    "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"
  }[m]));
}

function fmtIssuedAt(issuedAt) {
  // issuedAt: YYYYMMDDHHmm
  const s = String(issuedAt ?? "");
  if (s.length < 12) return "";
  const MM = s.slice(4,6);
  const DD = s.slice(6,8);
  const HH = s.slice(8,10);
  const mm = s.slice(10,12);
  return `${MM}/${DD} ${HH}:${mm}`;
}

export function renderWeatherCard(result, mode = "now") {
  if (!result?.ok) {
    return `<div class="weather-card"><div class="wc-title"><div class="wc-place">날씨</div><div class="wc-mode">오류</div></div><div class="wc-main">${safe(result?.text || "조회 실패")}</div></div>`;
  }

  const place = safe(result.location?.displayName || "지역");
  const modeLabel = mode === "week" ? "주간" : (mode === "tomorrow" ? "내일" : "현재");

  const lines = String(result.text || "").split("\n").map(s => s.trim()).filter(Boolean);

  const mainRows = [];
  for (let i = 1; i < Math.min(lines.length, 4); i++) {
    mainRows.push(`<div class="wc-row"><div class="wc-k">정보</div><div class="wc-v">${safe(lines[i])}</div></div>`);
  }

  let weekHtml = "";
  if (mode === "week" && Array.isArray(result.series)) {
    const wlines = result.series.map(it => {
      const d = new Date(it.date);
      const md = `${String(d.getMonth()+1).padStart(2,"0")}/${String(d.getDate()).padStart(2,"0")}`;
      const dow = ["일","월","화","수","목","금","토"][d.getDay()];
      const tmin = it.tminC ?? "—";
      const tmax = it.tmaxC ?? "—";
      const pop = it.pop ?? "—";
      return `<div class="wline"><div>${md}(${dow})</div><div>최저 ${tmin}° / 최고 ${tmax}° · ${pop}%</div></div>`;
    }).join("");
    weekHtml = `<div class="wc-week">${wlines}</div>`;
  }

  const issued = fmtIssuedAt(result.meta?.issuedAt);
  const issuedText = issued ? `발표: ${issued}` : "발표시간: 정보없음";

  return `
  <div class="weather-card">
    <div class="wc-title">
      <div class="wc-place">${place}</div>
      <div class="wc-mode">${modeLabel}</div>
    </div>
    <div class="wc-main">
      ${mainRows.join("") || `<div class="wc-row"><div class="wc-k">요약</div><div class="wc-v">${safe(lines[0] || "")}</div></div>`}
    </div>
    ${weekHtml}
    <div class="wc-foot">${safe(issuedText)} · 표시는 카카오 행정구역 기준(존재 지명만)</div>
  </div>
  `.trim();
}
