"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  X, Check, Bookmark, BookmarkCheck, ArrowRight, Pencil, ChevronLeft, ChevronRight, ChevronDown, Plus, Navigation,
} from "lucide-react";
import type { TasteTrip } from "@parkquest/types";
import { statesLabel } from "@/lib/stateNames";
import { LightboxModal, type LightboxImage } from "@/components/LightboxModal";
import { ParkGuide } from "@/components/park/ParkGuide";
import type { NpsData } from "@/app/api/parks/[park_code]/nps/route";
import type { NpsSummary } from "@/app/api/parks/nps-all/route";

// The map's park panel (v2.1 redesign, session 34; design doc: Web → Map park
// panel): 400px, floating on the right. The photo carousel with arrows and
// dots, the status chip, the name and state with "Full guide →"; then the
// match line and Best time (when people visit), About this park (4 lines,
// Read more), Activities (8 chips, "+N more" expands), Entrance fees, Hours
// and directions, and Your visits as expandable rows (signed in). Footer:
// Edit visit (stamped) or Bucket list (not), Log a visit / Log another, and →
// to the full park page. Below md it's a bottom sheet instead.

/** Room to leave on the right when flying to a park, so it lands beside the panel (400 + 16 inset). */
export const PANEL_SPACE = 416;

interface VisitEntry {
  id: number;
  visited_date: string;
  end_date?: string | null;
  title?: string | null;
  notes?: string | null;
}

function formatVisitDateRange(startIso: string, endIso?: string | null): string {
  const start = new Date(startIso);
  if (!endIso) return start.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  const end = new Date(endIso);
  const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  if (start.getFullYear() === end.getFullYear()) {
    return `${start.toLocaleDateString("en-US", opts)} – ${end.toLocaleDateString("en-US", opts)}, ${start.getFullYear()} · ${days} days`;
  }
  return `${start.toLocaleDateString("en-US", { ...opts, year: "numeric" })} – ${end.toLocaleDateString("en-US", { ...opts, year: "numeric" })} · ${days} days`;
}

interface Park {
  park_code: string;
  name: string;
  states: string;
  status: "visited" | "notVisited" | "bucketList";
  description?: string;
  visitedDate?: string | null;
  notes?: string | null;
  photos?: string[] | null;
  visits?: VisitEntry[];
  image_url?: string | null;
}

interface Props {
  park: Park;
  /** Your visits to every park, for the match line; null while they load. */
  trips?: readonly TasteTrip[] | null;
  onClose: () => void;
  onMarkVisited?: () => void;
  onAddToBucketList?: () => void;
  onRemoveFromBucketList?: () => void;
  onEditVisit?: () => void;
  prefetchedNps?: NpsSummary;
  /**
   * Signed-out map (app/map/PublicMapView): no visit status to show, and the
   * visit/bucket-list buttons become one sign-in prompt plus a park-page link.
   */
  guest?: { onSignIn: () => void };
}

function useEscapeKey(onClose: () => void, blocked: boolean) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape" && !blocked) onClose(); };
    // Capture phase fires before MapLibre GL can stop propagation
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [onClose, blocked]);
}

function parkGradient(code: string): string {
  const palettes = [
    ["#3F5949", "#7C8E69"], ["#5C6B4B", "#A89668"], ["#B86A3E", "#E0A368"], ["#8B5A3C", "#C28A5C"],
    ["#3F5C6B", "#7B9CA8"], ["#2D4F66", "#6B8EA8"], ["#4A3F5C", "#8B7BA8"], ["#5C4A3F", "#A88B7C"],
  ];
  const idx = code.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % palettes.length;
  const [c1, c2] = palettes[idx];
  return `linear-gradient(160deg, ${c1} 0%, ${c2} 100%)`;
}

function StatusChip({ status }: { status: Park["status"] }) {
  const cfg = {
    visited:    { label: "Stamped",     bg: "var(--visited)", Icon: Check },
    bucketList: { label: "Bucket list", bg: "var(--bucket)",  Icon: BookmarkCheck },
    notVisited: { label: "Not yet",     bg: "rgba(20,17,12,0.5)", Icon: null },
  }[status];
  const Icon = cfg.Icon;
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 10px", borderRadius: 100,
      background: cfg.bg, fontSize: 12.5, fontWeight: 700, color: "#FFFBF1", backdropFilter: "blur(8px)",
    }}>
      {Icon && <Icon size={13} strokeWidth={2.6} />}
      {cfg.label}
    </span>
  );
}

