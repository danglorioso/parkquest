"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, ChevronLeft, Flag, Lock, MoreHorizontal, Plus, Share, UserPlus, UserX } from "lucide-react";
import {
  NATIONAL_PARK_COUNT, filterStamps, hiddenStampsLine, hiddenStampsMoreLine, profileUrl, stampFilterOptions,
  type DatePrecision, type FavoritePark, type HiddenStamps, type StampFilter,
  friendsInCommon,
} from "@parkquest/types";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { PublicNav } from "@/components/public/PublicNav";
import { PublicFooter } from "@/components/public/PublicFooter";
import { SignUpBanner } from "@/components/public/SignUpBanner";
import { OpenInAppOverlay } from "@/components/OpenInAppOverlay";
import { APP_STORE_URL } from "@/components/AppStoreBadge";
import { openAuth } from "@/lib/authModal.client";
import { isMobileBrowser } from "@/lib/device";
import { ParkStamp, stampSeed } from "@/components/desktop/ParkStamp";
import { StampFilterPills } from "@/components/passport/StampFilterPills";
import { PassportCard, PassportCardSkeleton, passportMicroprint, passportMrz } from "@/components/passport/PassportCard";
import { StampLightbox, type LightboxStamp, type LightboxVisit } from "@/components/passport/StampLightbox";
import { BadgeGrid, type WebBadge } from "@/components/badges/BadgeGrid";
import { BadgeLightbox } from "@/components/badges/BadgeLightbox";
import { PostCard, ReportDialog, type FeedPost } from "@/components/PostCard";
import { PeopleDialog } from "@/components/PeopleDialog";
import { ParksDialog } from "@/components/ParksDialog";
import { FavoritesCard } from "@/components/favorites/FavoritesCard";
import { CardRail } from "@/components/explore/CardRail";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ToastProvider";
import { npsSized, shortPark } from "@/components/explore/format";
import { statesLabel } from "@/lib/stateNames";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Someone else's profile on the web, /u/{handle} (v2.1 redesign, session 36;
// design doc: "Other profiles on iPad and web"), the app's person page
// (apps/mobile/app/user/[id].tsx) laid out wide: Back, "@handle · Joined …",
// the friend button and a ··· menu (Share passport · Report user · Block
// user) across the top; their PassportCard (640px) with mutual friends under
// it, "You and {name}" beside it; then Stamps · Journal · Badges, six across.
// A private profile you're not friends with keeps the card and its totals;
// the compare card and tabs give way to a lock card. Blocked: not found
// (the server page checks before this renders, and the API returns 404).
// Signed out (Dan, Dec 12) it's the same page in the public header and
// footer, read from the public /api/users/{handle} (public visits and posts
// only): no Back, Add friend and the + buttons open Create account, no
// Report or Block, and a sign-up card where "You and {name}" would be.

type FriendshipStatus = "none" | "pending_sent" | "pending_received" | "accepted";
type Tab = "stamps" | "journal" | "badges";

interface PersonBadge {
  badge_id: string;
  earned_at: string | null;
  name: string;
  emoji: string;
  tier: string;
  colors: { fill: string; light: string } | null;
  level: WebBadge["level"];
  color_family: WebBadge["color_family"];
  icon: string | null;
  description: string | null;
}
interface VisitedPark {
  park_code: string;
  name: string;
  states: string;
  is_national_park?: boolean | null;
  image_url?: string | null;
  visited_date: string | null;
  visited_date_precision?: DatePrecision;
}
interface Person {
  clerk_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string | null;
  parks_visited: number;
  parks_total: number;
  areas_visited: number;
  is_locked: boolean;
  mutual_friends: number;
  mutual_preview: { clerk_user_id: string; username: string | null; display_name: string | null; avatar_url: string | null }[];
  friendship_status: FriendshipStatus;
  badges: PersonBadge[];
  visited_parks: VisitedPark[];
  hidden_stamps?: HiddenStamps;
  /** Their ranked list, only the parks you can see a visit to. */
  favorites?: FavoritePark[];
}
interface MyVisit extends LightboxVisit { park_code: string; park_name?: string | null; states?: string | null; park_image_url?: string | null; is_bucket_list: boolean }
interface Stamp extends LightboxStamp { visited_date: string; precision?: DatePrecision; image_url: string | null; is_national_park: boolean }

const COLS = 6;
// How many of the parks in common, and of the ones only they've been to, show
// before See all (ParksDialog).
const SHARED_SHOWN = 4;
const IDEAS_SHOWN = 10;

function Face({ url, name, size }: { url: string | null; name: string; size: number }) {
  const letters = name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", display: "block" }} />
  ) : (
    <span style={{ width: size, height: size, borderRadius: "50%", background: "#7F9766", color: "#FFFBF1", display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.38, fontWeight: 800 }}>
      {letters}
    </span>
  );
}

