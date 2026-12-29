import { useState, useRef, useCallback, useEffect, memo, type ReactNode } from 'react';
import {
  View, TouchableOpacity, ScrollView, FlatList, TextInput,
  Alert, ActivityIndicator, Share,
  StyleSheet, Pressable, Keyboard, KeyboardAvoidingView, Platform, Animated, PanResponder, useColorScheme,
  useWindowDimensions,
  InteractionManager, type AccessibilityActionEvent,
} from 'react-native';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import { MenuView } from '@react-native-menu/menu';
import { rowActions } from '@/lib/a11y';
import { openImageLightbox } from '@/lib/imageLightbox';
import { useDistanceUnit } from '@/lib/distance';
import { PinchZoomPhoto } from '@/components/PinchZoomPhoto';
import { Avatar } from '@/components/Avatar';
import { AdminStar, TeamStar } from '@/components/AdminStar';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { BADGE_MAP, ensureBadgeDefs } from '@/lib/badges';
import {
  VisitStatsStrip, VisitFacts, VisitChips, VisitMeters, VisitHike,
  hasVisitDetails, hasVisitChips, hasVisitMeters, hasVisitHike,
} from '@/components/VisitStats';
import { blockUser, sendFriendRequest } from '@/lib/api';
import { emitUserBlocked } from '@/lib/blocking';
import { STATIC as C, useColors } from '@/lib/palette';
import { fmtDate, relTime } from '@/lib/dates';
import { parkColor } from '@/lib/parkColors';
import { npsImage } from '@/lib/npsImage';
import { statesLabel } from '@/lib/stateNames';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { BadgePatch } from '@/components/BadgePatch';
import { PostActionIcon } from '@/components/PostActionIcon';
import { showToast } from '@/lib/toast';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { postUrl, routeDrawing, routeStats, type ReportTargetType, type ReportReason, type DatePrecision } from '@parkquest/types';
import Svg, { Circle, Path } from 'react-native-svg';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface FeedPost {
  id: number;
  link_id?: string | null;
  caption: string | null;
  photos: string[] | null;
  park_code: string | null;
  badge_id: string | null;
  visit_id: number | null;
  created_at: string;
  clerk_user_id: string;
  park_name: string | null;
  park_image_url: string | null;
  park_states?: string | null;
  is_national_park?: boolean | null;
  // Viewer's own relationship to this post's park — not the author's.
  viewer_visited?: boolean | null;
  viewer_bucket_listed?: boolean | null;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  author_is_admin?: boolean | null;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
  is_friend_post: boolean;
  // Effective visibility — visit posts inherit the visit's setting
  visibility?: string | null;
  // visit metadata
  visit_date: string | null;
  visit_date_precision?: DatePrecision;
  visit_rating: number | null;
  visit_activities: string[] | null;
  visit_weather: string[] | null;
  visit_crowd: number | null;
  visit_difficulty: number | null;
  visit_companion_count: number | null;
  visit_companion_names: Array<{ user_id: string; username: string; display_name: string | null; avatar_url: string | null }> | null;
  visit_highlight: string | null;
  visit_title: string | null;
  visit_ordinal: number | null;
  // Only present on the single-post detail fetch (/api/posts/[id]), not feed lists
  visit_notes?: string | null;
  visit_would_return?: string | null;
  // Attached GPX hike, if any (see HikeStatsCard)
  visit_distance_meters?: number | null;
  visit_duration_seconds?: number | null;
  visit_elevation_gain_meters?: number | null;
  visit_route_polyline?: string | null;
  visit_external_source?: string | null;
}

interface CommentRow {
  id: number;
  content: string;
  created_at: string;
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  is_admin?: boolean | null;
}

