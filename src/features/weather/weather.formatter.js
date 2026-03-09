function fmtNum(x, suffix = "") {
  if (x == null || Number.isNaN(x)) return "정보없음";
  return `${x}${suffix}`;
}

function skyText(sky, pty) {
  const p = Number(pty ?? 0);
  if (p === 1) return "비";
  if (p === 2) return "비/눈";
  if (p === 3) return "눈";
  if (p === 4) return "소나기";

  const s = Number(sky ?? 0);
  if (s === 1) return "맑음";
  if (s === 3) return "구름많음";
  if (s === 4) return "흐림";
  return "정보없음";
}

function pmLevelPm25(pm25) {
  if (pm25 == null) return "정보없음";
  const v = Number(pm25);
  if (v <= 15) return "좋음";
  if (v <= 35) return "보통";
  if (v <= 75) return "나쁨";
  return "매우나쁨";
}

export function formatNow({ displayName, now, air }) {
  const lines = [];
  lines.push(`현재 ${displayName}`);
  if (now) lines.push(`기온 ${fmtNum(now.tempC,"°C")} · 습도 ${fmtNum(now.humidity,"%")} · 풍속 ${fmtNum(now.windMs,"m/s")}`);
  if (air) lines.push(`미세먼지(PM2.5) ${fmtNum(air.pm25,"㎍/㎥")} (${pmLevelPm25(air.pm25)}) · PM10 ${fmtNum(air.pm10,"㎍/㎥")}`);
  return lines.join("\n");
}

export function formatTomorrow({ displayName, tomorrow, air }) {
  const lines = [];
  lines.push(`내일 ${displayName}`);
  if (tomorrow) {
    lines.push(`최저 ${fmtNum(tomorrow.tminC,"°C")} · 최고 ${fmtNum(tomorrow.tmaxC,"°C")}`);
    lines.push(`강수확률 ${fmtNum(tomorrow.pop,"%")} · 하늘 ${skyText(tomorrow.sky, tomorrow.pty)}`);
  }
  if (air) lines.push(`(참고) 현재 PM2.5 ${fmtNum(air.pm25,"㎍/㎥")} (${pmLevelPm25(air.pm25)})`);
  return lines.join("\n");
}

function dowKorean(d) { return ["일","월","화","수","목","금","토"][d.getDay()]; }
function md(d) { return `${String(d.getMonth()+1).padStart(2,"0")}/${String(d.getDate()).padStart(2,"0")}`; }

export function formatWeek({ displayName, series, tmFc }) {
  const lines = [];
  lines.push(`주간 ${displayName} (3~10일, 발표 ${tmFc})`);
  for (const it of series) {
    const label = `${md(it.date)}(${dowKorean(it.date)})`;
    lines.push(`${label} 최저 ${fmtNum(it.tminC,"°C")} / 최고 ${fmtNum(it.tmaxC,"°C")} · 강수확률 ${fmtNum(it.pop,"%")}`);
  }
  return lines.join("\n");
}
