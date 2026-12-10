import Link from "next/link";
import { ADMIN_RANGES, type AdminRange } from "@/lib/adminRange";

// Shared pieces for the v3 redesign admin pages (session 41): the page
// header, the range control, panels, stat tiles with a comparison against the
// prior period, and a sparkline. Sentence case, plain words, one left edge.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec 4" (or "Dec 4, 2025" with year) from YYYY-MM-DD, without a Date (no time-zone shift). */
export function dayLabel(day: string, withYear = false) {
  const [y, m, d] = day.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}${withYear ? `, ${y}` : ""}`;
}

/** A series bucket's label: "Dec 4" for a day, "Week of Dec 1" for a week. */
export function bucketLabel(bucket: string, unit: "day" | "week") {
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

/** 7 days / 30 days / 90 days / All time. Drives every number on the page via ?range=. */
export function RangeControl({ value, basePath }: { value: AdminRange; basePath: string }) {
  return (
    <div role="group" aria-label="Date range" style={{ display: "inline-flex", padding: 3, borderRadius: 11, background: "var(--surface-alt)", border: "0.5px solid var(--hairline)" }}>
      {ADMIN_RANGES.map(r => {
        const on = r.key === value;
        return (
          <Link
            key={r.key}
            href={`${basePath}?range=${r.key}`}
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
  return (
    <div style={{ fontSize: 12.5, fontWeight: 600, color: good ? "var(--status-good)" : "var(--destructive)", lineHeight: 1.35 }}>
      {up ? "↑" : "↓"} {f(cur)} <span style={{ color: "var(--ink-mute)", fontWeight: 500 }}>vs {f(prev)} {priorLabel}</span>
    </div>
  );
}

export function StatTile({ label, value, compare, href, children }: {
  label: string; value: React.ReactNode; compare?: React.ReactNode; href?: string; children?: React.ReactNode;
}) {
  const body = (
    <>
      <div style={{ fontSize: 13.5, color: "var(--ink-mute)", fontWeight: 550, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</div>
      <div style={{ fontSize: 27, fontWeight: 800, letterSpacing: "-0.02em", color: "var(--ink)", lineHeight: 1.15, margin: "3px 0 4px", fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {compare}
      {children}
    </>
  );
  const style: React.CSSProperties = {
    display: "block", minWidth: 0, background: "var(--surface)", border: "0.5px solid var(--hairline)",
    borderRadius: 14, padding: "14px 16px", boxShadow: "var(--shadow-card)", textDecoration: "none",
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
