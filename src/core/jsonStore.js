import fs from "fs";
import path from "path";

/**
 * 디렉토리가 없으면 생성 (sync)
 */
export function ensureDirSync(dirPath) {
  if (!dirPath) return;
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

/**
 * JSON 파일이 없으면 기본값으로 생성
 * @param {string} filePath
 * @param {any} defaultValue
 */
export function ensureJsonFile(filePath, defaultValue = []) {
  if (!filePath) throw new Error("filePath is required");
  const dir = path.dirname(filePath);
  ensureDirSync(dir);
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2), "utf-8");
  }
}

/**
 * JSON 읽기 (없거나 파싱 실패 시 defaultValue 반환)
 */
export async function readJson(filePath, defaultValue = null) {
  try {
    if (!fs.existsSync(filePath)) return defaultValue;
    const raw = await fs.promises.readFile(filePath, "utf-8");
    if (!raw) return defaultValue;
    return JSON.parse(raw);
  } catch {
    return defaultValue;
  }
}

/**
 * JSON 쓰기 (pretty)
 */
export async function writeJson(filePath, data) {
  const dir = path.dirname(filePath);
  ensureDirSync(dir);
  const raw = JSON.stringify(data, null, 2);
  await fs.promises.writeFile(filePath, raw, "utf-8");
}
