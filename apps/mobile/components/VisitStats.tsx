import type { DatePrecision } from '@parkquest/types';
import { fmtDate } from '@/lib/dates';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { STATIC as C } from '@/lib/palette';
import { HikeStatsCard } from '@/components/HikeStatsCard';

// Shared "Strava-style stat strip" visual language for a logged visit —
// used by PostCard (feed posts) and the journal screens (list card + detail
// page), so a visit reads the same everywhere it appears. Field names keep
// PostCard's original `visit_*` prefix since that's the FeedPost shape this
// was extracted from; callers with differently-named source data (journal
// entries) map into this shape at the call site.
export interface VisitStatsInput {
  visit_date?: string | null;
  visit_date_precision?: DatePrecision;
  visit_rating?: number | null;
  visit_crowd?: number | null;
  visit_difficulty?: number | null;
  visit_weather?: string[] | null;
  visit_activities?: string[] | null;
  visit_companion_count?: number | null;
  visit_companion_names?: Array<{ user_id: string; username: string; display_name: string | null; avatar_url: string | null }> | null;
  visit_would_return?: string | null;
  visit_notes?: string | null;
  visit_distance_meters?: number | null;
  visit_duration_seconds?: number | null;
  visit_elevation_gain_meters?: number | null;
  visit_route_polyline?: string | null;
  visit_external_source?: string | null;
}

// Plain words for the details line — read as a sentence fragment, so
// "Partly cloudy · Hiking, Photography · With Sam · Would go back".
export const WEATHER_LABELS: Record<string, string> = {
  clear: 'Clear skies', partly: 'Partly cloudy', cloudy: 'Overcast',
  rain: 'Rain', storm: 'Storms', snow: 'Snow', fog: 'Fog', wind: 'Windy',
};
export const WOULD_RETURN_LABELS: Record<string, string> = {
  yes: 'Would go back', maybe: 'Might go back', no: "Wouldn't go back",
};
export const CROWD_LABELS = ['Empty', 'Quiet', 'Moderate', 'Busy', 'Packed'];
export const DIFF_LABELS  = ['Easy', 'Light', 'Moderate', 'Hard', 'Strenuous'];
export const STAR = '#C49A28';

// "Jun 12" this year, "Jun 12, 2024" otherwise — the year only when it
// carries information.
export function fmtVisitDate(iso: string, precision: DatePrecision = 'day') {
  // A rough date: "June 2023" or "2023".
  if (precision !== 'day') return fmtDate(iso, precision);
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }),
  });
}

