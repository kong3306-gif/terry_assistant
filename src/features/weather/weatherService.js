import axios from "axios";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { cacheGet, cacheSet } from "../../core/cacheService.js";
import { nowKSTStamp, nextWeekendKST } from "../../core/kstTime.js";
import { DONG_ADMIN_MAP } from "../../core/dongAdminMap.js";


const TTL_MS = 5 * 60 * 1000; // V9.3

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---- Korea coords (user provided) ----
const COORDS_PATH = path.join(__dirname, "coords.json");
let COORDS = {};
try {
  COORDS = JSON.parse(fs.readFileSync(COORDS_PATH, "utf-8"));
} catch {
  COORDS = {};
}

// ---- OpenWeather Geocoding (method #1: nationwide 읍/면/동 대응) ----
// NOTE: This only resolves lat/lon. Administrative depth (구/군/동) can vary by data source.
const STATE_KR_MAP = {
  "Seoul": "서울특별시",
  "Busan": "부산광역시",
  "Daegu": "대구광역시",
  "Incheon": "인천광역시",
  "Gwangju": "광주광역시",
  "Daejeon": "대전광역시",
  "Ulsan": "울산광역시",
  "Sejong": "세종특별자치시",
  "Gyeonggi-do": "경기도",
  "Gangwon-do": "강원도",
  "North Chungcheong": "충청북도",
  "South Chungcheong": "충청남도",
  "North Jeolla": "전라북도",
  "South Jeolla": "전라남도",
  "North Gyeongsang": "경상북도",
  "South Gyeongsang": "경상남도",
  "Jeju": "제주특별자치도",
  "Jeju-do": "제주특별자치도",
};

function stateToKr(state) {
  const s = String(state || "").trim();
  return STATE_KR_MAP[s] || s;
}

async function geocodeOpenWeather(place, env) {
  const key = env?.OPENWEATHER_API_KEY;
  if (!key) return null;

  const q0 = String(place || "").trim();
  if (!q0) return null;

  const qStrippedSeoul = q0
    .replace(/^서울특별시\s*/g, "")
    .replace(/^서울\s*/g, "")
    .trim();

  const candidates = [q0];

  if (
    qStrippedSeoul &&
    qStrippedSeoul !== q0 &&
    (q0.startsWith("서울") || q0.startsWith("서울특별시"))
  ) {
    candidates.unshift(`${qStrippedSeoul}, Seoul, KR`);
  }

  candidates.push(`${q0}, KR`);

  try {
    let data = null;

    for (const q of candidates) {
      try {
        const res = await axios.get(
          "https://api.openweathermap.org/geo/1.0/direct",
          {
            params: { q, limit: 5, appid: key, lang: "kr" },
            timeout: 8000,
            headers: { "User-Agent": "Mozilla/5.0" },
          }
        );

        data = res?.data;
        const arr0 = Array.isArray(data) ? data : [];
        if (arr0.length) break;
      } catch {
        // 다음 후보 시도
      }
    }

    const arr = Array.isArray(data) ? data : [];
    const best = arr.find((x) => x?.country === "KR") || arr[0];
    if (!best || !Number.isFinite(best.lat) || !Number.isFinite(best.lon))
      return null;

    // 🔥 여기부터 핵심 수정
    const stateKr = stateToKr(best.state); // 전라북도
    let city = String(best.name || "").trim();

    // "전주" → "전주시" 자동 보정
    if (city && !city.endsWith("시") && !city.endsWith("군") && !city.endsWith("구")) {
      city += "시";
    }

    const fullName = stateKr
      ? `${stateKr} ${city}`
      : city;

    return {
      lat: best.lat,
      lon: best.lon,
      name: fullName,   // 🔥 여기서 완성된 행정구역명 전달
      source: "openweather",
    };
  } catch {
    return null;
  }
}

function round(n){ return Number.isFinite(n) ? Math.round(n) : null; }

function pm25Grade(pm){
  if (!Number.isFinite(pm)) return null;
  if (pm <= 15) return "좋음";
  if (pm <= 35) return "보통";
  if (pm <= 75) return "나쁨";
  return "매우나쁨";
}

// ---- Normalize common Korean abbreviations ----
function normalizeRegionInput(input) {
  // NOTE: avoid  word-boundary for Korean; handle cases like '전북부안' too.
  return String(input || "")
    .replace(/전북/g, "전라북도")
    .replace(/전남/g, "전라남도")
    .replace(/경북/g, "경상북도")
    .replace(/경남/g, "경상남도")
    .replace(/충북/g, "충청북도")
    .replace(/충남/g, "충청남도")
    .replace(/강원/g, "강원도")
    .replace(/경기/g, "경기도")
    .replace(/\s+/g, " ")
    .trim();
}


