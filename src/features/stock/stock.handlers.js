// src/features/stock/stock.handlers.js
import { getQuoteRaw, resolveKrxCode } from "./stockQuoteService.js";
import { resolveStock } from "./stockResolveService.js";

/** 질의문에서 "종목명"만 최대한 뽑아내기 (카드/문장에 사용) */
function extractDisplayName(text) {
  const s = String(text || "").trim();
  if (!s) return "";

  // 6자리 코드 제거
  const noCode = s.replace(/\b\d{6}\b/g, " ").trim();

  // 질문 군더더기 제거
  const cleaned = noCode
    .replace(/(현재|지금|오늘|금일|방금)\s*/g, " ")
    .replace(/(주가|주식|현재가|시세|종가|가격)\s*/g, " ")
    .replace(/(알려줘|알려 줘|알려주세요|얼마야|얼마|뭐야|뭔데|어때|어때\?)\s*/g, " ")
    .replace(/[?!.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length >= 2) return cleaned;

  const cleaned2 = s
    .replace(/(주가|주식|현재가|시세|종가|가격|알려줘|알려주세요|얼마야|얼마|뭐야|뭔데|어때)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned2;
}

/** diff(전일대비) 문장 만들기 */
function buildChangeSentence(diff, rate) {
  if (typeof diff !== "number" || !Number.isFinite(diff)) return "";

  if (diff === 0) return "전일대비 변동이 없습니다.";

  const up = diff > 0;
  const abs = Math.abs(diff);

  // rate는 stockQuoteService에서 보통 "절대값"으로 들어오는 경우가 많아서 sign은 diff로 결정
  let pct = "";
  if (typeof rate === "number" && Number.isFinite(rate)) {
    const sign = up ? "+" : "-";
    pct = ` (${sign}${rate.toFixed(2)}%)`;
  }

  return `전일대비 ${abs.toLocaleString("ko-KR")}원 ${up ? "상승" : "하락"}${pct} 입니다.`;
}

/** 최종 문장(예전 스타일) 만들기 */
function formatStockReply({ name, code, price, diff, rate, question }) {

  const displayName = name || code || "UNKNOWN";
  const codeText = code ? `(${code})` : "";

  const priceText =
    typeof price === "number"
      ? price.toLocaleString("ko-KR")
      : "";

  // 🔥 질문에 따라 문장 결정
  let prefix = "현재";

  if (question && question.includes("오늘")) {
    prefix = "오늘";
  } else if (question && question.includes("현재")) {
    prefix = "현재";
  }

  let line1 = `${prefix} ${displayName}${codeText} 주식은 ${priceText}원이며,`;

  if (typeof diff === "number" && diff !== 0) {
    const up = diff > 0;
    const abs = Math.abs(diff).toLocaleString("ko-KR");
    line1 += ` 전일대비 ${abs}원 ${up ? "상승" : "하락"}했습니다.`;
  }

  return line1;   // 🔥 기준시간은 카드에서 표시
}

export function createStockHandlers() {

  async function handleStockQuery(text) {

    const resolved = await resolveStock(text);

    // 🔔 주식 알림 요청 파싱
    const alertMatch = text.match(/(\d[\d,]*)원?\s*(되면|넘으면|도달)/);

    if (alertMatch && resolved?.ok) {

      const target = Number(alertMatch[1].replace(/,/g,""));

      const fs = await import("fs");
      const path = await import("path");

      const file = path.resolve("./data/stock_alerts.json");

      let alerts = [];

      if (fs.existsSync(file)) {
        alerts = JSON.parse(fs.readFileSync(file,"utf-8"));
      }

      alerts.push({
        id: `sa_${Date.now()}`,
        code: resolved.code,
        name: resolved.name,
        targetPrice: target,
        createdAt: new Date().toISOString()
      });

      fs.writeFileSync(file, JSON.stringify(alerts,null,2));

      return {
        text: `🔔 알림 등록\n${resolved.name} ${target.toLocaleString("ko-KR")}원 도달하면 알려드릴게요.`
      };
    }

    if (!resolved?.ok) {

      if (resolved.error === "MULTIPLE" && resolved.suggestions) {
        return {
          text: "혹시 이 종목을 찾으셨나요?\n" + resolved.suggestions.join("\n")
        };
      }

      return null;
    }

    const code = resolved.code;
    const displayName = resolved.name;
    const market = resolved.market;   // 🔥 추가 (KRX market)

    const raw = await getQuoteRaw(displayName, code);


    const now = new Date();
    const day = now.getDay();

    if (day === 6) {
      const friday = new Date(now);
      friday.setDate(now.getDate() - 1);
      friday.setHours(15,0,0,0);

      raw.issuedAt = friday.toISOString();
      raw.market = "장마감";
    }

    if (day === 0) {
      const friday = new Date(now);
      friday.setDate(now.getDate() - 2);
      friday.setHours(15,0,0,0);

      raw.issuedAt = friday.toISOString();
      raw.market = "장마감";
    }


    if (!raw?.ok || !raw.code || typeof raw.price !== "number") {
      return null;
    }

    const replyText = formatStockReply({
      name: displayName,
      code: raw.code,
      price: raw.price,
      diff: raw.diff,
      rate: raw.rate,
      market: market || raw.market,   // 🔥 market 우선 사용
      issuedAt: raw.issuedAt,
      question: text
    });

    const price = Number(raw.price || 0);
    const change = typeof raw.diff === "number" ? Number(raw.diff) : 0;
    const percent = typeof raw.rate === "number" ? Number(raw.rate) : 0;

    return {
      text: replyText,
      card: {
        name: displayName,
        code: raw.code,
        market: market || "",        // 🔥 카드에 market 전달
        price,
        change,
        percent,
        issuedAt: raw.issuedAt || "",
        session: raw.market === "장전" ? "장중" : raw.market
      }
    };

  }

  return {
    handleStockQuery,
    handleStockAlertCommand: async () => false,
    handleStockChartCommand: async () => false,
    handleStockQuoteUiCommand: async () => false,
  };
}