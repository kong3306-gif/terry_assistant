import cron from "node-cron";
import * as weatherService from "../weather/weatherService.js";
import { getGoogleNews } from "../news/news.service.js";

export function startMorningBriefing(io) {

  cron.schedule("0 7 * * *", async () => {

    console.log("🌅 Terry 아침 브리핑 실행");

    try {

      const weather = await weatherService.getWeatherSummary("서울", process.env, "current");
      const news = await getGoogleNews("일반");

      const briefingText = `
🌅 Terry 아침 브리핑

🌤 오늘 날씨
서울 ${weather.temp}° ${weather.condition}

📰 주요 뉴스
1️⃣ ${news[0]?.title}
2️⃣ ${news[1]?.title}
3️⃣ ${news[2]?.title}

좋은 하루 보내세요 ☕
`;

      io.emit("assistant_message", {
        text: briefingText.trim(),
        time: new Date().toISOString()
      });

    } catch (err) {
      console.error("브리핑 오류:", err);
    }

  }, {
    timezone: "Asia/Seoul"
  });

}

export async function makeTodayBriefing() {

  return `
🌅 Terry 오늘 브리핑

오늘 날씨와 뉴스를 확인해보세요.
`;

}