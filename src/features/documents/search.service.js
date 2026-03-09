import OpenAI from "openai";
import { createEmbedding } from "./embedding.service.js";
import { loadVectors, cosineSimilarity } from "./vector.store.js";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

/* =========================
   문서 질문 여부 판단
========================= */

export function isDocumentQuestion(text) {

  const keywords = [
    "회칙",
    "규정",
    "계약",
    "문서",
    "조항",
    "규약",

    // 🔥 문서 질문 일반 단어
    "회비",
    "회원",
    "목적",
    "자격",
    "탈퇴",
    "가입",
    "총무",
    "모임",
    "제"
  ];

  return keywords.some(k => text.includes(k));
}

/* =========================
   벡터 검색
========================= */

export async function searchDocument(question) {

  const questionEmbedding = await createEmbedding(question);

  const vectors = loadVectors();

  if (!vectors.length) return null;

  let bestChunks = [];

  for (const v of vectors) {

    const score = cosineSimilarity(questionEmbedding, v.embedding);

    bestChunks.push({
      text: v.text,
      score
    });

  }

  bestChunks.sort((a, b) => b.score - a.score);

  const topChunks = bestChunks.slice(0, 3);

  const context = topChunks.map(c => c.text).join("\n");

  const prompt = `
다음 문서를 참고해서 질문에 답하세요.

문서:
${context}

질문:
${question}
`;

  const completion = await openai.chat.completions.create({

    model: "gpt-4.1-mini",

    messages: [
      {
        role: "system",
        content: "문서 내용을 기반으로만 답변하세요."
      },
      {
        role: "user",
        content: prompt
      }
    ]

  });

  return completion.choices[0].message.content;

}