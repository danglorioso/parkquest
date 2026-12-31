import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { ADMIN_RANGES, type DashboardRange } from "@/lib/adminRange";

// Shared pieces for the v2.1 redesign admin pages (session 41): the page
// header, the range control, panels, stat tiles with a comparison against the
// prior period, and a sparkline. Sentence case, plain words, one left edge.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec 4" (or "Dec 4, 2025" with year) from YYYY-MM-DD, without a Date (no time-zone shift). */
export function dayLabel(day: string, withYear = false) {
  const [y, m, d] = day.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}${withYear ? `, ${y}` : ""}`;
}

/** A comparison's fallback when there's no prior period: "Since midnight" for today, or "Since Dec 1, 2026". */
export function rangeSince(b: { range: string; start: string }) {
  return b.range === "today" ? "Since midnight" : `Since ${dayLabel(b.start, true)}`;
}

/** "3 pm" for an Eastern hour, 0 to 23. */
export function hourLabel(h: number) {
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "am" : "pm"}`;
}

/** A series bucket's label: "Dec 4" for a day, "Week of Dec 1" for a week, "3–4 pm" for an hour ("15"). */
export function bucketLabel(bucket: string, unit: "day" | "week" | "hour") {
  if (unit === "hour") {
    const h = Number(bucket);
    const [a, ap] = hourLabel(h).split(" ");
    const [b, bp] = hourLabel((h + 1) % 24).split(" ");
    return ap === bp ? `${a}–${b} ${bp}` : `${a} ${ap}–${b} ${bp}`;
  }
  return unit === "week" ? `Week of ${dayLabel(bucket)}` : dayLabel(bucket);
}

export const fmt = (n: number) => n.toLocaleString("en-US");

export function AdminPageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 14, marginBottom: 22 }}>
      <div style={{ minWidth: 0 }}>
        <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-0.02em", color: "var(--ink)", margin: 0, lineHeight: 1.15 }}>{title}</h1>
        {subtitle && <p style={{ margin: "5px 0 0", fontSize: 14.5, color: "var(--ink-mute)" }}>{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

/** 7 days / 30 days / 90 days / All time (the dashboard adds Today). Drives every number on the page via ?range=. */
export function RangeControl({ value, basePath, query = "", ranges = ADMIN_RANGES }: {
  value: DashboardRange; basePath: string; /** Other params to keep, "&type=posts". */ query?: string;
  ranges?: readonly { key: DashboardRange; label: string }[];
}) {
  return (
    <div role="group" aria-label="Date range" style={{ display: "inline-flex", padding: 3, borderRadius: 11, background: "var(--surface-alt)", border: "0.5px solid var(--hairline)" }}>
      {ranges.map(r => {
        const on = r.key === value;
        return (
          <Link
            key={r.key}
            href={`${basePath}?range=${r.key}${query}`}
            scroll={false}
            aria-current={on ? "true" : undefined}
            style={{
              padding: "5px 12px", borderRadius: 8, fontSize: 13.5, fontWeight: on ? 700 : 500, whiteSpace: "nowrap",
              color: on ? "var(--ink)" : "var(--ink-mute)", textDecoration: "none",
              background: on ? "var(--surface)" : "transparent",
              boxShadow: on ? "0 1px 3px rgba(0,0,0,0.10)" : "none",
            }}
          >
            {r.label}
          </Link>
        );
      })}
    </div>
  );
}

export function Panel({ title, sub, action, children, style }: {
  title?: React.ReactNode; sub?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; style?: React.CSSProperties;
}) {
  return (
    <section
      style={{
        background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 16,
        boxShadow: "var(--shadow-card)", padding: 20, minWidth: 0, ...style,
      }}
    >
      {(title || action) && (
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: sub ? 2 : 14 }}>
          {title && <h2 style={{ margin: 0, fontSize: 16, fontWeight: 750, color: "var(--ink)" }}>{title}</h2>}
          {action}
        </div>
      )}
      {sub && <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--ink-mute)" }}>{sub}</p>}
      {children}
    </section>
  );
}

export function PanelLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} style={{ fontSize: 13.5, fontWeight: 650, color: "var(--primary)", textDecoration: "none", whiteSpace: "nowrap" }}>
      {children}
    </Link>
  );
}

export interface CompareProps {
  cur: number | null;
  prev: number | null;
  /** "prior 30 days"; null for all time. */
  priorLabel: string | null;
  /** Shown when there's nothing to compare with ("Since Jun 7, 2026"). */
  fallback?: string;
  /** Whether a rise is good news (false for reports). */
  goodWhenUp?: boolean;
  /** "+21 vs +17": for counts of things added. */
  plus?: boolean;
  /** Percent values ("1.3%"). */
  percent?: boolean;
}

