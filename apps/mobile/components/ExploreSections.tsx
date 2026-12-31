import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutAnimation, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useCardScale, useLargeText } from '@/lib/responsive';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { buildTaste, parkMatch, type Collection, type InterestId } from '@parkquest/types';
import { GlassButton } from '@/components/GlassButton';
import { LineIcon, isLineIconName } from '@/components/LineIcon';
import { shortPark, type ExplorePark, type ExploreVisit } from '@/components/ExploreTop';
import { STATIC as C, useColors } from '@/lib/palette';
import { npsImage } from '@/lib/npsImage';
import { bucketInk, usePhotoInk } from '@/lib/photoInk';
import { rowActions } from '@/lib/a11y';
import { parkColor } from '@/lib/parkColors';
import { statesLabel } from '@/lib/stateNames';
import { showToast } from '@/lib/toast';
import { setBucketListed } from '@/lib/bucketList';
import { cachedCollections, loadCollections, nearYouCodes } from '@/lib/collections';
import {
  activeInterests, cachedInterests, interestLabels, interestList, loadInterests, onInterestsChange, saveInterests,
  type InterestsState,
} from '@/lib/interests';
import { parkHook, pickParks } from '@/lib/picks';
import { cachedParkTags, loadParkTags, useParkTags } from '@/lib/parkTags';

// Explore's middle (v2.1 redesign), between the top card and the park list:
// the one-time interests check-in, Picked for you, and the Collections row.

const H_PAD = 20;
const PICK_W = 272;
const PICK_PHOTO_H = 168;
const PICK_GAP = 12;
const TILE_W = 150;
const TILE_GAP = 10;
const ACCENT = '#C56B3D';
const CREAM = '#FFFBF1';

export interface ExploreSectionPark extends ExplorePark {
  description: string | null;
}

// ── Interests check-in ────────────────────────────────────────────────────────

// "Big hikes, Camping + 3 more": the first two interests, then how many others.
function basedOn(ids: InterestId[]) {
  const labels = interestLabels(ids);
  if (labels.length <= 2) return labels.join(' and ');
  return `${labels.slice(0, 2).join(', ')} + ${labels.length - 2} more`;
}

