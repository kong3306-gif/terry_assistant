// src/features/summary/summaryMemory.service.js
import { readJson, writeJson } from "../../core/jsonStore.js";
import { nowIso } from "../../core/time.js";

export function createSummaryMemoryService({ summaryFile }) {
  async function loadSummaryMemory() {
    const data = await readJson(summaryFile, { summary: "", updatedAt: "" });
    return data?.summary ? String(data.summary) : "";
  }

  async function saveSummaryMemory(summaryText) {
    await writeJson(summaryFile, { summary: summaryText || "", updatedAt: nowIso() });
  }

  // 간단 정책: 최근 N개가 많아지면 요약
  function needSummarize({ totalChats, recentContextMessages }) {
    return totalChats > (recentContextMessages || 30) + 25;
  }

  function getSummarizeRange({ totalChats, recentContextMessages }) {
    // "최근 N개"는 그대로 남기고 그 이전을 요약
    const keep = recentContextMessages || 30;
    const end = Math.max(0, totalChats - keep);
    return { start: 0, end };
  }

  return { loadSummaryMemory, saveSummaryMemory, needSummarize, getSummarizeRange };
}
