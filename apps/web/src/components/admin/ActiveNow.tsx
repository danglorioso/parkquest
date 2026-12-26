"use client";

import { useEffect, useState } from "react";
import { fmt } from "@/components/admin/kit";

const EVERY_MS = 30_000;

/** Members active in the last 15 minutes. Checks again every 30 seconds while the tab is showing, and when you come back to it. */
export function ActiveNow({ initial }: { initial: number }) {
  const [now, setNow] = useState(initial);

  useEffect(() => {
    let gone = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/admin/active-now", { cache: "no-store" });
        if (!res.ok) return;
        const body = (await res.json()) as { now: number };
        if (!gone) setNow(body.now);
      } catch { /* Keep the last count until the next check. */ }
    };
    const id = setInterval(check, EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => { gone = true; clearInterval(id); document.removeEventListener("visibilitychange", check); };
  }, []);

  return (
    <span title="Active in the last 15 minutes. Updates every 30 seconds." style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      {fmt(now)}
      <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, fontWeight: 650, letterSpacing: 0, color: now > 0 ? "var(--status-good)" : "var(--ink-mute)" }}>
        <span aria-hidden className={now > 0 ? "animate-pulse motion-reduce:animate-none" : undefined} style={{ width: 8, height: 8, borderRadius: 99, background: now > 0 ? "var(--status-good)" : "var(--ink-mute)" }} />
        now
      </span>
    </span>
  );
}
