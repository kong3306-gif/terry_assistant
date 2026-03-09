import { readJson, writeJson } from "../../core/jsonStore.js";

/**
 * 채팅 히스토리 저장소(JSON 파일)
 */
export function createChatStore({ chatFile, maxMessages = 500 }) {
  if (!chatFile) throw new Error("chatFile is required");

  async function loadHistory() {
    return await readJson(chatFile, []);
  }

  async function appendChat(sender, payload) {
    const history = await readJson(chatFile, []);

    const now = new Date();
    const time = now.toLocaleTimeString("ko-KR", { hour12: false });
    const date = now.toLocaleDateString("sv-SE");

    let msg;

    // 문자열이면 기존 방식
    if (typeof payload === "string") {
      msg = { sender, text: payload, time, date };
    } 
    // 객체면 확장 저장
    else if (typeof payload === "object" && payload !== null) {
      msg = { sender, ...payload, time, date };
    } 
    else {
      msg = { sender, text: String(payload), time, date };
    }

    history.push(msg);

    if (history.length > maxMessages) {
      history.splice(0, history.length - maxMessages);
    }

    await writeJson(chatFile, history);

    return msg;
  }

  return { loadHistory, appendChat };
}