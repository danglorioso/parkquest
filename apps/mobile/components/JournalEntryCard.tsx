import type { DatePrecision } from '@parkquest/types';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { MenuView } from '@react-native-menu/menu';
import { GlassIconBg } from '@/components/GlassIconBg';
import { VisitDetails, type VisitStatsInput } from '@/components/VisitStats';
import { STATIC as C, colorStr, useColors } from '@/lib/palette';
import { dayCount, fmtRange } from '@/lib/dates';
import { parkColor } from '@/lib/parkColors';
import { npsImage } from '@/lib/npsImage';

// Journal entry cards, shared by the full journal screen
// (app/(tabs)/profile/journal) and the You page's Journal tab.

const MENU_DESTRUCTIVE = '#FF3B30';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

// Asks first, then deletes the entry's visit and calls onDeleted.
export function confirmDeleteJournalEntry(
  entry: { park_code: string; park_name: string | null },
  getToken: () => Promise<string | null>,
  onDeleted: () => void,
) {
  Alert.alert(
    'Delete entry',
    `Delete your ${entry.park_name ?? entry.park_code} visit? This cannot be undone.`,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          const tok = await getToken();
          if (!tok) return;
          const res = await fetch(
            `${BASE}/api/visits?park_code=${encodeURIComponent(entry.park_code)}`,
            { method: 'DELETE', headers: { Authorization: `Bearer ${tok}` } },
          );
          if (res.ok) onDeleted();
          else Alert.alert('Delete failed', 'Could not delete entry.');
        },
      },
    ],
  );
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface JournalEntry {
  id: number;
  park_code: string;
  park_name: string | null;
  park_image_url: string | null;
  states: string | null;
  visited_date: string | null;
  end_date: string | null;
  /** How much of the date is known (v3 redesign); older responses leave it out. */
  visited_date_precision?: DatePrecision;
  is_bucket_list: boolean;
  rating: number | null;
  crowd: number | null;
  difficulty: number | null;
  weather_conditions: string[] | null;
  activities: string[] | null;
  companions: string[] | null;
  would_return: string | null;
  highlight: string | null;
  title: string | null;
  notes: string | null;
  photos: string[] | null;
  cover_photo: string | null;
  visibility: string | null;
  created_at: string | null;
}

// ── Skeleton card ─────────────────────────────────────────────────────────────

export function JournalSkeletonCard() {
  return (
    <View style={[styles.card, { overflow: 'hidden' }]}>
      <View style={{ width: 128, backgroundColor: C.surfaceAlt }} />
      <View style={{ flex: 1, padding: 12, gap: 8 }}>
        <View style={{ height: 9, width: '50%', backgroundColor: C.surfaceAlt, borderRadius: 4 }} />
        <View style={{ height: 14, width: '80%', backgroundColor: C.surfaceAlt, borderRadius: 4 }} />
        <View style={{ height: 11, width: '60%', backgroundColor: C.surfaceAlt, borderRadius: 4 }} />
        <View style={{ height: 11, width: '40%', backgroundColor: C.surfaceAlt, borderRadius: 4 }} />
      </View>
    </View>
  );
}

// ── Stars ─────────────────────────────────────────────────────────────────────

function Stars({ value, size = 11 }: { value: number; size?: number }) {
  const T = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 1 }}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Ionicons key={i} name={value >= i + 1 ? 'star' : value >= i + 0.5 ? 'star-half' : 'star-outline'} size={size} color={T.accent} />
      ))}
      <Text style={{ fontSize: Math.max(13, size - 2), fontWeight: '600', color: C.inkMute, marginLeft: 4 }}>
        {value}/5
      </Text>
    </View>
  );
}

// ── Entry card ────────────────────────────────────────────────────────────────

