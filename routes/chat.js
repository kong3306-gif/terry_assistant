import express from "express";
import { askGPT } from "../services/openai.js";
import { handleStockMessage } from "../services/stockHandler.js";
import { handleWeatherMessage } from "../services/weatherHandler.js";

const router = express.Router();

function isStockIntent(s="") {
  return /(주가|주식|시세|종목)/i.test(s);
}
function isWeatherIntent(s="") {
  return /(날씨|기온|강수|비|눈|미세먼지|pm2\.5|pm10)/i.test(s);
}

router.post("/ask", async (req, res) => {
  const { prompt, history } = req.body;
  try {
    const p = String(prompt || "");
    let answer;

    if (isStockIntent(p)) {
      answer = await handleStockMessage(p);
    } else if (isWeatherIntent(p)) {
      answer = await handleWeatherMessage(p);
    } else {
      answer = await askGPT(p, history || []);
    }

    res.json({ answer });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "요청 실패" });
  }
});

export default router;
