"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { TeamStar } from "@/components/AdminStar";

// A popup list of people, each linking to their profile: who's been to a park,
// and the friends you have in common with someone. Like the app's
// FriendsVisitedSheet.

export interface Person { clerk_user_id: string; username: string | null; display_name: string | null; avatar_url: string | null }

export function PersonFace({ p, size, ring }: { p: Person; size: number; ring?: boolean }) {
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

export function PeopleDialog({ open, onOpenChange, title, groups }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Shown in order; empty groups are left out. A lone list needs no label. */
  groups: { label?: string; people: Person[] }[];
}) {
  const row = (p: Person) => (
    <Link
      key={p.clerk_user_id}
      href={p.username ? `/u/${p.username}` : "#"}
      onClick={() => onOpenChange(false)}
      className="pq-visitor-row"
      style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 20px", textDecoration: "none" }}
    >
      <PersonFace p={p} size={42} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}><span style={{ display: "block", fontSize: 15.5, fontWeight: 700, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.display_name || p.username || "Explorer"}</span><TeamStar username={p.username} size={14} /></span>
        {p.username && <span style={{ display: "block", fontSize: 13.5, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{p.username}</span>}
      </span>
      <ChevronRight size={16} style={{ color: "var(--ink-mute)" }} />
    </Link>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-y-auto rounded-[22px] border-[var(--hairline)] bg-[var(--surface)] p-0 sm:max-w-[420px]">
        <div style={{ padding: "20px 20px 6px" }}>
          <DialogTitle style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.5, color: "var(--ink)", paddingRight: 24 }}>{title}</DialogTitle>
        </div>
        <style>{`.pq-visitor-row:hover { background: color-mix(in srgb, var(--primary) 5%, transparent) }`}</style>
        <div style={{ paddingBottom: 12 }}>
          {groups.filter(g => g.people.length > 0).map((g, i) => (
            <div key={g.label ?? i}>
              {g.label && <div style={{ padding: "12px 20px 4px", fontSize: 13.5, fontWeight: 700, color: "var(--ink-mute)" }}>{g.label}</div>}
              {g.people.map(row)}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
