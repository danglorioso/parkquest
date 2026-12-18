"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { ArrowLeft } from "lucide-react";
import type { CollectionDetail } from "@parkquest/types";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { PublicNav } from "@/components/public/PublicNav";
import { PublicFooter } from "@/components/public/PublicFooter";
import { LineIcon } from "@/components/LineIcon";
import { ParkCard, CardSkeleton } from "@/components/ParkCard";

// A collection page (v2.1 redesign, session 33; design doc: Discover →
// Collection page), at /collections/{slug}: the app's share button already
// sends this link (collectionUrl()), so it's public. Styled like an App Store
// featured story: a full-width banner that fades into the page (the
// collection's photo, or mountains tinted with its colors), a "Collection"
// label with its icon, the name and description, the progress card to the
// right of the title (signed in), All · To go · Stamped, then the park cards.

interface Visit { park_code: string; is_bucket_list: boolean; visited_date: string | null }
type Filter = "all" | "togo" | "stamped";

function statusOf(code: string, visits: Visit[]): "visited" | "bucketList" | "notVisited" {
  const pv = visits.filter(v => v.park_code === code);
  if (pv.some(v => !v.is_bucket_list && v.visited_date)) return "visited";
  if (pv.some(v => v.is_bucket_list)) return "bucketList";
  return "notVisited";
}

/** Layered ridgelines in the collection's colors, until it has a photo. */
function PlaceholderBanner({ from, to }: { from: string; to: string }) {
  return (
    <svg viewBox="0 0 1200 360" preserveAspectRatio="xMidYMax slice" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} aria-hidden>
      <defs>
        <linearGradient id="pq-col-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
      </defs>
      <rect width="1200" height="360" fill="url(#pq-col-sky)" />
      <path d="M0 250 L180 150 L320 230 L470 120 L640 240 L820 140 L980 230 L1200 160 L1200 360 L0 360Z" fill="#000" opacity="0.16" />
      <path d="M0 300 L150 220 L300 290 L460 200 L620 290 L790 210 L960 290 L1100 240 L1200 270 L1200 360 L0 360Z" fill="#000" opacity="0.24" />
    </svg>
  );
}

