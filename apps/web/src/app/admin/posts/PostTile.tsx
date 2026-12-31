"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Trash2, Flag, Images } from "lucide-react";
import type { AdminPost } from "@/lib/adminPosts";
import { dayLabel, etDay } from "@/components/admin/kit";

// One post in the admin Posts grid (v2.1 redesign, session 42). Open and
// Delete show on hover (always on touch screens).

const btn: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 10px", borderRadius: 9, fontSize: 12.5, fontWeight: 650,
  border: "none", cursor: "pointer", textDecoration: "none", backdropFilter: "blur(8px)",
};

export function PostTile({ post }: { post: AdminPost }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/posts/${post.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn’t delete the post");
      setConfirm(false);
      setGone(true);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (gone) return null;

  return (
    <div className="pq-admin-post" style={{ minWidth: 0 }}>
      <div style={{ position: "relative", aspectRatio: "1", borderRadius: 12, overflow: "hidden", background: "var(--surface-alt)" }}>
        {post.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.photo} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        ) : (
          <div style={{ padding: 14, height: "100%", fontSize: 14, lineHeight: 1.45, color: "var(--ink-soft)", overflow: "hidden" }}>
            {post.badge ? <>Shared the <b style={{ color: "var(--ink)" }}>{post.badge}</b> badge</> : post.caption || <span style={{ color: "var(--ink-mute)" }}>{post.park ? `Logged ${post.park}` : "No photo or caption"}</span>}
          </div>
        )}
        {post.photo_count > 1 && (
          <span style={{ position: "absolute", top: 8, right: 8, display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 7px", borderRadius: 99, fontSize: 11.5, fontWeight: 650, color: "#fff", background: "rgba(0,0,0,0.45)" }}>
            <Images style={{ width: 12, height: 12 }} /> {post.photo_count}
          </span>
        )}
        {post.reports > 0 && (
          <span style={{ position: "absolute", top: 8, left: 8, display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 99, fontSize: 11.5, fontWeight: 700, color: "#fff", background: post.open_reports ? "var(--destructive)" : "rgba(0,0,0,0.45)" }}>
            <Flag style={{ width: 11, height: 11 }} /> {post.open_reports ? `${post.open_reports} open` : `${post.reports} resolved`}
          </span>
        )}
        <div className="pq-admin-post-actions" style={{ position: "absolute", inset: "auto 0 0 0", display: "flex", gap: 6, padding: 8, background: "linear-gradient(transparent, rgba(0,0,0,0.45))" }}>
          <Link href={`/p/${post.id}`} style={{ ...btn, background: "rgba(255,255,255,0.9)", color: "#1d1d1b" }}>
            <ExternalLink style={{ width: 13, height: 13 }} /> Open
          </Link>
          <button type="button" onClick={() => setConfirm(true)} style={{ ...btn, background: "rgba(255,255,255,0.9)", color: "#B3261E" }}>
            <Trash2 style={{ width: 13, height: 13 }} /> Delete
          </button>
        </div>
      </div>
      <div style={{ marginTop: 7, fontSize: 13, color: "var(--ink-soft)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {post.username ? (
          <Link href={`/admin/users/${encodeURIComponent(post.username)}`} className="pq-admin-person" style={{ color: "var(--ink)", fontWeight: 650, textDecoration: "none" }}>@{post.username}</Link>
        ) : "No profile"}
        {post.park && <span style={{ color: "var(--ink-mute)" }}> · {post.park}</span>}
      </div>
      <div style={{ fontSize: 12.5, color: "var(--ink-mute)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {dayLabel(etDay(post.created_at))} · {post.likes} {post.likes === 1 ? "like" : "likes"} · {post.comments} {post.comments === 1 ? "comment" : "comments"}
        {post.visibility && post.visibility !== "public" && ` · ${post.visibility === "friends" ? "Friends" : "Private"}`}
      </div>

      {confirm && (
        <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,0.45)" }} onClick={() => !busy && setConfirm(false)}>
          <div onClick={e => e.stopPropagation()} style={{ width: "100%", maxWidth: 380, borderRadius: 16, padding: 20, background: "var(--surface)", border: "0.5px solid var(--hairline)", boxShadow: "var(--shadow-panel, 0 10px 40px rgba(0,0,0,0.25))" }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 750, color: "var(--ink)" }}>Delete this post?</h2>
            <p style={{ margin: "8px 0 0", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.5 }}>
              {post.username ? `@${post.username}’s` : "This"} post and its likes and comments go for good. A visit it came from stays, with its photos.
            </p>
            {error && <p style={{ margin: "8px 0 0", fontSize: 13, fontWeight: 600, color: "var(--destructive)" }}>{error}</p>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button type="button" disabled={busy} onClick={() => setConfirm(false)} style={{ ...btn, backdropFilter: undefined, padding: "8px 14px", fontSize: 13.5, background: "var(--surface-alt)", color: "var(--ink-soft)" }}>Cancel</button>
              <button type="button" disabled={busy} onClick={remove} style={{ ...btn, backdropFilter: undefined, padding: "8px 14px", fontSize: 13.5, background: "var(--destructive)", color: "#fff", opacity: busy ? 0.6 : 1 }}>{busy ? "Deleting…" : "Delete post"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