/** "↑ +21 vs +17 prior 30 days", colored by whether the change is good. */
export function Comparison({ cur, prev, priorLabel, fallback, goodWhenUp = true, plus, percent }: CompareProps) {
  const muted: React.CSSProperties = { fontSize: 12.5, color: "var(--ink-mute)", fontWeight: 500 };
  if (cur == null || prev == null || !priorLabel) {
    return fallback ? <div style={muted}>{fallback}</div> : null;
  }
  const f = (n: number) => (percent ? `${n.toFixed(1)}%` : `${plus && n > 0 ? "+" : ""}${fmt(n)}`);
  if (cur === prev) return <div style={muted}>{`Same as ${priorLabel}`}</div>;
  const up = cur > prev;
  const good = up === goodWhenUp;
  // Something added is good news even when it's fewer than last time: only the arrow turns red.
  const gained = !!plus && goodWhenUp && cur > 0;
  return (
    <div style={{ fontSize: 12.5, fontWeight: 600, color: good ? "var(--status-good)" : "var(--destructive)", lineHeight: 1.35 }}>
      {up ? "↑" : "↓"} <span style={gained ? { color: "var(--status-good)" } : undefined}>{f(cur)}</span> <span style={{ color: "var(--ink-mute)", fontWeight: 500 }}>vs {f(prev)} {priorLabel}</span>
    </div>
  );
}