export function JournalEntryCard({ entry, onPress, onEdit, onDelete }: {
  entry: JournalEntry; onPress: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const T = useColors();
  const router = useRouter();
  // No user photo? Fall back to the park's own stock image rather than a
  // flat color block — still gives the card something to show.
  const cover  = entry.cover_photo ?? entry.photos?.[0] ?? npsImage(entry.park_image_url) ?? null;
  const days   = dayCount(entry.visited_date, entry.end_date);
  const visKey = (entry.visibility ?? 'private').toLowerCase();
  const visColor = visKey === 'public' ? C.visited : visKey === 'friends' ? T.primary : C.inkMute;
  const visIcon  = visKey === 'public'
    ? 'globe-outline' : visKey === 'friends'
    ? 'people-outline' : 'lock-closed-outline';
  // One plain sentence of context (weather/activities/who was there) — not
  // a stat strip, just enough to jog the memory of what the trip was like.
  const visitStats: VisitStatsInput = {
    visit_weather: entry.weather_conditions,
    visit_activities: entry.activities,
    visit_companion_count: entry.companions?.length ?? null,
    visit_would_return: entry.would_return,
  };

  return (
    <View>
      <TouchableOpacity onPress={onPress} style={styles.card} activeOpacity={0.78}>
        {/* Thumbnail — wide enough that the photo actually reads at a glance */}
        <View style={[styles.thumb, { backgroundColor: parkColor(entry.park_code) }]}>
          {cover && (
            <Image
              source={{ uri: cover }}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
          )}
          {(entry.photos?.length ?? 0) > 1 && (
            <View style={styles.photoCountBadge}>
              <Ionicons name="images-outline" size={9} color={C.onPrimary} />
              <Text style={{ color: C.onPrimary, fontSize: 13, fontWeight: '600' }}>{entry.photos!.length}</Text>
            </View>
          )}
        </View>

        {/* Content — matches web's padding: 12px 14px 12px 13px */}
        <View style={styles.cardContent}>
          {/* Park name kicker — full name, not truncated, since it's the
              one thing this card exists to tell you. Its own tap target,
              nested inside the card's, links to the park's profile page. */}
          <TouchableOpacity
            onPress={() => router.push(`/park/${entry.park_code}` as never)}
            activeOpacity={0.6}
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 5, paddingRight: 26 }}
          >
            <Ionicons name="location" size={10} color={T.primary} style={{ marginTop: 2 }} />
            <Text style={[styles.parkKicker, { color: T.primary }]}>
              {(entry.park_name ?? entry.park_code).toUpperCase()}
            </Text>
          </TouchableOpacity>

          {/* Title — the date row below already covers the date, so skip
              this line entirely rather than falling back to it and
              printing the same date twice */}
          {entry.title ? (
            <Text style={styles.entryTitle} numberOfLines={1}>{entry.title}</Text>
          ) : null}

          {/* Date range + duration badge */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={styles.entryDate}>{fmtRange(entry.visited_date, entry.end_date, entry.visited_date_precision)}</Text>
            {days > 1 && (
              <View style={styles.daysBadge}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: T.accent }}>{days}D</Text>
              </View>
            )}
          </View>

          {/* Stars + visibility — icon only, no label */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
            {entry.rating ? <Stars value={entry.rating} size={11} /> : <View />}
            <Ionicons name={visIcon as any} size={13} color={visColor} />
          </View>

          {/* Weather / activities / who was there — one line, memory-jogging
              context without turning this into a stat strip */}
          <VisitDetails visit={visitStats} numberOfLines={2} />
        </View>
      </TouchableOpacity>

      {/* Per-entry quick actions — native menu, matches PostCard's post-level
          "..." — top-right of the card itself (over the plain content
          surface), not floating over the thumbnail image. */}
      <View style={styles.entryMenuWrap}>
        <MenuView
          onPressAction={({ nativeEvent }) => {
            if (nativeEvent.event === 'edit') onEdit();
            else if (nativeEvent.event === 'delete') onDelete();
          }}
          actions={[
            { id: 'edit', title: 'Edit entry', image: 'pencil' },
            { id: 'delete', title: 'Delete entry', image: 'trash', imageColor: MENU_DESTRUCTIVE, attributes: { destructive: true } },
          ]}
        >
          <TouchableOpacity style={styles.entryMenuBtn} hitSlop={8} activeOpacity={0.8}>
            <GlassIconBg borderRadius={12} fallbackColor={colorStr(C.surface)} />
            <Ionicons name="ellipsis-horizontal" size={13} color={C.inkMute} />
          </TouchableOpacity>
        </MenuView>
      </View>
    </View>
  );
}

// ── Grid entry card ───────────────────────────────────────────────────────────
// Compact 2-column variant for grid view — photo-forward, just enough text
// to identify the trip; the full facts line lives in list view instead.

