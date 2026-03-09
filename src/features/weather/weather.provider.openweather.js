import axios from "axios";

// 현재 날씨
export async function fetchOpenWeatherCurrent({ apiKey, lat, lon }) {
  const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${apiKey}`;
  const { data } = await axios.get(url, { timeout: 10000 });
  return data;
}

// 5일 예보
export async function fetchOpenWeatherForecast5day3h({ apiKey, lat, lon }) {
  const url = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${apiKey}`;
  const { data } = await axios.get(url, { timeout: 10000 });
  return data;
}

// 공기질
export async function fetchOpenWeatherAirPollution({ apiKey, lat, lon }) {
  const url = `https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${apiKey}`;
  const { data } = await axios.get(url, { timeout: 10000 });
  return data;
}

// 지오코딩(도시/구/동 등 문자열 -> 좌표)
export async function fetchOpenWeatherGeocode({ apiKey, q, limit = 5 }) {
  const url = `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(q)}&limit=${limit}&appid=${apiKey}`;
  const { data } = await axios.get(url, { timeout: 10000 });
  return data;
}
