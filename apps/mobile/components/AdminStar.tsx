import type { ColorValue } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { ADMIN_STAR_PATH } from '@parkquest/types';
import { useColors } from '@/lib/palette';
import { useIsTeam } from '@/lib/team';

// Verified-style badge shown beside the ParkQuest team's names: a star in a
// primary-colored circle. Driven by is_admin/author_is_admin from the API (a
// display mirror of the Clerk admin role), or by useIsTeam for rows whose API
// doesn't carry the flag. The star is a shared path (packages/types), so it's
// centered the same way in the app and on the web.
export function AdminStar({ size = 14, bg, fg }: {
  size?: number;
  /** Circle and star colors, for surfaces the primary color disappears on
   *  (the passport's green cover). */
  bg?: ColorValue; fg?: ColorValue;
}) {
  const C = useColors();
  const ink = fg ?? C.onPrimary;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel="ParkQuest team">
      <Circle cx={12} cy={12} r={12} fill={bg ?? C.primary} />
      <Path d={ADMIN_STAR_PATH} fill={ink} stroke={ink} strokeWidth={0.9} strokeLinejoin="round" />
    </Svg>
  );
}

/** The star for a row whose API doesn't say who's on the team. */
export function TeamStar({ id, username, ...star }: {
  id?: string | null; username?: string | null; size?: number; bg?: ColorValue; fg?: ColorValue;
}) {
  return useIsTeam({ id, username }) ? <AdminStar {...star} /> : null;
}
