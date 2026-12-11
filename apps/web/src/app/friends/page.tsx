"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { MoreHorizontal, RefreshCw, Search, Share, UserX, X } from "lucide-react";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { Avatar, relTime } from "@/components/PostCard";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ToastProvider";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TeamStar } from "@/components/AdminStar";

// Friends on the web (v3 redesign, session 38), the app's Friends screen
// (apps/mobile/app/(tabs)/profile/friends.tsx) as a full page: "Your people
// / Friends" with the counts and Invite, a search field (filters your
// friends and finds anyone by name or @handle), then Requests (Decline and
// Accept), People you may know (Add friend → Requested, ✕ to hide) and your
// friends as a plain list sorted by latest activity ("Logged Olympic · 2d",
// green when live, "In Grand Teton now"). Unfriend is in each row's ···
// menu and asks first. Refresh stands in for the app's pull to refresh.

const INVITE_URL = "https://parkquest.me/download";
const MAX_SUGGESTIONS = 8;

interface FriendUser {
  clerk_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  friends_since: string | null;
  parks_visited?: number;
  parks_total?: number;
  latest?: { park_name: string; logged_at: string | null; visited_date: string | null; end_date: string | null } | null;
}

interface PendingUser {
  friendship_id: number;
  clerk_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  shared_parks?: number;
  mutual_friends?: number;
  mutual_friend?: { username: string; display_name: string | null } | null;
}

interface SuggestedUser {
  clerk_user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  mutual_friends: number;
  shared_parks: number;
  visit_count: number;
}

interface SearchUser { clerk_user_id: string; username: string; display_name: string | null; avatar_url: string | null }

const nameOf = (u: { display_name: string | null; username: string | null }) =>
  u.display_name || (u.username ? `@${u.username}` : "Explorer");

