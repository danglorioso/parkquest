import type { DatePrecision } from '@parkquest/types';
import { useState } from 'react';
import { Alert, StyleSheet, TouchableOpacity, View, useColorScheme } from 'react-native';
import { Text } from '@/components/Text';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { MenuView } from '@react-native-menu/menu';
import { GlassButton } from '@/components/GlassButton';
import { VisitChips, VisitStatsStrip, hasVisitChips, type VisitStatsInput } from '@/components/VisitStats';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { STATIC as C, colorStr, useColors } from '@/lib/palette';
import { dayCount, fmtDate, fmtRange } from '@/lib/dates';
import { parkColor } from '@/lib/parkColors';
import { npsImage } from '@/lib/npsImage';
import { usePhotoInk } from '@/lib/photoInk';
import { rowActions, starsLabel } from '@/lib/a11y';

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
    'Delete visit',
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
          else Alert.alert('Delete failed', 'Could not delete this visit.');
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
  /** How much of the date is known (v2.1 redesign); older responses leave it out. */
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
  // Same shape as the post-style list card: header lines, picture, strip.
  const bar = (h: number, w: `${number}%`) => (
    <View style={{ height: h, width: w, backgroundColor: C.surfaceAlt, borderRadius: 4 }} />
  );
  return (
    <View style={styles.postCard}>
      <View style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14, gap: 8 }}>
        {bar(16, '55%')}
        {bar(11, '40%')}
      </View>
      <View style={[styles.postPhoto, { backgroundColor: C.surfaceAlt }]} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 16 }}>
        {bar(14, '20%')}
        {bar(14, '20%')}
        {bar(14, '20%')}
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

