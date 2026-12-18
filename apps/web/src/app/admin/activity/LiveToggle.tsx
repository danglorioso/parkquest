"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

// Live mode for the admin Activity log (v2.1 redesign, session 42): while on,
// the page re-reads the server every 15 seconds. Off by default, so leaving
// the tab open doesn't keep the database busy.

export function LiveToggle() {
  const router = useRouter();
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 15_000);
    return () => clearInterval(id);
  }, [on, router]);

  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        if (!on) router.refresh();
        setOn(v => !v);
      }}
      style={{
        display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 12px", borderRadius: 10, cursor: "pointer",
        border: `0.5px solid ${on ? "color-mix(in srgb, var(--status-good) 55%, transparent)" : "var(--hairline)"}`,
        background: on ? "color-mix(in srgb, var(--status-good) 12%, transparent)" : "var(--surface)",
        color: on ? "var(--status-good)" : "var(--ink-soft)", fontSize: 13.5, fontWeight: 600,
      }}
    >
      <span
        aria-hidden
        className={on ? "animate-pulse" : undefined}
        style={{ width: 8, height: 8, borderRadius: 99, background: on ? "var(--status-good)" : "var(--ink-mute)" }}
      />
      {on ? "Live" : "Go live"}
    </button>
  );
}
