"use client";

import { useEffect, useRef, useState } from "react";
import { BadgeShareModal } from "@/components/BadgeShareModal";
import type { WebBadge } from "@/components/badges/BadgeGrid";
import { onMoment, showMoment, takeQueuedMoment, type StampedData } from "@/lib/moments.client";
import { StampedMoment } from "@/components/moments/StampedMoment";
import { BadgeMoment } from "@/components/moments/BadgeMoment";

// Shows the logging moments (lib/moments.client.ts) over the page: the
// Stamped moment, then from its "New badge" row each Badge earned moment in
// turn. A Badge moment can also come on its own (an edit that earned one).
// Mounted once, in DesktopShell. Esc closes.

// Long enough for the Log a visit dialog to finish closing first.
const SHOW_DELAY = 250;

export function MomentsHost() {
  const [stamped, setStamped] = useState<StampedData | null>(null);
  const [badges, setBadges] = useState<WebBadge[]>([]);
  const [badgeIdx, setBadgeIdx] = useState<number | null>(null);
  const [sharing, setSharing] = useState<WebBadge | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // One queued by the page before (onboarding's badges), once the page is up.
  useEffect(() => {
    const m = takeQueuedMoment();
    if (m) setTimeout(() => showMoment(m), 900);
  }, []);

  useEffect(() => {
    const off = onMoment(m => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (m.kind === "stamped") { setStamped(m); setBadges(m.badges); setBadgeIdx(null); }
        else if (m.badges.length) { setStamped(null); setBadges(m.badges); setBadgeIdx(0); }
      }, SHOW_DELAY);
    });
    return () => { off(); if (timer.current) clearTimeout(timer.current); };
  }, []);

  const closeAll = () => { setStamped(null); setBadges([]); setBadgeIdx(null); };
  const badge = badgeIdx != null ? badges[badgeIdx] : null;
  const showing = !!stamped || !!badge;

  useEffect(() => {
    if (!showing || sharing) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeAll(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showing, sharing]);

  return (
    <>
      {stamped && !badge && <StampedMoment data={stamped} onDone={closeAll} onBadge={() => setBadgeIdx(0)} />}
      {/* The share dialog sits below the moments, so the moment steps aside while it's open. */}
      {badge && !sharing && (
        <BadgeMoment
          key={badge.id}
          badge={badge}
          more={badges.length - 1 - (badgeIdx ?? 0)}
          onShare={() => setSharing(badge)}
          onDone={() => { if (badgeIdx != null && badgeIdx < badges.length - 1) setBadgeIdx(badgeIdx + 1); else closeAll(); }}
        />
      )}
      {sharing && (
        <BadgeShareModal
          badge={{ id: sharing.id, name: sharing.name, description: sharing.description ?? "", emoji: sharing.emoji, tier: sharing.tier, colors: sharing.colors ?? null }}
          onClose={() => setSharing(null)}
        />
      )}
    </>
  );
}
