"use client";

import { useId } from "react";
import { Bone } from "@/components/explore/Bone";

// How many of the National Parks you've stamped, as a ring with the count
// inside and the percent beside it: Feed's and Explore's right rails. While
// your visits load it's the empty ring with placeholder lines, not "0 of 64"
// (Dan, Dec 24), as the app's loading cards are.

export function QuestRing({ visited, total, loading = false }: { visited: number; total: number; loading?: boolean }) {
  const id = useId().replace(/:/g, "");
  const pct = total > 0 ? visited / total : 0;
  const circ = 2 * Math.PI * 34;

  return (
    <div
      style={{ display: "flex", alignItems: "center", gap: 14 }}
      aria-busy={loading || undefined}
      aria-label={loading ? "Loading" : undefined}
    >
      <div style={{ position: "relative", width: 80, height: 80, flexShrink: 0 }}>
        <svg width="80" height="80" viewBox="0 0 80 80" aria-hidden>
          <defs>
            <linearGradient id={`qr${id}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--primary)" />
              <stop offset="100%" stopColor="var(--accent)" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="34" stroke="var(--hairline)" strokeWidth="5" fill="none" />
          {/* No arc at 0: its round cap would leave a dot at the top. */}
          {!loading && visited > 0 && (
            <circle
              cx="40" cy="40" r="34"
              stroke={`url(#qr${id})`} strokeWidth="5" fill="none"
              strokeLinecap="round"
              strokeDasharray={`${pct * circ} ${circ}`}
              transform="rotate(-90 40 40)"
            />
          )}
        </svg>
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        }}>
          {loading ? (
            <>
              <Bone w={30} h={20} r={6} />
              <Bone w={34} h={9} r={4} style={{ marginTop: 5 }} />
            </>
          ) : (
            <>
              <div style={{ fontWeight: 900, fontSize: 22, color: "var(--ink)", letterSpacing: -0.6, lineHeight: 1 }}>
                {visited}
              </div>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-mute)", marginTop: 2 }}>
                of {total}
              </div>
            </>
          )}
        </div>
      </div>
      <div style={{ flex: 1 }}>
        {loading ? (
          <>
            <Bone w="62%" h={14} r={5} />
            <Bone w="78%" h={11} r={5} style={{ marginTop: 7 }} />
          </>
        ) : (
          <>
            <div style={{ fontWeight: 700, fontSize: 14, color: "var(--ink)" }}>
              {Math.round(pct * 100)}% complete
            </div>
            <div style={{ fontSize: 12, color: "var(--ink-mute)", marginTop: 3 }}>
              {total - visited} {total - visited === 1 ? "park" : "parks"} remaining
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** National Parks stamped (a visit with a date, not a bucket-list entry), and how many there are. */
export function nationalParkProgress(
  parks: Array<{ park_code: string; is_national_park?: boolean }>,
  visits: Array<{ park_code: string; is_bucket_list: boolean; visited_date: string | null }>,
  fallbackTotal: number,
): { visited: number; total: number } {
  const nps = new Set(parks.filter(p => p.is_national_park).map(p => p.park_code));
  const visited = new Set(
    visits.filter(v => !v.is_bucket_list && v.visited_date && nps.has(v.park_code)).map(v => v.park_code),
  ).size;
  return { visited, total: nps.size || fallbackTotal };
}