export function JournalEntryCard({ entry, onPress, onEdit, onDelete, showLogged = false }: {
  entry: JournalEntry; onPress: () => void; onEdit: () => void; onDelete: () => void;
  /** Sorted by when visits were logged: the card says when that was. */
  showLogged?: boolean;
}) {
  // The v2.1 redesign's journal entry (Dan, Dec 23): laid out like your own
  // post (PostCard), with the park's stamp watermark, the park and dates as
  // the header, the picture, the stats strip, and the chips, but none of a
  // post's likes, comments, or sharing. The whole card opens the entry.
  const isDark = useColorScheme() === 'dark';
  const photos = entry.photos ?? [];
  const cover = entry.cover_photo ?? photos[0] ?? npsImage(entry.park_image_url) ?? null;
  const ownPhoto = !!(entry.cover_photo ?? photos[0]);
  const days = dayCount(entry.visited_date, entry.end_date);
  const visKey = (entry.visibility ?? 'private').toLowerCase();
  const visIcon = visKey === 'public' ? 'globe-outline' : visKey === 'friends' ? 'people-outline' : 'lock-closed-outline';
  const visLabel = visKey === 'public' ? 'Public' : visKey === 'friends' ? 'Friends' : 'Only you';
  const when = entry.visited_date ? fmtRange(entry.visited_date, entry.end_date, entry.visited_date_precision) : null;
  const logged = showLogged && entry.created_at ? `Logged ${fmtDate(entry.created_at)}` : null;
  // The date is in the header, so the strip carries how it went.
  const strip: VisitStatsInput = {
    visit_rating: entry.rating,
    visit_crowd: entry.crowd,
    visit_difficulty: entry.difficulty,
  };
  const chips: VisitStatsInput = {
    visit_weather: entry.weather_conditions,
    visit_activities: entry.activities,
    visit_companion_count: entry.companions?.length ?? null,
    visit_would_return: entry.would_return,
  };
  const hasStrip = !!(entry.rating || entry.crowd || entry.difficulty);
  const hasChips = hasVisitChips(chips);
  const story = entry.notes?.trim() || entry.highlight?.trim() || null;
  // VoiceOver reads the card as one entry; the menu's items are actions on it.
  const a11yLabel = [
    entry.park_name ?? entry.park_code.toUpperCase(),
    when ?? 'No date',
    days > 1 ? `${days} days` : null,
    logged,
    visLabel,
    entry.title,
    story,
    entry.rating ? starsLabel(entry.rating) : null,
    photos.length ? (photos.length === 1 ? '1 photo' : `${photos.length} photos`) : null,
  ].filter(Boolean).join(', ');

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={styles.postCard}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      {...rowActions([
        { name: 'edit', label: 'Edit visit', run: onEdit },
        { name: 'delete', label: 'Delete visit', run: onDelete },
      ])}
    >
      {/* The park's stamp, big and faint in the top-right corner, as on posts. */}
      <View style={[styles.watermark, { opacity: isDark ? 0.18 : 0.12 }]} pointerEvents="none">
        <ParkStamp
          parkCode={entry.park_code}
          name={entry.park_name ?? ''}
          states={entry.states ?? ''}
          colorIdx={stampSeed(entry.park_code)}
          size={160}
          rotated={false}
          inkColor={isDark ? '#F2EBDB' : '#1F3D2E'}
          idSuffix={`-jwm-${entry.id}`}
        />
      </View>

      {/* Where and when, with the menu at the row's end. */}
      <View style={styles.postHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.postPark} numberOfLines={2}>{entry.park_name ?? entry.park_code.toUpperCase()}</Text>
          {/* Wraps at larger text sizes, keeping who can see it in one piece. */}
          <View style={styles.postMetaRow}>
            <Text style={styles.postMeta}>
              {when ?? 'No date'}
              {days > 1 ? ` · ${days} days` : ''}
              {' ·'}
            </Text>
            <View style={styles.postVis}>
              <Ionicons name={visIcon as any} size={11} color={C.inkMute} style={{ opacity: 0.75 }} />
              <Text style={styles.postMeta}>{visLabel}</Text>
            </View>
          </View>
          {logged ? <Text style={styles.postMeta}>{logged}</Text> : null}
        </View>
        <MenuView
          onPressAction={({ nativeEvent }) => {
            if (nativeEvent.event === 'edit') onEdit();
            else if (nativeEvent.event === 'delete') onDelete();
          }}
          actions={[
            { id: 'edit', title: 'Edit visit', image: 'pencil' },
            { id: 'delete', title: 'Delete visit', image: 'trash', imageColor: MENU_DESTRUCTIVE, attributes: { destructive: true } },
          ]}
        >
          <TouchableOpacity hitSlop={8} style={styles.postMenuBtn} accessibilityRole="button" accessibilityLabel="Entry options">
            <Ionicons name="ellipsis-horizontal" size={18} color={C.inkSoft} />
          </TouchableOpacity>
        </MenuView>
      </View>

      {entry.title || story ? (
        <View style={styles.postStory}>
          {entry.title ? <Text style={styles.postTitle} numberOfLines={2}>{entry.title}</Text> : null}
          {story ? <Text style={styles.postNotes} numberOfLines={3}>{story}</Text> : null}
        </View>
      ) : null}

      {/* Your photo, or a shorter banner of the park's own picture for a
          trip without one (the same 180pt as a post's park banner). */}
      <View style={[styles.postPhoto, !ownPhoto && styles.postPhotoPark, { backgroundColor: parkColor(entry.park_code) }]}>
        {cover ? (
          <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} />
        ) : null}
        {photos.length > 1 ? (
          <View style={styles.photoCountBadge}>
            <Ionicons name="images-outline" size={11} color={C.onPrimary} />
            <Text style={{ color: C.onPrimary, fontSize: 12.5, fontWeight: '600' }}>{photos.length}</Text>
          </View>
        ) : null}
      </View>

      {hasStrip ? <View style={styles.postStrip}><VisitStatsStrip visit={strip} /></View> : null}
      {hasStrip && hasChips ? <View style={styles.postDivider} /> : null}
      {hasChips ? (
        <View style={[styles.postChips, !hasStrip && { paddingTop: 14 }]}>
          <VisitChips visit={chips} inset={16} />
        </View>
      ) : null}
      {!hasStrip && !hasChips ? <View style={{ height: 16 }} /> : null}
    </TouchableOpacity>
  );
}

// ── Grid entry card ───────────────────────────────────────────────────────────
// Compact 2-column variant for grid view — photo-forward, just enough text
// to identify the trip; the full facts line lives in list view instead.

