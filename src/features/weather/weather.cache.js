const store = new Map();

export function cacheGet(key) {
  const v = store.get(key);
  if (!v) return null;
  if (Date.now() > v.expiresAt) {
    store.delete(key);
    return null;
  }
  return v.value;
}

export function cacheSet(key, value, ttlMs) {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}
