import Svg, { Circle, Path } from 'react-native-svg';
import { ADMIN_STAR_PATH } from '@parkquest/types';
import { useColors } from '@/lib/palette';

// Verified-style badge shown beside the ParkQuest team's names: a star in a
// primary-colored circle. Driven by is_admin/author_is_admin from the API (a
// display mirror of the Clerk admin role), or by useIsTeam for rows whose API
// doesn't carry the flag. The star is a shared path (packages/types), so it's
// centered the same way in the app and on the web.
export function AdminStar({ size = 14 }: { size?: number }) {
  const C = useColors();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel="ParkQuest team">
      <Circle cx={12} cy={12} r={12} fill={C.primary} />
      <Path d={ADMIN_STAR_PATH} fill={C.onPrimary} stroke={C.onPrimary} strokeWidth={0.9} strokeLinejoin="round" />
    </Svg>
  );
}
