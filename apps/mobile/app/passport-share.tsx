import { stampSeed } from '@/components/ParkStamp';
import {
  ActivityIndicator, Alert, Share, StyleSheet, TouchableOpacity, View, useWindowDimensions,
} from 'react-native';
import { Text } from '@/components/Text';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { captureRef } from 'react-native-view-shot';
import * as MediaLibrary from 'expo-media-library';
import * as SMS from 'expo-sms';
import * as Haptics from 'expo-haptics';
import * as Sentry from '@sentry/react-native';
import type { ExportStamp, PassportExportData } from '@/components/PassportExportCard';
import {
  PassportShareCanvas, SHARE_BG_COLORS, shareSize, type ShareBackground, type ShareCard, type ShareSize,
} from '@/components/PassportShareCanvas';
import { NATIONAL_PARK_COUNT, parkCountName, type FavoritePark } from '@parkquest/types';
import { getFavorites } from '@/lib/favorites';
import type { ParkDot } from '@/components/SixtyFourExportCard';
import { buildMrzLines, passportNo } from '@/lib/passport';
import { showToast } from '@/lib/toast';
import { PASSPORT_INK } from '@/components/PassportFace';
import { GlassButton } from '@/components/GlassButton';
import { canShareToInstagramStory, shareToInstagramStory } from '@/modules/instagram-stories';

// Pre-share screen (v2.1 redesign; Dan, Dec 11, after Flighty's): the passport's
// own olive on top, with the live preview, the sizes (Story, Post, Sticker)
// and the backgrounds; then where it goes, on black along the bottom.
// Instagram shows only where Instagram is installed and the build has the
// native module (modules/instagram-stories); older builds just don't show it.
// Presented as a modal over whatever opened it.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
// The passport's own colors: a darker olive than the card's cover, so the
// card stands out, and the card's cream type.
const SCREEN_BG = '#1E2A1F';
const BOTTOM_BG = '#0A0D0B';
const INK = PASSPORT_INK.cream;
const INK_SOFT = PASSPORT_INK.soft;
// The ring's size; seven fit across a 375pt phone.
const OPTION = 46;

interface Park {
  park_code: string;
  name: string;
  states: string;
  is_national_park: boolean;
}

interface Visit {
  park_code: string;
  is_bucket_list: boolean;
  visited_date: string | null;
}

const FILENAMES: Record<ShareCard, string> = {
  passport: 'parkquest-passport.png',
  sixtyFour: 'parkquest-national-parks.png',
  favorites: 'parkquest-favorite-parks.png',
};

// What to share: the passport, or Explore's National Parks card (Dan, Dec 23).
// The second is named for the count of National Parks, as on Explore. Your top
// favorite parks join them once you've ranked any (2.2).
const CARDS: { key: ShareCard; label: (parks: number) => string }[] = [
  { key: 'passport', label: () => 'Passport' },
  { key: 'sixtyFour', label: parkCountName },
  { key: 'favorites', label: () => 'Favorites' },
];
// Meta's public identifier for ParkQuest. Instagram names the app on the
// story with it; it isn't a secret (the App Secret never goes in the app).
const META_APP_ID = '1885234859327047';
// What Instagram paints behind a sticker, top to bottom: the background's own
// colors, so a post or a card alone sits on the scene it was made on.
const IG_COLORS: Record<ShareBackground, [string, string]> = {
  cream: [SHARE_BG_COLORS.cream, SHARE_BG_COLORS.cream],
  forest: [SHARE_BG_COLORS.forest, SHARE_BG_COLORS.forest],
  dusk: ['#0E1B24', '#1A2A20'],
  none: [SCREEN_BG, BOTTOM_BG],
};

const SIZES: { key: ShareSize; label: string }[] = [
  { key: 'story', label: 'Story, 9 by 16' },
  { key: 'post', label: 'Post, 4 by 5' },
  { key: 'sticker', label: 'Sticker, the card alone' },
];
const BACKGROUNDS: { key: ShareBackground; label: string }[] = [
  { key: 'cream', label: 'Cream background' },
  { key: 'forest', label: 'Forest background' },
  { key: 'dusk', label: 'Night scene background' },
  { key: 'none', label: 'No background' },
];

