"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";

// Log a visit's Activities and Who came along? pickers (moved out of the
// old LogVisitModal, v2.1 redesign session 37).

interface FollowUser { clerk_user_id: string; username: string; display_name?: string | null; avatar_url: string | null; }

export const ALL_ACTIVITIES = [
  "hiking","camping","backpacking","climbing","kayaking","rafting",
  "fishing","diving","wildlife","photography","stargazing","tours",
  "cycling","mountaineering",
];

// Maps each internal activity ID to keywords found in NPS activity name strings
const ACTIVITY_KEYWORDS: Record<string, string[]> = {
  hiking:         ["hiking", "hike", "trail"],
  camping:        ["camping"],
  backpacking:    ["backpacking"],
  climbing:       ["climbing"],
  kayaking:       ["kayaking", "canoeing", "paddling"],
  rafting:        ["rafting"],
  fishing:        ["fishing"],
  diving:         ["diving", "scuba", "snorkeling"],
  wildlife:       ["wildlife", "birding", "bird watching", "wildlife watching"],
  photography:    ["photography"],
  stargazing:     ["stargazing", "astronomy"],
  tours:          ["guided", "tour", "ranger program", "auto and atv"],
  cycling:        ["biking", "cycling", "bicycle"],
  mountaineering: ["mountaineering"],
};

export function matchActivities(npsNames: string[]): string[] {
  const lower = npsNames.map(n => n.toLowerCase());
  return ALL_ACTIVITIES.filter(id =>
    (ACTIVITY_KEYWORDS[id] ?? [id]).some(kw => lower.some(n => n.includes(kw)))
  );
}

