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

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

// Far above what a person does, Add past trips and a phone catching up after a
// trip with no signal included. The app's outbox waits and retries on a 429.
const USER_LIMITS = {
  upload: [300, 10 * MINUTE],
  visit: [900, 10 * MINUTE],
  post: [300, 10 * MINUTE],
  comment: [30, MINUTE],
  like: [120, MINUTE],
  favorite: [300, 10 * MINUTE],
  friend: [60, HOUR],
  push: [60, HOUR],
  // These email support@.
  report: [20, HOUR],
  feedback: [10, HOUR],
  block: [30, HOUR],
} as const satisfies Record<string, readonly [number, number]>;

/** A 429 when this person has done `action` too often lately, else null. */
export function userLimit(userId: string, action: keyof typeof USER_LIMITS): Response | null {
  const [limit, windowMs] = USER_LIMITS[action];
  if (!overLimit(`${action}:${userId}`, limit, windowMs)) return null;
  return Response.json({ error: 'You’re doing that too often. Try again in a little while.' }, { status: 429 });
}
