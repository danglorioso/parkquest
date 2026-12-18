import type { useUser } from "@clerk/nextjs";

type UserResource = NonNullable<ReturnType<typeof useUser>["user"]>;

// The account last signed in on this browser, for the sign-in screen's
// "Welcome back" card (AuthFlow). Signing out keeps it. It also decides who
// gets drafts saved before the v2.1 redesign (lib/drafts.client.ts).

export interface LastAccount {
  /** Missing from records saved before v2.1.1. */
  userId?: string;
  name?: string | null;
  imageUrl?: string | null;
  method?: "apple" | "google" | "email";
  identifier?: string | null;
}

export const LAST_ACCOUNT_KEY = "pq_last_account";
export const LAST_METHOD_KEY = "pq_last_method";

export function readLastAccount(): LastAccount | null {
  try { return JSON.parse(localStorage.getItem(LAST_ACCOUNT_KEY) ?? "null"); } catch { return null; }
}

/** Whether `user` is the account this browser remembers. Older records have no ID, so their username or email is matched. */
export function isLastAccount(user: UserResource): boolean {
  const last = readLastAccount();
  if (!last) return false;
  if (last.userId) return last.userId === user.id;
  return !!last.identifier && (last.identifier === user.username || last.identifier === user.primaryEmailAddress?.emailAddress);
}

export function rememberAccount(user: UserResource) {
  try {
    const method = localStorage.getItem(LAST_METHOD_KEY) as LastAccount["method"] | null;
    const record: LastAccount = {
      userId: user.id, name: user.fullName || user.username, imageUrl: user.imageUrl, method: method ?? "email",
      identifier: user.username ?? user.primaryEmailAddress?.emailAddress ?? null,
    };
    localStorage.setItem(LAST_ACCOUNT_KEY, JSON.stringify(record));
  } catch { /* storage blocked */ }
}
