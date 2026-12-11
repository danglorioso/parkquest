"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { Image as ImageIcon, MapPin } from "lucide-react";
import { monthPart, rankGreatNow, seasonWord, type GreatNow } from "@parkquest/types";
import { activeInterests, cachedInterests, loadInterests, onInterestsChange } from "@/lib/interests.client";
import type { ExplorePark, ExploreVisit } from "@/components/explore/types";
import { fmtDate, npsSized, shortPark } from "@/components/explore/format";
import { parkGradient } from "@/lib/parkGradient";
import { fullStateName } from "@/lib/stateNames";
import { TeamStar } from "@/components/AdminStar";

// The web Explore's right rail (v3 redesign, session 33; design doc: "the
// right rail keeps seasonal picks, recent trips and friends' plans"; trips
// with dates don't exist yet, so friends' plans wait): Great in {month}
// (ranked like the app, rankGreatNow), Your recent trips, and Trending in the
// community, the app's three Explore sections laid out as a column.

let greatCache: GreatNow | null = null;

function RailTitle({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
      <h2 style={{ fontSize: 18, fontWeight: 800, letterSpacing: -0.4, color: "var(--ink)", margin: 0 }}>{title}</h2>
      {right}
    </div>
  );
}

const card: React.CSSProperties = {
  background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, overflow: "hidden",
};

export function ExploreRail({ parks, visits }: { parks: ExplorePark[]; visits: ExploreVisit[] }) {
  const byCode = useMemo(() => new Map(parks.map(p => [p.park_code, p])), [parks]);
  return (
    <div style={{ padding: "28px 22px", display: "flex", flexDirection: "column", gap: 28 }}>
      <GreatNowRail byCode={byCode} />
      <RecentTrips visits={visits} byCode={byCode} />
      <Trending byCode={byCode} />
    </div>
  );
}

function GreatNowRail({ byCode }: { byCode: Map<string, ExplorePark> }) {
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
    () => (data ? rankGreatNow(data.parks.filter(p => byCode.has(p.park_code)), interests) : []),
    [data, byCode, interests],
  );
  if (picks.length < 2) return null;
  const now = new Date();

  return (
    <section>
      <RailTitle
        title={`Great in ${monthPart(now)} ${now.toLocaleDateString("en-US", { month: "long" })}`}
        right={<span style={{ fontSize: 13.5, color: "var(--ink-mute)" }}>This week</span>}
      />
      <div style={card}>
        {picks.map((g, i) => {
          const park = byCode.get(g.park_code)!;
          const sub = [seasonWord(g.crowd), fullStateName(park.states.split(",")[0]?.trim())].filter(Boolean).join(" · ");
          return (
            <Link
              key={g.park_code}
              href={`/parks/${g.park_code}`}
              className="pq-rail-row"
              style={{
                display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", textDecoration: "none",
                borderTop: i ? "0.5px solid var(--hairline)" : "none",
              }}
            >
              <div style={{ width: 46, height: 46, borderRadius: 12, overflow: "hidden", flexShrink: 0, background: parkGradient(g.park_code) }}>
                {park.image_url && <img src={npsSized(park.image_url, 200)!} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{shortPark(park.name)}</div>
                <div style={{ fontSize: 13, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</div>
              </div>
              <div style={{ fontSize: 14.5, fontWeight: 800, color: "var(--accent)", flexShrink: 0 }}>{g.high}° / {g.low}°</div>
            </Link>
          );
        })}
      </div>
      <style>{`.pq-rail-row:hover { background: color-mix(in srgb, var(--primary) 5%, transparent) }`}</style>
    </section>
  );
}

function RecentTrips({ visits, byCode }: { visits: ExploreVisit[]; byCode: Map<string, ExplorePark> }) {
  const recent = useMemo(
    () => visits.filter(v => !v.is_bucket_list && v.visited_date)
      .sort((a, b) => (b.visited_date ?? "").localeCompare(a.visited_date ?? ""))
      .slice(0, 4),
    [visits],
  );
  if (!recent.length) return null;
  return (
    <section>
      <RailTitle
        title="Your recent trips"
        right={<Link href="/journal" style={{ fontSize: 14, fontWeight: 700, color: "var(--visited)", textDecoration: "none" }}>Journal</Link>}
      />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        {recent.map((v, i) => {
          const park = byCode.get(v.park_code);
          const src = v.cover_photo ?? v.photos?.[0] ?? npsSized(park?.image_url, 500);
          const n = v.photos?.length ?? 0;
          return (
            <Link key={v.id ?? i} href="/journal" className="pq-lift" style={{ ...card, display: "block", textDecoration: "none" }}>
              <div style={{ position: "relative", height: 82, background: parkGradient(v.park_code) }}>
                {src && <img src={src} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
                {n > 0 && (
                  <span style={{
                    position: "absolute", left: 8, bottom: 8, display: "flex", alignItems: "center", gap: 3,
                    padding: "2px 7px", borderRadius: 8, background: "rgba(0,0,0,0.45)", color: "#FFFBF1", fontSize: 12, fontWeight: 700,
                  }}>
                    <ImageIcon size={11} strokeWidth={2.2} /> {n}
                  </span>
                )}
              </div>
              <div style={{ padding: "8px 10px 10px" }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {park ? shortPark(park.name) : v.park_code}
                </div>
                <div style={{ fontSize: 12.5, color: "var(--ink-mute)" }}>{fmtDate(v.visited_date, v.visited_date_precision)}</div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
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
    <section>
      <RailTitle
        title="Trending in the community"
        right={<Link href="/feed" style={{ fontSize: 14, fontWeight: 700, color: "var(--visited)", textDecoration: "none" }}>Feed</Link>}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {posts.map(p => {
          const name = p.display_name || p.username || "Explorer";
          const park = p.park_code ? byCode.get(p.park_code) : undefined;
          return (
            <Link key={p.id} href={`/p/${p.id}`} className="pq-lift" style={{ ...card, display: "block", padding: 14, textDecoration: "none" }}>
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
    </section>
  );
}
