"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { MapPin } from "lucide-react";
import { useFormatTemp } from "@/lib/temperature.client";
import { useTaste } from "@/lib/taste.client";
import { monthPart, rankGreatNow, seasonWord, type GreatNow } from "@parkquest/types";
import { activeInterests, cachedInterests, loadInterests, onInterestsChange } from "@/lib/interests.client";
import type { ExplorePark, ExploreVisit } from "@/components/explore/types";
import { fmtDate, npsSized, shortPark } from "@/components/explore/format";
import { parkGradient } from "@/lib/parkGradient";
import { statesLabel } from "@/lib/stateNames";
import { TeamStar } from "@/components/AdminStar";
import { Bone } from "@/components/explore/Bone";
import { QuestRing, nationalParkProgress } from "@/components/QuestRing";
import { NATIONAL_PARK_COUNT_FALLBACK } from "@/lib/useNationalParkCount";

// The web Explore's right rail (v2.1 redesign, session 33; design doc: "the
// right rail keeps seasonal picks, recent trips and friends' plans"; trips
// with dates don't exist yet, so friends' plans wait): Great in {month}
// (ranked like the app, rankGreatNow), Your recent trips, and Trending in the
// community, the app's three Explore sections laid out as a column. Your
// National Parks tops it, as on Feed (Dan, Dec 24: with no trips logged the
// rail was nearly empty).

let greatCache: GreatNow | null = null;

