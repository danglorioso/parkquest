import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Image as RNImage, Pressable, ScrollView, StyleSheet, TouchableOpacity, View, useColorScheme, useWindowDimensions,
} from 'react-native';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import MaskedView from '@react-native-masked-view/masked-view';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { parkKind, stampInk, stampSpecks } from '@parkquest/types';
import { fullStampUri, ParkStamp, stampAngle, stampColor, stampSeed } from '@/components/ParkStamp';
import { useStampInks } from '@/lib/stampVersions';
import { GlassButton } from '@/components/GlassButton';
import type { JournalEntry } from '@/components/JournalEntryCard';
import { prefetchToDisk } from '@/lib/imagePrefetch';
import { STATIC as C, useColors } from '@/lib/palette';
import { fmtRange } from '@/lib/dates';
import { statesLabel } from '@/lib/stateNames';
import { npsImage } from '@/lib/npsImage';
import { parkColor } from '@/lib/parkColors';
import { starsLabel } from '@/lib/a11y';

// The v2.1 redesign's stamp lightbox: tapping one of your stamps opens this
// centered card over a blurred page instead of jumping to the park. The stamp
// presses in, then the park, "Visited N times", a card per visit (photo, date,
// stars, journal note, photo count), and Log another visit / View park page.
// Someone else's stamp (owner set): "{name} stamped this · Oct 2025", then
// "✓ You've been here too" or "+ Add to bucket list", and View park page.

export interface StampLightboxStamp {
  park_code: string;
  name: string;
  states: string;
}

type Visit = Pick<
  JournalEntry,
  'id' | 'visited_date' | 'end_date' | 'visited_date_precision' | 'rating' | 'notes' | 'highlight' | 'title' | 'photos' | 'cover_photo' | 'park_image_url' | 'park_code'
>;

const STAMP = 170;
// A stamp you haven't earned yet, in gray, on a light and a dark page.
const unearnedInk = (dark: boolean) => (dark ? '#8C877C' : '#9A958A');

/** Saves each park's popup stamp to disk ahead of a tap, as the popup will
 *  draw it (earned or not, light or dark), so it's there the moment it
 *  opens and the press plays on the stamp (the National Parks card, Dan, Dec 18). */
export function prefetchLightboxStamps(
  versions: Record<string, string>,
  parks: { code: string; earned: boolean }[],
  dark: boolean,
) {
  const uris = parks.flatMap(({ code, earned }) => {
    const version = versions[code];
    if (!version) return [];
    return [fullStampUri(code, version, {
      size: STAMP, dark, inkColor: earned ? undefined : unearnedInk(dark), blur: !earned,
    })];
  });
  // Not Image.prefetch itself: it downloads again every time (lib/imagePrefetch).
  if (uris.length) prefetchToDisk(uris).catch(() => {});
}
// Worn ink over a stamp you have: a mask of uneven pressure and bare flecks
// (apps/web/scripts/make-stamp-wear.mjs), so up close it reads as ink pressed
// into paper. Turned and flipped by the park's seed, so stamps don't all wear
// alike, and the same park always looks the same.
function WornInk({ seed, onReady, children }: { seed: number; onReady: () => void; children: ReactNode }) {
  return (
    <MaskedView
      style={{ width: STAMP, height: STAMP }}
      maskElement={
        <RNImage
          source={require('@/assets/stamp-wear.png')}
          style={{ width: STAMP, height: STAMP, transform: [{ rotate: `${(seed % 4) * 90}deg` }, { scaleX: seed % 8 < 4 ? 1 : -1 }] }}
          fadeDuration={0}
          onLoadEnd={onReady}
        />
      }
    >
      {children}
    </MaskedView>
  );
}

const GOLD_STARS = '#D4A93F';

function stars(rating: number) {
  return '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : '');
}

function photoCount(n: number) {
  if (n === 0) return 'No photos';
  return n === 1 ? '1 photo' : `${n} photos`;
}

