// A simple per-key limit, kept in memory. Each server instance counts on its
// own, so it's approximate: enough to stop a script hammering one endpoint.

const hits = new Map<string, number[]>();

/** Records a request for `key` and says whether it's over `limit` in the last `windowMs`. */
export function overLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, times] of hits) if (times.every((t) => now - t >= windowMs)) hits.delete(k);
  }
  return recent.length > limit;
}

/** The caller's IP on Vercel, for requests without a signed-in user. */
export function clientIp(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
}