function CheckIn({ suggested, onLooksGood, onEdit, onClose, primary }: {
  suggested: InterestsState['suggested'];
  onLooksGood: () => void;
  onEdit: () => void;
  onClose: () => void;
  primary: string;
}) {
  return (
    <View style={styles.checkIn}>
      <View style={styles.checkInTop}>
        <View style={[styles.checkInIcon, { backgroundColor: `${primary}1F` }]}>
          <LineIcon name="sparkles" size={18} strokeWidth={1.9} color={primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.checkInTitle}>
            We picked <Text style={{ color: primary }}>{interestList(suggested)}</Text> from your journal.
          </Text>
          <Text style={styles.checkInSub}>These shape your suggestions. Look right?</Text>
        </View>
        <TouchableOpacity accessibilityRole="button" onPress={onClose} hitSlop={10} accessibilityLabel="Dismiss">
          <LineIcon name="x" size={20} color={C.inkMute} />
        </TouchableOpacity>
      </View>
      <View style={styles.checkInBtns}>
        <TouchableOpacity accessibilityRole="button" style={[styles.checkInBtn, { backgroundColor: primary }]} onPress={onLooksGood} activeOpacity={0.85}>
          <Text style={[styles.checkInBtnText, { color: CREAM }]}>Looks good</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" style={[styles.checkInBtn, styles.checkInEdit]} onPress={onEdit} activeOpacity={0.85}>
          <Text style={styles.checkInBtnText}>Edit</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── Picked for you ────────────────────────────────────────────────────────────

function PickCard({ park, why, season, match, bucketed, onOpen, onBucket }: {
  park: ExploreSectionPark;
  why: string[];
  season: { label: string; now: boolean } | null;
  /** How well it fits you, in percent, or null when there's nothing to say. */
  match: number | null;
  bucketed: boolean;
  onOpen: () => void;
  onBucket: () => void;
}) {
  const { primary } = useColors();
  const img = npsImage(park.image_url);
  const [ink] = usePhotoInk(img, { width: PICK_W, height: PICK_PHOTO_H }, [{ x: PICK_W - 32, y: 32 }]);
  return (
    <TouchableOpacity
      style={styles.pick}
      onPress={onOpen}
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel={[
        `${shortPark(park.name)}, ${statesLabel(park.states)}${bucketed ? ', on your bucket list' : ''}`,
        match != null ? `${match}% match` : null,
        parkHook(park.description),
        why.length ? why.join(', ') : null,
        season?.label,
      ].filter(Boolean).join('. ')}
      {...rowActions([{ name: 'bucket', label: bucketed ? 'Remove from bucket list' : 'Add to bucket list', run: onBucket }])}
    >
      <View style={[styles.pickPhoto, { backgroundColor: parkColor(park.park_code) }]}>
        {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.55)']}
          locations={[0.35, 1]}
          style={StyleSheet.absoluteFill}
        />
        {match != null && (
          <View style={styles.pickMatch}>
            <Text style={styles.pickMatchText} numberOfLines={1} maxFontSizeMultiplier={1.4}>{match}% match</Text>
          </View>
        )}
        <GlassButton
          style={styles.pickBucket}
          onPress={onBucket}
          hitSlop={6}
          accessibilityLabel={bucketed ? 'Remove from bucket list' : 'Add to bucket list'} onMedia>
          <LineIcon
            name="bookmark"
            size={18}
            strokeWidth={1.9}
            color={bucketed ? bucketInk(ink) : ink}
            fill={bucketed ? bucketInk(ink) : 'none'}
          />
        </GlassButton>
        <View style={styles.pickNameWrap}>
          <Text style={styles.pickState} numberOfLines={1}>
            {statesLabel(park.states, 30)}
          </Text>
          <Text style={styles.pickName} numberOfLines={2}>{shortPark(park.name)}</Text>
        </View>
      </View>
      <View style={styles.pickBody}>
        <Text style={styles.pickHook} numberOfLines={3}>{parkHook(park.description)}</Text>
        {(why.length > 0 || season) && (
          <View style={styles.pickChips}>
            {why.length > 0 && (
              <View style={[styles.chip, { backgroundColor: `${primary}1F` }]}>
                <Text style={[styles.chipText, { color: primary }]}>{why.join(' · ')}</Text>
              </View>
            )}
            {season && (
              <View style={[styles.chip, season.now ? styles.chipSeasonNow : styles.chipSeason]}>
                <Text style={[styles.chipText, { color: season.now ? ACCENT : C.inkSoft }]}>{season.label}</Text>
              </View>
            )}
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

// ── Collections ───────────────────────────────────────────────────────────────

function CollectionTile({ collection, codes, visited, onOpen, width }: {
  collection: Collection;
  /** null = Near you without your location. */
  codes: string[] | null;
  visited: Set<string>;
  onOpen: () => void;
  /** TILE_W, wider at larger text sizes. */
  width: number;
}) {
  const large = useLargeText();
  const total = codes?.length ?? 0;
  const stamped = codes ? codes.filter(c => visited.has(c)).length : 0;
  return (
    <TouchableOpacity accessibilityRole="button" onPress={onOpen} activeOpacity={0.88} accessibilityLabel={`${collection.name}, ${stamped} of ${total} stamped`}>
      <LinearGradient
        colors={[collection.color_start, collection.color_end]}
        start={{ x: 0.3, y: 0 }}
        end={{ x: 0.7, y: 1 }}
        style={[styles.tile, { width }]}
      >
        <View style={styles.tileTop}>
          <View style={{ opacity: 0.92 }}>
            {isLineIconName(collection.icon) && <LineIcon name={collection.icon} size={22} color={CREAM} />}
          </View>
          {codes && total > 0 && (
            <View style={styles.tileCount}><Text style={styles.tileCountText}>{stamped} of {total}</Text></View>
          )}
        </View>
        <View>
          <Text style={styles.tileName} numberOfLines={large ? 2 : 1}>{collection.name}</Text>
          <Text style={styles.tileSub} numberOfLines={large ? 2 : 1}>{collection.subtitle}</Text>
          <View style={styles.tileBar}>
            <View style={[styles.tileBarFill, { width: `${total ? (stamped / total) * 100 : 0}%` }]} />
          </View>
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

const TAGS_WAIT_MS = 4000;

// ── Sections ──────────────────────────────────────────────────────────────────

export function ExploreSections({ parks, visits, loaded, userLocation, primary, onVisitsChanged }: {
  parks: ExploreSectionPark[];
  visits: ExploreVisit[];
  /** False until your visits load: the picks depend on them. */
  loaded: boolean;
  userLocation: { lat: number; lng: number } | null;
  primary: string;
  /** Called after a bucket-list change, to reload your visits. */
  onVisitsChanged: () => void;
}) {
  const router = useRouter();
  const tileW = TILE_W * useCardScale();
  const { getToken, isSignedIn } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [interests, setInterests] = useState<InterestsState | null>(cachedInterests);
  const [interestsLoaded, setInterestsLoaded] = useState(() => cachedInterests() !== null);
  const [collections, setCollections] = useState<Collection[] | null>(cachedCollections);
  const [bucketOverrides, setBucketOverrides] = useState<Record<string, boolean>>({});
  const [now] = useState(() => new Date());

  useEffect(() => {
    let active = true;
    (async () => {
      const tok = await getTokenRef.current();
      const s = tok ? await loadInterests(tok) : null;
      if (active) { setInterests(s); setInterestsLoaded(true); }
    })();
    loadCollections().then(c => { if (active && c) setCollections(c); });
    const off = onInterestsChange(() => setInterests(cachedInterests()));
    return () => { active = false; off(); };
  }, []);

  // A fresh visits list already has the change in it.
  useEffect(() => { setBucketOverrides({}); }, [visits]);

  const visited = useMemo(
    () => new Set(visits.filter(v => !v.is_bucket_list && v.visited_date).map(v => v.park_code)),
    [visits],
  );
  const isBucketed = useCallback(
    (code: string) => bucketOverrides[code] ?? visits.some(v => v.park_code === code && v.is_bucket_list),
    [bucketOverrides, visits],
  );
  const bucket = useMemo(
    () => new Set(parks.map(p => p.park_code).filter(isBucketed)),
    [parks, isBucketed],
  );

  const active = activeInterests(interests);
  const activeKey = active.join();
  // NPS tags for the newer interests (Camping, Climbing…).
  const parkTags = useParkTags();
  // The sections wait for the tags too, so the picks don't show and then
  // change, but not for long on a weak signal.
  const [tagsSettled, setTagsSettled] = useState(() => cachedParkTags() !== null);
  useEffect(() => {
    const settle = () => setTagsSettled(true);
    const t = setTimeout(settle, TAGS_WAIT_MS);
    loadParkTags().then(settle);
    return () => clearTimeout(t);
  }, []);
  const taste = useMemo(
    () => (collections ? buildTaste({ collections, tags: parkTags, interests: active, trips: visits, now }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [collections, parkTags, activeKey, visits, now],
  );
  const picks = useMemo(
    () => (collections && taste && parks.length
      ? pickParks({ parks, collections, interests: active, visited, bucket, now, tags: parkTags ?? undefined, taste })
      : []),
    // `active` is rebuilt every render; its contents are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [collections, parks, activeKey, visited, bucket, now, parkTags, taste],
  );

  const showCheckIn = !!interests && interests.saved === null
    && !interests.checkInDismissed && interests.suggested.length > 0;

  const answerCheckIn = async (looksGood: boolean) => {
    if (!interests) return;
    const tok = await getTokenRef.current();
    if (!tok) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const ok = await saveInterests(tok, {
      ...(looksGood && { interests: interests.suggested }),
      check_in_dismissed: true,
    });
    if (!ok) showToast('Could not save your interests', 'error');
    else if (looksGood) showToast('Interests saved');
  };

  const openInterests = (fromCheckIn = false) =>
    router.push({ pathname: '/interests', params: fromCheckIn ? { from: 'checkin' } : {} } as never);

  const openPark = (p: ExplorePark) => router.push({
    pathname: '/park/[id]',
    params: { id: p.park_code, name: p.name, states: p.states, imageUrl: p.image_url ?? '' },
  } as never);

  const toggleBucket = async (p: ExplorePark) => {
    const tok = await getTokenRef.current();
    if (!tok) return;
    const next = !isBucketed(p.park_code);
    setBucketOverrides(o => ({ ...o, [p.park_code]: next }));
    if (await setBucketListed(tok, p.park_code, next)) {
      showToast(next ? `${shortPark(p.name)} added to your bucket list` : 'Removed from your bucket list');
      onVisitsChanged();
    } else {
      setBucketOverrides(o => ({ ...o, [p.park_code]: !next }));
      showToast('Could not update your bucket list', 'error');
    }
  };

  const nearYou = useMemo(
    () => (userLocation ? nearYouCodes(parks, userLocation) : null),
    [parks, userLocation],
  );

  const ready = !!collections && parks.length > 0 && interestsLoaded && loaded && tagsSettled;
  if (!ready) return null;

  return (
    <View style={styles.wrap}>
      {showCheckIn && interests && (
        <CheckIn
          suggested={interests.suggested}
          onLooksGood={() => answerCheckIn(true)}
          onClose={() => answerCheckIn(false)}
          onEdit={() => openInterests(true)}
          primary={primary}
        />
      )}

      {picks.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Picked for you</Text>
            {isSignedIn && (
              // Two interests at most, then a count (Dan, Dec 5: with many
              // picked the line ran off the screen and took Edit with it).
              // Edit sits outside the line, so it's never the part cut off.
              <View style={styles.basedOnRow}>
                <Text style={[styles.basedOn, styles.basedOnText]} numberOfLines={1}>
                  {active.length ? `Based on ${basedOn(active)}` : taste?.hasTrips ? 'Based on your trips' : 'Tailor these to you'}
                </Text>
                <Text style={styles.basedOn}> · </Text>
                <Text style={[styles.basedOn, styles.link]} onPress={() => openInterests()} suppressHighlighting>
                  {active.length ? 'Edit' : 'Pick interests'}
                </Text>
              </View>
            )}
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={PICK_W + PICK_GAP}
            decelerationRate="fast"
            contentContainerStyle={styles.rail}
          >
            {picks.map(p => (
              <PickCard
                key={p.park.park_code}
                park={p.park}
                why={p.why}
                season={p.season}
                match={parkMatch(taste?.fit(p.park.park_code) ?? null)?.pct ?? null}
                bucketed={isBucketed(p.park.park_code)}
                onOpen={() => openPark(p.park)}
                onBucket={() => toggleBucket(p.park)}
              />
            ))}
          </ScrollView>
        </View>
      )}

      {collections && collections.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Collections</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={tileW + TILE_GAP}
            decelerationRate="fast"
            contentContainerStyle={[styles.rail, { gap: TILE_GAP }]}
          >
            {collections.map(c => (
              <CollectionTile
                key={c.slug}
                width={tileW}
                collection={c}
                codes={c.kind === 'near_you' ? nearYou : c.park_codes}
                visited={visited}
                onOpen={() => router.push({ pathname: '/parks/collection/[slug]', params: { slug: c.slug } } as never)}
              />
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 22, gap: 26 },
  section: { gap: 10 },
  sectionHead: { paddingHorizontal: H_PAD, gap: 1 },
  sectionTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5, color: C.ink },
  basedOnRow: { flexDirection: 'row', alignItems: 'baseline' },
  basedOn: { fontSize: 13, color: C.inkMute },
  basedOnText: { flexShrink: 1 },
  link: { fontWeight: '700', color: C.ink },
  rail: { paddingHorizontal: H_PAD, gap: PICK_GAP, paddingBottom: 2 },

  checkIn: {
    marginHorizontal: H_PAD, marginBottom: -4,
    borderRadius: 20, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    paddingVertical: 14, paddingHorizontal: 16, gap: 12,
  },
  checkInTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  checkInIcon: {
    width: 36, height: 36, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
  },
  checkInTitle: { fontSize: 15, fontWeight: '700', lineHeight: 20, color: C.ink },
  checkInSub: { fontSize: 13, lineHeight: 18, color: C.inkMute, marginTop: 2 },
  checkInBtns: { flexDirection: 'row', gap: 8 },
  checkInBtn: { flex: 1, minHeight: 40, paddingVertical: 4, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  checkInEdit: { backgroundColor: C.surfaceAlt },
  checkInBtnText: { fontSize: 14, fontWeight: '700', color: C.ink },

  pick: {
    width: PICK_W, borderRadius: 24, overflow: 'hidden',
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  pickPhoto: { height: PICK_PHOTO_H },
  pickMatch: {
    position: 'absolute', top: 12, left: 12, paddingVertical: 5, paddingHorizontal: 11,
    borderRadius: 999, backgroundColor: 'rgba(255,251,241,0.94)',
  },
  pickMatchText: { fontSize: 13, fontWeight: '800', color: '#1B1A16' },
  pickBucket: {
    position: 'absolute', top: 10, right: 10,
    width: 36, height: 36, borderRadius: 18, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  pickNameWrap: { position: 'absolute', left: 14, right: 14, bottom: 12 },
  pickState: { fontSize: 12.5, fontWeight: '700', color: CREAM, opacity: 0.85 },
  pickName: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, lineHeight: 25, color: CREAM },
  pickBody: { paddingTop: 12, paddingHorizontal: 14, paddingBottom: 14, gap: 8 },
  pickHook: { fontSize: 14, lineHeight: 19, color: C.inkSoft, minHeight: 57 },
  pickChips: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  chip: { paddingVertical: 3, paddingHorizontal: 8, borderRadius: 7 },
  chipSeasonNow: { backgroundColor: 'rgba(217,115,63,0.16)' },
  chipSeason: { backgroundColor: C.surfaceAlt },
  chipText: { fontSize: 11, fontWeight: '700' },

  // As tall as its text needs, and as tall as the row's tallest.
  tile: {
    width: TILE_W, minHeight: 136, flexGrow: 1, borderRadius: 20, padding: 13,
    justifyContent: 'space-between',
  },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  tileCount: { paddingVertical: 3, paddingHorizontal: 7, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.25)' },
  tileCountText: { fontSize: 11, fontWeight: '800', color: CREAM },
  tileName: { fontSize: 16, fontWeight: '800', letterSpacing: -0.3, lineHeight: 19, color: CREAM },
  tileSub: { fontSize: 12, color: CREAM, opacity: 0.78, marginTop: 2 },
  tileBar: { height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden', marginTop: 8 },
  tileBarFill: { height: '100%', backgroundColor: '#F6DDA8' },
});
