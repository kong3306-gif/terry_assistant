// src/features/weather/weather.index.js

import { getWeatherSummary } from "../../../services/weatherService.js";

export async function handleWeather(socket, text) {
  const env = process.env;

  let mode = "current";
  if (text.includes("내일")) mode = "tomorrow";
  if (text.includes("주말")) mode = "weekend";

  const result = await getWeatherSummary(text, env, mode);

  if (!result?.ok) {
    socket.emit("assistant_stream_start", { streamId: "weather1" });
    socket.emit("assistant_stream_delta", { streamId: "weather1", delta: "날씨 정보를 가져오지 못했어요." });
    socket.emit("assistant_stream_end", {
      streamId: "weather1",
      message: { text: "날씨 정보를 가져오지 못했어요.", createdAt: Date.now() }
    });
    return;
  }

  // ✅ 스트리밍 텍스트
  socket.emit("assistant_stream_start", { streamId: "weather1" });
  socket.emit("assistant_stream_delta", {
    streamId: "weather1",
    delta: result.text
  });
  socket.emit("assistant_stream_end", {
    streamId: "weather1",
    message: { text: result.text, createdAt: Date.now() }
  });

  // 🔥 카드용 데이터 생성 (문자열에서 파싱)
  // 간단 파싱 방식 (기존 서비스 구조 유지)
  const match = result.text.match(/최저기온 (\d+)도, 최고기온 (\d+)도, 공기질은 (\S+)/);

  if (match) {
    socket.emit("assistant_card", {
      type: "weather",
      data: {
        fullName: text.replace("내일", "").replace("날씨", "").trim(),
        min: Number(match[1]),
        max: Number(match[2]),
        air: match[3]
      }
    });
  }
}