// ---- Seoul dong fallback (dong -> gu) ----
const SEOUL_DONG_FALLBACK = {
  "답십리": "서울특별시 동대문구",
  "답십리동": "서울특별시 동대문구",
  "성수": "서울특별시 성동구",
  "성수동": "서울특별시 성동구",
};

function resolveDisplayName(place) {
  const p = String(place || "").trim();
  if (!p) return "";
  // keep user's phrasing but normalize a few common dong names
  if (/답십리$/.test(p)) return p + "동";
  if (/성수$/.test(p)) return p + "동";
  return p;
}

function stripSeoulPrefix(s) {
  return String(s || "")
    .replace(/^서울특별시\s*/g, "")
    .replace(/^서울\s*/g, "")
    .trim();
}

function findCoords(place) {

  const normalized = normalizeRegionInput(place);
  if (!normalized) return null;

  // dong -> gu fallback (Seoul)
  const key0 = stripSeoulPrefix(normalized);
  if (SEOUL_DONG_FALLBACK[key0] && COORDS[SEOUL_DONG_FALLBACK[key0]]) {
    const k = SEOUL_DONG_FALLBACK[key0];
    return { ...COORDS[k], name: k };
  }

  // 1️⃣ Exact match
  if (COORDS[normalized]) {
    return { ...COORDS[normalized], name: normalized };
  }

  // 2️⃣ 도 이름 제거 후 비교
  const short = normalized
    .replace("전라북도", "")
    .replace("전라남도", "")
    .replace("경기도", "")
    .replace("충청북도", "")
    .replace("충청남도", "")
    .replace("강원도", "")
    .trim();

  for (const key of Object.keys(COORDS)) {

    const keyShort = key
      .replace("전라북도", "")
      .replace("전라남도", "")
      .replace("경기도", "")
      .replace("충청북도", "")
      .replace("충청남도", "")
      .replace("강원도", "")
      .trim();

    if (
      key.includes(normalized) ||
      normalized.includes(key) ||
      keyShort.includes(short)
    ) {
      return { ...COORDS[key], name: key };
    }

  }

  return null;
}

async function fetchWeatherAPI(lat, lon, key) {
  const q = `${lat},${lon}`;
  const url = `https://api.weatherapi.com/v1/forecast.json?key=${key}&q=${encodeURIComponent(q)}&days=7&aqi=yes&alerts=no&lang=ko`;
  const { data } = await axios.get(url, { timeout: 12000 });
  return data;
}

function ymdKST(d){
  return new Intl.DateTimeFormat("en-CA", {
    timeZone:"Asia/Seoul", year:"numeric", month:"2-digit", day:"2-digit"
  }).format(d);
}

function pickDay(forecastday, date){
  const target = ymdKST(date);
  return forecastday.find(x => x.date === target) || null;
}

function summarizeDay(dayObj){
  const d = dayObj?.day;
  if (!d) return null;

  return {
    min: round(d.mintemp_c),
    max: round(d.maxtemp_c),
    cond: d.condition?.text || "",
    rain: Number.isFinite(d.daily_chance_of_rain) ? d.daily_chance_of_rain : null,
    snow: Number.isFinite(d.daily_chance_of_snow) ? d.daily_chance_of_snow : null,
    icon: d.condition?.icon || null,
    date: dayObj?.date || null
  };
}


