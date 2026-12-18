"use client";

import { useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { DesktopButton } from "@/components/desktop/DesktopButton";
import { LogVisitModal, type VisitDraft } from "@/components/LogVisitModal";
import { PostCard, Avatar, type FeedPost } from "@/components/PostCard";
import { NATIONAL_PARK_COUNT_FALLBACK } from "@/lib/useNationalParkCount";
import { TeamStar } from "@/components/AdminStar";

// ── Types for right rail ──────────────────────────────────────────────────────

interface SuggestedUser {
  clerk_user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  mutual_friends: number;
  shared_parks: number;
  visit_count: number;
}

interface TrendingPark {
  park_code: string | null;
  park_name: string | null;
  post_count: number;
  period: 'week' | 'all_time' | 'popular';
}

// ── QuestRing ─────────────────────────────────────────────────────────────────

function QuestRing({ visited, total }: { visited: number; total: number }) {
  const id = useId().replace(/:/g, "");
  const pct = total > 0 ? visited / total : 0;
  const circ = 2 * Math.PI * 34;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ position: "relative", width: 80, height: 80, flexShrink: 0 }}>
        <svg width="80" height="80" viewBox="0 0 80 80">
          <defs>
            <linearGradient id={`qr${id}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--primary)" />
              <stop offset="100%" stopColor="var(--accent)" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="34" stroke="var(--hairline)" strokeWidth="5" fill="none" />
          <circle
            cx="40" cy="40" r="34"
            stroke={`url(#qr${id})`} strokeWidth="5" fill="none"
            strokeLinecap="round"
            strokeDasharray={`${pct * circ} ${circ}`}
            transform="rotate(-90 40 40)"
          />
        </svg>
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        }}>
          <div style={{ fontWeight: 900, fontSize: 22, color: "var(--ink)", letterSpacing: -0.6, lineHeight: 1 }}>
            {visited}
          </div>
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-mute)", marginTop: 2 }}>
            of {total}
          </div>
        </div>
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: "var(--ink)" }}>
          {Math.round(pct * 100)}% complete
        </div>
        <div style={{ fontSize: 12, color: "var(--ink-mute)", marginTop: 3 }}>
          {total - visited} {total - visited === 1 ? "park" : "parks"} remaining
        </div>
      </div>
    </div>
  );
}

// ── RailPanel ─────────────────────────────────────────────────────────────────

// Sentence-case title, an optional action, then the body (v2.1 redesign).
function RailPanel({ title, action, children }: {
  title: string; action?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, overflow: "hidden" }}>
      <div style={{ padding: "14px 16px 4px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 16, color: "var(--ink)", letterSpacing: -0.2 }}>{title}</div>
        {action}
      </div>
      <div style={{ padding: "10px 16px 16px" }}>{children}</div>
    </div>
  );
}

// ── Right rail ────────────────────────────────────────────────────────────────

