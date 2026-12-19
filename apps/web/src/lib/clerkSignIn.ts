import { clerkClient } from '@clerk/nextjs/server';

// How a member signs in, from their Clerk account: Apple, Google or email
// (a password or email code). Shared by the admin Users page and the
// dashboard's Joined today.

export type SignIn = 'apple' | 'google' | 'email';

export function signInOf(accounts: { provider: string }[]): SignIn {
  const p = accounts.map(a => a.provider.toLowerCase());
  if (p.some(x => x.includes('apple'))) return 'apple';
  if (p.some(x => x.includes('google'))) return 'google';
  return 'email';
}

/** Sign-in methods for these Clerk user IDs (a few at a time), or an empty map when Clerk can't be reached. */
export async function signInsFor(ids: string[]): Promise<Map<string, SignIn>> {
  const out = new Map<string, SignIn>();
  if (!ids.length) return out;
  try {
    const client = await clerkClient();
    for (let i = 0; i < ids.length; i += 100) {
      const { data } = await client.users.getUserList({ userId: ids.slice(i, i + 100), limit: 100 });
      for (const u of data) out.set(u.id, signInOf(u.externalAccounts));
    }
  } catch {
    // The dashboard still loads; the rows just leave sign-in out.
  }
  return out;
}
