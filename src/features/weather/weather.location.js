import axios from "axios";
import { cacheGet, cacheSet } from "./weather.cache.js";
import { applyDongAlias } from "./weather.normalizer.js";

const KAKAO_REST_API_KEY = process.env.KAKAO_REST_API_KEY;

function assertKakaoKey() {
  if (!KAKAO_REST_API_KEY) {
    throw new Error("KAKAO_REST_API_KEY 가 설정되지 않았습니다 (.env 확인).");
  }
}

const kakao = axios.create({
  baseURL: "https://dapi.kakao.com",
  timeout: 8000,
  headers: { Authorization: `KakaoAK ${KAKAO_REST_API_KEY}` },
});

export function extractLocationText(message = "") {
  let s = String(message).replace(/\s+/g, " ").trim();
  s = s
    .replace(/(현재|오늘|내일|모레|이번\s*주말|주말|이번\s*주|다음\s*주|주간)/g, " ")
    .replace(/(날씨|기온|강수|강수확률|확률|미세먼지|초미세먼지|어때|알려줘|알려\s*줘|좀|요|해줘|해주세요)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}

async function geocodeByAddress(query) {
  const { data } = await kakao.get("/v2/local/search/address.json", { params: { query } });
  const doc = data?.documents?.[0];
  if (!doc) return null;
  return { lat: Number(doc.y), lon: Number(doc.x), source: "kakao_address" };
}

async function geocodeByKeyword(query) {
  const { data } = await kakao.get("/v2/local/search/keyword.json", {
    params: { query, size: 10, sort: "accuracy" },
  });
  const doc = data?.documents?.[0];
  if (!doc) return null;
  return { lat: Number(doc.y), lon: Number(doc.x), source: "kakao_keyword" };
}

async function coordToAddress(lat, lon) {
  const { data } = await kakao.get("/v2/local/geo/coord2address.json", {
    params: { x: lon, y: lat, input_coord: "WGS84" },
  });
  const doc = data?.documents?.[0];
  if (!doc?.address) return null;
  return { address: doc.address, road: doc.road_address || null };
}

async function coordToRegionCode(lat, lon) {
  const { data } = await kakao.get("/v2/local/geo/coord2regioncode.json", {
    params: { x: lon, y: lat, input_coord: "WGS84", output_coord: "WGS84" },
  });
  const docs = data?.documents;
  if (!Array.isArray(docs) || docs.length === 0) return null;

  const admin = docs.find((d) => d.region_type === "H") || null;
  const legal = docs.find((d) => d.region_type === "B") || null;
  return { admin, legal };
}

function buildDisplayName(regionInfo, addr) {
  const h = regionInfo?.admin;
  const b = regionInfo?.legal;
  const pick = h || b;

  if (pick) {
    const parts = [pick.region_1depth_name, pick.region_2depth_name, pick.region_3depth_name].filter(Boolean);
    let name = parts.join(" ").trim();
    if (name.length > 28) name = parts.slice(0, 3).join(" ");
    if (/[가-힣]/.test(name)) return name;
  }

  if (addr) {
    const parts = [addr.region_1depth_name, addr.region_2depth_name, addr.region_3depth_name].filter(Boolean);
    const name = parts.join(" ");
    if (/[가-힣]/.test(name)) return name;
    if (addr.address_name) return addr.address_name;
  }

  return null;
}

export async function resolveLocation(message) {
  assertKakaoKey();

  let query = extractLocationText(message);
  if (!query || query.length < 2) {
    return { ok: false, error: "지역을 인식하지 못했어요. 예) 서울 성수동 / 부산 해운대구 우동" };
  }

  query = applyDongAlias(query);

  const cacheKey = `geo:${query}`;
  const cached = cacheGet(cacheKey);
  if (cached) return { ok: true, location: cached };

  let geo = await geocodeByAddress(query);
  if (!geo) geo = await geocodeByKeyword(query);

  if (!geo || !Number.isFinite(geo.lat) || !Number.isFinite(geo.lon)) {
    return { ok: false, error: `요청하신 지역("${query}")을 좌표로 변환하지 못했어요.` };
  }

  const [addrInfo, regionInfo] = await Promise.all([
    coordToAddress(geo.lat, geo.lon),
    coordToRegionCode(geo.lat, geo.lon),
  ]);

  const addr = addrInfo?.address || null;
  const displayName = buildDisplayName(regionInfo, addr);
  if (!displayName) return { ok: false, error: "좌표는 찾았지만 주소/행정구역 확정에 실패했어요." };

  const region = regionInfo?.admin || regionInfo?.legal || null;

  const location = {
    query,
    lat: geo.lat,
    lon: geo.lon,
    displayName,
    validated: true,
    region: {
      sido: (region?.region_1depth_name || addr?.region_1depth_name || "").trim(),
      sigungu: (region?.region_2depth_name || addr?.region_2depth_name || "").trim(),
      eupmyeondong: (region?.region_3depth_name || addr?.region_3depth_name || "").trim(),
    },
    kakao: { source: geo.source, address_name: addr?.address_name || "" },
  };

  cacheSet(cacheKey, location, 1000 * 60 * 60 * 24);
  return { ok: true, location };
}
