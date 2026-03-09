// OpenWeather Geocoding (Direct) helper
// Docs: https://openweathermap.org/api/geocoding-api
import axios from "axios";

/**
 * @param {object} params
 * @param {string} params.apiKey
 * @param {string} params.q - place query (Korean ok). e.g. "전라남도 고흥군", "고흥,KR"
 * @param {number} [params.limit=5]
 */
export async function geocodeOpenWeather({ apiKey, q, limit = 5 }) {
  if (!apiKey) throw new Error("OpenWeather apiKey is required");
  const query = String(q || "").trim();
  if (!query) return [];

  const url = "https://api.openweathermap.org/geo/1.0/direct";
  const { data } = await axios.get(url, {
    params: { q: query, limit, appid: apiKey },
    timeout: 12000,
  });

  if (!Array.isArray(data)) return [];
  return data
    .filter((it) => it && typeof it.lat === "number" && typeof it.lon === "number")
    .map((it) => ({
      name: it.name ?? "",
      local_names: it.local_names ?? null,
      lat: it.lat,
      lon: it.lon,
      country: it.country ?? "",
      state: it.state ?? "",
    }));
}

/**
 * Pick best candidate for KR.
 * - Prefer country === "KR"
 * - If state hint exists in query, prefer candidates whose state matches
 */
export function pickBestKoreaCandidate(candidates, originalQuery = "") {
  const q = String(originalQuery || "");
  const kr = (Array.isArray(candidates) ? candidates : []).filter((c) => c.country === "KR");
  if (!kr.length) return null;
  if (kr.length === 1) return kr[0];

  const stateHints = [
    "서울", "부산", "대구", "인천", "광주", "대전", "울산",
    "세종",
    "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주",
    "서울특별시", "부산광역시", "대구광역시", "인천광역시", "광주광역시", "대전광역시", "울산광역시",
    "세종특별자치시",
    "경기도", "강원특별자치도", "충청북도", "충청남도", "전북특별자치도", "전라남도", "경상북도", "경상남도", "제주특별자치도",
  ];
  const hit = stateHints.find((h) => q.includes(h));
  if (hit) {
    const m = kr.find((c) => String(c.state || "").includes(hit));
    if (m) return m;
  }

  // fallback: first KR candidate
  return kr[0];
}
