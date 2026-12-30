import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/lib/db';
import { signupAttempts } from '@/lib/db/schema';
import {
  SIGNUP_METHODS, SIGNUP_OUTCOMES, SIGNUP_STEPS,
  type SignupAttempt, type SignupPlatform, type SignupStep, type SignupStepStats,
} from '@parkquest/types';

// Which screen people leave sign-up on: saves the reports the app and website
// send (packages/types/src/signupSteps.ts), and adds them up for admins.

// Previews and TestFlight builds use the production database too. Each side
// counts only its own, so testing never shows up in the real numbers.
const LIVE = process.env.VERCEL_ENV === 'production';

const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v);

/** The report, or null when it isn't one: anyone can call the endpoint. */
export function parseSignupAttempt(body: unknown): Omit<SignupAttempt, 'startedAt'> | null {
  if (!body || typeof body !== 'object') return null;
  const { id, seq, step, seen, method, problem, outcome } = body as Record<string, unknown>;
  if (typeof id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 1 || seq > 1000) return null;
  if (!isOneOf(SIGNUP_STEPS, step) || !Array.isArray(seen)) return null;
  return {
    id: id.toLowerCase(), seq, step,
    seen: SIGNUP_STEPS.filter(s => s === step || seen.includes(s)),
    method: isOneOf(SIGNUP_METHODS, method) ? method : null,
    problem: typeof problem === 'string' && /^[a-z0-9_]{1,64}$/.test(problem) ? problem : null,
    outcome: isOneOf(SIGNUP_OUTCOMES, outcome) ? outcome : null,
  };
}

export async function saveSignupAttempt(a: Omit<SignupAttempt, 'startedAt'>, platform: SignupPlatform | null) {
  await db.insert(signupAttempts).values({ ...a, platform, live: LIVE }).onConflictDoUpdate({
    target: signupAttempts.id,
    set: { ...a, updated_at: sql`now()` },
    // Reports can arrive out of order: an older one never replaces a newer one.
    setWhere: sql`${signupAttempts.seq} < ${a.seq}`,
  });
}

/** `inRange` picks attempts by when they started. */
export async function getSignupStepStats(inRange: SQL): Promise<SignupStepStats[]> {
  const res = await db.execute(sql`
    WITH a AS (
      SELECT id, CASE WHEN platform = 'web' THEN 'web' ELSE 'app' END AS place, step, seen, problem, outcome,
             (outcome IS NULL AND updated_at < NOW() - INTERVAL '1 hour') AS gone
      FROM signup_attempts
      WHERE live = ${LIVE} AND outcome IS DISTINCT FROM 'signed_in' AND ${inRange}
    ),
    totals AS (
      SELECT place, COUNT(*)::int AS started, COUNT(*) FILTER (WHERE outcome = 'joined')::int AS joined, COUNT(*) FILTER (WHERE gone)::int AS gone
      FROM a GROUP BY place
    )
    SELECT t.place, t.started, t.joined, t.gone, s.step,
      COUNT(*) FILTER (WHERE s.step = ANY(a.seen))::int AS reached,
      COUNT(*) FILTER (WHERE a.gone AND a.step = s.step)::int AS left_here,
      MODE() WITHIN GROUP (ORDER BY a.problem) FILTER (WHERE a.gone AND a.step = s.step) AS problem
    FROM totals t JOIN a ON a.place = t.place
    CROSS JOIN unnest(string_to_array(${SIGNUP_STEPS.join(',')}, ',')) WITH ORDINALITY AS s(step, n)
    GROUP BY t.place, t.started, t.joined, t.gone, s.step, s.n
    ORDER BY t.place, s.n
  `);
  const out: SignupStepStats[] = [];
  for (const r of res.rows as { place: 'app' | 'web'; started: number; joined: number; gone: number; step: SignupStep; reached: number; left_here: number; problem: string | null }[]) {
    let group = out.find(g => g.where === r.place);
    if (!group) out.push(group = { where: r.place, started: r.started, joined: r.joined, left: r.gone, steps: [] });
    if (r.reached > 0) group.steps.push({ step: r.step, reached: r.reached, left: r.left_here, problem: r.problem });
  }
  return out;
}
