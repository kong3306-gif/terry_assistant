const fs = require("fs");
const path = require("path");

function ensureDir(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

/**
 * JSON 파일을 안전하게 읽습니다.
 * - 파일 없으면 defaultValue 반환
 * - 깨졌으면(파싱 실패) defaultValue 반환
 */
function readJson(filePath, defaultValue) {
  try {
    if (!fs.existsSync(filePath)) return defaultValue;
    const raw = fs.readFileSync(filePath, "utf-8");
    if (!raw.trim()) return defaultValue;
    return JSON.parse(raw);
  } catch (e) {
    return defaultValue;
  }
}

/**
 * JSON 파일을 원자적으로(가능한 안전하게) 씁니다.
 */
function writeJson(filePath, data) {
  ensureDir(filePath);

  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf-8");
  fs.renameSync(tmp, filePath);
}

module.exports = { readJson, writeJson };