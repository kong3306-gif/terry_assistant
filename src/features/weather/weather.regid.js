import fs from "fs";
import path from "path";

function loadRegIdMap() {
  const root = process.cwd();
  const candidates = [
    path.join(root, "data", "kma_regid.json"),
    path.join(root, "data", "kma_regid.sample.json"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try { return JSON.parse(fs.readFileSync(p, "utf-8")); } catch {}
    }
  }
  return { bySigungu: {}, bySido: {} };
}

const map = loadRegIdMap();

export function resolveRegId(region) {
  const sido = (region?.sido || "").trim();
  const sigungu = (region?.sigungu || "").trim();
  const key2 = `${sido} ${sigungu}`.trim();

  if (key2 && map.bySigungu?.[key2]) return map.bySigungu[key2];
  if (sido && map.bySido?.[sido]) return map.bySido[sido];
  return null;
}
