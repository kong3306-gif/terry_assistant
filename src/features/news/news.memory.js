let newsMemory = [];

export function saveNewsMemory(list) {
  newsMemory = list || [];
  console.log("NEWS MEMORY SAVED:", newsMemory.length);
}

export function getNewsByIndex(idx) {
  if (!newsMemory.length) {
    console.log("NEWS MEMORY EMPTY");
    return null;
  }

  return newsMemory[idx - 1] || null;
}




