"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from "react";
import Link from "next/link";
import { ChevronLeft, Flag, Gem, Navigation, Sun, Trophy, Users } from "lucide-react";
import { MOST_VISITED, type RankMetric, type StatRank, type StatsRanks } from "@parkquest/types";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { fullStateName } from "@/lib/stateNames";
import { NATIONAL_PARK_COUNT_FALLBACK } from "@/lib/useNationalParkCount";

// Your stats on the web (v3 redesign), the app's Your stats screen
// (apps/mobile/app/(tabs)/profile/stats.tsx): totals, a few facts as tiles,
// parks by year (scrolls back to your first year) and by month, how you rank
// on ParkQuest as tiles, highlights and regions. Worked out here from your
// visits and the park list; ranks come from /api/stats/ranks, which never
// says how many explorers there are. Opened from the passport card.

interface Park { park_code: string; name: string; states: string | null; latitude: string | null; longitude: string | null; is_national_park?: boolean }
interface Visit { park_code: string; is_bucket_list: boolean; visited_date: string | null; end_date?: string | null; rating?: number | null }

const MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const BAR_MAX = 72;

const REGIONS: Record<string, string> = {
  AK: "Alaska", HI: "Hawaii & Pacific", AS: "Hawaii & Pacific", GU: "Hawaii & Pacific", MP: "Hawaii & Pacific",
  WA: "Pacific Northwest", OR: "Pacific Northwest", ID: "Pacific Northwest",
  CA: "California & Nevada", NV: "California & Nevada",
  AZ: "Southwest", NM: "Southwest", UT: "Southwest", TX: "Southwest", OK: "Southwest",
  CO: "Rockies", WY: "Rockies", MT: "Rockies",
  ND: "Great Plains", SD: "Great Plains", NE: "Great Plains", KS: "Great Plains",
  MN: "Midwest", WI: "Midwest", MI: "Midwest", IA: "Midwest", IL: "Midwest", IN: "Midwest", OH: "Midwest", MO: "Midwest",
  AR: "South", LA: "South", MS: "South", AL: "South", TN: "South", KY: "South", GA: "South", FL: "South",
  SC: "South", NC: "South", VA: "South", WV: "South",
  ME: "Northeast", NH: "Northeast", VT: "Northeast", MA: "Northeast", RI: "Northeast", CT: "Northeast",
  NY: "Northeast", NJ: "Northeast", PA: "Northeast", DE: "Northeast", MD: "Northeast", DC: "Northeast",
  VI: "Caribbean", PR: "Caribbean",
};

const RANK_LABELS: Record<RankMetric, string> = {
  parks: "National Parks", areas: "Park Areas", states: "States",
  visits: "Visits", days: "Days in parks", badges: "Badges",
};
const ORDINALS = ["", "1st", "2nd", "3rd"];

/** "Tied for 2nd", "Top 10%", or null when it isn't worth showing. */
function rankText(r: StatRank) {
  if (r.place) return `${r.tied ? "Tied for " : ""}${ORDINALS[r.place]}`;
  if (r.topPercent) return `Top ${r.topPercent}%`;
  return null;
}

const SEASONS = ["Winter", "Winter", "Spring", "Spring", "Spring", "Summer", "Summer", "Summer", "Fall", "Fall", "Fall", "Winter"];

type Icon = ComponentType<{ size?: number; strokeWidth?: number; color?: string }>;
/** A number with a few words under it, e.g. "34" / "days in the parks". */
type Fact = { key: string; icon: Icon; value: string; label: string };

function miles(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 3958.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Inclusive number of days a visit spans; 1 when there is no end date. */
function dayCount(start: string | null, end?: string | null) {
  if (!start) return 0;
  if (!end) return 1;
  return Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1;
}

const fmtDate = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
};

// "Zion National Park" → "Zion", "… National Historical Park" → "…", etc.
const shortPark = (name: string) => name.replace(
  /\s+National(\s+and\s+State)?\s+(Parks?|Historical Parks?|Historic Sites?|Monument|Preserve|Recreation Area|Seashore|Lakeshore|Memorial|Battlefield|River|Parkway)(\s+(&|and)\s+Preserve)?$/i, "");

