"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminStar } from "@/components/AdminStar";
import { useIsTeam } from "@/lib/team.client";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import {
  Bell, UserPlus, Heart, MessageCircle, MapPin, Sparkles, X, UserCheck, BellOff, Trophy, Check, Users,
} from "lucide-react";
import { openLogVisit } from "@/lib/logVisit.client";
import { isBroadcastUrl } from "@parkquest/types";

type NotificationType = "friend_request" | "friend_accepted" | "like" | "comment" | "post" | "visit_logged" | "visit_tag" | "badge_earned" | "system" | "recommendation";

/** A friend's trip you were tagged on, as it was when they tagged you. */
interface TagTrip { start: string | null; end: string | null; start_exact: boolean; end_exact: boolean; precision: string | null }

interface NotificationItem {
  id: number;
  type: NotificationType;
  actor_id: string | null;
  actor_username: string | null;
  actor_display_name: string | null;
  actor_avatar_url: string | null;
  post_id: number | null;
  park_code: string | null;
  park_name: string | null;
  /** visit_tag only: whether you've logged that park yourself yet. */
  you_logged_park?: boolean | null;
  metadata: { title?: string; url?: string; message?: string; excerpt?: string; friendship_id?: number; badge_id?: string; badge_name?: string; badge_emoji?: string; trip?: TagTrip } | null;
  read: boolean;
  created_at: string;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return `${Math.floor(days / 7)}w ago`;
}

const TYPE_CONFIG: Record<NotificationType, { icon: React.ElementType; bg: string; color: string }> = {
  friend_request: { icon: UserPlus,      bg: "#EDE9FE", color: "#7C3AED" },
  friend_accepted: { icon: UserCheck,    bg: "#D1FAE5", color: "#059669" },
  like:            { icon: Heart,         bg: "#FEE2E2", color: "#DC2626" },
  comment:         { icon: MessageCircle, bg: "#D1FAE5", color: "#059669" },
  post:            { icon: MapPin,        bg: "#DCFCE7", color: "#16A34A" },
  visit_logged:    { icon: MapPin,        bg: "#DCFCE7", color: "#16A34A" },
  visit_tag:       { icon: Users,         bg: "#DCFCE7", color: "#16A34A" },
  badge_earned:    { icon: Trophy,        bg: "#FEF3C7", color: "#D97706" },
  system:          { icon: Sparkles,      bg: "#FEF3C7", color: "#D97706" },
  recommendation:  { icon: Sparkles,      bg: "#FEF3C7", color: "#D97706" },
};

// The app's filter chips (apps/mobile/components/NotificationCenter.tsx).
type Filter = "all" | "friends" | "social" | "badges";
const FILTERS: { key: Filter; label: string; types: NotificationType[] | null }[] = [
  { key: "all", label: "All", types: null },
  { key: "friends", label: "Friends", types: ["friend_request", "friend_accepted", "visit_logged", "visit_tag", "post"] },
  { key: "social", label: "Likes & comments", types: ["like", "comment"] },
  { key: "badges", label: "Badges", types: ["badge_earned"] },
];

function notificationText(n: NotificationItem): string {
  const name = n.actor_display_name || n.actor_username || "Someone";
  switch (n.type) {
    case "friend_request":  return `${name} sent you a friend request`;
    case "friend_accepted": return `${name} accepted your friend request`;
    case "like":            return `${name} liked your post`;
    case "comment":         return `${name} commented on your post`;
    case "post":            return n.park_name ? `${name} posted at ${n.park_name}` : `${name} shared a new post`;
    case "visit_logged":    return n.park_name ? `${name} visited ${n.park_name}` : `${name} logged a visit`;
    case "visit_tag":       return `${name} tagged you at ${n.park_name ?? "a park"}${n.you_logged_park === false ? ". Log it on your passport too?" : ""}`;
    case "badge_earned":    return `You earned the ${n.metadata?.badge_name ?? "new"} badge`;
    default:                return n.metadata?.message ?? "New notification";
  }
}

