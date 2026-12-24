// Open the shell's Log a visit dialog from anywhere (v2.1 redesign, session
// 36: the post menu's "Log a visit here"), optionally for one park.
// DesktopShell listens; a page with its own LogVisitModal still can too.

const OPEN_EVENT = "pq:open-log-visit";

/** Filled in ahead of time: a friend's trip you were tagged on (its dates, and them as who came along). */
export interface LogVisitPrefill {
  start?: string | null;
  end?: string | null;
  startExact?: boolean;
  endExact?: boolean;
  yearOnly?: boolean;
  companions?: string[];
}

interface OpenDetail { parkCode: string | null; prefill?: LogVisitPrefill }

export function openLogVisit(parkCode?: string | null, prefill?: LogVisitPrefill) {
  window.dispatchEvent(new CustomEvent<OpenDetail>(OPEN_EVENT, { detail: { parkCode: parkCode ?? null, prefill } }));
}

export function onOpenLogVisit(cb: (parkCode: string | null, prefill?: LogVisitPrefill) => void) {
  const h = (e: Event) => {
    const d = (e as CustomEvent<OpenDetail>).detail;
    cb(d?.parkCode ?? null, d?.prefill);
  };
  window.addEventListener(OPEN_EVENT, h);
  return () => window.removeEventListener(OPEN_EVENT, h);
}
