// src/features/stock/stock.service.js
import axios from "axios";
import YahooFinance from "yahoo-finance2";
const yahoo = new YahooFinance();

function extractTicker(text) {
  const t = String(text || "");
  // $AAPL, AAPL, 005930, 005930.KS
  const m = t.match(/\$?([A-Za-z]{1,6}(?:\.[A-Za-z]{1,6})?|\d{6}(?:\.[A-Za-z]{2,3})?)/);
  if (!m) return null;
  return m[1];
}

// 최소 매핑(필요 시 계속 추가)
const COMPANY_TO_TICKER = new Map([
  ["삼성전자", "005930.KS"],
  ["SK하이닉스", "000660.KS"],
  ["현대차", "005380.KS"],
  ["네이버", "035420.KS"],
  ["카카오", "035720.KS"],
]);

function findTickerFromCompanyName(text) {
  const t = String(text || "");
  for (const [name, ticker] of COMPANY_TO_TICKER.entries()) {
    if (t.includes(name)) return ticker;
  }
  return null;
}

async function getStockFromStooq(ticker) {
  // Stooq는 일부 시장에서 잘 동작 (예: US) / KRX는 제한적일 수 있음
  try {
    const code = String(ticker).toLowerCase();
    const url = `https://stooq.com/q/l/?s=${encodeURIComponent(code)}&f=sd2t2ohlcv&h&e=csv`;
    const r = await axios.get(url, { timeout: 12_000 });
    const lines = String(r.data || "").trim().split(/\r?\n/);
    if (lines.length < 2) return null;
    const cols = lines[1].split(",");
    const close = Number(cols[6]);
    if (!Number.isFinite(close)) return null;
    return { ok: true, text: `${ticker.toUpperCase()} 종가는 ${close.toLocaleString("ko-KR")} 입니다. [출처: Stooq]` };
  } catch {
    return null;
  }
}

async function getStockFromYahooPrice(ticker) {
  try {
    const q = String(ticker).toUpperCase();
    console.log("🟡 YAHOO REQUEST:", q);

    const quote = await yahoo.quote(q);

    const close = quote?.regularMarketPrice;
    const cur = quote?.currency || "";

    if (typeof close !== "number") return null;

    return {
      ok: true,
      text: `${q} 현재가는 ${close.toLocaleString("ko-KR")} ${cur} 입니다. [출처: Yahoo]`
    };

  } catch (e) {
    console.log("🔴 YAHOO ERROR:", e.message);
    return null;
  }
}

export async function handleStockQuery(userText, { tavilySearch } = {}) {
  let ticker = extractTicker(userText);
  if (!ticker) ticker = findTickerFromCompanyName(userText);

  if (!ticker) return "종목을 인식하지 못했어요. (예: 삼성전자, 005930.KS, AAPL)";

  // 1) Stooq
  const s = await getStockFromStooq(ticker);
  if (s?.ok) return s.text;

  // 2) Yahoo
  const y = await getStockFromYahooPrice(ticker);
  if (y?.ok) return y.text;

  // 3) Web fallback (있으면)
  if (typeof tavilySearch === "function") {
    const web = await tavilySearch(`${ticker} 주가`);
    if (web) return `${ticker.toUpperCase()} 주가를 웹에서 찾았어요.\n${web}`;
  }

  return `주가 데이터를 가져오지 못했어요. 티커(${ticker})를 확인해 주세요.`;
}
