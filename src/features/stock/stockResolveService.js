import fs from "fs/promises";
import axios from "axios";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");

const CACHE_PATH = path.join(DATA_DIR, "krx_symbols.json");
const MARKET_CACHE_PATH = path.join(DATA_DIR, "krx_market.json");

// ✅ 종목리스트 원본(로컬 캐시 생성용) : GitHub raw CSV
// (NAS에서 KIND가 막히는 케이스가 있어, 안정적으로 GitHub raw를 사용)
const KRX_CSV_URL = "https://raw.githubusercontent.com/corazzon/finance-data-analysis/main/krx.csv";

// 캐시 유효기간(7일). 원하면 1일(24h)로 바꿔도 됨.
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function normalizeName(s) {
  return String(s || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[()·.,'"]/g, "");
}

function extractSixDigitCode(s) {
  const m = String(s || "").match(/\b(\d{6})\b/);
  return m ? m[1] : "";
}

async function ensureDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

async function readCache() {
  try {
    const raw = await fs.readFile(CACHE_PATH, "utf-8");
    const obj = JSON.parse(raw);
    if (obj && obj.meta && obj.map) return obj;
    return null;
  } catch {
    return null;
  }
}

async function writeCache(obj) {
  await ensureDir();
  await fs.writeFile(CACHE_PATH, JSON.stringify(obj, null, 2), "utf-8");
}

function isFresh(cacheObj) {
  const ts = cacheObj?.meta?.updatedAt;
  if (!ts) return false;
  return Date.now() - Number(ts) < CACHE_TTL_MS;
}

// 아주 단순하지만 실사용에 충분한 CSV 파서(따옴표 처리)
function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (ch === '"') {
      // "" -> "
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
      continue;
    }

    if (ch === "," && !inQ) {
      out.push(cur);
      cur = "";
      continue;
    }

    cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

function buildMapFromKrxCsv(csvText) {
  // 1) 줄 분리(혹시 1줄로 들어오는 경우 대비)
  let text = String(csvText || "");
  if (!text.includes("\n") && text.includes("\r")) text = text.replace(/\r/g, "\n");

  const lines = text.split("\n").map(l => l.trimEnd()).filter(Boolean);
  if (lines.length < 2) return {};

  // 2) 구분자 자동 판별(, 또는 ;)
  const headerLine = lines[0];
  const delim = (headerLine.split(";").length > headerLine.split(",").length) ? ";" : ",";

  function parseLine(line) {
    const out = [];
    let cur = "";
    let inQ = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
        continue;
      }
      if (ch === delim && !inQ) { out.push(cur); cur = ""; continue; }
      cur += ch;
    }
    out.push(cur);
    return out.map(v => String(v).trim());
  }

  const header = parseLine(lines[0]).map(h => h.replace(/^\uFEFF/, "").trim());
  const lower = header.map(h => h.toLowerCase());
  //console.log("HEADER:", header);
  //console.log("LOWER:", lower);

  // 3) 코드/이름 컬럼 자동 탐색
  const codeCandidates = ["symbol", "code", "isu_cd", "종목코드", "단축코드", "stockcode"];
  const nameCandidates = ["name", "종목명", "한글종목명", "회사명", "corpname"];

  const idxCode = lower.findIndex(h => codeCandidates.includes(h)) !== -1
      ? lower.findIndex(h => codeCandidates.includes(h))
      : header.findIndex(h => codeCandidates.includes(h));

  const idxName = lower.findIndex(h => nameCandidates.includes(h));
  const idxMarket = lower.indexOf("market");

  console.log("idxCode:", idxCode);
  console.log("idxName:", idxName);

  // 4) 맵 생성
  const map = {};
  for (let i = 1; i < lines.length; i++) {
    const row = parseLine(lines[i]);
    const rawCode = String(row[idxCode] || "").trim();
    const rawName = String(row[idxName] || "").trim();
    const rawMarket = String(row[idxMarket] || "").trim();
    if (!rawName) continue;

    const code = rawCode.padStart(6, "0");
    if (!/^\d{6}$/.test(code)) continue;

    map[rawName] = { code, market: rawMarket };
    map[normalizeName(rawName)] = { code, market: rawMarket };
  }
  return map;
}

let _updateLock = null;

async function updateCacheIfNeeded(force = false) {
  if (_updateLock) return _updateLock;

  _updateLock = (async () => {
    const existing = await readCache();
    if (!force && existing && isFresh(existing)) return existing;

    const res = await axios.get(KRX_CSV_URL, {
      
      timeout: 15000,
      responseType: "text",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) TerryAssistant/2.0",
      },
      validateStatus: () => true,
    });


    if (res.status < 200 || res.status >= 300) {
      throw new Error(`KRX CSV HTTP ${res.status}`);
    }

    const map = buildMapFromKrxCsv(res.data);
    const count = Object.keys(map).length;
    //if (count === 0) {
      //throw new Error(`KRX CSV parse failed`);
    //}

    const next = {
      meta: { updatedAt: Date.now(), source: KRX_CSV_URL },
      map,
    };
    await writeCache(next);
    return next;
  })().finally(() => {
    _updateLock = null;
  });

  return _updateLock;
}

