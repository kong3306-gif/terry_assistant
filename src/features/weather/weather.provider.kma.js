import axios from "axios";

// KMA API 허브 (중기예보)
const KMA_HUB_BASE = "https://apihub.kma.go.kr/api/typ02/openApi/MidFcstInfoService";

function kstNow() {
  const d = new Date();
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return kst;
}

// 최근 24시간 내 발표시각: 06:00 또는 18:00 (KST)
export function buildTmFcKst(now = kstNow()) {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");

  const hh = now.getUTCHours(); // KST를 UTC로 만든 거라 여기서 UTC hours가 곧 KST hour
  const baseHour = hh >= 18 ? "1800" : "0600";
  return `${y}${m}${d}${baseHour}`;
}

// tmFc 날짜(YYYYMMDD)만 추출
export function tmFcDateKey(tmFc) {
  const y = tmFc.slice(0, 4);
  const m = tmFc.slice(4, 6);
  const d = tmFc.slice(6, 8);
  return `${y}-${m}-${d}`;
}

// YYYY-MM-DD → Date(UTC 00:00 기준)
function dateKeyToUtcDate(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

// 두 날짜 키 차이(일) : target - base
export function diffDays(baseKey, targetKey) {
  const a = dateKeyToUtcDate(baseKey);
  const b = dateKeyToUtcDate(targetKey);
  return Math.round((b.getTime() - a.getTime()) / (24 * 60 * 60 * 1000));
}

export async function fetchKmaMidTa({ authKey, regId, tmFc }) {
  const url = `${KMA_HUB_BASE}/getMidTa`;
  const res = await axios.get(url, {
    timeout: 10000,
    params: {
      pageNo: 1,
      numOfRows: 10,
      dataType: "JSON",
      regId,
      tmFc,
      authKey,
    },
  });

  const item = res?.data?.response?.body?.items?.item?.[0];
  return item || null;
}

export async function fetchKmaMidLand({ authKey, regId, tmFc }) {
  const url = `${KMA_HUB_BASE}/getMidLandFcst`;
  const res = await axios.get(url, {
    timeout: 10000,
    params: {
      pageNo: 1,
      numOfRows: 10,
      dataType: "JSON",
      regId,
      tmFc,
      authKey,
    },
  });

  const item = res?.data?.response?.body?.items?.item?.[0];
  return item || null;
}

// 중기육상예보: wf4Am/wf4Pm ... wf7Am/wf7Pm, wf8/wf9/wf10 등
export function pickMidLandWf(landItem, dayOffset) {
  if (!landItem) return null;

  // 4~7일: 오전/오후가 있음
  if (dayOffset >= 4 && dayOffset <= 7) {
    const am = landItem[`wf${dayOffset}Am`];
    const pm = landItem[`wf${dayOffset}Pm`];
    if (pm) return pm;       // 대표는 PM 우선
    if (am) return am;
    return null;
  }

  // 8~10일: 하루 단위
  if (dayOffset >= 8 && dayOffset <= 10) {
    return landItem[`wf${dayOffset}`] || null;
  }

  return null;
}

// 중기기온예보: taMin4/taMax4 ... taMin10/taMax10
export function pickMidTa(taItem, dayOffset) {
  if (!taItem) return null;
  const tmin = taItem[`taMin${dayOffset}`];
  const tmax = taItem[`taMax${dayOffset}`];
  if (tmin == null && tmax == null) return null;
  return { tmin, tmax };
}