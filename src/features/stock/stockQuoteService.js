import axios from "axios";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

let krxData = { list: [] };

try {
  krxData = JSON.parse(
    fs.readFileSync(
      path.join(process.cwd(), "data/krx_list.json"),
      "utf-8"
    )
  );
} catch {}

const krxSymbols = krxData.list || [];

const symbolMap = Object.fromEntries(
  krxSymbols.map(x => [x.code, x])
);


// Load KRX full symbol map (name -> code) from data/krx_symbols.json
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let KRX_MAP = {};
let KRX_NAMES = [];

try {

  const raw = fs.readFileSync(
    path.join(process.cwd(), "data", "krx_symbols.json"),
    "utf-8"
  );

  const parsed = JSON.parse(raw);

  KRX_MAP = parsed?.map || parsed || {};
  KRX_NAMES = Object.keys(KRX_MAP).sort((a, b) => b.length - a.length);

} catch (e) {

  console.warn("[stockQuoteService] krx_symbols.json load failed:", e?.message || e);

}


/**
 * KRX stock quote service (Korea)
 * - Primary: Naver Finance HTML (works even when Yahoo is rate-limited)
 * - Fallback: Yahoo Finance JSON (skip immediately on 429)
 * - 60s in-memory cache (reduces request volume)
 * - Returns { ok, text } for stockHandler.js
 */

const STOCK_MAP = {
  "삼성전자": "005930",
  "현대모비스": "012330",
  "sk텔레콤": "017670",
  "SK텔레콤": "017670",
  "SKT": "017670",
  "카카오": "035720",
  "네이버": "035420",
};

function fmtNum(n) {
  const x = Number(n);
  return Number.isFinite(x) ? x.toLocaleString("ko-KR") : String(n ?? "");
}

function fmtKstHM() {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}


function marketToKorean(market) {
  const m = String(market || "").trim().toUpperCase();
  if (!m) return "";
  if (m === "REGULAR") return "장중";
  if (m === "CLOSED" || m === "CLOSE") return "장마감";
  if (m === "PRE") return "장전";
  if (m === "POST") return "장후";
  if (m === "휴장") return "휴장";
  // Naver parser returns Korean already sometimes
  return market;
}

function extractKrxCode(text) {
  const m = String(text || "").match(/\b(\d{6})\b/);
  return m ? m[1] : "";
}

function findCodeFromName(msg) {
  const s = String(msg || "").trim();
  if (!s) return "";

  // 1) STOCK_MAP (manual aliases) - highest priority
  for (const name of Object.keys(STOCK_MAP)) {
    if (s.includes(name)) return STOCK_MAP[name];
  }
  const lower = s.toLowerCase();
  for (const name of Object.keys(STOCK_MAP)) {
    if (lower.includes(String(name).toLowerCase())) return STOCK_MAP[name];
  }

  // 2) KRX full map - exact match
  if (KRX_MAP[s]) return KRX_MAP[s];

  // 3) KRX full map - remove spaces
  const compact = s.replace(/\s+/g, "");
  if (KRX_MAP[compact]) return KRX_MAP[compact];

  // 4) KRX full map - contains match (longer names first)
  for (const name of KRX_NAMES) {
    if (name && s.includes(name)) return KRX_MAP[name];
  }
  const compactLower = compact.toLowerCase();
  for (const name of KRX_NAMES) {
    if (!name) continue;
    if (compactLower.includes(name.replace(/\s+/g, "").toLowerCase())) return KRX_MAP[name];
  }

  return "";
}


/** ---------- Simple in-memory cache (default 60s) ---------- */
const _cache = new Map(); // key -> { ts, val }
function cacheGet(key, ttlMs = 5_000) {
  const hit = _cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.ts > ttlMs) return null;
  return hit.val;
}
function cacheSet(key, val) {
  _cache.set(key, { ts: Date.now(), val });
}

