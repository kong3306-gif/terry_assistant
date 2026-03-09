// src/features/gpt/gpt.service.js
import OpenAI from "openai";

export function createOpenAIClient(apiKey) {
  if (!apiKey) return null;
  return new OpenAI({ apiKey });
}

export function buildSystemPrompt() {
  return [
    "당신은 'Terry'라는 이름의 한국어 AI 비서입니다.",
    "말투는 친절하지만 군더더기 없이 간결하게 답합니다.",
    "사용자 질문에 필요한 정보가 부족하면, 가능한 범위에서 추정/대안을 제시하되 사실처럼 단정하지 않습니다.",
  ].join("\n");
}

export function buildContextMessages({ recentChats = [], summaryText = "", memoryList = [], webContext = "" }) {
  const msgs = [];
  msgs.push({ role: "system", content: buildSystemPrompt() });

  if (summaryText) {
    msgs.push({ role: "system", content: `대화 요약(컨텍스트):\n${summaryText}` });
  }

  if (Array.isArray(memoryList) && memoryList.length) {
    const memLines = memoryList.slice(-50).map((m) => `- ${m.key}: ${m.value}`);
    msgs.push({ role: "system", content: `사용자 메모리:\n${memLines.join("\n")}` });
  }

  if (webContext) {
    msgs.push({ role: "system", content: `웹검색 컨텍스트(참고):\n${webContext}` });
  }

  for (const c of recentChats) {
    if (!c?.sender || !c?.text) continue;
    msgs.push({ role: c.sender === "user" ? "user" : "assistant", content: c.text });
  }

  return msgs;
}

export async function askOpenAIStream({ openai, messages, abortSignal }) {
  if (!openai) throw new Error("OPENAI_API_KEY is missing");
  const model = process.env.OPENAI_MODEL || "gpt-4.1";

  const stream = await openai.chat.completions.create(
    {
      model,
      messages,
      temperature: 0.4,
      stream: true,
    },
    abortSignal ? { signal: abortSignal } : undefined
  );

  return stream;
}

// 요약 메모리용 (기존 동작 유지: 최근 N개를 요약해 summary_memory.json에 저장)
export async function summarizeChatsWithOpenAI({ openai, chats, previousSummary = "" }) {
  if (!openai) return "";
  const model = process.env.OPENAI_MODEL || "gpt-4.1";

  const convo = chats
    .filter((c) => c?.sender && c?.text)
    .map((c) => `${c.sender === "user" ? "User" : "Assistant"}: ${c.text}`)
    .join("\n");

  const prompt = [
    "아래 대화 기록을 한국어로 10~15줄 정도로 요약해 주세요.",
    "중요 사실/요청/결정사항 위주로 정리하고, 중복은 제거합니다.",
    previousSummary ? `이전 요약(있으면 유지/갱신):\n${previousSummary}` : "",
    "대화:",
    convo,
  ].filter(Boolean).join("\n\n");

  const r = await openai.chat.completions.create({
    model,
    messages: [
      { role: "system", content: "당신은 대화 요약기입니다." },
      { role: "user", content: prompt },
    ],
    temperature: 0.2,
  });

  return r?.choices?.[0]?.message?.content?.trim() || "";
}
