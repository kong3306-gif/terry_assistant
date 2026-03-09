import fs from "fs";
import path from "path";

const VECTOR_PATH = path.join(process.cwd(), "data", "vector_store.json");

export function loadVectors() {

  if (!fs.existsSync(VECTOR_PATH)) return [];

  const raw = fs.readFileSync(VECTOR_PATH, "utf-8");

  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }

}

export function saveVectors(vectors) {

  fs.writeFileSync(
    VECTOR_PATH,
    JSON.stringify(vectors, null, 2)
  );

}

export function addVector(vector) {

  const vectors = loadVectors();

  vectors.push(vector);

  saveVectors(vectors);

}

export function cosineSimilarity(a, b) {

  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (let i = 0; i < a.length; i++) {

    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];

  }

  magA = Math.sqrt(magA);
  magB = Math.sqrt(magB);

  if (!magA || !magB) return 0;

  return dot / (magA * magB);

}