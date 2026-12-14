// shortcut: in-memory, per process; resets on restart. Move to Redis/DB when running more than one instance.
const hits = new Map<string, { n: number; until: number }>();

export function tooManyAttempts(key: string, max = 5): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.until < now) return false;
  return h.n >= max;
}

export function recordFailure(key: string, windowMs = 15 * 60_000) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.until < now) hits.set(key, { n: 1, until: now + windowMs });
  else h.n++;
}

export const clearFailures = (key: string) => hits.delete(key);