interface Liker {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
// iOS system red — matches the native destructive text color these menu
// items already render in, so the leading SF Symbol matches instead of
// staying the same ink tone as the non-destructive rows.
const MENU_DESTRUCTIVE = '#FF3B30';
// Older than this when posted, a visit post shows its trip date (tripLine).
const THROWBACK_MS = 30 * 24 * 60 * 60 * 1000;

// The action row's icons: the heart about 21.5pt wide, the comment and share
// about 20.7pt tall, like Instagram's (Ionicons sizes 26 and 23).
const HEART_SCALE = 26 / 512;
const BUBBLE_SCALE = 23 / 512;

type TokenGetter = () => Promise<string | null>;

async function apiReq(path: string, getToken: TokenGetter, options: RequestInit = {}) {
  const token = await getToken();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Clerk session tokens expire after ~60s, so a token captured when the feed
// loaded goes stale while the user scrolls or types a comment. Resolve a fresh
// token per request instead — Clerk returns the cached one while it's still
// valid. Same idiom as log-visit.tsx / map.tsx; never put getToken itself in a
// dep array (its identity changes every render in @clerk/clerk-expo).
function useFreshToken(): TokenGetter {
  const { getToken } = useAuth();
  const ref = useRef(getToken);
  ref.current = getToken;
  return useCallback(() => ref.current(), []);
}

// ── LikersSheet ───────────────────────────────────────────────────────────────

function LikersSheet({
  postId, onClose,
}: { postId: number; onClose: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const freshToken = useFreshToken();
  const [rows, setRows] = useState<Liker[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    apiReq(`/api/likes?postId=${postId}`, freshToken)
      .then(setRows)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [postId, freshToken]);

  const openProfile = (userId: string) => {
    onClose();
    router.push(`/user/${userId}` as never);
  };

  const slide = useRef(new Animated.Value(400)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slide, { toValue: 0, duration: 260, useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 1, duration: 260, useNativeDriver: true }),
    ]).start();
  }, [slide, backdropOpacity]);

  const dismiss = () => {
    Animated.parallel([
      Animated.timing(slide, { toValue: 400, duration: 200, useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => onClose());
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={dismiss} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }} collapsable={false} onAccessibilityEscape={dismiss}>
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.sheetBackdrop, { opacity: backdropOpacity }]}
          pointerEvents="none"
        />
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessible={false} />
        <Animated.View
          style={[styles.sheet, { paddingBottom: insets.bottom + 8, transform: [{ translateY: slide }] }]}
        >
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle} accessibilityRole="header" accessibilityLabel="Liked by">LIKED BY</Text>
          {loading ? (
            <ActivityIndicator size="small" color={C.inkMute} style={{ margin: 24 }} />
          ) : rows.length === 0 ? (
            <Text style={styles.sheetEmpty}>{failed ? 'Couldn’t load the likes.' : 'No likes yet'}</Text>
          ) : (
            <ScrollView style={{ maxHeight: 380 }} bounces={false}>
              {rows.map(l => {
                const lname = l.display_name ?? l.username ?? 'Explorer';
                return (
                  <TouchableOpacity accessibilityRole="button"
                    key={l.user_id}
                    style={styles.likerRow}
                    activeOpacity={0.7}
                    onPress={() => openProfile(l.user_id)}
                  >
                    <Avatar url={l.avatar_url} name={lname} size={36} />
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Text style={[styles.likerName, { flexShrink: 1 }]} numberOfLines={1}>{lname}</Text>
                        <TeamStar id={l.user_id} username={l.username} size={13} />
                      </View>
                      {l.username ? <Text style={styles.likerSub} numberOfLines={1}>@{l.username}</Text> : null}
                    </View>
                    <Ionicons name="chevron-forward" size={14} color={C.inkMute} />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

// ── ReportSheet ───────────────────────────────────────────────────────────────

const REPORT_REASONS: Record<ReportTargetType, { key: ReportReason; label: string }[]> = {
  user: [
    { key: 'harassment', label: 'Harassment or bullying' },
    { key: 'impersonation', label: 'Impersonation' },
    { key: 'misleading', label: 'Misleading or fake account' },
    { key: 'spam', label: 'Spam' },
    { key: 'inappropriate', label: 'Inappropriate content' },
    { key: 'other', label: 'Other' },
  ],
  post: [
    { key: 'spam', label: 'Spam' },
    { key: 'harassment', label: 'Harassment or bullying' },
    { key: 'inappropriate', label: 'Inappropriate content' },
    { key: 'other', label: 'Other' },
  ],
  comment: [
    { key: 'spam', label: 'Spam' },
    { key: 'harassment', label: 'Harassment or bullying' },
    { key: 'inappropriate', label: 'Inappropriate content' },
    { key: 'other', label: 'Other' },
  ],
};

export function ReportSheet({
  targetType, targetId, onClose, onSubmitted,
}: {
  targetType: ReportTargetType;
  targetId: number | string;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const insets = useSafeAreaInsets();
  const C = useColors();
  const freshToken = useFreshToken();
  const reasons = REPORT_REASONS[targetType];
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const slide = useRef(new Animated.Value(400)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slide, { toValue: 0, duration: 260, useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 1, duration: 260, useNativeDriver: true }),
    ]).start();
  }, [slide, backdropOpacity]);

  const dismiss = () => {
    Animated.parallel([
      Animated.timing(slide, { toValue: 400, duration: 200, useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => onClose());
  };

  const submit = async () => {
    if (!reason || submitting) return;
    setSubmitting(true);
    try {
      await apiReq('/api/reports', freshToken, {
        method: 'POST',
        body: JSON.stringify({ targetType, targetId, reason, details: details.trim() || undefined }),
      });
      onSubmitted();
      dismiss();
    } catch {
      setSubmitting(false);
    }
  };

  return (
    <Modal keepOpen visible transparent animationType="none" onRequestClose={dismiss} statusBarTranslucent>
      {/* Capped to the room above the keyboard: the reasons scroll, and the
          details box and Submit stay in view (a small iPhone or a landscape
          iPad with the keyboard up had pushed the top off the screen). */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top + 12 }} collapsable={false} onAccessibilityEscape={dismiss}>
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.sheetBackdrop, { opacity: backdropOpacity }]}
          pointerEvents="none"
        />
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessible={false} />
        <Animated.View style={[styles.sheet, { flexShrink: 1, transform: [{ translateY: slide }] }]}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle} accessibilityRole="header" accessibilityLabel={targetType === 'comment' ? 'Report comment' : targetType === 'user' ? 'Report user' : 'Report post'}>
            {targetType === 'comment' ? 'REPORT COMMENT' : targetType === 'user' ? 'REPORT USER' : 'REPORT POST'}
          </Text>

          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} bounces={false} keyboardShouldPersistTaps="handled">
          {reasons.map(r => (
            <TouchableOpacity accessibilityRole="button"
              key={r.key}
              style={styles.reportReasonRow}
              activeOpacity={0.7}
              onPress={() => setReason(r.key)}
            >
              <Text style={styles.reportReasonText}>{r.label}</Text>
              <Ionicons
                name={reason === r.key ? 'radio-button-on' : 'radio-button-off'}
                size={18}
                color={reason === r.key ? C.primary : C.inkMute}
              />
            </TouchableOpacity>
          ))}
          </ScrollView>

          <TextInput
            value={details}
            onChangeText={t => setDetails(t.slice(0, 500))}
            placeholder="Additional details (optional)"
            placeholderTextColor={C.inkMute}
            style={styles.reportDetailsInput}
            multiline
          />

          <TouchableOpacity accessibilityRole="button"
            style={[styles.reportSubmitBtn, { backgroundColor: reason ? C.primary : C.hairline }]}
            disabled={!reason || submitting}
            onPress={submit}
          >
            {submitting
              ? <ActivityIndicator size="small" color="#FFFBF1" />
              : <Text style={styles.reportSubmitText}>Submit report</Text>}
          </TouchableOpacity>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── PhotoCarousel ─────────────────────────────────────────────────────────────


const CAROUSEL_CHROME_FADE_DELAY = 1200;

function PhotoCarousel({ photos, parkCode, route }: {
  photos: string[]; parkCode: string | null;
  /** A GPX hike's route, drawn as the last slide (see RouteSlide). */
  route?: ((size: number) => ReactNode) | null;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  // Measured from the carousel's own layout rather than assumed from screen
  // width — square, so this doubles as both the paging width and photo height.
  // The box is square from its first frame (aspectRatio below), and the slides
  // wait for this: a guessed first width (the screen minus 32) was wider than
  // the card's inset, so every photo post drew too tall and then shrank as it
  // loaded (Dan, Dec 22), and on iPad's two columns by nearly half.
  const [boxW, setBoxW] = useState<number | null>(null);
  const w = boxW ?? 0;
  // Disables the pager mid-pinch so a two-finger zoom can't also drag the
  // carousel to the next photo underneath it.
  const [zooming, setZooming] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const n = photos.length + (route ? 1 : 0);
  const fallbackColor = parkColor(parkCode ?? 'xx');

  // Arrows + counter fade out after a few seconds of no interaction, and
  // reappear briefly on swipe/tap — same behavior as the fullscreen lightbox.
  const chromeOpacity = useRef(new Animated.Value(1)).current;
  const [chromeVisible, setChromeVisible] = useState(true);
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showChromeBriefly = useCallback(() => {
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
    setChromeVisible(true);
    chromeOpacity.setValue(1);
    fadeTimer.current = setTimeout(() => {
      Animated.timing(chromeOpacity, { toValue: 0, duration: 400, useNativeDriver: true })
        .start(() => setChromeVisible(false));
    }, CAROUSEL_CHROME_FADE_DELAY);
  }, [chromeOpacity]);
  useEffect(() => {
    showChromeBriefly();
    return () => { if (fadeTimer.current) clearTimeout(fadeTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIdx]);

  const goTo = (k: number) => {
    const next = Math.max(0, Math.min(n - 1, k));
    scrollRef.current?.scrollTo({ x: next * w, animated: true });
    setActiveIdx(next);
  };

  // One adjustable element for VoiceOver, as in Photos: swipe up or down to
  // change photo, double-tap to open it full screen.
  const openAt = (k: number) => openImageLightbox({
    images: photos.filter(Boolean).map(url => ({ url })),
    initialIndex: k,
    onClose: finalIndex => {
      setActiveIdx(finalIndex);
      scrollRef.current?.scrollTo({ x: finalIndex * w, animated: false });
    },
  });
  const onRoute = !!route && activeIdx >= photos.length;
  const a11yAction = (e: AccessibilityActionEvent) => {
    const name = e.nativeEvent.actionName;
    if (name === 'increment' && activeIdx < n - 1) goTo(activeIdx + 1);
    else if (name === 'decrement' && activeIdx > 0) goTo(activeIdx - 1);
    else if (name === 'activate' && !onRoute && photos.length) openAt(activeIdx);
  };

  return (
    <View
      style={{ aspectRatio: 1, backgroundColor: fallbackColor }}
      onLayout={e => setBoxW(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole={n > 1 ? 'adjustable' : 'image'}
      accessibilityLabel={onRoute ? 'Hike route' : photos.length > 1 ? 'Photos' : 'Photo'}
      accessibilityValue={n > 1 ? { text: `${activeIdx + 1} of ${n}` } : undefined}
      accessibilityActions={[
        ...(n > 1 ? [{ name: 'increment' }, { name: 'decrement' }] : []),
        ...(!onRoute && photos.length ? [{ name: 'activate' }] : []),
      ]}
      onAccessibilityAction={a11yAction}
    >
      {boxW != null && (<>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        scrollEnabled={!zooming}
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={showChromeBriefly}
        onScroll={e => {
          const x = e.nativeEvent.contentOffset.x;
          const next = Math.max(0, Math.min(n - 1, Math.round(x / w)));
          setActiveIdx(prev => (prev === next ? prev : next));
        }}
        scrollEventThrottle={16}
        onMomentumScrollEnd={e => {
          const x = e.nativeEvent.contentOffset.x;
          setActiveIdx(Math.round(x / w));
        }}
      >
        {photos.map((src, k) => (
          <PinchZoomPhoto
            key={k}
            uri={src || null}
            size={w}
            fallbackColor={fallbackColor}
            onPress={() => openAt(k)}
            onZoomChange={setZooming}
          />
        ))}
        {route && <View style={{ width: w, height: w }}>{route(w)}</View>}
      </ScrollView>

      {/* Counter badge — fades after a few seconds of inactivity */}
      {n > 1 && (
        <Animated.View style={[styles.carouselCounter, { opacity: chromeOpacity }]} pointerEvents="none">
          <Text style={styles.carouselCounterText}>{activeIdx + 1}/{n}</Text>
        </Animated.View>
      )}

      {/* Prev arrow — fades after a few seconds of inactivity */}
      {n > 1 && activeIdx > 0 && (
        <Animated.View
          pointerEvents={chromeVisible ? 'auto' : 'none'}
          style={[styles.carouselNav, { left: 10, opacity: chromeOpacity }]}
        >
          <TouchableOpacity accessibilityRole="button"
            style={styles.carouselNavBtn}
            onPress={() => { goTo(activeIdx - 1); showChromeBriefly(); }}
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={18} color="#FFFBF1" />
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* Next arrow — fades after a few seconds of inactivity */}
      {n > 1 && activeIdx < n - 1 && (
        <Animated.View
          pointerEvents={chromeVisible ? 'auto' : 'none'}
          style={[styles.carouselNav, { right: 10, opacity: chromeOpacity }]}
        >
          <TouchableOpacity accessibilityRole="button"
            style={styles.carouselNavBtn}
            onPress={() => { goTo(activeIdx + 1); showChromeBriefly(); }}
            hitSlop={8}
          >
            <Ionicons name="chevron-forward" size={18} color="#FFFBF1" />
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* Dot strip */}
      {n > 1 && (
        <View style={styles.carouselDots}>
          {Array.from({ length: n }, (_, k) => (
            <View
              key={k}
              style={[
                styles.carouselDot,
                k === activeIdx ? styles.carouselDotActive : styles.carouselDotInactive,
              ]}
            />
          ))}
        </View>
      )}
      </>)}
    </View>
  );
}

// ── RouteSlide ────────────────────────────────────────────────────────────────
// A GPX hike as a slide after the photos, or on its own: the route's shape
// on the park's color, with its distance, time, and elevation gain under it
// (Dan, Dec 18). The web draws the same (packages/types/src/route.ts).

const ROUTE_STATS_H = 96;
const ROUTE_INK = '#FFFBF1';

function RouteSlide({ post, size }: { post: FeedPost; size: number }) {
  const drawing = routeDrawing(post.visit_route_polyline, size, size - ROUTE_STATS_H, 32);
  const unit = useDistanceUnit();
  const stats = routeStats({
    distanceMeters: post.visit_distance_meters,
    durationSeconds: post.visit_duration_seconds,
    elevationGainMeters: post.visit_elevation_gain_meters,
  }, unit);
  const bg = parkColor(post.park_code ?? 'xx');
  return (
    <View
      style={{ width: size, height: size, backgroundColor: bg }}
      accessible
      accessibilityLabel={`Route. ${stats.map(st => `${st.label} ${st.value}`).join(', ')}`}
    >
      {drawing && (
        <Svg width={size} height={size - ROUTE_STATS_H}>
          <Path d={drawing.d} stroke={ROUTE_INK} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Start filled, finish a ring. */}
          <Circle cx={drawing.end.x} cy={drawing.end.y} r={6} fill={bg} stroke={ROUTE_INK} strokeWidth={3} />
          <Circle cx={drawing.start.x} cy={drawing.start.y} r={6} fill={ROUTE_INK} />
        </Svg>
      )}
      <View style={styles.routeStats}>
        {stats.map(st => (
          <View key={st.label}>
            <Text style={styles.routeStatValue}>{st.value}</Text>
            <Text style={styles.routeStatLabel}>{st.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ── BadgePostBody ─────────────────────────────────────────────────────────────

function BadgePostBody({ badgeId }: { badgeId: string }) {
  const [badge, setBadge] = useState(() => BADGE_MAP.get(badgeId));
  // Defs load from the server (no static bundle) — until the first fetch
  // resolves, badgeId is a raw slug like "hot_streak" and unfit to show.
  const [ready, setReady] = useState(() => BADGE_MAP.has(badgeId));

  // Defs are always re-fetched (never trusted from a prior read) since names,
  // colors, and tiers are admin-editable and can change between loads.
  useEffect(() => {
    let active = true;
    ensureBadgeDefs().then(() => {
      if (!active) return;
      setBadge(BADGE_MAP.get(badgeId));
      setReady(true);
    });
    return () => { active = false; };
  }, [badgeId]);

  if (!ready) {
    return (
      <View style={styles.badgeRow}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.hairline }} />
        <View style={styles.badgeText}>
          <View style={{ width: '55%', height: 15, borderRadius: 5, backgroundColor: C.hairline, marginBottom: 8 }} />
          <View style={{ width: 96, height: 11, borderRadius: 4, backgroundColor: C.hairline }} />
        </View>
      </View>
    );
  }

  // The same embroidered patch the passport and badge pages draw, at post
  // size, so the row around it stays plain: the name, then what it's for in
  // one muted line. No tier name: the v2.1 redesign never shows one.
  const tier = badge?.tier ?? 'bronze';
  return (
    <View style={styles.badgeRow}>
      <BadgePatch emoji={badge?.emoji ?? '🏅'} tier={tier} design={badge} size={56} earned />
      <View style={styles.badgeText}>
        <Text style={styles.badgeName} numberOfLines={2}>{badge?.name ?? badgeId}</Text>
        {badge?.description ? (
          <Text style={styles.badgeMeta} numberOfLines={3}>{badge.description}</Text>
        ) : null}
      </View>
    </View>
  );
}

// ── ParkHeroBanner ────────────────────────────────────────────────────────────

function ParkHeroBanner({ post, onPress }: { post: FeedPost; onPress?: () => void }) {
  const parkCol = parkColor(post.park_code ?? 'ZZZZ');
  const [npsImageUrl, setNpsImageUrl] = useState<string | null>(null);
  const imageUrl = npsImage(post.park_image_url ?? npsImageUrl);

  useEffect(() => {
    if (post.park_image_url || !post.park_code) return;
    fetch(`${BASE}/api/parks/${post.park_code}/images`)
      .then(r => r.json())
      .then((d: { images?: { url: string }[] }) => {
        const url = d.images?.[0]?.url ?? null;
        if (url) setNpsImageUrl(url);
      })
      .catch(() => {});
  }, [post.park_code, post.park_image_url]);

  return (
    <TouchableOpacity accessibilityRole="button" activeOpacity={0.92} onPress={onPress} disabled={!onPress}>
      <View style={styles.parkHero}>
        {imageUrl ? (
          <Image
            source={{ uri: imageUrl }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: parkCol }]} />
        )}
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.82)']}
          locations={[0.25, 0.6, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.parkHeroContent}>
          {/* Name, then the state(s) it's in — the date is in the stat
              strip below the banner, not here. */}
          <Text style={styles.parkHeroName} numberOfLines={2}>
            {post.park_name ?? 'National Park'}
          </Text>
          {post.park_states ? (
            <Text style={styles.parkHeroStates} numberOfLines={1}>
              {statesLabel(post.park_states, 32)}
            </Text>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ── CommentsSheet ──────────────────────────────────────────────────────────────

const COMMENT_LIMIT = 500;
const COMMENT_PREVIEW_CHARS = 200;

function CommentsSheet({
  postId, commentCount, myUserId, myAvatarUrl, myName, initialRows, focusInput = false, onCountChange, onClose,
}: {
  postId: number;
  commentCount: number;
  myUserId?: string | null;
  myAvatarUrl?: string | null;
  myName?: string | null;
  initialRows?: CommentRow[] | null;
  /** Opened from the card's "Add a comment…" row, or with no comments to
   * read: start in the input. */
  focusInput?: boolean;
  onCountChange: (delta: number) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const freshToken = useFreshToken();
  const [rows, setRows] = useState<CommentRow[]>(initialRows ?? []);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // Preloaded from the feed scroll — already have the full list, no fetch needed.
  const [loading, setLoading] = useState(!initialRows);
  const [failed, setFailed] = useState(false);
  // With no comments there's nothing to show but the input, so it sits on
  // the keyboard by itself, and the sheet comes with the first comment.
  const inputOnly = rows.length === 0 && !failed && (!loading || commentCount === 0);
  // The home bar's space goes away while the keyboard covers it.
  const [keyboardUp, setKeyboardUp] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardUp(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardUp(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const menuInk = useColorScheme() === 'dark' ? '#FFFBF1' : '#26231C';
  const [reportingCommentId, setReportingCommentId] = useState<number | null>(null);
  const [editingComment, setEditingComment] = useState<{ id: number; text: string } | null>(null);
  const [expandedComments, setExpandedComments] = useState<Set<number>>(new Set());
  const scrollRef = useRef<FlatList<CommentRow>>(null);
  const scrollY = useRef(0);
  const editInputRef = useRef<TextInput>(null);

  const slide = useRef(new Animated.Value(600)).current;
  const panY = useRef(new Animated.Value(0)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (initialRows) return;
    apiReq(`/api/comments?postId=${postId}`, freshToken)
      .then(setRows)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  // initialRows only matters on mount (whether we already have the full list)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId, freshToken]);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 16 }),
      Animated.timing(backdropOpacity, { toValue: 1, duration: 240, useNativeDriver: true }),
    ]).start();
  }, []);

  const dismiss = useCallback(() => {
    // Transfer any live drag offset into slide so dismiss starts from current position
    const offset = (panY as any)._value ?? 0;
    if (offset > 0) { panY.setValue(0); slide.setValue(offset); }
    Animated.parallel([
      Animated.timing(slide, { toValue: 700, duration: 220, useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => onClose());
  }, [slide, panY, backdropOpacity, onClose]);

  const panResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, { dy }) => scrollY.current <= 0 && dy > 6,
    onPanResponderMove: (_, { dy }) => {
      if (dy > 0) panY.setValue(dy);
    },
    onPanResponderRelease: (_, { dy, vy }) => {
      if (dy > 100 || vy > 0.8) {
        dismiss();
      } else {
        Animated.spring(panY, { toValue: 0, useNativeDriver: true, bounciness: 6, speed: 14 }).start();
      }
    },
    onPanResponderTerminate: () => {
      Animated.spring(panY, { toValue: 0, useNativeDriver: true, bounciness: 6, speed: 14 }).start();
    },
  })).current;

  const submit = useCallback(async () => {
    const text = draft.trim();
    if (!text || submitting) return;
    setSubmitting(true);
    setDraft('');
    try {
      const newComment = await apiReq('/api/comments', freshToken, {
        method: 'POST',
        body: JSON.stringify({ postId, content: text }),
      });
      // Prepended, not appended — the list reads oldest-to-newest overall
      // (see the API's orderBy), but a comment you just posted should be
      // visible immediately without scrolling past everyone else's.
      setRows(prev => [{
        ...newComment,
        username: myName ?? null,
        display_name: myName ?? null,
        avatar_url: myAvatarUrl ?? null,
      }, ...prev]);
      onCountChange(1);
      setTimeout(() => scrollRef.current?.scrollToOffset({ offset: 0, animated: true }), 80);
    } catch {
      setDraft(text);
    } finally {
      setSubmitting(false);
    }
  }, [draft, submitting, postId, freshToken, myName, myAvatarUrl, onCountChange]);

  const deleteComment = useCallback(async (commentId: number) => {
    setRows(prev => prev.filter(c => c.id !== commentId));
    onCountChange(-1);
    try {
      await apiReq(`/api/comments/${commentId}`, freshToken, { method: 'DELETE' });
    } catch {
      apiReq(`/api/comments?postId=${postId}`, freshToken).then(setRows).catch(() => {});
    }
  }, [freshToken, postId, onCountChange]);

  const editComment = useCallback(async (commentId: number, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setEditingComment(null);
    setRows(prev => prev.map(c => c.id === commentId ? { ...c, content: trimmed } : c));
    try {
      await apiReq(`/api/comments/${commentId}`, freshToken, {
        method: 'PATCH',
        body: JSON.stringify({ content: trimmed }),
      });
    } catch {
      apiReq(`/api/comments?postId=${postId}`, freshToken).then(setRows).catch(() => {});
    }
  }, [freshToken, postId]);

  return (
    <Modal keepOpen visible transparent animationType="none" onRequestClose={dismiss} statusBarTranslucent>
      {/* Capped to the room above the keyboard, so the list gives way and
          the header's close button stays on screen (a small iPhone or a
          landscape iPad with the keyboard up had pushed it off the top). */}
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top + 12 }} collapsable={false} onAccessibilityEscape={dismiss}>
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.sheetBackdrop, { opacity: backdropOpacity }]}
          pointerEvents="none"
        />
        {/* The input by itself has no close button, so VoiceOver gets this one. */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={dismiss}
          accessible={inputOnly}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ maxHeight: '100%', flexShrink: 1 }}>
          <Animated.View
            style={[styles.commentsSheet, inputOnly && { paddingTop: 0 }, { flexShrink: 1, paddingBottom: keyboardUp ? 0 : insets.bottom || 12, transform: [{ translateY: Animated.add(slide, panY) }] }]}
            {...panResponder.panHandlers}
          >
            {!inputOnly && (
            <>
              <View>
                <View style={styles.sheetHandle} />
                <View style={[styles.commentsSheetHeader, { justifyContent: 'flex-end' }]}>
                  <TouchableOpacity onPress={dismiss} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
                    <Ionicons name="close" size={20} color={C.inkMute} />
                  </TouchableOpacity>
                </View>
              </View>
              <View style={{ height: 0.5, backgroundColor: C.hairline }} />

              <FlatList
                ref={scrollRef}
                data={rows}
                keyExtractor={c => String(c.id)}
                style={{ maxHeight: winH * 0.52 }}
                contentContainerStyle={{ paddingVertical: 4 }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                scrollEventThrottle={16}
                onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; }}
                initialNumToRender={8}
                windowSize={7}
                ListEmptyComponent={loading ? (
                  <ActivityIndicator size="small" color={C.inkMute} style={{ margin: 24 }} />
                ) : (
                  <Text style={styles.sheetEmpty}>Couldn’t load the comments.</Text>
                )}
                renderItem={({ item: c }) => {
                  const cname = c.display_name ?? c.username ?? 'Explorer';
                  const isOwn = myUserId && c.user_id === myUserId;
                  const isExpanded = expandedComments.has(c.id);
                  const isEditing = editingComment?.id === c.id;
                  const truncated = !isExpanded && c.content.length > COMMENT_PREVIEW_CHARS;
                  const openAuthor = () => { dismiss(); router.push(`/user/${c.user_id}` as never); };
                  // One VoiceOver element per comment, with its menu's items
                  // as actions; while editing, its field and buttons instead.
                  const a11y = isEditing ? {} : {
                    accessible: true,
                    accessibilityLabel: `${cname}, ${truncated ? `${c.content.slice(0, COMMENT_PREVIEW_CHARS)}…` : c.content}, ${relTime(c.created_at)}`,
                    ...rowActions([
                      truncated && { name: 'more', label: 'Show the whole comment', run: () => setExpandedComments(prev => new Set(prev).add(c.id)) },
                      { name: 'profile', label: `View ${cname}'s profile`, run: openAuthor },
                      !!isOwn && { name: 'edit', label: 'Edit', run: () => {
                        setEditingComment({ id: c.id, text: c.content });
                        InteractionManager.runAfterInteractions(() => editInputRef.current?.focus());
                      } },
                      !!isOwn && { name: 'delete', label: 'Delete', run: () => deleteComment(c.id) },
                      !isOwn && { name: 'report', label: 'Report', run: () => setReportingCommentId(c.id) },
                    ]),
                  };
                  return (
                    <View style={styles.commentRow} {...a11y}>
                      <TouchableOpacity accessibilityRole="button" onPress={() => { dismiss(); router.push(`/user/${c.user_id}` as never); }}>
                        <Avatar url={c.avatar_url} name={cname} size={36} />
                      </TouchableOpacity>
                      <View style={{ flex: 1 }}>
                        {isEditing ? (
                          <View style={styles.commentEditInput}>
                            <TextInput
                              ref={editInputRef}
                              value={editingComment.text}
                              onChangeText={t => setEditingComment({ id: c.id, text: t.slice(0, COMMENT_LIMIT) })}
                              style={[styles.commentTextInput, { paddingLeft: 0 }]}
                              multiline
                              returnKeyType="done"
                              blurOnSubmit
                              onSubmitEditing={() => editComment(c.id, editingComment.text)}
                            />
                            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                              <TouchableOpacity accessibilityRole="button" onPress={() => editComment(c.id, editingComment.text)}>
                                <Text style={{ fontSize: 13, fontWeight: '700', color: C.primary }}>Save</Text>
                              </TouchableOpacity>
                              <TouchableOpacity accessibilityRole="button" onPress={() => setEditingComment(null)}>
                                <Text style={{ fontSize: 13, color: C.inkMute }}>Cancel</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        ) : (
                          <>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <Text
                                style={styles.commentAuthor}
                                onPress={() => { dismiss(); router.push(`/user/${c.user_id}` as never); }}
                              >
                                {cname}
                              </Text>
                              {c.is_admin ? <AdminStar size={12} /> : null}
                            </View>
                            <Text style={[styles.commentInlineText, { marginTop: 2 }]}>
                              {isExpanded || c.content.length <= COMMENT_PREVIEW_CHARS
                                ? c.content
                                : c.content.slice(0, COMMENT_PREVIEW_CHARS)}
                              {!isExpanded && c.content.length > COMMENT_PREVIEW_CHARS && (
                                <Text
                                  style={styles.commentMore}
                                  onPress={() => setExpandedComments(prev => {
                                    const next = new Set(prev); next.add(c.id); return next;
                                  })}
                                >
                                  {'… more'}
                                </Text>
                              )}
                            </Text>
                          </>
                        )}
                        <Text style={[styles.commentTime, { marginTop: 3 }]}>{relTime(c.created_at)}</Text>
                      </View>
                      <MenuView
                        onPressAction={({ nativeEvent }) => {
                          switch (nativeEvent.event) {
                            case 'edit':
                              setEditingComment({ id: c.id, text: c.content });
                              // Sheet is already open and settled by the time this menu
                              // action fires — but autoFocus still forces UITextView layout
                              // synchronously on tap, so defer it a frame instead.
                              InteractionManager.runAfterInteractions(() => editInputRef.current?.focus());
                              break;
                            case 'delete':
                              deleteComment(c.id);
                              break;
                            case 'report':
                              setReportingCommentId(c.id);
                              break;
                          }
                        }}
                        actions={isOwn ? [
                          { id: 'edit', title: 'Edit', image: 'pencil', imageColor: menuInk },
                          { id: 'delete', title: 'Delete', image: 'trash', imageColor: MENU_DESTRUCTIVE, attributes: { destructive: true } },
                        ] : [
                          { id: 'report', title: 'Report', image: 'flag', imageColor: MENU_DESTRUCTIVE, attributes: { destructive: true } },
                        ]}
                      >
                        <TouchableOpacity
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          style={{ paddingLeft: 6, paddingTop: 2 }}
                        >
                          <Ionicons name="ellipsis-horizontal" size={15} color={C.inkMute} />
                        </TouchableOpacity>
                      </MenuView>
                    </View>
                  );
                }}
              />

              <View style={{ height: 0.5, backgroundColor: C.hairline }} />
            </>
            )}
            <View style={styles.commentInput}>
              <Avatar url={myAvatarUrl} name={myName} size={34} />
              <View style={styles.commentInputInner}>
                <TextInput
                  autoFocus={focusInput}
                  value={draft}
                  onChangeText={v => setDraft(v.slice(0, COMMENT_LIMIT))}
                  onSubmitEditing={submit}
                  placeholder="Add a comment…"
                  placeholderTextColor={C.inkMute}
                  returnKeyType="send"
                  style={styles.commentTextInput}
                />
                {draft.length >= COMMENT_LIMIT - 50 && (
                  <Text style={styles.commentCharCount}>
                    {COMMENT_LIMIT - draft.length}
                  </Text>
                )}
                <TouchableOpacity
                  onPress={submit}
                  disabled={!draft.trim() || submitting}
                  style={[styles.commentSend, { backgroundColor: draft.trim() ? C.primary : 'transparent' }]}
                  accessibilityRole="button"
                  accessibilityLabel="Send comment"
                  accessibilityState={{ disabled: !draft.trim() || submitting, busy: submitting }}
                >
                  {submitting
                    ? <ActivityIndicator size="small" color={draft.trim() ? C.onPrimary : C.inkMute} />
                    : <Ionicons name="send" size={13} color={draft.trim() ? C.onPrimary : C.inkMute} />}
                </TouchableOpacity>
              </View>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>

      {reportingCommentId != null && (
        <ReportSheet
          targetType="comment"
          targetId={reportingCommentId}
          onClose={() => setReportingCommentId(null)}
          onSubmitted={() => Alert.alert('Report submitted', "Thanks — we'll review this.")}
        />
      )}
    </Modal>
  );
}

// ── Visibility icons ──────────────────────────────────────────────────────────

const VIS_ICONS: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  public:  'globe-outline',
  friends: 'people-outline',
  private: 'lock-closed-outline',
};
const VIS_ORDER = ['public', 'friends', 'private'] as const;
// Said after the icon in the header; public posts show just the globe.
const VIS_LABELS: Record<string, string> = { friends: 'Friends', private: 'Only you' };
const VIS_TITLES: Record<(typeof VIS_ORDER)[number], string> = {
  public: 'Public', friends: 'Friends', private: 'Only you',
};

// ── PostCard ──────────────────────────────────────────────────────────────────

// Wrapped in memo — the feed's FlatList now appends pages as the user
// scrolls (see feed/index.tsx), and each parent re-render used to force
// every mounted card to fully re-render regardless of whether its own
// `post` prop actually changed (this component has ~9 useState/4 useEffect
// at the top level alone, plus preload fetches in nested subcomponents).
function PostCardImpl({
  post,
  myUserId,
  myAvatarUrl,
  myName,
  onDelete,
  onParkPress,
  autoOpenComments = false,
  autoOpenLikers = false,
}: {
  post: FeedPost;
  myUserId: string;
  myAvatarUrl?: string | null;
  myName?: string | null;
  onDelete?: (id: number) => void;
  /** `seed`, when given, is this post's own park_name/states/image — pass
      it straight through as the park page's seedName/seedStates/seedImageUrl
      route params so it can paint its real header instantly instead of a
      bare spinner. Every post already carries this data; the only reason
      not to forward it would be a caller with no route to attach params to. */
  onParkPress?: (parkCode: string, seed?: { name: string; states: string; imageUrl: string | null }) => void;
  autoOpenComments?: boolean;
  autoOpenLikers?: boolean;
}) {
  const router = useRouter();
  const C = useColors();
  // Literal resolved hex, not a DynamicColorIOS token — the menu lib's
  // native bridge can't render SF Symbols tinted with one (same class of
  // issue as LinearGradient; see the park page header menu's note).
  const isDark = useColorScheme() === 'dark';
  const menuInk = isDark ? '#FFFBF1' : '#26231C';
  const freshToken = useFreshToken();
  const [liked, setLiked] = useState(post.liked_by_me);
  const [likeCount, setLikeCount] = useState(post.like_count);
  const [showComments, setShowComments] = useState(false);
  const [commentFocus, setCommentFocus] = useState(false);
  const [showLikers, setShowLikers] = useState(false);
  const [commentDelta, setCommentDelta] = useState(0);
  const [showMenu, setShowMenu] = useState(false);
  const [showReportSheet, setShowReportSheet] = useState(false);
  const [reported, setReported] = useState(false);
  const [friendAdded, setFriendAdded] = useState(false);
  // Full comment list, preloaded as the card scrolls into view so the sheet
  // opens instantly instead of showing a spinner.
  const [allComments, setAllComments] = useState<CommentRow[] | null>(null);
  // The newest comment shows under the actions; "View all N comments" opens the rest.
  const previewComments = allComments?.slice(-1) ?? [];

  // Deferred past the screen's own push-transition (InteractionManager waits
  // for it to finish) — opening this Modal, with its native MenuView/context
  // menu inside, WHILE the post-detail screen is still animating in left its
  // touch targets (the "..." menu, the commenter name) unresponsive: iOS
  // doesn't reliably wire up a context-menu interaction's gesture recognizer
  // on a view that appears mid-transition.
  useEffect(() => {
    if (!autoOpenComments) return;
    const task = InteractionManager.runAfterInteractions(() => setShowComments(true));
    return () => task.cancel();
  }, [autoOpenComments]);

  useEffect(() => {
    if (!autoOpenLikers || likeCount <= 0) return;
    const task = InteractionManager.runAfterInteractions(() => setShowLikers(true));
    return () => task.cancel();
  }, [autoOpenLikers, likeCount]);

  // Server comment_count is the source of truth; drop the optimistic local
  // delta once a fresh count arrives so counts don't double-add after a
  // feed refetch picks up the comment we already added locally.
  useEffect(() => {
    setCommentDelta(0);
  }, [post.comment_count]);

  useEffect(() => {
    if (post.comment_count + commentDelta <= 0) { setAllComments([]); return; }
    let active = true;
    apiReq(`/api/comments?postId=${post.id}`, freshToken)
      .then((rows: CommentRow[]) => { if (active) setAllComments(rows); })
      .catch(() => {});
    return () => { active = false; };
  // freshToken is stable; post.id never changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post.id, post.comment_count, commentDelta]);
  const [editingCaption, setEditingCaption] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(post.caption ?? '');
  const [currentCaption, setCurrentCaption] = useState<string | null>(post.caption ?? null);
  // null = API didn't return the field (stale deployment) — hide the icon
  const [visibility, setVisibility] = useState<string | null>(post.visibility ?? null);
  const [visDraft, setVisDraft] = useState(post.visibility ?? 'public');
  const [bucketListed, setBucketListed] = useState(!!post.viewer_bucket_listed);
  const [bucketBusy, setBucketBusy] = useState(false);

  const handleToggleBucketList = useCallback(async () => {
    if (!post.park_code || bucketBusy) return;
    const next = !bucketListed;
    Haptics.impactAsync(next ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
    setBucketListed(next);
    setBucketBusy(true);
    try {
      if (next) {
        await apiReq('/api/visits', freshToken, {
          method: 'POST',
          body: JSON.stringify({ park_code: post.park_code, is_bucket_list: true }),
        });
      } else {
        await apiReq(`/api/visits?park_code=${post.park_code}`, freshToken, { method: 'DELETE' });
      }
      showToast(next ? 'Added to bucket list' : 'Removed from bucket list');
    } catch {
      setBucketListed(!next);
      showToast('Could not update bucket list', 'error');
    } finally {
      setBucketBusy(false);
    }
  }, [post.park_code, bucketListed, bucketBusy, freshToken]);

  // Feed refetches on focus (e.g. after editing a visit) — keep the locally
  // edited caption in sync with the fresh server value
  useEffect(() => {
    setCurrentCaption(post.caption ?? null);
  }, [post.caption]);

  useEffect(() => {
    setVisibility(post.visibility ?? null);
  }, [post.visibility]);

  // Momentary grow-on-press for the like/comment/share row — same feel as a
  // physical button, and Animated.spring naturally covers both a quick tap
  // (press+release fire back to back) and a long hold (stays grown until release).
  const likeScale    = useRef(new Animated.Value(1)).current;
  const commentScale = useRef(new Animated.Value(1)).current;
  const shareScale   = useRef(new Animated.Value(1)).current;
  const growIn  = (v: Animated.Value) => Animated.spring(v, { toValue: 1.22, useNativeDriver: true, speed: 40, bounciness: 10 }).start();
  const growOut = (v: Animated.Value) => Animated.spring(v, { toValue: 1,    useNativeDriver: true, speed: 20, bounciness: 6  }).start();

  const isOwnPost  = myUserId === post.clerk_user_id;
  const isBadge    = !!post.badge_id;
  const hasPhotos  = !isBadge && !!post.photos?.length;
  const photos     = hasPhotos ? post.photos! : [''];
  const name       = post.display_name ?? post.username ?? 'Explorer';
  const commentCount = post.comment_count + commentDelta;

  const handleLike = async () => {
    const prev = liked;
    // Liking lands a firmer tap than unliking
    Haptics.impactAsync(prev ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
    setLiked(!prev);
    setLikeCount(c => c + (prev ? -1 : 1));
    try {
      if (prev) {
        await apiReq(`/api/likes?postId=${post.id}`, freshToken, { method: 'DELETE' });
      } else {
        await apiReq('/api/likes', freshToken, {
          method: 'POST', body: JSON.stringify({ postId: post.id }),
        });
      }
    } catch {
      setLiked(prev);
      setLikeCount(c => c + (prev ? 1 : -1));
    }
  };

  const handleDelete = () => {
    Alert.alert('Delete post', 'Are you sure you want to delete this post?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          await apiReq(`/api/posts/${post.id}`, freshToken, { method: 'DELETE' }).catch(() => {});
          onDelete?.(post.id);
        },
      },
    ]);
    setShowMenu(false);
  };

  const handleBlock = () => {
    setShowMenu(false);
    Alert.alert(
      'Block user',
      `${name} won't be able to see your posts or contact you, and you won't see theirs. This also flags them for review.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block', style: 'destructive',
          onPress: async () => {
            try {
              const tok = await freshToken();
              if (!tok) throw new Error('Not signed in');
              await blockUser(tok, post.clerk_user_id);
              emitUserBlocked(post.clerk_user_id);
            } catch {
              Alert.alert('Error', 'Could not block this user. Please try again.');
            }
          },
        },
      ]
    );
  };

  const handleAddFriend = async () => {
    setShowMenu(false);
    try {
      const tok = await freshToken();
      if (!tok) throw new Error('Not signed in');
      await sendFriendRequest(tok, post.clerk_user_id);
      setFriendAdded(true);
      showToast(`Friend request sent to ${name}`);
    } catch {
      Alert.alert('Error', 'Could not send friend request. Please try again.');
    }
  };

  const handleSaveCaption = async () => {
    // Visit posts inherit the visit's visibility, so route the change there;
    // all other posts carry their own
    const res = await apiReq(`/api/posts/${post.id}`, freshToken, {
      method: 'PATCH',
      body: JSON.stringify({
        caption: captionDraft,
        ...(post.visit_id == null ? { visibility: visDraft } : {}),
      }),
    }).catch(() => null);
    if (res === null) return;

    if (post.visit_id != null && visDraft !== visibility) {
      const visRes = await apiReq(`/api/visits/${post.visit_id}`, freshToken, {
        method: 'PATCH',
        body: JSON.stringify({ visibility: visDraft }),
      }).catch(() => null);
      if (visRes !== null) setVisibility(visDraft);
    } else {
      setVisibility(visDraft);
    }
    setCurrentCaption(captionDraft || null);
    setEditingCaption(false);
  };

  // From the ··· menu. Visit posts take the visit's visibility, so the
  // change goes to the visit; other posts carry their own. Made public
  // later, a post joins others' feeds at its original date, with no
  // notifications (neither PATCH sends any).
  const handleChangeVisibility = async (v: (typeof VIS_ORDER)[number]) => {
    if (v === visibility) return;
    const res = await apiReq(
      post.visit_id != null ? `/api/visits/${post.visit_id}` : `/api/posts/${post.id}`,
      freshToken,
      { method: 'PATCH', body: JSON.stringify({ visibility: v }) },
    ).catch(() => null);
    if (res === null) {
      Alert.alert('Error', 'Could not change who can see this post. Please try again.');
      return;
    }
    setVisibility(v);
    setVisDraft(v);
  };

  const isFirstVisit = !isBadge && !!post.visit_id && Number(post.visit_ordinal) === 1;
  // First-visit callout is reserved for the classic 64 National Parks;
  // every other designation gets none.
  const isNationalParkFirstVisit = isFirstVisit && !!post.is_national_park;

  const showPark = !isBadge && !!post.park_name;
  const showWatermark = !isBadge && !!post.park_code;
  const goPark = () => {
    if (!post.park_code) return;
    const seed = post.park_name
      ? { name: post.park_name, states: post.park_states ?? '', imageUrl: post.park_image_url ?? null }
      : undefined;
    if (onParkPress) {
      onParkPress(post.park_code, seed);
    } else if (seed) {
      router.push({
        pathname: '/park/[id]',
        params: { id: post.park_code, name: seed.name, states: seed.states, imageUrl: seed.imageUrl ?? '' },
      } as never);
    } else {
      router.push(`/park/${post.park_code}` as never);
    }
  };
  // The bucket-list action at the end of the actions row: "+ Bucket list",
  // "On your list", or "✓ You've been" for a park you've visited (it can't be
  // bucket-listed: POST /api/visits would wipe the dated visit's
  // visited_date). Nothing on your own posts or badge posts.
  // A past trip posted later (written up from a stamp, or logged late) says
  // when it was, since the feed sorts by when it was posted.
  const tripLine = post.visit_date
    && new Date(post.created_at).getTime() - new Date(post.visit_date).getTime() > THROWBACK_MS
    ? `Visited ${fmtDate(post.visit_date, post.visit_date_precision ?? 'day')}`
    : null;
  const bucketState: 'been' | 'bucket' | null =
    isBadge || !post.park_code || isOwnPost ? null : post.viewer_visited ? 'been' : 'bucket';

  // The story: a headline (the visit's title), the caption as a
  // paragraph, the highlight set off as a pull quote. No "Highlight:" /
  // "Notes:" labels; the hierarchy does that work.
  const hasStory = !!(post.visit_title || editingCaption || currentCaption || (!isBadge && post.visit_highlight));
  const story = hasStory ? (
    <View style={styles.storyInner}>
      {post.visit_title ? <Text style={styles.title}>{post.visit_title}</Text> : null}
      {editingCaption ? (
        <View>
          <TextInput
            value={captionDraft}
            onChangeText={setCaptionDraft}
            multiline
            placeholder="Add a caption…"
            placeholderTextColor={C.inkMute}
            style={styles.captionInput}
          />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
            <TouchableOpacity accessibilityRole="button"
              onPress={handleSaveCaption}
              style={[styles.captionBtn, { backgroundColor: C.primary }]}
            >
              <Text style={{ fontSize: 13, fontWeight: '600', color: C.onPrimary }}>Save</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button"
              onPress={() => setEditingCaption(false)}
              style={[styles.captionBtn, { backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline }]}
            >
              <Text style={{ fontSize: 13, color: C.ink }}>Cancel</Text>
            </TouchableOpacity>
            <View style={styles.visPicker}>
              {VIS_ORDER.map(v => {
                const active = visDraft === v;
                return (
                  <TouchableOpacity
                    key={v}
                    onPress={() => setVisDraft(v)}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={VIS_TITLES[v]}
                    accessibilityState={{ selected: active }}
                    style={[styles.visPickerBtn, active && [styles.visPickerBtnActive, { borderColor: C.primary + '40' }]]}
                  >
                    <Ionicons name={VIS_ICONS[v]} size={13} color={active ? C.primary : C.inkMute} />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      ) : currentCaption ? (
        <Text style={styles.caption}>{currentCaption}</Text>
      ) : null}
      {!isBadge && post.visit_highlight ? (
        <View style={[styles.highlight, { borderLeftColor: C.primary + '66' }]}>
          <Text style={styles.highlightText}>{post.visit_highlight}</Text>
        </View>
      ) : null}
    </View>
  ) : null;

  // Visit posts, under the picture: the Visited date and ★ rating with a
  // hairline under them, then the story, the details line and notes, the
  // weather and activity chips, the crowd and trail meters, the hike card.
  // Only what was logged shows (v2.1.1 §2.1.1.1).
  const hasStrip = !isBadge && (!!post.visit_date || !!post.visit_rating);
  const hasFacts = !isBadge && (hasVisitDetails(post, { chips: true }) || !!post.visit_notes);
  const hasChips = !isBadge && hasVisitChips(post);
  const hasMeters = !isBadge && hasVisitMeters(post);
  // A hike with a route shows as a slide in the photos instead (RouteSlide);
  // one without keeps its stats card in the body.
  const hasRoute = !isBadge && hasVisitHike(post) && !!routeDrawing(post.visit_route_polyline, 100, 100, 0);
  const hasHike = !isBadge && hasVisitHike(post) && !hasRoute;
  const hasBody = !isBadge && (hasStory || hasFacts || hasChips || hasMeters || hasHike);
  const hasPicture = !isBadge && (hasPhotos || !!post.visit_id);
  // Nobody else sees a private post, so there's nothing to like, comment
  // on or share (v2.1.1 §2.1.1.5).
  const isPrivate = visibility === 'private';

  // Layout, top to bottom: who (header: name, then @handle · when ·
  // visibility), where (the park), the picture, then for visits the date
  // and rating, the story, chips and meters, then likes/comments. One left edge throughout, no
  // banner strips or colored card borders — the park in the header line
  // and the badge artwork itself are what tell the post types apart.
  return (
    <View style={styles.card}>
      {/* The park's stamp, big and faint, tilted and cropped by the card's
          top-right corner, behind everything else (first child = bottom of
          the stack). One ink, so it reads as an impression, not a sticker. */}
      {showWatermark && (
        <View style={[styles.watermark, { opacity: isDark ? 0.18 : 0.12 }]} pointerEvents="none">
          <ParkStamp
            parkCode={post.park_code ?? ''}
            name={post.park_name ?? ''}
            states={post.park_states ?? ''}
            colorIdx={stampSeed(post.park_code ?? 'xx')}
            size={160}
            rotated={false}
            inkColor={isDark ? '#F2EBDB' : '#1F3D2E'}
            idSuffix={`-wm-${post.id}`}
          />
        </View>
      )}

      {/* First visit to one of the National Parks: a solid band across the
          top. Opaque, so the watermark tucks under it cleanly. */}
      {isNationalParkFirstVisit && (
        <View style={[styles.firstBand, { backgroundColor: isDark ? '#2E231B' : '#F8E9DA' }]}>
          <Ionicons name="star" size={12} color={isDark ? '#D9733F' : '#C56B3D'} />
          <Text style={[styles.firstBandText, { color: isDark ? '#D9733F' : '#C56B3D' }]}>First visit</Text>
        </View>
      )}

      {/* Header */}
      {/* Who: avatar, then name (with the menu at the row's end) over
          "@handle · when · visibility" — two lines that match the avatar's
          height. The menu button's padding is pulled back with negative
          margins so it doesn't inflate the name row and push the handle
          line down. Where (the park) is its own full-width line under the
          whole header, below. Avatar and name link to the author. */}
      <View style={styles.cardHeader}>
        {/* VoiceOver gets the name button beside it instead (same place). */}
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.push(`/user/${post.clerk_user_id}` as never)}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        >
          <Avatar url={post.avatar_url} name={name} size={40} />
        </TouchableOpacity>
        <View style={styles.cardHeaderMeta}>
          <View style={styles.nameRow}>
            <TouchableOpacity
              style={styles.nameTap}
              activeOpacity={0.7}
              onPress={() => router.push(`/user/${post.clerk_user_id}` as never)}
              accessibilityRole="button"
              accessibilityLabel={name}
              accessibilityHint="Opens their profile"
            >
              <Text style={styles.authorName} numberOfLines={1}>{name}</Text>
              {post.author_is_admin ? <AdminStar /> : null}
            </TouchableOpacity>
            <View style={{ flex: 1 }} />
            <View style={styles.headerRight}>
          <MenuView
            onOpenMenu={() => setShowMenu(true)}
            onCloseMenu={() => setShowMenu(false)}
            onPressAction={({ nativeEvent }) => {
              switch (nativeEvent.event) {
                case 'edit-visit':
                  router.push(`/(modals)/log-visit?visitId=${post.visit_id}&postId=${post.id}` as never);
                  break;
                case 'log-visit':
                  // A NEW visit to this same park — not the one this post is
                  // already about. Same park/name/states/image handoff
                  // park/[id].tsx's own logVisitParams uses, so the modal's
                  // "Where" step renders filled in immediately instead of
                  // waiting on its own parks fetch.
                  router.push({
                    pathname: '/(modals)/log-visit',
                    params: {
                      parkCode: post.park_code ?? '',
                      parkName: post.park_name ?? '',
                      parkStates: post.park_states ?? '',
                      parkImageUrl: post.park_image_url ?? '',
                    },
                  } as never);
                  break;
                case 'edit-caption':
                  setCaptionDraft(currentCaption ?? '');
                  setVisDraft(visibility ?? 'public');
                  setEditingCaption(true);
                  break;
                case 'vis-public':
                case 'vis-friends':
                case 'vis-private':
                  handleChangeVisibility(nativeEvent.event.slice(4) as (typeof VIS_ORDER)[number]);
                  break;
                case 'delete':
                  handleDelete();
                  break;
                case 'report':
                  setShowReportSheet(true);
                  break;
                case 'block':
                  handleBlock();
                  break;
                case 'add-friend':
                  handleAddFriend();
                  break;
              }
            }}
            actions={isOwnPost ? [
              ...(post.visit_id != null ? [{ id: 'edit-visit', title: 'Edit visit', image: 'pencil', imageColor: menuInk }] : []),
              // A separate, NEW visit to this park — distinct from editing
              // the one above. Own posts can be about a park you'd happily
              // log again (e.g. a badge post, or a return trip).
              ...(post.park_code ? [{ id: 'log-visit', title: 'Log a visit here', image: 'calendar.badge.plus', imageColor: menuInk }] : []),
              { id: 'edit-caption', title: 'Edit caption', image: 'text.bubble', imageColor: menuInk },
              {
                id: 'visibility',
                title: 'Change visibility',
                subtitle: VIS_TITLES[(visibility ?? 'public') as (typeof VIS_ORDER)[number]] ?? 'Public',
                image: visibility === 'private' ? 'lock' : visibility === 'friends' ? 'person.2' : 'globe',
                imageColor: menuInk,
                subactions: VIS_ORDER.map(v => ({
                  id: `vis-${v}`,
                  title: VIS_TITLES[v],
                  image: v === 'private' ? 'lock' : v === 'friends' ? 'person.2' : 'globe',
                  imageColor: menuInk,
                  state: (visibility ?? 'public') === v ? 'on' as const : 'off' as const,
                })),
              },
              { id: 'delete', title: 'Delete post', image: 'trash', imageColor: MENU_DESTRUCTIVE, attributes: { destructive: true } },
            ] : [
              // Bucket-listing is the pill at the end of the actions row.
              ...(post.park_code ? [{ id: 'log-visit', title: 'Log a visit here', image: 'calendar.badge.plus', imageColor: menuInk }] : []),
              ...(!post.is_friend_post ? [{
                id: 'add-friend',
                title: friendAdded ? 'Friend request sent' : 'Add friend',
                image: friendAdded ? 'person.badge.checkmark' : 'person.badge.plus',
                imageColor: menuInk,
                attributes: { disabled: friendAdded },
              }] : []),
              { id: 'report', title: reported ? 'Reported' : 'Report post', image: 'flag', imageColor: MENU_DESTRUCTIVE, attributes: { destructive: true, disabled: reported } },
              { id: 'block', title: 'Block user', image: 'person.crop.circle.badge.xmark', imageColor: MENU_DESTRUCTIVE, attributes: { destructive: true } },
            ]}
          >
            <TouchableOpacity
              hitSlop={8}
              style={[styles.menuBtn, showMenu && [styles.menuBtnActive, { backgroundColor: C.primary + '14' }]]}
              accessibilityRole="button"
              accessibilityLabel="Post options"
            >
              <Ionicons name="ellipsis-horizontal" size={18} color={showMenu ? C.primary : C.inkSoft} />
            </TouchableOpacity>
          </MenuView>
            </View>
          </View>
          {/* "@dan · 2d · 🔒 Only you" — Friends posts say "Friends" after
              their icon; public posts show just the globe. */}
          <View style={styles.handleRow}>
            <Text style={styles.handleText} numberOfLines={1}>
              {post.username ? `@${post.username} · ` : ''}
              {relTime(post.created_at)}
              {tripLine ? ` · ${tripLine}` : ''}
              {visibility != null ? ' ·' : ''}
            </Text>
            {visibility != null && (
              <View
                style={styles.handleVis}
                accessible
                accessibilityLabel={VIS_TITLES[visibility as (typeof VIS_ORDER)[number]] ?? 'Public'}
              >
                <Ionicons
                  name={VIS_ICONS[visibility] ?? VIS_ICONS.public}
                  size={11}
                  color={C.inkMute}
                  style={{ opacity: 0.75 }}
                />
                {VIS_LABELS[visibility] ? <Text style={styles.handleVisText}>{VIS_LABELS[visibility]}</Text> : null}
              </View>
            )}
          </View>
        </View>
      </View>

      {/* Where. The park name is the most important thing on the card, so
          it gets its own full-width line under the header — from the
          card's left edge, under the avatar, out to the right edge — and
          wraps to a second line before it ever truncates. */}
      {showPark && (
        <View style={styles.parkLine}>
          <TouchableOpacity style={styles.parkLineTap} activeOpacity={0.7} onPress={goPark} accessibilityRole="button" accessibilityHint="Opens the park's page">
            {/* flex-start, not center — with a wrapped 2-line name, centering
                the icon against the whole block floats it at mid-height;
                flex-start plus a small nudge sits it beside the first line's
                cap height instead, where a leading pin belongs. */}
            <Ionicons name="location" size={14} color={C.primary} style={styles.parkPin} />
            <Text style={[styles.parkText, { color: C.primary }]} numberOfLines={2}>
              {post.park_name}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <View>
      {/* Badge posts: the story, then the badge artwork */}
      {isBadge && story ? <View style={styles.story}>{story}</View> : null}
      {isBadge && post.badge_id && (
        <View style={styles.padH}>
          <BadgePostBody badgeId={post.badge_id} />
        </View>
      )}

      {/* Picture — the photos, or the park's own image for a photo-less visit */}
      {!isBadge && !hasPhotos && !hasRoute && !!post.visit_id && (
        <View style={styles.padH}>
          <ParkHeroBanner post={post} onPress={post.park_code ? goPark : undefined} />
        </View>
      )}
      {/* Same 16pt inset as the text, so the photo, the rating and the
          bucket-list pill all end on one right edge. */}
      {!isBadge && (hasPhotos || hasRoute) && (
        <View style={styles.photoInset}>
          <PhotoCarousel
            photos={hasPhotos ? photos : []}
            parkCode={post.park_code}
            route={hasRoute ? size => <RouteSlide post={post} size={size} /> : null}
          />
        </View>
      )}

      {/* Visited date and ★ rating — the first thing under the picture */}
      {hasStrip && (
        <View style={styles.statsStrip}>
          <VisitStatsStrip visit={post} meters={false} />
        </View>
      )}
      {hasStrip && hasBody && <View style={styles.stripDivider} />}

      {/* Skip the wrapper entirely when there's nothing to show — a padded
          empty View still takes up its own padding-height. */}
      {hasBody && (
        <View style={[styles.body, { paddingTop: hasStrip ? 14 : hasPicture ? 16 : 0 }]}>
          {story}
          {hasFacts && <VisitFacts visit={post} chips hike={false} />}
          {hasChips && <VisitChips visit={post} inset={16} />}
          {hasMeters && <VisitMeters visit={post} />}
          {hasHike && <VisitHike visit={post} />}
        </View>
      )}

      {/* Action row — extra bottom padding when it's the last row in the card */}
      {!isPrivate && (
      <View style={styles.actionRow}>
        <TouchableOpacity
          onPress={handleLike}
          onLongPress={() => { if (likeCount > 0) setShowLikers(true); }}
          onPressIn={() => growIn(likeScale)}
          onPressOut={() => growOut(likeScale)}
          delayLongPress={300}
          activeOpacity={0.7}
          hitSlop={6}
          style={likeCount > 0 ? styles.actionAfterCount : styles.actionAfterIcon}
          accessibilityRole="button"
          accessibilityLabel="Like"
          accessibilityState={{ selected: liked }}
          accessibilityValue={likeCount > 0 ? { text: likeCount === 1 ? '1 like' : `${likeCount.toLocaleString()} likes` } : undefined}
          accessibilityActions={likeCount > 0 ? [{ name: 'likers', label: 'See who liked it' }] : undefined}
          onAccessibilityAction={e => { if (e.nativeEvent.actionName === 'likers') setShowLikers(true); }}
        >
          <Animated.View style={[styles.actionBtn, { transform: [{ scale: likeScale }] }]}>
            <PostActionIcon
              name="heart"
              scale={HEART_SCALE}
              color={liked ? C.liked : C.inkSoft}
              fill={liked ? C.liked : 'none'}
            />
            {likeCount > 0 && (
              <Text style={[styles.actionBtnText, liked && { color: C.liked }]}>
                {likeCount.toLocaleString()}
              </Text>
            )}
          </Animated.View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => { setCommentFocus(commentCount === 0); setShowComments(true); }}
          onPressIn={() => growIn(commentScale)}
          onPressOut={() => growOut(commentScale)}
          activeOpacity={0.7}
          hitSlop={6}
          style={commentCount > 0 ? styles.actionAfterCount : styles.actionAfterIcon}
          accessibilityRole="button"
          accessibilityLabel="Comments"
          accessibilityValue={commentCount > 0 ? { text: commentCount === 1 ? '1 comment' : `${commentCount.toLocaleString()} comments` } : undefined}
        >
          <Animated.View style={[styles.actionBtn, { transform: [{ scale: commentScale }] }]}>
            <PostActionIcon name="comment" scale={BUBBLE_SCALE} color={C.inkSoft} />
            {commentCount > 0 && (
              <Text style={styles.actionBtnText}>
                {commentCount.toLocaleString()}
              </Text>
            )}
          </Animated.View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={async () => {
            // Universal Link — opens the app if installed, web fallback otherwise
            try {
              await Share.share({ message: `Check out this post on ParkQuest! ${postUrl(post)}` });
            } catch {
              // user dismissed the share sheet
            }
          }}
          onPressIn={() => growIn(shareScale)}
          onPressOut={() => growOut(shareScale)}
          activeOpacity={0.7}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Share post"
        >
          <Animated.View style={[styles.actionBtn, { transform: [{ scale: shareScale }] }]}>
            <PostActionIcon name="share" scale={BUBBLE_SCALE} color={C.inkSoft} />
          </Animated.View>
        </TouchableOpacity>

        <View style={{ flex: 1 }} />

        {bucketState === 'been' ? (
          <View style={styles.beenTag} accessible accessibilityLabel="You've been to this park">
            <Ionicons name="checkmark" size={14} color={C.inkMute} />
            <Text style={styles.beenText}>You've been</Text>
          </View>
        ) : bucketState === 'bucket' ? (
          <TouchableOpacity
            onPress={handleToggleBucketList}
            disabled={bucketBusy}
            activeOpacity={0.7}
            style={[styles.bucketPill, { backgroundColor: bucketListed ? 'rgba(224,164,74,0.16)' : C.surfaceAlt }]}
            accessibilityRole="button"
            accessibilityLabel={bucketListed ? 'On your bucket list. Remove' : 'Add park to bucket list'}
          >
            <Ionicons name={bucketListed ? 'bookmark' : 'add'} size={14} color={bucketListed ? C.bucket : C.ink} />
            <Text style={[styles.bucketText, { color: bucketListed ? C.bucket : C.ink }]}>
              {bucketListed ? 'On your list' : 'Bucket list'}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
      )}

      {/* Likers sheet */}
      {showLikers && !isPrivate && (
        <LikersSheet
          postId={post.id}
          onClose={() => setShowLikers(false)}
        />
      )}

      {/* The newest comment, "View all N comments" under it when there's
          more than one, then "Add a comment…". */}
      {!isPrivate && (
      <View style={styles.previewPanel}>
        {commentCount > 0 && previewComments.map(c => {
          const cname = c.display_name ?? c.username ?? 'Explorer';
          const isTruncated = c.content.length > 100;
          return (
            <TouchableOpacity
              key={c.id}
              onPress={() => setShowComments(true)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityHint="Opens the comments"
            >
              <Text style={styles.previewCommentText} numberOfLines={2}>
                <Text
                  style={styles.previewCommentAuthor}
                  onPress={() => router.push(`/user/${c.user_id}` as never)}
                  suppressHighlighting
                >
                  {cname}{' '}
                </Text>
                {isTruncated ? `${c.content.slice(0, 100)}…` : c.content}
              </Text>
            </TouchableOpacity>
          );
        })}
        {commentCount > 1 && (
          <TouchableOpacity onPress={() => setShowComments(true)} activeOpacity={0.7} style={styles.viewAllBtn} accessibilityRole="button">
            <Text style={styles.viewAllText}>{`View all ${commentCount} comments`}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.addComment}
          activeOpacity={0.7}
          onPress={() => { setCommentFocus(true); setShowComments(true); }}
          accessibilityRole="button"
          accessibilityLabel="Add a comment"
        >
          <Avatar url={myAvatarUrl} name={myName} size={34} />
          <View style={styles.addCommentField}>
            <Text style={styles.addCommentText}>Add a comment…</Text>
          </View>
        </TouchableOpacity>
      </View>
      )}

      {/* Comments sheet */}
      {showComments && (
        <CommentsSheet
          postId={post.id}
          commentCount={commentCount}
          myUserId={myUserId}
          myAvatarUrl={myAvatarUrl}
          myName={myName}
          initialRows={allComments}
          focusInput={commentFocus}
          onCountChange={delta => setCommentDelta(prev => prev + delta)}
          onClose={() => { setShowComments(false); setCommentFocus(false); }}
        />
      )}

      {/* Report sheet */}
      {showReportSheet && (
        <ReportSheet
          targetType="post"
          targetId={post.id}
          onClose={() => setShowReportSheet(false)}
          onSubmitted={() => {
            setReported(true);
            Alert.alert('Report submitted', "Thanks — we'll review this.");
            // Wait for the sheet's own close animation so we don't unmount
            // this card (and its Modal) mid-animation.
            setTimeout(() => onDelete?.(post.id), 250);
          }}
        />
      )}
      </View>
    </View>
  );
}

export const PostCard = memo(PostCardImpl);

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Carousel
  carouselCounter: {
    position: 'absolute', top: 10, right: 10,
    backgroundColor: 'rgba(20,17,12,0.60)',
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 100,
  },
  carouselCounterText: {
    color: '#FFFBF1', fontSize: 13, fontWeight: '500',
  },
  carouselDots: {
    position: 'absolute', bottom: 14,
    width: '100%', flexDirection: 'row', justifyContent: 'center', gap: 5,
  },
  carouselDot: { height: 6, borderRadius: 4 },
  carouselDotActive: { width: 22, backgroundColor: '#FFFBF1' },
  carouselDotInactive: { width: 6, backgroundColor: 'rgba(255,251,241,0.50)' },
  carouselNav: {
    position: 'absolute', top: '50%', marginTop: -18,
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
  },
  carouselNavBtn: {
    flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center',
  },

  // Likers sheet
  sheetBackdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    backgroundColor: C.surface,
    borderTopLeftRadius: 18, borderTopRightRadius: 18,
    paddingTop: 8, paddingBottom: 34,
  },
  sheetHandle: {
    alignSelf: 'center', width: 36, height: 4, borderRadius: 2,
    backgroundColor: C.hairline, marginBottom: 10,
  },
  sheetTitle: {
    textAlign: 'center', fontSize: 13, fontWeight: '700',
    color: C.inkMute, letterSpacing: 1.2,
    paddingBottom: 10, borderBottomWidth: 0.5, borderBottomColor: C.hairlineSoft,
  },
  sheetEmpty: {
    textAlign: 'center', fontSize: 13, color: C.inkMute, padding: 24,
  },
  likerRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 18, paddingVertical: 10,
  },
  likerName: { fontSize: 14, fontWeight: '600', color: C.ink },
  likerSub: { fontSize: 13, color: C.inkMute, marginTop: 1 },

  reportReasonRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 18, paddingVertical: 13,
    borderBottomWidth: 0.5, borderBottomColor: C.hairlineSoft,
  },
  reportReasonText: { fontSize: 14, color: C.ink, fontWeight: '500' },
  reportDetailsInput: {
    marginHorizontal: 18, marginTop: 12, minHeight: 64,
    fontSize: 14, color: C.ink, textAlignVertical: 'top',
    backgroundColor: C.hairlineSoft, borderRadius: 10, padding: 12,
  },
  reportSubmitBtn: {
    marginHorizontal: 18, marginTop: 16, marginBottom: 8,
    borderRadius: 12, paddingVertical: 13,
    alignItems: 'center', justifyContent: 'center',
  },
  reportSubmitText: { fontSize: 14, fontWeight: '700', color: '#FFFBF1' },

  // Park hero (photo-less visits)
  parkHero: {
    borderRadius: 14, overflow: 'hidden',
    height: 180,
    justifyContent: 'flex-end',
  },
  parkHeroContent: {
    padding: 14,
  },
  parkHeroName: {
    fontSize: 19, fontWeight: '800', color: '#FFFBF1',
    letterSpacing: -0.3, lineHeight: 23,
  },
  parkHeroStates: {
    fontSize: 13, color: 'rgba(255,251,241,0.72)',
    marginTop: 3, fontWeight: '500',
  },

  // Badge row
  badgeRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    padding: 14, marginBottom: 14, borderRadius: 14,
    backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline,
  },
  badgeText: { flex: 1, minWidth: 0, gap: 3 },
  badgeName: {
    fontWeight: '700', fontSize: 16, color: C.ink, letterSpacing: -0.2, lineHeight: 21,
  },
  badgeMeta: {
    fontSize: 13, color: C.inkMute, lineHeight: 18,
  },

  // Story
  story: { paddingHorizontal: 16, paddingBottom: 12 },
  storyInner: { gap: 6 },
  title: {
    fontSize: 17, fontWeight: '800', color: C.ink, letterSpacing: -0.2, lineHeight: 22,
  },
  highlight: {
    borderLeftWidth: 2, paddingLeft: 10, marginTop: 2,
  },
  highlightText: {
    fontSize: 14, color: C.inkSoft, lineHeight: 20, fontStyle: 'italic',
  },

  // Natural-width stats spread edge to edge; each Stat aligns its own
  // label under its value (left / center / right, see VisitStatsStrip).
  statsStrip: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    // The hairline under this row (stripDivider, or actionRow's top border
    // when nothing else was logged) sits right at its bottom edge, so
    // matching top/bottom keeps the gap even on both sides.
    paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14,
  },
  stripDivider: { height: 0.5, marginHorizontal: 16, backgroundColor: C.hairlineSoft },
  // Story, details, chips, meters, hike card: one left edge, 12 apart.
  body: { paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
  stat: { gap: 1 },
  statValueRow: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 20 },
  statValue: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: C.ink },
  statLabel: { fontSize: 12, fontWeight: '500', color: C.inkMute },
  details: { fontSize: 13.5, color: C.inkSoft, lineHeight: 20 },
  detailsLink: { fontWeight: '600', color: C.ink },
  notes: { fontSize: 14, color: C.ink, lineHeight: 21 },

  // Comments
  previewPanel: {
    paddingHorizontal: 16, paddingTop: 4, paddingBottom: 14, gap: 8,
  },
  viewAllBtn: {
    alignSelf: 'flex-start', marginTop: -2,
  },
  viewAllText: {
    fontSize: 14, color: C.inkMute,
  },
  previewCommentText: {
    fontSize: 14, color: C.inkSoft, lineHeight: 19,
  },
  previewCommentAuthor: {
    fontWeight: '700', fontSize: 14, color: C.ink,
  },
  // Your avatar and the field are both 34pt.
  addComment: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 2 },
  addCommentField: {
    flex: 1, minHeight: 34, paddingVertical: 4, borderRadius: 17, justifyContent: 'center',
    paddingHorizontal: 14, backgroundColor: C.surfaceAlt,
  },
  addCommentText: { fontSize: 13, color: C.inkMute },
  commentsSheet: {
    backgroundColor: C.surface,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    paddingTop: 8,
  },
  commentsSheetHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 18, paddingTop: 4, paddingBottom: 12,
  },
  commentsSheetTitle: {
    fontSize: 13, fontWeight: '700', color: C.inkMute, letterSpacing: 1.4,
  },
  commentRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    paddingHorizontal: 18, paddingVertical: 10,
  },
  commentInlineText: {
    fontSize: 13.5, color: C.ink, lineHeight: 19, flexShrink: 1,
  },
  commentAuthor: { fontWeight: '700', fontSize: 13.5, color: C.ink },
  commentMore: { fontSize: 13.5, color: C.inkMute, fontWeight: '600' },
  commentTime: {
    fontSize: 13, color: C.inkMute, letterSpacing: 0.3,
  },
  commentInput: {
    flexDirection: 'row', alignItems: 'center',
    gap: 9, paddingHorizontal: 18, paddingVertical: 10,
  },
  commentInputInner: {
    flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 34,
    backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline,
    borderRadius: 17, paddingLeft: 13, paddingRight: 3,
  },
  commentTextInput: {
    flex: 1, fontSize: 13, color: C.ink,
    paddingVertical: 8, textAlignVertical: 'center',
  },
  commentSend: {
    width: 28, height: 28, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
  },
  commentCharCount: {
    fontSize: 13, color: C.inkMute, paddingHorizontal: 4,
  },
  commentEditInput: {
    flex: 1, backgroundColor: C.surfaceAlt, borderRadius: 12,
    borderTopLeftRadius: 4, padding: 8, paddingHorizontal: 11,
    borderWidth: 0.5, borderColor: C.hairline,
  },

  // Card
  card: {
    backgroundColor: C.surface, borderRadius: 22,
    borderWidth: 0.5, borderColor: C.hairline,
    overflow: 'hidden', marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12,
  },
  cardHeaderMeta: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  nameTap: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  authorName: { fontWeight: '700', fontSize: 15, lineHeight: 20, color: C.ink, flexShrink: 1 },
  handleRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  handleText: { fontSize: 13, lineHeight: 17, color: C.inkMute, flexShrink: 1 },
  handleVis: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  handleVisText: { fontSize: 13, lineHeight: 17, color: C.inkMute },
  // Pulled up a touch toward the header it belongs to; the first-visit
  // row / story below keep their own spacing.
  parkLine: { paddingHorizontal: 16, marginTop: -4, paddingBottom: 12 },
  parkLineTap: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  parkPin: { marginTop: 3 },
  parkText: { flex: 1, fontSize: 15, fontWeight: '600', lineHeight: 20, letterSpacing: -0.1 },
  watermark: {
    position: 'absolute', top: -30, right: -36,
    transform: [{ rotate: '-14deg' }],
  },
  // Pulled out over the card's 0.5pt border: laid out inside it, the band
  // left a thin rim of the card's surface (and the stamp) around its top
  // edge that read like a glass edge.
  firstBand: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: -0.5, marginHorizontal: -0.5,
    paddingHorizontal: 16.5, paddingTop: 8.5, paddingBottom: 8,
    borderBottomWidth: 0.5, borderBottomColor: C.hairline,
  },
  firstBandText: { fontSize: 12.5, fontWeight: '700' },
  // Negative vertical margin cancels menuBtn's padding so the 30pt button
  // doesn't make the name row taller than its text.
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 2, marginVertical: -6 },
  // 32pt round target; it sits over the watermark, so it keeps a solid icon.
  menuBtn: {
    width: 32, height: 32, borderRadius: 16, marginRight: -4,
    alignItems: 'center', justifyContent: 'center',
  },
  menuBtnActive: {},
  caption: {
    fontSize: 15, color: C.ink, lineHeight: 22,
  },
  captionInput: {
    minHeight: 80, padding: 10, borderRadius: 8,
    borderWidth: 0.5, borderColor: C.hairline,
    fontSize: 15, color: C.ink, lineHeight: 22,
    backgroundColor: C.surface,
  },
  captionBtn: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8,
  },
  visPicker: {
    flexDirection: 'row', gap: 2, marginLeft: 'auto',
    backgroundColor: C.surfaceAlt, borderRadius: 8,
    borderWidth: 0.5, borderColor: C.hairline, padding: 2,
  },
  visPickerBtn: {
    width: 26, height: 24, borderRadius: 6,
    alignItems: 'center', justifyContent: 'center',
  },
  visPickerBtnActive: {
    backgroundColor: C.surface,
    borderWidth: 0.5,
  },
  padH: { paddingHorizontal: 16 },
  photoInset: { marginHorizontal: 16, borderRadius: 16, overflow: 'hidden' },
  // Clear of the carousel's dots, which sit 14 from the bottom.
  routeStats: { position: 'absolute', left: 22, right: 22, bottom: 36, flexDirection: 'row', gap: 28 },
  routeStatValue: { color: ROUTE_INK, fontSize: 20, fontWeight: '700' },
  routeStatLabel: { color: 'rgba(255,251,241,0.72)', fontSize: 12.5, fontWeight: '600', marginTop: 2 },
  // Instagram's spacing, measured from the ink: an icon sits 18 from the next
  // one, a count 6 after its icon and 13 before the next, so the row only
  // stretches by the count's own width.
  actionRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 6,
    borderTopWidth: 0.5, borderTopColor: C.hairlineSoft,
  },
  bucketPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingVertical: 6, paddingLeft: 10, paddingRight: 12, borderRadius: 100,
  },
  bucketText: { fontSize: 13, fontWeight: '700' },
  // No pill: its right edge lines up with the photo and the rating.
  beenTag: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6 },
  beenText: { fontSize: 13, fontWeight: '700', color: C.inkMute },
  actionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6,
  },
  actionAfterIcon: { marginRight: 18 },
  actionAfterCount: { marginRight: 13 },
  actionBtnText: {
    fontSize: 14, fontWeight: '600', color: C.inkSoft, fontVariant: ['tabular-nums'],
  },
});
