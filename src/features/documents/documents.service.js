import fs from "fs";
import pdf from "pdf-parse";
import { createEmbedding } from "./embedding.service.js";
import { addVector } from "./vector.store.js";

/* =========================
   텍스트를 chunk로 분리
========================= */

function splitText(text, chunkSize = 500) {

  const chunks = [];
  let start = 0;

  while (start < text.length) {
    chunks.push(text.slice(start, start + chunkSize));
    start += chunkSize;
  }

  return chunks;
}

/* =========================
   PDF → 텍스트 추출
========================= */

export async function extractPdfText(filePath) {

  const buffer = fs.readFileSync(filePath);
  const data = await pdf(buffer);

  return data.text;
}

/* =========================
   PDF 업로드 처리
========================= */

export async function processDocument(filePath) {

  console.log("📄 문서 처리 시작:", filePath);

  const text = await extractPdfText(filePath);

  const chunks = splitText(text);

  console.log("✂️ chunk 개수:", chunks.length);

  for (const chunk of chunks) {

    const embedding = await createEmbedding(chunk);

    addVector({
      text: chunk,
      embedding
    });

  }

  console.log("✅ 문서 벡터 저장 완료");

}