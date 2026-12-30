"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * A row of cards that slides sideways, with a floating arrow on each side
 * that has more to show. An arrow moves the row by as many whole cards as
 * fit, and goes away at that end. Trackpads, touch, and the keyboard still
 * scroll it directly.
 */
export function CardRail({ label, gap = 14, arrowTop, onHover = false, children }: {
  /** What the row holds, for the arrows' labels: "parks". */
  label: string;
  gap?: number;
  /** Where the arrows' centers sit, from the top of the row. */
  arrowTop: number;
  /** Arrows only while the pointer is over the row, or the keyboard is in it. */
  onHover?: boolean;
  children: React.ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setMore(m => (m.left === left && m.right === right ? m : { left, right }));
  }, []);

  // Again whenever the window or the number of cards changes.
  useEffect(() => {
    measure();
    const el = row.current;
    if (!el) return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [measure, children]);

  const slide = (dir: 1 | -1) => {
    const el = row.current;
    const card = el?.firstElementChild as HTMLElement | null;
    if (!el || !card) return;
    const step = card.offsetWidth + gap;
    const cards = Math.max(1, Math.floor((el.clientWidth + gap + 1) / step));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * cards * step, behavior: still ? "auto" : "smooth" });
  };

  return (
    <div className={onHover ? "pq-rail-hover" : undefined} style={{ position: "relative" }}>
      <div
        ref={row}
        onScroll={measure}
        className="pq-rail"
        style={{ display: "flex", gap, overflowX: "auto", scrollSnapType: "x mandatory", marginTop: -4, paddingTop: 4, paddingBottom: 6 }}
      >
        {children}
      </div>
      {(["left", "right"] as const).map(side => {
        const Icon = side === "left" ? ChevronLeft : ChevronRight;
        return (
          <button
            key={side}
            type="button"
            className="pq-rail-arrow"
            onClick={() => slide(side === "left" ? -1 : 1)}
            disabled={!more[side]}
            aria-label={side === "left" ? `Previous ${label}` : `More ${label}`}
            style={{ top: arrowTop - 20, [side]: -14 }}
          >
            <Icon size={20} strokeWidth={2.4} />
          </button>
        );
      })}
      <style>{`.pq-rail::-webkit-scrollbar { display: none } .pq-rail { scrollbar-width: none }
        .pq-rail-arrow { position: absolute; z-index: 2; width: 40px; height: 40px; padding: 0; border-radius: 50%; cursor: pointer;
          display: flex; align-items: center; justify-content: center; color: var(--ink);
          background: var(--surface); border: 0.5px solid var(--hairline); box-shadow: 0 4px 16px rgba(0,0,0,0.28);
          transition: opacity 160ms, transform 160ms, background 160ms }
        .pq-rail-arrow:hover { background: var(--surface-alt); transform: scale(1.06) }
        .pq-rail-arrow:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px }
        .pq-rail-arrow:disabled { opacity: 0; pointer-events: none }
        .pq-rail-hover:not(:hover, :focus-within) .pq-rail-arrow { opacity: 0 }
        @media (hover: none) { .pq-rail-hover .pq-rail-arrow { display: none } }`}</style>
    </div>
  );
}
