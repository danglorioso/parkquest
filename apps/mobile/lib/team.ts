import { useEffect, useState } from 'react';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

// The ParkQuest team (admins), for the star beside their names in lists whose
// own API doesn't carry an is_admin flag (friends, search, likes,
// notifications...). Fetched once per launch and shared by every row.
type Team = { ids: Set<string>; usernames: Set<string> };
const EMPTY: Team = { ids: new Set(), usernames: new Set() };

let team: Team | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<(t: Team) => void>();

function load() {
  if (team || loading) return;
  loading = fetch(`${BASE}/api/team`)
    .then(r => (r.ok ? r.json() : null))
    .then((j: { ids?: string[]; usernames?: string[] } | null) => {
      if (!j) return;
      team = { ids: new Set(j.ids ?? []), usernames: new Set((j.usernames ?? []).map(u => u.toLowerCase())) };
      listeners.forEach(l => l(team!));
    })
    .catch(() => {})
    .finally(() => { loading = null; });
}

/** Whether this person is on the ParkQuest team, by Clerk user id or username. */
export function useIsTeam(person: { id?: string | null; username?: string | null }): boolean {
  const [t, setT] = useState<Team>(team ?? EMPTY);
  useEffect(() => {
    if (team) { setT(team); return; }
    listeners.add(setT);
    load();
    return () => { listeners.delete(setT); };
  }, []);
  return (!!person.id && t.ids.has(person.id))
    || (!!person.username && t.usernames.has(person.username.toLowerCase()));
}
