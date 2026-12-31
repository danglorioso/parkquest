"use client";

import Link from "next/link";
import { BADGE_FAMILIES, type BadgeColorFamily } from "@parkquest/types";
import { BadgePatch } from "@/components/badges/BadgePatch";
import { FOOTER_APP_LINK } from "@/components/AppStoreBadge";
import { openAuth } from "@/lib/authModal.client";
import { useNationalParkCount } from "@/lib/useNationalParkCount";

// Below the fold on the signed-out landing page (v2.1 redesign, session 40):
// the stat line, "Your national parks, in one place.", four feature cards
// with small live visuals (the passport card, best-time bars, a friends face
// stack, embroidered badges), the green "Been to parks before?" call to
// action with the guilloche seal, and the landing-only footer.

const GUILLOCHE = (() => {
  // Fine horizontal waves, tiled; the footer drifts them downward. Every row
  // is the same wave (one phase), so they stay evenly spaced and never touch,
  // and each starts on its wave: a move to the bare row then a line to the
  // wave drew a short vertical tick at every tile's left edge.
  let d = "";
  for (let y = 4; y < 120; y += 8) {
    for (let x = 0; x <= 240; x += 4) {
      d += `${x === 0 ? "M" : " L"}${x} ${(y + 3 * Math.sin((x / 60) * Math.PI * 2)).toFixed(2)}`;
    }
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='120'><path d='${d}' fill='none' stroke='rgba(222,190,128,0.16)' stroke-width='0.8'/></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
})();

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const BEST = [0.18, 0.2, 0.42, 0.62, 0.82, 1, 0.96, 0.88, 0.74, 0.58, 0.3, 0.2];

export function LandingSections({ areaCount = 300, badgeCount = 22 }: { areaCount?: number; badgeCount?: number }) {
  const npCount = useNationalParkCount();
  const families = Object.keys(BADGE_FAMILIES).slice(0, 3);
  return (
    <div style={{ background: "var(--bg)" }}>
      <section id="about" style={{ maxWidth: 1120, margin: "0 auto", padding: "72px 32px 40px", scrollMarginTop: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--primary)" }}>
          {npCount} National Parks · {areaCount}+ Park Areas · {badgeCount} badges
        </div>
        <h2 style={{ fontSize: 44, fontWeight: 800, letterSpacing: -1.4, lineHeight: 1.05, color: "var(--ink)", margin: "8px 0 32px", maxWidth: 620 }}>
          Your national parks, in one place.
        </h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
          <Feature title="A passport that fills up" body={`Every park you visit gets a stamp. Watch the count climb toward all ${npCount}.`}>
            <div style={{ position: "relative", height: 120, borderRadius: 14, overflow: "hidden", background: "#2F4430", padding: "14px 16px", color: "#FFFCF2", boxSizing: "border-box" }}>
              <div aria-hidden style={{ position: "absolute", inset: 0, backgroundImage: GUILLOCHE, opacity: 0.9 }} />
              <div style={{ position: "relative", fontSize: 9.5, fontWeight: 700, letterSpacing: 1.2, color: "#CDC4B1" }}>NATIONAL PARKS</div>
              <div style={{ position: "relative", display: "flex", alignItems: "baseline", gap: 4, marginTop: 2 }}>
                <span className="pq-land-foil" style={{ fontSize: 40, fontWeight: 800, lineHeight: 1.1 }}>16</span>
                <span style={{ fontSize: 14, fontWeight: 600, color: "#CDC4B1" }}>/ {npCount}</span>
              </div>
              <div style={{ position: "relative", display: "flex", gap: 2, marginTop: 10 }}>
                {Array.from({ length: npCount }, (_, i) => <span key={i} style={{ flex: 1, height: 6, background: i < 16 ? "#EAB9B3" : "rgba(255,251,241,0.13)" }} />)}
              </div>
            </div>
          </Feature>
          <Feature title="Know when to go" body="Real visitor numbers for every park, month by month, so you can dodge the crowds.">
            <div style={{ height: 120, borderRadius: 14, background: "var(--surface-alt)", padding: "14px 14px 8px", boxSizing: "border-box", display: "flex", alignItems: "flex-end", gap: 5 }}>
              {BEST.map((v, i) => (
                <span key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                  <span style={{ width: "100%", height: v * 72, borderRadius: 4, background: v > 0.75 ? "var(--visited)" : "color-mix(in srgb, var(--visited) 40%, transparent)" }} />
                  <span style={{ fontSize: 10, fontWeight: 600, color: "var(--ink-mute)" }}>{MONTHS[i]}</span>
                </span>
              ))}
            </div>
          </Feature>
          <Feature title="Bring your friends" body="See where your friends have been, cheer on their trips, and plan the next one together.">
            <div style={{ minHeight: 120, borderRadius: 14, background: "var(--surface-alt)", padding: "12px 16px", boxSizing: "border-box", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10 }}>
              <span style={{ display: "flex" }}>
                {["#C56B3D", "#2D4F66", "#4E8264", "#8B5DBF"].map((c, i) => (
                  <span key={c} style={{ width: 44, height: 44, borderRadius: 22, marginLeft: i ? -12 : 0, background: c, border: "3px solid var(--surface-alt)", color: "#FFFBF1", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 15 }}>
                    {"MJAS"[i]}
                  </span>
                ))}
              </span>
              <span style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.35, color: "var(--ink-soft)", textAlign: "center" }}>Maya &amp; Jon were at Zion last week</span>
            </div>
          </Feature>
          <Feature title="Badges worth earning" body="Embroidered patches for streaks, seasons, regions and the big milestones.">
            <div style={{ height: 120, borderRadius: 14, background: "var(--surface-alt)", display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
              {families.map((f, i) => (
                <span key={f} style={{ transform: `rotate(${[-8, 4, -3][i]}deg)` }}>
                  <BadgePatch emoji="🏅" tier="gold" design={{ color_family: f as BadgeColorFamily, level: ([1, 2, 3] as const)[i], icon: (["peak", "sunrise", "compass"] as const)[i] }} size={62} earned />
                </span>
              ))}
            </div>
          </Feature>
        </div>
      </section>

      <section style={{ maxWidth: 1120, margin: "0 auto", padding: "24px 32px 72px" }}>
        <div style={{ position: "relative", overflow: "hidden", borderRadius: 26, background: "var(--primary)", color: "#FFFBF1", padding: "40px 40px", display: "flex", alignItems: "center", gap: 28, flexWrap: "wrap" }}>
          <svg aria-hidden width="320" height="320" viewBox="0 0 320 320" style={{ position: "absolute", right: -70, top: -70, opacity: 0.22 }}>
            <g fill="none" stroke="#DEBE80" strokeWidth="0.8">
              {Array.from({ length: 40 }, (_, i) => {
                const a = (i / 40) * Math.PI * 2;
                return <circle key={i} cx={160 + 56 * Math.cos(a)} cy={160 + 56 * Math.sin(a)} r={70} />;
              })}
              <circle cx={160} cy={160} r={140} /><circle cx={160} cy={160} r={150} />
            </g>
          </svg>
          <div style={{ position: "relative", flex: "1 1 340px" }}>
            <h2 style={{ fontSize: 32, fontWeight: 800, letterSpacing: -0.8, margin: 0 }}>Been to parks before?</h2>
            <p style={{ fontSize: 16, lineHeight: 1.5, color: "rgba(255,251,241,0.8)", margin: "8px 0 0", maxWidth: 520 }}>
              Add your past trips in a minute. A rough year is fine, and every park lands in your passport as a stamp.
            </p>
          </div>
          <button type="button" onClick={() => openAuth("signup")} style={{ position: "relative", height: 50, padding: "0 26px", borderRadius: 25, border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 16, fontWeight: 800, background: "#FFFBF1", color: "var(--primary)" }}>
            Start your passport
          </button>
        </div>
      </section>
      <style>{`.pq-land-foil { background: linear-gradient(135deg, #ECB6A2, #E2AB55, #EFCB80, #F3DA9F); -webkit-background-clip: text; background-clip: text; color: transparent }`}</style>
    </div>
  );
}

function Feature({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 20, padding: 16 }}>
      {children}
      <h3 style={{ fontSize: 17, fontWeight: 800, letterSpacing: -0.3, color: "var(--ink)", margin: "14px 0 4px" }}>{title}</h3>
      <p style={{ fontSize: 14.5, lineHeight: 1.5, color: "var(--ink-soft)", margin: 0 }}>{body}</p>
    </div>
  );
}