const card: React.CSSProperties = {
  borderRadius: 18, background: "var(--surface)", border: "0.5px solid var(--hairline)",
  padding: 16, display: "flex", flexDirection: "column", gap: 10, minWidth: 0,
};
const tile: React.CSSProperties = {
  borderRadius: 16, background: "var(--surface)", border: "0.5px solid var(--hairline)", padding: "14px 16px", minWidth: 0,
};
const cardTitle: React.CSSProperties = { fontSize: 17, fontWeight: 800, color: "var(--ink)", margin: 0 };

export default function StatsPage() {
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [parks, setParks] = useState<Park[] | null>(null);
  const [ranks, setRanks] = useState<StatsRanks | null>(null);

  useEffect(() => {
    // Ranks load on their own; the page doesn't wait for them.
    fetch("/api/stats/ranks").then(r => (r.ok ? r.json() : null)).then(setRanks).catch(() => {});
    Promise.all([
      fetch("/api/visits").then(r => (r.ok ? r.json() : [])).catch(() => []),
      fetch("/api/parks").then(r => (r.ok ? r.json() : [])).catch(() => []),
    ]).then(([v, p]) => { setVisits(Array.isArray(v) ? v : []); setParks(Array.isArray(p) ? p : []); });
  }, []);

  const stats = useMemo(() => {
    if (!visits || !parks) return null;
    const byCode = new Map(parks.map(p => [p.park_code, p]));
    const dated = visits.filter(v => !v.is_bucket_list && v.visited_date)
      .sort((a, b) => (a.visited_date ?? "").localeCompare(b.visited_date ?? ""));
    const parkCodes = new Set(dated.map(v => v.park_code));
    const npCodes = [...parkCodes].filter(c => byCode.get(c)?.is_national_park);
    const states = new Set<string>();
    parkCodes.forEach(c => (byCode.get(c)?.states ?? "").split(",").map(s => s.trim()).filter(Boolean).forEach(s => states.add(s)));

    // By year, every year from your first to now (the chart scrolls).
    const years = new Map<number, number>();
    const months = new Array(12).fill(0);
    dated.forEach(v => {
      const d = new Date(v.visited_date!);
      years.set(d.getUTCFullYear(), (years.get(d.getUTCFullYear()) ?? 0) + 1);
      months[d.getUTCMonth()]++;
    });
    const yearList: { year: number; n: number }[] = [];
    if (dated.length) {
      const first = new Date(dated[0].visited_date!).getUTCFullYear();
      const last = Math.max(new Date().getFullYear(), new Date(dated[dated.length - 1].visited_date!).getUTCFullYear());
      for (let y = first; y <= last; y++) yearList.push({ year: y, n: years.get(y) ?? 0 });
    }
    const busiestMonth = months.some(n => n > 0) ? months.indexOf(Math.max(...months)) : -1;
    const seasonCounts: Record<string, number> = {};
    months.forEach((n, i) => { seasonCounts[SEASONS[i]] = (seasonCounts[SEASONS[i]] ?? 0) + n; });
    const favSeason = Object.entries(seasonCounts).sort((a, b) => b[1] - a[1])[0];

    // Highlights.
    const perPark = new Map<string, number>();
    dated.forEach(v => perPark.set(v.park_code, (perPark.get(v.park_code) ?? 0) + 1));
    const most = [...perPark.entries()].sort((a, b) => b[1] - a[1])[0];
    const longest = dated.map(v => ({ v, days: dayCount(v.visited_date, v.end_date) })).sort((a, b) => b.days - a.days)[0];
    const rated = dated.filter(v => v.rating);
    const avgRating = rated.length ? rated.reduce((s, v) => s + (v.rating ?? 0), 0) / rated.length : null;
    const nameOf = (code: string) => shortPark(byCode.get(code)?.name ?? code);

    // Regions.
    const regions = new Map<string, number>();
    parkCodes.forEach(c => {
      const st = (byCode.get(c)?.states ?? "").split(",")[0]?.trim();
      const r = REGIONS[st] ?? "Elsewhere";
      regions.set(r, (regions.get(r) ?? 0) + 1);
    });

    // Fun facts.
    const located = [...parkCodes].map(c => byCode.get(c)).filter((p): p is Park => !!p && !!p.latitude && !!p.longitude)
      .map(p => ({ code: p.park_code, lat: parseFloat(p.latitude!), lng: parseFloat(p.longitude!) }));
    let span: { miles: number; a: string; b: string } | null = null;
    for (let i = 0; i < located.length; i++) {
      for (let j = i + 1; j < located.length; j++) {
        const m = miles(located[i], located[j]);
        if (!span || m > span.miles) span = { miles: m, a: located[i].code, b: located[j].code };
      }
    }
    const topTen = MOST_VISITED.filter(c => parkCodes.has(c)).length;
    const totalDays = dated.reduce((s, v) => s + dayCount(v.visited_date, v.end_date), 0);
    const totalNP = parks.filter(p => p.is_national_park).length || NATIONAL_PARK_COUNT_FALLBACK;

    const facts: Fact[] = [];
    if (span && span.miles > 50) facts.push({ key: "span", icon: Navigation, value: Math.round(span.miles).toLocaleString(), label: `miles from ${nameOf(span.a)} to ${nameOf(span.b)}` });
    if (topTen > 0) facts.push({ key: "busiest", icon: Users, value: `${topTen} of 10`, label: "busiest National Parks" });
    if (totalDays > 1) facts.push({ key: "days", icon: Sun, value: `${totalDays}`, label: "days in the parks" });
    if (npCodes.length) facts.push({ key: "progress", icon: Flag, value: `${Math.round((npCodes.length / totalNP) * 100)}%`, label: `of the way to all ${totalNP}` });

    return {
      totals: [
        { label: "Parks", value: `${npCodes.length}`, of: `/${totalNP}` },
        { label: "Areas", value: `${parkCodes.size}` },
        { label: "States", value: `${states.size}` },
        { label: "Visits", value: `${dated.length}` },
      ],
      yearList, months, busiestMonth, favSeason: favSeason && favSeason[1] > 0 ? favSeason[0] : null,
      highlights: [
        ...(dated[0] ? [{ label: "First stamp", value: `${nameOf(dated[0].park_code)}, ${fmtDate(dated[0].visited_date)}` }] : []),
        ...(dated.length > 1 ? [{ label: "Latest", value: `${nameOf(dated[dated.length - 1].park_code)}, ${fmtDate(dated[dated.length - 1].visited_date)}` }] : []),
        ...(most && most[1] > 1 ? [{ label: "Most visited", value: `${nameOf(most[0])}, ${most[1]} times` }] : []),
        ...(longest && longest.days > 1 ? [{ label: "Longest trip", value: `${longest.days} days in ${nameOf(longest.v.park_code)}` }] : []),
        ...(avgRating ? [{ label: "Average rating", value: `${avgRating.toFixed(1)} of 5` }] : []),
        ...(states.size ? [{ label: "States", value: [...states].map(s => fullStateName(s)).sort().slice(0, 6).join(", ") + (states.size > 6 ? ` and ${states.size - 6} more` : "") }] : []),
      ],
      regions: [...regions.entries()].sort((a, b) => b[1] - a[1]),
      facts,
      empty: dated.length === 0,
    };
  }, [visits, parks]);

  // ── On ParkQuest: ranks, firsts and your rarest stamp ──
  const shownRanks = (ranks?.ranks ?? []).filter(r => rankText(r));
  const rankFacts: { key: string; icon: Icon; title: string; text: string }[] = [];
  if (ranks?.firstsCount) {
    const names = ranks.firsts.map(f => shortPark(f.name));
    const more = ranks.firstsCount - names.length;
    const list = more > 0
      ? `${names.join(", ")} and ${more} more`
      : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
    rankFacts.push({ key: "firsts", icon: Trophy, title: "First on ParkQuest to stamp", text: list });
  }
  if (ranks?.rarest) {
    const { name, explorers } = ranks.rarest;
    rankFacts.push({
      key: "rarest", icon: Gem, title: "Your rarest stamp",
      text: `${shortPark(name)}. ${
        explorers <= 1 ? "Only you have it."
          : explorers === 2 ? "You and one other explorer have it."
          : `Only ${explorers} explorers have it.`}`,
    });
  }
  const showRanks = !!ranks && (shownRanks.length > 0 || rankFacts.length > 0 || ranks.ranks.length > 0);

  const monthMax = stats ? Math.max(1, ...stats.months) : 1;
  const regionMax = stats ? Math.max(1, ...stats.regions.map(r => r[1])) : 1;

  return (
    <DesktopShell>
      <div className="px-4 md:px-8" style={{ paddingTop: 28, paddingBottom: 48, maxWidth: 960 }}>
        <Link href="/passport" style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 15, fontWeight: 600, color: "var(--ink-mute)", textDecoration: "none" }}>
          <ChevronLeft size={17} strokeWidth={2.2} /> Your passport
        </Link>
        <h1 style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.9, color: "var(--ink)", margin: "2px 0 20px" }}>Your stats</h1>

        {!stats ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {[78, 130, 170].map((h, i) => (
              <div key={i} style={{ height: h, borderRadius: 18, background: "var(--surface-alt)" }} />
            ))}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", borderRadius: 18, background: "var(--surface)", border: "0.5px solid var(--hairline)", padding: "14px 2px" }}>
              {stats.totals.map((t, i) => (
                <div key={t.label} style={{ flex: 1, padding: "0 14px", minWidth: 0, borderLeft: i > 0 ? "0.5px solid var(--hairline)" : "none" }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-mute)" }}>{t.label}</div>
                  <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.4, color: "var(--ink)" }}>
                    {t.value}{t.of ? <span style={{ fontSize: 14, fontWeight: 600, color: "var(--ink-mute)" }}>{t.of}</span> : null}
                  </div>
                </div>
              ))}
            </div>

            {stats.empty ? (
              <div style={{ fontSize: 16, color: "var(--ink-mute)", textAlign: "center", padding: "40px 0" }}>
                Log a visit and your stats start here.
              </div>
            ) : (
              <>
                {stats.facts.length > 0 && (
                  <div className="pq-stat-grid">
                    {stats.facts.map(f => (
                      <div key={f.key} style={tile}>
                        <f.icon size={20} strokeWidth={1.8} color="var(--primary)" />
                        <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: -0.5, color: "var(--ink)", marginTop: 6, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.value}</div>
                        <div style={{ fontSize: 14, lineHeight: "18px", color: "var(--ink-soft)", marginTop: 1 }}>{f.label}</div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pq-stat-pair">
                  <div style={card}>
                    <h2 style={cardTitle}>Parks by year</h2>
                    <YearBars years={stats.yearList} />
                  </div>
                  <div style={card}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                      <h2 style={cardTitle}>By month</h2>
                      {stats.busiestMonth >= 0 && (
                        <span style={{ fontSize: 14, fontWeight: 700, color: "var(--primary)" }}>Most in {MONTH_NAMES[stats.busiestMonth]}</span>
                      )}
                    </div>
                    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 5, minHeight: BAR_MAX + 34 }}>
                      {stats.months.map((n, i) => (
                        <div key={i} style={{ flex: 1, maxWidth: 48, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                          <div title={`${MONTH_NAMES[i]}: ${n}`} style={{ width: "100%", borderRadius: 6, height: Math.max(4, (n / monthMax) * BAR_MAX), background: n ? "var(--primary)" : "var(--surface-alt)" }} />
                          <span style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-mute)" }}>{MONTH_LETTERS[i]}</span>
                        </div>
                      ))}
                    </div>
                    {stats.favSeason && <div style={{ fontSize: 14, color: "var(--ink-soft)" }}>Your favorite season is {stats.favSeason.toLowerCase()}.</div>}
                  </div>
                </div>

                {showRanks && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 6 }}>
                    <h2 style={{ fontSize: 20, fontWeight: 800, color: "var(--ink)", margin: "0 2px" }}>On ParkQuest</h2>
                    {shownRanks.length > 0 ? (
                      <div className="pq-stat-grid">
                        {shownRanks.map(r => (
                          <div key={r.metric} style={{ ...tile, textAlign: "center", padding: "18px 10px" }}>
                            <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: -0.6, color: "var(--primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{rankText(r)}</div>
                            <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)", marginTop: 2 }}>{RANK_LABELS[r.metric]}</div>
                            {r.toNext ? <div style={{ fontSize: 13, color: "var(--ink-mute)", marginTop: 3 }}>{r.toNext} more to move up</div> : null}
                          </div>
                        ))}
                      </div>
                    ) : ranks!.ranks.length > 0 ? (
                      <div style={{ fontSize: 14, color: "var(--ink-soft)" }}>Log a few more parks to climb the ranks.</div>
                    ) : null}
                    {rankFacts.map(f => (
                      <div key={f.key} style={{ ...tile, display: "flex", alignItems: "flex-start", gap: 12 }}>
                        <f.icon size={20} strokeWidth={1.8} color="var(--primary)" />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 14, color: "var(--ink-mute)" }}>{f.title}</div>
                          <div style={{ fontSize: 16, lineHeight: "21px", fontWeight: 600, color: "var(--ink)", marginTop: 2 }}>{f.text}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pq-stat-pair">
                  <div style={card}>
                    <h2 style={cardTitle}>Highlights</h2>
                    {stats.highlights.map((h, i) => (
                      <div key={h.label} style={{ display: "flex", gap: 12, padding: "10px 0", borderTop: i > 0 ? "0.5px solid var(--hairline)" : "none" }}>
                        <div style={{ width: 112, flexShrink: 0, fontSize: 15, color: "var(--ink-mute)" }}>{h.label}</div>
                        <div style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>{h.value}</div>
                      </div>
                    ))}
                  </div>
                  {stats.regions.length > 0 && (
                    <div style={card}>
                      <h2 style={cardTitle}>Regions</h2>
                      {stats.regions.map(([name, n]) => (
                        <div key={name} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{ width: 132, flexShrink: 0, fontSize: 15, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</div>
                          <div style={{ flex: 1, height: 8, borderRadius: 4, background: "var(--surface-alt)", overflow: "hidden" }}>
                            <div style={{ height: "100%", borderRadius: 4, width: `${(n / regionMax) * 100}%`, background: "var(--primary)" }} />
                          </div>
                          <div style={{ width: 26, textAlign: "right", fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{n}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
      <style>{`
        /* Tiles: two to a row on a phone, up to four on a wide screen. */
        .pq-stat-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
        .pq-stat-grid > :last-child:nth-child(odd) { grid-column: 1 / -1; }
        @media (min-width: 900px) {
          .pq-stat-grid { grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); }
          .pq-stat-grid > :last-child:nth-child(odd) { grid-column: auto; }
        }
        /* Two cards side by side on a wide screen, stacked on a phone. */
        .pq-stat-pair { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-items: start; }
        @media (min-width: 900px) { .pq-stat-pair { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        .pq-year-scroll { scrollbar-width: thin; }
      `}</style>
    </DesktopShell>
  );
}

// Parks by year: every year from your first, oldest on the left. When they
// don't fit, the chart scrolls sideways and opens on the latest years, with
// the earlier ones a scroll to the left.
function YearBars({ years }: { years: { year: number; n: number }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const max = Math.max(1, ...years.map(y => y.n));
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth;
  }, [years]);
  return (
    <div ref={ref} className="pq-year-scroll" style={{ overflowX: "auto", margin: "0 -16px", padding: "0 16px 4px" }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 5, minWidth: "100%", width: "max-content", minHeight: BAR_MAX + 34 }}>
        {years.map(y => (
          <div key={y.year} style={{ flex: "1 0 30px", maxWidth: 48, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", minHeight: 15 }}>{y.n || ""}</span>
            <div title={`${y.year}: ${y.n}`} style={{ width: "100%", borderRadius: 6, height: Math.max(4, (y.n / max) * BAR_MAX), background: y.n ? "var(--primary)" : "var(--surface-alt)" }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-mute)" }}>{`'${String(y.year).slice(2)}`}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