function NotificationRow({
  n,
  responded,
  onRespond,
  onNavigateToBadge,
  onNavigateToPark,
  onNavigateToUser,
  onNavigateTo,
  onLogTrip,
  onRead,
}: {
  n: NotificationItem;
  /** Opening a row marks it read (v2.1 redesign: rows stay unread until then). */
  onRead: () => void;
  responded: boolean;
  onRespond: (friendshipId: number, action: 'accept' | 'reject') => Promise<void>;
  onNavigateToBadge: (badgeId: string) => void;
  onNavigateToPark: (parkCode: string) => void;
  onNavigateToUser: (username: string) => void;
  /** A broadcast with a page to open. */
  onNavigateTo: (path: string) => void;
  /** Closes the list before the Log a visit dialog opens over it. */
  onLogTrip: () => void;
}) {
  const cfg = TYPE_CONFIG[n.type] ?? TYPE_CONFIG.system;
  const Icon = cfg.icon;
  const name = n.actor_display_name || n.actor_username || "Someone";
  const isTeam = useIsTeam({ id: n.actor_id != null ? String(n.actor_id) : null, username: n.actor_username });
  const star = isTeam ? <>{" "}<AdminStar size={13} /></> : null;
  const [busy, setBusy] = useState(false);
  const badgeId = n.type === "badge_earned" ? n.metadata?.badge_id : undefined;
  // The web app has no standalone post viewer (/p/[id] is the "get the app"
  // universal-link stub) — send like/comment/post to the actor's profile,
  // where the post is visible, and visit_logged to the park page when there's
  // no actor to fall back on.
  // Tagged on a friend's trip to a park you haven't logged: log it, with
  // their park, dates and them as who came along filled in.
  const canLogTrip = n.type === "visit_tag" && !!n.park_code && n.you_logged_park === false;
  const logTrip = () => {
    const t = n.metadata?.trip;
    onLogTrip();
    openLogVisit(n.park_code, {
      start: t?.start ?? null, end: t?.end ?? null,
      startExact: t ? t.start_exact && t.precision !== "month" && t.precision !== "year" : undefined,
      endExact: t?.end_exact, yearOnly: t?.precision === "year",
      companions: n.actor_id ? [String(n.actor_id)] : [],
    });
  };
  const link = n.type === "system" && isBroadcastUrl(n.metadata?.url) ? n.metadata.url : null;
  const go = canLogTrip
    ? logTrip
    : link
      ? () => onNavigateTo(link)
    : n.type === "visit_tag" && n.park_code
      ? () => onNavigateToPark(n.park_code!)
    : badgeId
    ? () => onNavigateToBadge(badgeId)
    : n.actor_username
      ? () => onNavigateToUser(n.actor_username!)
      : n.type === "visit_logged" && n.park_code
        ? () => onNavigateToPark(n.park_code!)
        : undefined;
  const handleClick = go ? () => { onRead(); go(); } : onRead;

  const avatarEl = n.actor_avatar_url ? (
    <img
      src={n.actor_avatar_url}
      alt={name}
      style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
    />
  ) : n.actor_id ? (
    <div style={{
      width: 44, height: 44, borderRadius: "50%", background: "var(--primary)", flexShrink: 0,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontWeight: 800, fontSize: 16, color: "#FFFBF1",
    }}>
      {name[0]?.toUpperCase()}
    </div>
  ) : (
    <div style={{
      width: 44, height: 44, borderRadius: "50%", background: cfg.color, flexShrink: 0,
      display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <Icon style={{ width: 19, height: 19, color: "#fff" }} strokeWidth={2} />
    </div>
  );

  const handleRespond = async (action: 'accept' | 'reject') => {
    const fid = n.metadata?.friendship_id;
    if (!fid || busy) return;
    setBusy(true);
    try { await onRespond(fid, action); } finally { setBusy(false); }
  };

  return (
    <div
      onClick={handleClick}
      className="pq-notif-row"
      style={{
        display: "flex", gap: 12, padding: "11px 16px", alignItems: "flex-start",
        background: n.read ? "transparent" : "color-mix(in srgb, var(--visited) 7%, transparent)",
        cursor: "pointer",
      }}
    >
      <div style={{ position: "relative", flexShrink: 0, alignSelf: "flex-start" }}>
        {avatarEl}
        {n.actor_id && (
          <div style={{
            position: "absolute", bottom: -1, right: -1,
            width: 20, height: 20, borderRadius: "50%",
            background: cfg.color, border: "2px solid var(--bg)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Icon style={{ width: 10, height: 10, color: "#fff" }} strokeWidth={2.6} />
          </div>
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontSize: 14, color: "var(--ink)", lineHeight: 1.4,
        }}>
          {n.type === "system" && n.metadata?.title && n.metadata.title !== "ParkQuest" && (
            <div style={{ fontWeight: 700 }}>{n.metadata.title}</div>
          )}
          {n.type === "badge_earned" ? (
            <>You earned the <span style={{ fontWeight: 700 }}>{n.metadata?.badge_name ?? "new"}</span> badge</>
          ) : (n.type === "post" || n.type === "visit_logged") && n.park_name ? (
            <>
              <span style={{ fontWeight: 700 }}>{name}</span>
              {star}
              {n.type === "post" ? " posted at " : " visited "}
              <span style={{ fontWeight: 700 }}>{n.park_name}</span>
            </>
          ) : star && notificationText(n).startsWith(name) ? (
            // The team's star after the name (Dan, Dec 11).
            <>{name}{star}{notificationText(n).slice(name.length)}</>
          ) : notificationText(n)}
        </div>
        {n.type === "comment" && n.metadata?.excerpt && (
          <div style={{
            fontSize: 11.5, color: "var(--ink-soft)", marginTop: 2,
            fontStyle: "italic", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          }}>
            &ldquo;{n.metadata.excerpt}&rdquo;
          </div>
        )}

        {canLogTrip && (
          <div style={{ display: "flex", gap: 6, marginTop: 7 }}>
            <button
              onClick={(e) => { e.stopPropagation(); onRead(); logTrip(); }}
              style={{
                background: "var(--primary)", color: "#FFFBF1", border: "none",
                borderRadius: 9, padding: "6px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer",
              }}
            >
              Log this trip
            </button>
          </div>
        )}

        {/* Friend request action buttons */}
        {n.type === "friend_request" && n.metadata?.friendship_id && (
          responded ? (
            <div style={{ fontSize: 11, color: "var(--ink-mute)", marginTop: 5, display: "flex", alignItems: "center", gap: 4 }}>
              <UserCheck style={{ width: 11, height: 11 }} /> Responded
            </div>
          ) : (
            <div style={{ display: "flex", gap: 6, marginTop: 7 }}>
              <button
                onClick={(e) => { e.stopPropagation(); handleRespond('accept'); }}
                disabled={busy}
                style={{
                  background: "var(--primary)", color: "#FFFBF1", border: "none",
                  borderRadius: 9, padding: "6px 14px", fontSize: 13, fontWeight: 700,
                  cursor: busy ? "wait" : "pointer", opacity: busy ? 0.7 : 1,
                }}
              >
                Accept
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); handleRespond('reject'); }}
                disabled={busy}
                style={{
                  background: "var(--surface-alt)", color: "var(--ink)", border: "0.5px solid var(--hairline)",
                  borderRadius: 9, padding: "6px 14px", fontSize: 13, fontWeight: 600,
                  cursor: busy ? "wait" : "pointer", opacity: busy ? 0.7 : 1,
                }}
              >
                Decline
              </button>
            </div>
          )
        )}

        <div style={{ fontSize: 12.5, color: "var(--ink-mute)", marginTop: 3 }}>
          {timeAgo(n.created_at)}
        </div>
      </div>
      {/* Unread until it's opened or Mark all read (as in the app). */}
      {!n.read && <span aria-label="Unread" style={{ width: 9, height: 9, borderRadius: 5, background: "var(--visited)", flexShrink: 0, marginTop: 6 }} />}
    </div>
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return new Uint8Array([...rawData].map((c) => c.charCodeAt(0)));
}

export function NotificationCenter({ compact = false, side = "top", align = "end" }: {
  compact?: boolean;
  /** Where the popover opens from the bell: above it by default; to the right from the sidebar's top (as on iPad). */
  side?: "top" | "right" | "bottom";
  align?: "start" | "end";
} = {}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [respondedTo, setRespondedTo] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState<Filter>("all");
  const [pushPermission, setPushPermission] = useState<NotificationPermission | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setPushPermission(Notification.permission);
    }
  }, [open]);

  async function handleEnablePush() {
    if (!("Notification" in window) || !("serviceWorker" in navigator)) return;
    const permission = await Notification.requestPermission();
    setPushPermission(permission);
    if (permission !== "granted") return;
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
      });
      await fetch("/api/push-subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      localStorage.setItem("pq_push_asked", "1");
    } catch { /* silent */ }
  }

  // The unread count: every 2 minutes while the tab is showing, and on coming
  // back to it. A tab left open in the background doesn't ask, because each
  // request keeps the database awake (and billed) for 5 more minutes.
  useEffect(() => {
    const fetchCount = () => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/notifications?count=true")
        .then((r) => (r.ok ? r.json() : { unread_count: 0 }))
        .then((d) => setUnreadCount(d.unread_count ?? 0))
        .catch(() => {});
    };
    fetchCount();
    const id = setInterval(fetchCount, 120_000);
    document.addEventListener("visibilitychange", fetchCount);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", fetchCount); };
  }, []);

  // Fetch list + mark read when panel opens
  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: NotificationItem[]) => {
        // Opening no longer marks everything read (v2.1 redesign, as in the
        // app): rows keep their dot until opened or Mark all read.
        setItems(data);
        setLoading(false);
        setUnreadCount(data.filter((n) => !n.read).length);
      })
      .catch(() => setLoading(false));
  }, [open]);

  const markRead = (ids: number[] | "all") => {
    const unreadIds = new Set(items.filter(n => !n.read && (ids === "all" || ids.includes(n.id))).map(n => n.id));
    if (!unreadIds.size) return;
    setItems(prev => prev.map(n => (unreadIds.has(n.id) ? { ...n, read: true } : n)));
    setUnreadCount(c => Math.max(0, c - unreadIds.size));
    fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ids === "all" ? { all: true } : { ids: [...unreadIds] }),
    }).catch(() => {});
  };

  const handleRespond = async (friendshipId: number, action: 'accept' | 'reject') => {
    const res = await fetch('/api/friends', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ friendshipId, action }),
    });
    if (res.ok) {
      setRespondedTo(prev => new Set([...prev, friendshipId]));
    }
  };

  const handleNavigateToBadge = (badgeId: string) => {
    setOpen(false);
    router.push(`/badges?badgeId=${badgeId}`);
  };

  const handleNavigateToPark = (parkCode: string) => {
    setOpen(false);
    router.push(`/parks/${parkCode}`);
  };

  const handleNavigateToUser = (username: string) => {
    setOpen(false);
    router.push(`/u/${username}`);
  };

  const handleNavigateTo = (path: string) => {
    setOpen(false);
    router.push(path);
  };

  const newCount = items.filter((n) => !n.read).length;
  const displayCount = open ? newCount : unreadCount;
  const types = FILTERS.find(f => f.key === filter)?.types;
  const shown = types ? items.filter(n => types.includes(n.type)) : items;

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          title="Notifications"
          aria-label={displayCount > 0 ? `Notifications, ${displayCount} unread` : "Notifications"}
          style={{
            position: "relative",
            width: compact ? "auto" : 36,
            height: compact ? "auto" : 36,
            borderRadius: 10,
            background: compact ? "transparent" : (open ? "rgba(31,61,46,0.06)" : "transparent"),
            border: compact ? "none" : `0.5px solid ${open ? "var(--hairline)" : "var(--hairline-soft)"}`,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            padding: compact ? "6px 8px" : 0,
            transition: "background 120ms",
          }}
        >
          <Bell style={{ width: compact ? 18 : 15, height: compact ? 18 : 15, color: "var(--ink-soft)" }} strokeWidth={2} />
          {displayCount > 0 && (
            <div style={{
              position: "absolute",
              top: compact ? 2 : 4,
              right: compact ? 2 : 4,
              minWidth: compact ? 13 : 14,
              height: compact ? 13 : 14,
              borderRadius: compact ? 6.5 : 7,
              background: "#DC2626",
              border: "1.5px solid var(--bg)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: compact ? 7.5 : 8,
              fontWeight: 700,
              color: "#fff",
              fontFamily: "var(--font-mono)",
              padding: compact ? "0 2px" : "0 3px",
              lineHeight: 1,
            }}>
              {displayCount > 99 ? "99+" : displayCount}
            </div>
          )}
        </button>
      </PopoverPrimitive.Trigger>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          side={side}
          align={align}
          sideOffset={side === "right" ? 12 : 8}
          avoidCollisions
          collisionPadding={{ left: 12 }}
          style={{
            width: 380,
            background: "color-mix(in srgb, var(--bg) 97%, transparent)",
            backdropFilter: "blur(24px) saturate(160%)",
            WebkitBackdropFilter: "blur(24px) saturate(160%)",
            border: "0.5px solid var(--hairline)",
            borderRadius: 20,
            boxShadow: "0 12px 40px rgba(0,0,0,0.28)",
            zIndex: 9999,
            overflow: "hidden",
            outline: "none",
          }}
        >
          {/* Header (as in the app): the title and close, Mark all read on
              its own line, then one line of filter chips that never wraps. */}
          <style>{`.pq-notif-row:hover { background: color-mix(in srgb, var(--primary) 5%, transparent) !important }
            .pq-notif-chips::-webkit-scrollbar { display: none }`}</style>
          <div style={{ padding: "16px 16px 10px", borderBottom: "0.5px solid var(--hairline)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 800, fontSize: 20, letterSpacing: -0.4, color: "var(--ink)" }}>Notifications</span>
              <PopoverPrimitive.Close asChild>
                <button aria-label="Close" style={{
                  width: 32, height: 32, borderRadius: 16, border: "0.5px solid var(--hairline)", cursor: "pointer",
                  background: "var(--surface)", color: "var(--ink-soft)", display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <X style={{ width: 15, height: 15 }} strokeWidth={2.2} />
                </button>
              </PopoverPrimitive.Close>
            </div>
            <button
              onClick={() => markRead("all")}
              disabled={!newCount}
              style={{
                marginTop: 6, background: "none", border: 0, padding: 0, cursor: newCount ? "pointer" : "default",
                display: "flex", alignItems: "center", gap: 5, fontSize: 14, fontWeight: 700, fontFamily: "inherit",
                color: newCount ? "var(--primary)" : "var(--ink-mute)",
              }}
            >
              <Check style={{ width: 16, height: 16 }} strokeWidth={2.4} /> Mark all read
            </button>
            <div className="pq-notif-chips" style={{ display: "flex", gap: 6, marginTop: 12, overflowX: "auto", scrollbarWidth: "none" }}>
              {FILTERS.map(f => {
                const on = filter === f.key;
                return (
                  <button
                    key={f.key}
                    onClick={() => setFilter(f.key)}
                    aria-pressed={on}
                    style={{
                      flexShrink: 0, whiteSpace: "nowrap", cursor: "pointer", fontFamily: "inherit",
                      fontSize: 13.5, fontWeight: 600, padding: "6px 12px", borderRadius: 999,
                      border: `0.5px solid ${on ? "var(--primary)" : "var(--hairline)"}`,
                      background: on ? "var(--primary)" : "var(--surface)", color: on ? "#FFFBF1" : "var(--ink-soft)",
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* List */}
          <div style={{ maxHeight: 460, overflowY: "auto" }}>
            {loading ? (
              <div style={{ padding: "24px 14px", textAlign: "center", fontSize: 12.5, color: "var(--ink-mute)" }}>
                Loading…
              </div>
            ) : shown.length === 0 ? (
              <div style={{ padding: "32px 16px", textAlign: "center" }}>
                <Bell style={{ width: 28, height: 28, color: "var(--ink-mute)", margin: "0 auto 10px" }} strokeWidth={1.5} />
                <div style={{ fontSize: 15, color: "var(--ink)", fontWeight: 700, marginBottom: 4 }}>
                  {filter === "all" ? "All quiet here" : "Nothing here yet"}
                </div>
                <div style={{ fontSize: 13.5, color: "var(--ink-mute)" }}>
                  {filter === "all" ? "Add friends and log visits to get things going." : "Try another filter."}
                </div>
              </div>
            ) : (
              shown.map((n, i) => (
                <div key={n.id}>
                  {i > 0 && (
                    <div style={{ height: "0.5px", background: "var(--hairline)", margin: "0 16px" }} />
                  )}
                  <NotificationRow
                    n={n}
                    responded={n.type === "friend_request" && n.metadata?.friendship_id != null
                      ? respondedTo.has(n.metadata.friendship_id)
                      : false}
                    onRespond={(fid, action) => { markRead([n.id]); return handleRespond(fid, action); }}
                    onRead={() => markRead([n.id])}
                    onNavigateToBadge={handleNavigateToBadge}
                    onNavigateToPark={handleNavigateToPark}
                    onNavigateToUser={handleNavigateToUser}
                    onNavigateTo={handleNavigateTo}
                    onLogTrip={() => setOpen(false)}
                  />
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div style={{ borderTop: "0.5px solid var(--hairline)", padding: "10px 16px", display: "flex", flexDirection: "column", gap: 6 }}>
            {pushPermission !== null && pushPermission !== "granted" && (
              <div style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "7px 10px",
                background: "var(--surface-alt)",
                borderRadius: 9,
                border: "0.5px solid var(--hairline-soft)",
              }}>
                <BellOff style={{ width: 13, height: 13, color: "var(--ink-mute)", flexShrink: 0 }} strokeWidth={2} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  {pushPermission === "denied" ? (
                    <span style={{ fontSize: 13, color: "var(--ink-mute)", lineHeight: 1.35 }}>
                      Browser notifications are blocked. Turn them on in your browser settings.
                    </span>
                  ) : (
                    <button
                      onClick={handleEnablePush}
                      style={{
                        background: "transparent", border: 0, padding: 0, cursor: "pointer",
                        fontSize: 13, fontWeight: 700, color: "var(--primary)", textAlign: "left", fontFamily: "inherit",
                      }}
                    >
                      Enable browser notifications
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
