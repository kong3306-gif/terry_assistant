import axios from "axios";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { norm } from "../utils/normalize.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CACHE_PATH = path.join(process.cwd(), "data", "krx_list.json");
const TTL_MS = 24 * 60 * 60 * 1000; // 1 day

function decodeEucKr(buffer) {
  const dec = new TextDecoder("euc-kr");
  return dec.decode(buffer);
}

function parseCSVLine(line) {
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
    if (ch === "," && !inQ) { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map(s => s.trim());
}

async function downloadKrxCorpList() {
  const url = "https://kind.krx.co.kr/corpgeneral/corpList.do?method=download&searchType=13";

  const res = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 12000,
    headers: {
      "User-Agent": "Mozilla/5.0",
      "Referer": "https://kind.krx.co.kr/corpgeneral/corpList.do"
    }
  });

  const text = decodeEucKr(res.data);
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) throw new Error("KRX 목록 다운로드 실패(빈 CSV)");

  const header = parseCSVLine(lines[0]);
  const idxName = header.findIndex(h => h.includes("회사") || h.includes("회사명"));
  const idxCode = header.findIndex(h => h.includes("종목") || h.includes("종목코드"));
  const idxMarket = header.findIndex(h => h.includes("시장") || h.includes("시장구분"));
  if (idxName < 0 || idxCode < 0) throw new Error("KRX CSV 헤더 파싱 실패");

  const list = [];
  for (let i = 1; i < lines.length; i++) {
    const row = parseCSVLine(lines[i]);
    const name = row[idxName];
    let code = row[idxCode];
    const marketRaw = row[idxMarket];

    if (!name || !code) continue;

    code = String(code).padStart(6, "0");
    if (!/^\d{6}$/.test(code)) continue;

    let market = "";
    if (marketRaw?.includes("KOSPI")) market = "KOSPI";
    else if (marketRaw?.includes("KOSDAQ")) market = "KOSDAQ";

    list.push({
      name,
      code,
      market,
      key: norm(name)
    });
  }
  return list;
}

function loadCache() {
  try {
    if (!fs.existsSync(CACHE_PATH)) return null;
    const j = JSON.parse(fs.readFileSync(CACHE_PATH, "utf-8"));
    if (!j?.updatedAt || !Array.isArray(j?.list)) return null;
    return j;
  } catch {
    return null;
  }
}

function saveCache(list) {
  const payload = { updatedAt: Date.now(), list };
  fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
  fs.writeFileSync(CACHE_PATH, JSON.stringify(payload, null, 2), "utf-8");
}

export async function ensureKrxListFresh() {
  const cached = loadCache();
  const now = Date.now();
  if (cached && (now - cached.updatedAt) < TTL_MS) return cached.list;

  const list = await downloadKrxCorpList();
  saveCache(list);
  return list;
}

export async function findKrxCodeByName(name) {
  const q = norm(name);
  if (!q) return null;

  const list = await ensureKrxListFresh();

  let hit = list.find(x => x.key === q);
  if (hit) return { name: hit.name, code: hit.code, source: "KRX_LIST_EXACT" };

  hit = list.find(x => x.key.includes(q) || q.includes(x.key));
  if (hit) return { name: hit.name, code: hit.code, source: "KRX_LIST_PARTIAL" };

  return null;
}
