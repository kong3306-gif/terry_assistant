export function nowKSTStamp() {
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: true
  }).formatToParts(new Date());
  const get = (t) => parts.find(p => p.type === t)?.value;
  return `${get("year")}. ${get("month")}. ${get("day")}. ${get("dayPeriod")} ${get("hour")}:${get("minute")}`;
}

export function marketStatusKST() {
  const kst = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" }));
  const day = kst.getDay();
  const minutes = kst.getHours() * 60 + kst.getMinutes();
  const isWeekday = day >= 1 && day <= 5;
  if (!isWeekday) return "POST";
  const open = 9 * 60;
  const close = 15 * 60 + 30;
  if (minutes < open) return "PRE";
  if (minutes <= close) return "OPEN";
  return "POST";
}

export function nextWeekendKST() {
  const kst = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" }));
  const day = kst.getDay();
  const daysToSat = (6 - day + 7) % 7;
  const sat = new Date(kst); sat.setDate(kst.getDate() + daysToSat); sat.setHours(12,0,0,0);
  const sun = new Date(sat); sun.setDate(sat.getDate() + 1);
  return { sat, sun };
}
