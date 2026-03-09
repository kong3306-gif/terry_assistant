import axios from "axios";
import { cacheGet, cacheSet } from "./weather.cache.js";

const KMA_API_KEY = process.env.KMA_API_KEY;
const MID_BASE = "https://apis.data.go.kr/1360000/MidFcstInfoService";

function assertKmaKey() {
  if (!KMA_API_KEY) throw new Error("KMA_API_KEY 가 설정되지 않았습니다 (.env 확인).");
}

function pad2(n) { return String(n).padStart(2, "0"); }
function ymd(d) { return `${d.getFullYear()}${pad2(d.getMonth()+1)}${pad2(d.getDate())}`; }

export function pickMidTmFc(now = new Date()) {
  const d = new Date(now);
  const h = d.getHours();
  if (h < 6) { d.setDate(d.getDate()-1); return `${ymd(d)}1800`; }
  if (h < 18) return `${ymd(d)}0600`;
  return `${ymd(d)}1800`;
}

async function callMid(endpoint, params) {
  assertKmaKey();
  const url = `${MID_BASE}/${endpoint}`;
  const { data } = await axios.get(url, {
    timeout: 9000,
    params: { serviceKey: KMA_API_KEY, dataType: "JSON", numOfRows: 10, pageNo: 1, ...params },
  });

  const items = data?.response?.body?.items?.item;
  if (!Array.isArray(items) || items.length === 0) {
    const msg = data?.response?.header?.resultMsg || "중기예보 응답 파싱 실패";
    throw new Error(msg);
  }
  return items[0];
}

export async function getMidTa(regIdTa, tmFc) {
  const key = `mid:ta:${regIdTa}:${tmFc}`;
  const cached = cacheGet(key);
  if (cached) return cached;

  const item = await callMid("getMidTa", { regId: regIdTa, tmFc });
  const out = { tmFc, regId: item.regId, taMin: {}, taMax: {} };

  for (let d = 3; d <= 10; d++) {
    out.taMin[d] = item[`taMin${d}`] != null ? Number(item[`taMin${d}`]) : null;
    out.taMax[d] = item[`taMax${d}`] != null ? Number(item[`taMax${d}`]) : null;
  }

  cacheSet(key, out, 1000*60*60);
  return out;
}

export async function getMidLandPop(regIdLand, tmFc) {
  const key = `mid:land:${regIdLand}:${tmFc}`;
  const cached = cacheGet(key);
  if (cached) return cached;

  const item = await callMid("getMidLandFcst", { regId: regIdLand, tmFc });
  const out = { tmFc, regId: item.regId, pop: {} };

  for (let d = 3; d <= 7; d++) {
    const am = item[`rnSt${d}Am`];
    const pm = item[`rnSt${d}Pm`];
    const a = am != null ? Number(am) : null;
    const p = pm != null ? Number(pm) : null;
    out.pop[d] = a == null && p == null ? null : Math.max(a ?? -1, p ?? -1);
  }
  for (let d = 8; d <= 10; d++) {
    const v = item[`rnSt${d}`];
    out.pop[d] = v != null ? Number(v) : null;
  }

  cacheSet(key, out, 1000*60*60);
  return out;
}

export function buildWeekSeries(tmFc, ta, landPop) {
  const baseDate = tmFc.slice(0,8);
  const base = new Date(Number(baseDate.slice(0,4)), Number(baseDate.slice(4,6))-1, Number(baseDate.slice(6,8)));
  const series = [];
  for (let d = 3; d <= 10; d++) {
    const day = new Date(base);
    day.setDate(day.getDate() + d);
    series.push({
      offset: d,
      date: day,
      tminC: ta?.taMin?.[d] ?? null,
      tmaxC: ta?.taMax?.[d] ?? null,
      pop: landPop?.pop?.[d] ?? null,
    });
  }
  return series;
}