/** ---------- Yahoo (fallback) ---------- */
async function yahooQuote(symbol) {
  const ckey = `yahoo:${symbol}`;
  const cached = cacheGet(ckey);
  if (cached !== null) return cached;

  const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbol)}`;
  try {
    const res = await axios.get(url, {
      timeout: 8000,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) TerryAssistant/2.0",
        "Accept": "application/json,text/plain,*/*",
      },
      validateStatus: () => true,
    });

    // Your NAS IP is getting 429 often; treat it as hard-fail and cache null for TTL.
    if (res.status === 429) {
      cacheSet(ckey, null);
      return null;
    }
    if (res.status < 200 || res.status >= 300) {
      cacheSet(ckey, null);
      return null;
    }

    const r = res.data?.quoteResponse?.result?.[0] || null;
    cacheSet(ckey, r);
    return r;
  } catch {
    cacheSet(ckey, null);
    return null;
  }
}

async function getKrxQuoteByCodeYahoo(code) {
  let r = await yahooQuote(`${code}.KS`);
  if (r) return { r, symbol: `${code}.KS` };

  r = await yahooQuote(`${code}.KQ`);
  if (r) return { r, symbol: `${code}.KQ` };

  return { r: null, symbol: `${code}.KS` };
}

/** ---------- Naver (primary) ---------- */

function extractNaverPrice(html) {

  const s = String(html);

  // 가장 안정적인 구조
  const m = s.match(/<p[^>]*class="no_today"[^>]*>[\s\S]*?<span[^>]*class="blind"[^>]*>([\d,]+)<\/span>/i);

  if (!m || !m[1]) return NaN;

  return Number(m[1].replace(/,/g, ""));
}



function extractNaverChangeAndRate(html) {

  const s = String(html);

  const blockMatch = s.match(/<p[^>]*class="no_exday"[^>]*>([\s\S]*?)<\/p>/i);

  if (!blockMatch) {
    return { diff: null, rate: null };
  }

  const block = blockMatch[1];

  const tokens = [...block.matchAll(/class="blind">\s*([+\-]?\d[\d,]*\.?\d*)\s*</gi)].map(
    (x) => x[1]
  );

  let diff = null;
  let rate = null;

  for (const v of tokens) {

    if (diff === null && /,/.test(v)) {

      const n = Number(v.replace(/,/g, ""));

      if (Number.isFinite(n)) diff = n;

    }

  }

  for (const v of tokens) {

    if (rate === null && /\./.test(v)) {

      const n = Number(v);

      if (Number.isFinite(n)) rate = n;

    }

  }

  if (diff === null) {

    for (const v of tokens) {

      const n = Number(String(v).replace(/,/g, ""));

      if (Number.isFinite(n)) {

        diff = n;
        break;

      }

    }

  }

  const hasUp = /상승|up|ico_up|red/i.test(block);
  const hasDown = /하락|down|ico_down|blue/i.test(block);

  if (typeof diff === "number" && diff !== 0) {

    if (hasDown && !hasUp) diff = -Math.abs(diff);
    if (hasUp && !hasDown) diff = Math.abs(diff);

  }

  if (typeof rate === "number" && typeof diff === "number" && diff < 0) {
    rate = Math.abs(rate);
  }

  return {
    diff: typeof diff === "number" ? diff : null,
    rate: typeof rate === "number" ? rate : null,
  };

}



function extractNaverMarketStatus() {

  const now = new Date();

  const kst = new Date(
    now.toLocaleString("en-US", { timeZone: "Asia/Seoul" })
  );

  const day = kst.getDay();
  const hh = kst.getHours();
  const mm = kst.getMinutes();

  const minutes = hh * 60 + mm;

  if (day === 0 || day === 6) return "휴장";

  if (minutes < 9 * 60) return "장전";

  if (minutes >= 9 * 60 && minutes < 15 * 60 + 30) {
    return "장중";
  }

  return "장마감";
}

let market = "";



async function naverQuoteByCode(code) {

  const ckey = `naver:${code}`;

  const cached = cacheGet(ckey);

  if (cached !== null) return cached;

  const url = `https://finance.naver.com/item/main.naver?code=${encodeURIComponent(code)}`;

  try {

    const res = await axios.get(url, {
      timeout: 8000,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
        "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.7",
        "Referer": "https://finance.naver.com/",
      },
      validateStatus: () => true,
    });

    if (res.status < 200 || res.status >= 300) {

      cacheSet(ckey, null);

      return null;

    }

    const html = res.data;

    const price = extractNaverPrice(html);

    if (!Number.isFinite(price)) {

      cacheSet(ckey, null);

      return null;

    }

    /* 🔥 네이버 기준 시간 */

    let issuedAt = "";

    const timeMatch = html.match(/(\d{4}\.\d{2}\.\d{2}\s+\d{2}:\d{2})/);

    if (timeMatch && timeMatch[1]) {

      const raw = timeMatch[1];

      issuedAt = raw.replace(/\./g, "-");

    }

    const { diff, rate } = extractNaverChangeAndRate(html);


    const out = {

      price,
      diff,
      rate,
      market,
      issuedAt,

    };

    // 시장 정보 보정
    const pureCode = String(code).replace(/[^0-9]/g,"");

    const symbol = symbolMap[pureCode];

    if (symbol) {
      out.market = symbol.market;
    }

    cacheSet(ckey, out);

    return out;

    cacheSet(ckey, out);

    return out;

  } catch {

    cacheSet(ckey, null);

    return null;

  }

}

