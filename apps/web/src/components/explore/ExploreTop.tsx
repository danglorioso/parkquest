"use client";

import { useEffect, useMemo, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { DEFAULT_GREETING } from "@parkquest/types";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { chooseGreeting } from "@/lib/greeting.client";
import { nearBadge } from "@/lib/nearBadge.client";
import type { ExplorePark, ExploreVisit } from "@/components/explore/types";
import { shortPark } from "@/components/explore/format";
import { Bone } from "@/components/explore/Bone";
import { StampLightbox } from "@/components/passport/StampLightbox";
import { openLogVisit } from "@/lib/logVisit.client";

// The top of the web Explore (v3 redesign, session 33): the date over a
// greeting that changes with context, season and time of day (the app's
// rules; web lines and the first name allowed), then the Sixty-Four card:
// the number on the left, the 16×4 dots on the right (design doc, Web →
// Explore). Stamped parks come first, solid green in the order you stamped
// them, then bucket-list parks as gold rings, then the rest as outlines, so
// the dots fill up from the top left (Dan, Dec 11). Each dot opens that
// park's stamp lightbox, earned or not, as in the app (Dan, Dec 5 and 12).
// Until your parks and visits load, the greeting, the count, "to go" and the
// dots are a pulsing skeleton, so the card never says 0 first.

export function ExploreHeader({ parks, visits, loaded }: { parks: ExplorePark[]; visits: ExploreVisit[]; loaded: boolean }) {
  const { user } = useUser();
  const [greeting, setGreeting] = useState<string | null>(null);
  // Set after the first render: the server's clock and time zone aren't yours.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);

  useEffect(() => {
    if (!loaded || greeting || !now) return;
    const nps = parks.filter(p => p.is_national_park);
    const visited = new Set(visits.filter(v => !v.is_bucket_list && v.visited_date).map(v => v.park_code));
    const bucket = new Set(visits.filter(v => v.is_bucket_list).map(v => v.park_code));
    const dated = visits.filter(v => !v.is_bucket_list && v.visited_date)
      .sort((a, b) => (a.visited_date ?? "").localeCompare(b.visited_date ?? ""));
    const first = dated[0];
    const firstPark = first ? parks.find(p => p.park_code === first.park_code) : undefined;
    // "One more for {badge}" outranks the season (design details, Explore).
    (user ? nearBadge(user.id) : Promise.resolve(null)).then(milestone => chooseGreeting({
      now,
      nearMilestone: milestone,
      firstName: user?.firstName ?? null,
      bucketParks: nps.filter(p => bucket.has(p.park_code)).map(p => shortPark(p.name)),
      toGo: nps.length ? nps.length - nps.filter(p => visited.has(p.park_code)).length : null,
      joinedAt: user?.createdAt ? new Date(user.createdAt).toISOString() : null,
      firstStamp: first && firstPark ? { date: first.visited_date!, park: shortPark(firstPark.name) } : null,
    })).then(setGreeting, () => setGreeting(DEFAULT_GREETING));
  }, [loaded, greeting, parks, visits, user, now]);

  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-mute)" }}>
        {now ? now.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) : "\u00a0"}
      </div>
      {/* The skeleton keeps the heading's own line box, so nothing below moves when the greeting arrives. */}
      <h1 style={{ position: "relative", fontSize: 34, fontWeight: 800, letterSpacing: -0.9, color: "var(--ink)", margin: "2px 0 0", minHeight: 42 }}>
        {greeting ?? (
          <>
            {" "}
            <Bone w="min(420px, 70%)" h={30} r={10} style={{ position: "absolute", left: 0, top: "50%", transform: "translateY(-50%)" }} />
          </>
        )}
      </h1>
    </div>
  );
}

