import { forwardRef } from 'react';
import { Check, ChevronDown, ChevronRight, ChevronUp, Flag, Loader2 } from 'lucide-react';

export type StatusState = 'loading' | 'ok' | 'warn' | 'bad';

const TONE: Record<StatusState, string> = {
  loading: 'var(--ink-mute)', ok: 'var(--status-good)', warn: 'var(--status-warning)', bad: 'var(--destructive)',
};

const RADIUS = 16;
const borderWidth = (state: StatusState) => (state === 'warn' || state === 'bad' ? 1.5 : 0.5);

/** The box around a StatusButton: tinted and outlined by how things are. */
export function statusCardStyle(state: StatusState): React.CSSProperties {
  const tone = TONE[state];
  const base = { borderRadius: RADIUS, boxShadow: 'var(--shadow-card)', minWidth: 0 };
  if (state === 'loading') return { ...base, background: 'var(--surface)', border: `${borderWidth(state)}px solid var(--hairline)` };
  if (state === 'ok') {
    return {
      ...base, background: `color-mix(in srgb, ${tone} 9%, var(--surface))`,
      border: `${borderWidth(state)}px solid color-mix(in srgb, ${tone} 30%, var(--hairline))`,
    };
  }
  return { ...base, background: `color-mix(in srgb, ${tone} 13%, var(--surface))`, border: `${borderWidth(state)}px solid ${tone}` };
}

/**
 * One of the full-width bars at the top of the dashboard (App health, Usage and
 * limits), like the app's StatusCard: green with a check while all is well, and
 * amber or red with a flag when something needs a look. With `expanded` it folds
 * open; without, it opens something else.
 */
export const StatusButton = forwardRef<HTMLButtonElement, {
  title: string; state: StatusState; status: string; line: string; expanded?: boolean;
} & React.ComponentPropsWithoutRef<'button'>>(function StatusButton({ title, state, status, line, expanded, ...rest }, ref) {
  const Face = state === 'ok' ? Check : Flag;
  const Arrow = expanded === undefined ? ChevronRight : expanded ? ChevronUp : ChevronDown;
  // The hover highlight follows the inside of the box's border exactly, and ends
  // straight across when the box is open below it.
  const inner = RADIUS - borderWidth(state);
  return (
    <button
      type="button"
      {...rest}
      ref={ref}
      {...(expanded === undefined ? {} : { 'aria-expanded': expanded })}
      className="flex w-full min-w-0 cursor-pointer items-center gap-3 px-5 py-3 text-left text-ink transition-colors hover:bg-ink/5"
      style={{ borderRadius: expanded ? `${inner}px ${inner}px 0 0` : inner }}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
        style={{ background: state === 'loading' ? undefined : TONE[state], color: 'var(--surface)' }}
      >
        {state === 'loading'
          ? <Loader2 aria-hidden className="h-5 w-5 animate-spin text-ink-mute" />
          : <Face aria-hidden className="h-5 w-5" strokeWidth={state === 'ok' ? 3 : 2.4} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold">{title}</span>
        <span className="block text-[13px] text-ink-mute" suppressHydrationWarning>{line}</span>
      </span>
      <span className="shrink-0 text-[15px] font-bold" style={{ color: TONE[state] }}>{status}</span>
      <Arrow aria-hidden className="h-4 w-4 shrink-0 text-ink-mute" />
    </button>
  );
});
