import fs from "fs";
import path from "path";

let alias = {};
try {
  const p = path.join(process.cwd(), "data", "dong_alias.json");
  if (fs.existsSync(p)) alias = JSON.parse(fs.readFileSync(p, "utf-8"));
} catch {
  alias = {};
}

export function applyDongAlias(text) {
  if (!text) return text;
  const t = String(text).trim();
  return alias[t] || t;
}