export function JournalGridCard({ entry, onPress, onEdit, onDelete, showLogged = false }: {
  entry: JournalEntry; onPress: () => void; onEdit: () => void; onDelete: () => void;
  /** Sorted by when visits were logged: that date shows in place of the trip's. */
  showLogged?: boolean;
}) {
  const T = useColors();
  const router = useRouter();
  const cover  = entry.cover_photo ?? entry.photos?.[0] ?? null;
  // The photo is square; its ... button sits in the top right corner.
  const [photoW, setPhotoW] = useState(0);
  const [menuInk] = usePhotoInk(cover, { width: photoW, height: photoW }, [{ x: photoW - 20, y: 20 }]);
  const visKey = (entry.visibility ?? 'private').toLowerCase();
  const visColor = visKey === 'public' ? C.visited : visKey === 'friends' ? T.primary : C.inkMute;
  const visIcon  = visKey === 'public'
    ? 'globe-outline' : visKey === 'friends'
    ? 'people-outline' : 'lock-closed-outline';

  const date = showLogged && entry.created_at
    ? `Logged ${fmtDate(entry.created_at)}`
    : fmtRange(entry.visited_date, entry.end_date, entry.visited_date_precision);
  const n = entry.photos?.length ?? 0;
  const a11yLabel = [
    entry.park_name ?? entry.park_code.toUpperCase(),
    entry.title || null,
    date,
    visKey === 'public' ? 'Public' : visKey === 'friends' ? 'Friends' : 'Only you',
    n ? (n === 1 ? '1 photo' : `${n} photos`) : null,
  ].filter(Boolean).join(', ');

  return (
    <View style={{ flex: 1 }}>
      <TouchableOpacity
        onPress={onPress}
        style={styles.gridCard}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={a11yLabel}
        {...rowActions([
          { name: 'park', label: 'View park page', run: () => router.push(`/park/${entry.park_code}` as never) },
          { name: 'edit', label: 'Edit visit', run: onEdit },
          { name: 'delete', label: 'Delete visit', run: onDelete },
        ])}
      >
        <View onLayout={e => setPhotoW(Math.round(e.nativeEvent.layout.width))} style={[styles.gridPhoto, { backgroundColor: parkColor(entry.park_code) }]}>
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
          <TouchableOpacity accessibilityRole="button" onPress={() => router.push(`/park/${entry.park_code}` as never)} activeOpacity={0.6}>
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
            { id: 'edit', title: 'Edit visit', image: 'pencil' },
            { id: 'delete', title: 'Delete visit', image: 'trash', imageColor: MENU_DESTRUCTIVE, attributes: { destructive: true } },
          ]}
        >
          <GlassButton style={styles.entryMenuBtn} hitSlop={8} onMedia fallbackColor="rgba(20,17,12,0.45)" accessibilityLabel="Entry options">
            <Ionicons name="ellipsis-horizontal" size={13} color={menuInk} />
          </GlassButton>
        </MenuView>
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // The list card, laid out like a post (PostCard's card, header and strip).
  postCard: {
    backgroundColor: C.surface, borderRadius: 22,
    borderWidth: 0.5, borderColor: C.hairline, overflow: 'hidden',
  },
  watermark: { position: 'absolute', top: -30, right: -36, transform: [{ rotate: '-14deg' }] },
  postHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12 },
  postPark: { fontSize: 17, fontWeight: '800', color: C.ink, letterSpacing: -0.2, lineHeight: 22 },
  postMetaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 2 },
  postVis: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  postMeta: { fontSize: 13, lineHeight: 17, color: C.inkMute, flexShrink: 1 },
  postMenuBtn: { width: 30, height: 30, marginTop: -4, marginRight: -6, alignItems: 'center', justifyContent: 'center' },
  postStory: { paddingHorizontal: 16, paddingBottom: 12, gap: 4 },
  postTitle: { fontSize: 15, fontWeight: '700', color: C.ink, lineHeight: 20 },
  postNotes: { fontSize: 14.5, color: C.inkSoft, lineHeight: 21 },
  postPhoto: { marginHorizontal: 16, borderRadius: 16, overflow: 'hidden', aspectRatio: 4 / 3 },
  postPhotoPark: { aspectRatio: undefined, height: 180 },
  postStrip: { paddingHorizontal: 16, paddingVertical: 14 },
  postDivider: { height: 0.5, marginHorizontal: 16, backgroundColor: C.hairlineSoft },
  postChips: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 },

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
