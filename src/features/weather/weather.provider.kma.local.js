// src/features/weather/weather.provider.kma.local.js
import axios from "axios";

// KMA 단기/초단기 (기상청_단기예보 조회서비스)
const KMA_VILAGE_BASE = "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0";

/**
 * LCC DFS 격자 변환 (위경도 -> nx, ny)
 * - 기상청 단기예보/초단기예보는 nx, ny 격자를 사용
 */
export function latLngToXY(lat, lon) {
  const RE = 6371.00877; // 지구 반경(km)
  const GRID = 5.0;      // 격자 간격(km)
  const SLAT1 = 30.0;    // 투영 위도1(deg)
  const SLAT2 = 60.0;    // 투영 위도2(deg)
  const OLON = 126.0;    // 기준점 경도(deg)
  const OLAT = 38.0;     // 기준점 위도(deg)
  const XO = 43;         // 기준점 X좌표(GRID)
  const YO = 136;        // 기준점 Y좌표(GRID)

  const DEGRAD = Math.PI / 180.0;
  const re = RE / GRID;
  const slat1 = SLAT1 * DEGRAD;
  const slat2 = SLAT2 * DEGRAD;
  const olon = OLON * DEGRAD;
  const olat = OLAT * DEGRAD;

  let sn = Math.tan(Math.PI * 0.25 + slat2 * 0.5) / Math.tan(Math.PI * 0.25 + slat1 * 0.5);
  sn = Math.log(Math.cos(slat1) / Math.cos(slat2)) / Math.log(sn);

  let sf = Math.tan(Math.PI * 0.25 + slat1 * 0.5);
  sf = (Math.pow(sf, sn) * Math.cos(slat1)) / sn;

  let ro = Math.tan(Math.PI * 0.25 + olat * 0.5);
  ro = (re * sf) / Math.pow(ro, sn);

  let ra = Math.tan(Math.PI * 0.25 + (lat) * DEGRAD * 0.5);
  ra = (re * sf) / Math.pow(ra, sn);

  let theta = lon * DEGRAD - olon;
  if (theta > Math.PI) theta -= 2.0 * Math.PI;
  if (theta < -Math.PI) theta += 2.0 * Math.PI;
  theta *= sn;

  const x = Math.floor(ra * Math.sin(theta) + XO + 0.5);
  const y = Math.floor(ro - ra * Math.cos(theta) + YO + 0.5);

  return { nx: x, ny: y };
}

/**
 * 단기예보 base_date/base_time 계산
 * - VilageFcst는 보통 매시각 생성되지만, 실전에서는 "가장 최근 발표시각"으로 맞추는 게 안전
 * - 여기선 보수적으로: 현재시각에서 1시간 이전의 정시를 base_time으로 사용
 */
export function buildBaseDateTimeForVilage(now = new Date()) {
  const d = new Date(now);
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() - 1);

  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");

  return {
    base_date: `${yyyy}${mm}${dd}`,
    base_time: `${hh}00`,
  };
}

/**
 * 초단기실황 base_date/base_time 계산
 * - 초단기실황은 보통 매 40분 이후 제공(운영상 지연 가능)
 * - 보수적으로: 현재시각에서 1시간 이전 "HH00" 사용
 */
export function buildBaseDateTimeForUltraNcst(now = new Date()) {
  const d = new Date(now);
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() - 1);

  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");

  return {
    base_date: `${yyyy}${mm}${dd}`,
    base_time: `${hh}00`,
  };
}

async function kmaGet(endpoint, params) {
  const url = `${KMA_VILAGE_BASE}/${endpoint}`;
  const { data } = await axios.get(url, {
    params: {
      serviceKey: params.serviceKey,
      pageNo: 1,
      numOfRows: 2000,
      dataType: "JSON",
      ...params,
    },
    timeout: 8000,
  });
  return data;
}

export async function fetchKmaUltraSrtNcst({ serviceKey, nx, ny, base_date, base_time }) {
  return kmaGet("getUltraSrtNcst", { serviceKey, nx, ny, base_date, base_time });
}

export async function fetchKmaUltraSrtFcst({ serviceKey, nx, ny, base_date, base_time }) {
  return kmaGet("getUltraSrtFcst", { serviceKey, nx, ny, base_date, base_time });
}

export async function fetchKmaVilageFcst({ serviceKey, nx, ny, base_date, base_time }) {
  return kmaGet("getVilageFcst", { serviceKey, nx, ny, base_date, base_time });
}

/**
 * KMA 응답(JSON)에서 items 배열 안전 추출
 */
export function getKmaItems(json) {
  const items = json?.response?.body?.items?.item;
  return Array.isArray(items) ? items : [];
}