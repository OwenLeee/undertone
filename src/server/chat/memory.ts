import "server-only";

/** Remembers things until a set time. Whatever has ended is dropped, so visitors who never come back don't pile up. */
export function createMemory<T>() {
  const entries = new Map<string, { value: T; until: number }>();
  return {
    get(key: string, now: number) {
      const entry = entries.get(key);
      return entry && entry.until > now ? entry : undefined;
    },
    set(key: string, value: T, until: number, now: number) {
      for (const [old, entry] of entries) if (entry.until <= now) entries.delete(old);
      entries.set(key, { value, until });
    },
    size: () => entries.size,
  };
}