/**
 * stockHandler.js calls:
 *   const q = await getQuoteFormatted(r.name || company, r.code);
 * We return: { ok, text }
 */
export async function getQuoteRaw(messageOrName, codeHint = "") {
  const code =
    (String(codeHint || "").match(/^\d{6}$/) ? String(codeHint) : "") ||
    extractKrxCode(messageOrName) ||
    findCodeFromName(messageOrName);

  if (!code) {
    return { ok: false, code: "", source: "", price: null, diff: null, rate: null, market: "", hm: fmtKstHM() };
  }

  // Primary: NAVER
  const nq = await naverQuoteByCode(code);
  if (nq?.price) {
    let marketKor = marketToKorean(nq.market);

    let issuedAt = nq.issuedAt;

    // 🔥 만약 issuedAt이 없으면 현재 날짜 + 15:00 (장마감 기준)
    if (!issuedAt) {
      const today = new Date();
      const yyyy = today.getFullYear();
      const mm = String(today.getMonth() + 1).padStart(2, "0");
      const dd = String(today.getDate()).padStart(2, "0");

      if (marketKor === "장마감") {
        issuedAt = `${yyyy}.${mm}.${dd} 15:00`;
      } else {
        issuedAt = `${yyyy}.${mm}.${dd} ${fmtKstHM()}`;
      }
    }


    return {
      ok: true,
      code,
      source: "NAVER",
      price: Number(nq.price),
      diff: typeof nq.diff === "number" ? Number(nq.diff) : null,
      rate: typeof nq.rate === "number" ? Number(nq.rate) : null,
      market: marketKor,
      issuedAt,
    };
  }

  // Fallback: Yahoo
  const { r } = await getKrxQuoteByCodeYahoo(code);
  if (r && typeof r.regularMarketPrice === "number") {
    const price = r.regularMarketPrice;
    const prev = r.regularMarketPreviousClose;
    let diff = null;
    let rate = null;

    if (typeof prev === "number") {
      diff = price - prev;
      if (prev !== 0) rate = Math.abs(diff / prev) * 100;
    }

    return {
      ok: true,
      code,
      source: "YAHOO",
      price: Number(price),
      diff: typeof diff === "number" ? Number(diff) : null,
      rate: typeof rate === "number" ? Number(rate) : null,
      market: marketToKorean(r.marketState || "POST"),
      hm: r.regularMarketTime
        ? new Date(r.regularMarketTime * 1000)
            .toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })
        : fmtKstHM(),
    };
  }

  return { ok: false, code, source: "", price: null, diff: null, rate: null, market: "", hm: fmtKstHM() };
}

/**
 * stockHandler.js calls:
 *   const q = await getQuoteFormatted(r.name || company, r.code);
 * We return: { ok, text }
 */
export async function getQuoteFormatted(messageOrName, codeHint = "") {
  const raw = await getQuoteRaw(messageOrName, codeHint);

  if (!raw.ok || !raw.code || typeof raw.price !== "number") {
    return { ok: false, text: "주가 데이터를 가져오지 못했어요. (종목코드 확인 필요)" };
  }

  // 🔥 종목명 정리 (입력 문장 제거)
  const cleanName =
    findCompanyNameFromCode(raw.code) || raw.code;

  const price = raw.price;
  const diff = raw.diff;
  const rate = raw.rate;

  let changeText = "변동이 없습니다.";
  if (typeof diff === "number" && diff !== 0) {
    const abs = Math.abs(diff).toLocaleString("ko-KR");
    const direction = diff > 0 ? "상승" : "하락";
    const percentStr =
      typeof rate === "number"
        ? ` (${rate.toFixed(2)}%)`
        : "";
    changeText = `전일대비 ${abs}원 ${direction}${percentStr}`;
  }

  return {
    ok: true,
    text: `현재 ${cleanName}(${raw.code}) 주식은 ${price.toLocaleString(
      "ko-KR"
    )}원이며 ${changeText} 입니다.`,
  };
}

function findCompanyNameFromCode(code) {
  for (const [name, c] of Object.entries(KRX_MAP)) {
    if (c === code) return name;
  }
  return "";
}

export function resolveKrxCode(messageOrName) {
  const text = String(messageOrName || "").trim();
  return extractKrxCode(text) || findCodeFromName(text) || "";
}
