// Open the shell's Log a visit dialog from anywhere (v3 redesign, session
// 36: the post menu's "Log a visit here"), optionally for one park.
// DesktopShell listens; a page with its own LogVisitModal still can too.

const OPEN_EVENT = "pq:open-log-visit";

export function openLogVisit(parkCode?: string | null) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { parkCode: parkCode ?? null } }));
}

export function onOpenLogVisit(cb: (parkCode: string | null) => void) {
  const h = (e: Event) => cb((e as CustomEvent<{ parkCode: string | null }>).detail?.parkCode ?? null);
  window.addEventListener(OPEN_EVENT, h);
  return () => window.removeEventListener(OPEN_EVENT, h);
}
