import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { STATIC as C } from '@/lib/palette';
import { BadgePatch, TierGlow, badgeTheme, type BadgeColorPair } from '@/components/BadgeDetailModal';

// A badge in a 3-column grid: the patch, its name, and the date earned or a
// progress bar. Shared by the Badges screen and the You page's Badges tab.

export interface BadgeCellData {
  id: string;
  name: string;
  emoji: string;
  tier: string;
  colors?: BadgeColorPair | null;
  earned: boolean;
  earned_at: string | null;
  progress_current: number | null;
  progress_target: number | null;
}

// ── ProgressBar ───────────────────────────────────────────────────────────────

function ProgressBar({ current, target, fill }: { current: number; target: number; fill: string }) {
  const pct = Math.min(100, Math.round((current / target) * 100));
  return (
    <View style={{ width: '100%', paddingHorizontal: 6 }}>
      <View style={{ height: 3.5, backgroundColor: C.surfaceAlt, borderRadius: 2, overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${pct}%`, backgroundColor: fill, borderRadius: 2 }} />
      </View>
      <Text style={{ fontSize: 13, fontWeight: '600', color: C.inkMute, marginTop: 4, textAlign: 'center', letterSpacing: 0.4 }}>
        {current} / {target}
      </Text>
    </View>
  );
}

// ── BadgeCell ─────────────────────────────────────────────────────────────────

export function BadgeCell({ badge, width, onPress }: { badge: BadgeCellData; width: number; onPress: () => void }) {
  const t = badgeTheme(badge.tier, badge.colors);
  const earnedDateStr = badge.earned_at
    ? new Date(badge.earned_at)
        .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        .toUpperCase()
    : null;
  const pct = badge.progress_target && badge.progress_target > 0
    ? Math.min(100, Math.round(((badge.progress_current ?? 0) / badge.progress_target) * 100))
    : 0;

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={[styles.cell, { width }]}
    >
      {/* Radial glow from top — earned cards only, matches web:
          radial-gradient(140% 100% at 50% -20%, glow 0%, transparent 60%) */}
      {badge.earned && (
        <TierGlow glow={t.glow} cx={0.5} cy={-0.2} rx={1.4} ry={1.0} fade={0.6} />
      )}

      <BadgePatch emoji={badge.emoji} tier={badge.tier} colors={badge.colors} size={72} earned={badge.earned} />

      {/* Badge name */}
      <Text
        style={[styles.cellName, !badge.earned && { color: C.inkMute }]}
        numberOfLines={2}
      >
        {badge.name}
      </Text>

      {/* Earned date or progress bar */}
      {badge.earned && earnedDateStr ? (
        <Text style={styles.cellDate}>{earnedDateStr}</Text>
      ) : badge.progress_current != null && badge.progress_target != null ? (
        <ProgressBar current={badge.progress_current} target={badge.progress_target} fill={t.fill} />
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  // Badge cell — padding matches web's 16px 12px 12px
  cell: {
    backgroundColor: C.surface,
    borderRadius: 14, borderWidth: 0.5, borderColor: C.hairline,
    paddingTop: 16, paddingHorizontal: 12, paddingBottom: 12,
    alignItems: 'center', gap: 8,
    overflow: 'hidden', position: 'relative',
  },
  cellName: {
    fontSize: 13, fontWeight: '700', color: C.ink,
    textAlign: 'center', lineHeight: 15,
  },
  cellDate: {
    fontSize: 13, fontWeight: '600', color: C.inkMute, letterSpacing: 0.6,
  },
});
