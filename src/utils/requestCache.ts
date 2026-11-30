interface Entry<T> { promise: Promise<T>; expires: number }

/** Short-lived, in-memory cache. Never persists private data to browser storage. */
export function createRequestCache<T>(ttlMs: number, now: () => number = Date.now) {
  const entries = new Map<string, Entry<T>>();
  return {
    read(key: string, loader: () => Promise<T>, force = false): Promise<T> {
      const cached = entries.get(key);
      if (!force && cached && cached.expires > now()) return cached.promise;
      const entry: Entry<T> = { promise: Promise.resolve().then(loader), expires: Infinity };
      entries.set(key, entry);
      void entry.promise.then(() => {
        if (entries.get(key) === entry) entry.expires = now() + ttlMs;
      }, () => {
        if (entries.get(key) === entry) entries.delete(key);
      });
      return entry.promise;
    },
    invalidate(key?: string) { if (key === undefined) entries.clear(); else entries.delete(key); },
  };
}
