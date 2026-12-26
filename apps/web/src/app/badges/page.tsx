"use client";

import { Suspense, useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { useRouter, useSearchParams } from "next/navigation";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { BadgeShareModal } from "@/components/BadgeShareModal";
import { BadgeGrid, NextUp, badgeColumns, type WebBadge } from "@/components/badges/BadgeGrid";
import { BadgeLightbox } from "@/components/badges/BadgeLightbox";

// Badges (v2.1 redesign, session 35; design doc: Web → Badges tab): the app's
// embroidered patches in a 6-column grid, no tier names. "N of M earned",
// the Next up card, then every badge (earned first). A patch opens the
// lightbox; an earned one can be shared from there. ?badgeId= (from a
// badge_earned notification) opens that badge once loaded.

export default function BadgesPage() {
  return (
    <Suspense>
      <BadgesPageContent />
    </Suspense>
  );
}

function BadgesPageContent() {
  const { isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const searchParams = useSearchParams();
  const badgeIdParam = searchParams.get("badgeId");

  const [badges, setBadges] = useState<WebBadge[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<WebBadge | null>(null);
  const [sharing, setSharing] = useState<WebBadge | null>(null);

  useEffect(() => {
    if (isLoaded && !isSignedIn) router.push("/");
  }, [isLoaded, isSignedIn, router]);

  useEffect(() => {
    if (!isSignedIn) return;
    fetch("/api/badges")
      .then(r => (r.ok ? r.json() : { badges: [] }))
      .then(({ badges: data }: { badges: WebBadge[] }) => setBadges(data ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isSignedIn]);

  useEffect(() => {
    if (!badgeIdParam || badges.length === 0) return;
    const match = badges.find(b => b.id === badgeIdParam);
    if (match) setSelected(match);
  }, [badgeIdParam, badges]);

  const earnedCount = badges.filter(b => b.earned).length;

  return (
    <DesktopShell>
      <div style={{ padding: "28px 32px 48px", maxWidth: 1040, margin: "0 auto" }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-mute)" }}>Your passport</div>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 16, marginBottom: 20 }}>
          <h1 style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.9, color: "var(--ink)", margin: "2px 0 0" }}>Badges</h1>
          {!loading && badges.length > 0 && (
            <span style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-soft)" }}>{earnedCount} of {badges.length} earned</span>
          )}
        </div>

        {loading ? (
          <div style={{ display: "grid", gridTemplateColumns: badgeColumns(), gap: "22px 10px" }}>
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                <div style={{ width: 84, height: 84, borderRadius: "50%", background: "var(--surface-alt)" }} />
                <div style={{ width: 70, height: 10, borderRadius: 5, background: "var(--surface-alt)" }} />
              </div>
            ))}
          </div>
        ) : (
          <>
            <div style={{ maxWidth: 520, marginBottom: 28 }}>
              <NextUp badges={badges} onOpen={setSelected} />
            </div>
            <BadgeGrid badges={badges} onOpen={setSelected} />
          </>
        )}
      </div>
      <style>{`.pq-lift { transition: transform 160ms, box-shadow 160ms } .pq-lift:hover { transform: translateY(-2px); box-shadow: 0 8px 24px rgba(0,0,0,0.1) }`}</style>

      <BadgeLightbox
        badge={selected}
        onClose={() => setSelected(null)}
        onShare={b => { setSelected(null); setSharing(b); }}
      />
      {sharing && (
        <BadgeShareModal
          badge={{ id: sharing.id, name: sharing.name, description: sharing.description ?? "", emoji: sharing.emoji, tier: sharing.tier, colors: sharing.colors ?? null }}
          onClose={() => setSharing(null)}
        />
      )}
    </DesktopShell>
  );
}
