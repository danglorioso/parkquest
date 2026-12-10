"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { ADMIN_NAV } from "@/components/admin/nav";
import { fullStateName } from "@/lib/stateNames";

// The admin ⌘K palette (v3 redesign, session 41): admin sections, then
// people, parks and posts from /api/admin/search.

interface Person { username: string; display_name: string | null; avatar_url: string | null; joined: string }
interface Park { park_code: string; name: string; designation: string | null; states: string; image_url: string | null }
interface Post { id: number; caption: string | null; username: string | null; park_name: string | null; created: string }
interface Results { people: Person[]; parks: Park[]; posts: Post[] }

const EMPTY: Results = { people: [], parks: [], posts: [] };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Mar 2026" from YYYY-MM-DD, without going through Date (no time-zone shift). */
function monthYear(day: string) {
  const [y, m] = day.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

const ellipsis: React.CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };

export function AdminSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Results>(EMPTY);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      fetch(`/api/admin/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        .then(r => (r.ok ? r.json() : EMPTY))
        .then((d: Results) => { setResults(d); setLoading(false); })
        .catch(() => {});
    }, 180);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  const go = (href: string) => {
    onOpenChange(false);
    setQ("");
    setResults(EMPTY);
    router.push(href);
  };

  const term = q.trim().toLowerCase();
  const sections = ADMIN_NAV.flatMap(g => g.items).filter(i => !term || i.label.toLowerCase().includes(term));
  const searching = term.length >= 2;
  const { people, parks, posts } = searching ? results : EMPTY;

  return (
    <CommandDialog
      open={open}
      onOpenChange={o => { onOpenChange(o); if (!o) { setQ(""); setResults(EMPTY); } }}
      title="Search admin"
      description="Search people, parks and posts"
      commandProps={{ shouldFilter: false, loop: true }}
    >
      <CommandInput value={q} onValueChange={setQ} placeholder="People, parks or posts" />
      <CommandList>
        {searching && !loading && !people.length && !parks.length && !posts.length && !sections.length && (
          <CommandEmpty>Nothing matches “{q.trim()}”.</CommandEmpty>
        )}
        {sections.length > 0 && (
          <CommandGroup heading={searching ? "Sections" : "Go to"}>
            {sections.map(s => {
              const Icon = s.icon;
              return (
                <CommandItem key={s.href} value={`nav-${s.href}`} onSelect={() => go(s.href)}>
                  <Icon style={{ width: 17, height: 17, color: "var(--ink-mute)" }} strokeWidth={1.9} />
                  <span style={{ flex: 1 }}>{s.label}</span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}
        {people.length > 0 && (
          <CommandGroup heading="People">
            {people.map(u => (
              <CommandItem key={u.username} value={`person-${u.username}`} onSelect={() => go(`/admin/users/${u.username}`)}>
                {u.avatar_url ? (
                  <img src={u.avatar_url} alt="" style={{ width: 32, height: 32, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
                ) : (
                  <div style={{ width: 32, height: 32, borderRadius: "50%", background: "var(--primary)", color: "#FFFBF1", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13, flexShrink: 0 }}>
                    {(u.display_name || u.username)[0]?.toUpperCase()}
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 650, color: "var(--ink)", ...ellipsis }}>{u.display_name || `@${u.username}`}</div>
                  <div style={{ fontSize: 13, color: "var(--ink-mute)", ...ellipsis }}>@{u.username} · joined {monthYear(u.joined)}</div>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {parks.length > 0 && (
          <CommandGroup heading="Parks">
            {parks.map(p => (
              <CommandItem key={p.park_code} value={`park-${p.park_code}`} onSelect={() => go(`/admin/parks?edit=${p.park_code}`)}>
                <div style={{ width: 36, height: 36, borderRadius: 8, overflow: "hidden", flexShrink: 0, background: "var(--surface-alt)" }}>
                  {p.image_url ? <img src={p.image_url} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 650, color: "var(--ink)", ...ellipsis }}>{p.name}</div>
                  <div style={{ fontSize: 13, color: "var(--ink-mute)", ...ellipsis }}>
                    {[p.designation, fullStateName(p.states.split(",")[0]?.trim() ?? "")].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <span style={{ fontSize: 12.5, color: "var(--ink-mute)", fontWeight: 600 }}>Edit</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {posts.length > 0 && (
          <CommandGroup heading="Posts">
            {posts.map(p => (
              <CommandItem key={p.id} value={`post-${p.id}`} onSelect={() => go(`/p/${p.id}`)}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, color: "var(--ink)", ...ellipsis }}>{p.caption?.trim() || p.park_name || "Post"}</div>
                  <div style={{ fontSize: 13, color: "var(--ink-mute)", ...ellipsis }}>
                    {[p.username ? `@${p.username}` : null, p.caption?.trim() ? p.park_name : null, monthYear(p.created)].filter(Boolean).join(" · ")}
                  </div>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
      <div style={{ display: "flex", gap: 14, padding: "8px 16px", borderTop: "0.5px solid var(--hairline)", fontSize: 12.5, color: "var(--ink-mute)" }}>
        <span>↑↓ to move</span><span>↵ to open</span><span>esc to close</span>
      </div>
    </CommandDialog>
  );
}
