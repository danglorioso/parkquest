"use client";

import { openAuth } from "@/lib/authModal.client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { TeamStar } from "@/components/AdminStar";

// "Maya & Jon and 3 others have visited" on the web park page (v2.1 redesign,
// session 34; design doc: the friends row with up to 3 faces plus a "+N"
// circle). Friends first, then others with a public visit; clicking opens
// everyone, friends then the community, as the app's popup does.

interface Person { clerk_user_id: string; username: string | null; display_name: string | null; avatar_url: string | null }
interface Visitors { friends: Person[]; others?: Person[]; visitor_count?: number }

const firstName = (p: Person) => (p.display_name ?? p.username ?? "").trim().split(/\s+/)[0];

/** The app's wording (apps/mobile/app/park/[id].tsx visitedLine). */
function visitedLine(friends: Person[], total: number) {
  const named = friends.slice(0, 2).map(firstName).filter(Boolean);
  if (!named.length) return `${total} ParkQuest ${total === 1 ? "member has" : "members have"} visited`;
  const rest = total - named.length;
  const names = named.join(" & ");
  if (rest <= 0) return `${names} ${named.length === 1 ? "has" : "have"} visited`;
  return `${names} and ${rest} ${rest === 1 ? "other" : "others"} have visited`;
}

function Face({ p, size, ring }: { p: Person; size: number; ring?: boolean }) {
  const name = p.display_name || p.username || "?";
  const style: React.CSSProperties = {
    width: size, height: size, borderRadius: "50%", flexShrink: 0, objectFit: "cover",
    border: ring ? "2px solid var(--bg)" : "none",
  };
  return p.avatar_url
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={p.avatar_url} alt="" style={style} />
    : (
      <span style={{ ...style, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "var(--primary)", color: "#FFFBF1", fontSize: size * 0.38, fontWeight: 800 }}>
        {name[0]?.toUpperCase()}
      </span>
    );
}

export function VisitorsRow({ parkCode, signedOut = false }: { parkCode: string; signedOut?: boolean }) {
  const [data, setData] = useState<Visitors | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    fetch(`/api/parks/${parkCode}/visitors`)
      .then(r => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => {});
  }, [parkCode]);

  if (!data) return null;
  const friends = data.friends ?? [];
  const others = data.others ?? [];
  const people = [...friends, ...others];
  const total = Math.max(data.visitor_count ?? 0, people.length);
  if (!total) return null;
  // Signed out: the count only, no faces or names (v2.1 redesign, session 39).
  if (signedOut) {
    return (
      <p style={{ fontSize: 15, lineHeight: "21px", color: "var(--ink-soft)", margin: 0 }}>
        {total === 1 ? "1 ParkQuest member has" : `${total} ParkQuest members have`} visited.{" "}
        <button type="button" onClick={() => openAuth("signup")} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 15, fontWeight: 700, color: "var(--primary)" }}>
          Sign up
        </button>{" "}to see if your friends have.
      </p>
    );
  }
  const faces = people.slice(0, 3);
  const extra = total - faces.length;

  const row = (p: Person) => (
    <Link
      key={p.clerk_user_id}
      href={p.username ? `/u/${p.username}` : "#"}
      onClick={() => setOpen(false)}
      className="pq-visitor-row"
      style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 20px", textDecoration: "none" }}
    >
      <Face p={p} size={42} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}><span style={{ display: "block", fontSize: 15.5, fontWeight: 700, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.display_name || p.username || "Explorer"}</span><TeamStar username={p.username} size={14} /></span>
        {p.username && <span style={{ display: "block", fontSize: 13.5, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{p.username}</span>}
      </span>
      <ChevronRight size={16} style={{ color: "var(--ink-mute)" }} />
    </Link>
  );

  return (
    <>
      <button
        onClick={() => people.length && setOpen(true)}
        style={{
          display: "flex", alignItems: "center", gap: 12, width: "100%", background: "none", border: 0,
          padding: 0, cursor: people.length ? "pointer" : "default", fontFamily: "inherit", textAlign: "left",
        }}
      >
        <span style={{ display: "flex" }}>
          {faces.map((p, i) => <span key={p.clerk_user_id} style={{ marginLeft: i ? -8 : 0 }}><Face p={p} size={32} ring /></span>)}
          {extra > 0 && (
            <span style={{
              marginLeft: faces.length ? -8 : 0, width: 32, height: 32, borderRadius: "50%", border: "2px solid var(--bg)",
              background: "var(--surface-alt)", color: "var(--ink-soft)", fontSize: 12.5, fontWeight: 800,
              display: "inline-flex", alignItems: "center", justifyContent: "center",
            }}>+{extra}</span>
          )}
        </span>
        <span style={{ fontSize: 15, color: "var(--ink-soft)" }}>{visitedLine(friends, total)}</span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[80vh] overflow-y-auto rounded-[22px] border-[var(--hairline)] bg-[var(--surface)] p-0 sm:max-w-[420px]">
          <div style={{ padding: "20px 20px 6px" }}>
            <DialogTitle style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.5, color: "var(--ink)" }}>Who&apos;s been here</DialogTitle>
          </div>
          <style>{`.pq-visitor-row:hover { background: color-mix(in srgb, var(--primary) 5%, transparent) }`}</style>
          <div style={{ paddingBottom: 12 }}>
            {friends.length > 0 && (
              <>
                <div style={{ padding: "12px 20px 4px", fontSize: 13.5, fontWeight: 700, color: "var(--ink-mute)" }}>Friends</div>
                {friends.map(row)}
              </>
            )}
            {others.length > 0 && (
              <>
                <div style={{ padding: "12px 20px 4px", fontSize: 13.5, fontWeight: 700, color: "var(--ink-mute)" }}>From the community</div>
                {others.map(row)}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