// Each rail section is one card with its title inside (design, Web → Explore).
function RailCard({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section style={card}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, padding: "16px 16px 6px" }}>
        <h2 style={{ fontSize: 17, fontWeight: 800, letterSpacing: -0.4, color: "var(--ink)", margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

const card: React.CSSProperties = {
  background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 20, overflow: "hidden",
};

const railLink: React.CSSProperties = { fontSize: 14, fontWeight: 700, color: "var(--visited)", textDecoration: "none", whiteSpace: "nowrap" };

const rowStyle = (i: number): React.CSSProperties => ({
  display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", textDecoration: "none",
  borderTop: i ? "0.5px solid var(--hairline)" : "none",
});

export function ExploreRail({ parks, visits, loaded = true }: { parks: ExplorePark[]; visits: ExploreVisit[]; loaded?: boolean }) {
  const byCode = useMemo(() => new Map(parks.map(p => [p.park_code, p])), [parks]);
  const progress = useMemo(() => nationalParkProgress(parks, visits, NATIONAL_PARK_COUNT_FALLBACK), [parks, visits]);
  return (
    <div style={{ padding: "28px 20px 28px 0", display: "flex", flexDirection: "column", gap: 16 }}>
      <style>{`.pq-rail-row { transition: background 120ms } .pq-rail-row:hover { background: color-mix(in srgb, var(--primary) 5%, transparent) }`}</style>
      <RailCard title="Your National Parks" right={<Link href="/map" style={railLink}>Map →</Link>}>
        <div style={{ padding: "8px 16px 16px" }}>
          <QuestRing visited={progress.visited} total={progress.total} loading={!loaded} />
        </div>
      </RailCard>
      {loaded ? (
        <>
          <GreatNowRail visits={visits} byCode={byCode} />
          <RecentTrips visits={visits} byCode={byCode} />
          <Trending byCode={byCode} />
        </>
      ) : (
        // Until parks and visits load: two cards of rows, like Great in
        // {month} and Your recent trips.
        <>
          <RailSkeleton rows={4} />
          <RailSkeleton rows={2} />
        </>
      )}
    </div>
  );
}

function RailSkeleton({ rows }: { rows: number }) {
  return (
    <section style={card} aria-busy="true" aria-label="Loading">
      <div style={{ padding: "18px 16px 10px" }}><Bone w={150} h={16} r={6} /></div>
      <div style={{ paddingBottom: 6 }}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} style={rowStyle(i)}>
            <Bone w={46} h={46} r={12} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 7 }}>
              <Bone w="70%" h={13} r={5} />
              <Bone w="45%" h={11} r={5} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function GreatNowRail({ visits, byCode }: { visits: ExploreVisit[]; byCode: Map<string, ExplorePark> }) {
  const taste = useTaste(visits);
  const fmtTemp = useFormatTemp();
  const [data, setData] = useState<GreatNow | null>(greatCache);
  const [interests, setInterests] = useState(() => activeInterests(cachedInterests()));
  useEffect(() => {
    loadInterests().then(s => setInterests(activeInterests(s)));
    return onInterestsChange(() => setInterests(activeInterests(cachedInterests())));
  }, []);
  useEffect(() => {
    if (greatCache) return;
    fetch("/api/parks/great-now")
      .then(r => (r.ok ? (r.json() as Promise<GreatNow>) : null))
      .then(d => { if (d) { greatCache = d; setData(d); } })
      .catch(() => {});
  }, []);
  const picks = useMemo(
    () => (data ? rankGreatNow(data.parks.filter(p => byCode.has(p.park_code)), interests, taste) : []),
    [data, byCode, interests, taste],
  );
  if (picks.length < 2) return null;
  const now = new Date();

  return (
    <RailCard
      title={`Great in ${monthPart(now)} ${now.toLocaleDateString("en-US", { month: "long" })}`}
      right={<span style={{ fontSize: 13.5, color: "var(--ink-mute)" }}>This week</span>}
    >
      <div style={{ paddingBottom: 6 }}>
        {picks.map((g, i) => {
          const park = byCode.get(g.park_code)!;
          const sub = [seasonWord(g.crowd), statesLabel(park.states, 18)].filter(Boolean).join(" · ");
          return (
            <Link
              key={g.park_code}
              href={`/parks/${g.park_code}`}
              className="pq-rail-row"
              style={rowStyle(i)}
            >
              <div style={{ width: 46, height: 46, borderRadius: 12, overflow: "hidden", flexShrink: 0, background: parkGradient(g.park_code) }}>
                {park.image_url && <img src={npsSized(park.image_url, 200)!} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{shortPark(park.name)}</div>
                <div style={{ fontSize: 13, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</div>
              </div>
              <div style={{ fontSize: 14.5, fontWeight: 800, color: "var(--accent)", flexShrink: 0 }}>{fmtTemp(g.high)} / {fmtTemp(g.low)}</div>
            </Link>
          );
        })}
      </div>
    </RailCard>
  );
}

function RecentTrips({ visits, byCode }: { visits: ExploreVisit[]; byCode: Map<string, ExplorePark> }) {
  const recent = useMemo(
    () => visits.filter(v => !v.is_bucket_list && v.visited_date)
      .sort((a, b) => (b.visited_date ?? "").localeCompare(a.visited_date ?? ""))
      .slice(0, 3),
    [visits],
  );
  if (!recent.length) return null;
  return (
    <RailCard title="Your recent trips" right={<Link href="/journal" style={railLink}>Open journal →</Link>}>
      <div style={{ paddingBottom: 6 }}>
        {recent.map((v, i) => {
          const park = byCode.get(v.park_code);
          const src = v.cover_photo ?? v.photos?.[0] ?? npsSized(park?.image_url, 200);
          const n = v.photos?.length ?? 0;
          const line = [fmtDate(v.visited_date, v.visited_date_precision), n ? `${n} ${n === 1 ? "photo" : "photos"}` : null]
            .filter(Boolean).join(" · ");
          return (
            <Link key={v.id ?? i} href="/journal" className="pq-rail-row" style={rowStyle(i)}>
              <div style={{ width: 46, height: 46, borderRadius: 12, overflow: "hidden", flexShrink: 0, background: parkGradient(v.park_code) }}>
                {src && <img src={src} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {park?.name ?? v.park_code}
                </div>
                <div style={{ fontSize: 13, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{line}</div>
              </div>
            </Link>
          );
        })}
      </div>
    </RailCard>
  );
}

interface FeedPost {
  id: number;
  clerk_user_id: string;
  park_code: string | null;
  park_name: string | null;
  caption: string | null;
  visit_highlight?: string | null;
  visit_title?: string | null;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  like_count: number;
  comment_count: number;
  created_at: string | null;
}
const postText = (p: FeedPost) => p.caption?.trim() || p.visit_highlight?.trim() || p.visit_title?.trim() || "";

// The newest posts you can see, most liked and discussed first, older ones
// counting for less (as in the app: no cutoff, the community is still small).
function Trending({ byCode }: { byCode: Map<string, ExplorePark> }) {
  const { user } = useUser();
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  useEffect(() => {
    if (!user) return;
    fetch("/api/feed?limit=50&offset=0")
      .then(r => (r.ok ? (r.json() as Promise<FeedPost[]>) : []))
      .then(all => {
        const score = (p: FeedPost) => {
          const days = p.created_at ? (Date.now() - new Date(p.created_at).getTime()) / 86400000 : 30;
          return (1 + p.like_count * 2 + p.comment_count * 3) / Math.pow(Math.max(0, days) + 2, 0.8);
        };
        setPosts(all.filter(p => p.park_code && postText(p) && p.clerk_user_id !== user.id)
          .sort((a, b) => score(b) - score(a)).slice(0, 3));
      })
      .catch(() => setPosts([]));
  }, [user]);
  if (!posts || posts.length < 2) return null;
  return (
    <RailCard title="Trending in the community" right={<Link href="/feed" style={railLink}>Feed →</Link>}>
      <div style={{ paddingBottom: 6 }}>
        {posts.map((p, i) => {
          const name = p.display_name || p.username || "Explorer";
          const park = p.park_code ? byCode.get(p.park_code) : undefined;
          return (
            <Link key={p.id} href={`/p/${p.id}`} className="pq-rail-row" style={{ display: "block", padding: "12px 16px", textDecoration: "none", borderTop: i ? "0.5px solid var(--hairline)" : "none" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                {p.avatar_url ? (
                  <img src={p.avatar_url} alt="" style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover" }} />
                ) : (
                  <span style={{ width: 28, height: 28, borderRadius: "50%", background: "var(--primary)", color: "#FFFBF1", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800 }}>
                    {name[0]?.toUpperCase()}
                  </span>
                )}
                <span style={{ fontSize: 14.5, fontWeight: 700, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
                <TeamStar username={p.username} size={13} />
              </div>
              <div style={{ fontSize: 14, lineHeight: "19px", color: "var(--ink-soft)", marginTop: 8, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                {postText(p)}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 8, fontSize: 13.5, fontWeight: 700, color: "var(--visited)" }}>
                <MapPin size={13} strokeWidth={2.2} /> {shortPark(park?.name ?? p.park_name ?? "")}
              </div>
            </Link>
          );
        })}
      </div>
    </RailCard>
  );
}
