import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// core -> src -> projectRoot
export const ROOT_DIR = path.join(__dirname, "..", "..");
export const PUBLIC_DIR = path.join(ROOT_DIR, "public");
export const DATA_DIR = path.join(ROOT_DIR, "data");

export const CHAT_FILE = path.join(DATA_DIR, "chats.json");
export const MEMORY_FILE = path.join(DATA_DIR, "memory.json");
export const SCHEDULE_FILE = path.join(DATA_DIR, "schedule.json");
export const REMINDER_FILE = path.join(DATA_DIR, "reminders.json");

export const DOCUMENT_FILE = path.join(DATA_DIR, "memory_documents.json");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
export const SUMMARY_FILE = path.join(DATA_DIR, "summary.json");