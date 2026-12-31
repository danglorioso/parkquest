"use client";

import { openAuth } from "@/lib/authModal.client";
import { useEffect, useState } from "react";
import { PeopleDialog, PersonFace as Face, type Person } from "@/components/PeopleDialog";

// "Maya & Jon and 3 others have visited" on the web park page (v2.1 redesign,
// session 34; design doc: the friends row with up to 3 faces plus a "+N"
// circle). Friends first, then others with a public visit; clicking opens
// everyone, friends then the community, as the app's popup does.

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
  // Signed in, everyone in the list, as in the app. The public count has you in
  // it too, which made you "1 other" in a list you aren't in.
  const total = signedOut ? data.visitor_count ?? 0 : people.length;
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

      <PeopleDialog
        open={open}
        onOpenChange={setOpen}
        title="Who's been here"
        groups={[{ label: "Friends", people: friends }, { label: "From the community", people: others }]}
      />
    </>
  );
}
