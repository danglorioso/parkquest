"use client";

import { ADMIN_STAR_PATH } from "@parkquest/types";
import { useIsTeam } from "@/lib/team.client";

// Verified-style badge shown beside the ParkQuest team's names: a star in a
// primary-colored circle. Data comes from user_profiles.is_admin (display
// mirror of the Clerk role, synced by requireAdmin). The star is a shared path
// (packages/types), centered the same way as in the app; lucide's star sat
// low and right in its box.
export function AdminStar({ size = 14, bg = "var(--primary)", fg = "var(--primary-foreground)" }: {
  size?: number;
  /** For surfaces the primary color disappears on (the passport's green cover). */
  bg?: string; fg?: string;
}) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="ParkQuest team"
      style={{ flexShrink: 0, verticalAlign: "middle", display: "inline-block" }}
    >
      <title>ParkQuest team</title>
      <circle cx={12} cy={12} r={12} fill={bg} />
      <path d={ADMIN_STAR_PATH} fill={fg} stroke={fg} strokeWidth={0.9} strokeLinejoin="round" />
    </svg>
  );
}

/** The star for a row whose API doesn't say who's on the team. */
export function TeamStar({ id, username, ...star }: {
  id?: string | null; username?: string | null; size?: number; bg?: string; fg?: string;
}) {
  return useIsTeam({ id, username }) ? <AdminStar {...star} /> : null;
}
