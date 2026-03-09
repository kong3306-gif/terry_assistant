// src/features/stream/stream.service.js
import { askOpenAIStream, buildContextMessages } from "../gpt/gpt.service.js";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function makeStreamId() {
  return `st_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export function createStreamService({ io, openai, appendChat }) {
  // ✅ 강제 타자 효과 옵션
  const EMIT_CHUNK_SIZE = 6;   // 작을수록 더 "타자" 느낌
  const EMIT_DELAY_MS = 18;    // 클수록 더 천천히

  async function emitDeltaSplit({ streamId, delta, abortSignal }) {
    if (!delta) return;

    // delta가 한 번에 크게 와도, 무조건 쪼개서 여러 번 emit
    for (let i = 0; i < delta.length; i += EMIT_CHUNK_SIZE) {
      if (abortSignal?.aborted) throw new Error("aborted");
      const part = delta.slice(i, i + EMIT_CHUNK_SIZE);
      io.emit("assistant_stream_delta", { streamId, delta: part });
      await sleep(EMIT_DELAY_MS);
    }
  }

  async function streamPlainAndSaveAssistantReply({ text, abortSignal }) {
    const streamId = makeStreamId();
    io.emit("assistant_stream_start", { streamId });

    let out = "";

    try {
      // 기존처럼 plain text도 동일한 타자 효과 유지
      await emitDeltaSplit({ streamId, delta: text, abortSignal });
      out = text;
    } finally {
      io.emit("assistant_stream_end", { streamId });
    }

    const saved = await appendChat("assistant", out);
    io.emit("assistant_message", saved);
    return out;
  }

  async function streamAndSaveAssistantReply({
    userText,
    memoryList = [],
    webContext = "",
    abortSignal,
    recentChats = [],
    summaryText = "",
  }) {
    const streamId = makeStreamId();
    io.emit("assistant_stream_start", { streamId });

    const messages = buildContextMessages({
      recentChats,
      summaryText,
      memoryList,
      webContext: "", // webContext는 아래에서 직접 처리
    });

    let finalUserText = userText;

    if (webContext && webContext.trim()) {
      finalUserText = `
아래는 웹검색 결과입니다.

${webContext}

위 내용을 바탕으로 반드시 한국어로 자연스럽게 정리해주세요.
영어가 포함되어 있다면 모두 한국어로 번역하세요.
핵심 내용 위주로 작성하고 마지막에 출처를 정리해주세요.

사용자 질문:
${userText}
`;
    }

    messages.push({
      role: "user",
      content: finalUserText,
    });

    let finalText = "";

    const stream = await askOpenAIStream({
      openai,
      messages,
      abortSignal,
    });

    try {
      for await (const chunk of stream) {
        if (abortSignal?.aborted) throw new Error("aborted");

        const delta = chunk?.choices?.[0]?.delta?.content || "";
        if (!delta) continue;

        // ✅ 저장용 원문은 그대로 누적
        finalText += delta;

        // ✅ 화면 출력은 강제로 쪼개서 타자 효과
        await emitDeltaSplit({ streamId, delta, abortSignal });
      }
    } finally {
      io.emit("assistant_stream_end", { streamId });
    }

    const saved = await appendChat("assistant", finalText);
    io.emit("assistant_message", saved);
    return finalText;
  }

  return {
    streamPlainAndSaveAssistantReply,
    streamAndSaveAssistantReply,
  };
}