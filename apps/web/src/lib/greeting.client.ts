"use client";

import { dayKey, pickGreeting, type Greeting, type GreetingContext } from "@parkquest/types";

// Explore's greeting on the web (v2.1 redesign), the app's rules
// (packages/types/src/greetingPick.ts) with the web's extras: web_only lines
// count, and {first_name} is filled. One pick per page session, never the
// same line two days running.

const LAST_KEY = "pq.greeting.last";
let chosen: string | null = null;

export async function chooseGreeting(ctx: Omit<GreetingContext, "platform">): Promise<string> {
  if (chosen) return chosen;
  let lines: Greeting[] = [];
  try {
    const res = await fetch("/api/greetings");
    if (res.ok) lines = (await res.json()).greetings ?? [];
  } catch { /* the default */ }

  let last: { day: string; id: number | null } | null = null;
  try { last = JSON.parse(localStorage.getItem(LAST_KEY) ?? "null"); } catch { /* no history */ }
  const today = dayKey(ctx.now);
  const yesterday = dayKey(new Date(ctx.now.getTime() - 86400000));
  const pick = pickGreeting(lines, { ...ctx, platform: "web" }, last && last.day === yesterday ? last.id : null);
  chosen = pick.text;
  if (!last || last.day !== today) {
    try { localStorage.setItem(LAST_KEY, JSON.stringify({ day: today, id: pick.id })); } catch { /* ignore */ }
  }
  return chosen;
}
