import { useSyncExternalStore } from 'react';

// Which React Native Modals (components/Modal.tsx) are on screen or still
// closing. A page that opens by itself, rather than from a tap (What's New, a
// shared link, a home screen shortcut), waits for useModalsClear(). Otherwise
// it lands over Search or a photo someone is in the middle of, and iOS and
// React can disagree about which of the two was closed.

interface OpenModal { close?: () => void; keep: boolean }

const open = new Map<object, OpenModal>();
/** iOS's own slide takes about half a second after a modal is told to close. */
const CLOSING_MS = 600;
let closing = 0;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(l => l());
const isClear = () => open.size === 0 && closing === 0;

/** Marks a modal as open. Returns what to call once it's told to close. */
export function modalOpened(modal: OpenModal) {
  const key = {};
  open.set(key, modal);
  changed();
  return () => {
    if (!open.delete(key)) return;
    closing += 1;
    changed();
    setTimeout(() => { closing -= 1; changed(); }, CLOSING_MS);
  };
}

/** Asks every open modal to close, except ones holding something half written. */
export function closeModals() {
  for (const m of [...open.values()]) if (!m.keep) m.close?.();
}

/** True while no modal is open or closing. */
export function useModalsClear() {
  return useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, isClear);
}
