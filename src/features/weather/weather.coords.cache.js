// Simple JSON cache for place->coords
import fs from "fs";
import path from "path";

function safeParseJson(txt, fallback) {
  try { return JSON.parse(txt); } catch { return fallback; }
}

export function resolveCachePath(cacheFile) {
  const p = String(cacheFile || "coords.cache.json");
  return path.isAbsolute(p) ? p : path.join(process.cwd(), p);
}

export function readCoordsCache(cacheFile = "coords.cache.json") {
  const p = resolveCachePath(cacheFile);
  if (!fs.existsSync(p)) return { _meta: { path: p, updatedAt: null }, data: {} };
  const raw = fs.readFileSync(p, "utf-8");
  const parsed = safeParseJson(raw, {});
  const data = parsed && typeof parsed === "object" ? (parsed.data || parsed) : {};
  return { _meta: { path: p, updatedAt: parsed?._meta?.updatedAt ?? null }, data };
}

export function writeCoordsCache(cacheFile, cacheObj) {
  const p = resolveCachePath(cacheFile);
  const payload = {
    _meta: { path: p, updatedAt: new Date().toISOString() },
    data: cacheObj?.data ?? cacheObj ?? {},
  };
  fs.writeFileSync(p, JSON.stringify(payload, null, 2), "utf-8");
  return p;
}

export function getCachedCoords(cacheFile, key) {
  const k = String(key || "").trim();
  if (!k) return null;
  const cache = readCoordsCache(cacheFile);
  const hit = cache.data?.[k];
  if (!hit) return null;
  if (typeof hit.lat !== "number" || typeof hit.lon !== "number") return null;
  return { lat: hit.lat, lon: hit.lon, canonical: hit.canonical ?? k };
}

export function setCachedCoords(cacheFile, key, coords) {
  const k = String(key || "").trim();
  if (!k) return null;
  const cache = readCoordsCache(cacheFile);
  cache.data = cache.data || {};
  cache.data[k] = {
    lat: coords.lat,
    lon: coords.lon,
    canonical: coords.canonical ?? k,
    updatedAt: new Date().toISOString(),
  };
  return writeCoordsCache(cacheFile, cache);
}
