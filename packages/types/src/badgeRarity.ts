// How rare a badge is, in the v2.1 redesign's badge lightbox and Badge earned
// moment. Rounded to the nearest 5% (Dan, Dec 6) so the share can't be used
// to work out how many members there are. The API rounds too, so the exact
// figure never leaves the server.

/** The API's value: nearest 5%, but a badge someone holds that rounds to 0 stays above 0. */
export function roundBadgePct(pct: number): number {
  if (pct <= 0) return 0;
  const r = Math.round(pct / 5) * 5;
  return r === 0 ? 1 : r;
}

/** "Earned by 15% of members", "Earned by fewer than 5% of members", or null when no one has it. */
export function badgeRarity(pct: number | null | undefined): string | null {
  if (pct == null || pct <= 0) return null;
  const r = Math.round(pct / 5) * 5;
  return r < 5 ? 'Earned by fewer than 5% of members' : `Earned by ${r}% of members`;
}
