'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';

// Columns you can drag wider in an admin table (Dan, Dec 31, 2026). Drag the
// line between two headings, or double-click it to fit the longest value.
// Widths are kept in this browser.

export interface Column {
  key: string;
  /** Pixels, or a share of the space left over. */
  width: number | { min: number; share: number };
}

const GAP = 16;
const PADDING = 32;
const NARROWEST = 48;
const WIDEST = 900;
const clamp = (n: number) => Math.round(Math.min(WIDEST, Math.max(NARROWEST, n)));

/**
 * Give every cell `data-col={key}` and the table `ref`, `style`, and `className`;
 * its rows use `md:grid-cols-[var(--cols)]` with a 16px gap and side padding.
 */
export function useColumnWidths(storageKey: string, columns: Column[]) {
  const ref = useRef<HTMLDivElement>(null);
  const [set, setSet] = useState<Record<string, number>>({});

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Record<string, unknown>;
      setSet(Object.fromEntries(Object.entries(saved).filter((e): e is [string, number] => typeof e[1] === 'number').map(([k, n]) => [k, clamp(n)])));
    } catch { /* Nothing saved, or it can't be read. */ }
  }, [storageKey]);

  const save = useCallback((next: Record<string, number>) => {
    setSet(next);
    try {
      if (Object.keys(next).length) localStorage.setItem(storageKey, JSON.stringify(next));
      else localStorage.removeItem(storageKey);
    } catch { /* Private browsing: they last until a reload. */ }
  }, [storageKey]);

  // With no flexible column left, the last one takes up the slack.
  const flexible = columns.some(c => typeof c.width === 'object' && set[c.key] === undefined);
  const last = columns.length - 1;
  const tracks = columns.map((c, i) => {
    const px = set[c.key];
    if (px !== undefined) return `${px}px`;
    if (typeof c.width === 'object') return `minmax(${c.width.min}px, ${c.width.share}fr)`;
    return i === last && !flexible ? `minmax(${c.width}px, 1fr)` : `${c.width}px`;
  });
  const min = columns.reduce((n, c) => n + (set[c.key] ?? (typeof c.width === 'object' ? c.width.min : c.width)), GAP * last + PADDING);

  const cells = (key: string) => [...(ref.current?.querySelectorAll<HTMLElement>(`[data-col="${key}"]`) ?? [])];
  const widthNow = (key: string) => cells(key)[0]?.getBoundingClientRect().width ?? 0;
  /** This column's new width, holding the ones before it still so its edge follows the pointer. */
  const resized = (key: string, px: number) => {
    const next = { ...set };
    for (const c of columns.slice(0, columns.findIndex(x => x.key === key))) next[c.key] = clamp(widthNow(c.key));
    next[key] = clamp(px);
    return next;
  };

  const fit = (key: string) => {
    const range = document.createRange();
    const widest = Math.max(0, ...cells(key).map(cell => {
      const left = cell.getBoundingClientRect().left;
      const walk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      let right = left;
      while (walk.nextNode()) {
        range.selectNodeContents(walk.currentNode);
        right = Math.max(right, range.getBoundingClientRect().right);
      }
      return right - left;
    }));
    if (widest > 0) save(resized(key, Math.ceil(widest) + 2));
  };

  /** The draggable line after a heading. The heading's cell needs `position: relative`. */
  const handle = (key: string, label: string) => (
    <span
      role="separator"
      aria-orientation="vertical"
      aria-label={`${label} column width`}
      aria-valuenow={set[key]}
      tabIndex={0}
      title="Drag to resize, or double-click to fit"
      className="pq-col-handle"
      onClick={e => { e.preventDefault(); e.stopPropagation(); }}
      onDoubleClick={() => fit(key)}
      onKeyDown={e => {
        if (e.key === 'Enter') { e.preventDefault(); fit(key); }
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        save(resized(key, widthNow(key) + (e.key === 'ArrowRight' ? 16 : -16)));
      }}
      onPointerDown={e => {
        if (e.button !== 0) return;
        e.preventDefault();
        const el = e.currentTarget;
        const from = e.clientX;
        const start = widthNow(key);
        const base = resized(key, start);
        let next: Record<string, number> | null = null;
        el.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => {
          // A click, or the first half of a double-click, changes nothing.
          if (!next && Math.abs(m.clientX - from) < 3) return;
          next = { ...base, [key]: clamp(start + m.clientX - from) };
          setSet(next);
        };
        const done = () => {
          el.removeEventListener('pointermove', move);
          el.removeEventListener('pointerup', done);
          el.removeEventListener('pointercancel', done);
          if (next) save(next);
        };
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerup', done);
        el.addEventListener('pointercancel', done);
      }}
    />
  );

  return {
    ref,
    handle,
    changed: Object.keys(set).length > 0,
    reset: () => save({}),
    className: 'md:min-w-[var(--cols-min)]',
    style: { '--cols': tracks.join(' '), '--cols-min': `${min}px` } as CSSProperties,
  };
}
