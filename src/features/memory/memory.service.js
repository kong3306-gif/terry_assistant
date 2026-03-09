// src/features/memory/memory.service.js
import { nowIso } from "../../core/time.js";
import { readJson, writeJson } from "../../core/jsonStore.js";

/**
 * Memory store schema: [{ key, value, updatedAt }]
 */
export function createMemoryService({ memoryFile }) {
  async function listMemory() {
    return await readJson(memoryFile, []);
  }

  async function saveMemory(key, value) {
    const mem = await readJson(memoryFile, []);
    const idx = mem.findIndex((m) => m.key === key);
    const entry = { key, value, updatedAt: nowIso() };
    if (idx >= 0) mem[idx] = entry;
    else mem.push(entry);
    await writeJson(memoryFile, mem);
  }

  function parseMemorySaveCommand(text) {
    const msg = String(text || "").trim();

    const saveMatch = msg.match(/(.+?)\s*기억해$/);
    if (!saveMatch) return null;

    const content = saveMatch[1].trim();

    const pairMatch = content.match(/(.+?)\s*(?:은|는|이|가)\s*(.+)/);

    if (pairMatch) {

      let key = pairMatch[1].trim();
      key = key.replace(/^내\s*/, "");
      key = key.replace(/\s+/g, "");
      let value = pairMatch[2].trim();

      // 🔥 종결어 제거
      value = value.replace(/(이야|야|입니다|이다)\.*$/, "").trim();
      // 🔥 ... 제거
      value = value.replace(/\.\.\.$/, "").trim();

      return { key, value };
    }

    return { key: content, value: content };
  }

  function looksLikeMemoryQuestion(text) {
    const msg = String(text || "");

    return (
      /기억|알고있|뭐였|뭐야|어디|언제|얼마/.test(msg) &&
      !/기억해줘|기억해/.test(msg)
    );
  }

  async function answerFromMemoryIfPossible(text) {
    const msg = String(text || "");

    const memoryList = await listMemory();   // 🔥 수정

    if (!Array.isArray(memoryList)) return null;

    // "내 고향 어디야?" → "고향"
    const keyMatch = msg.match(/내\s*(.+?)(은|는|이|가|어디|어디야|어디라고|뭐|뭐야|\?|$)/);

    if (!keyMatch) return null;

    const key = keyMatch[1].trim();
    if (!key) return null;

    // 배열에서 key 찾기
    const found = memoryList.find((m) => m.key === key);

    if (found) {

      let value = found.value;

      // 🔥 저장된 값에 붙어있는 종결어 제거
      value = value.replace(/(이야|야|입니다|이다)\.?$/, "").trim();

      // 🔥 받침 여부 판단
      const lastChar = key.charCodeAt(key.length - 1);
      const hasBatchim = (lastChar - 44032) % 28 !== 0;

      const particle = hasBatchim ? "은" : "는";

      return `주인님의 ${key}${particle} ${value}입니다.`;
    }

    return null;
  }

  return {
    listMemory,
    saveMemory,
    parseMemorySaveCommand,
    looksLikeMemoryQuestion,
    answerFromMemoryIfPossible,
  };
}
