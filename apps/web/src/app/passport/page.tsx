"use client";

import { useUser } from "@clerk/nextjs";
import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { CustomStampGlyph, DatePrecision } from "@parkquest/types";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { ParkStamp } from "@/components/desktop/ParkStamp";
import { PassportWatermark } from "@/components/desktop/PassportWatermark";
import { LogVisitModal, type VisitDraft } from "@/components/LogVisitModal";
import { PassportCard, passportMicroprint, passportMrz } from "@/components/passport/PassportCard";
import { StampLightbox, fmtVisitDates, type LightboxStamp } from "@/components/passport/StampLightbox";
import { BadgeLightbox } from "@/components/badges/BadgeLightbox";
import { NextUp, type WebBadge } from "@/components/badges/BadgeGrid";

// Your passport on the web (v3 redesign, session 35; design doc: Web →
// Passport page). Titled "Your passport", with no eyebrow over it (Dan,
// Dec 11: "Your passport" over "You" said it twice); the landscape passport card
// (the app's, components/passport/PassportCard.tsx) with, beside it, only the
// stats the card doesn't show (This year, Bucket list, Journal entries,
// Photos) and the Next up badge. Below, the National Park stamps on paper
// pages, each opening the stamp lightbox. The old scrolling codes, US route
// map and Lantern UV mode are gone.

const PAPER = "#FAF3E0";
const GOLD = "#C9A94A";
const P_INK = "#3A2E1C";
const P_MUTE = "rgba(58,46,28,0.55)";
const CELL_W = 140;
const STAMP_D = 88;
const PER_PAGE = 12;

interface ProfileInfo { username: string; display_name: string | null; avatar_url: string | null }
interface Park { park_code: string; name: string; states: string; is_national_park?: boolean; stamp_glyph?: CustomStampGlyph | null }
interface Visit {
  id: number;
  park_code: string;
  is_bucket_list: boolean;
  visited_date: string | null;
  end_date?: string | null;
  visited_date_precision?: DatePrecision;
  rating?: number | null;
  highlight?: string | null;
  notes?: string | null;
  photos?: string[] | null;
}
interface StampItem extends LightboxStamp { visited: boolean; visited_date: string | null; precision?: DatePrecision }

const shortName = (n: string) => n.replace(/ National Park.*$/, "");

function StampCell({ item, onPress }: { item: StampItem; onPress: () => void }) {
  return (
    <button
      onClick={onPress}
      className="pq-stamp-cell"
      style={{ width: CELL_W, background: "transparent", border: "none", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", padding: "14px 0", fontFamily: "inherit" }}
    >
      {item.visited ? (
        <ParkStamp parkCode={item.park_code} name={item.name} states={item.states} colorIdx={item.colorIdx} size={STAMP_D} customGlyph={item.stamp_glyph} />
      ) : (
        <span style={{ width: STAMP_D, height: STAMP_D, borderRadius: STAMP_D / 2, border: `1.5px dashed ${P_INK}`, opacity: 0.22, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, color: P_INK }}>+</span>
      )}
      <span style={{ fontSize: 13, fontWeight: 600, color: P_INK, textAlign: "center", marginTop: 8, lineHeight: 1.3, maxWidth: CELL_W - 8, opacity: item.visited ? 1 : 0.4 }}>
        {shortName(item.name)}
      </span>
      {item.visited && item.visited_date && (
        <span style={{ fontSize: 12, color: P_MUTE, textAlign: "center", marginTop: 2 }}>{fmtVisitDates(item.visited_date, null, item.precision)}</span>
      )}
    </button>
  );
}

function RailStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 16, padding: "14px 16px" }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-mute)" }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: -0.6, color: "var(--ink)", marginTop: 2 }}>{value}</div>
    </div>
  );
}