function CarouselArrow({ dir, onClick }: { dir: "left" | "right"; onClick: (e: React.MouseEvent) => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={dir === "left" ? "Previous photo" : "Next photo"}
      style={{
        position: "absolute", top: "50%", transform: "translateY(-50%)",
        [dir === "left" ? "left" : "right"]: 10,
        width: 32, height: 32, borderRadius: "50%", background: "rgba(20,17,12,0.5)", border: "none",
        cursor: "pointer", color: "#FFFBF1", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2,
      }}
    >
      {dir === "left" ? <ChevronLeft size={17} strokeWidth={2.4} /> : <ChevronRight size={17} strokeWidth={2.4} />}
    </button>
  );
}

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div style={{ padding: "16px 20px", borderTop: "0.5px solid var(--hairline)" }}>
      {title && <div style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", marginBottom: 8 }}>{title}</div>}
      {children}
    </div>
  );
}

function FooterBtn({ primary, onClick, href, children, square = false }: {
  primary?: boolean; onClick?: () => void; href?: string; children: React.ReactNode; square?: boolean;
}) {
  const style: React.CSSProperties = {
    flex: square ? "0 0 auto" : 1, height: 42, padding: square ? "0 13px" : "0 12px", borderRadius: 12,
    display: "flex", alignItems: "center", justifyContent: "center", gap: 6, cursor: "pointer",
    fontSize: 14, fontWeight: 700, fontFamily: "inherit", textDecoration: "none", whiteSpace: "nowrap",
    background: primary ? "var(--primary)" : "var(--surface)",
    color: primary ? "#FFFBF1" : "var(--ink)",
    border: primary ? "none" : "0.5px solid var(--hairline)",
  };
  return href ? <a href={href} style={style}>{children}</a> : <button onClick={onClick} style={style}>{children}</button>;
}

