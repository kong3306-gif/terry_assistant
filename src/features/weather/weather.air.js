import axios from "axios";
import { cacheGet, cacheSet } from "./weather.cache.js";

const OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY;

function assertKey() {
  if (!OPENWEATHER_API_KEY) throw new Error("OPENWEATHER_API_KEY 가 설정되지 않았습니다 (.env 확인).");
}

export async function getAirQuality(lat, lon) {
  assertKey();

  const key = `air:${lat.toFixed(3)}:${lon.toFixed(3)}`;
  const cached = cacheGet(key);
  if (cached) return cached;

  const url = "https://api.openweathermap.org/data/2.5/air_pollution";
  const { data } = await axios.get(url, { timeout: 8000, params: { lat, lon, appid: OPENWEATHER_API_KEY } });

  const first = data?.list?.[0];
  const comp = first?.components || null;

  const out = {
    aqi: first?.main?.aqi ?? null,
    pm25: comp?.pm2_5 ?? null,
    pm10: comp?.pm10 ?? null,
  };

  cacheSet(key, out, 1000*60*30);
  return out;
}
