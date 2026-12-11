import {
  ActivityIndicator, Alert, Dimensions, Share, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { captureRef } from 'react-native-view-shot';
import * as MediaLibrary from 'expo-media-library';
import * as Sentry from '@sentry/react-native';
import {
  EXPORT_H, EXPORT_W, PassportExportCard, type ExportVariant,
  type ExportStamp, type PassportExportData,
} from '@/components/PassportExportCard';
import { buildMrzLines, passportNo } from '@/lib/passport';
import { showToast } from '@/lib/toast';
import { PASSPORT_CARD_RADIUS, PASSPORT_COVER, PASSPORT_INK } from '@/components/PassportFace';
import { GlassScrubTabs } from '@/components/GlassScrubTabs';
import { GlassButton } from '@/components/GlassButton';
import type { CustomStampGlyph } from '@parkquest/types';

// Pre-share screen (Flighty-style): a live preview of the exportable
// passport image in the middle, an aspect toggle top-right, and share
// destinations along the bottom. Presented as a modal over whatever opened
// it (profile page's passport card or the passport screen itself).

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
// The passport's own colors (v3 redesign): a darker olive than the card's
// cover, so the card stands out, and the card's cream type.
const SCREEN_BG = '#1E2A1F';
const INK = PASSPORT_INK.cream;
const INK_SOFT = PASSPORT_INK.soft;

interface Park {
  park_code: string;
  name: string;
  states: string;
  stamp_glyph: CustomStampGlyph | null;
  is_national_park: boolean;
}

interface Visit {
  park_code: string;
  is_bucket_list: boolean;
  visited_date: string | null;
}

const FILENAME = 'parkquest-passport.png';

// Own SafeAreaProvider: the app-root provider reports the WINDOW's insets,
// but this screen is a pageSheet modal that already sits below the status
// bar — so paddingTop: insets.top (59pt) was a dead band of cover green
// across the top of the sheet. A provider mounted here measures the
// sheet's own view (top 0 on iPhone, the real bottom inset), so the
// padding is only ever what the presentation actually needs.
export default function PassportShareScreen() {
  return (
    <SafeAreaProvider>
      <PassportShareInner />
    </SafeAreaProvider>
  );
}

function PassportShareInner() {
  const { getToken, userId } = useAuth();
  const { user } = useUser();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [data, setData] = useState<PassportExportData | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  // Post (4:5) or Story (9:16); both were built, only Post could be picked.
  const [variant, setVariant] = useState<ExportVariant>('square');
  const cardRef = useRef<View>(null);
  // Measured instead of guessed — a flat fudge-factor left a big gap of dead
  // green above/below the card on tall screens (previewZone centers its
  // content, so any slack it doesn't need becomes visible padding).
  // Real top-bar/destination-row heights let the card grow to fill it.
  const [topBarH, setTopBarH] = useState(0);
  const [destRowH, setDestRowH] = useState(0);
  // The sheet's own height, not the window's — a pageSheet is shorter than
  // the window by the status bar plus its top gap.
  const [screenH, setScreenH] = useState(0);

  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const tok = await getTokenRef.current();
      if (!tok) return;
      const auth = { headers: { Authorization: `Bearer ${tok}` } };
      const [profile, visits, parks, badgesRes] = await Promise.all([
        fetch(`${BASE}/api/profile`, auth).then(r => r.ok ? r.json() : null),
        fetch(`${BASE}/api/visits`,  auth).then(r => r.ok ? r.json() : []) as Promise<Visit[]>,
        fetch(`${BASE}/api/parks`,   auth).then(r => r.ok ? r.json() : []) as Promise<Park[]>,
        fetch(`${BASE}/api/badges`,  auth).then(r => r.ok ? r.json() : { badges: [] }),
      ]);

      const visitedMap = new Map<string, string>();
      (visits ?? []).forEach(v => {
        if (!v.is_bucket_list && v.visited_date) visitedMap.set(v.park_code, v.visited_date);
      });

      // Share card mirrors the passport screen: National Parks only (the
      // curated 64), not every park area the app tracks.
      const nationalParks = (parks ?? []).filter(p => p.is_national_park);
      // AREAS stat below is the one exception — it covers every designation
      // the app tracks, not just the curated 64 (mirrors passport.tsx's own
      // AREAS tile, sourced from parkScopes.all there).
      const areasVisited = (parks ?? []).filter(p => visitedMap.has(p.park_code)).length;
      const areasTotal = (parks ?? []).length;

      const visitedStamps: ExportStamp[] = [];
      nationalParks.forEach((p, idx) => {
        const date = visitedMap.get(p.park_code);
        if (date) {
          visitedStamps.push({
            park_code: p.park_code, name: p.name, states: p.states,
            colorIdx: idx, stamp_glyph: p.stamp_glyph, visited_date: date,
          });
        }
      });
      visitedStamps.sort((a, b) => (a.visited_date ?? '').localeCompare(b.visited_date ?? ''));

      const allBadges = badgesRes?.badges ?? badgesRes ?? [];
      const name = profile?.display_name ?? profile?.username ?? 'Explorer';
      const username = profile?.username ?? user?.username ?? '';
      const visitedCount = visitedStamps.length;
      const [mrzLine1, mrzLine2] = buildMrzLines({
        name, username, userId: userId ?? null,
        createdAt: user?.createdAt ?? null, visitedCount,
      });

      setData({
        name,
        username,
        avatarUrl: profile?.avatar_url || user?.imageUrl || null,
        joinDate: user?.createdAt
          ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
          : null,
        visitedCount,
        totalParks: nationalParks.length,
        areasVisited,
        areasTotal,
        badgeCount: allBadges.filter((b: { earned: boolean }) => b.earned).length,
        totalBadges: allBadges.length,
        passportNo: passportNo(username || 'explorer'),
        mrzLine1,
        mrzLine2,
        firstStamp: visitedStamps[0] ?? null,
        latestStamp: visitedStamps.length > 1 ? visitedStamps[visitedStamps.length - 1] : null,
      });
    } catch (e) {
      console.error('Passport share load:', e);
      setFailed(true);
    }
  }, [userId, user]);

  useEffect(() => { load(); }, [load]);

  // Fit the fixed-size export card into the space between header and
  // destination row — scaled visually, captured at full design size.
  // Waits for the real top-bar/destination-row heights (see topBarH/destRowH
  // above) rather than a guessed constant, so the card fills the space
  // actually available instead of floating in a sea of dead cover green.
  const winH = Dimensions.get('window').height;
  const scale = useMemo(() => {
    const availW = Dimensions.get('window').width - 32;
    // destRowH already bakes in its own paddingBottom: insets.bottom + 18 (it's
    // measured via onLayout, which includes padding) — don't subtract
    // insets.bottom a second time here, only insets.top (consumed by the
    // screen's own paddingTop, outside topBarH). screenH is measured with
    // that paddingTop included.
    const availH = (screenH || winH) - insets.top - topBarH - destRowH - 24;
    return Math.min(availW / EXPORT_W, availH / EXPORT_H[variant], 1);
  }, [screenH, winH, insets.top, topBarH, destRowH, variant]);

  const capture = useCallback(async (): Promise<string | null> => {
    try {
      return await captureRef(cardRef, { format: 'png', quality: 1, fileName: FILENAME });
    } catch (e) {
      console.error('Passport capture:', e);
      Alert.alert('Export failed', 'Could not render the passport image. Please try again.');
      return null;
    }
  }, []);

  const withBusy = useCallback(async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  }, [busy]);

  const saveToPhotos = () => withBusy(async () => {
    const uri = await capture();
    if (!uri) return;
    const perm = await MediaLibrary.requestPermissionsAsync(true);
    if (!perm.granted) {
      Alert.alert('Photos access needed', 'Allow ParkQuest to add to your photo library in Settings to save your passport.');
      return;
    }
    try {
      await MediaLibrary.saveToLibraryAsync(uri);
    } catch (e) {
      // Previously an unhandled rejection: the button just did nothing (build
      // 174 shipped without NSPhotoLibraryAddUsageDescription). Tell the user,
      // and keep reporting it now that it no longer reaches Sentry on its own.
      Sentry.captureException(e);
      Alert.alert("Couldn't save to Photos", 'Try again, or use More to save it another way.');
      return;
    }
    showToast('Saved to Photos');
  });

  const shareMore = () => withBusy(async () => {
    const uri = await capture();
    if (!uri) return;
    try {
      await Share.share({ url: uri });
    } catch {
      // user dismissed the share sheet
    }
  });


  return (
    <View
      style={[st.screen, { backgroundColor: SCREEN_BG, paddingTop: insets.top }]}
      onLayout={e => setScreenH(e.nativeEvent.layout.height)}
    >
      <StatusBar style="light" />

      {/* Top bar: close / title / (spacer). The v3 redesign's share screen
          (Dan, Dec 5: easier to use): one title, the preview, Post or Story,
          then Share and Save to Photos as two clear buttons. */}
      <View style={st.topBar} onLayout={e => setTopBarH(e.nativeEvent.layout.height)}>
        <GlassButton onPress={() => router.back()} hitSlop={8} style={st.roundBtn} onMedia fallbackColor="rgba(8,16,12,0.45)" accessibilityLabel="Close">
          <Ionicons name="close" size={22} color={INK} />
        </GlassButton>
        <Text style={st.title}>Share your passport</Text>
        {/* Spacer balances the X so the title stays centered */}
        <View style={{ width: 44 }} />
      </View>

      {/* Preview */}
      <View style={st.previewZone}>
        {data ? (
          // Two views (v3.1 §3.1.10): the outer one casts the shadow, the
          // inner one clips the card to its corners. On one view the clip
          // cut the shadow off.
          <View
            style={{
              width: EXPORT_W * scale,
              height: EXPORT_H[variant] * scale,
              borderRadius: PASSPORT_CARD_RADIUS * scale,
              backgroundColor: PASSPORT_COVER,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.4,
              shadowRadius: 20,
            }}
          >
            <View style={{ flex: 1, borderRadius: PASSPORT_CARD_RADIUS * scale, overflow: 'hidden' }}>
              {/* Captured at full design size; only the on-screen preview is scaled */}
              <View
                ref={cardRef}
                collapsable={false}
                style={{
                  position: 'absolute', top: 0, left: 0,
                  transform: [{ scale }],
                  transformOrigin: 'top left',
                }}
              >
                <PassportExportCard data={data} variant={variant} />
              </View>
            </View>
          </View>
        ) : failed ? (
          <View style={{ alignItems: 'center', gap: 12 }}>
            <Ionicons name="cloud-offline-outline" size={32} color={INK_SOFT} />
            <Text style={{ color: INK_SOFT, fontSize: 14, fontWeight: '600' }}>Failed to load</Text>
            <TouchableOpacity onPress={load} style={st.retryBtn}>
              <Text style={{ color: INK, fontWeight: '700', fontSize: 13 }}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ActivityIndicator color={INK_SOFT} />
        )}
      </View>

      {/* Format, then the two actions */}
      <View
        style={[st.actions, { paddingBottom: insets.bottom + 16 }]}
        onLayout={e => setDestRowH(e.nativeEvent.layout.height)}
      >
        <View style={st.formatWrap}>
          <GlassScrubTabs
            size="small"
            segments={[{ key: 'square', label: 'Post' }, { key: 'story', label: 'Story' }]}
            active={variant}
            onChange={setVariant}
          />
        </View>
        <TouchableOpacity
          onPress={shareMore}
          disabled={!data || busy}
          activeOpacity={0.85}
          style={[st.primaryBtn, (!data || busy) && { opacity: 0.5 }]}
          accessibilityLabel="Share"
        >
          {busy ? <ActivityIndicator color="#1B1A16" /> : (
            <>
              <Ionicons name="share-outline" size={19} color="#1B1A16" />
              <Text style={st.primaryText}>Share…</Text>
            </>
          )}
        </TouchableOpacity>
        <GlassButton
          onPress={saveToPhotos}
          disabled={!data || busy}
          style={[st.secondaryBtn, (!data || busy) && { opacity: 0.5 }]}
          onMedia
          fallbackColor="rgba(8,16,12,0.45)"
          accessibilityLabel="Save to Photos"
        >
          <Ionicons name="download-outline" size={19} color={INK} />
          <Text style={st.secondaryText}>Save to Photos</Text>
        </GlassButton>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  roundBtn: {
    // 44pt — the app-wide round icon button size (matches the park page /
    // profile header buttons); GlassIconBg supplies the fill.
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    color: INK,
    letterSpacing: -0.2,
  },
  previewZone: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(232,226,204,0.4)',
  },
  actions: { paddingHorizontal: 20, paddingTop: 12, gap: 10 },
  formatWrap: { width: 200, alignSelf: 'center', marginBottom: 4 },
  // The main action: a cream pill, the clearest thing on the olive screen.
  primaryBtn: {
    height: 52, borderRadius: 26, backgroundColor: '#FFFCF2',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  primaryText: { fontSize: 17, fontWeight: '800', color: '#1B1A16' },
  secondaryBtn: {
    height: 52, borderRadius: 26,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  secondaryText: { fontSize: 16, fontWeight: '700', color: INK },
});