/** "Maya R." from "Maya Rodriguez". */
const shortName = (p: { display_name: string | null; username: string | null }) => {
  const parts = (p.display_name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return `@${p.username ?? "someone"}`;
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
};

export function PersonPage({ userId, username, isOwn, signedOut = false }: { userId: string; username: string; isOwn: boolean; signedOut?: boolean }) {
  const router = useRouter();
  const { toast } = useToast();

  const [person, setPerson] = useState<Person | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [myVisits, setMyVisits] = useState<MyVisit[]>([]);
  const [myBadges, setMyBadges] = useState<Map<string, WebBadge>>(new Map());
  const [npIndex, setNpIndex] = useState<Map<string, number>>(new Map());
  const [tab, setTab] = useState<Tab>("stamps");
  const [bucketOverrides, setBucketOverrides] = useState<Record<string, boolean>>({});
  const [friendBusy, setFriendBusy] = useState(false);
  const [mutualsOpen, setMutualsOpen] = useState(false);
  const [parksOpen, setParksOpen] = useState<"mine" | "shared" | "theirs" | "theirsAll" | null>(null);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [confirm, setConfirm] = useState<"cancel" | "unfriend" | "block" | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reported, setReported] = useState(false);
  const [stampOpen, setStampOpen] = useState<Stamp | null>(null);
  const [badgeOpen, setBadgeOpen] = useState<PersonBadge | null>(null);

  const load = useCallback(async () => {
    if (signedOut) {
      try {
        const [res, parksRes] = await Promise.all([
          fetch(`/api/users/${encodeURIComponent(username)}`),
          fetch("/api/parks"),
        ]);
        if (res.status === 404) { setNotFound(true); return; }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setPerson({ ...data, is_locked: !!data.is_locked, mutual_friends: 0, mutual_preview: [], friendship_status: "none" });
        setPosts(data.recent_posts ?? []);
        if (parksRes.ok) {
          const parks: { park_code: string; is_national_park: boolean }[] = await parksRes.json();
          setNpIndex(new Map(parks.filter(p => p.is_national_park).map((p, i) => [p.park_code, i])));
        }
      } catch {
        setNotFound(true);
      }
      return;
    }
    try {
      const [res, postsRes, visitsRes, badgesRes, parksRes] = await Promise.all([
        fetch(`/api/profile/${encodeURIComponent(userId)}`),
        fetch(`/api/feed?author=${encodeURIComponent(userId)}&limit=20`),
        fetch("/api/visits"),
        fetch("/api/badges"),
        fetch("/api/parks"),
      ]);
      if (res.status === 404) { setNotFound(true); return; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      // Read everything before showing any of it: what you have in common needs
      // your visits and the parks too, and the card would change height.
      const [profile, feed, visits, badges, parks] = await Promise.all([
        res.json(),
        postsRes.ok ? postsRes.json() : null,
        visitsRes.ok ? visitsRes.json() : null,
        badgesRes.ok ? badgesRes.json() : null,
        parksRes.ok ? parksRes.json() as Promise<{ park_code: string; is_national_park: boolean }[]> : null,
      ]);
      setPerson(profile);
      if (feed) setPosts(feed);
      if (visits) setMyVisits(visits);
      if (badges) setMyBadges(new Map((badges.badges ?? []).map((b: WebBadge) => [b.id, b])));
      if (parks) {
        // Ink color = position among the national parks, as on /passport.
        setNpIndex(new Map(parks.filter(p => p.is_national_park).map((p, i) => [p.park_code, i])));
      }
    } catch {
      setNotFound(true);
    }
  }, [userId, username, signedOut]);

  useEffect(() => { load(); }, [load]);

  const name = person?.display_name ?? person?.username ?? username;
  const first = name.split(/\s+/)[0] || name;
  const inCommon = friendsInCommon((person?.mutual_preview ?? []).map(shortName));

  // Their stamps, one per park from its first visit, newest first.
  const stamps = useMemo((): Stamp[] => {
    const byPark = new Map<string, VisitedPark>();
    for (const v of person?.visited_parks ?? []) {
      if (!v.visited_date) continue;
      const cur = byPark.get(v.park_code);
      if (!cur || v.visited_date.localeCompare(cur.visited_date ?? "") < 0) byPark.set(v.park_code, v);
    }
    return [...byPark.values()]
      .map(v => ({
        park_code: v.park_code, name: v.name, states: v.states,
        colorIdx: npIndex.get(v.park_code) ?? stampSeed(v.park_code), image_url: v.image_url ?? null,
        visited_date: v.visited_date!, precision: v.visited_date_precision,
        is_national_park: v.is_national_park !== false,
      }))
      .sort((a, b) => b.visited_date.localeCompare(a.visited_date));
  }, [person, npIndex]);

  const [pickedStamps, setPickedStamps] = useState<StampFilter>("all");
  const stampFilter = stampFilterOptions(stamps) ? pickedStamps : "all";
  const shownStamps = filterStamps(stamps, stampFilter);
  // Both kinds showing: the other areas' names go quiet, so the National Parks stand out.
  const mixedStamps = stampFilter === "all" && stampFilterOptions(stamps) !== null;

  // Every park you've been to, and for You and {name}, only the National Parks.
  const mineAll = useMemo(() => new Set(
    myVisits.filter(v => !v.is_bucket_list && v.visited_date).map(v => v.park_code),
  ), [myVisits]);
  const mineVisited = useMemo(() => new Set(
    myVisits.filter(v => !v.is_bucket_list && v.visited_date && npIndex.has(v.park_code)).map(v => v.park_code),
  ), [myVisits, npIndex]);
  const isBucketed = useCallback((code: string) =>
    bucketOverrides[code] ?? myVisits.some(v => v.park_code === code && v.is_bucket_list),
  [bucketOverrides, myVisits]);

  const npStamps = stamps.filter(s => s.is_national_park);
  const shared = npStamps.filter(s => mineVisited.has(s.park_code));
  const theirsOnly = npStamps.filter(s => !mineVisited.has(s.park_code));
  // Your National Parks, one row each from the first visit, newest first, like their stamps.
  const mineParks = useMemo((): Stamp[] => {
    const byPark = new Map<string, Stamp>();
    for (const v of myVisits) {
      if (!v.visited_date || !mineVisited.has(v.park_code) || v.is_bucket_list) continue;
      const cur = byPark.get(v.park_code);
      if (cur && cur.visited_date <= v.visited_date) continue;
      byPark.set(v.park_code, {
        park_code: v.park_code, name: v.park_name ?? v.park_code, states: v.states ?? "",
        colorIdx: npIndex.get(v.park_code) ?? stampSeed(v.park_code), image_url: v.park_image_url ?? null,
        visited_date: v.visited_date, precision: v.visited_date_precision, is_national_park: true,
      });
    }
    return [...byPark.values()].sort((a, b) => b.visited_date.localeCompare(a.visited_date));
  }, [myVisits, mineVisited, npIndex]);
  const firstStamp = stamps.length ? stamps[stamps.length - 1] : null;

  const toggleBucket = useCallback(async (s: Stamp) => {
    if (signedOut) { openAuth("signup"); return; }
    const next = !isBucketed(s.park_code);
    setBucketOverrides(o => ({ ...o, [s.park_code]: next }));
    try {
      const res = next
        ? await fetch("/api/visits", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ park_code: s.park_code, is_bucket_list: true }),
          })
        // Only parks you haven't visited get here, so this removes just the bucket-list row.
        : await fetch(`/api/visits?park_code=${encodeURIComponent(s.park_code)}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast(next ? `${shortPark(s.name)} added to your bucket list` : "Removed from your bucket list");
    } catch {
      setBucketOverrides(o => ({ ...o, [s.park_code]: !next }));
      toast("Could not update your bucket list", "error");
    }
  }, [isBucketed, toast, signedOut]);

  // ── Friend button ──────────────────────────────────────────────────────────

  const runFriend = async (method: "POST" | "DELETE", next: FriendshipStatus, done?: string) => {
    if (!person || friendBusy) return;
    setFriendBusy(true);
    try {
      const res = method === "POST"
        ? await fetch("/api/friends", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: person.clerk_user_id }),
          })
        : await fetch(`/api/friends?userId=${encodeURIComponent(person.clerk_user_id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setPerson(p => (p ? { ...p, friendship_status: next } : p));
      if (done) toast(done);
      // Becoming friends can open a private passport.
      if (next === "accepted" && person.is_locked) load();
    } catch {
      toast("Something went wrong. Please try again.", "error");
    } finally {
      setFriendBusy(false);
    }
  };

  const block = async () => {
    if (!person) return;
    try {
      const res = await fetch("/api/blocks", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: person.clerk_user_id }),
      });
      if (!res.ok) throw new Error();
      toast(`Blocked ${name}`);
      router.push("/feed");
    } catch {
      toast("Could not block this user. Please try again.", "error");
    }
  };

  const sharePassport = async () => {
    if (!person) return;
    const url = profileUrl(person.username);
    try {
      if (navigator.share) await navigator.share({ title: `${name}'s ParkQuest passport`, url });
      else { await navigator.clipboard.writeText(url); toast("Link copied"); }
    } catch { /* dismissed */ }
  };

  const goBack = () => {
    if (window.history.length > 1) router.back();
    else router.push("/feed");
  };

  const handleLike = async (postId: number, liked: boolean) => {
    if (signedOut) { openAuth("signup"); return; }
    const flip = (on: boolean) => setPosts(list => list.map(p => p.id === postId
      ? { ...p, liked_by_me: on, like_count: p.like_count + (on ? 1 : -1) } : p));
    flip(!liked);
    try {
      const res = liked
        ? await fetch(`/api/likes?postId=${postId}`, { method: "DELETE" })
        : await fetch("/api/likes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId }) });
      if (!res.ok) throw new Error();
    } catch {
      flip(liked);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  if (notFound) {
    return (
      <Shell signedOut={signedOut} username={username} name={username}>
        <div style={{ padding: "80px 32px", textAlign: "center" }}>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)" }}>This profile isn&apos;t available</div>
          <p style={{ fontSize: 15, color: "var(--ink-mute)", margin: "6px 0 18px" }}>The link may be wrong, or the account may be gone.</p>
          <Link href={signedOut ? "/parks" : "/feed"} style={{ fontSize: 15, fontWeight: 700, color: "var(--primary)" }}>{signedOut ? "Explore the parks" : "Back to Feed"}</Link>
        </div>
      </Shell>
    );
  }

  const status = person?.friendship_status ?? "none";
  const locked = !!person?.is_locked;
  const joined = person?.created_at
    ? `Joined ${new Date(person.created_at).toLocaleDateString("en-US", { month: "short", year: "numeric" })}`
    : "";

  const earnedCount = person?.badges.length ?? 0;
  const [mrz1, mrz2] = passportMrz({ name, userId, joinedAt: person?.created_at, username: person?.username ?? username, stamped: person?.parks_visited ?? 0 });
  const microprint = passportMicroprint({
    name,
    firstVisit: firstStamp ? { date: firstStamp.visited_date, parkName: firstStamp.name } : null,
    joinedAt: person?.created_at,
    stamped: person?.parks_visited ?? 0,
    total: person?.parks_total ?? NATIONAL_PARK_COUNT,
  });

  const theirBadges: WebBadge[] = (person?.badges ?? []).map(b => ({
    id: b.badge_id, name: b.name, description: b.description, emoji: b.emoji, tier: b.tier, colors: b.colors,
    level: b.level, color_family: b.color_family, icon: b.icon,
    earned: true, earned_at: b.earned_at, progress_current: null, progress_target: null,
  }));
  const openMine = badgeOpen ? myBadges.get(badgeOpen.badge_id) : undefined;
  const openBadge: WebBadge | null = badgeOpen ? {
    ...theirBadges.find(b => b.id === badgeOpen.badge_id)!,
    description: badgeOpen.description ?? openMine?.description ?? null,
    what_counts: openMine?.what_counts,
    earned_pct: openMine?.earned_pct,
  } : null;

  return (
    <Shell signedOut={signedOut} username={person?.username ?? username} name={name}>
      <div style={{ padding: "20px 32px 56px", maxWidth: 1120, margin: "0 auto" }}>
        {/* Back · @handle · Joined … · friend button · ··· */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20, minHeight: 40 }}>
          {!signedOut && <button onClick={goBack} style={{
            display: "inline-flex", alignItems: "center", gap: 2, height: 36, padding: "0 12px 0 6px", borderRadius: 18, cursor: "pointer",
            fontFamily: "inherit", fontSize: 14.5, fontWeight: 600, color: "var(--ink)", background: "var(--surface)", border: "0.5px solid var(--hairline)",
          }}>
            <ChevronLeft size={18} strokeWidth={2.2} /> Back
          </button>}
          <div style={{ flex: 1, minWidth: 0, fontSize: 14.5, color: "var(--ink-mute)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            <span style={{ fontWeight: 700, color: "var(--ink-soft)" }}>@{person?.username ?? username}</span>
            {joined ? ` · ${joined}` : ""}
          </div>
          {person && !isOwn && (
            status === "pending_received" ? (
              <div style={{ display: "flex", gap: 8 }}>
                <button disabled={friendBusy} onClick={() => runFriend("POST", "accepted", `You and ${first} are now friends`)} style={friendBtn("green")}>
                  <Check size={17} strokeWidth={2.5} /> Accept
                </button>
                <button disabled={friendBusy} onClick={() => runFriend("DELETE", "none")} style={friendBtn("neutral")}>Decline</button>
              </div>
            ) : (
              <button
                disabled={friendBusy}
                onClick={() => {
                  if (signedOut) openAuth("signup");
                  else if (status === "none") runFriend("POST", "pending_sent", `Friend request sent to ${first}`);
                  else setConfirm(status === "pending_sent" ? "cancel" : "unfriend");
                }}
                style={friendBtn(status === "none" ? "green" : "neutral")}
              >
                {status === "none" ? <UserPlus size={17} strokeWidth={2.2} /> : <Check size={17} strokeWidth={2.5} />}
                {status === "accepted" ? "Friends" : status === "pending_sent" ? "Requested" : "Add friend"}
              </button>
            )
          )}
          {person && (
            <DropdownMenu>
              <DropdownMenuTrigger aria-label="More" style={{
                width: 38, height: 38, borderRadius: 19, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                background: "var(--surface)", border: "0.5px solid var(--hairline)", color: "var(--ink)",
              }}>
                <MoreHorizontal size={19} strokeWidth={2.2} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[210px]">
                <DropdownMenuItem onSelect={sharePassport}>
                  <Share /> Share passport
                </DropdownMenuItem>
                {!isOwn && !signedOut && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" disabled={reported} onSelect={() => setReportOpen(true)}>
                      <Flag /> {reported ? "Reported" : "Report user"}
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onSelect={() => setConfirm("block")}>
                      <UserX /> Block user
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {/* The passport grows to end level with the card beside it, so the tabs sit right under both. */}
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <div style={{ flex: "0 1 640px", minWidth: 0, width: "100%", maxWidth: 640, display: "flex", flexDirection: "column" }}>
            {!person ? (
              <>
                <PassportCardSkeleton fill />
                {/* The friends in common line's place. */}
                {!isOwn && !signedOut && <Bone style={{ width: 220, height: 30, borderRadius: 15, marginTop: 14 }} />}
              </>
            ) : (
              <PassportCard
                fill
                avatarUrl={person.avatar_url}
                name={name}
                username={person.username}
                microprint={microprint}
                stats={[
                  { label: "National Parks", value: String(person.parks_visited), of: String(person.parks_total || NATIONAL_PARK_COUNT) },
                  { label: "Park Areas", value: String(person.areas_visited ?? 0) },
                  { label: "Badges", value: String(earnedCount) },
                ]}
                ticksFilled={person.parks_visited}
                ticksTotal={person.parks_total}
                mrzLine1={mrz1}
                mrzLine2={mrz2}
              />
            )}
            {/* Friends in common. Left out entirely when there are none. */}
            {person && !isOwn && person.mutual_preview.length > 0 && (
              <button
                type="button"
                className="pq-mutuals"
                onClick={() => setMutualsOpen(true)}
                style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14, padding: 0, border: 0, background: "none", cursor: "pointer", fontFamily: "inherit", textAlign: "left", alignSelf: "flex-start" }}
              >
                <style>{`.pq-mutuals:hover > span:last-of-type { text-decoration: underline; text-underline-offset: 3px }`}</style>
                <span style={{ display: "flex" }}>
                  {person.mutual_preview.slice(0, 3).map((m, i) => (
                    <span key={m.clerk_user_id} style={{ marginLeft: i ? -8 : 0, borderRadius: "50%", border: "2px solid var(--bg)", display: "block" }}>
                      <Face url={m.avatar_url} name={m.display_name ?? m.username ?? "?"} size={26} />
                    </span>
                  ))}
                </span>
                <span style={{ fontSize: 14, color: "var(--ink-soft)" }}>
                  Friends with <b style={{ color: "var(--ink)" }}>{inCommon.names}</b>{inCommon.rest}
                </span>
              </button>
            )}
          </div>

          {!person && !isOwn && (
            <div style={{ flex: "1 1 280px", minWidth: 280, maxWidth: 440 }}>
              {signedOut ? <Bone style={{ height: 160, borderRadius: 18 }} /> : <YouAndSkeleton />}
            </div>
          )}
          {person && !isOwn && (
            <div style={{ flex: "1 1 280px", minWidth: 280, maxWidth: 440 }}>
              {locked ? (
                <div style={card}>
                  <span style={{ width: 44, height: 44, borderRadius: 22, background: "var(--surface-alt)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-soft)" }}>
                    <Lock size={20} strokeWidth={2.1} />
                  </span>
                  <div style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", marginTop: 12 }}>{first}&apos;s passport is private</div>
                  <p style={{ fontSize: 14.5, lineHeight: 1.5, color: "var(--ink-soft)", margin: "4px 0 0" }}>
                    Once you&apos;re friends you&apos;ll see their stamps, journal and badges.
                  </p>
                </div>
              ) : signedOut ? (
                <div style={card}>
                  <div style={{ fontSize: 17, fontWeight: 800, color: "var(--ink)" }}>Start your own passport</div>
                  <p style={{ fontSize: 14.5, lineHeight: 1.5, color: "var(--ink-soft)", margin: "4px 0 14px" }}>
                    Stamp every park you visit, and see which ones you and {first} have in common.
                  </p>
                  <button type="button" onClick={() => openAuth("signup")} style={friendBtn("green")}>Create free account</button>
                </div>
              ) : (
                <div style={card}>
                  <div style={{ fontSize: 17, fontWeight: 800, color: "var(--ink)" }}>You and {first}</div>
                  <div style={{ display: "flex", marginTop: 12 }}>
                    {[
                      { n: mineVisited.size, label: "Your parks", title: "See the parks you've been to", open: "mine" as const, any: mineParks.length > 0 },
                      { n: shared.length, label: "In common", green: true, title: "See the parks you have in common", open: "shared" as const, any: shared.length > 0 },
                      { n: person.parks_visited, label: `${first}'s parks`, title: `See the parks ${first}'s been to`, open: "theirsAll" as const, any: person.parks_visited > 0 },
                    ].map((c, i) => {
                      const Col = c.any ? "button" : "div";
                      return (
                      <Col key={c.label} {...(Col === "button" && { type: "button", title: c.title, onClick: () => setParksOpen(c.open) })} style={{
                        flex: 1, minWidth: 0, textAlign: "center", background: "none", border: 0, padding: 0, fontFamily: "inherit", cursor: Col === "button" ? "pointer" : undefined,
                        borderLeft: i === 1 || i === 2 ? "0.5px solid var(--hairline)" : "none",
                      }}>
                        <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: -0.5, color: c.green ? "var(--visited)" : "var(--ink)" }}>{c.n}</div>
                        <div style={{ fontSize: 13, color: "var(--ink-mute)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", padding: "0 4px" }}>{c.label}</div>
                      </Col>
                      );
                    })}
                  </div>
                  {shared.length > 0 && (
                    <div style={{ display: "flex", gap: 10, marginTop: 14, justifyContent: "center" }}>
                      {shared.slice(0, SHARED_SHOWN).map(s => (
                        <button key={s.park_code} onClick={() => setStampOpen(s)} title={s.name} style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }}>
                          <ParkStamp parkCode={s.park_code} name={s.name} states={s.states} colorIdx={s.colorIdx} size={64} idSuffix="-shared" />
                        </button>
                      ))}
                    </div>
                  )}
                  {shared.length > SHARED_SHOWN && (
                    <button type="button" onClick={() => setParksOpen("shared")} className="hover:underline" style={{ display: "block", margin: "10px auto 0", padding: 0, border: 0, background: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 700, color: "var(--primary)" }}>
                      See all {shared.length} in common
                    </button>
                  )}
                  {theirsOnly.length > 0 && (
                    <div style={{ marginTop: 16, paddingTop: 14, borderTop: "0.5px solid var(--hairline)" }}>
                      <div style={{ fontSize: 14.5, fontWeight: 700, color: "var(--ink)" }}>
                        {theirsOnly.length} {theirsOnly.length === 1 ? "park" : "parks"} {first}&apos;s been to that you haven&apos;t
                      </div>
                      <div style={{ fontSize: 13, color: "var(--ink-mute)", marginTop: 1 }}>Add one to your bucket list with +</div>
                      <div style={{ marginTop: 10 }}>
                      <CardRail label="parks" gap={8} arrowTop={74} onHover>
                        {theirsOnly.slice(0, IDEAS_SHOWN).map(s => {
                          const added = isBucketed(s.park_code);
                          const img = npsSized(s.image_url, 400);
                          return (
                            <Link key={s.park_code} href={`/parks/${s.park_code}`} style={{
                              position: "relative", flex: "0 0 112px", height: 140, scrollSnapAlign: "start", borderRadius: 14, overflow: "hidden",
                              background: "var(--surface-alt)", textDecoration: "none", display: "block",
                            }}>
                              {img && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={img} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
                              )}
                              <span style={{ position: "absolute", inset: 0, background: "linear-gradient(rgba(0,0,0,0) 45%, rgba(0,0,0,0.62))" }} />
                              <button
                                onClick={e => { e.preventDefault(); e.stopPropagation(); toggleBucket(s); }}
                                aria-label={added ? `Remove ${s.name} from your bucket list` : `Add ${s.name} to your bucket list`}
                                style={{
                                  position: "absolute", top: 7, right: 7, width: 28, height: 28, borderRadius: 14, border: 0, cursor: "pointer",
                                  background: added ? "#2F7A4A" : "rgba(18,17,14,0.55)", color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center",
                                }}
                              >
                                {added ? <Check size={16} strokeWidth={2.6} /> : <Plus size={16} strokeWidth={2.6} />}
                              </button>
                              <span style={{ position: "absolute", left: 9, right: 9, bottom: 8, color: "#FFFFFF" }}>
                                <span style={{ display: "block", fontSize: 13.5, fontWeight: 800, lineHeight: 1.2 }}>{shortPark(s.name)}</span>
                                <span style={{ display: "block", fontSize: 11.5, opacity: 0.85, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                  {statesLabel(s.states, 14)}
                                </span>
                              </span>
                            </Link>
                          );
                        })}
                        {theirsOnly.length > 2 && (
                          <button type="button" onClick={() => setParksOpen("theirs")} style={{
                            flex: "0 0 112px", height: 140, borderRadius: 14, border: 0, cursor: "pointer", background: "var(--surface-alt)", scrollSnapAlign: "start",
                            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, fontFamily: "inherit", fontSize: 14, fontWeight: 700, color: "var(--primary)",
                          }}>
                            See all {theirsOnly.length}
                            <ArrowRight size={18} strokeWidth={2.2} />
                          </button>
                        )}
                      </CardRail>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {person && !locked && (
          <>
            <FavoritesCard
              own={isOwn}
              title={isOwn ? "Your favorite parks" : `${first}'s favorite parks`}
              favorites={person.favorites ?? []}
              onOpenPark={f => setStampOpen(stamps.find(s => s.park_code === f.park_code) ?? null)}
              onSeeAll={() => setFavoritesOpen(true)}
              style={{ marginTop: 24 }}
            />
            <ParksDialog
              open={favoritesOpen}
              onOpenChange={setFavoritesOpen}
              title={`${first}'s favorite parks`}
              parks={(person.favorites ?? []).map(f => ({ ...f, colorIdx: stampSeed(f.park_code) }))}
              ranked
              visited={signedOut ? undefined : mineAll}
            />
            <div role="tablist" style={{ display: "inline-flex", padding: 3, borderRadius: 13, background: "var(--surface-alt)", margin: "24px 0 20px" }}>
              {(["stamps", "journal", "badges"] as Tab[]).map(t => {
                const on = tab === t;
                return (
                  <button key={t} role="tab" aria-selected={on} onClick={() => setTab(t)} style={{
                    height: 34, padding: "0 20px", borderRadius: 10, border: 0, cursor: "pointer", fontFamily: "inherit",
                    fontSize: 14.5, fontWeight: on ? 700 : 600, color: on ? "var(--ink)" : "var(--ink-soft)",
                    background: on ? "var(--surface)" : "transparent", boxShadow: on ? "0 1px 4px rgba(0,0,0,0.1)" : "none",
                  }}>
                    {t === "stamps" ? "Stamps" : t === "journal" ? "Journal" : "Badges"}
                  </button>
                );
              })}
            </div>

            {tab === "stamps" && (stamps.length === 0 ? (
              // Stamps you can't see aren't no stamps (hiddenStamps.ts).
              <p style={empty}>
                {(!isOwn && hiddenStampsLine(first, person.hidden_stamps, person.parks_visited))
                  || `${isOwn ? "You haven't" : `${first} hasn't`} stamped any National Parks yet.`}
              </p>
            ) : (
              <>
                <div style={{ marginBottom: 20 }}><StampFilterPills stamps={stamps} value={stampFilter} onChange={setPickedStamps} /></div>
                <div style={{ display: "grid", gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`, gap: "22px 10px" }}>
                {shownStamps.map(s => {
                  const been = !isOwn && mineAll.has(s.park_code);
                  const quiet = mixedStamps && !s.is_national_park;
                  return (
                    <button key={s.park_code} onClick={() => setStampOpen(s)} className="pq-person-stamp" style={{
                      display: "flex", flexDirection: "column", alignItems: "center", gap: 6, background: "none", border: 0, padding: 0, cursor: "pointer", fontFamily: "inherit",
                    }}>
                      <span><ParkStamp parkCode={s.park_code} name={s.name} states={s.states} colorIdx={s.colorIdx} size={92} idSuffix="-person" /></span>
                      <span style={{ fontSize: 13.5, fontWeight: quiet ? 500 : 700, color: quiet ? "var(--ink-mute)" : "var(--ink)", textAlign: "center", lineHeight: 1.25 }}>{shortPark(s.name)}</span>
                      <span style={{ fontSize: 12.5, fontWeight: been ? 700 : 400, color: been ? "var(--visited)" : "var(--ink-mute)" }}>
                        {been ? "You've been" : statesLabel(s.states, 16)}
                      </span>
                    </button>
                  );
                })}
                </div>
                {/* The passport total counts these too, so say why the grid is shorter. Only National Parks are counted. */}
                {!isOwn && stampFilter !== "other" && (() => {
                  const more = hiddenStampsMoreLine(person.hidden_stamps, npStamps.length, person.parks_visited);
                  return more ? <p style={{ ...empty, fontSize: 14, marginTop: 20 }}>{more}</p> : null;
                })()}
              </>
            ))}

            {tab === "journal" && (posts.length === 0 ? (
              <p style={empty}>{isOwn ? "You haven't" : `${first} hasn't`} shared any posts yet.</p>
            ) : (
              <div style={{ maxWidth: 620, display: "flex", flexDirection: "column", gap: 16 }}>
                {posts.map(p => (
                  <PostCard
                    key={p.id}
                    post={p}
                    onLike={handleLike}
                    from={`/u/${person.username}`}
                    onDelete={id => setPosts(list => list.filter(x => x.id !== id))}
                    onUserBlocked={() => router.push("/feed")}
                  />
                ))}
              </div>
            ))}

            {tab === "badges" && (theirBadges.length === 0 ? (
              <p style={empty}>{isOwn ? "You haven't" : `${first} hasn't`} earned any badges yet.</p>
            ) : (
              <BadgeGrid
                badges={theirBadges}
                onOpen={b => setBadgeOpen(person.badges.find(x => x.badge_id === b.id) ?? null)}
                caption={isOwn ? undefined : b => {
                  const mine = myBadges.get(b.id);
                  return mine ? { text: mine.earned ? "You have it too" : "You don't have this yet", shared: mine.earned } : null;
                }}
              />
            ))}
          </>
        )}
      </div>
      <style>{`.pq-person-stamp > span:first-child { transition: transform 160ms } .pq-person-stamp:hover > span:first-child { transform: translateY(-3px) rotate(-3deg) }`}</style>

      <StampLightbox
        stamp={stampOpen}
        // Your own profile: your trips there, as on /passport.
        visits={stampOpen && isOwn ? myVisits.filter(v => v.park_code === stampOpen.park_code && !v.is_bucket_list && v.visited_date) : []}
        bucketListed={stampOpen ? isBucketed(stampOpen.park_code) : false}
        owner={stampOpen && !isOwn ? {
          name: first,
          stampedOn: stampOpen.visited_date,
          precision: stampOpen.precision,
          youveBeen: mineAll.has(stampOpen.park_code),
          bucketListed: isBucketed(stampOpen.park_code),
          onToggleBucket: () => toggleBucket(stampOpen),
        } : undefined}
        onClose={() => setStampOpen(null)}
      />
      <BadgeLightbox
        badge={openBadge}
        owner={openBadge && !isOwn ? {
          name: first,
          youHaveIt: !!openMine?.earned,
          yours: openMine && openMine.progress_target
            ? { have: openMine.progress_current ?? 0, goal: openMine.progress_target } : null,
        } : undefined}
        onClose={() => setBadgeOpen(null)}
      />

      {reportOpen && person && (
        <ReportDialog
          targetType="user"
          targetId={person.clerk_user_id}
          onClose={() => setReportOpen(false)}
          onSubmitted={() => { setReported(true); toast("Report submitted. We'll review it."); }}
        />
      )}
      {person && (
        <PeopleDialog open={mutualsOpen} onOpenChange={setMutualsOpen} title="Friends in common" groups={[{ people: person.mutual_preview }]} />
      )}
      <ParksDialog open={parksOpen === "mine"} onOpenChange={o => { if (!o) setParksOpen(null); }} title="Your parks" parks={mineParks} />
      <ParksDialog open={parksOpen === "shared"} onOpenChange={o => { if (!o) setParksOpen(null); }} title="Parks in common" parks={shared} />
      <ParksDialog
        open={parksOpen === "theirs"}
        onOpenChange={o => { if (!o) setParksOpen(null); }}
        title={`${first}'s been, you haven't`}
        parks={theirsOnly}
        bucket={{ has: isBucketed, toggle: toggleBucket }}
      />
      <ParksDialog
        open={parksOpen === "theirsAll"}
        onOpenChange={o => { if (!o) setParksOpen(null); }}
        title={`${first}'s parks`}
        parks={npStamps}
        bucket={{ has: isBucketed, toggle: toggleBucket }}
        visited={mineVisited}
        // None of theirs to list: say why, as their Stamps tab does.
        note={person && (npStamps.length
          ? hiddenStampsMoreLine(person.hidden_stamps, npStamps.length, person.parks_visited)
          : hiddenStampsLine(first, person.hidden_stamps, person.parks_visited))}
      />
      <ConfirmDialog
        open={confirm === "cancel"}
        onOpenChange={o => { if (!o) setConfirm(null); }}
        title="Cancel request"
        body={`Cancel your friend request to ${name}?`}
        cancelLabel="Keep"
        confirmLabel="Cancel request"
        destructive
        onConfirm={() => runFriend("DELETE", "none")}
      />
      <ConfirmDialog
        open={confirm === "unfriend"}
        onOpenChange={o => { if (!o) setConfirm(null); }}
        title={`Unfriend ${name}?`}
        body="You'll stop seeing each other's friends-only posts. They won't be notified."
        confirmLabel="Unfriend"
        destructive
        onConfirm={() => runFriend("DELETE", "none")}
      />
      <ConfirmDialog
        open={confirm === "block"}
        onOpenChange={o => { if (!o) setConfirm(null); }}
        title={`Block ${name}?`}
        body="They won't be able to see your posts or contact you, and you won't see theirs."
        confirmLabel="Block"
        destructive
        onConfirm={block}
      />
    </Shell>
  );
}

/** Signed in: the app's shell. Signed out: the public header, the page, a
 *  sign-up banner and the footer, and on phones the same "open in the app"
 *  offer the old public profile made. */
function Shell({ signedOut, username, name, children }: { signedOut: boolean; username: string; name: string; children: React.ReactNode }) {
  const [appOffer, setAppOffer] = useState(false);
  const openApp = useCallback(() => { window.location.href = `parkquest://u/${username}`; }, [username]);
  useEffect(() => {
    if (!signedOut || !isMobileBrowser()) return;
    setAppOffer(true);
    openApp();
  // Once per page, not again when the name arrives.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedOut]);
  if (!signedOut) return <DesktopShell>{children}</DesktopShell>;
  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg)", display: "flex", flexDirection: "column" }}>
      <PublicNav redirectTo={`/u/${username}`} />
      <div style={{ flex: 1 }}>{children}</div>
      <SignUpBanner title={`Join ${name} on ParkQuest`} sub="Stamp a passport for every park you visit, earn badges, and see where your friends have been." />
      <PublicFooter />
      {appOffer && (
        <OpenInAppOverlay
          title="Open this profile in the app"
          description="See their stamps, badges and posts, and add them as a friend, in the ParkQuest app."
          onDismiss={() => setAppOffer(false)}
          onOpenApp={openApp}
          appStoreUrl={APP_STORE_URL}
        />
      )}
    </div>
  );
}

const card: React.CSSProperties = {
  background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, padding: 18,
};

function Bone({ style }: { style: React.CSSProperties }) {
  return <div aria-hidden className="animate-pulse" style={{ background: "var(--surface-alt)", ...style }} />;
}

/** The "You and…" card while it loads, laid out like the full one so the passport beside it starts at its final height. */
function YouAndSkeleton() {
  const words = (text: string) => (
    <span className="animate-pulse" style={{ background: "var(--surface-alt)", color: "transparent", borderRadius: 6 }}>{text}</span>
  );
  return (
    <div aria-hidden style={card}>
      <div style={{ fontSize: 17, fontWeight: 800 }}>{words("You and them")}</div>
      <div style={{ display: "flex", marginTop: 12 }}>
        {["Your parks", "In common", "Their parks"].map(label => (
          <div key={label} style={{ flex: 1, minWidth: 0, textAlign: "center" }}>
            <div style={{ fontSize: 26, fontWeight: 800 }}>{words("00")}</div>
            <div style={{ fontSize: 13 }}>{words(label)}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 10, marginTop: 14, justifyContent: "center" }}>
        {[0, 1, 2, 3].map(i => <Bone key={i} style={{ width: 64, height: 64, borderRadius: 32 }} />)}
      </div>
      <div style={{ marginTop: 16, paddingTop: 14, borderTop: "0.5px solid var(--hairline)" }}>
        <div style={{ fontSize: 14.5, fontWeight: 700 }}>{words("Parks you haven't been to")}</div>
        <div style={{ fontSize: 13, marginTop: 1 }}>{words("Add one to your bucket list")}</div>
        <div style={{ display: "flex", gap: 8, marginTop: 10, overflow: "hidden", paddingBottom: 2 }}>
          {[0, 1, 2].map(i => <Bone key={i} style={{ flex: "0 0 112px", height: 140, borderRadius: 14 }} />)}
        </div>
      </div>
    </div>
  );
}
const empty: React.CSSProperties = { fontSize: 15, color: "var(--ink-mute)", margin: "8px 0" };
const friendBtn = (tone: "green" | "neutral"): React.CSSProperties => ({
  height: 38, padding: "0 16px", borderRadius: 19, cursor: "pointer", fontFamily: "inherit", fontSize: 14.5, fontWeight: 700,
  display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap",
  border: tone === "green" ? "none" : "0.5px solid var(--hairline)",
  background: tone === "green" ? "var(--visited)" : "var(--surface)",
  color: tone === "green" ? "#FFFFFF" : "var(--ink)",
});
