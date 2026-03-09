// src/features/weather/weather.service.js
import { getWeatherSummary } from "./weatherService.js";

/** "서울 성수동 날씨 어때" 같은 문장에서 지역만 대충 뽑기 */
export function extractCityFromWeatherText(msg = "") {
  let s = String(msg || "").trim();

  s = s.replace(/[“”"']/g, "").replace(/[?？!！]/g, " ").trim();
  s = s.replace(/^(현재|지금|오늘|금일|내일|모레|이번\s*주말|주말)\s+/g, "");
  s = s.replace(/\s*(날씨|기온|최저기온|최고기온|강수|미세먼지|공기질)\s*(어때|알려줘|알려\s*줘|어떻게|정보)?\s*$/g, "");
  s = s.replace(/\s*날씨(는|가)?\s*$/g, "");
  s = s.replace(/(의|에서|으로|로|은|는|이|가|을|를)\s*$/g, "");
  s = s.replace(/\s+/g, " ").trim();

  return s || "서울";
}

// 🔥 이제 text가 아니라 객체 그대로 반환
export async function getCurrentWeatherKorean(place) {
  return await getWeatherSummary(place, process.env, "current");
}

export async function getWeatherKorean(place, mode = "tomorrow") {
  const m = mode === "tomorrow" ? "tomorrow" : "current";
  return await getWeatherSummary(place, process.env, m);
}

export async function getWeekendWeatherKorean(place) {
  return await getWeatherSummary(place, process.env, "weekend");
}