export default function PassportPage() {
  const { user } = useUser();
  const [profile, setProfile] = useState<ProfileInfo | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [allParks, setAllParks] = useState<Park[]>([]);
  const [badges, setBadges] = useState<WebBadge[]>([]);
  const [loading, setLoading] = useState(true);
  const [openStamp, setOpenStamp] = useState<StampItem | null>(null);
  const [openBadge, setOpenBadge] = useState<WebBadge | null>(null);
  const [logDraft, setLogDraft] = useState<Partial<VisitDraft> | null>(null);

  const fetchAll = () => {
    Promise.allSettled([
      fetch("/api/profile").then(r => (r.ok ? r.json() : null)),
      fetch("/api/visits").then(r => (r.ok ? r.json() : [])),
      fetch("/api/parks").then(r => (r.ok ? r.json() : [])),
      fetch("/api/badges").then(r => (r.ok ? r.json() : { badges: [] })),
    ]).then(([p, v, pk, b]) => {
      if (p.status === "fulfilled" && p.value) setProfile(p.value);
      if (v.status === "fulfilled") setVisits(v.value ?? []);
      if (pk.status === "fulfilled") setAllParks(pk.value ?? []);
      if (b.status === "fulfilled") setBadges(b.value?.badges ?? []);
      setLoading(false);
    });
  };
  useEffect(() => { fetchAll(); }, []);

  const logged = useMemo(() => visits.filter(v => !v.is_bucket_list && v.visited_date), [visits]);
  const nationalParks = useMemo(() => allParks.filter(p => p.is_national_park), [allParks]);

  // National Parks: stamped first (oldest first, as in a passport), then the rest.
  const stamps = useMemo((): StampItem[] => {
    const first = new Map<string, Visit>();
    [...logged].sort((a, b) => (a.visited_date ?? "").localeCompare(b.visited_date ?? ""))
      .forEach(v => { if (!first.has(v.park_code)) first.set(v.park_code, v); });
    const items = nationalParks.map((p, idx): StampItem => {
      const v = first.get(p.park_code);
      return {
        park_code: p.park_code, name: p.name, states: p.states, colorIdx: idx, stamp_glyph: p.stamp_glyph,
        visited: !!v, visited_date: v?.visited_date ?? null, precision: v?.visited_date_precision,
      };
    });
    return [...items.filter(s => s.visited).sort((a, b) => (a.visited_date ?? "").localeCompare(b.visited_date ?? "")), ...items.filter(s => !s.visited)];
  }, [nationalParks, logged]);

  const stamped = stamps.filter(s => s.visited).length;
  const areas = new Set(logged.map(v => v.park_code)).size;
  const earnedBadges = badges.filter(b => b.earned).length;
  const thisYear = new Date().getFullYear();
  const tripsThisYear = logged.filter(v => new Date(v.visited_date!).getUTCFullYear() === thisYear).length;
  const bucket = new Set(visits.filter(v => v.is_bucket_list).map(v => v.park_code)).size;
  const photos = logged.reduce((n, v) => n + (v.photos?.length ?? 0), 0);

  const name = profile?.display_name ?? profile?.username ?? user?.fullName ?? null;
  const username = profile?.username ?? user?.username ?? null;
  const avatarUrl = profile?.avatar_url || user?.imageUrl || null;

  // The band and MRZ lines (the app's), from the first stamp and the account.
  const joinedAt = user?.createdAt ? new Date(user.createdAt).toISOString() : null;
  const microprint = useMemo(() => {
    const firstVisit = [...logged].sort((a, b) => (a.visited_date ?? "").localeCompare(b.visited_date ?? ""))[0];
    return passportMicroprint({
      name: name || username || "Explorer",
      firstVisit: firstVisit ? {
        date: firstVisit.visited_date!,
        parkName: allParks.find(p => p.park_code === firstVisit.park_code)?.name ?? firstVisit.park_code,
      } : null,
      joinedAt,
      stamped,
      total: nationalParks.length,
    });
  }, [logged, allParks, name, username, joinedAt, stamped, nationalParks.length]);
  const [mrzLine1, mrzLine2] = useMemo(
    () => passportMrz({ name, userId: user?.id, joinedAt, username, stamped }),
    [name, user?.id, joinedAt, username, stamped],
  );

  const openVisits = openStamp ? logged.filter(v => v.park_code === openStamp.park_code) : [];

  return (
    <DesktopShell>
      <div style={{ padding: "28px 32px 48px", maxWidth: 1120 }}>
        <h1 style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.9, color: "var(--ink)", margin: "0 0 20px" }}>Your passport</h1>

        <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 520px", maxWidth: 680, minWidth: 0 }}>
            {loading ? (
              <div style={{ height: 360, borderRadius: 24, background: "#2F4430", opacity: 0.85 }} />
            ) : (
              // The card opens Your stats, as tapping it does in the app.
              <Link href="/stats" aria-label="Your stats" title="See your stats" style={{ display: "block", textDecoration: "none" }}>
              <PassportCard
                avatarUrl={avatarUrl}
                name={name}
                username={username}
                microprint={microprint}
                stats={[
                  { label: "National Parks", value: String(stamped), of: String(nationalParks.length || 64) },
                  { label: "Park Areas", value: String(areas) },
                  { label: "Badges", value: String(earnedBadges) },
                ]}
                ticksFilled={stamped}
                mrzLine1={mrzLine1}
                mrzLine2={mrzLine2}
              />
              {/* The app's "See your stats" caption under the card: a labeled
                  rule, so it's clear the card opens your stats. */}
              <span className="pq-card-hint" style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
                <span style={{ flex: 1, height: 0.5, background: "var(--hairline)" }} />
                <span style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 14, fontWeight: 700, color: "var(--ink-mute)", transition: "color 120ms" }}>
                  See your stats <ChevronRight size={15} strokeWidth={2.4} />
                </span>
                <span style={{ flex: 1, height: 0.5, background: "var(--hairline)" }} />
              </span>
              <style>{`a:hover > .pq-card-hint > span:nth-child(2) { color: var(--primary) !important; }`}</style>
              </Link>
            )}
          </div>
          {/* Only what the card doesn't show. */}
          <div style={{ flex: "0 1 300px", minWidth: 260, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <RailStat label="This year" value={tripsThisYear} />
              <RailStat label="Bucket list" value={bucket} />
              <RailStat label="Journal entries" value={logged.length} />
              <RailStat label="Photos" value={photos} />
            </div>
            <Link href="/stats" className="pq-lift" style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 16, padding: "13px 16px", textDecoration: "none", fontSize: 15, fontWeight: 700, color: "var(--primary)" }}>
              <span style={{ flex: 1 }}>Your stats</span>
              <ChevronRight size={17} strokeWidth={2.2} />
            </Link>
            <NextUp badges={badges} onOpen={setOpenBadge} compact />
          </div>
        </div>

        <h2 style={{ fontSize: 21, fontWeight: 800, letterSpacing: -0.5, color: "var(--ink)", margin: "34px 0 12px" }}>Stamps</h2>
        <div style={{ position: "relative", borderRadius: 20, overflow: "hidden", background: PAPER, border: "0.5px solid var(--hairline)", boxShadow: "0 8px 22px rgba(58,42,18,0.10)", padding: "18px 20px 24px" }}>
          <PassportWatermark />
          <div style={{ position: "relative", display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${CELL_W}px, 1fr))`, justifyItems: "center" }}>
            {loading
              ? Array.from({ length: 10 }).map((_, i) => (
                <div key={i} style={{ width: CELL_W, display: "flex", flexDirection: "column", alignItems: "center", padding: "14px 0" }}>
                  <div style={{ width: STAMP_D, height: STAMP_D, borderRadius: STAMP_D / 2, background: "rgba(58,46,28,0.08)" }} />
                </div>
              ))
              : stamps.map((item, i) => (
                <Fragment key={item.park_code}>
                  {i > 0 && i % PER_PAGE === 0 && (
                    <div style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 10, padding: "10px 0", width: "100%" }}>
                      <div style={{ flex: 1, height: 0.5, background: `${GOLD}88` }} />
                      <div style={{ fontSize: 11, fontWeight: 700, color: "#A87E2C", letterSpacing: 2 }}>· {Math.floor(i / PER_PAGE) + 1} ·</div>
                      <div style={{ flex: 1, height: 0.5, background: `${GOLD}88` }} />
                    </div>
                  )}
                  <StampCell item={item} onPress={() => setOpenStamp(item)} />
                </Fragment>
              ))}
          </div>
        </div>
      </div>
      <style>{`.pq-lift { transition: transform 160ms, box-shadow 160ms } .pq-lift:hover { transform: translateY(-2px); box-shadow: 0 8px 24px rgba(0,0,0,0.1) }
        .pq-stamp-cell > :first-child { transition: transform 160ms } .pq-stamp-cell:hover > :first-child { transform: scale(1.05) rotate(-3deg) }`}</style>

      <StampLightbox
        stamp={openStamp}
        visits={openVisits}
        bucketListed={!!openStamp && visits.some(v => v.is_bucket_list && v.park_code === openStamp.park_code)}
        onClose={() => setOpenStamp(null)}
        onLogVisit={(code) => { setOpenStamp(null); setLogDraft({ parkCode: code }); }}
      />
      <BadgeLightbox badge={openBadge} onClose={() => setOpenBadge(null)} />
      <LogVisitModal
        open={!!logDraft}
        onClose={() => setLogDraft(null)}
        onPosted={fetchAll}
        initialDraft={logDraft ?? undefined}
      />
    </DesktopShell>
  );
}

