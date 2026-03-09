import path from "path";
import { readJson, writeJson } from "../../core/jsonStore.js";

/**
 * @param {string=} storagePath  reminders.json 절대/상대 경로
 */
export function createReminderRepository(storagePath) {
  const filePath =
    storagePath || path.join(process.cwd(), "data", "reminders.json");

  async function list() {
    return await readJson(filePath, []);
  }

  async function saveAll(items) {
    await writeJson(filePath, items);
  }

  return { filePath, list, saveAll };
}