function VisitCard({ visit, onPress }: { visit: Visit; onPress?: () => void }) {
  const cover = visit.cover_photo ?? visit.photos?.[0] ?? npsImage(visit.park_image_url) ?? null;
  const note = visit.notes?.trim() || visit.highlight?.trim() || visit.title?.trim() || null;
  const date = fmtRange(visit.visited_date, visit.end_date, visit.visited_date_precision);
  const label = [date, visit.rating ? starsLabel(visit.rating) : null, note, photoCount(visit.photos?.length ?? 0)]
    .filter(Boolean).join(', ');
  return (
    <TouchableOpacity
      style={styles.visit}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.75}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
    >
      <View style={[styles.visitPhoto, { backgroundColor: parkColor(visit.park_code) }]}>
        {cover && <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />}
      </View>
      <View style={styles.visitBody}>
        <View style={styles.visitTop}>
          <Text style={styles.visitDate} numberOfLines={1}>{fmtRange(visit.visited_date, visit.end_date, visit.visited_date_precision)}</Text>
          {visit.rating ? <Text style={styles.visitStars}>{stars(visit.rating)}</Text> : null}
        </View>
        {note && <Text style={styles.visitNote} numberOfLines={3}>{note}</Text>}
        <View style={styles.visitPhotos}>
          <Ionicons name="image-outline" size={12} color={C.inkMute} />
          <Text style={styles.visitPhotosText}>{photoCount(visit.photos?.length ?? 0)}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export interface StampOwner {
  /** First name, e.g. "Priya". */
  name: string;
  /** Their first visit, ISO. */
  stampedOn: string | null;
  youveBeen: boolean;
  bucketListed: boolean;
  onToggleBucket: () => void;
}

export function StampLightbox({
  stamp, visits = [], designation = parkKind(stamp.name), owner, unearned, onClose, onViewPark, onLogVisit, onOpenVisit,
}: {
  stamp: StampLightboxStamp;
  /** Your visits to this park, any order. Not used for someone else's stamp. */
  visits?: Visit[];
  designation?: string;
  /** Someone else's stamp. */
  owner?: StampOwner;
  /** Your stamp still to earn (Explore's National Parks card, Dan, Dec 5): shown as
      a gray blur, with Log a visit first. */
  unearned?: { bucketListed: boolean };
  onClose: () => void;
  onViewPark: () => void;
  onLogVisit?: () => void;
  onOpenVisit?: (visitId: number) => void;
}) {
  const T = useColors();
  const isDark = useColorScheme() === 'dark';
  const { width, height } = useWindowDimensions();
  const cardW = Math.min(width - 44, 440);

  const backdrop = useRef(new Animated.Value(0)).current;
  const card = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(0)).current;
  const ghost = useRef(new Animated.Value(0)).current;
  const squish = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const reduceMotion = useRef(false);
  const closing = useRef(false);
  const inks = useStampInks();
  const [taps, setTaps] = useState(0);
  // Reduce Motion, once known, and whether the stamp is on screen. The card
  // opens at once; the stamp presses in only once its image is in, or it
  // played on an empty space (Dan, Dec 18). A slow network gets 600ms.
  const [reduce, setReduce] = useState<boolean | null>(null);
  // The worn-ink mask counts too: the stamp can't be seen until it's in.
  const [stampReady, setStampReady] = useState(false);
  const loaded = useRef({ stamp: false, wear: !!unearned });
  const onLoaded = useCallback((part: 'stamp' | 'wear') => {
    loaded.current[part] = true;
    if (loaded.current.stamp && loaded.current.wear) setStampReady(true);
  }, []);
  const onStampReady = useCallback(() => onLoaded('stamp'), [onLoaded]);
  const onWearReady = useCallback(() => onLoaded('wear'), [onLoaded]);

  useEffect(() => {
    let cancelled = false;
    const fallback = setTimeout(() => setStampReady(true), 600);
    AccessibilityInfo.isReduceMotionEnabled().then(r => {
      if (cancelled) return;
      reduceMotion.current = r;
      setReduce(r);
      Animated.timing(backdrop, { toValue: 1, duration: 180, useNativeDriver: true }).start();
      Animated.timing(card, {
        toValue: 1, duration: 320, easing: Easing.bezier(0.2, 0.9, 0.3, 1.15), useNativeDriver: true,
      }).start();
    });
    return () => { cancelled = true; clearTimeout(fallback); };
  }, [backdrop, card]);

  // A stamp you haven't earned shakes side to side with a warning buzz, like
  // trying a locked door. Reduce Motion keeps the buzz.
  const shakeStamp = useCallback(() => {
    if (closing.current) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    if (reduceMotion.current) return;
    shake.setValue(0);
    Animated.sequence([-1, 0.85, -0.55, 0.25, 0].map(v =>
      Animated.timing(shake, { toValue: v, duration: 80, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    )).start();
  }, [shake]);

  useEffect(() => {
    if (reduce === null || !stampReady) return;
    // Opening one you don't have shakes it once, as the card settles (Dan,
    // Dec 18; a bit sooner, Dec 22). Tapping it shakes it again.
    const nudge = unearned ? setTimeout(shakeStamp, 200) : undefined;
    if (reduce) {
      press.setValue(1);
      return () => clearTimeout(nudge);
    }
    // A stamp you don't have yet isn't pressed: no slam, no thud. It sits
    // at rest, in gray, slowly fading in and out like a ghost (Dan, Dec 11).
    if (unearned) {
      press.setValue(1);
      const breathe = (to: number) =>
        Animated.timing(ghost, { toValue: to, duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
      const haunt = Animated.loop(Animated.sequence([breathe(1), breathe(0)]));
      haunt.start();
      return () => { haunt.stop(); clearTimeout(nudge); };
    }
    // The stamp lands at 60% of its press: a light thud there.
    Animated.timing(press, { toValue: 1, duration: 550, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    const thud = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), 260);
    return () => clearTimeout(thud);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce, stampReady, press, ghost, shakeStamp]);

  // Tapping the stamp (Dan, Dec 17): yours squishes like a rubber stamp
  // bouncing on its handle and splashes a few specks of its ink; one you
  // haven't earned only shakes, still a blur. Reduce Motion keeps the haptic.
  const onStampPress = () => {
    if (closing.current) return;
    if (unearned) { shakeStamp(); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (!reduceMotion.current) setTaps(n => n + 1);
  };
  // Runs after the render that gave the specks their new pattern.
  useEffect(() => {
    if (!taps) return;
    squish.setValue(0);
    burst.setValue(0);
    Animated.parallel([
      Animated.sequence([
        Animated.timing(squish, { toValue: 1, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(squish, { toValue: 0, friction: 3.2, tension: 220, useNativeDriver: true }),
      ]),
      Animated.timing(burst, { toValue: 1, duration: 640, easing: Easing.bezier(0.2, 0.7, 0.3, 1), useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) burst.setValue(0); });
  }, [taps, squish, burst]);
  const specks = stampSpecks(`${stamp.park_code}:${taps}`);
  const speckInk = inks[stamp.park_code]
    ? stampInk(inks[stamp.park_code], isDark ? 'dark' : 'light')
    : stampColor(stampSeed(stamp.park_code), isDark);
  const pokeStyle = {
    transform: [
      { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-7, 7] }) },
      { rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ['-2deg', '2deg'] }) },
      // The spring overshoots below 0, which stretches it the other way.
      { scaleX: squish.interpolate({ inputRange: [-1, 1], outputRange: [0.88, 1.12] }) },
      { scaleY: squish.interpolate({ inputRange: [-1, 1], outputRange: [1.12, 0.88] }) },
    ],
  };

  // Fades out, then hands off (closing, or closing and going somewhere).
  const leave = useCallback((then: () => void) => {
    if (closing.current) return;
    closing.current = true;
    Animated.parallel([
      Animated.timing(backdrop, { toValue: 0, duration: 150, useNativeDriver: true }),
      Animated.timing(card, { toValue: 0, duration: 150, useNativeDriver: true }),
    ]).start(() => then());
  }, [backdrop, card]);

  const sorted = [...visits].sort((a, b) => (a.visited_date ?? '').localeCompare(b.visited_date ?? ''));
  const summary = sorted.length > 1 ? `Visited ${sorted.length} times` : 'Visited once';
  const place = [
    statesLabel(stamp.states, 40),
    designation,
  ].filter(Boolean).join(' · ');

  // Plain Animated views carry only transforms and opacity; the dynamic
  // palette colors sit on inner plain views (they crash Animated styles).
  const cardStyle = {
    opacity: card,
    transform: [{ translateY: card.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
  };
  // Lands at the same tilt the stamp has in the passport grid, swinging in
  // from 10° past it.
  const angle = stampAngle(stampSeed(stamp.park_code));
  const stampStyle = unearned ? {
    opacity: ghost.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.8] }),
    transform: [
      { scale: ghost.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1.01] }) },
      { rotate: `${angle}deg` },
    ],
  } : {
    opacity: press.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
    transform: [
      { scale: press.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1.8, 0.94, 1] }) },
      { rotate: press.interpolate({ inputRange: [0, 0.6, 1], outputRange: [`${angle - 10}deg`, `${angle + 2}deg`, `${angle}deg`] }) },
    ],
  };

  const stampArt = (
    <ParkStamp
      parkCode={stamp.park_code}
      name={stamp.name}
      states={stamp.states}
      colorIdx={stampSeed(stamp.park_code)}
      size={STAMP}
      rotated={false}
      idSuffix="-lightbox"
      dark={isDark}
      inkColor={unearned ? unearnedInk(isDark) : undefined}
      // The art stays a blur until your first visit (Dan, Dec 17).
      blur={!!unearned}
      onReady={onStampReady}
    />
  );

  return (
    <Modal visible transparent animationType="none" onRequestClose={() => leave(onClose)} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: backdrop }]}>
        <BlurView intensity={30} tint={isDark ? 'dark' : 'default'} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,6,5,0.55)' }]} />
      </Animated.View>
      {/* The backdrop and the card's tap-catcher aren't VoiceOver elements,
          or the whole card would read as one; escape (two-finger Z) closes. */}
      <Pressable style={styles.center} onPress={() => leave(onClose)} accessible={false} onAccessibilityEscape={() => leave(onClose)}>
        <Animated.View style={[{ width: cardW }, cardStyle]}>
          <Pressable style={[styles.card, { maxHeight: height - 100 }]} onPress={() => {}} accessible={false}>
            <ScrollView
              style={{ flexShrink: 1 }}
              showsVerticalScrollIndicator={false}
              bounces={false}
              contentContainerStyle={styles.content}
            >
              <Pressable onPress={onStampPress} accessibilityRole="image" accessibilityLabel={unearned ? `${stamp.name} stamp, not earned yet` : `${stamp.name} stamp`}>
              {/* Behind the stamp (first child), so the ink spatters out from
                  under it. Always mounted and see-through at rest: a
                  native-driver animation doesn't attach to views mounted
                  mid-flight. */}
              <View pointerEvents="none" style={{ position: 'absolute', left: STAMP / 2, top: STAMP / 2 }}>
                {specks.map((p, i) => {
                  const d = p.size * STAMP;
                  const start = p.delay / 640;
                  return (
                    <Animated.View
                      key={i}
                      style={{
                        position: 'absolute', left: p.x * STAMP - d / 2, top: p.y * STAMP - d / 2,
                        width: d, height: d, borderRadius: d / 2, backgroundColor: speckInk,
                        opacity: burst.interpolate({ inputRange: [0, 0.001, 0.7, 1], outputRange: [0, 1, 0.85, 0] }),
                        transform: [
                          { translateX: burst.interpolate({ inputRange: [0, start, 1], outputRange: [0, 0, p.dx * STAMP] }) },
                          { translateY: burst.interpolate({ inputRange: [0, start, 1], outputRange: [0, 0, p.dy * STAMP] }) },
                          { scale: burst.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] }) },
                        ],
                      }}
                    />
                  );
                })}
              </View>
              <Animated.View style={[{ width: STAMP, height: STAMP }, stampStyle]}>
                <Animated.View style={[{ flex: 1 }, pokeStyle]}>
                {unearned ? stampArt : <WornInk seed={stampSeed(stamp.park_code)} onReady={onWearReady}>{stampArt}</WornInk>}
                </Animated.View>
              </Animated.View>
              </Pressable>
              <Text style={styles.name} onPress={() => leave(onViewPark)} suppressHighlighting accessibilityRole="link" accessibilityHint="Opens the park's page">
                {stamp.name}
              </Text>
              <Text style={styles.place}>{place}</Text>
              {unearned ? (
                <View style={styles.summary}>
                  <Ionicons name={unearned.bucketListed ? 'bookmark' : 'ellipse-outline'} size={14} color={unearned.bucketListed ? C.bucket : C.inkMute} />
                  <Text style={[styles.summaryText, { color: unearned.bucketListed ? C.bucket : C.inkMute }]}>
                    {unearned.bucketListed ? 'On your bucket list' : 'Visit to reveal this stamp'}
                  </Text>
                </View>
              ) : owner ? (
                <>
                  <Text style={styles.ownerLine}>
                    {owner.name} stamped this{owner.stampedOn
                      ? ` · ${new Date(owner.stampedOn).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`
                      : ''}
                  </Text>
                  {owner.youveBeen ? (
                    <View style={styles.summary}>
                      <Ionicons name="checkmark" size={15} color={C.visited} />
                      <Text style={[styles.summaryText, { color: C.visited }]}>You've been here too</Text>
                    </View>
                  ) : (
                    <TouchableOpacity accessibilityRole="button" style={styles.bucketBtn} onPress={owner.onToggleBucket} activeOpacity={0.7}>
                      <Ionicons name={owner.bucketListed ? 'checkmark' : 'add'} size={17} color={owner.bucketListed ? C.visited : C.ink} />
                      <Text style={[styles.bucketBtnText, owner.bucketListed && { color: C.visited }]}>
                        {owner.bucketListed ? 'On your bucket list' : 'Add to bucket list'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </>
              ) : (
                <>
                  <View style={styles.summary}>
                    <Ionicons name="checkmark" size={15} color={C.visited} />
                    <Text style={styles.summaryText}>{summary}</Text>
                  </View>
                  <View style={styles.visits}>
                    {sorted.map(v => (
                      <VisitCard
                        key={v.id}
                        visit={v}
                        onPress={onOpenVisit ? () => leave(() => onOpenVisit(v.id)) : undefined}
                      />
                    ))}
                  </View>
                </>
              )}
              <View style={styles.actions}>
                {unearned && onLogVisit && (
                  <TouchableOpacity accessibilityRole="button"
                    style={[styles.primaryBtn, { backgroundColor: T.primary }]}
                    onPress={() => leave(onLogVisit)}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="checkmark" size={18} color="#FFFBF1" />
                    <Text style={styles.primaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>Log a visit</Text>
                  </TouchableOpacity>
                )}
                {unearned ? (
                  <TouchableOpacity accessibilityRole="button" style={styles.secondaryBtn} onPress={() => leave(onViewPark)} activeOpacity={0.7}>
                    <Text style={styles.secondaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>View park page</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity accessibilityRole="button"
                    style={[styles.primaryBtn, { backgroundColor: T.primary }]}
                    onPress={() => leave(onViewPark)}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.primaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>View park page</Text>
                    <Ionicons name="chevron-forward" size={17} color="#FFFBF1" />
                  </TouchableOpacity>
                )}
                {!owner && !unearned && onLogVisit && (
                  <TouchableOpacity accessibilityRole="button" style={styles.secondaryBtn} onPress={() => leave(onLogVisit)} activeOpacity={0.7}>
                    <Text style={styles.secondaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>Log another visit</Text>
                  </TouchableOpacity>
                )}
              </View>
            </ScrollView>
            <GlassButton
              style={styles.close}
              onPress={() => leave(onClose)}
              hitSlop={8}
              accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={C.inkSoft} />
            </GlassButton>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  card: {
    borderRadius: 30,
    backgroundColor: C.surface,
    borderWidth: 0.5,
    borderColor: C.hairline,
    overflow: 'hidden',
    boxShadow: '0 30px 60px rgba(0,0,0,0.45)',
  },
  content: {
    paddingTop: 30,
    paddingHorizontal: 22,
    paddingBottom: 22,
    alignItems: 'center',
    gap: 8,
  },
  close: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: C.ink,
    textAlign: 'center',
    marginTop: 6,
  },
  place: {
    fontSize: 14.5,
    color: C.inkMute,
    textAlign: 'center',
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 13,
    backgroundColor: C.surfaceAlt,
    marginTop: 2,
  },
  summaryText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: C.ink,
  },
  ownerLine: {
    fontSize: 14.5,
    fontWeight: '700',
    color: C.ink,
    marginTop: 4,
  },
  bucketBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 40, paddingVertical: 4,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginTop: 4,
    backgroundColor: C.surfaceAlt,
    borderWidth: 0.5,
    borderColor: C.hairline,
  },
  bucketBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: C.ink,
  },
  visits: {
    alignSelf: 'stretch',
    gap: 10,
    marginTop: 10,
  },
  visit: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    backgroundColor: C.surfaceAlt,
  },
  visitPhoto: {
    width: 62,
    height: 62,
    borderRadius: 14,
    overflow: 'hidden',
  },
  visitBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  visitTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  visitDate: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '800',
    color: C.ink,
  },
  visitStars: {
    fontSize: 13,
    letterSpacing: 1,
    color: GOLD_STARS,
  },
  visitNote: {
    fontSize: 13.5,
    lineHeight: 19,
    color: C.inkSoft,
  },
  visitPhotos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  visitPhotosText: {
    fontSize: 12,
    color: C.inkMute,
  },
  actions: {
    alignSelf: 'stretch',
    gap: 10,
    marginTop: 14,
  },
  primaryBtn: {
    minHeight: 48, paddingVertical: 6,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  primaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFBF1',
  },
  secondaryBtn: {
    minHeight: 48, paddingVertical: 6,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.surfaceAlt,
    borderWidth: 0.5,
    borderColor: C.hairline,
  },
  secondaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: C.ink,
  },
});