export function MapRightPanel({ park, trips, onClose, onMarkVisited, onAddToBucketList, onRemoveFromBucketList, onEditVisit, prefetchedNps, guest }: Props) {
  const [fetchedImages, setFetchedImages] = useState<LightboxImage[]>(park.image_url ? [{ url: park.image_url }] : []);
  const [fullNps, setFullNps] = useState<NpsData | null>(null);
  const [imgIdx, setImgIdx] = useState(0);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [closing, setClosing] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [allActivities, setAllActivities] = useState(false);
  const [expandedVisits, setExpandedVisits] = useState<Set<number>>(new Set());
  const touchStartY = useRef(0);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(onClose, 190);
  }, [onClose]);
  useEscapeKey(handleClose, lightbox !== null);

  // Photos: the map's prefetched set when there is one. Hours and directions
  // only come with the full NPS record, so that's fetched either way.
  useEffect(() => {
    if (!prefetchedNps) {
      fetch(`/api/parks/${park.park_code}/images`)
        .then(r => r.json())
        .then(data => setFetchedImages((data.images ?? []).map((img: { url: string; title?: string }) => ({ url: img.url, caption: img.title || undefined }))))
        .catch(() => {});
    }
    fetch(`/api/parks/${park.park_code}/nps`)
      .then(r => (r.ok ? r.json() : null))
      .then(setFullNps)
      .catch(() => {});
  }, [park.park_code, prefetchedNps]);

  const allImages: LightboxImage[] = prefetchedNps
    ? (prefetchedNps.images.length > 0
        ? prefetchedNps.images.map(img => ({ url: img.url, caption: img.title || undefined }))
        : park.image_url ? [{ url: park.image_url }] : [])
    : fetchedImages;
  const activities = fullNps?.activities ?? prefetchedNps?.activities ?? [];
  const fees = fullNps?.entranceFees ?? prefetchedNps?.entranceFees ?? null;
  const hours = fullNps?.operatingHours?.[0] ?? null;

  const heroImage = allImages[imgIdx] ?? null;
  const total = allImages.length;
  const goPrev = (e: React.MouseEvent) => { e.stopPropagation(); setImgIdx(i => (i - 1 + total) % total); };
  const goNext = (e: React.MouseEvent) => { e.stopPropagation(); setImgIdx(i => (i + 1) % total); };
  const stateText = statesLabel(park.states, 28);
  const sortedVisits = park.visits
    ? [...park.visits].sort((a, b) => new Date(b.visited_date).getTime() - new Date(a.visited_date).getTime())
    : [];
  const toggleVisit = (id: number) => setExpandedVisits(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const panelBg = "color-mix(in srgb, var(--bg) 95%, transparent)";
  const mobileStyle: React.CSSProperties = {
    position: "absolute", bottom: 0, left: 0, right: 0, zIndex: 20,
    height: sheetExpanded ? "90%" : "52%",
    background: panelBg, backdropFilter: "blur(28px) saturate(160%)", WebkitBackdropFilter: "blur(28px) saturate(160%)",
    borderTop: "0.5px solid var(--hairline)", borderRadius: "18px 18px 0 0", boxShadow: "0 -4px 24px rgba(0,0,0,0.18)",
    display: "flex", flexDirection: "column", overflow: "hidden",
    transform: closing ? "translateY(100%)" : "translateY(0)",
    transition: closing
      ? "transform 190ms cubic-bezier(.5,.1,.7,.9)"
      : "transform 220ms cubic-bezier(.2,.7,.3,1), height 280ms cubic-bezier(.4,0,.2,1)",
  };
  const desktopStyle: React.CSSProperties = {
    position: "absolute", top: 16, right: 16, bottom: 16, width: 400, zIndex: 20,
    background: panelBg, backdropFilter: "blur(28px) saturate(160%)", WebkitBackdropFilter: "blur(28px) saturate(160%)",
    border: "0.5px solid var(--hairline)", borderRadius: 20, boxShadow: "0 16px 44px rgba(0,0,0,0.2)",
    display: "flex", flexDirection: "column", overflow: "hidden",
    animation: closing ? "pqPeekOutD 190ms cubic-bezier(.5,.1,.7,.9) forwards" : "pqPeekInD 220ms cubic-bezier(.2,.7,.3,1)",
  };

  const shownActivities = allActivities ? activities : activities.slice(0, 8);

  return (
    <>
      <div style={isMobile ? mobileStyle : desktopStyle}>
        <style>{`
          @keyframes pqPeekInD  { from { opacity:0; transform:translateX(8px) } to { opacity:1; transform:translateX(0) } }
          @keyframes pqPeekOutD { from { opacity:1; transform:translateX(0) } to { opacity:0; transform:translateX(8px) } }
        `}</style>

        {isMobile && (
          <div
            onTouchStart={e => { touchStartY.current = e.touches[0].clientY; }}
            onTouchEnd={e => {
              const delta = touchStartY.current - e.changedTouches[0].clientY;
              if (delta > 40) setSheetExpanded(true);
              else if (delta < -40) { if (sheetExpanded) setSheetExpanded(false); else handleClose(); }
            }}
            style={{ flexShrink: 0, padding: "10px 0 6px", display: "flex", justifyContent: "center", cursor: "grab", touchAction: "none" }}
          >
            <div style={{ width: 36, height: 4, borderRadius: 2, background: "var(--hairline)" }} />
          </div>
        )}

        {/* Photos */}
        <div style={{ position: "relative", height: isMobile ? 150 : 220, flexShrink: 0, background: parkGradient(park.park_code) }}>
          {heroImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={heroImage.url}
              alt={heroImage.caption ?? park.name}
              onClick={() => total > 0 && setLightbox(imgIdx)}
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", cursor: "zoom-in" }}
            />
          )}
          {total > 1 && (<><CarouselArrow dir="left" onClick={goPrev} /><CarouselArrow dir="right" onClick={goNext} /></>)}
          {total > 1 && (
            <div style={{ position: "absolute", bottom: 14, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 5, pointerEvents: "none" }}>
              {allImages.slice(0, 9).map((_, i) => (
                <div key={i} style={{ width: i === Math.min(imgIdx, 8) ? 18 : 6, height: 5, borderRadius: 3, background: i === Math.min(imgIdx, 8) ? "#FFFBF1" : "rgba(255,251,241,0.45)" }} />
              ))}
            </div>
          )}
          <button
            onClick={handleClose}
            aria-label="Close"
            style={{
              position: "absolute", top: 12, right: 12, width: 34, height: 34, borderRadius: 17, background: "rgba(20,17,12,0.5)",
              border: 0, cursor: "pointer", color: "#FFFBF1", display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            <X size={17} strokeWidth={2.4} />
          </button>
          {!guest && <div style={{ position: "absolute", top: 12, left: 12 }}><StatusChip status={park.status} /></div>}
        </div>

        <div style={{ flex: 1, overflowY: "auto" }}>
          {/* Name, state, Full guide */}
          <div style={{ padding: "16px 20px 14px" }}>
            <a href={`/parks/${park.park_code}`} style={{ fontWeight: 800, fontSize: 23, color: "var(--ink)", letterSpacing: -0.5, lineHeight: 1.15, textDecoration: "none", display: "block" }}>
              {park.name}
            </a>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 6 }}>
              <span style={{ fontSize: 14.5, color: "var(--ink-mute)", fontWeight: 600 }}>{stateText}</span>
              <a href={`/parks/${park.park_code}`} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 14, fontWeight: 700, color: "var(--primary)", textDecoration: "none" }}>
                Full guide <ArrowRight size={14} strokeWidth={2.4} />
              </a>
            </div>
          </div>

          {/* Match and Best time (when people visit) */}
          <ParkGuide
            compact
            parkCode={park.park_code}
            trips={!guest && park.status !== "visited" ? trips ?? null : null}
            frame={(guide) => <Section>{guide}</Section>}
          />

          {park.description && (
            <Section title="About this park">
              <div style={{
                fontSize: 14.5, color: "var(--ink-soft)", lineHeight: 1.55,
                ...(aboutOpen ? {} : { display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical" as const, overflow: "hidden" }),
              }}>
                {park.description}
              </div>
              {park.description.length > 220 && (
                <button onClick={() => setAboutOpen(o => !o)} style={{ background: "none", border: 0, padding: 0, marginTop: 6, cursor: "pointer", fontSize: 14, fontWeight: 700, color: "var(--primary)", fontFamily: "inherit" }}>
                  {aboutOpen ? "Show less" : "Read more"}
                </button>
              )}
            </Section>
          )}

          {activities.length > 0 && (
            <Section title="Activities">
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {shownActivities.map(a => (
                  <span key={a} style={{ padding: "4px 10px", borderRadius: 100, background: "var(--surface)", border: "0.5px solid var(--hairline)", fontSize: 13, color: "var(--ink-soft)", whiteSpace: "nowrap" }}>{a}</span>
                ))}
                {activities.length > 8 && (
                  <button onClick={() => setAllActivities(o => !o)} style={{ padding: "4px 10px", borderRadius: 100, background: "transparent", border: 0, cursor: "pointer", fontSize: 13, fontWeight: 700, color: "var(--primary)", fontFamily: "inherit" }}>
                    {allActivities ? "Show fewer" : `+${activities.length - 8} more`}
                  </button>
                )}
              </div>
            </Section>
          )}

          {fees && (
            <Section title="Entrance fees">
              {fees.length === 0 ? (
                <div style={{ fontSize: 14.5, color: "var(--ink-soft)" }}>Free to visit</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {fees.slice(0, 4).map((fee, i) => (
                    <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
                      <span style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.35 }}>{fee.title}</span>
                      <span style={{ fontSize: 14.5, fontWeight: 800, color: "var(--ink)", flexShrink: 0 }}>${parseFloat(fee.cost).toFixed(0)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          )}

          {(hours || fullNps?.directionsInfo) && (
            <Section title="Hours and directions">
              {hours && (
                <div style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.5, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {hours.description || hours.name}
                </div>
              )}
              {fullNps?.directionsInfo && (
                <div style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.5, marginTop: hours ? 8 : 0, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {fullNps.directionsInfo}
                </div>
              )}
              {fullNps?.directionsUrl && (
                <a href={fullNps.directionsUrl} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 8, fontSize: 14, fontWeight: 700, color: "var(--primary)", textDecoration: "none" }}>
                  <Navigation size={13} strokeWidth={2.4} /> Directions from NPS
                </a>
              )}
            </Section>
          )}

          {!guest && park.status === "visited" && sortedVisits.length > 0 && (
            <Section title={`Your visits · ${sortedVisits.length}`}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {sortedVisits.map(visit => {
                  const open = expandedVisits.has(visit.id);
                  return (
                    <div key={visit.id} style={{ borderRadius: 12, border: "0.5px solid var(--hairline)", overflow: "hidden", background: "var(--surface)" }}>
                      <button
                        onClick={() => toggleVisit(visit.id)}
                        aria-expanded={open}
                        style={{ width: "100%", display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", background: "transparent", border: "none", cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}
                      >
                        <span style={{ minWidth: 0, flex: 1 }}>
                          <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{formatVisitDateRange(visit.visited_date, visit.end_date)}</span>
                          {visit.title && <span style={{ display: "block", fontSize: 13, color: "var(--ink-soft)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{visit.title}</span>}
                        </span>
                        <ChevronDown size={15} strokeWidth={2.2} style={{ color: "var(--ink-mute)", flexShrink: 0, transform: open ? "rotate(180deg)" : "none", transition: "transform 160ms" }} />
                      </button>
                      {open && (
                        <div style={{ padding: "10px 12px 12px", borderTop: "0.5px solid var(--hairline)" }}>
                          <div style={{ fontSize: 14, color: visit.notes ? "var(--ink-soft)" : "var(--ink-mute)", lineHeight: 1.55 }}>
                            {visit.notes || "No notes"}
                          </div>
                          {sortedVisits[0]?.id === visit.id && park.photos && park.photos.length > 0 && (
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                              {park.photos.map((url, i) => (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img key={url} src={url} alt="" onClick={() => setLightbox(-(i + 1))} style={{ width: 60, height: 60, borderRadius: 9, objectFit: "cover", cursor: "zoom-in" }} />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Section>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: 14, borderTop: "0.5px solid var(--hairline)", display: "flex", gap: 8, flexShrink: 0 }}>
          {guest ? (
            <>
              <FooterBtn href={`/parks/${park.park_code}`}>View park <ArrowRight size={15} strokeWidth={2.4} /></FooterBtn>
              <FooterBtn primary onClick={guest.onSignIn}>Sign in to log a visit</FooterBtn>
            </>
          ) : (
            <>
              {park.status === "visited" ? (
                <FooterBtn onClick={onEditVisit}><Pencil size={14} strokeWidth={2.1} /> Edit visit</FooterBtn>
              ) : park.status === "bucketList" ? (
                <FooterBtn onClick={onRemoveFromBucketList}><BookmarkCheck size={15} strokeWidth={2.1} style={{ color: "var(--bucket)" }} /> On your list</FooterBtn>
              ) : (
                <FooterBtn onClick={onAddToBucketList}><Bookmark size={15} strokeWidth={2.1} /> Bucket list</FooterBtn>
              )}
              <FooterBtn primary onClick={onMarkVisited}>
                <Plus size={16} strokeWidth={2.5} /> {park.status === "visited" ? "Log another" : "Log a visit"}
              </FooterBtn>
              <FooterBtn square href={`/parks/${park.park_code}`}>
                <ArrowRight size={16} strokeWidth={2.4} />
              </FooterBtn>
            </>
          )}
        </div>
      </div>

      {lightbox !== null && (
        lightbox < 0 ? (
          <LightboxModal images={(park.photos ?? []).map(url => ({ url }))} startIndex={-(lightbox + 1)} onClose={() => setLightbox(null)} />
        ) : allImages.length > 0 ? (
          <LightboxModal images={allImages} startIndex={lightbox} onClose={() => setLightbox(null)} />
        ) : null
      )}
    </>
  );
}