/** The landing-only footer: a deep green band with guilloche lines drifting down. */
export function LandingFooter() {
  const npCount = useNationalParkCount();
  return (
    <footer className="pq-land-footer" style={{ position: "relative", overflow: "hidden", background: "#1B2E22", color: "#FFFBF1" }}>
      <div aria-hidden className="pq-land-drift" style={{ position: "absolute", inset: "-120px 0 0", backgroundImage: GUILLOCHE }} />
      <div style={{ position: "relative", maxWidth: 1120, margin: "0 auto", padding: "56px 32px 28px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 32, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div>
            <h2 style={{ fontSize: 36, fontWeight: 800, letterSpacing: -1, margin: 0 }}>{npCount} parks. One quest.</h2>
            <p style={{ fontSize: 15.5, color: "rgba(255,251,241,0.72)", margin: "8px 0 18px" }}>ParkQuest is on iPhone and iPad, and here on the web.</p>
            <a href={FOOTER_APP_LINK} target="_blank" rel="noopener noreferrer" aria-label="Download on the App Store" style={{ display: "inline-block" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/app-store-badge.svg" alt="Download on the App Store" height={44} style={{ height: 44, display: "block" }} onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
            </a>
          </div>
          <nav aria-label="Footer" style={{ display: "flex", gap: 22, flexWrap: "wrap", fontSize: 15, fontWeight: 600 }}>
            {[["Parks", "/parks"], ["Map", "/map"], ["Privacy", "/privacy"], ["Terms", "/terms"], ["Contact", "/support"]].map(([l, h]) => (
              <Link key={h} href={h} style={{ color: "rgba(255,251,241,0.85)", textDecoration: "none" }}>{l}</Link>
            ))}
          </nav>
        </div>
        <div style={{ height: 0.5, background: "rgba(255,251,241,0.18)", margin: "32px 0 18px" }} />
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap", fontSize: 13.5, color: "rgba(255,251,241,0.6)" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontWeight: 800, fontSize: 15, color: "#FFFBF1" }}>Park<span style={{ fontWeight: 500 }}>Quest</span></span>
            Designed &amp; built by <a href="https://danglorioso.com" target="_blank" rel="noopener noreferrer" style={{ color: "rgba(255,251,241,0.85)", fontWeight: 600 }}>Dan Glorioso</a>
          </span>
          <span>© 2026 ParkQuest · Not affiliated with the National Park Service</span>
        </div>
      </div>
      <style>{`
        @keyframes pqLandDrift { from { transform: translateY(0) } to { transform: translateY(120px) } }
        .pq-land-drift { animation: pqLandDrift 18s linear infinite }
        @media (prefers-reduced-motion: reduce) { .pq-land-drift { animation: none } }
      `}</style>
    </footer>
  );
}
