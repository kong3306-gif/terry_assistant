/**
 * OpenWeather Geocoding (Direct)
 * https://openweathermap.org/api/geocoding-api
 *
 * Node v18+ : global fetch available (Node v24 OK)
 */

function withTimeout(ms = 8000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, clear: () => clearTimeout(id) };
}

/**
 * @returns {{lat:number, lon:number, name?:string, state?:string, country?:string, raw:any} | null}
 */
export async function geocodeOpenWeatherDirect({ apiKey, q, limit = 1, timeoutMs = 8000 }) {
  if (!apiKey) throw new Error("OPENWEATHER_API_KEY missing");
  const query = String(q || "").trim();
  if (!query) return null;

  const url = new URL("https://api.openweathermap.org/geo/1.0/direct");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("appid", apiKey);

  const t = withTimeout(timeoutMs);
  try {
    const res = await fetch(url, { signal: t.signal });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`OpenWeather geocode error: ${res.status} ${res.statusText} ${txt}`.trim());
    }
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return null;

    const it = data[0];
    if (typeof it?.lat !== "number" || typeof it?.lon !== "number") return null;

    return { lat: it.lat, lon: it.lon, name: it.name, state: it.state, country: it.country, raw: it };
  } finally {
    t.clear();
  }
}