/** `alert` turns the tile red, for something waiting on an admin. */
export function StatTile({ label, value, compare, href, alert, children }: {
  label: string; value: React.ReactNode; compare?: React.ReactNode; href?: string; alert?: boolean; children?: React.ReactNode;
}) {
  const body = (
    <>
      <div style={{ fontSize: 13.5, color: alert ? "var(--destructive)" : "var(--ink-mute)", fontWeight: alert ? 700 : 550, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {alert && <TriangleAlert aria-hidden style={{ display: "inline", width: 15, height: 15, marginRight: 5, verticalAlign: "-2px" }} strokeWidth={2.4} />}
        {label}
      </div>
      <div style={{ fontSize: 27, fontWeight: 800, letterSpacing: "-0.02em", color: alert ? "var(--destructive)" : "var(--ink)", lineHeight: 1.15, margin: "3px 0 4px", fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {compare}
      {children}
    </>
  );
  const style: React.CSSProperties = {
    display: "block", minWidth: 0,
    background: alert ? "color-mix(in srgb, var(--destructive) 11%, var(--surface))" : "var(--surface)",
    border: alert ? "1.5px solid var(--destructive)" : "0.5px solid var(--hairline)",
    borderRadius: 14, padding: alert ? "13px 15px" : "14px 16px", boxShadow: "var(--shadow-card)", textDecoration: "none",
  };
  return href ? <Link href={href} className="pq-admin-tile" style={style}>{body}</Link> : <div style={style}>{body}</div>;
}

/** A small line with a soft fill. Values are drawn as given; nulls break the line. */
export function Sparkline({ values, height = 34, color = "var(--primary)" }: { values: (number | null)[]; height?: number; color?: string }) {
  const w = 100;
  const n = values.length;
  const max = Math.max(1, ...values.map(v => v ?? 0));
  if (n < 2) return <div style={{ height }} />;
  const x = (i: number) => (i / (n - 1)) * w;
  const y = (v: number) => height - 2 - (v / max) * (height - 6);
  const pts = values.map((v, i) => (v == null ? null : `${x(i).toFixed(2)},${y(v).toFixed(2)}`));
  const line = pts.filter(Boolean).join(" ");
  const area = `0,${height} ${values.map((v, i) => `${x(i).toFixed(2)},${y(v ?? 0).toFixed(2)}`).join(" ")} ${w},${height}`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" style={{ display: "block", width: "100%", height, marginTop: 8 }} aria-hidden>
      <polygon points={area} fill={color} opacity={0.09} />
      <polyline points={line} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** A row of filter chips with counts. The selected one takes the admin gold. */
export function Chips({ items, label }: { items: { key: string; label: string; count?: number; href: string; on: boolean }[]; label: string }) {
  return (
    <nav aria-label={label} style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
      {items.map(c => (
        <Link
          key={c.key}
          href={c.href}
          scroll={false}
          aria-current={c.on ? "true" : undefined}
          style={{
            display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 999, fontSize: 13.5,
            fontWeight: c.on ? 700 : 550, textDecoration: "none", whiteSpace: "nowrap",
            color: c.on ? "var(--admin-gold-ink)" : "var(--ink-soft)",
            background: c.on ? "color-mix(in srgb, var(--admin-gold) 17%, transparent)" : "var(--surface)",
            border: `0.5px solid ${c.on ? "color-mix(in srgb, var(--admin-gold) 55%, transparent)" : "var(--hairline)"}`,
          }}
        >
          {c.label}
          {c.count != null && <span style={{ fontWeight: 600, color: c.on ? "var(--admin-gold-ink)" : "var(--ink-mute)", fontVariantNumeric: "tabular-nums" }}>{fmt(c.count)}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** The 4–6 tile strip every admin section opens with. */
export function StatStrip({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{children}</div>;
}

const ET_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
/** The Eastern day of an ISO timestamp, as YYYY-MM-DD. */
export const etDay = (iso: string) => ET_DAY.format(new Date(iso));

const ET_TIME = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });

/** "3:41 pm" Eastern, from an ISO timestamp. */
export function etTime(iso: string) {
  return ET_TIME.format(new Date(iso)).replace(" AM", " am").replace(" PM", " pm");
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Today", "Yesterday" or "Wed, Dec 9" for a YYYY-MM-DD day, given today's. */
export function dayHeading(day: string, today: string) {
  if (day === today) return "Today";
  const [y, m, d] = day.split("-").map(Number);
  const t = Date.UTC(y, m - 1, d);
  const [ty, tm, td] = today.split("-").map(Number);
  const diff = Math.round((Date.UTC(ty, tm - 1, td) - t) / 86_400_000);
  if (diff === 1) return "Yesterday";
  return `${DOW[new Date(t).getUTCDay()]}, ${dayLabel(day, y !== ty)}`;
}

/** "3m ago", "5h ago", "4d ago", then "Dec 4". */
export function ago(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  const d = Math.floor(s / 86400);
  return d < 30 ? `${d}d ago` : dayLabel(iso.slice(0, 10));
}

/** "A", "A and B", "A, B and C". */
export function listOf(items: string[]) {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** A round photo, or initials on the soft surface. */
export function PersonAvatar({ url, name, size = 32 }: { url?: string | null; name?: string | null; size?: number }) {
  const initials = (name ?? "?").split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return (
    <span
      style={{
        width: size, height: size, borderRadius: "50%", overflow: "hidden", flexShrink: 0, background: "var(--surface-alt)",
        display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.36, fontWeight: 700, color: "var(--ink-mute)",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : initials}
    </span>
  );
}

export type PillTone = "good" | "info" | "warn" | "bad" | "plain";

const PILL: Record<PillTone, string> = {
  good: "var(--status-good)", info: "var(--primary)", warn: "var(--status-warning)", bad: "var(--destructive)", plain: "var(--ink-mute)",
};

/** A small status pill ("Active", "Suspended"). */
export function StatusPill({ tone, children }: { tone: PillTone; children: React.ReactNode }) {
  const c = PILL[tone];
  return (
    <span
      style={{
        display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 9px", borderRadius: 999, fontSize: 12, fontWeight: 650, whiteSpace: "nowrap",
        color: c, background: `color-mix(in srgb, ${c} 12%, transparent)`,
      }}
    >
      {children}
    </span>
  );
}

/** A thin horizontal meter. */
export function Meter({ value, max, color = "var(--primary)", width = "100%" }: { value: number; max: number; color?: string; width?: number | string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <span style={{ display: "block", width, height: 5, borderRadius: 99, background: "var(--surface-alt)", overflow: "hidden" }}>
      <span style={{ display: "block", width: `${pct}%`, height: "100%", borderRadius: 99, background: color }} />
    </span>
  );
}

/** One bar split into parts, with a legend under it. Shades of one color, not a rainbow. */
export function SplitBar({ parts, color = "var(--primary)" }: { parts: { label: string; value: number }[]; color?: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const shades = [100, 62, 34, 16];
  const pct = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  return (
    <div>
      <div style={{ display: "flex", height: 12, borderRadius: 99, overflow: "hidden", background: "var(--surface-alt)", gap: 2 }}>
        {parts.map((p, i) => p.value > 0 && (
          <span key={p.label} title={`${p.label} · ${fmt(p.value)}`} style={{ width: `${pct(p.value)}%`, background: `color-mix(in srgb, ${color} ${shades[i] ?? 10}%, var(--surface-alt))` }} />
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 22px", marginTop: 10 }}>
        {parts.map((p, i) => (
          <span key={p.label} style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13.5, color: "var(--ink-soft)" }}>
            <span style={{ width: 9, height: 9, borderRadius: 3, background: `color-mix(in srgb, ${color} ${shades[i] ?? 10}%, var(--surface-alt))` }} />
            {p.label}
            <b style={{ color: "var(--ink)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{fmt(p.value)}</b>
            <span style={{ color: "var(--ink-mute)" }}>{total > 0 ? `${Math.round(pct(p.value))}%` : ""}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

const PIE_COLORS = ["var(--primary)", "var(--accent)", "var(--accent-2)", "#6E94AD", "#A98A6E"];

/** A slice from one share of the circle to another (0 to 1, clockwise from the top), in a 100 × 100 box. */
function slicePath(from: number, to: number) {
  const at = (t: number) => `${(50 + 50 * Math.sin(t * 2 * Math.PI)).toFixed(3)} ${(50 - 50 * Math.cos(t * 2 * Math.PI)).toFixed(3)}`;
  return `M50 50L${at(from)}A50 50 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(to)}Z`;
}

/** A pie with its counts and shares: under it on a phone, beside it on wider screens. `muted` parts ("Not recorded") are gray. */
export function Pie({ parts, label, narrow }: {
  parts: { label: string; value: number; muted?: boolean }[]; label: string;
  /** In a narrow column on wide screens: keeps the list under the pie there. */
  narrow?: boolean;
}) {
  const MUTED = "color-mix(in srgb, var(--ink-mute) 38%, var(--surface))";
  const total = parts.reduce((s, p) => s + p.value, 0);
  let hue = 0;
  let from = 0;
  const slices = parts.map(p => {
    const share = total > 0 ? p.value / total : 0;
    const s = { ...p, share, from, color: p.muted ? MUTED : PIE_COLORS[hue++ % PIE_COLORS.length] };
    from += share;
    return s;
  });
  return (
    <div className={`flex flex-col items-center gap-4 md:flex-row md:gap-7 ${narrow ? 'lg:flex-col lg:gap-4' : ''}`}>
      <svg viewBox="-1 -1 102 102" role="img" aria-label={label} className="w-full max-w-[132px] shrink-0 md:w-[148px] md:max-w-none">
        {total === 0 && <circle cx={50} cy={50} r={50} fill="var(--surface-alt)" />}
        {slices.filter(s => s.value > 0).map(s => {
          const tip = <title>{`${s.label}: ${fmt(s.value)}, ${Math.round(s.share * 100)}%`}</title>;
          return s.share === 1
            ? <circle key={s.label} cx={50} cy={50} r={50} fill={s.color}>{tip}</circle>
            : <path key={s.label} d={slicePath(s.from, s.from + s.share)} fill={s.color} stroke="var(--surface)" strokeWidth={1.2} strokeLinejoin="round">{tip}</path>;
        })}
      </svg>
      <div style={{ width: "100%", maxWidth: 280, display: "flex", flexDirection: "column", gap: 7 }}>
        {slices.map(s => (
          <div key={s.label} style={{ display: "flex", alignItems: "baseline", gap: 7, fontSize: 13.5, lineHeight: 1.3, color: "var(--ink-soft)" }}>
            <span style={{ width: 9, height: 9, borderRadius: 3, flexShrink: 0, background: s.color }} />
            <span style={{ flex: 1, minWidth: 0 }}>{s.label}</span>
            <b style={{ color: "var(--ink)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{fmt(s.value)}</b>
            <span style={{ color: "var(--ink-mute)", width: 34, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{total > 0 ? `${Math.round(s.share * 100)}%` : ""}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** How a report's reason reads. */
export const REASON_LABEL: Record<string, string> = {
  spam: "Spam", harassment: "Harassment", inappropriate: "Inappropriate", impersonation: "Impersonation",
  misleading: "Misleading or fake", blocked: "Blocked by someone", other: "Other",
};

/** A 1–5 average as five dots ("crowd", "difficulty"). */
export function Dots({ value, label }: { value: number | null; label: string }) {
  if (value == null) return <span style={{ color: "var(--ink-mute)" }}>—</span>;
  const filled = Math.round(value);
  return (
    <span title={`${label} ${value.toFixed(1)} of 5`} aria-label={`${label} ${value.toFixed(1)} of 5`} style={{ display: "inline-flex", gap: 3 }}>
      {[1, 2, 3, 4, 5].map(i => (
        <span key={i} style={{ width: 7, height: 7, borderRadius: 99, background: i <= filled ? "var(--ink-soft)" : "var(--surface-alt)", border: i <= filled ? "none" : "0.5px solid var(--hairline)" }} />
      ))}
    </span>
  );
}