/** "Maya Rivera" → "Maya R." */
function shortName(u: { display_name: string | null; username: string | null }) {
  const parts = (u.display_name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return u.username ? `@${u.username}` : "a friend";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
}

const shortPark = (name: string) => name.replace(/\s+National( and State)? Parks?(\s+(&|and)\s+Preserve)?$/, "");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const DAY = 86400000;

/** "In Grand Teton now" while a visit is happening, else "Logged Olympic · 2d". */
function activityLine(f: FriendUser): { text: string; live: boolean } {
  const l = f.latest;
  if (!l) {
    return {
      text: f.friends_since
        ? `Friends since ${new Date(f.friends_since).toLocaleDateString("en-US", { month: "short", year: "numeric" })}`
        : "No visits shared yet",
      live: false,
    };
  }
  const now = Date.now();
  const start = l.visited_date ? new Date(l.visited_date).getTime() : NaN;
  const end = l.end_date ? new Date(l.end_date).getTime() + DAY : start + DAY;
  if (start <= now && now < end) return { text: `In ${shortPark(l.park_name)} now`, live: true };
  return { text: `Logged ${shortPark(l.park_name)}${l.logged_at ? ` · ${relTime(l.logged_at)}` : ""}`, live: false };
}

function requestReason(r: PendingUser) {
  const bits: string[] = [];
  if (r.shared_parks) bits.push(`${plural(r.shared_parks, "park")} in common`);
  if (r.mutual_friend) {
    const more = (r.mutual_friends ?? 1) - 1;
    bits.push(`Friends with ${shortName(r.mutual_friend)}${more > 0 ? ` and ${plural(more, "other")}` : ""}`);
  }
  return bits.join(" · ") || "Wants to be friends";
}

function suggestionReason(u: SuggestedUser) {
  const bits: string[] = [];
  if (u.mutual_friends) bits.push(`${plural(u.mutual_friends, "friend")} in common`);
  if (u.shared_parks) bits.push(`${plural(u.shared_parks, "park")} in common`);
  if (!bits.length && u.visit_count) bits.push(`${plural(u.visit_count, "park")} visited`);
  return bits.join(" · ") || "New to ParkQuest";
}

export default function FriendsPage() {
  const { isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const { toast } = useToast();
  const [friends, setFriends] = useState<FriendUser[] | null>(null);
  const [incoming, setIncoming] = useState<PendingUser[]>([]);
  const [outgoing, setOutgoing] = useState<PendingUser[]>([]);
  const [suggested, setSuggested] = useState<SuggestedUser[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [handled, setHandled] = useState<Set<number>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [unfriending, setUnfriending] = useState<FriendUser | null>(null);

  useEffect(() => {
    if (isLoaded && !isSignedIn) router.replace("/sign-in?redirect=/friends");
  }, [isLoaded, isSignedIn, router]);

  const loadAll = useCallback(async () => {
    const get = (path: string) => fetch(path).then(r => (r.ok ? r.json() : [])).catch(() => []);
    const [fr, inc, out, sug] = await Promise.all([
      get("/api/friends?type=friends"),
      get("/api/friends?type=pending_incoming"),
      get("/api/friends?type=pending_outgoing"),
      get(`/api/users/suggestions?limit=${MAX_SUGGESTIONS}`),
    ]);
    setFriends(Array.isArray(fr) ? fr : []);
    setIncoming(Array.isArray(inc) ? inc : []);
    setOutgoing(Array.isArray(out) ? out : []);
    setSuggested(Array.isArray(sug) ? sug : []);
  }, []);

  useEffect(() => { if (isSignedIn) loadAll(); }, [isSignedIn, loadAll]);

  const refresh = async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
    toast("Up to date");
  };

  // Anyone by name or @handle, while typing.
  useEffect(() => {
    const q = query.trim();
    if (!q) { setResults([]); setSearching(false); return; }
    setSearching(true);
    const t = setTimeout(() => {
      fetch(`/api/users?search=${encodeURIComponent(q)}&limit=12`)
        .then(r => (r.ok ? r.json() : []))
        .then(setResults)
        .catch(() => {})
        .finally(() => setSearching(false));
    }, 280);
    return () => clearTimeout(t);
  }, [query]);

  const withBusy = async (key: string, fn: () => Promise<void>) => {
    if (busy.has(key)) return;
    setBusy(s => new Set(s).add(key));
    try { await fn(); } finally { setBusy(s => { const n = new Set(s); n.delete(key); return n; }); }
  };

  const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  const addFriend = (userId: string) => withBusy(userId, async () => {
    const res = await fetch("/api/friends", json("POST", { userId })).catch(() => null);
    if (res?.ok) setSent(s => new Set(s).add(userId));
    else toast("Could not send the request. Try again.", "error");
  });

  const respond = (r: PendingUser, action: "accept" | "reject") => withBusy(`req-${r.friendship_id}`, async () => {
    const res = await fetch("/api/friends", json("PATCH", { friendshipId: r.friendship_id, action })).catch(() => null);
    if (!res?.ok) { toast("Something went wrong. Try again.", "error"); return; }
    setHandled(s => new Set(s).add(r.friendship_id));
    if (action === "accept") {
      toast(`You and ${nameOf(r).split(" ")[0]} are now friends`);
      loadAll();
    }
  });

  const unfriend = (f: FriendUser) => withBusy(f.clerk_user_id, async () => {
    const res = await fetch(`/api/friends?userId=${encodeURIComponent(f.clerk_user_id)}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) setFriends(list => (list ?? []).filter(x => x.clerk_user_id !== f.clerk_user_id));
    else toast("Could not unfriend. Try again.", "error");
  });

  const invite = async () => {
    const text = `I've been using ParkQuest to log my national park trips. Come join me: ${INVITE_URL}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast("Invite link copied"); }
    } catch { /* dismissed */ }
  };

  const q = query.trim().toLowerCase();
  const friendIds = useMemo(() => new Set((friends ?? []).map(f => f.clerk_user_id)), [friends]);
  const outgoingIds = useMemo(() => new Set(outgoing.map(o => o.clerk_user_id)), [outgoing]);
  const requests = incoming.filter(r => !handled.has(r.friendship_id));
  // Most recent activity first; friends with none, by name.
  const sortedFriends = useMemo(() => [...(friends ?? [])].sort((a, b) => {
    const at = a.latest?.logged_at ?? "", bt = b.latest?.logged_at ?? "";
    if (at !== bt) return bt.localeCompare(at);
    return nameOf(a).localeCompare(nameOf(b));
  }), [friends]);
  const shownFriends = q ? sortedFriends.filter(f => `${f.display_name ?? ""} ${f.username}`.toLowerCase().includes(q)) : sortedFriends;
  const people = results.filter(u => !friendIds.has(u.clerk_user_id));
  const suggestions = suggested.filter(u => !hidden.has(u.clerk_user_id) && !friendIds.has(u.clerk_user_id));
  const waiting = new Set([...outgoingIds, ...sent]).size;
  const countLine = friends == null ? " " : [plural(friends.length, "friend"), requests.length ? plural(requests.length, "request") : null].filter(Boolean).join(" · ");

  const pill = (userId: string) => {
    const requested = sent.has(userId) || outgoingIds.has(userId);
    return (
      <button
        type="button"
        disabled={requested || busy.has(userId)}
        onClick={e => { e.preventDefault(); e.stopPropagation(); if (!requested) addFriend(userId); }}
        style={{
          height: 34, padding: "0 14px", borderRadius: 17, cursor: requested ? "default" : "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 700, whiteSpace: "nowrap",
          border: requested ? "0.5px solid var(--hairline)" : "none", background: requested ? "var(--surface)" : "var(--visited)", color: requested ? "var(--ink-soft)" : "#FFFFFF",
          opacity: busy.has(userId) ? 0.6 : 1,
        }}
      >
        {requested ? "Requested" : "Add friend"}
      </button>
    );
  };

  return (
    <DesktopShell>
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "28px 32px 56px" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-mute)" }}>Your people</div>
            <h1 style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.9, color: "var(--ink)", margin: "2px 0 0" }}>Friends</h1>
            <div style={{ fontSize: 15, color: "var(--ink-soft)", marginTop: 2 }}>{countLine}</div>
          </div>
          <button type="button" onClick={refresh} disabled={refreshing} aria-label="Refresh" title="Check for new friends" style={roundBtn}>
            <RefreshCw size={16} strokeWidth={2.2} className={refreshing ? "pq-spin" : undefined} />
          </button>
          <button type="button" onClick={invite} style={{ ...roundBtn, width: "auto", padding: "0 14px", gap: 6, fontSize: 14.5, fontWeight: 700 }}>
            <Share size={15} strokeWidth={2.2} /> Invite
          </button>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, height: 44, borderRadius: 22, padding: "0 16px", margin: "20px 0 8px", background: "var(--surface)", border: "0.5px solid var(--hairline)" }}>
          <Search size={17} color="var(--ink-mute)" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search friends or find people"
            aria-label="Search friends or find people"
            style={{ flex: 1, border: 0, outline: "none", background: "transparent", fontSize: 15.5, color: "var(--ink)", fontFamily: "inherit" }}
          />
          {query && <button type="button" aria-label="Clear" onClick={() => setQuery("")} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", color: "var(--ink-mute)", display: "flex" }}><X size={16} /></button>}
        </label>

        {!q && requests.length > 0 && (
          <section style={section}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <h2 style={h2}>Requests</h2>
              <span style={{ minWidth: 22, height: 22, padding: "0 7px", borderRadius: 11, background: "#E5484D", color: "#FFFFFF", fontSize: 12.5, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{requests.length}</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {requests.map(r => (
                <div key={r.friendship_id} style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, padding: 14 }}>
                  <Link href={`/u/${r.username}`} style={{ display: "flex", alignItems: "center", gap: 12, textDecoration: "none" }}>
                    <Avatar url={r.avatar_url} name={nameOf(r)} size={48} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}><span className="hover:underline" style={{ display: "block", fontSize: 16, fontWeight: 700, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nameOf(r)}</span><TeamStar id={r.clerk_user_id} username={r.username} size={15} /></span>
                      <span style={{ display: "block", fontSize: 13.5, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{r.username}</span>
                      <span style={{ display: "block", fontSize: 13.5, color: "var(--ink-soft)", marginTop: 2 }}>{requestReason(r)}</span>
                    </span>
                  </Link>
                  <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                    <button type="button" disabled={busy.has(`req-${r.friendship_id}`)} onClick={() => respond(r, "reject")} style={reqBtn(false)}>Decline</button>
                    <button type="button" disabled={busy.has(`req-${r.friendship_id}`)} onClick={() => respond(r, "accept")} style={reqBtn(true)}>Accept</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {!q && suggestions.length > 0 && (
          <section style={section}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 }}>
              <h2 style={h2}>People you may know</h2>
              {waiting > 0 && <span style={{ fontSize: 13.5, color: "var(--ink-mute)" }}>Sent · {waiting} waiting</span>}
            </div>
            <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4, margin: "0 -4px", padding: "0 4px 4px" }}>
              {suggestions.map(u => (
                <Link key={u.clerk_user_id} href={u.username ? `/u/${u.username}` : "#"} className="pq-lift" style={{
                  position: "relative", flex: "0 0 160px", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "18px 12px 14px",
                  background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, textDecoration: "none", textAlign: "center",
                }}>
                  <button type="button" aria-label={`Hide ${nameOf(u)}`} onClick={e => { e.preventDefault(); e.stopPropagation(); setHidden(s => new Set(s).add(u.clerk_user_id)); }} style={{ position: "absolute", top: 8, right: 8, width: 26, height: 26, borderRadius: 13, border: 0, background: "transparent", cursor: "pointer", color: "var(--ink-mute)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <X size={15} />
                  </button>
                  <Avatar url={u.avatar_url} name={nameOf(u)} size={60} />
                  <span style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 5, marginTop: 6, maxWidth: "100%", minWidth: 0 }}><span style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{nameOf(u)}</span><TeamStar id={u.clerk_user_id} username={u.username} size={14} /></span>
                  <span style={{ fontSize: 12.5, lineHeight: "16px", color: "var(--ink-mute)", minHeight: 32 }}>{suggestionReason(u)}</span>
                  <span style={{ marginTop: 6 }}>{pill(u.clerk_user_id)}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {q && (people.length > 0 || searching) && (
          <section style={section}>
            <h2 style={{ ...h2, marginBottom: 8 }}>People{searching ? " …" : ""}</h2>
            {people.map(u => (
              <Link key={u.clerk_user_id} href={`/u/${u.username}`} className="pq-row" style={row}>
                <Avatar url={u.avatar_url} name={nameOf(u)} size={44} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}><span style={{ display: "block", fontSize: 15.5, fontWeight: 700, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nameOf(u)}</span><TeamStar id={u.clerk_user_id} username={u.username} size={14} /></span>
                  <span style={{ display: "block", fontSize: 13.5, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{u.username}</span>
                </span>
                {pill(u.clerk_user_id)}
              </Link>
            ))}
          </section>
        )}

        <section style={section}>
          <h2 style={{ ...h2, marginBottom: 4 }}>Your friends</h2>
          {friends == null ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 12 }}>
              {[0, 1, 2].map(i => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div style={{ width: 44, height: 44, borderRadius: 22, background: "var(--surface-alt)" }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ width: 140, height: 13, borderRadius: 5, background: "var(--surface-alt)" }} />
                    <div style={{ width: 190, height: 11, borderRadius: 5, background: "var(--surface-alt)", marginTop: 6 }} />
                  </div>
                </div>
              ))}
            </div>
          ) : shownFriends.length === 0 ? (
            <p style={{ fontSize: 15, color: "var(--ink-mute)", margin: "10px 0 0" }}>
              {q ? `No friends match “${query.trim()}”.` : "No friends yet. Find people above, or invite someone you hike with."}
            </p>
          ) : (
            shownFriends.map(f => {
              const act = activityLine(f);
              return (
                <div key={f.clerk_user_id} className="pq-row" style={{ ...row, borderBottom: "0.5px solid var(--hairline-soft)" }}>
                  <Link href={`/u/${f.username}`} style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0, textDecoration: "none" }}>
                    <Avatar url={f.avatar_url} name={nameOf(f)} size={44} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                        <span className="hover:underline" style={{ fontSize: 15.5, fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{nameOf(f)}</span>
                        <TeamStar id={f.clerk_user_id} username={f.username} size={14} />
                        {f.parks_visited != null && <span style={{ fontSize: 13, color: "var(--ink-mute)", whiteSpace: "nowrap" }}>{f.parks_visited} of {f.parks_total ?? 64}</span>}
                      </span>
                      <span style={{ display: "block", fontSize: 13.5, fontWeight: act.live ? 700 : 400, color: act.live ? "var(--visited)" : "var(--ink-soft)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{act.text}</span>
                    </span>
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger aria-label={`More for ${nameOf(f)}`} className="pq-row-menu" style={{ width: 34, height: 34, borderRadius: 17, border: 0, background: "transparent", cursor: "pointer", color: "var(--ink-mute)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <MoreHorizontal size={18} />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-[190px]">
                      <DropdownMenuItem onSelect={() => router.push(`/u/${f.username}`)}>View profile</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setUnfriending(f)}><UserX /> Unfriend</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              );
            })
          )}
        </section>
      </div>
      <style>{`
        .pq-spin { animation: pqSpin 0.9s linear infinite } @keyframes pqSpin { to { transform: rotate(360deg) } }
        .pq-lift { transition: transform 160ms, box-shadow 160ms } .pq-lift:hover { transform: translateY(-2px); box-shadow: 0 8px 24px rgba(0,0,0,0.08) }
        .pq-row-menu { opacity: 0.5 } .pq-row:hover .pq-row-menu, .pq-row-menu[data-state=open] { opacity: 1 }
      `}</style>

      <ConfirmDialog
        open={!!unfriending}
        onOpenChange={o => { if (!o) setUnfriending(null); }}
        title={`Unfriend ${unfriending ? nameOf(unfriending) : ""}?`}
        body="You'll stop seeing each other's friends-only posts. They won't be notified."
        confirmLabel="Unfriend"
        destructive
        onConfirm={() => { if (unfriending) unfriend(unfriending); }}
      />
    </DesktopShell>
  );
}

const section: React.CSSProperties = { marginTop: 28 };
const h2: React.CSSProperties = { fontSize: 19, fontWeight: 800, letterSpacing: -0.3, color: "var(--ink)", margin: 0 };
const row: React.CSSProperties = { display: "flex", alignItems: "center", gap: 12, padding: "12px 0", textDecoration: "none" };
const roundBtn: React.CSSProperties = {
  width: 38, height: 38, borderRadius: 19, cursor: "pointer", fontFamily: "inherit", display: "inline-flex", alignItems: "center", justifyContent: "center",
  border: "0.5px solid var(--hairline)", background: "var(--surface)", color: "var(--ink)", flexShrink: 0,
};
const reqBtn = (accept: boolean): React.CSSProperties => ({
  flex: 1, height: 40, borderRadius: 12, cursor: "pointer", fontFamily: "inherit", fontSize: 14.5, fontWeight: 700,
  border: accept ? "none" : "0.5px solid var(--hairline)", background: accept ? "var(--visited)" : "var(--bg)", color: accept ? "#FFFFFF" : "var(--ink)",
});