function extractCompany(text, map) {

  const normalized = normalizeName(text);

  for (const name of Object.keys(map)) {

    // 정규화 키는 제외
    if (name === normalizeName(name)) continue;

    const n = normalizeName(name);

    if (normalized.includes(n)) {
      return name;
    }

  }

  return null;
}

export async function resolveStock(companyNameOrMsg) {

  //console.log("🔎 resolveStock input:", companyNameOrMsg);

  const direct = extractSixDigitCode(companyNameOrMsg);
  if (direct) return { ok: true, code: direct, name: direct };

  const query = String(companyNameOrMsg || "")
    .replace(/현재|오늘|주가|주식|가격|얼마|알려줘|\?|종목/g, "")
    .replace(/\s+/g, "")
    .trim();

  if (!query) return { ok:false, error:"NO_QUERY" };

  let cache = await readCache();

  try {
    cache = await updateCacheIfNeeded(false);
  } catch (e) {
    if (!cache?.map) return { ok:false, error:"KRX_LIST" };
  }

  const map = cache?.map || {};

  // 🔥 alias 처리
  const alias = STOCK_ALIAS[normalizeName(query)];
  if (alias && map[alias]) {
    return { ok:true, code: map[alias], name: alias };
  }

  // 🔥 질문에서 종목명 직접 찾기
  const foundCompany = extractCompany(companyNameOrMsg, map);
  if (foundCompany) {

    const item = map[foundCompany];

    return {
      ok: true,
      code: item?.code,
      name: foundCompany,
      market: item?.market
    };

  }

  const n = normalizeName(query);

  const item = map[query] || map[n];

  if (item) {

    return {
      ok: true,
      code: item?.code,
      name: query,
      market: item?.market
    };

  }

  for (const k of Object.keys(map)) {

    const kn = normalizeName(k);

    if (kn.includes(n) || n.includes(kn)) {

      const item = map[k];

      return {
        ok: true,
        code: item?.code,
        name: k,
        market: item?.market
      };

    }

  }

  // 🔥 오타 보정 검색
  let best = null;
  let bestDist = Infinity;

  for (const k of Object.keys(map)) {

    const kn = normalizeName(k);
    const d = levenshtein(n, kn);

    if (d < bestDist) {
      bestDist = d;
      best = k;
    }

  }

  if (best && bestDist <= 1) {
    return { ok:true, code: map[best], name: best };
  }

  // 🔥 추천 종목 (예: 삼성 → 삼성전자, 삼성SDI 등)
  const suggestions = [];

  for (const k of Object.keys(map)) {

    const kn = normalizeName(k);

    if (kn.includes(n)) {
      suggestions.push(k);
    }

    if (suggestions.length >= 3) break;

  }

  if (suggestions.length) {

    return {
      ok:false,
      error:"MULTIPLE",
      suggestions
    };

  }

  return { ok:false, error:"NOT_FOUND" };

}

export async function refreshKrxSymbolCache() {
  await updateCacheIfNeeded(true);
  return true;
}


function levenshtein(a, b) {
  a = String(a || "");
  b = String(b || "");
  const m = a.length, n = b.length;
  const dp = Array.from({ length: n + 1 }, (_, i) => [i]);

  for (let j = 1; j <= m; j++) dp[0][j] = j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] =
        b[i - 1] === a[j - 1]
          ? dp[i - 1][j - 1]
          : Math.min(dp[i - 1][j - 1], dp[i][j - 1], dp[i - 1][j]) + 1;
    }
  }
  return dp[n][m];
}

const STOCK_ALIAS = {
  "삼전": "삼성전자",
  "현차": "현대차",
  "엘지": "LG전자",
  "lg": "LG전자",
  "기아차": "기아"
};

export function findSimilarCompanyName(input, items, maxDist = 2) {
  const q = normalizeName(input);
  if (!q) return null;

  let best = null;
  let bestDist = Infinity;

  for (const it of items) {
    const name = normalizeName(it.name || it.company || "");
    if (!name) continue;

    const d = levenshtein(q, name);
    if (d < bestDist) {
      bestDist = d;
      best = it;
    }
  }

  if (best && bestDist <= maxDist) return best;
  return null;
}

export function suggestCompanies(query, map, limit = 3) {

  const n = normalizeName(query);

  const matches = [];

  for (const k of Object.keys(map)) {

    const kn = normalizeName(k);

    if (kn.includes(n)) {
      matches.push(k);
    }

  }

  return matches.slice(0, limit);

}