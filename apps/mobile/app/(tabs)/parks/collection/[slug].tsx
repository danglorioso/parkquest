import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Share, StyleSheet, TouchableOpacity, View, useColorScheme, useWindowDimensions,
  type ColorValue,
} from 'react-native';
import { Text } from '@/components/Text';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import * as Location from 'expo-location';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  WINTER_COLLECTION, collectionUrl, type Collection, type CollectionPark,
} from '@parkquest/types';
import { GlassButton } from '@/components/GlassButton';
import { LineIcon, isLineIconName } from '@/components/LineIcon';
import { TopFade } from '@/components/TopFade';
import { shortPark } from '@/components/ExploreTop';
import { STATIC as C, dyn, useColors } from '@/lib/palette';
import { npsImage } from '@/lib/npsImage';
import { usePhotoInk } from '@/lib/photoInk';
import { parkColor } from '@/lib/parkColors';
import { statesLabel } from '@/lib/stateNames';
import { rowActions } from '@/lib/a11y';
import { showToast } from '@/lib/toast';
import { setBucketListed } from '@/lib/bucketList';
import { getParks } from '@/lib/api';
import { loadOfflineParks } from '@/lib/offlineParks';
import { cachedCollections, loadCollection, loadCollections, nearYouCodes } from '@/lib/collections';
import { ensureLocationPermission } from '@/lib/locationPrimer';
import { useTabBarSpace } from '@/lib/tabBar';

// A collection's page (v2.1 redesign), styled like an App Store featured story:
// a full-width banner under the status bar, the name and description, your
// progress, All · To go · Stamped, and the parks. "Near you" works its parks
// out from your location. It opens in the Explore tab's stack, so the iPad
// sidebar and the iPhone tab bar stay, as on a journal entry (Dan, Dec 12).

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const BANNER_H = 300;
const GOLD = '#E0A44A';
const WINTER_MONTHS = new Set([10, 11, 0, 1]);

type Filter = 'all' | 'togo' | 'done';
interface Visit { park_code: string; is_bucket_list: boolean; visited_date: string | null }

// Until the collection has its own banner art: ridgelines and a low sun in
// the collection's colors.
function PlaceholderBanner({ from, to }: { from: string; to: string }) {
  return (
    <LinearGradient colors={[from, to]} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice">
        <Circle cx={292} cy={118} r={28} fill="#F6DDA8" opacity={0.5} />
        <Path d="M0 196 62 150l46 26 58-58 62 50 56-38 64 40 52-24V300H0Z" fill="#000" opacity={0.16} />
        <Path d="M0 236 70 196l58 26 74-50 68 44 58-30 72 30V300H0Z" fill="#000" opacity={0.24} />
      </Svg>
    </LinearGradient>
  );
}

