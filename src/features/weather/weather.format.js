export const OPENWEATHER_SOURCE_LABEL = "OpenWeather";

export function formatTemp(n) {
  if (typeof n !== "number" || Number.isNaN(n)) return "-";
  return `${Math.round(n)}도`;
}

export function formatAirQualityKorean(aqi) {
  // OpenWeather AQI: 1 Good, 2 Fair, 3 Moderate, 4 Poor, 5 Very Poor
  switch (aqi) {
    case 1: return "좋음";
    case 2: return "보통";
    case 3: return "나쁨";
    case 4: return "매우 나쁨";
    case 5: return "매우 나쁨";
    default: return "정보없음";
  }
}

export function composeWeatherSentence({ whenLabel, placeLabel, tmin, tmax, aqiKorean }) {
  const minText = formatTemp(tmin);
  const maxText = formatTemp(tmax);
  const airText = aqiKorean || "정보없음";
  return `${whenLabel} ${placeLabel} 날씨는 최저기온 ${minText}, 최고기온 ${maxText}, 공기질은 ${airText} 수준 입니다.`;
}