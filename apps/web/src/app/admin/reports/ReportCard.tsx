"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash2, ShieldOff, Check } from "lucide-react";
import type { EnrichedReport } from "@parkquest/types";
import { REASON_LABEL, ago } from "@/components/admin/kit";

// One report in the v2.1 admin Reports queue (session 42). Remove content and
// Ban user take a second click to confirm; Dismiss doesn't.

type Action = "dismiss" | "remove_content" | "ban_user";

const btn = (tone: "plain" | "bad", armed = false): React.CSSProperties => ({
  display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 9, fontSize: 13, fontWeight: 650, cursor: "pointer",
  border: `0.5px solid ${tone === "bad" ? "color-mix(in srgb, var(--destructive) 45%, transparent)" : "var(--hairline)"}`,
  background: armed ? "var(--destructive)" : tone === "bad" ? "color-mix(in srgb, var(--destructive) 7%, var(--surface))" : "var(--surface)",
  color: armed ? "#fff" : tone === "bad" ? "var(--destructive)" : "var(--ink-soft)",
});

export function ReportCard({ r, first }: { r: EnrichedReport; first: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const open = r.status === "open";
  const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
  const created = iso(r.created_at);
  const reviewed = iso(r.reviewed_at);

  const act = async (a: Action) => {
    if (busy) return;
    if (a !== "dismiss" && armed !== a) {
      setArmed(a);
      setTimeout(() => setArmed(cur => (cur === a ? null : cur)), 4000);
      return;
    }
    setArmed(null);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/reports/${r.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: a }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "That didn’t work");
      setDone(a === "dismiss" ? "Dismissed" : a === "remove_content" ? "Content removed" : "User banned");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const what = r.target_type === "user" ? "Profile" : r.target_type === "post" ? "Post" : "Comment";

  return (
    <article style={{ padding: "16px 0", borderTop: first ? "none" : "0.5px solid var(--hairline-soft)", opacity: done ? 0.55 : 1 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>
          {what}
          {r.target_username && (
            <> by <Link href={`/admin/users/${encodeURIComponent(r.target_username)}`} className="pq-admin-person" style={{ color: "var(--ink)", textDecoration: "none" }}>@{r.target_username}</Link></>
          )}
          <span style={{ fontWeight: 600, color: "var(--destructive)" }}> · {REASON_LABEL[r.reason] ?? r.reason}</span>
        </div>
        <span style={{ fontSize: 12.5, color: "var(--ink-mute)" }}>{created ? ago(created) : ""}</span>
      </div>
      <div style={{ fontSize: 13.5, color: "var(--ink-mute)", marginTop: 2 }}>
        Reported by{" "}
        {r.reporter_username
          ? <Link href={`/admin/users/${encodeURIComponent(r.reporter_username)}`} className="pq-admin-person" style={{ color: "var(--ink-soft)", fontWeight: 600, textDecoration: "none" }}>@{r.reporter_username}</Link>
          : "someone without a profile"}
        {r.target_type === "post" && <> · <Link href={`/p/${r.target_id}`} style={{ color: "var(--primary)", fontWeight: 600, textDecoration: "none" }}>Open post</Link></>}
      </div>

      {(r.target_photos?.length || r.target_content) ? (
        <div style={{ display: "flex", gap: 10, marginTop: 10, alignItems: "flex-start" }}>
          {r.target_photos?.slice(0, 3).map((url, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={url} alt="" style={{ width: 72, height: 72, borderRadius: 10, objectFit: "cover", flexShrink: 0 }} />
          ))}
          {r.target_content && (
            <p style={{ margin: 0, flex: 1, minWidth: 0, padding: "9px 12px", borderRadius: 10, background: "var(--surface-alt)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.45, overflowWrap: "anywhere" }}>
              {r.target_content}
            </p>
          )}
        </div>
      ) : r.target_type !== "user" && !r.target_user_id ? (
        <p style={{ margin: "8px 0 0", fontSize: 13.5, color: "var(--ink-mute)" }}>The {what.toLowerCase()} is already gone.</p>
      ) : null}
      {r.details && <p style={{ margin: "8px 0 0", fontSize: 13.5, color: "var(--ink-soft)" }}>“{r.details}”</p>}

      {open && !done ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          <button type="button" disabled={busy} onClick={() => act("dismiss")} style={btn("plain")}><Check style={{ width: 14, height: 14 }} /> Dismiss</button>
          {r.target_type !== "user" && (
            <button type="button" disabled={busy} onClick={() => act("remove_content")} style={btn("bad", armed === "remove_content")}>
              <Trash2 style={{ width: 14, height: 14 }} /> {armed === "remove_content" ? `Click again to delete the ${what.toLowerCase()}` : `Remove ${what.toLowerCase()}`}
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => act("ban_user")} style={btn("bad", armed === "ban_user")}>
            <ShieldOff style={{ width: 14, height: 14 }} /> {armed === "ban_user" ? `Click again to ban${r.target_username ? ` @${r.target_username}` : ""}` : "Ban user"}
          </button>
          {error && <span style={{ alignSelf: "center", fontSize: 13, fontWeight: 600, color: "var(--destructive)" }}>{error}</span>}
        </div>
      ) : (
        <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--ink-mute)" }}>
          {done ?? (r.status === "dismissed" ? "Dismissed" : "Actioned")}
          {!done && reviewed ? ` ${ago(reviewed)}` : ""}
        </p>
      )}
    </article>
  );
}