// Light or dark to suit the banner (`over`), ink once the page's top fade is behind the buttons.
function TwoTone({ fade, over, render }: { fade: Animated.AnimatedInterpolation<number>; over: string; render: (color: ColorValue) => React.ReactNode }) {
  return (
    <View>
      <Animated.View style={{ opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
        {render(over)}
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>{render(C.ink)}</Animated.View>
    </View>
  );
}

export default function CollectionScreen() {
  const router = useRouter();
  const { primary } = useColors();
  const isDark = useColorScheme() === 'dark';
  const bg = isDark ? '#171511' : '#F2EBDB';
  const insets = useSafeAreaInsets();
  const topInset = insets.top || initialWindowMetrics?.insets.top || 0;
  const tabBarSpace = useTabBarSpace();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { getToken, isSignedIn } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [collection, setCollection] = useState<Collection | null>(
    () => cachedCollections()?.find(c => c.slug === slug) ?? null,
  );
  // The buttons over the banner: 42pt, 16 from each side, under its light fade.
  const { width: winW } = useWindowDimensions();
  const [backInk, shareInk] = usePhotoInk(
    collection?.banner_image, { width: winW, height: BANNER_H, dim: 0.1 },
    [38, winW - 38].map(x => ({ x, y: topInset + 26 })),
  );
  const [parks, setParks] = useState<CollectionPark[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [winter, setWinter] = useState<Set<string>>(new Set());
  const [visits, setVisits] = useState<Visit[]>([]);
  const [bucketOverrides, setBucketOverrides] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<Filter>('all');
  // Near you: 'ask' = no location yet; 'denied' = turned off in Settings.
  const [locationState, setLocationState] = useState<'ok' | 'ask' | 'denied' | 'loading'>('loading');
  const scrollY = useRef(new Animated.Value(0)).current;

  const nearYou = collection?.kind === 'near_you';

  const loadNearYou = useCallback(async () => {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== 'granted') {
      setLocationState(perm.canAskAgain ? 'ask' : 'denied');
      return;
    }
    setLocationState('loading');
    try {
      const pos = await Location.getLastKnownPositionAsync()
        ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const all = (await loadOfflineParks())?.parks ?? await getParks(null);
      const codes = nearYouCodes(all, { lat: pos.coords.latitude, lng: pos.coords.longitude });
      setParks(codes.map(code => all.find(p => p.park_code === code)!).map(p => ({
        park_code: p.park_code, name: p.name, states: p.states,
        designation: p.designation ?? null, image_url: p.image_url,
      })));
      setLocationState('ok');
    } catch {
      setLocationState('ask');
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const all = await loadCollections();
      if (!active) return;
      const meta = all?.find(c => c.slug === slug) ?? null;
      setWinter(new Set(all?.find(c => c.slug === WINTER_COLLECTION)?.park_codes ?? []));
      if (meta?.kind === 'near_you') {
        setCollection(meta);
        loadNearYou();
        return;
      }
      const detail = await loadCollection(slug);
      if (!active) return;
      if (!detail) { setMissing(true); return; }
      setCollection(detail);
      setParks(detail.parks);
    })();
    return () => { active = false; };
  }, [slug, loadNearYou]);

  // Your visits, fresh each time you come back (a park page may have changed them).
  useFocusEffect(useCallback(() => {
    let active = true;
    (async () => {
      const tok = await getTokenRef.current();
      if (!tok) return;
      try {
        const res = await fetch(`${BASE}/api/visits`, { headers: { Authorization: `Bearer ${tok}` } });
        if (res.ok && active) { setVisits(await res.json()); setBucketOverrides({}); }
      } catch { /* keep what we have */ }
    })();
    return () => { active = false; };
  }, []));

  const visited = useMemo(
    () => new Set(visits.filter(v => !v.is_bucket_list && v.visited_date).map(v => v.park_code)),
    [visits],
  );
  const isBucketed = (code: string) =>
    bucketOverrides[code] ?? visits.some(v => v.park_code === code && v.is_bucket_list);

  const list = parks ?? [];
  const stamped = list.filter(p => visited.has(p.park_code)).length;
  const shown = list.filter(p =>
    filter === 'all' || (filter === 'done' ? visited.has(p.park_code) : !visited.has(p.park_code)));
  const winterNow = WINTER_MONTHS.has(new Date().getMonth());

  const toggleBucket = async (p: CollectionPark) => {
    const tok = await getTokenRef.current();
    if (!tok) return;
    const next = !isBucketed(p.park_code);
    setBucketOverrides(o => ({ ...o, [p.park_code]: next }));
    if (await setBucketListed(tok, p.park_code, next)) {
      showToast(next ? `${shortPark(p.name)} added to your bucket list` : 'Removed from your bucket list');
    } else {
      setBucketOverrides(o => ({ ...o, [p.park_code]: !next }));
      showToast('Could not update your bucket list', 'error');
    }
  };

  const openPark = (p: CollectionPark) => router.push({
    pathname: '/park/[id]',
    params: { id: p.park_code, name: p.name, states: p.states, imageUrl: p.image_url ?? '' },
  } as never);

  const share = () => {
    if (!collection) return;
    Share.share({ message: `${collection.name} on ParkQuest ${collectionUrl(collection.slug)}` }).catch(() => {});
  };

  // The location primer sheet first (or "Location is off" with Open Settings).
  const askLocation = async () => {
    if (await ensureLocationPermission()) loadNearYou();
  };

  const fadeIn = scrollY.interpolate({
    inputRange: [BANNER_H - topInset - 90, BANNER_H - topInset - 30],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const statusLine = (p: CollectionPark) => {
    if (visited.has(p.park_code)) return { text: 'Stamped', color: C.visited };
    if (isBucketed(p.park_code)) return { text: 'On your bucket list', color: GOLD };
    if (winter.has(p.park_code)) return { text: winterNow ? 'Good this time of year' : 'Best Nov–Feb', color: C.inkMute };
    return { text: p.designation ?? 'National Park', color: C.inkMute };
  };

  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: `All ${list.length}` },
    { key: 'togo', label: `To go ${list.length - stamped}` },
    { key: 'done', label: `Stamped ${stamped}` },
  ];

  return (
    <View style={styles.screen}>
      <Animated.ScrollView
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingBottom: tabBarSpace + 28 }}
      >
        <View style={styles.banner}>
          {collection?.banner_image ? (
            <Image source={{ uri: collection.banner_image }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : collection ? (
            <PlaceholderBanner from={collection.color_start} to={collection.color_end} />
          ) : null}
          <LinearGradient
            colors={['rgba(0,0,0,0.18)', 'rgba(0,0,0,0)', `${bg}00`, bg]}
            locations={[0, 0.35, 0.6, 1]}
            style={StyleSheet.absoluteFill}
          />
        </View>

        <View style={styles.body}>
          {collection && (
            <>
              <View style={styles.kicker}>
                <LinearGradient colors={[collection.color_start, collection.color_end]} style={styles.kickerIcon}>
                  {isLineIconName(collection.icon) && <LineIcon name={collection.icon} size={16} color="#FFFBF1" />}
                </LinearGradient>
                <Text style={styles.kickerText}>Collection</Text>
              </View>
              <Text style={styles.name}>{collection.name}</Text>
              <Text style={styles.desc}>{collection.description}</Text>
            </>
          )}

          {missing && <Text style={styles.empty}>This collection isn't available.</Text>}

          {nearYou && locationState !== 'ok' && locationState !== 'loading' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>See parks near you</Text>
              <Text style={styles.cardSub}>
                {locationState === 'denied'
                  ? 'Location is off for ParkQuest. Turn it on in Settings to see parks within a day\'s drive.'
                  : 'ParkQuest uses your location to find parks within a day\'s drive. It stays on your phone.'}
              </Text>
              <TouchableOpacity accessibilityRole="button" style={[styles.cardBtn, { backgroundColor: primary }]} onPress={askLocation} activeOpacity={0.85}>
                <Text style={styles.cardBtnText}>Use my location</Text>
              </TouchableOpacity>
            </View>
          )}

          {parks && isSignedIn && list.length > 0 && (
            <View style={styles.card}>
              <View style={styles.progressTop}>
                <Text style={styles.progressTitle}>{stamped} of {list.length} stamped</Text>
                {list.length - stamped > 0 && <Text style={styles.progressLeft}>{list.length - stamped} to go</Text>}
              </View>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${(stamped / list.length) * 100}%` }]} />
              </View>
            </View>
          )}

          {parks && list.length > 0 && (
            <View style={styles.pills}>
              {filters.map(f => {
                const on = filter === f.key;
                return (
                  <TouchableOpacity accessibilityRole="button"
                    key={f.key}
                    style={[styles.pill, on && { backgroundColor: primary, borderColor: primary }]}
                    onPress={() => setFilter(f.key)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.pillText, on && { color: '#FFFBF1' }]}>{f.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {!parks && !missing && (locationState === 'loading' || !nearYou) && (
            <ActivityIndicator style={{ marginTop: 30 }} color={C.inkMute} />
          )}

          <View>
            {shown.map(p => {
              const v = visited.has(p.park_code);
              const bk = !v && isBucketed(p.park_code);
              const status = statusLine(p);
              const img = npsImage(p.image_url);
              return (
                <TouchableOpacity
                  key={p.park_code}
                  style={styles.row}
                  onPress={() => openPark(p)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`${shortPark(p.name)}, ${statesLabel(p.states)}, ${status.text}`}
                  {...rowActions([isSignedIn && !v && {
                    name: 'bucket', label: bk ? 'Remove from bucket list' : 'Add to bucket list', run: () => toggleBucket(p),
                  }])}
                >
                  <View style={[styles.rowPhoto, { backgroundColor: parkColor(p.park_code) }]}>
                    {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.rowName} numberOfLines={1}>{shortPark(p.name)}</Text>
                    <Text style={styles.rowState} numberOfLines={1}>
                      {statesLabel(p.states, 36)}
                    </Text>
                    <Text style={[styles.rowStatus, { color: status.color }]} numberOfLines={1}>{status.text}</Text>
                  </View>
                  {isSignedIn && (
                    <TouchableOpacity accessibilityRole="button"
                      style={[styles.rowBtn, v ? styles.rowBtnDone : bk ? styles.rowBtnBucket : null]}
                      onPress={() => { if (!v) toggleBucket(p); }}
                      disabled={v}
                      hitSlop={6}
                      accessibilityLabel={v ? 'Stamped' : bk ? 'Remove from bucket list' : 'Add to bucket list'}
                    >
                      {v
                        ? <LineIcon name="check" size={15} strokeWidth={2.4} color={C.visited} />
                        : bk
                          ? <LineIcon name="bookmark" size={15} strokeWidth={2} color={GOLD} fill={GOLD} />
                          : <LineIcon name="plus" size={16} strokeWidth={2.2} color={C.ink} />}
                    </TouchableOpacity>
                  )}
                </TouchableOpacity>
              );
            })}
            {parks && list.length > 0 && shown.length === 0 && (
              <Text style={styles.empty}>{filter === 'done' ? 'None stamped yet.' : 'All stamped. Nice work.'}</Text>
            )}
          </View>
        </View>
      </Animated.ScrollView>

      {/* Once the banner's gone, the page gets the usual top fade. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fadeIn }]}>
        <TopFade tabBar={false} />
      </Animated.View>

      <View style={[styles.topBar, { top: topInset + 4 }]} pointerEvents="box-none">
        <GlassButton style={styles.glassBtn} onPress={() => router.back()} accessibilityLabel="Back" onMedia>
          <TwoTone fade={fadeIn} over={backInk} render={color => <LineIcon name="chevLeft" size={22} strokeWidth={2} color={color} />} />
        </GlassButton>
        {collection && (
          <GlassButton style={styles.glassBtn} onPress={share} accessibilityLabel="Share collection" onMedia>
            <TwoTone fade={fadeIn} over={shareInk} render={color => <LineIcon name="share" size={20} color={color} />} />
          </GlassButton>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  banner: { height: BANNER_H, overflow: 'hidden' },
  body: {
    marginTop: -34, paddingHorizontal: 20, gap: 10,
    width: '100%', maxWidth: 760, alignSelf: 'center',
  },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kickerIcon: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  kickerText: { fontSize: 13, fontWeight: '700', color: C.ink },
  name: { fontSize: 32, fontWeight: '800', letterSpacing: -1, lineHeight: 35, color: C.ink },
  desc: { fontSize: 16, lineHeight: 23, color: C.inkSoft },
  card: {
    marginTop: 6, borderRadius: 18, backgroundColor: C.surface,
    borderWidth: 0.5, borderColor: C.hairline,
    paddingVertical: 14, paddingHorizontal: 16, gap: 9,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: C.ink },
  cardSub: { fontSize: 14, lineHeight: 20, color: C.inkSoft },
  cardBtn: { marginTop: 4, minHeight: 44, paddingVertical: 6, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  cardBtnText: { fontSize: 15, fontWeight: '700', color: '#FFFBF1' },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  progressTitle: { fontSize: 16, fontWeight: '800', color: C.ink },
  progressLeft: { fontSize: 13, color: C.inkMute },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.surfaceAlt, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: C.visited },
  pills: { flexDirection: 'row', gap: 6, marginTop: 8 },
  pill: {
    paddingVertical: 7, paddingHorizontal: 14, borderRadius: 100,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  pillText: { fontSize: 13, fontWeight: '600', color: C.inkSoft },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10,
    borderBottomWidth: 0.5, borderBottomColor: C.hairline,
  },
  rowPhoto: { width: 64, height: 64, borderRadius: 15, overflow: 'hidden' },
  rowName: { fontSize: 16, fontWeight: '700', color: C.ink },
  rowState: { fontSize: 13, color: C.inkMute },
  rowStatus: { fontSize: 12, fontWeight: '700', marginTop: 2 },
  rowBtn: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: C.surfaceAlt,
  },
  rowBtnDone: { backgroundColor: dyn('rgba(47,122,74,0.12)', 'rgba(93,181,130,0.18)') },
  rowBtnBucket: { backgroundColor: 'rgba(224,164,74,0.16)' },
  empty: { paddingVertical: 30, textAlign: 'center', fontSize: 14, color: C.inkMute },
  topBar: {
    position: 'absolute', left: 16, right: 16, zIndex: 20,
    flexDirection: 'row', justifyContent: 'space-between',
  },
  glassBtn: {
    width: 42, height: 42, borderRadius: 21, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
});