function CollectionPage() {
  const { slug } = useParams<{ slug: string }>();
  const { isLoaded, isSignedIn } = useUser();
  const [collection, setCollection] = useState<CollectionDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  // Descriptions for the cards (collection parks come without them).
  const [about, setAbout] = useState<Map<string, string | null>>(new Map());

  useEffect(() => {
    fetch(`/api/collections/${encodeURIComponent(slug)}`)
      .then(r => { if (r.status === 404) setMissing(true); return r.ok ? r.json() : null; })
      .then((d: { collection?: CollectionDetail } | null) => { if (d?.collection) setCollection(d.collection); })
      .catch(() => setMissing(true));
  }, [slug]);
  useEffect(() => {
    fetch("/api/parks")
      .then(r => (r.ok ? r.json() : []))
      .then((ps: { park_code: string; description: string | null }[]) => setAbout(new Map(ps.map(p => [p.park_code, p.description]))))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!isSignedIn) return;
    fetch("/api/visits").then(r => (r.ok ? r.json() : [])).then(setVisits).catch(() => {});
  }, [isSignedIn]);

  const parks = useMemo(() => collection?.parks ?? [], [collection]);
  const stamped = parks.filter(p => statusOf(p.park_code, visits) === "visited").length;
  const shown = parks.filter(p => {
    if (filter === "all") return true;
    const v = statusOf(p.park_code, visits) === "visited";
    return filter === "stamped" ? v : !v;
  });

  const body = missing ? (
    <div style={{ padding: "120px 24px", textAlign: "center" }}>
      <div style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)" }}>That collection isn&apos;t here</div>
      <Link href="/parks" style={{ display: "inline-block", marginTop: 12, fontSize: 15, fontWeight: 700, color: "var(--primary)" }}>Explore parks</Link>
    </div>
  ) : (
    <>
      {/* Banner: the photo, or tinted mountains; fades into the page. */}
      <div style={{ position: "relative", height: 300, overflow: "hidden", background: "var(--surface-alt)" }}>
        {collection && (collection.banner_image
          ? <img src={collection.banner_image} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
          : <PlaceholderBanner from={collection.color_start} to={collection.color_end} />)}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, transparent 45%, var(--bg))" }} />
        {isSignedIn && (
          <Link href="/parks" aria-label="Back to Explore" style={{
            position: "absolute", top: 20, left: 24, width: 40, height: 40, borderRadius: 20,
            display: "flex", alignItems: "center", justifyContent: "center", color: "#FFFBF1",
            background: "rgba(0,0,0,0.28)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
          }}>
            <ArrowLeft size={19} strokeWidth={2.2} />
          </Link>
        )}
      </div>

      <div style={{ maxWidth: 1100, margin: "-70px auto 0", padding: "0 32px 48px", position: "relative" }}>
        <div style={{ display: "flex", gap: 28, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 26 }}>
          <div style={{ flex: "1 1 420px", minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 15, fontWeight: 600, color: "var(--ink-mute)" }}>
              {collection && <LineIcon name={collection.icon} size={18} />} Collection
            </div>
            <h1 style={{ fontSize: 44, fontWeight: 800, letterSpacing: -1.2, lineHeight: 1.08, color: "var(--ink)", margin: "6px 0 10px" }}>
              {collection?.name ?? " "}
            </h1>
            <p style={{ fontSize: 17, lineHeight: 1.5, color: "var(--ink-soft)", margin: 0, maxWidth: 640 }}>{collection?.description}</p>
          </div>
          {isSignedIn && collection && parks.length > 0 && (
            <div style={{
              flex: "0 0 280px", background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, padding: "16px 18px",
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: "var(--ink)" }}>{stamped} of {parks.length} stamped</span>
                {parks.length - stamped > 0 && <span style={{ fontSize: 14, fontWeight: 700, color: "var(--accent)" }}>{parks.length - stamped} to go</span>}
              </div>
              <div style={{ height: 6, borderRadius: 3, background: "var(--surface-alt)", marginTop: 12, overflow: "hidden" }}>
                <div style={{ width: `${(stamped / parks.length) * 100}%`, height: "100%", background: "var(--visited)", borderRadius: 3 }} />
              </div>
            </div>
          )}
        </div>

        {isSignedIn && parks.length > 0 && (
          <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
            {([["all", "All"], ["togo", "To go"], ["stamped", "Stamped"]] as [Filter, string][]).map(([key, label]) => {
              const on = filter === key;
              return (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  aria-pressed={on}
                  style={{
                    height: 34, padding: "0 15px", borderRadius: 17, cursor: "pointer", fontFamily: "inherit",
                    fontSize: 14, fontWeight: 600, border: `0.5px solid ${on ? "var(--primary)" : "var(--hairline)"}`,
                    background: on ? "var(--primary)" : "var(--surface)", color: on ? "#FFFBF1" : "var(--ink-soft)",
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 14 }}>
          {!collection
            ? Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} index={i} />)
            : shown.map(p => (
              <ParkCard
                key={p.park_code}
                park={{ ...p, description: about.get(p.park_code) ?? null }}
                status={statusOf(p.park_code, visits)}
                showStatus={!!isSignedIn}
              />
            ))}
        </div>
        {collection && shown.length === 0 && (
          <div style={{ padding: "40px 0", textAlign: "center", fontSize: 15, color: "var(--ink-mute)" }}>
            {filter === "stamped" ? "None stamped yet." : "You've stamped them all."}
          </div>
        )}
      </div>
    </>
  );

  if (!isLoaded) return <div style={{ minHeight: "100vh", background: "var(--bg)" }} />;
  if (!isSignedIn) {
    return (
      <div style={{ minHeight: "100vh", background: "var(--bg)" }}>
        <PublicNav redirectTo={`/collections/${slug}`} />
        {body}
        <PublicFooter />
      </div>
    );
  }
  return <DesktopShell>{body}</DesktopShell>;
}

export default CollectionPage;