export function ActivityPicker({ value, onChange, options = ALL_ACTIVITIES, npsActivityNames = [] }: {
  value: string[];
  onChange: (v: string[]) => void;
  options?: string[];
  npsActivityNames?: string[];
}) {
  const [query, setQuery] = useState("");
  const [dropOpen, setDropOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const toggle = (a: string) => {
    if (value.includes(a)) onChange(value.filter(x => x !== a));
    else if (value.length < 8) onChange([...value, a]);
  };

  const suggestions = query.trim().length > 0
    ? npsActivityNames
        .filter(name =>
          name.toLowerCase().includes(query.toLowerCase()) &&
          !value.some(v => v.toLowerCase() === name.toLowerCase())
        )
        .slice(0, 8)
    : [];

  const queryLower = query.trim().toLowerCase();
  const exactMatch = suggestions.some(s => s.toLowerCase() === queryLower);
  const alreadyAdded = value.some(v => v.toLowerCase() === queryLower);
  const showAddNew = query.trim().length > 1 && !exactMatch && !alreadyAdded;

  const addActivity = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || value.length >= 8) return;
    const hardcoded = options.find(o => o.toLowerCase() === trimmed.toLowerCase());
    const key = hardcoded ?? trimmed;
    if (!value.some(v => v.toLowerCase() === key.toLowerCase())) {
      onChange([...value, key]);
    }
    setQuery("");
    setDropOpen(false);
  };

  const customActivities = value.filter(a => !options.includes(a));
  const hasDropdown = dropOpen && (suggestions.length > 0 || showAddNew);

  return (
    <div>
      {/* Hardcoded quick-select chips */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 12 }}>
        {options.map(a => {
          const on = value.includes(a);
          return (
            <button key={a} onClick={() => toggle(a)} style={{
              background: on ? "var(--primary)" : "var(--surface-alt)",
              color: on ? "#FFFBF1" : "var(--ink-soft)",
              border: `0.5px solid ${on ? "var(--primary)" : "var(--hairline)"}`,
              borderRadius: 100, padding: "7px 13px", cursor: "pointer",
              fontWeight: 600, fontSize: 12.5, textTransform: "capitalize",
              display: "flex", alignItems: "center", gap: 5, fontFamily: "inherit",
              transition: "all 110ms",
            }}>
              {on && <Check style={{ width: 12, height: 12 }} strokeWidth={2.6} />}
              {a}
            </button>
          );
        })}
      </div>

      {/* Custom (non-hardcoded) activity chips */}
      {customActivities.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 12 }}>
          {customActivities.map(a => (
            <div key={a} style={{ display: "flex", alignItems: "center", gap: 5, background: "var(--primary)", color: "#FFFBF1", borderRadius: 100, padding: "7px 7px 7px 13px", fontWeight: 600, fontSize: 12.5 }}>
              {a}
              <button onClick={() => toggle(a)} style={{ background: "rgba(255,251,241,0.2)", border: 0, borderRadius: "50%", width: 18, height: 18, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0 }}>
                <X style={{ width: 10, height: 10, color: "#FFFBF1" }} strokeWidth={2.4} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Custom activity search input */}
      {value.length < 8 && (
        <div style={{ position: "relative" }}>
          <div style={{
            display: "flex", alignItems: "center", gap: 8,
            background: "var(--surface)", border: "0.5px solid var(--hairline)",
            borderRadius: hasDropdown ? "10px 10px 0 0" : 10,
            padding: "9px 12px",
          }}>
            <Search style={{ width: 14, height: 14, color: "var(--ink-mute)", flexShrink: 0 }} strokeWidth={2} />
            <input
              ref={inputRef}
              value={query}
              onChange={e => { setQuery(e.target.value); setDropOpen(true); }}
              onFocus={() => setDropOpen(true)}
              onBlur={() => setTimeout(() => setDropOpen(false), 150)}
              onKeyDown={e => {
                if (e.key === "Enter") { e.preventDefault(); if (suggestions.length > 0) addActivity(suggestions[0]); else if (query.trim()) addActivity(query); }
                if (e.key === "Escape") { setQuery(""); setDropOpen(false); }
              }}
              placeholder="Add another activity…"
              style={{ flex: 1, border: 0, outline: "none", background: "transparent", fontSize: 13.5, color: "var(--ink)", fontFamily: "inherit" }}
            />
            {query && (
              <button onClick={() => { setQuery(""); setDropOpen(false); }} style={{ background: "none", border: 0, cursor: "pointer", color: "var(--ink-mute)", lineHeight: 0, padding: 0 }}>
                <X style={{ width: 13, height: 13 }} strokeWidth={2} />
              </button>
            )}
          </div>

          {hasDropdown && (
            <div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 20, background: "var(--surface)", border: "0.5px solid var(--hairline)", borderTop: "none", borderRadius: "0 0 10px 10px", overflow: "hidden", boxShadow: "0 8px 24px rgba(0,0,0,0.12)" }}>
              {suggestions.map((name, i) => (
                <button
                  key={name}
                  onMouseDown={() => addActivity(name)}
                  style={{ width: "100%", textAlign: "left", background: "transparent", border: 0, borderBottom: (i < suggestions.length - 1 || showAddNew) ? "0.5px solid var(--hairline-soft)" : "none", padding: "9px 14px", cursor: "pointer", fontFamily: "inherit", fontSize: 13.5, color: "var(--ink)", fontWeight: 500, display: "flex", alignItems: "center", gap: 8 }}
                  onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = "var(--surface-alt)"; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = "transparent"; }}
                >
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--primary)", flexShrink: 0 }} />
                  {name}
                </button>
              ))}
              {showAddNew && (
                <button
                  onMouseDown={() => addActivity(query)}
                  style={{ width: "100%", textAlign: "left", background: "transparent", border: 0, padding: "9px 14px", cursor: "pointer", fontFamily: "inherit", fontSize: 13.5, color: "var(--primary)", fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}
                  onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = "var(--surface-alt)"; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = "transparent"; }}
                >
                  <div style={{ width: 16, height: 16, borderRadius: 4, background: "var(--primary)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <span style={{ color: "#FFFBF1", fontSize: 14, fontWeight: 700, lineHeight: 1 }}>+</span>
                  </div>
                  Add &ldquo;{query.trim()}&rdquo;
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function CompanionPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<FollowUser[]>([]);
  const [tagged, setTagged] = useState<FollowUser[]>([]); // cache of tagged user objects
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // People handed in already tagged (a trip a friend tagged you on, an edit):
  // look up their names once, so they show as chips.
  const lookedUp = useRef(new Set<string>());
  useEffect(() => {
    const missing = value.filter(id => !lookedUp.current.has(id) && !tagged.some(u => u.clerk_user_id === id));
    if (missing.length === 0) return;
    missing.forEach(id => lookedUp.current.add(id));
    fetch(`/api/users?ids=${missing.map(encodeURIComponent).join(",")}`)
      .then(r => (r.ok ? r.json() : []))
      .then((users: FollowUser[]) => setTagged(prev => [...prev, ...users.filter(u => !prev.some(t => t.clerk_user_id === u.clerk_user_id))]))
      .catch(() => {});
  }, [value, tagged]);

  const toggle = (u: FollowUser) => {
    if (value.includes(u.clerk_user_id)) {
      onChange(value.filter(id => id !== u.clerk_user_id));
    } else {
      setTagged(prev => prev.find(t => t.clerk_user_id === u.clerk_user_id) ? prev : [...prev, u]);
      onChange([...value, u.clerk_user_id]);
    }
  };

  const handleSearch = (val: string) => {
    setQ(val);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!val.trim()) { setResults([]); return; }
    timerRef.current = setTimeout(() => {
      fetch(`/api/users?search=${encodeURIComponent(val)}&limit=10`)
        .then(r => r.ok ? r.json() : [])
        .then((data: FollowUser[]) => setResults(data))
        .catch(() => {});
    }, 200);
  };

  const UserRow = ({ u, onToggle }: { u: FollowUser; onToggle: () => void }) => {
    const on = value.includes(u.clerk_user_id);
    const displayName = u.display_name ?? u.username;
    return (
      <button onClick={onToggle} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 10px", borderRadius: 10, background: on ? "rgba(31,61,46,0.08)" : "transparent", border: 0, cursor: "pointer", textAlign: "left", fontFamily: "inherit", width: "100%" }}>
        {u.avatar_url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={u.avatar_url} alt={displayName} style={{ width: 32, height: 32, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
          : <div style={{ width: 32, height: 32, borderRadius: "50%", background: "var(--surface-alt)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, color: "var(--ink-soft)", flexShrink: 0 }}>{displayName[0]?.toUpperCase()}</div>
        }
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 13.5, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {displayName}
            <span style={{ fontWeight: 400, color: "var(--ink-mute)", marginLeft: 5 }}>@{u.username}</span>
          </div>
        </div>
        {on && <Check style={{ width: 16, height: 16, color: "var(--primary)", flexShrink: 0 }} strokeWidth={2.4} />}
      </button>
    );
  };

  return (
    <div>
      {/* Tagged before this edit, so their names aren't loaded. */}
      {value.length > tagged.filter(u => value.includes(u.clerk_user_id)).length && (
        <div style={{ fontSize: 13, color: "var(--ink-mute)", marginBottom: 8 }}>
          {(() => { const n = value.length - tagged.filter(u => value.includes(u.clerk_user_id)).length; return `${n} ${n === 1 ? "person" : "people"} tagged earlier`; })()}
          <button type="button" onClick={() => onChange(value.filter(id => tagged.some(u => u.clerk_user_id === id)))} style={{ marginLeft: 8, background: "none", border: 0, padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 600, color: "var(--primary)" }}>
            Remove
          </button>
        </div>
      )}
      {/* tagged chips */}
      {value.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
          {tagged.filter(u => value.includes(u.clerk_user_id)).map(u => {
            const name = (u.display_name ?? u.username).split(/\s+/)[0];
            return (
              <div key={u.clerk_user_id} style={{ display: "flex", alignItems: "center", gap: 5, padding: "4px 6px 4px 4px", borderRadius: 100, background: "var(--primary)" }}>
                {u.avatar_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={u.avatar_url} alt={name} style={{ width: 22, height: 22, borderRadius: "50%", objectFit: "cover" }} />
                  : <div style={{ width: 22, height: 22, borderRadius: "50%", background: "rgba(255,251,241,0.3)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#FFFBF1", fontWeight: 700 }}>{name[0]}</div>
                }
                <span style={{ fontSize: 12.5, fontWeight: 600, color: "#FFFBF1", fontFamily: "inherit" }}>{name}</span>
                <button onClick={() => toggle(u)} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0, padding: "2px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <X style={{ width: 12, height: 12, color: "rgba(255,251,241,0.8)" }} strokeWidth={2.4} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* search input */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 12, padding: "9px 12px", marginBottom: 6 }}>
        <Search style={{ width: 14, height: 14, color: "var(--ink-mute)", flexShrink: 0 }} strokeWidth={2} />
        <input value={q} onChange={e => handleSearch(e.target.value)} placeholder="Search for other users..."
          style={{ flex: 1, border: 0, outline: "none", background: "transparent", fontSize: 13.5, color: "var(--ink)", fontFamily: "inherit" }} />
        {q && <button onClick={() => { setQ(""); setResults([]); }} style={{ background: "none", border: 0, cursor: "pointer", color: "var(--ink-mute)", lineHeight: 0, padding: 0 }}><X style={{ width: 13, height: 13 }} strokeWidth={2} /></button>}
      </div>

      {/* results */}
      {results.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 2, maxHeight: 200, overflowY: "auto" }}>
          {results.map(u => <UserRow key={u.clerk_user_id} u={u} onToggle={() => toggle(u)} />)}
        </div>
      )}
      {q.trim() && results.length === 0 && (
        <div style={{ fontSize: 13, color: "var(--ink-mute)", padding: "6px 10px" }}>No users found</div>
      )}
    </div>
  );
}
