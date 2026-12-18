'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { ChevronRight, ChevronDown } from 'lucide-react';

// An admin section whose header toggles the body open/closed. `headerRight`
// stays visible even when collapsed (a running total, a "view all" link) —
// `children` and `subtitle` both hide.
//
// v2.1 redesign (session 43): sentence-case titles on the admin Panel look, and
// inside <BareSections> (the admin dialogs) it drops the card and the toggle,
// so the same editors work as a page section or a dialog's body.

const Bare = createContext(false);

export function BareSections({ children }: { children: ReactNode }) {
  return <Bare.Provider value>{children}</Bare.Provider>;
}

export function CollapsibleCard({
  title, headerRight, subtitle, defaultOpen = true, children, cardClassName, id,
}: {
  title: ReactNode;
  headerRight?: ReactNode;
  subtitle?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  cardClassName?: string;
  id?: string;
}) {
  const bare = useContext(Bare);
  const [open, setOpen] = useState(defaultOpen);
  const Chevron = open ? ChevronDown : ChevronRight;

  if (bare) {
    return (
      <section id={id}>
        {/* With something on the right, leave room for the dialog's close X in that corner. */}
        <div className={`flex items-center justify-between gap-3 ${headerRight ? 'pr-8' : ''}`}>
          <h3 className="text-[15px] font-bold text-ink">{title}</h3>
          {headerRight}
        </div>
        {subtitle && <p className="mb-3 mt-1 text-[13px] text-ink-mute">{subtitle}</p>}
        <div className={subtitle ? '' : 'mt-3'}>{children}</div>
      </section>
    );
  }

  return (
    <section
      id={id}
      className={cardClassName ?? 'scroll-mt-20'}
      style={{ background: 'var(--surface)', border: '0.5px solid var(--hairline)', borderRadius: 16, boxShadow: 'var(--shadow-card)', padding: 20 }}
    >
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          aria-expanded={open}
        >
          <Chevron className="h-4 w-4 shrink-0 text-ink-mute" />
          <h2 className="truncate text-base font-bold text-ink">{title}</h2>
        </button>
        {headerRight}
      </div>
      {open && subtitle && <p className="mb-4 mt-1 text-[13px] text-ink-mute">{subtitle}</p>}
      {open && <div className={subtitle ? '' : 'mt-4'}>{children}</div>}
    </section>
  );
}
