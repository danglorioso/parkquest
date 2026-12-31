"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { TOP_FAVORITES, shortParkName, type FavoritePark } from "@parkquest/types";
import { ParkStamp, stampSeed } from "@/components/desktop/ParkStamp";

const card: React.CSSProperties = {
  background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, padding: "16px 18px",
};
const linkStyle: React.CSSProperties = {
  padding: 0, border: 0, background: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 14.5, fontWeight: 700, color: "var(--primary)", textDecoration: "none",
};

// The top five favorite parks on your passport and on someone's profile (2.2;
// Dan, Dec 29), like the app's FavoritesTop. Your own links to /favorites to
// rank them, and with nothing ranked yet it's one row that starts the list.
export function FavoritesCard({ title, favorites, own = false, onOpenPark, onSeeAll, style }: {
  title: string;
  favorites: FavoritePark[];
  own?: boolean;
  onOpenPark: (park: FavoritePark) => void;
  /** Someone else's whole list. */
  onSeeAll?: () => void;
  style?: React.CSSProperties;
}) {
  if (favorites.length === 0) {
    if (!own) return null;
    return (
      <Link href="/favorites" className="pq-lift" style={{ ...card, ...style, display: "flex", alignItems: "center", gap: 12, textDecoration: "none" }}>
        <span style={{ flex: 1 }}>
          <span style={{ display: "block", fontSize: 17, fontWeight: 800, color: "var(--ink)" }}>Rank your favorite parks</span>
          <span style={{ display: "block", fontSize: 14.5, color: "var(--ink-mute)", marginTop: 2 }}>Start with the one you’d go back to first.</span>
        </span>
        <ChevronRight size={18} strokeWidth={2.2} style={{ color: "var(--ink-mute)" }} />
      </Link>
    );
  }
  return (
    <section style={{ ...card, ...style }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
        <h2 style={{ flex: 1, margin: 0, fontSize: 17, fontWeight: 800, color: "var(--ink)" }}>{title}</h2>
        {own ? <Link href="/favorites" className="hover:underline" style={linkStyle} aria-label="Edit your favorite parks">Edit</Link>
          : favorites.length > TOP_FAVORITES && (
            <button type="button" onClick={onSeeAll} className="hover:underline" style={linkStyle}>See all {favorites.length}</button>
          )}
      </div>
      <ol style={{ display: "flex", flexWrap: "wrap", gap: "14px 10px", listStyle: "none", margin: "14px 0 0", padding: 0 }}>
        {favorites.slice(0, TOP_FAVORITES).map((p, i) => (
          <li key={p.park_code} style={{ flex: "1 1 96px", maxWidth: 180 }}>
            <button type="button" className="pq-stamp-cell" onClick={() => onOpenPark(p)} aria-label={`Number ${i + 1}, ${shortParkName(p.name)}`} style={{
              width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: 0, border: 0, background: "none", cursor: "pointer", fontFamily: "inherit",
            }}>
              <ParkStamp parkCode={p.park_code} name={p.name} states={p.states} colorIdx={stampSeed(p.park_code)} size={80} idSuffix="-favorite" />
              <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3, textAlign: "center", color: "var(--ink)" }}>
                <b style={{ fontWeight: 800, color: "var(--primary)", marginRight: 5 }}>{i + 1}</b>{shortParkName(p.name)}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
