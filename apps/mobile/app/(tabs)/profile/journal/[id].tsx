import type { DatePrecision } from '@parkquest/types';
import {
  Alert, Dimensions, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { openImageLightbox } from '@/lib/imageLightbox';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { useTabBarSpace, useTopInset } from '@/lib/tabBar';
import { GlassIconBg } from '@/components/GlassIconBg';
import { GlassButton } from '@/components/GlassButton';
import * as ImagePicker from 'expo-image-picker';
import { fitUnderUploadCap } from '@/lib/uploadImage';
import DateTimePicker from '@react-native-community/datetimepicker';
import { STATIC as C, useColors, useThemedStyles, type Colors } from '@/lib/palette';
import { dayCount, fmtDate, fmtRange, MONTHS } from '@/lib/dates';
import { parkColor } from '@/lib/parkColors';
import { HikeStatsCard } from '@/components/HikeStatsCard';
import { CompanionSearch, type CompanionUser } from '@/components/CompanionSearch';
import { ActivityChips } from '@/components/ActivityChips';

const DANGER = '#C0392B';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const W    = Dimensions.get('window').width;

// ── Constants ─────────────────────────────────────────────────────────────────

const WEATHER_OPTS = [
  { value: 'clear',   label: '☀️ Clear' },
  { value: 'partly',  label: '⛅ Partly Cloudy' },
  { value: 'cloudy',  label: '☁️ Overcast' },
  { value: 'rain',    label: '🌧️ Rain' },
  { value: 'storm',   label: '⛈️ Storms' },
  { value: 'snow',    label: '❄️ Snow' },
  { value: 'fog',     label: '🌫️ Fog' },
  { value: 'wind',    label: '💨 Windy' },
];

const CROWD_LABELS  = ['Empty', 'Quiet', 'Moderate', 'Busy', 'Packed'];
const DIFF_LABELS   = ['Easy',  'Light', 'Moderate', 'Hard', 'Strenuous'];
const RETURN_OPTS   = [
  { value: 'yes',   label: 'Yes',   icon: 'checkmark-circle-outline' },
  { value: 'maybe', label: 'Maybe', icon: 'help-circle-outline' },
  { value: 'no',    label: 'No',    icon: 'close-circle-outline' },
];

const VIS_OPTS = [
  { value: 'private', label: 'Private', icon: 'lock-closed-outline'  },
  { value: 'friends', label: 'Friends', icon: 'people-outline'       },
  { value: 'public',  label: 'Public',  icon: 'globe-outline'        },
];

// ── Types ─────────────────────────────────────────────────────────────────────

interface JournalEntry {
  id: number;
  park_code: string;
  park_name: string | null;
  states: string | null;
  visited_date: string | null;
  end_date: string | null;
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
  caption: string | null;
  created_at: string | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  elevation_gain_meters: number | null;
  route_polyline: string | null;
  external_source: string | null;
}

interface Draft {
  title: string;
  visited_date: Date;
  end_date: Date | null;
  rating: number;
  crowd: number;
  difficulty: number;
  weather_conditions: string[];
  activities: string[];
  companions: string[];
  companionObjs: CompanionUser[];
  would_return: string;
  highlight: string;
  notes: string;
  photos: string[];
  cover_photo: string | null;
  visibility: string;
  caption: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ── Sub-components ────────────────────────────────────────────────────────────

function RatingInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const T = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
      {Array.from({ length: 5 }).map((_, i) => (
        <TouchableOpacity key={i} onPress={() => onChange(i + 1)} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}>
          <Ionicons name={i < value ? 'star' : 'star-outline'} size={26} color={T.accent} />
        </TouchableOpacity>
      ))}
      {value > 0 && (
        <TouchableOpacity onPress={() => onChange(0)} style={{ marginLeft: 4 }}>
          <Text style={{ fontSize: 13, color: C.inkMute }}>Clear</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function ScaleInput({ value, labels, onChange }: { value: number; labels: string[]; onChange: (n: number) => void }) {
  const s = useThemedStyles(makeStyles);
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {labels.map((lbl, i) => {
        const active = value === i + 1;
        return (
          <TouchableOpacity key={i} onPress={() => onChange(i + 1)} style={[s.scalePill, active && s.scalePillOn]}>
            <Text style={[s.scalePillText, active && s.scalePillTextOn]}>{lbl}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function MultiChips({
  options, selected, onChange,
}: { options: { value: string; label: string }[]; selected: string[]; onChange: (v: string[]) => void }) {
  const s = useThemedStyles(makeStyles);
  function toggle(v: string) {
    onChange(selected.includes(v) ? selected.filter(x => x !== v) : [...selected, v]);
  }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
      {options.map(opt => {
        const on = selected.includes(opt.value);
        return (
          <TouchableOpacity key={opt.value} onPress={() => toggle(opt.value)} style={[s.chip, on && s.chipOn]}>
            <Text style={[s.chipText, on && s.chipTextOn]}>{opt.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ── Photo section (view mode) ─────────────────────────────────────────────────

// The entry's photos, full width and swipeable, with the park page's photo
// dashes, and the park and title over the bottom (v3 redesign; Dan, Dec 5).
// A tap opens the photo viewer; no photos shows the park's color.
const HERO_H = 380;
function JournalHero({ photos, cover, color, park, title, topInset, onPark }: {
  photos: string[]; cover: string | null; color: string; park: string; title: string;
  topInset: number; onPark: () => void;
}) {
  const s = useThemedStyles(makeStyles);
  const h = HERO_H + topInset;
  const start = Math.max(0, cover ? photos.indexOf(cover) : 0);
  const [idx, setIdx] = useState(start);
  return (
    <View style={{ height: h, backgroundColor: color }}>
      {photos.length > 0 && (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: start * W, y: 0 }}
          onMomentumScrollEnd={e => setIdx(Math.round(e.nativeEvent.contentOffset.x / W))}
        >
          {photos.map((uri, i) => (
            <Pressable
              key={i}
              onPress={() => openImageLightbox({ images: photos.map(url => ({ url })), initialIndex: i, loop: false, onClose: () => {} })}
              accessibilityRole="imagebutton"
              accessibilityLabel={`Photo ${i + 1} of ${photos.length}`}
            >
              <Image source={{ uri }} style={{ width: W, height: h }} contentFit="cover" cachePolicy="memory-disk" />
            </Pressable>
          ))}
        </ScrollView>
      )}
      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.72)']}
        locations={[0, 0.45, 1]}
        style={s.heroFade}
        pointerEvents="none"
      />
      <View style={s.heroText} pointerEvents="box-none">
        <TouchableOpacity onPress={onPark} activeOpacity={0.7} style={{ alignSelf: 'flex-start' }} accessibilityRole="link">
          <Text style={s.heroPark}>{park} ›</Text>
        </TouchableOpacity>
        <Text style={s.heroTitle} numberOfLines={3}>{title}</Text>
        {photos.length > 1 && (
          <View style={s.heroDashes} pointerEvents="none">
            {photos.slice(0, 9).map((_, i) => <View key={i} style={[s.heroDash, i === Math.min(idx, 8) && s.heroDashOn]} />)}
          </View>
        )}
      </View>
    </View>
  );
}

// ── Photo strip for edit mode ─────────────────────────────────────────────────

function PhotoStrip({
  photos, cover, onPhotosChange, onCoverChange, token,
}: {
  photos: string[];
  cover: string | null;
  onPhotosChange: (p: string[]) => void;
  onCoverChange: (p: string | null) => void;
  token: string;
}) {
  const s = useThemedStyles(makeStyles);
  const T = useColors();
  const [uploading, setUploading] = useState(false);

  async function pickAndUpload() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permission needed', 'Allow photo access in settings.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
      allowsMultipleSelection: true,
      selectionLimit: Math.max(0, 5 - photos.length),
    });
    if (result.canceled || !result.assets.length) return;
    setUploading(true);
    try {
      const newUrls: string[] = [];
      for (const asset of result.assets) {
        // Photos upload at original dimensions; only shrunk if they'd blow the
        // request body cap (Vercel Functions cap bodies at 4.5 MB) — see /lib/uploadImage.
        const { blob, mimeType } = await fitUnderUploadCap(asset.uri, asset.mimeType);
        const up = await fetch(`${BASE}/api/upload`, {
          method: 'POST',
          headers: { 'Content-Type': mimeType, Authorization: `Bearer ${token}` },
          body: blob,
        });
        if (!up.ok) continue;
        const { publicUrl } = await up.json();
        newUrls.push(publicUrl);
      }
      const updated = [...photos, ...newUrls];
      onPhotosChange(updated);
      if (!cover && updated.length > 0) onCoverChange(updated[0]);
    } catch {
      Alert.alert('Upload failed', 'Could not upload one or more photos.');
    } finally {
      setUploading(false);
    }
  }

  function remove(uri: string) {
    const updated = photos.filter(p => p !== uri);
    onPhotosChange(updated);
    if (cover === uri) onCoverChange(updated[0] ?? null);
  }

  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
        <View style={{ flexDirection: 'row', gap: 8, paddingRight: 4 }}>
          {photos.map(uri => (
            <View key={uri} style={s.stripThumb}>
              <Image source={{ uri }} style={{ width: 80, height: 80 }} contentFit="cover" />
              {/* Cover star */}
              <GlassButton
                style={s.stripCoverBtn}
                onPress={() => onCoverChange(uri === cover ? null : uri)} onMedia radius={11} fallbackColor="rgba(0,0,0,0.4)">
                <Ionicons name={cover === uri ? 'star' : 'star-outline'} size={12} color="#FFFBF1" />
              </GlassButton>
              {/* Remove */}
              <GlassButton style={s.stripRemoveBtn} onPress={() => remove(uri)} onMedia radius={11} fallbackColor="rgba(0,0,0,0.4)">
                <Ionicons name="close" size={14} color="#FFFBF1" />
              </GlassButton>
            </View>
          ))}

          {photos.length < 5 && (
            <TouchableOpacity onPress={pickAndUpload} disabled={uploading} style={s.stripAdd}>
              {uploading
                ? <Ionicons name="cloud-upload-outline" size={22} color={T.primary} />
                : <Ionicons name="add-circle-outline" size={22} color={T.primary} />}
              <Text style={{ fontSize: 13, color: T.primary, fontWeight: '600', marginTop: 4 }}>
                {uploading ? 'Uploading…' : 'Add photo'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
      {photos.length > 0 && (
        <Text style={{ fontSize: 13, color: C.inkMute }}>Tap ★ to set cover photo</Text>
      )}
    </View>
  );
}

// ── Date row ─────────────────────────────────────────────────────────────────

function DateRow({
  label, value, onChange,
}: { label: string; value: Date | null; onChange: (d: Date | null) => void }) {
  const s = useThemedStyles(makeStyles);
  const T = useColors();
  const [open, setOpen] = useState(false);

  return (
    <View style={{ gap: 6 }}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TouchableOpacity onPress={() => setOpen(o => !o)} style={s.dateBtn}>
        <Ionicons name="calendar-outline" size={15} color={T.primary} />
        <Text style={s.dateBtnText}>
          {value ? `${MONTHS[value.getMonth()]} ${value.getDate()}, ${value.getFullYear()}` : 'Select date'}
        </Text>
        {value && label === 'End date' && (
          <TouchableOpacity onPress={() => onChange(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={16} color={C.inkMute} />
          </TouchableOpacity>
        )}
      </TouchableOpacity>
      {open && (
        <DateTimePicker
          value={value ?? new Date()}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_, d) => {
            if (Platform.OS !== 'ios') setOpen(false);
            if (d) onChange(d);
          }}
          accentColor={T.primary}
          style={{ alignSelf: 'flex-start' }}
        />
      )}
    </View>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

export default function JournalEntryScreen() {
  const { id, edit } = useLocalSearchParams<{ id: string; edit?: string }>();
  const { getToken } = useAuth();
  const tabBarSpace = useTabBarSpace();
  // Under the status bar.
  const topInset = useTopInset();
  const router = useRouter();
  const s = useThemedStyles(makeStyles);
  const T = useColors();

  const [entry,   setEntry]   = useState<JournalEntry | null>(null);
  // null until known, or when the API is too old to say.
  const [hasPost, setHasPost] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  // Deep-linked from the journal list's "Edit entry" quick action.
  const [editing, setEditing] = useState(edit === '1');
  const [saving,  setSaving]  = useState(false);
  const [token,   setToken]   = useState('');

  const [draft, setDraft] = useState<Draft>({
    title: '', visited_date: new Date(), end_date: null, rating: 0,
    crowd: 0, difficulty: 0, weather_conditions: [], activities: [],
    companions: [], companionObjs: [],
    would_return: '', highlight: '', notes: '', photos: [],
    cover_photo: null, visibility: 'private', caption: '',
  });

  // Union of NPS activity names across all parks — feeds activity autocomplete,
  // same corpus the log-visit wizard's own Activities step uses.
  const [npsActivityNames, setNpsActivityNames] = useState<string[]>([]);
  useEffect(() => {
    fetch(`${BASE}/api/parks/activities`)
      .then(r => r.ok ? r.json() : {})
      .then((map: Record<string, string[]>) => {
        const names = new Set<string>();
        Object.values(map).forEach(list => list.forEach(n => names.add(n)));
        setNpsActivityNames([...names].sort());
      })
      .catch(() => {});
  }, []);

  // getToken is unstable across renders — dep arrays containing it loop forever
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const load = useCallback(async () => {
    const tok = await getTokenRef.current();
    if (!tok) return;
    setToken(tok);
    setLoading(true);
    try {
      const res = await fetch(`${BASE}/api/visits`, { headers: { Authorization: `Bearer ${tok}` } });
      if (!res.ok) return;
      const all: JournalEntry[] = await res.json();
      const found = all.find(e => String(e.id) === String(id));
      if (found) {
        setEntry(found);
        setDraft(entryToDraft(found));
        // Whether it's been posted: a stamp with no post can be shared as one.
        fetch(`${BASE}/api/visits/${found.id}`, { headers: { Authorization: `Bearer ${tok}` } })
          .then(r => (r.ok ? r.json() : null))
          .then((v: { post_id?: number | null } | null) => setHasPost(v && v.post_id !== undefined ? v.post_id != null : null))
          .catch(() => {});
        // Companions come back as bare clerk_user_ids — resolve to
        // display-ready profiles for the chip row + picker.
        if (found.companions?.length) {
          const objs = await fetch(`${BASE}/api/users?ids=${found.companions.join(',')}`, {
            headers: { Authorization: `Bearer ${tok}` },
          }).then(r => r.ok ? r.json() : []).catch(() => []);
          setDraft(d => ({ ...d, companionObjs: objs }));
        }
      }
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  function entryToDraft(e: JournalEntry): Draft {
    return {
      title:              e.title ?? '',
      visited_date:       e.visited_date ? new Date(e.visited_date) : new Date(),
      end_date:           e.end_date ? new Date(e.end_date) : null,
      rating:             e.rating ?? 0,
      crowd:              e.crowd ?? 0,
      difficulty:         e.difficulty ?? 0,
      weather_conditions: e.weather_conditions ?? [],
      activities:         e.activities ?? [],
      // companionObjs resolved separately in load() (companions here are
      // bare ids) — reset to empty so a stale prior entry's tagged people
      // don't bleed into this one while resolution is in flight.
      companions:         e.companions ?? [],
      companionObjs:      [],
      would_return:       e.would_return ?? '',
      highlight:          e.highlight ?? '',
      notes:              e.notes ?? '',
      photos:             e.photos ?? [],
      cover_photo:        e.cover_photo ?? null,
      visibility:         e.visibility ?? 'private',
      caption:            e.caption ?? '',
    };
  }

  function set<K extends keyof Draft>(k: K, v: Draft[K]) {
    setDraft(d => ({ ...d, [k]: v }));
  }

  async function save() {
    if (!entry) return;
    setSaving(true);
    try {
      const body = {
        parkCode:          entry.park_code,
        startDate:         draft.visited_date.toISOString().split('T')[0],
        endDate:           draft.end_date ? draft.end_date.toISOString().split('T')[0] : null,
        title:             draft.title || null,
        rating:            draft.rating || null,
        crowd:             draft.crowd || null,
        difficulty:        draft.difficulty || null,
        weather:           draft.weather_conditions,
        activities:        draft.activities,
        companions:        draft.companions,
        wouldReturn:       draft.would_return || null,
        highlight:         draft.highlight || null,
        notes:             draft.notes || null,
        photos:            draft.photos,
        cover:             draft.cover_photo,
        visibility:        draft.visibility,
        caption:           draft.caption || null,
      };
      const res = await fetch(`${BASE}/api/visits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        await load();
        setEditing(false);
      } else {
        Alert.alert('Save failed', 'Could not save changes. Try again.');
      }
    } catch {
      Alert.alert('Save failed', 'Network error.');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (!entry) return;
    Alert.alert(
      'Delete entry',
      `Delete your ${entry.park_name ?? entry.park_code} visit? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            const res = await fetch(
              `${BASE}/api/visits?park_code=${encodeURIComponent(entry.park_code)}`,
              { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
            );
            if (res.ok) router.back();
            else Alert.alert('Delete failed', 'Could not delete entry.');
          },
        },
      ],
    );
  }

  const title = entry ? (entry.title || fmtDate(entry.visited_date, entry.visited_date_precision)) : 'Entry';
  const days  = entry ? dayCount(entry.visited_date, entry.end_date) : 0;
  const photos = entry?.photos ?? [];

  if (loading) {
    // Shaped like the entry (no header, the hero at the top), so the photo
    // lands where its placeholder was. With the stack's header showing here,
    // the page jumped up once the entry hid it (Dan, Dec 11). Opening
    // straight into editing keeps the header.
    if (edit === '1') {
      return (
        <SafeAreaView style={s.screen} edges={['bottom']}>
          <Stack.Screen options={{ title: '', headerShown: true }} />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ gap: 14, width: W - 32 }}>
              {Array.from({ length: 4 }).map((_, i) => (
                <View key={i} style={{ height: 20, backgroundColor: C.surfaceAlt, borderRadius: 6, width: `${70 + i * 8}%` as any }} />
              ))}
            </View>
          </View>
        </SafeAreaView>
      );
    }
    return (
      <SafeAreaView style={s.screen} edges={['bottom']}>
        <Stack.Screen options={{ headerShown: false }} />
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFillObject, { zIndex: 10 }]}>
          <GlassButton
            style={[s.floatBtn, { top: topInset + 8, left: 16 }]}
            onPress={() => router.back()}
            hitSlop={8} onMedia fallbackColor="rgba(0,0,0,0.35)" accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={22} color="#FFFBF1" />
          </GlassButton>
        </View>
        <View style={{ height: HERO_H + topInset, backgroundColor: C.surfaceAlt }} />
        <View style={{ gap: 14, padding: 16, paddingTop: 22 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <View key={i} style={{ height: 20, backgroundColor: C.surfaceAlt, borderRadius: 6, width: `${70 + i * 8}%` as any }} />
          ))}
        </View>
      </SafeAreaView>
    );
  }

  if (!entry) {
    return (
      <SafeAreaView style={s.screen} edges={['bottom']}>
        <Stack.Screen options={{ title: 'Not found', headerShown: true }} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Ionicons name="journal-outline" size={40} color={C.inkMute} />
          <Text style={{ fontSize: 16, color: C.inkMute }}>Entry not found</Text>
          <TouchableOpacity onPress={() => router.back()} style={s.ctaBtn}>
            <Text style={s.ctaBtnText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── View mode ────────────────────────────────────────────────────────────────

  if (!editing) {
    const visKey   = (entry.visibility ?? 'private').toLowerCase();
    const placeholderBg = parkColor(entry.park_code);
    const weatherLabels = (entry.weather_conditions ?? []).map(
      v => WEATHER_OPTS.find(o => o.value === v)?.label ?? v
    );
    const hasHike = !!entry.external_source && entry.distance_meters != null;
    // Plain label: value rows, grouped into sections like the park profile
    // page — not PostCard's spread-out stat strip, and not one undifferentiated
    // list either, since "when/who/what it was like" are different questions.
    type Row = { key: string; value: string };
    const tripRows: Row[] = [
      { key: 'Visit date', value: fmtRange(entry.visited_date, entry.end_date, entry.visited_date_precision) + (days > 1 ? ` · ${days} days` : '') },
      { key: 'Visibility', value: capitalize(visKey) },
      ...(entry.created_at ? [{ key: 'Post date', value: fmtDate(entry.created_at) }] : []),
    ];
    const statRows: Row[] = [
      ...(entry.rating ? [{ key: 'Rating', value: `${entry.rating}/5` }] : []),
      ...(entry.crowd ? [{ key: 'Crowd', value: CROWD_LABELS[(entry.crowd ?? 1) - 1] }] : []),
      ...(entry.difficulty ? [{ key: 'Difficulty', value: DIFF_LABELS[(entry.difficulty ?? 1) - 1] }] : []),
      ...(entry.would_return ? [{ key: 'Would return', value: capitalize(entry.would_return) }] : []),
    ];
    const activityRows: Row[] = [
      ...(weatherLabels.length > 0 ? [{ key: 'Weather', value: weatherLabels.join(', ') }] : []),
      ...((entry.activities?.length ?? 0) > 0 ? [{ key: 'Activities', value: entry.activities!.map(capitalize).join(', ') }] : []),
      ...((entry.companions?.length ?? 0) > 0 ? [{ key: 'With', value: `${entry.companions!.length} ${entry.companions!.length === 1 ? 'person' : 'people'}` }] : []),
    ];

    const visLabel = VIS_OPTS.find(o => o.value === visKey)?.label ?? capitalize(visKey);
    // The date is already the title when the trip has no name.
    const metaLine = [
      entry.title ? fmtRange(entry.visited_date, entry.end_date, entry.visited_date_precision) : null,
      days > 1 ? `${days} days` : null,
      visLabel,
    ].filter(Boolean).join(' · ');
    // A Strava-style strip of how it went (only what was filled in).
    const stats = [
      ...(entry.rating ? [{ label: 'Rating', value: `${entry.rating}/5` }] : []),
      ...(entry.crowd ? [{ label: 'Crowds', value: CROWD_LABELS[(entry.crowd ?? 1) - 1] }] : []),
      ...(entry.difficulty ? [{ label: 'Difficulty', value: DIFF_LABELS[(entry.difficulty ?? 1) - 1] }] : []),
      ...(entry.would_return ? [{ label: 'Go back', value: capitalize(entry.would_return) }] : []),
    ];
    const details = [
      ...(weatherLabels.length > 0 ? [{ label: 'Weather', value: weatherLabels.join(', ') }] : []),
      ...((entry.activities?.length ?? 0) > 0 ? [{ label: 'Activities', value: entry.activities!.map(capitalize).join(', ') }] : []),
      ...((entry.companions?.length ?? 0) > 0 ? [{ label: 'With', value: `${entry.companions!.length} ${entry.companions!.length === 1 ? 'person' : 'people'}` }] : []),
      ...(entry.created_at ? [{ label: 'Posted', value: fmtDate(entry.created_at) }] : []),
    ];

    return (
      <SafeAreaView style={s.screen} edges={['bottom']}>
        <Stack.Screen options={{ headerShown: false }} />

        {/* Back, edit and log another visit: the park page's glass buttons. */}
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFillObject, { zIndex: 10 }]}>
          <GlassButton
            style={[s.floatBtn, { top: topInset + 8, left: 16 }]}
            onPress={() => router.back()}
            hitSlop={8} onMedia fallbackColor="rgba(0,0,0,0.35)" accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={22} color="#FFFBF1" />
          </GlassButton>
          <GlassButton
            style={[s.floatBtn, { top: topInset + 8, right: 68 }]}
            onPress={() => router.push({ pathname: '/(modals)/log-visit', params: { visitId: String(entry.id) } } as never)}
            hitSlop={8} onMedia fallbackColor="rgba(0,0,0,0.35)" accessibilityLabel="Edit">
            <Ionicons name="pencil-outline" size={19} color="#FFFBF1" />
          </GlassButton>
          <GlassButton
            style={[s.floatBtn, { top: topInset + 8, right: 16 }]}
            onPress={() => router.push({
              pathname: '/(modals)/log-visit',
              params: { parkCode: entry.park_code, parkName: entry.park_name ?? '', parkStates: entry.states ?? '' },
            } as never)}
            hitSlop={8} onMedia fallbackColor="rgba(0,0,0,0.35)" accessibilityLabel="Log another visit">
            <Ionicons name="checkmark-outline" size={22} color="#FFFBF1" />
          </GlassButton>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingBottom: tabBarSpace + 16 }}>
          <JournalHero
            photos={photos}
            cover={entry.cover_photo}
            color={placeholderBg}
            park={entry.park_name ?? entry.park_code}
            title={title}
            topInset={topInset}
            onPark={() => router.push(`/park/${entry.park_code}` as never)}
          />

          <View style={s.readBody}>
            <Text style={s.meta}>{metaLine}</Text>
            {entry.caption ? <Text style={s.caption}>{entry.caption}</Text> : null}

            {stats.length > 0 && (
              <View style={s.statStrip}>
                {stats.map((st, i) => (
                  <View key={st.label} style={[s.statCell, i > 0 && s.statCellSep]}>
                    <Text style={s.statLabel}>{st.label}</Text>
                    <Text style={s.statValue} numberOfLines={1}>{st.value}</Text>
                  </View>
                ))}
              </View>
            )}

            {entry.highlight ? (
              <View style={s.quote}>
                <Text style={s.quoteText}>{entry.highlight}</Text>
              </View>
            ) : null}

            {entry.notes ? (
              <View style={s.readCard}>
                <Text style={s.readCardTitle}>Notes</Text>
                <Text style={s.notesText}>{entry.notes}</Text>
              </View>
            ) : null}

            {details.length > 0 && (
              <View style={s.readCard}>
                {details.map((d, i) => (
                  <View key={d.label} style={[s.detailLine, i > 0 && s.detailLineSep]}>
                    <Text style={s.detailLabel}>{d.label}</Text>
                    <Text style={s.detailValue}>{d.value}</Text>
                  </View>
                ))}
              </View>
            )}

            {hasHike ? (
              <HikeStatsCard
                distanceMeters={entry.distance_meters}
                durationSeconds={entry.duration_seconds}
                elevationGainMeters={entry.elevation_gain_meters}
                routePolyline={entry.route_polyline}
              />
            ) : null}

            {/* A stamp with no post (onboarding, Add past trips): write it
                up as a full post in the log-visit editor (v3 redesign). */}
            {hasPost === false && (
              <TouchableOpacity
                onPress={() => router.push({ pathname: '/(modals)/log-visit', params: { visitId: String(entry.id), share: '1' } } as never)}
                style={[s.sharePill, { backgroundColor: T.primary }]}
                activeOpacity={0.85}
              >
                <Ionicons name="paper-plane-outline" size={17} color="#FFFBF1" />
                <Text style={s.sharePillText}>Share as a post</Text>
              </TouchableOpacity>
            )}

            <View style={s.readCard}>
              <TouchableOpacity onPress={() => setEditing(true)} style={s.actionLine} activeOpacity={0.6}>
                <Ionicons name="pencil-outline" size={18} color={T.primary} />
                <Text style={[s.actionText, { color: T.primary }]}>Edit entry</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmDelete} style={[s.actionLine, s.detailLineSep]} activeOpacity={0.6}>
                <Ionicons name="trash-outline" size={18} color={DANGER} />
                <Text style={[s.actionText, { color: DANGER }]}>Delete entry</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── Edit mode ────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={s.screen} edges={['bottom']}>
      <Stack.Screen options={{
        title: 'Edit Entry',
        headerShown: true,
        headerRight: () => (
          <TouchableOpacity onPress={() => { setEditing(false); setDraft(entryToDraft(entry)); }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={{ fontSize: 15, color: C.inkMute }}>Cancel</Text>
          </TouchableOpacity>
        ),
      }} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: tabBarSpace + 24, gap: 22 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Park name (non-editable) */}
          <View style={s.editField}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 14 }}>
              <Ionicons name="location" size={14} color={T.primary} />
              <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>{entry.park_name ?? entry.park_code}</Text>
            </View>
          </View>

          {/* Title */}
          <View style={{ gap: 6 }}>
            <Text style={s.fieldLabel}>Title</Text>
            <TextInput
              value={draft.title} onChangeText={v => set('title', v)}
              placeholder="Give this visit a title…"
              placeholderTextColor={C.inkMute}
              style={s.editInput}
              clearButtonMode="while-editing"
            />
          </View>

          {/* Dates */}
          <DateRow label="Visit date" value={draft.visited_date} onChange={d => set('visited_date', d ?? new Date())} />
          <DateRow label="End date"   value={draft.end_date}     onChange={d => set('end_date', d)} />

          {/* Rating */}
          <View style={{ gap: 8 }}>
            <Text style={s.fieldLabel}>Rating</Text>
            <RatingInput value={draft.rating} onChange={v => set('rating', v)} />
          </View>

          {/* Crowds */}
          <View style={{ gap: 8 }}>
            <Text style={s.fieldLabel}>Crowds</Text>
            <ScaleInput value={draft.crowd} labels={CROWD_LABELS} onChange={v => set('crowd', v)} />
          </View>

          {/* Difficulty */}
          <View style={{ gap: 8 }}>
            <Text style={s.fieldLabel}>Difficulty</Text>
            <ScaleInput value={draft.difficulty} labels={DIFF_LABELS} onChange={v => set('difficulty', v)} />
          </View>

          {/* Weather */}
          <View style={{ gap: 8 }}>
            <Text style={s.fieldLabel}>Weather</Text>
            <MultiChips
              options={WEATHER_OPTS}
              selected={draft.weather_conditions}
              onChange={v => set('weather_conditions', v)}
            />
          </View>

          {/* Would return */}
          <View style={{ gap: 8 }}>
            <Text style={s.fieldLabel}>Would return?</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {RETURN_OPTS.map(opt => {
                const on = draft.would_return === opt.value;
                return (
                  <TouchableOpacity key={opt.value} onPress={() => set('would_return', on ? '' : opt.value)} style={[s.chip, on && s.chipOn]}>
                    <Ionicons name={opt.icon as any} size={14} color={on ? C.onPrimary : C.inkSoft} />
                    <Text style={[s.chipText, on && s.chipTextOn]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Activities — fixed chips + free-text add, same picker the
              log-visit wizard uses */}
          <View style={{ gap: 8 }}>
            <Text style={s.fieldLabel}>Activities</Text>
            <ActivityChips value={draft.activities} onChange={v => set('activities', v)} npsActivityNames={npsActivityNames} />
          </View>

          {/* Who came along */}
          <View style={{ gap: 8 }}>
            <Text style={s.fieldLabel}>Who came along?</Text>
            <CompanionSearch
              companions={draft.companions}
              companionObjs={draft.companionObjs}
              onChange={(ids, objs) => { set('companions', ids); set('companionObjs', objs); }}
              token={token}
            />
          </View>

          {/* Highlight */}
          <View style={{ gap: 6 }}>
            <Text style={s.fieldLabel}>Highlight</Text>
            <TextInput
              value={draft.highlight} onChangeText={v => set('highlight', v)}
              placeholder="Your best moment…"
              placeholderTextColor={C.inkMute}
              style={[s.editInput, { fontStyle: draft.highlight ? 'italic' : 'normal' }]}
              clearButtonMode="while-editing"
            />
          </View>

          {/* Notes */}
          <View style={{ gap: 6 }}>
            <Text style={s.fieldLabel}>Notes</Text>
            <TextInput
              value={draft.notes} onChangeText={v => set('notes', v)}
              placeholder="Trail conditions, tips, memories…"
              placeholderTextColor={C.inkMute}
              style={[s.editInput, s.editTextarea]}
              multiline textAlignVertical="top"
            />
          </View>

          {/* Caption */}
          <View style={{ gap: 6 }}>
            <Text style={s.fieldLabel}>Caption</Text>
            <TextInput
              value={draft.caption} onChangeText={v => set('caption', v)}
              placeholder="Short caption for social sharing…"
              placeholderTextColor={C.inkMute}
              style={s.editInput}
              clearButtonMode="while-editing"
            />
          </View>

          {/* Photos */}
          <View style={{ gap: 8 }}>
            <Text style={s.fieldLabel}>Photos</Text>
            <PhotoStrip
              photos={draft.photos}
              cover={draft.cover_photo}
              onPhotosChange={v => set('photos', v)}
              onCoverChange={v => set('cover_photo', v)}
              token={token}
            />
          </View>

          {/* Visibility */}
          <View style={{ gap: 8 }}>
            <Text style={s.fieldLabel}>Visibility</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {VIS_OPTS.map(opt => {
                const on = (draft.visibility ?? 'private') === opt.value;
                return (
                  <TouchableOpacity key={opt.value} onPress={() => set('visibility', opt.value)} style={[s.chip, on && s.chipOn]}>
                    <Ionicons name={opt.icon as any} size={13} color={on ? C.onPrimary : C.inkSoft} />
                    <Text style={[s.chipText, on && s.chipTextOn]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Save button */}
          <TouchableOpacity onPress={save} disabled={saving} style={[s.ctaBtn, saving && { opacity: 0.6 }]}>
            <Text style={s.ctaBtnText}>{saving ? 'Saving…' : 'Save changes'}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const makeStyles = (T: Colors) => StyleSheet.create({
  // ── Read view (v3 redesign) ──
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%' },
  heroText: { position: 'absolute', left: 20, right: 20, bottom: 20, gap: 4 },
  heroPark: { fontSize: 15, fontWeight: '700', color: 'rgba(255,251,241,0.88)' },
  heroTitle: {
    fontSize: 30, fontWeight: '800', letterSpacing: -0.8, lineHeight: 34, color: '#FFFBF1',
    textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8,
  },
  heroDashes: { flexDirection: 'row', gap: 5, marginTop: 8 },
  heroDash: { width: 14, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,251,241,0.45)' },
  heroDashOn: { width: 26, backgroundColor: '#FFFBF1' },
  readBody: { paddingTop: 16, gap: 12 },
  meta: { marginHorizontal: 20, fontSize: 15, fontWeight: '600', color: C.inkMute },
  caption: { marginHorizontal: 20, fontSize: 16, lineHeight: 22, color: C.ink },
  statStrip: {
    marginHorizontal: 16, flexDirection: 'row', borderRadius: 18,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline, paddingVertical: 14,
  },
  statCell: { flex: 1, paddingHorizontal: 12, gap: 3 },
  statCellSep: { borderLeftWidth: 0.5, borderLeftColor: C.hairline },
  statLabel: { fontSize: 13, fontWeight: '600', color: C.inkMute },
  statValue: { fontSize: 17, fontWeight: '800', color: C.ink },
  // The highlight as a pull quote on one left edge.
  quote: { marginHorizontal: 20, borderLeftWidth: 3, borderLeftColor: T.accent, paddingLeft: 14, paddingVertical: 2 },
  quoteText: { fontSize: 18, lineHeight: 25, fontWeight: '600', fontStyle: 'italic', color: C.ink },
  readCard: {
    marginHorizontal: 16, borderRadius: 18, backgroundColor: C.surface,
    borderWidth: 0.5, borderColor: C.hairline, paddingHorizontal: 16, paddingVertical: 4,
  },
  readCardTitle: { fontSize: 17, fontWeight: '800', color: C.ink, paddingTop: 12, paddingBottom: 6 },
  detailLine: { flexDirection: 'row', gap: 12, paddingVertical: 12 },
  detailLineSep: { borderTopWidth: 0.5, borderTopColor: C.hairline },
  detailLabel: { width: 92, fontSize: 15, color: C.inkMute },
  detailValue: { flex: 1, fontSize: 15, fontWeight: '600', color: C.ink },
  sharePill: {
    marginHorizontal: 16, height: 52, borderRadius: 26,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  sharePillText: { fontSize: 16, fontWeight: '800', color: '#FFFBF1' },
  actionLine: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 },
  actionText: { fontSize: 16, fontWeight: '700' },
  screen: { flex: 1, backgroundColor: C.bg },

  heroPlaceholder: { width: W, height: 200, justifyContent: 'flex-end', padding: 16 },
  heroArrow: { position: 'absolute', left: 12, top: '50%', marginTop: -20 },
  heroArrowBg: {
    width: 36, height: 36, borderRadius: 18, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },

  // Floating header — 44pt circle recipe shared with park/[id]'s backBtn.
  floatBtn: {
    position: 'absolute',
    width: 44, height: 44, borderRadius: 22, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  heroDots: {
    position: 'absolute', bottom: 12, left: 0, right: 0,
    flexDirection: 'row', justifyContent: 'center', gap: 6,
  },
  heroDot:   { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  heroDotOn: { backgroundColor: C.onPrimary },

  body: { padding: 16, paddingTop: 20, gap: 16 },

  parkLabel:  { fontSize: 13, fontWeight: '700', color: T.primary },
  entryTitle: { fontSize: 22, fontWeight: '900', color: C.ink, letterSpacing: -0.5, lineHeight: 28 },

  sectionLabel: { fontSize: 13, fontWeight: '700', color: C.inkMute, letterSpacing: 0.8, textTransform: 'uppercase' },
  detailList: {
    backgroundColor: C.surface, borderRadius: 12,
    borderWidth: 0.5, borderColor: C.hairline,
    paddingHorizontal: 14,
  },
  detailRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    paddingVertical: 11,
    borderTopWidth: 0.5, borderTopColor: C.hairline,
  },
  detailKey: { fontSize: 13.5, fontWeight: '600', color: C.inkMute, width: 96 },
  detailVal: { flex: 1, fontSize: 13.5, color: C.ink, fontWeight: '500', lineHeight: 19 },

  highlightBox: {
    flexDirection: 'row', gap: 8, alignItems: 'flex-start',
    backgroundColor: C.surface, borderRadius: 12,
    borderLeftWidth: 3, borderLeftColor: T.accent,
    padding: 12, paddingLeft: 10,
  },
  highlightText: { flex: 1, fontSize: 14.5, fontStyle: 'italic', color: C.inkSoft, lineHeight: 22 },
  notesText: { fontSize: 14.5, color: C.inkSoft, lineHeight: 22 },

  editEntryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    paddingVertical: 13, borderRadius: 12,
    borderWidth: 1, borderColor: C.hairline,
    backgroundColor: C.surface,
  },
  editEntryBtnText: { fontSize: 14, fontWeight: '600' },

  // Edit form
  fieldLabel: { fontSize: 13, fontWeight: '700', color: C.inkMute, letterSpacing: 0.8, textTransform: 'uppercase' },
  editField: {
    backgroundColor: C.surface, borderRadius: 12,
    borderWidth: 0.5, borderColor: C.hairline,
    overflow: 'hidden',
  },
  editInput: {
    backgroundColor: C.surface, borderRadius: 12,
    borderWidth: 0.5, borderColor: C.hairline,
    paddingHorizontal: 14, paddingVertical: 13,
    fontSize: 15, color: C.ink,
  },
  editTextarea: { minHeight: 100, paddingTop: 12 },

  dateBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: C.surface, borderRadius: 12,
    borderWidth: 0.5, borderColor: C.hairline,
    paddingHorizontal: 14, paddingVertical: 13,
  },
  dateBtnText: { flex: 1, fontSize: 15, color: C.ink },

  scalePill: {
    paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  scalePillOn:     { backgroundColor: T.primary, borderColor: T.primary },
  scalePillText:   { fontSize: 13, fontWeight: '600', color: C.inkSoft },
  scalePillTextOn: { color: C.onPrimary },

  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  chipOn:     { backgroundColor: T.primary, borderColor: T.primary },
  chipText:   { fontSize: 13, fontWeight: '500', color: C.inkSoft },
  chipTextOn: { color: C.onPrimary },

  // Photo strip
  stripThumb: { width: 80, height: 80, borderRadius: 8, overflow: 'hidden' },
  stripCoverBtn: {
    position: 'absolute', top: 4, left: 4,
    width: 22, height: 22, borderRadius: 11, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  stripRemoveBtn: {
    position: 'absolute', top: 4, right: 4,
    width: 22, height: 22, borderRadius: 11, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  stripAdd: {
    width: 80, height: 80, borderRadius: 8, borderWidth: 1.5, borderStyle: 'dashed',
    borderColor: T.primary, alignItems: 'center', justifyContent: 'center',
  },

  deleteBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    paddingVertical: 13, borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(192,57,43,0.25)',
    backgroundColor: 'rgba(192,57,43,0.06)',
  },
  deleteBtnText: { fontSize: 14, fontWeight: '600', color: DANGER },

  ctaBtn: {
    backgroundColor: T.primary, borderRadius: 14,
    paddingVertical: 16, alignItems: 'center',
  },
  ctaBtnText: { fontSize: 16, fontWeight: '700', color: C.onPrimary, letterSpacing: -0.1 },
});