function extractDongToken(place) {
  const s0 = String(place || "").replace(/\s+/g, " ").trim();
  if (!s0) return "";

  // Prefer explicit dong/eup/myeon/ri token
  const m1 = s0.match(/([\uAC00-\uD7A3]+(동|읍|면|리))\b/);
  if (m1) return m1[1];

  // Otherwise, take the last Korean token and try adding '동'
  const tokens = s0
    .replace(/[^\uAC00-\uD7A3\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const last = tokens.length ? tokens[tokens.length - 1] : "";
  if (!last) return "";
  if (last.endsWith("동") || last.endsWith("읍") || last.endsWith("면") || last.endsWith("리")) return last;
  return last + "동";
}


export async function getWeatherSummary(place, env, mode = "current") {
  const WKEY = env.WEATHER_API_KEY;
  if (!WKEY) return { ok: false, error: "MISSING_KEYS" };

  const loc = normalizeRegionInput(place || "서울");
  const geo = (await geocodeOpenWeather(loc, env)) || findCoords(loc);
  const coord = findCoords(loc);
  if (!geo || !Number.isFinite(geo.lat) || !Number.isFinite(geo.lon)) {
    return { ok: false, error: "GEOCODE_FAIL" };
  }

  let data;

  try {

    data = await fetchWeatherAPI(geo.lat, geo.lon, WKEY);

  } catch (err) {

    console.log("⚠ WeatherAPI 실패 → OpenWeather fallback");

    const res = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?lat=${geo.lat}&lon=${geo.lon}&appid=${env.OPENWEATHER_API_KEY}&units=metric&lang=kr`
    );

    const ow = await res.json();

    data = {
      current: {
        temp_c: ow?.main?.temp,
        feelslike_c: ow?.main?.feels_like,
        condition: {
          text: ow?.weather?.[0]?.description || ""
        },
        air_quality: {}
      },
      forecast: {
        forecastday: []
      }
    };

  }
  
  
  const forecast = data?.forecast?.forecastday || [];
  const cur = data?.current;

  // 🔥 공기질 공통 계산 (모든 mode에서 사용)
  const pm = data?.current?.air_quality?.pm2_5;
  const pmv = Number.isFinite(pm) ? Math.round(pm) : null;
  const pmg = pm25Grade(pmv);
  const airText = pmg || "-";

  const stamp = (cur?.last_updated || nowKSTStamp())
    .replace(/-/g, ".")
    .replace(" ", " ")
    + " 기준";

  // displayName 계산
  const dong = extractDongToken(place);
  const admin = dong && DONG_ADMIN_MAP[dong] ? DONG_ADMIN_MAP[dong] : "";

  const geoName = String(geo.name || "").trim();
  const looksRomanized = /[A-Za-z]/.test(geoName);

  // 🔥 state 한글 변환
  const stateKr = stateToKr(geo.state);

  // 🔥 입력값 기준 지역명 사용
  let cityName = String(place || "").trim();

  // 이미 시/군 포함되어 있으면 그대로 사용
  if (
    !cityName.endsWith("시") &&
    !cityName.endsWith("군") &&
    !cityName.endsWith("구") &&
    !cityName.endsWith("동") &&
    !cityName.endsWith("읍") &&
    !cityName.endsWith("면") &&
    !cityName.endsWith("리")
  ) {

    // 군 지역 예외
    const gunList = ["고창", "고흥", "보성", "해남", "완도", "진도", "장흥"];

    if (gunList.includes(cityName)) {
      cityName += "군";
    } else {
      cityName += "시";
    }

  }

  const displayName = admin
    ? `${stateKr || ""} ${admin}(${dong})`.trim()
    : `${stateKr || ""} ${cityName}`.trim();

  let locName = stateKr && !displayName.startsWith(stateKr)
  ? `${stateKr} ${displayName}`
  : displayName;

  /* =========================
     MODE 분기 → 카드 객체 반환
  ========================== */

  locName = stateKr ? `${stateKr} ${displayName}` : displayName;

  if (mode === "current") {
    const cond = cur?.condition?.text || "";
    const t = round(cur?.temp_c);
    const feels = round(cur?.feelslike_c);

    return {
      ok: true,
      type: "weather",
      mode: "current",
      location: displayName,
      condition: cond,
      temp: t,
      feels,
      air: pmg,
      icon: cur?.condition?.icon || "",
      stamp
    };
  }

  if (mode === "tomorrow") {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tmr = summarizeDay(pickDay(forecast, tomorrow));

    if (!tmr) {
      return {
        ok: true,
        type: "weather",
        mode: "tomorrow",
        location: displayName,
        error: "NO_FORECAST",
        stamp
      };
    }

    return {
      ok: true,
      type: "weather",
      mode: "tomorrow",
      location: displayName,
      condition: tmr.cond,
      min: tmr.min,
      max: tmr.max,
      rain: tmr.rain,
      snow: tmr.snow,
      icon: tmr.icon,
      air: airText,
      stamp
    };
  }

  if (mode === "weekend") {

    const { saturday, sunday } = nextWeekendKST();

    const satDay = summarizeDay(pickDay(forecast, saturday)) || {};
    const sunDay = summarizeDay(pickDay(forecast, sunday)) || {};

    return {
      ok: true,
      type: "weather",
      mode: "weekend",
      location: coord?.name || displayName,

      sat: {
        min: satDay?.min ?? "-",
        max: satDay?.max ?? "-",
        cond: satDay?.cond ?? "-",
        icon: satDay?.icon ?? ""
      },

      sun: {
        min: sunDay?.min ?? "-",
        max: sunDay?.max ?? "-",
        cond: sunDay?.cond ?? "-",
        icon: sunDay?.icon ?? ""
      },

      stamp
    };
  }
}