export function SixtyFourCard({ parks, visits, loaded }: { parks: ExplorePark[]; visits: ExploreVisit[]; loaded: boolean }) {
  const visited = useMemo(
    () => new Set(visits.filter(v => !v.is_bucket_list && v.visited_date).map(v => v.park_code)),
    [visits],
  );
  const bucket = useMemo(() => new Set(visits.filter(v => v.is_bucket_list).map(v => v.park_code)), [visits]);
  // Each park's first stamp, for the order the green dots fill in.
  const firstStamp = useMemo(() => {
    const m = new Map<string, string>();
    for (const v of visits) {
      if (v.is_bucket_list || !v.visited_date) continue;
      const cur = m.get(v.park_code);
      if (!cur || v.visited_date < cur) m.set(v.park_code, v.visited_date);
    }
    return m;
  }, [visits]);
  const nps = useMemo(() => {
    const rank = (code: string) => (firstStamp.has(code) ? 0 : bucket.has(code) ? 1 : 2);
    return parks.filter(p => p.is_national_park).sort((a, b) =>
      rank(a.park_code) - rank(b.park_code)
      || (firstStamp.get(a.park_code) ?? "").localeCompare(firstStamp.get(b.park_code) ?? "")
      || a.name.localeCompare(b.name));
  }, [parks, firstStamp, bucket]);
  // The stamp's color follows the park's place among the National Parks in
  // /api/parks order, as on the Passport page, so a stamp looks the same in both.
  const colorIdx = useMemo(
    () => new Map(parks.filter(p => p.is_national_park).map((p, i) => [p.park_code, i])),
    [parks],
  );
  const [openCode, setOpenCode] = useState<string | null>(null);
  const openPark = openCode ? nps.find(p => p.park_code === openCode) ?? null : null;
  const total = nps.length || 64;
  const stamped = nps.filter(p => visited.has(p.park_code)).length;
  const areasLogged = [...visited].filter(code => !nps.some(p => p.park_code === code)).length;

  return (
    <div style={{
      background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 22,
      padding: "22px 26px 0", marginBottom: 30,
    }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <div style={{ fontSize: 17, fontWeight: 800, color: "var(--ink)" }}>The Sixty-Four</div>
        {!loaded ? (
          <Bone w={72} h={15} r={6} style={{ alignSelf: "center" }} />
        ) : total - stamped > 0 && (
          <div style={{ fontSize: 15, fontWeight: 700, color: "var(--accent)" }}>{total - stamped} to go</div>
        )}
      </div>
      {/* The number over its label on the left, the dots on the right (design, Web → Explore). */}
      <div style={{ display: "flex", alignItems: "center", gap: 36, padding: "16px 0 22px", flexWrap: "wrap" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 170 }}>
          {loaded ? (
            <span style={{ fontSize: 76, fontWeight: 800, letterSpacing: -3, lineHeight: 0.95, color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>{stamped}</span>
          ) : (
            <Bone w={64} h={72} r={14} />
          )}
          <span style={{ fontSize: 17, color: "var(--ink-soft)" }}>of {total} National Parks</span>
        </div>
        {/* The dots fill their columns, with gaps a third of a dot (the
            design's 31 and 10 at 1.4x), so they scale with the card: up to
            460px wide on the right, shrinking on smaller screens and taking
            their own row under the number on phones. The gap is in container
            units so rows and columns stay evenly spaced at any size. */}
        <div style={{ flex: "1 1 280px", minWidth: 0, maxWidth: 460, marginLeft: "auto", containerType: "inline-size" }}>
          <div
            style={{ display: "grid", gridTemplateColumns: "repeat(16, minmax(0, 1fr))", gap: "1.54cqw" }}
            role="list"
            aria-label="The National Parks, stamped and not"
          >
            {!loaded && Array.from({ length: 64 }, (_, i) => (
              <span
                key={i}
                aria-hidden
                className="animate-pulse"
                style={{ width: "100%", aspectRatio: "1", borderRadius: "50%", boxSizing: "border-box", border: "1.5px solid color-mix(in srgb, var(--ink) 17%, transparent)" }}
              />
            ))}
            {loaded && nps.map(p => {
              const v = visited.has(p.park_code);
              const b = !v && bucket.has(p.park_code);
              return (
                <button
                  key={p.park_code}
                  type="button"
                  role="listitem"
                  onClick={() => setOpenCode(p.park_code)}
                  title={`${shortPark(p.name)}${v ? ", stamped" : b ? ", on your bucket list" : ""}`}
                  aria-label={`${shortPark(p.name)}${v ? ", stamped" : b ? ", on your bucket list" : ""}`}
                  className="pq-sixty-dot"
                  style={{
                    width: "100%", aspectRatio: "1", borderRadius: "50%", display: "block", boxSizing: "border-box",
                    padding: 0, cursor: "pointer",
                    background: v ? "var(--visited)" : "transparent",
                    border: v ? "none" : b ? "2px solid var(--bucket)" : "1.5px solid color-mix(in srgb, var(--ink) 17%, transparent)",
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
      <style>{`.pq-sixty-dot { transition: transform 120ms } .pq-sixty-dot:hover { transform: scale(1.2) }`}</style>
      <div style={{
        borderTop: "0.5px solid var(--hairline)", padding: "12px 0 14px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
      }}>
        {/* No "+ 0" (as in the app). */}
        <span style={{ fontSize: 14, color: "var(--ink-soft)" }}>
          {loaded && areasLogged > 0 ? `+ ${areasLogged} Park ${areasLogged === 1 ? "Area" : "Areas"} logged` : ""}
        </span>
        <Popover>
          <PopoverTrigger asChild>
            <button style={{ background: "none", border: 0, cursor: "pointer", fontSize: 14, fontWeight: 700, color: "var(--ink)", fontFamily: "inherit" }}>
              What counts?
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 rounded-[14px] border-[var(--hairline)] text-[14px] leading-[20px]">
            <div style={{ fontWeight: 800, marginBottom: 6 }}>What counts toward the 64?</div>
            Only the 64 designated National Parks count. Monuments, historic sites, seashores and other NPS units are Park Areas. They still go in your passport and earn badges.
          </PopoverContent>
        </Popover>
      </div>
      <StampLightbox
        stamp={openPark ? {
          park_code: openPark.park_code, name: openPark.name, states: openPark.states,
          colorIdx: colorIdx.get(openPark.park_code) ?? 0, stamp_glyph: openPark.stamp_glyph,
        } : null}
        visits={openPark
          ? visits.filter(v => v.park_code === openPark.park_code && !v.is_bucket_list && v.visited_date && v.id != null)
            .map(v => ({ ...v, id: v.id! }))
          : []}
        bucketListed={!!openPark && bucket.has(openPark.park_code)}
        onClose={() => setOpenCode(null)}
        onLogVisit={(code) => { setOpenCode(null); openLogVisit(code); }}
      />
    </div>
  );
}