// Own SafeAreaProvider: the app-root provider reports the WINDOW's insets,
// but this screen is a pageSheet modal that already sits below the status
// bar. A provider mounted here measures the sheet's own view (top 0 on
// iPhone, the real bottom inset).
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
  const [dots, setDots] = useState<ParkDot[]>([]);
  // Opened from your favorite parks, it starts on them.
  const { card: askedCard } = useLocalSearchParams<{ card?: string }>();
  const [favorites, setFavorites] = useState<FavoritePark[]>([]);
  const [pickedCard, setCard] = useState<ShareCard>(askedCard === 'favorites' ? 'favorites' : 'passport');
  const card = pickedCard === 'favorites' && !favorites.length ? 'passport' : pickedCard;
  const cards = favorites.length ? CARDS : CARDS.filter(c => c.key !== 'favorites');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [size, setSize] = useState<ShareSize>('story');
  const [background, setBackground] = useState<ShareBackground>('dusk');
  const [instagram, setInstagram] = useState(false);
  const canvasRef = useRef<View>(null);
  const { width: winW } = useWindowDimensions();

  useEffect(() => {
    canShareToInstagramStory().then(setInstagram, () => {});
  }, []);
  // The preview's own box, measured, so the canvas fills it.
  const [zone, setZone] = useState<{ w: number; h: number } | null>(null);

  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const tok = await getTokenRef.current();
      if (!tok) return;
      const auth = { headers: { Authorization: `Bearer ${tok}` } };
      const [profile, visits, parks, badgesRes, friends, ranked] = await Promise.all([
        fetch(`${BASE}/api/profile`, auth).then(r => r.ok ? r.json() : null),
        fetch(`${BASE}/api/visits`,  auth).then(r => r.ok ? r.json() : []) as Promise<Visit[]>,
        fetch(`${BASE}/api/parks`,   auth).then(r => r.ok ? r.json() : []) as Promise<Park[]>,
        fetch(`${BASE}/api/badges`,  auth).then(r => r.ok ? r.json() : { badges: [] }),
        userId
          ? fetch(`${BASE}/api/friends?userId=${userId}&type=friends`, auth).then(r => r.ok ? r.json() : null).catch(() => null)
          : null,
        getFavorites(tok).catch(() => []),
      ]);

      setFavorites(ranked);

      const visitedMap = new Map<string, string>();
      (visits ?? []).forEach(v => {
        if (!v.is_bucket_list && v.visited_date) visitedMap.set(v.park_code, v.visited_date);
      });

      // Share card mirrors the passport screen: its count is National
      // Parks only (the curated list), not every park area the app tracks.
      const nationalParks = (parks ?? []).filter(p => p.is_national_park);
      // AREAS stat below is the one exception — it covers every designation
      // the app tracks, not just the curated National Parks (mirrors passport.tsx's own
      // AREAS tile, sourced from parkScopes.all there).
      const areasVisited = (parks ?? []).filter(p => visitedMap.has(p.park_code)).length;
      const areasTotal = (parks ?? []).length;

      // The National Parks card's dots, in Explore's order (by name).
      const bucketSet = new Set((visits ?? []).filter(v => v.is_bucket_list).map(v => v.park_code));
      setDots(
        [...nationalParks]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(p => (visitedMap.has(p.park_code) ? 'visited' : bucketSet.has(p.park_code) ? 'bucket' : 'none')),
      );

      // The first and latest stamps are of any park, as on the passport.
      const visitedStamps: ExportStamp[] = [];
      (parks ?? []).forEach(p => {
        const date = visitedMap.get(p.park_code);
        if (date) {
          visitedStamps.push({
            park_code: p.park_code, name: p.name, states: p.states,
            colorIdx: stampSeed(p.park_code), visited_date: date,
          });
        }
      });
      visitedStamps.sort((a, b) => (a.visited_date ?? '').localeCompare(b.visited_date ?? ''));

      const allBadges = badgesRes?.badges ?? badgesRes ?? [];
      const name = profile?.display_name ?? profile?.username ?? 'Explorer';
      const username = profile?.username ?? user?.username ?? '';
      const visitedCount = nationalParks.filter(p => visitedMap.has(p.park_code)).length;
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
        friendCount: Array.isArray(friends) ? friends.length : null,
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

  // Fit the fixed-size canvas into the preview's box: scaled on screen,
  // captured at full design size.
  const { w: canvasW, h: canvasH } = shareSize(size, card);
  const fileName = FILENAMES[card];
  const scale = zone ? Math.min((zone.w - 40) / canvasW, (zone.h - 24) / canvasH, 1) : 0;

  const capture = useCallback(async (): Promise<string | null> => {
    try {
      return await captureRef(canvasRef, { format: 'png', quality: 1, fileName });
    } catch (e) {
      console.error('Passport capture:', e);
      Alert.alert('Export failed', 'Could not render the passport image. Please try again.');
      return null;
    }
  }, [fileName]);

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
      // Build 174 shipped without NSPhotoLibraryAddUsageDescription and the
      // button silently did nothing. Tell the user, and keep reporting it.
      Sentry.captureException(e);
      Alert.alert("Couldn't save to Photos", 'Try again, or use More to save it another way.');
      return;
    }
    showToast('Saved to Photos');
  });

  const sendMessage = () => withBusy(async () => {
    if (!(await SMS.isAvailableAsync())) {
      Alert.alert('Messages isn’t available', 'Use More to share it another way.');
      return;
    }
    const uri = await capture();
    if (!uri) return;
    try {
      await SMS.sendSMSAsync([], '', { attachments: { uri, mimeType: 'image/png', filename: fileName } });
    } catch (e) {
      Sentry.captureException(e);
    }
  });

  // Loaded when used, not at import: a build from before expo-clipboard
  // was added has no native module, and importing it there would crash
  // this screen instead of just this button.
  const copyImage = () => withBusy(async () => {
    let Clipboard: typeof import('expo-clipboard');
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      Clipboard = require('expo-clipboard');
    } catch {
      Alert.alert('Update ParkQuest to copy', 'This version can’t copy images yet. Use Save or More for now.');
      return;
    }
    try {
      const b64 = await captureRef(canvasRef, { format: 'png', quality: 1, result: 'base64' });
      await Clipboard.setImageAsync(b64);
      showToast('Copied');
    } catch (e) {
      Sentry.captureException(e);
      Alert.alert("Couldn't copy", 'Try again, or use Save or More.');
    }
  });

  // A story with a background fills Instagram's story as its background.
  // Anything else (a post, the card alone, no background) goes on as a
  // sticker people can move and size, over the background's own colors.
  const shareInstagram = () => withBusy(async () => {
    const uri = await capture();
    if (!uri) return;
    const asSticker = size !== 'story' || background === 'none';
    const [topColor, bottomColor] = IG_COLORS[size === 'sticker' ? 'none' : background];
    try {
      const opened = await shareToInstagramStory(META_APP_ID, uri, { asSticker, topColor, bottomColor });
      if (!opened) Alert.alert('Instagram isn’t available', 'Use More to share it another way.');
    } catch (e) {
      Sentry.captureException(e);
      Alert.alert("Couldn't open Instagram", 'Try again, or use Save or More.');
    }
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

  const pick = <T,>(set: (v: T) => void, v: T) => {
    Haptics.selectionAsync().catch(() => {});
    set(v);
  };
  const sticker = size === 'sticker';
  const ready = !!data && !busy;
  // Five destinations don't fit a 375pt phone at the usual gap, so the gap
  // between the 60pt tiles gives way first.
  const destCount = instagram ? 5 : 4;
  const destGap = Math.min(26, Math.max(10, (winW - 32 - destCount * 60) / (destCount - 1)));

  return (
    <View style={[st.screen, { backgroundColor: BOTTOM_BG }]} onAccessibilityEscape={() => router.back()}>
      <StatusBar style="light" />

      {/* The top: the passport's olive, with rounded bottom corners over the
          black destination row. */}
      <View style={[st.top, { paddingTop: insets.top }]}>
        <View style={st.topBar}>
          <GlassButton onPress={() => router.back()} hitSlop={8} style={st.roundBtn} onMedia fallbackColor="rgba(8,16,12,0.45)" accessibilityLabel="Close">
            <Ionicons name="close" size={22} color={INK} />
          </GlassButton>
          {/* What to share: a switch in place of the title. */}
          <View style={st.cardSwitch} accessibilityRole="tablist">
            {cards.map(o => (
              <TouchableOpacity
                key={o.key}
                onPress={() => pick(setCard, o.key)}
                activeOpacity={0.7}
                style={[st.cardOption, cards.length > 2 && st.cardOptionTight, card === o.key && st.cardOptionOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: card === o.key }}
              >
                <Text style={[st.cardOptionText, card === o.key && { color: INK }]}>{o.label(dots.length || NATIONAL_PARK_COUNT)}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {/* Balances the X so the title stays centered. Three choices need the room. */}
          <View style={{ width: cards.length > 2 ? 0 : 44 }} />
        </View>

        <View style={st.previewZone} onLayout={e => setZone({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {data && scale > 0 ? (
            <View
              style={[
                { width: canvasW * scale, height: canvasH * scale },
                // The canvas's own edge, faintly, so a clear or cream one
                // still reads as the image's bounds.
                !sticker && { borderRadius: 22, overflow: 'hidden', borderWidth: 0.5, borderColor: 'rgba(255,252,242,0.16)' },
              ]}
            >
              {/* Captured at full design size; only the preview is scaled */}
              <View
                ref={canvasRef}
                collapsable={false}
                style={{ position: 'absolute', top: 0, left: 0, transform: [{ scale }], transformOrigin: 'top left' }}
              >
                <PassportShareCanvas data={data} dots={dots} favorites={favorites} card={card} size={size} background={background} />
              </View>
            </View>
          ) : failed ? (
            <View style={{ alignItems: 'center', gap: 12 }}>
              <Ionicons name="cloud-offline-outline" size={32} color={INK_SOFT} />
              <Text style={{ color: INK_SOFT, fontSize: 14, fontWeight: '600' }}>Failed to load</Text>
              <TouchableOpacity accessibilityRole="button" onPress={load} style={st.retryBtn}>
                <Text style={{ color: INK, fontWeight: '700', fontSize: 13 }}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ActivityIndicator color={INK_SOFT} />
          )}
        </View>

        {/* Sizes, then backgrounds. A sticker is the card alone, so it has
            no background to pick. */}
        <View style={st.options}>
          {SIZES.map(o => (
            <Option key={o.key} selected={size === o.key} label={o.label} onPress={() => pick(setSize, o.key)}>
              <SizeIcon size={o.key} />
            </Option>
          ))}
          <View style={st.optionsSep} />
          {BACKGROUNDS.map(o => (
            <Option
              key={o.key}
              selected={!sticker && background === o.key}
              disabled={sticker}
              label={o.label}
              onPress={() => pick(setBackground, o.key)}
            >
              <Swatch background={o.key} />
            </Option>
          ))}
        </View>
      </View>

      {/* Where it goes */}
      <View style={[st.dests, { gap: destGap, paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        {/* "Story", as Instagram says it ("Add to story"): the button only
            ever opens Instagram's story composer (Dan, Dec 18). */}
        {instagram && (
          <Destination label="Story" a11yLabel="Instagram Story" onPress={shareInstagram} disabled={!ready}>
            <Ionicons name="logo-instagram" size={28} color={INK} />
          </Destination>
        )}
        <Destination label="Message" onPress={sendMessage} disabled={!ready} tint="#34C759">
          <Ionicons name="chatbubble" size={28} color="#FFFFFF" />
        </Destination>
        <Destination label="Copy" onPress={copyImage} disabled={!ready}>
          <Ionicons name="copy-outline" size={26} color={INK} />
        </Destination>
        <Destination label="Save" onPress={saveToPhotos} disabled={!ready}>
          <Ionicons name="download-outline" size={27} color={INK} />
        </Destination>
        <Destination label="More" onPress={shareMore} disabled={!ready}>
          <Ionicons name="share-outline" size={27} color={INK} />
        </Destination>
      </View>
      {busy && (
        <View pointerEvents="none" style={st.busy}>
          <ActivityIndicator color={INK} />
        </View>
      )}
    </View>
  );
}

/** A round option: a ring around it when picked. */
function Option({ selected, disabled, label, onPress, children }: {
  selected: boolean; disabled?: boolean; label: string; onPress: () => void; children: ReactNode;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      style={[st.optionRing, selected && st.optionRingOn, disabled && { opacity: 0.35 }]}
    >
      <View style={st.option}>
        {children}
        {/* The faint edge drawn over the fill, not under it: under a clipped
            fill, the cream swatch covered it unevenly at the corners. */}
        <View style={st.optionEdge} pointerEvents="none" />
      </View>
    </TouchableOpacity>
  );
}

/** The sizes as shapes: a tall phone screen, a shorter post, a sticker. */
function SizeIcon({ size }: { size: ShareSize }) {
  if (size === 'sticker') return <MaterialCommunityIcons name="sticker-outline" size={22} color={INK} />;
  const tall = size === 'story';
  return <View style={{ width: tall ? 13 : 15, height: tall ? 23 : 19, borderRadius: 4, borderWidth: 2, borderColor: INK }} />;
}

function Swatch({ background }: { background: ShareBackground }) {
  if (background === 'none') return <Ionicons name="ban-outline" size={26} color={INK} />;
  if (background === 'dusk') {
    // The night scene's own sky, top to bottom.
    return (
      <LinearGradient
        colors={['#0E1B24', '#1B3A3A', '#3E5A48', '#C9895A', '#1A2A20']}
        locations={[0, 0.35, 0.6, 0.78, 1]}
        style={st.swatchFill}
      />
    );
  }
  return <View style={[st.swatchFill, { backgroundColor: SHARE_BG_COLORS[background] }]} />;
}

function Destination({ label, a11yLabel, onPress, disabled, tint, children }: {
  label: string; a11yLabel?: string; onPress: () => void; disabled?: boolean; tint?: string; children: ReactNode;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel ?? label}
      style={[st.dest, disabled && { opacity: 0.5 }]}
    >
      <View style={[st.destTile, tint ? { backgroundColor: tint } : null]}>{children}</View>
      <Text style={st.destLabel} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    flex: 1, backgroundColor: SCREEN_BG,
    borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden',
  },
  // The X where the other sheets have theirs (22 down, 18 in, as on
  // Notifications). The card always sits 12 below this bar (the preview is
  // fitted to its height), so 22 above and 10 below puts the title halfway
  // between the top of the sheet and the top of the card (Dan, Dec 18).
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 18, paddingTop: 22, paddingBottom: 10,
  },
  // The app-wide round icon button size.
  roundBtn: {
    width: 44, height: 44, borderRadius: 22, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  cardSwitch: {
    flexDirection: 'row', padding: 3, borderRadius: 20,
    backgroundColor: 'rgba(255,252,242,0.08)',
  },
  cardOption: { paddingHorizontal: 14, minHeight: 34, paddingVertical: 4, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  cardOptionTight: { paddingHorizontal: 11 },
  cardOptionOn: { backgroundColor: 'rgba(255,252,242,0.16)' },
  cardOptionText: { fontSize: 14.5, fontWeight: '700', color: INK_SOFT, letterSpacing: -0.1 },
  previewZone: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  retryBtn: {
    paddingHorizontal: 18, paddingVertical: 8, borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(232,226,204,0.4)',
  },
  options: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3,
    paddingHorizontal: 12, paddingTop: 14, paddingBottom: 22,
    borderTopWidth: 0.5, borderTopColor: 'rgba(255,252,242,0.12)',
  },
  optionsSep: { width: 0.5, height: 34, backgroundColor: 'rgba(255,252,242,0.2)', marginHorizontal: 4 },
  // The ring sits 2pt outside the option, in the screen's own color, so a
  // picked swatch reads as circled, not as a bigger swatch.
  optionRing: {
    width: OPTION, height: OPTION, borderRadius: OPTION / 2,
    borderWidth: 2, borderColor: 'transparent',
    alignItems: 'center', justifyContent: 'center',
  },
  optionRingOn: { borderColor: 'rgba(255,252,242,0.55)' },
  option: {
    width: OPTION - 8, height: OPTION - 8, borderRadius: (OPTION - 8) / 2, overflow: 'hidden',
    backgroundColor: 'rgba(255,252,242,0.09)', alignItems: 'center', justifyContent: 'center',
  },
  // A faint edge, so the forest swatch still shows on the olive.
  optionEdge: {
    ...StyleSheet.absoluteFillObject, borderRadius: (OPTION - 8) / 2,
    borderWidth: 0.5, borderColor: 'rgba(255,252,242,0.18)',
  },
  // Round itself, so its shape doesn't depend on the option's clip.
  swatchFill: { ...StyleSheet.absoluteFillObject, borderRadius: (OPTION - 8) / 2 },
  dests: {
    flexDirection: 'row', justifyContent: 'center', gap: 26,
    paddingTop: 22, paddingHorizontal: 16,
  },
  dest: { alignItems: 'center', gap: 8 },
  destTile: {
    width: 60, height: 60, borderRadius: 16, backgroundColor: '#1D221E',
    alignItems: 'center', justifyContent: 'center',
  },
  // Wider than the tile with negative margins, so each destination is the
  // tile's width and the tiles space evenly; a long label spills into the gap.
  destLabel: { width: 80, marginHorizontal: -10, textAlign: 'center', fontSize: 14, fontWeight: '600', color: INK },
  busy: {
    ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
});