export function JournalGridCard({ entry, onPress, onEdit, onDelete }: {
  entry: JournalEntry; onPress: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const T = useColors();
  const router = useRouter();
  const cover  = entry.cover_photo ?? entry.photos?.[0] ?? null;
  const visKey = (entry.visibility ?? 'private').toLowerCase();
  const visColor = visKey === 'public' ? C.visited : visKey === 'friends' ? T.primary : C.inkMute;
  const visIcon  = visKey === 'public'
    ? 'globe-outline' : visKey === 'friends'
    ? 'people-outline' : 'lock-closed-outline';

  return (
    <View style={{ flex: 1 }}>
      <TouchableOpacity onPress={onPress} style={styles.gridCard} activeOpacity={0.85}>
        <View style={[styles.gridPhoto, { backgroundColor: parkColor(entry.park_code) }]}>
          {cover ? (
            <Image
              source={{ uri: cover }}
              style={StyleSheet.absoluteFillObject}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 10 }}>
              <Text style={styles.gridPhotoFallbackText} numberOfLines={3}>
                {(entry.park_name ?? entry.park_code).toUpperCase()}
              </Text>
            </View>
          )}
          {(entry.photos?.length ?? 0) > 1 && (
            <View style={styles.photoCountBadge}>
              <Ionicons name="images-outline" size={9} color={C.onPrimary} />
              <Text style={{ color: C.onPrimary, fontSize: 13, fontWeight: '600' }}>{entry.photos!.length}</Text>
            </View>
          )}
        </View>

        <View style={{ padding: 10, gap: 3 }}>
          <TouchableOpacity onPress={() => router.push(`/park/${entry.park_code}` as never)} activeOpacity={0.6}>
            <Text style={[styles.parkKicker, { color: T.primary, fontSize: 12 }]} numberOfLines={1}>
              {(entry.park_name ?? entry.park_code).toUpperCase()}
            </Text>
          </TouchableOpacity>
          <Text style={styles.entryTitle} numberOfLines={1}>
            {entry.title || fmtRange(entry.visited_date, entry.end_date, entry.visited_date_precision)}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 1 }}>
            <Text style={styles.entryDate} numberOfLines={1}>{fmtRange(entry.visited_date, entry.end_date, entry.visited_date_precision)}</Text>
            <Ionicons name={visIcon as any} size={12} color={visColor} />
          </View>
        </View>
      </TouchableOpacity>

      <View style={styles.entryMenuWrap}>
        <MenuView
          onPressAction={({ nativeEvent }) => {
            if (nativeEvent.event === 'edit') onEdit();
            else if (nativeEvent.event === 'delete') onDelete();
          }}
          actions={[
            { id: 'edit', title: 'Edit entry', image: 'pencil' },
            { id: 'delete', title: 'Delete entry', image: 'trash', imageColor: MENU_DESTRUCTIVE, attributes: { destructive: true } },
          ]}
        >
          <TouchableOpacity style={styles.entryMenuBtn} hitSlop={8} activeOpacity={0.8}>
            <GlassIconBg onMedia fallbackColor="rgba(20,17,12,0.45)" />
            <Ionicons name="ellipsis-horizontal" size={13} color="#FFFBF1" />
          </TouchableOpacity>
        </MenuView>
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({

  // Card — matches web's EntryCard layout exactly
  card: {
    flexDirection: 'row', backgroundColor: C.surface,
    borderRadius: 14, borderWidth: 0.5, borderColor: C.hairline,
    overflow: 'hidden',
  },
  thumb: {
    width: 128, flexShrink: 0,
  },
  gridCard: {
    backgroundColor: C.surface, borderRadius: 14,
    borderWidth: 0.5, borderColor: C.hairline, overflow: 'hidden',
  },
  gridPhoto: { width: '100%', aspectRatio: 1 },
  gridPhotoFallbackText: {
    fontSize: 12, fontWeight: '700', color: 'rgba(255,251,241,0.75)',
    letterSpacing: 0.6, textAlign: 'center',
  },
  photoCountBadge: {
    position: 'absolute', bottom: 6, right: 6,
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 100,
  },
  // Top-right of the card itself — over the plain content surface, not
  // floating over the thumbnail image.
  entryMenuWrap: {
    position: 'absolute', top: 8, right: 8,
  },
  entryMenuBtn: {
    width: 24, height: 24, borderRadius: 12, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  cardContent: {
    flex: 1, minWidth: 0, padding: 12, paddingLeft: 13, paddingRight: 14, gap: 4,
  },
  parkKicker: {
    flex: 1, fontSize: 13, fontWeight: '700', letterSpacing: 0.8,
  },
  entryTitle: {
    fontSize: 14, fontWeight: '800', color: C.ink, letterSpacing: -0.2, lineHeight: 17,
  },
  entryDate:  { fontSize: 13, color: C.inkMute },
  daysBadge:  {
    backgroundColor: C.surfaceAlt, borderRadius: 100,
    paddingHorizontal: 6, paddingVertical: 1,
  },
});