function FeedRightRail({
  visited, total, suggestions, suggestionsLoading, onAddFriend, trending, trendingLoading,
}: {
  visited: number; total: number;
  suggestions: SuggestedUser[]; suggestionsLoading: boolean;
  onAddFriend: (userId: string) => Promise<void>;
  trending: TrendingPark[]; trendingLoading: boolean;
}) {
  const [sentSet, setSentSet] = useState<Set<string>>(new Set());
  const [pendingSet, setPendingSet] = useState<Set<string>>(new Set());

  const handleAdd = async (userId: string) => {
    if (sentSet.has(userId) || pendingSet.has(userId)) return;
    setPendingSet(prev => new Set(prev).add(userId));
    try {
      await onAddFriend(userId);
      setSentSet(prev => new Set(prev).add(userId));
    } finally {
      setPendingSet(prev => { const s = new Set(prev); s.delete(userId); return s; });
    }
  };

  return (
    <div style={{ padding: "20px 16px 32px", display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Quest ring */}
      <RailPanel title="Your National Parks" action={
        <Link href="/map" style={{ textDecoration: "none" }}>
          <DesktopButton ghost size="sm">Map</DesktopButton>
        </Link>
      }>
        <QuestRing visited={visited} total={total} />
      </RailPanel>

      {/* People you may know */}
      <RailPanel title="People you may know" action={
        <Link href="/friends" style={{ textDecoration: "none" }}>
          <DesktopButton ghost size="sm">See all</DesktopButton>
        </Link>
      }>
        {suggestionsLoading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {[55, 70, 45, 65].map((nameW, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: "50%", background: "var(--surface-alt)", flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
                  <div style={{ height: 12, width: `${nameW}%`, borderRadius: 4, background: "var(--surface-alt)" }} />
                  <div style={{ height: 10, width: `${nameW - 15}%`, borderRadius: 4, background: "var(--surface-alt)" }} />
                </div>
                <div style={{ height: 26, width: 74, borderRadius: 100, border: "1px solid var(--hairline)", flexShrink: 0 }} />
              </div>
            ))}
          </div>
        ) : suggestions.length === 0 ? (
          <div style={{ fontSize: 12, color: "var(--ink-mute)", textAlign: "center", padding: "8px 0" }}>
            No suggestions yet. Add a few friends and more will show up here.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {suggestions.map((u) => {
              const name = u.display_name ?? u.username ?? "Explorer";
              const handle = u.username ? `@${u.username}` : "";
              const isSent    = sentSet.has(u.clerk_user_id);
              const isPending = pendingSet.has(u.clerk_user_id);
              const subtext = u.mutual_friends > 0
                ? `${u.mutual_friends} mutual friend${u.mutual_friends !== 1 ? "s" : ""}`
                : u.shared_parks > 0
                ? `${u.shared_parks} shared park${u.shared_parks !== 1 ? "s" : ""}`
                : u.visit_count > 0
                ? `${u.visit_count} park${u.visit_count !== 1 ? "s" : ""} visited`
                : "Explorer";
              return (
                <div key={u.clerk_user_id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Link href={`/u/${u.username}?from=/feed`} style={{ textDecoration: "none", flexShrink: 0 }}>
                    <Avatar url={u.avatar_url} name={name} size={34} />
                  </Link>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Link href={`/u/${u.username}?from=/feed`} style={{ textDecoration: "none" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}><div style={{ fontWeight: 700, fontSize: 12.5, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</div><TeamStar username={u.username} size={12} /></div>
                    </Link>
                    <div style={{ fontSize: 11, color: "var(--ink-mute)" }}>
                      {handle && `${handle} · `}{subtext}
                    </div>
                  </div>
                  <button
                    onClick={() => handleAdd(u.clerk_user_id)}
                    disabled={isSent || isPending}
                    style={{
                      background: isSent ? "var(--surface-alt)" : "transparent",
                      border: `1px solid ${isSent ? "var(--hairline)" : "var(--primary)"}`,
                      color: isSent ? "var(--ink-mute)" : "var(--primary)",
                      padding: "4px 10px", borderRadius: 100,
                      cursor: isSent || isPending ? "default" : "pointer",
                      fontFamily: "var(--font-sans)", fontWeight: 700, fontSize: 11,
                      opacity: isPending ? 0.6 : 1, transition: "all 140ms ease", whiteSpace: "nowrap",
                    }}
                  >
                    {isSent ? "Sent" : isPending ? "…" : "Add friend"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </RailPanel>

      {/* Trending */}
      <RailPanel title={
        trending.length > 0 && trending[0].period === 'week' ? "Most posted this week"
        : trending.length > 0 && trending[0].period === 'popular' ? "Most visited parks"
        : "Most posted parks"
      }>
        <style>{`.pq-trending-link:hover > div { text-decoration: underline; text-underline-offset: 2px; }`}</style>
        {trendingLoading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[70, 55, 65, 50, 60].map((w, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 0" }}>
                <div style={{ width: 18, height: 12, borderRadius: 3, background: "var(--surface-alt)", flexShrink: 0 }} />
                <div style={{ flex: 1, height: 12, width: `${w}%`, borderRadius: 3, background: "var(--surface-alt)" }} />
                <div style={{ width: 40, height: 12, borderRadius: 3, background: "var(--surface-alt)", flexShrink: 0 }} />
              </div>
            ))}
          </div>
        ) : trending.length === 0 ? (
          <div style={{ fontSize: 12, color: "var(--ink-mute)", textAlign: "center", padding: "8px 0" }}>
            No posts yet. Be the first to share a park.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {trending.map((t, i) => (
              <div key={t.park_code ?? i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0" }}>
                <div style={{ width: 18, fontSize: 12.5, color: "var(--ink-mute)", fontWeight: 700, flexShrink: 0 }}>
                  {i + 1}.
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  {t.park_code ? (
                    <Link href={`/parks/${t.park_code}`} className="pq-trending-link" style={{ textDecoration: "none" }}>
                      <div style={{
                        fontWeight: 600, fontSize: 12.5, color: "var(--ink)",
                        whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                      }}>
                        {t.park_name ?? t.park_code}
                      </div>
                    </Link>
                  ) : (
                    <div style={{
                      fontWeight: 600, fontSize: 12.5, color: "var(--ink)",
                      whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                    }}>
                      {t.park_name ?? "Unknown park"}
                    </div>
                  )}
                </div>
                <div style={{ fontSize: 12, color: "var(--ink-mute)", fontWeight: 600, flexShrink: 0 }}>
                  {t.post_count} {t.period === 'popular' ? (t.post_count === 1 ? 'visit' : 'visits') : (t.post_count === 1 ? 'post' : 'posts')}
                </div>
              </div>
            ))}
          </div>
        )}
      </RailPanel>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function FeedPage() {
  const { isLoaded, isSignedIn } = useUser();
  const router = useRouter();

  const [posts, setPosts]   = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [visited, setVisited] = useState(0);
  const [total, setTotal]   = useState(NATIONAL_PARK_COUNT_FALLBACK);
  const [showCreate, setShowCreate] = useState(false);
  const [editDraft, setEditDraft] = useState<Partial<VisitDraft> | undefined>();
  // Everyone or Friends, then the kind of post (v2.1 redesign, as in the app).
  const [scope, setScope] = useState<"everyone" | "friends">("everyone");
  const [filterType, setFilterType] = useState<"all" | "visits" | "firsts" | "badges">("all");
  const [suggestions, setSuggestions] = useState<SuggestedUser[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(true);
  const [trending, setTrending] = useState<TrendingPark[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(true);

  useEffect(() => {
    if (isLoaded && !isSignedIn) router.push("/sign-in?redirect=/feed");
  }, [isLoaded, isSignedIn, router]);

  useEffect(() => {
    if (!isSignedIn) return;

    Promise.all([
      fetch("/api/feed").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/visits").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/parks").then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([feedPosts, visits, parks]) => {
        setPosts(feedPosts);
        // National Parks stamped, of the 64 (not every park area, not every trip).
        const nps = new Set((parks as Array<{ park_code: string; is_national_park?: boolean }>)
          .filter(p => p.is_national_park).map(p => p.park_code));
        const v = new Set((visits as Array<{ park_code: string; is_bucket_list: boolean; visited_date: string | null }>)
          .filter(v => !v.is_bucket_list && v.visited_date && nps.has(v.park_code)).map(v => v.park_code)).size;
        setVisited(v);
        if (nps.size) setTotal(nps.size);
      })
      .catch(console.error)
      .finally(() => setLoading(false));

    fetch("/api/users/suggestions")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setSuggestions(data))
      .catch(console.error)
      .finally(() => setSuggestionsLoading(false));

    fetch("/api/posts/trending")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setTrending(data))
      .catch(console.error)
      .finally(() => setTrendingLoading(false));
  }, [isSignedIn]);

  const handleAddFriend = async (targetId: string) => {
    await fetch("/api/friends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: targetId }),
    });
  };

  const handleLike = async (postId: number, currentlyLiked: boolean) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, liked_by_me: !currentlyLiked, like_count: p.like_count + (currentlyLiked ? -1 : 1) }
          : p
      )
    );
    try {
      if (currentlyLiked) {
        await fetch(`/api/likes?postId=${postId}`, { method: "DELETE" });
      } else {
        await fetch("/api/likes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ postId }),
        });
      }
    } catch {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, liked_by_me: currentlyLiked, like_count: p.like_count + (currentlyLiked ? 1 : -1) }
            : p
        )
      );
    }
  };

  const refreshFeed = () =>
    fetch("/api/feed").then(r => r.ok ? r.json() : []).then(setPosts).catch(() => {});

  // The dialog loads the whole visit itself.
  const handleEditVisit = (visitId: number) => setEditDraft({ visitId });

  return (
    <>
      <LogVisitModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onPosted={() => { setShowCreate(false); refreshFeed(); }}
      />
      <LogVisitModal
        open={!!editDraft}
        editMode
        initialDraft={editDraft}
        onClose={() => setEditDraft(undefined)}
        onPosted={() => { setEditDraft(undefined); refreshFeed(); }}
      />
      <DesktopShell
        onLogVisit={() => setShowCreate(true)}
        rightRail={
          <FeedRightRail
            visited={visited} total={total}
            suggestions={suggestions} suggestionsLoading={suggestionsLoading}
            onAddFriend={handleAddFriend}
            trending={trending} trendingLoading={trendingLoading}
          />
        }
      >
        <div style={{
          padding: "28px 32px 48px", display: "flex", flexDirection: "column",
          gap: 16, maxWidth: 680, margin: "0 auto",
        }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-mute)" }}>Friends and the community</div>
            <h1 style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.9, color: "var(--ink)", margin: "2px 0 0" }}>Feed</h1>
          </div>
          {/* Everyone / Friends, then the filter chips */}
          {!loading && posts.length > 0 && (
            <div role="tablist" style={{ display: "flex", padding: 3, borderRadius: 13, background: "var(--surface-alt)" }}>
              {(["everyone", "friends"] as const).map(t => {
                const on = scope === t;
                return (
                  <button key={t} role="tab" aria-selected={on} onClick={() => setScope(t)} style={{
                    flex: 1, height: 34, borderRadius: 10, border: 0, cursor: "pointer", fontFamily: "inherit",
                    fontSize: 14.5, fontWeight: on ? 700 : 600, color: on ? "var(--ink)" : "var(--ink-soft)",
                    background: on ? "var(--surface)" : "transparent", boxShadow: on ? "0 1px 4px rgba(0,0,0,0.1)" : "none",
                  }}>
                    {t === "everyone" ? "Everyone" : "Friends"}
                  </button>
                );
              })}
            </div>
          )}
          {!loading && posts.length > 0 && (
            <div style={{ display: "flex", gap: 8, overflowX: "auto" }}>
              {(["all", "visits", "firsts", "badges"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setFilterType(t)}
                  aria-pressed={filterType === t}
                  style={{
                    height: 34, padding: "0 15px", borderRadius: 17, fontSize: 14, fontWeight: 600, fontFamily: "inherit",
                    cursor: "pointer", border: "0.5px solid",
                    borderColor: filterType === t ? "var(--primary)" : "var(--hairline)",
                    background: filterType === t ? "var(--primary)" : "var(--surface)",
                    color: filterType === t ? "#FFFBF1" : "var(--ink-soft)",
                    transition: "all 120ms ease",
                  }}
                >
                  {t === "all" ? "All" : t === "visits" ? "Visits" : t === "firsts" ? "Firsts" : "Badges"}
                </button>
              ))}
            </div>
          )}

          {loading && [0, 1].map(i => (
            <div key={i} aria-hidden style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 22, padding: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 40, height: 40, borderRadius: 20, background: "var(--surface-alt)" }} />
                <div style={{ flex: 1 }}>
                  <div style={{ width: 140, height: 13, borderRadius: 5, background: "var(--surface-alt)" }} />
                  <div style={{ width: 90, height: 11, borderRadius: 5, background: "var(--surface-alt)", marginTop: 6 }} />
                </div>
              </div>
              <div style={{ height: 300, borderRadius: 16, background: "var(--surface-alt)", marginTop: 16 }} />
            </div>
          ))}

          {(() => {
            // Friends includes your own posts (is_friend_post covers both).
            // Firsts: a first visit to one of the National Parks, the posts
            // with the "First visit" band.
            const filtered = posts.filter(p =>
              (scope === "everyone" || p.is_friend_post) && (
                filterType === "visits" ? !!p.visit_id :
                filterType === "firsts" ? !p.badge_id && !!p.visit_id && Number(p.visit_ordinal) === 1 && !!p.is_national_park :
                filterType === "badges" ? !!p.badge_id :
                true
              )
            );
            return (
              <>
                {!loading && filtered.length === 0 && (
                  <div style={{ textAlign: "center", padding: "60px 0", color: "var(--ink-mute)", fontSize: 14 }}>
                    {posts.length === 0 ? "No posts yet. Be the first to share a park."
                      : filterType === "all" ? "No posts from friends yet."
                      : `No ${filterType} here yet.`}
                  </div>
                )}
                {filtered.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    onLike={handleLike}
                    from="/feed"
                    onDelete={id => setPosts(prev => prev.filter(p => p.id !== id))}
                    onEditVisit={handleEditVisit}
                    onUserBlocked={userId => setPosts(prev => prev.filter(p => p.clerk_user_id !== userId))}
                  />
                ))}
                {!loading && filtered.length > 0 && (
                  <div style={{ textAlign: "center", padding: "14px 0 6px", fontSize: 14, color: "var(--ink-mute)" }}>
                    You&apos;re all caught up
                  </div>
                )}
              </>
            );
          })()}
        </div>
      </DesktopShell>
    </>
  );
}
