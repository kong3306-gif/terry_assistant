import fs from "fs";
import path from "path";
import OpenAI from "openai";
import { createEmbedding } from "./embedding.service.js";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

function cosineSimilarity(a, b) {

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function handleDocSearchOrQa(question) {

  const vectorPath = path.join(process.cwd(),"data","vector_store.json");

  if (!fs.existsSync(vectorPath)) return null;

  const vectors = JSON.parse(fs.readFileSync(vectorPath,"utf8"));

  if (!vectors.length) return null;

  const queryVector = await createEmbedding(question);

  // 유사도 계산
  const scored = vectors.map(v => ({
    text: v.text,
    source: v.source || "문서",
    score: cosineSimilarity(queryVector, v.embedding)
  }));

  const top = scored
    .sort((a,b) => b.score - a.score)
    .slice(0,3);

  const bestScore = top[0]?.score ?? 0;

  console.log("📄 DOC_TOP_SCORE:", bestScore.toFixed(4));

  // 🔥 문서 관련성 기준 (핵심)
  const THRESHOLD = 0.25;

  // 문서와 관련 없으면 null → 웹검색/GPT로 넘어가게
  if (bestScore < THRESHOLD) {
    return null;
  }

  const context = top.map(t => t.text).join("\n\n");
  console.log("📄 DOC_CONTEXT:\n", context);

  console.log("📄 DOC_TOP_MATCH:", top[0].text.substring(0,80));

  const res = await openai.chat.completions.create({

    model: "gpt-4o-mini",

    messages: [
      {
        role: "system",
        content:
        "다음 문서 내용에 답이 있으면 그대로 말하고, 없으면 '문서에 정보가 없습니다'라고 말해라."
      },
      {
        role: "user",
        content:
`문서 내용:
${context}

질문:
${question}

문서를 근거로 정확히 답해라.`
      }
    ],

    temperature: 0.2
  });

  const answer = res?.choices?.[0]?.message?.content?.trim();

  if (!answer) {
    console.log("📄 DOC GPT EMPTY");
    return "문서에서 답을 찾지 못했습니다.";
  }

  return answer;
}