function Stat({ value, label, star, align }: {
  value: string; label: string; star?: boolean; align: 'flex-start' | 'center' | 'flex-end';
}) {
  return (
    <View style={[styles.stat, { alignItems: align }]} accessible accessibilityLabel={`${label}, ${value}${star ? ' stars' : ''}`}>
      <View style={styles.statValueRow}>
        {star && <Ionicons name="star" size={13} color={STAR} />}
        <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
      </View>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export function VisitStatsStrip({ visit, meters = true }: {
  visit: VisitStatsInput;
  /** False where crowd and trail show as VisitMeters instead (PostCard). */
  meters?: boolean;
}) {
  const date = visit.visit_date ? fmtVisitDate(visit.visit_date, visit.visit_date_precision) : null;
  const r = visit.visit_rating;
  const rating = r ? (r % 1 === 0 ? r.toFixed(0) : r.toFixed(1)) : null;
  const crowd = meters && visit.visit_crowd
    ? (CROWD_LABELS[Math.round(visit.visit_crowd) - 1] ?? String(visit.visit_crowd)) : null;
  const difficulty = meters && visit.visit_difficulty
    ? (DIFF_LABELS[Math.round(visit.visit_difficulty) - 1] ?? String(visit.visit_difficulty)) : null;
  // Fixed priority order — when · how good · how busy · how hard. Only the
  // ones actually present render, as a plain list (no empty filler slots
  // for missing stats) — space-between then naturally flushes whichever
  // ends up first to the card's left edge and whichever ends up last to
  // its right edge, however many stats that turns out to be, down to just
  // one (which lands fully flex-start, not centered, since it's both the
  // first and only item).
  const items: { value: string; label: string; star?: boolean }[] = [
    ...(date ? [{ value: date, label: 'Visited' }] : []),
    ...(rating ? [{ value: rating, label: 'Rating', star: true }] : []),
    ...(crowd ? [{ value: crowd, label: 'Crowd' }] : []),
    ...(difficulty ? [{ value: difficulty, label: 'Difficulty' }] : []),
  ];
  if (items.length === 0) return null;

  return (
    <View style={styles.statsStrip}>
      {items.map((it, i) => (
        <Stat
          key={it.label}
          value={it.value}
          label={it.label}
          star={it.star}
          align={
            items.length === 1 || i === 0 ? 'flex-start'
            // Difficulty centers over its own label even as the last
            // column — "Strenuous" is noticeably wider than "Difficulty",
            // and right-aligning both let the label float disconnected
            // from the value above it.
            : (i === items.length - 1 && it.label !== 'Difficulty') ? 'flex-end'
            : 'center'
          }
        />
      ))}
    </View>
  );
}

export function hasVisitDetails(visit: VisitStatsInput, { chips = false }: { chips?: boolean } = {}) {
  return (!chips && !!visit.visit_weather?.length)
    || (!chips && !!visit.visit_activities?.length)
    || (visit.visit_companion_count ?? 0) > 0
    || !!visit.visit_companion_names?.length
    || !!visit.visit_would_return;
}

export function VisitDetails({ visit, numberOfLines, chips = false }: {
  visit: VisitStatsInput;
  numberOfLines?: number;
  /** True where weather and activities show as VisitChips instead (PostCard). */
  chips?: boolean;
}) {
  const router = useRouter();
  const parts: React.ReactNode[] = [];

  if (!chips && visit.visit_weather?.length) {
    parts.push(visit.visit_weather.map(w => WEATHER_LABELS[w] ?? w).join(', '));
  }
  if (!chips && visit.visit_activities?.length) {
    parts.push(visit.visit_activities.map(a => a.charAt(0).toUpperCase() + a.slice(1)).join(', '));
  }
  const names = visit.visit_companion_names;
  const companionCount = visit.visit_companion_count ?? 0;
  if (names && names.length > 0) {
    // "With Sam", "With Sam and Alex", "With Sam, Alex and 2 others"
    const shown = names.slice(0, 2);
    const extra = names.length - shown.length;
    parts.push(
      <Text>
        {'With '}
        {shown.map((c, i) => (
          <Text key={c.user_id}>
            {i > 0 ? (extra > 0 ? ', ' : ' and ') : ''}
            <Text
              style={styles.detailsLink}
              onPress={() => router.push(`/user/${c.user_id}` as never)}
              suppressHighlighting
            >
              {c.display_name ?? `@${c.username}`}
            </Text>
          </Text>
        ))}
        {extra > 0 ? ` and ${extra} other${extra > 1 ? 's' : ''}` : ''}
      </Text>,
    );
  } else if (companionCount > 0) {
    parts.push(`With ${companionCount} ${companionCount === 1 ? 'other' : 'others'}`);
  }
  if (visit.visit_would_return) {
    parts.push(WOULD_RETURN_LABELS[visit.visit_would_return] ?? visit.visit_would_return);
  }

  if (parts.length === 0) return null;
  return (
    <Text style={styles.details} numberOfLines={numberOfLines}>
      {parts.map((p, i) => (
        <Text key={i}>{i > 0 ? '  ·  ' : ''}{p}</Text>
      ))}
    </Text>
  );
}

export function hasVisitHike(visit: VisitStatsInput) {
  return !!visit.visit_external_source && visit.visit_distance_meters != null;
}

export function VisitHike({ visit }: { visit: VisitStatsInput }) {
  if (!hasVisitHike(visit)) return null;
  return (
    <HikeStatsCard
      distanceMeters={visit.visit_distance_meters ?? null}
      durationSeconds={visit.visit_duration_seconds ?? null}
      elevationGainMeters={visit.visit_elevation_gain_meters ?? null}
      routePolyline={visit.visit_route_polyline ?? null}
    />
  );
}

export function VisitFacts({ visit, chips = false, hike = true }: {
  visit: VisitStatsInput;
  /** True where weather and activities show as VisitChips instead (PostCard). */
  chips?: boolean;
  /** False where the hike card is placed on its own (PostCard). */
  hike?: boolean;
}) {
  const hasHike = hike && hasVisitHike(visit);
  if (!hasVisitDetails(visit, { chips }) && !visit.visit_notes && !hasHike) return null;

  return (
    <View style={styles.facts}>
      <VisitDetails visit={visit} chips={chips} />
      {visit.visit_notes ? <Text style={styles.notes}>{visit.visit_notes}</Text> : null}
      {hasHike && <VisitHike visit={visit} />}
    </View>
  );
}

// ── Chips and meters (v2.1.1 §2.1.1.1, PostCard) ────────────────────────────────

// Short labels for the chips: "Clear", not the details line's "Clear skies".
const WEATHER_CHIPS: Record<string, { label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }> = {
  clear:  { label: 'Clear',         icon: 'sunny-outline' },
  partly: { label: 'Partly cloudy', icon: 'partly-sunny-outline' },
  cloudy: { label: 'Cloudy',        icon: 'cloudy-outline' },
  rain:   { label: 'Rain',          icon: 'rainy-outline' },
  storm:  { label: 'Storms',        icon: 'thunderstorm-outline' },
  snow:   { label: 'Snow',          icon: 'snow-outline' },
  fog:    { label: 'Fog',           icon: 'cloud-outline' },
  wind:   { label: 'Windy',         icon: 'flag-outline' },
};

export function hasVisitChips(visit: VisitStatsInput) {
  return !!visit.visit_weather?.length || !!visit.visit_activities?.length;
}

/**
 * One row of chips, weather first, then activities, scrolling sideways
 * rather than wrapping. No rating chip: the rating is in the stat strip.
 */
export function VisitChips({ visit, inset = 0 }: {
  visit: VisitStatsInput;
  /** The parent's side padding: the row scrolls out to the card's edges but starts and ends in line with the text. */
  inset?: number;
}) {
  if (!hasVisitChips(visit)) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={inset ? { marginHorizontal: -inset } : undefined}
      contentContainerStyle={[styles.chipRow, inset ? { paddingHorizontal: inset } : null]}
    >
      {(visit.visit_weather ?? []).map(w => {
        const chip = WEATHER_CHIPS[w];
        return (
          <View key={`w-${w}`} style={styles.chip}>
            {chip && <Ionicons name={chip.icon} size={14} color={C.inkSoft} />}
            <Text style={styles.chipText}>{chip?.label ?? w}</Text>
          </View>
        );
      })}
      {(visit.visit_activities ?? []).map(a => (
        <View key={`a-${a}`} style={styles.chip}>
          <Text style={styles.chipText}>{a.charAt(0).toUpperCase() + a.slice(1)}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

export function hasVisitMeters(visit: VisitStatsInput) {
  return !!visit.visit_crowd || !!visit.visit_difficulty;
}

function Meter({ label, value, labels, color }: {
  label: string; value: number; labels: string[]; color: typeof C.ink;
}) {
  const n = Math.max(1, Math.min(5, Math.round(value)));
  return (
    <View style={styles.meter} accessible accessibilityLabel={`${label}: ${labels[n - 1]}`}>
      <Text style={styles.meterLabel}>{label}</Text>
      <View style={styles.meterDots}>
        {[1, 2, 3, 4, 5].map(i => (
          <View key={i} style={[styles.meterDot, { backgroundColor: i <= n ? color : C.hairline }]} />
        ))}
      </View>
      <Text style={[styles.meterValue, { color }]}>{labels[n - 1]}</Text>
    </View>
  );
}

/**
 * Crowds (gold) and Trail (green) as two compact 5-dot meters on one row; the
 * second wraps under the first if they don't fit. Only what was logged.
 */
export function VisitMeters({ visit }: { visit: VisitStatsInput }) {
  if (!hasVisitMeters(visit)) return null;
  return (
    <View style={styles.meters}>
      {visit.visit_crowd ? <Meter label="Crowds" value={visit.visit_crowd} labels={CROWD_LABELS} color={C.bucket} /> : null}
      {visit.visit_difficulty ? <Meter label="Trail" value={visit.visit_difficulty} labels={DIFF_LABELS} color={C.visited} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chipRow: { gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    minHeight: 32, paddingVertical: 4, paddingHorizontal: 13, borderRadius: 16, backgroundColor: C.surfaceAlt,
  },
  chipText: { fontSize: 14, fontWeight: '500', color: C.ink },
  meters: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 22, rowGap: 6 },
  meter: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  meterLabel: { fontSize: 13, fontWeight: '600', color: C.inkMute },
  meterDots: { flexDirection: 'row', gap: 3 },
  meterDot: { width: 7, height: 7, borderRadius: 3.5 },
  meterValue: { fontSize: 13, fontWeight: '700' },
  facts: { gap: 10 },
  statsStrip: {
    // Wraps at larger text sizes rather than running stats into each other.
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', columnGap: 16, rowGap: 8,
    // Explicit — space-between has nothing to distribute if this row ever
    // shrink-wraps instead of stretching (e.g. nested a couple levels deep
    // inside a ScrollView's content container, as in the log-visit preview,
    // versus a FlatList cell in the real feed) — stats then bunch flush
    // left with no gap instead of spreading edge to edge.
    width: '100%',
  },
  stat: { gap: 1 },
  statValueRow: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 20 },
  statValue: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: C.ink },
  statLabel: { fontSize: 12, fontWeight: '500', color: C.inkMute },
  details: { fontSize: 13.5, color: C.inkSoft, lineHeight: 20 },
  detailsLink: { fontWeight: '600', color: C.ink },
  notes: { fontSize: 14, color: C.ink, lineHeight: 21 },
});
