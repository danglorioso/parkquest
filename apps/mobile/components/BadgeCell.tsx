import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import type { BadgeDesign } from '@parkquest/types';
import { STATIC as C } from '@/lib/palette';
import { useLargeText } from '@/lib/responsive';
import { BadgePatch, badgeColor, type BadgeColorPair } from '@/components/BadgePatch';

// The v2.1 redesign's badge grid: patches with the name and the month earned,
// or "have / goal" for locked ones, plus the "N of M earned" header and the
// Next up card. Shared by the Badges screen and the You page's Badges tab.

export interface BadgeCellData extends BadgeDesign {
  id: string;
  name: string;
  description?: string | null;
  emoji: string;
  tier: string;
  colors?: BadgeColorPair | null;
  earned: boolean;
  earned_at: string | null;
  progress_current: number | null;
  progress_target: number | null;
  /** From /api/badges, for the lightbox. */
  what_counts?: string[];
  earned_pct?: number | null;
}

const PATCH = 84;

function progressOf(b: BadgeCellData) {
  if (b.progress_current == null || !b.progress_target) return null;
  return { have: Math.min(b.progress_current, b.progress_target), goal: b.progress_target };
}

export function BadgeCell({ badge, width, onPress }: { badge: BadgeCellData; width: number; onPress: () => void }) {
  const p = progressOf(badge);
  const sub = badge.earned
    ? badge.earned_at
      ? new Date(badge.earned_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
      : 'Earned'
    : p ? `${p.have} / ${p.goal}` : null;
  return (
    <TouchableOpacity accessibilityRole="button"
      onPress={onPress}
      activeOpacity={0.7}
      style={[styles.cell, { width }]}
      accessibilityLabel={badge.earned ? `${badge.name}, earned` : `${badge.name}, ${p ? `${p.have} of ${p.goal}` : 'not earned yet'}`}
    >
      <View style={{ opacity: badge.earned ? 1 : 0.85 }}>
        <BadgePatch
          emoji={badge.emoji}
          tier={badge.tier}
          design={badge}
          size={Math.min(PATCH, width - 8)}
          earned={badge.earned}
        />
      </View>
      <Text style={[styles.name, !badge.earned && { color: C.inkMute }]} numberOfLines={2}>{badge.name}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </TouchableOpacity>
  );
}

// Earned first (newest first), then the rest, closest to done first.
export function sortBadges(badges: BadgeCellData[]) {
  const pct = (b: BadgeCellData) => (b.progress_target ? (b.progress_current ?? 0) / b.progress_target : 0);
  const earned = badges.filter(b => b.earned).sort((a, b) => (b.earned_at ?? '').localeCompare(a.earned_at ?? ''));
  const locked = badges.filter(b => !b.earned).sort((a, b) => pct(b) - pct(a));
  return [...earned, ...locked];
}

export function BadgesPanel({ badges, width, onOpen }: {
  badges: BadgeCellData[];
  /** The panel's own width, for the three columns (two at the accessibility text sizes). */
  width: number;
  onOpen: (badge: BadgeCellData) => void;
}) {
  const sorted = sortBadges(badges);
  const earnedCount = badges.filter(b => b.earned).length;
  const next = sorted.find(b => !b.earned && progressOf(b));
  const np = next ? progressOf(next) : null;
  // Two to a row at the accessibility text sizes, so names like
  // "Homecoming" stay on one line.
  const cols = useLargeText() ? 2 : 3;
  const cellW = (width - COL_GAP * (cols - 1)) / cols;

  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <Text style={styles.count}>{earnedCount} of {badges.length} earned</Text>
        <Text style={styles.hint}>Tap a patch for details</Text>
      </View>

      {next && np && (
        <TouchableOpacity accessibilityRole="button" style={styles.next} onPress={() => onOpen(next)} activeOpacity={0.8}>
          {/* In full color, as a preview of what it'll look like. */}
          <BadgePatch emoji={next.emoji} tier={next.tier} design={next} size={62} earned />
          <View style={styles.nextBody}>
            <Text style={styles.nextLabel}>Next up</Text>
            <Text style={styles.nextName}>{next.name}</Text>
            {next.description ? <Text style={styles.nextDesc} numberOfLines={2}>{next.description}</Text> : null}
            <View style={styles.nextProgress}>
              <View style={styles.track}>
                <View style={{ height: '100%', width: `${(np.have / np.goal) * 100}%`, backgroundColor: badgeColor(next) }} />
              </View>
              <Text style={styles.nextCount}>{np.have} of {np.goal}</Text>
            </View>
          </View>
        </TouchableOpacity>
      )}

      <View style={styles.grid}>
        {sorted.map(b => <BadgeCell key={b.id} badge={b} width={cellW} onPress={() => onOpen(b)} />)}
      </View>
    </View>
  );
}

const COL_GAP = 8;

const styles = StyleSheet.create({
  cell: {
    alignItems: 'center',
    gap: 6,
  },
  name: {
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 16,
    textAlign: 'center',
    color: C.ink,
  },
  sub: {
    fontSize: 11,
    color: C.inkMute,
  },
  panel: {
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 12,
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: 2,
  },
  count: {
    fontSize: 16,
    fontWeight: '800',
    color: C.ink,
  },
  hint: {
    fontSize: 12,
    color: C.inkMute,
  },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 20,
    backgroundColor: C.surface,
    borderWidth: 0.5,
    borderColor: C.hairline,
  },
  nextBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  nextLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: C.inkMute,
  },
  nextName: {
    fontSize: 16,
    fontWeight: '800',
    color: C.ink,
  },
  nextDesc: {
    fontSize: 12,
    color: C.inkSoft,
  },
  nextProgress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 3,
  },
  track: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: C.surfaceAlt,
    overflow: 'hidden',
  },
  nextCount: {
    fontSize: 12,
    fontWeight: '700',
    color: C.inkSoft,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: COL_GAP,
    rowGap: 18,
  },
});
