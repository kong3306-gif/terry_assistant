import axios from "axios";
import { cacheGet, cacheSet } from "./weather.cache.js";

const KMA_API_KEY = process.env.KMA_API_KEY;
const KMA_BASE = "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0";

function assertKmaKey() {
  if (!KMA_API_KEY) throw new Error("KMA_API_KEY 가 설정되지 않았습니다 (.env 확인).");
}

function pad2(n) { return String(n).padStart(2, "0"); }
function ymd(d) { return `${d.getFullYear()}${pad2(d.getMonth()+1)}${pad2(d.getDate())}`; }
function hm(d) { return `${pad2(d.getHours())}${pad2(d.getMinutes())}`; }

function pickUltraNcstBase(now = new Date()) {
  const d = new Date(now);
  d.setMinutes(0,0,0);
  d.setHours(d.getHours()-1);
  return { base_date: ymd(d), base_time: hm(d) };
}

function pickVilageBase(now = new Date()) {
  const hours = [23,20,17,14,11,8,5,2];
  const d = new Date(now);
  d.setMinutes(0,0,0);
  const h = d.getHours();
  let pick = hours.find(x => h >= x);
  if (pick === undefined) { d.setDate(d.getDate()-1); pick = 23; }
  d.setHours(pick);
  return { base_date: ymd(d), base_time: hm(d) };
}

export function latLngToGrid(lat, lon) {
  const RE = 6371.00877, GRID = 5.0, SLAT1 = 30.0, SLAT2 = 60.0, OLON = 126.0, OLAT = 38.0, XO = 43, YO = 136;
  const DEGRAD = Math.PI / 180.0;
  const re = RE / GRID;
  const slat1 = SLAT1 * DEGRAD, slat2 = SLAT2 * DEGRAD, olon = OLON * DEGRAD, olat = OLAT * DEGRAD;

  let sn = Math.tan(Math.PI*0.25 + slat2*0.5) / Math.tan(Math.PI*0.25 + slat1*0.5);
  sn = Math.log(Math.cos(slat1)/Math.cos(slat2)) / Math.log(sn);
  let sf = Math.tan(Math.PI*0.25 + slat1*0.5);
  sf = (Math.pow(sf, sn) * Math.cos(slat1)) / sn;
  let ro = Math.tan(Math.PI*0.25 + olat*0.5);
  ro = (re * sf) / Math.pow(ro, sn);

  let ra = Math.tan(Math.PI*0.25 + (lat) * DEGRAD * 0.5);
  ra = (re * sf) / Math.pow(ra, sn);
  let theta = lon * DEGRAD - olon;
  if (theta > Math.PI) theta -= 2.0*Math.PI;
  if (theta < -Math.PI) theta += 2.0*Math.PI;
  theta *= sn;

  const x = Math.floor(ra * Math.sin(theta) + XO + 0.5);
  const y = Math.floor(ro - ra * Math.cos(theta) + YO + 0.5);
  return { nx: x, ny: y };
}

async function callKma(endpoint, params) {
  assertKmaKey();
  const url = `${KMA_BASE}/${endpoint}`;
  const { data } = await axios.get(url, {
    timeout: 9000,
    params: { serviceKey: KMA_API_KEY, dataType: "JSON", numOfRows: 1000, pageNo: 1, ...params },
  });
  const items = data?.response?.body?.items?.item;
  if (!Array.isArray(items)) {
    const msg = data?.response?.header?.resultMsg || "KMA 응답 파싱 실패";
    throw new Error(msg);
  }
  return items;
}

export async function getKmaNow(nx, ny, now = new Date()) {
  const { base_date, base_time } = pickUltraNcstBase(now);
  const cacheKey = `kma:now:${nx}:${ny}:${base_date}${base_time}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const items = await callKma("getUltraSrtNcst", { base_date, base_time, nx, ny });
  const kv = {};
  for (const it of items) kv[it.category] = it.obsrValue;

  const out = {
    base_date, base_time,
    tempC: kv.T1H != null ? Number(kv.T1H) : null,
    humidity: kv.REH != null ? Number(kv.REH) : null,
    windMs: kv.WSD != null ? Number(kv.WSD) : null,
    pty: kv.PTY != null ? Number(kv.PTY) : null,
    rn1: kv.RN1 != null ? String(kv.RN1) : null,
  };

  cacheSet(cacheKey, out, 1000*60*5);
  return out;
}

export async function getKmaTomorrow(nx, ny, now = new Date()) {
  const { base_date, base_time } = pickVilageBase(now);
  const cacheKey = `kma:tomorrow:${nx}:${ny}:${base_date}${base_time}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const items = await callKma("getVilageFcst", { base_date, base_time, nx, ny });

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate()+1);
  const tYmd = ymd(tomorrow);

  const best = { TMN: null, TMX: null, POP: null, SKY: null, PTY: null };

  for (const it of items) {
    if (it.fcstDate !== tYmd) continue;
    const cat = it.category;
    if (!(cat in best)) continue;

    if (cat === "TMN" || cat === "TMX") {
      best[cat] = Number(it.fcstValue);
      continue;
    }

    if (cat === "POP") {
      const v = Number(it.fcstValue);
      if (best.POP == null || v > best.POP) best.POP = v;
    } else if (cat === "SKY" || cat === "PTY") {
      const pref = it.fcstTime === "1200" || it.fcstTime === "1300" || it.fcstTime === "1100";
      if (best[cat] == null || pref) best[cat] = Number(it.fcstValue);
    }
  }

  const out = {
    base_date, base_time,
    date: tYmd,
    tminC: best.TMN,
    tmaxC: best.TMX,
    pop: best.POP,
    sky: best.SKY,
    pty: best.PTY,
  };

  cacheSet(cacheKey, out, 1000*60*30);
  return out;
}
