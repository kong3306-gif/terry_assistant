import { getWeatherText } from "./weather.service.js";

export async function weatherController(req, res) {
  try {
    const { message, mode } = req.body || {};
    const r = await getWeatherText(message, mode || "now");
    return res.json(r);
  } catch (e) {
    return res.status(500).json({
      ok: false,
      text: `날씨 처리 중 오류가 발생했어요: ${e.message}`,
    });
  }
}
