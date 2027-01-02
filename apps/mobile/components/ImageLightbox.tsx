import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, FlatList, ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions,
} from 'react-native';
import { openPage } from '@/lib/openPage';
import { Text } from '@/components/Text';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { GlassButton } from '@/components/GlassButton';
import { npsImage } from '@/lib/npsImage';
import { useScreenReader } from '@/lib/a11y';
import Reanimated, {
  Easing as REasing, useSharedValue, useAnimatedStyle, withTiming, type SharedValue,
} from 'react-native-reanimated';

// The photo's frame, from the viewer's current size: kept live, since an
// iPad window changes size (rotation, Split View, Stage Manager) and a
// launch-time size left pages, taps, and zoom misplaced after one.
type Frame = { W: number; H: number; FRAME_W: number; FRAME_H: number; FRAME_LEFT: number; FRAME_TOP: number };
function frameFor(W: number, H: number): Frame {
  const FRAME_W = W * 0.9;
  const FRAME_H = H * 0.75;
  return { W, H, FRAME_W, FRAME_H, FRAME_LEFT: W * 0.05, FRAME_TOP: (H - FRAME_H) / 2 };
}
const ARROW_FADE_DELAY = 2500;
// Opening and closing (Dan, Dec 5: it used to pop in and out).
const OPEN_MS = 240;
const CLOSE_MS = 220;
// The photo strip at the bottom.
const THUMB_W = 60;
const THUMB_H = 44;
const THUMB_GAP = 6;
const THUMB_PAD = 16;

export interface LightboxImage {
  url: string;
  title?: string | null;
  /** A button under the picture, e.g. a webcam's page on nps.gov. */
  link?: { label: string; url: string };
  /** A webcam's picture, replaced within minutes: shown as it is, and not saved. */
  live?: boolean;
}

// ── Single page — owns its own zoom/pan so pinching one image never affects
// its neighbors, and un-zooms itself the moment it's swiped off-screen ───────

function LightboxPage({
  image, frame, active, drag, onRequestClose, onDragChange, onZoomChange, onTouch, onToggleChrome,
}: {
  image: LightboxImage;
  frame: Frame;
  active: boolean;
  /** 0–1, how far a swipe-to-close has pulled; the backdrop dims with it. */
  drag: SharedValue<number>;
  /** dir: which way the photo leaves (1 down, -1 up); none for the close button. */
  onRequestClose: (dir?: number) => void;
  onDragChange: (dragging: boolean) => void;
  onZoomChange: (zoomed: boolean) => void;
  onTouch: () => void;
  onToggleChrome: () => void;
}) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const [zoomed, setZoomed] = useState(false);
  const naturalSize = useRef<{ w: number; h: number } | null>(null);
  const { W, H, FRAME_W, FRAME_H, FRAME_LEFT, FRAME_TOP } = frame;

  // Swiped away — snap back to a clean 1x for next time this page is visible.
  useEffect(() => {
    if (active) return;
    scale.value = withTiming(1);
    savedScale.value = 1;
    translateX.value = withTiming(0);
    translateY.value = withTiming(0);
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
    if (zoomed) { setZoomed(false); onZoomChange(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const imageRect = useCallback(() => {
    const n = naturalSize.current;
    if (!n || !n.w || !n.h) {
      return { left: FRAME_LEFT, top: FRAME_TOP, right: FRAME_LEFT + FRAME_W, bottom: FRAME_TOP + FRAME_H };
    }
    const fit = Math.min(FRAME_W / n.w, FRAME_H / n.h);
    const dispW = n.w * fit;
    const dispH = n.h * fit;
    const left = FRAME_LEFT + (FRAME_W - dispW) / 2;
    const top = FRAME_TOP + (FRAME_H - dispH) / 2;
    return { left, top, right: left + dispW, bottom: top + dispH };
  }, [FRAME_W, FRAME_H, FRAME_LEFT, FRAME_TOP]);

  const handleTapAt = useCallback((x: number, y: number) => {
    const r = imageRect();
    const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    // On the image: toggle the chrome (arrows/close/dots) instead of closing.
    if (inside) { onToggleChrome(); return; }
    if (zoomed) return; // must un-zoom first — a stray tap shouldn't dismiss a zoomed-in view
    onRequestClose();
  }, [zoomed, imageRect, onRequestClose, onToggleChrome]);

  const resetZoom = useCallback(() => {
    scale.value = withTiming(1);
    translateX.value = withTiming(0);
    translateY.value = withTiming(0);
    savedScale.value = 1;
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
    setZoomed(false);
    onZoomChange(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onZoomChange]);

  // A zoom's offsets belong to the old window size: start fresh at 1x.
  const sized = useRef(false);
  useEffect(() => {
    if (!sized.current) { sized.current = true; return; }
    resetZoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, H]);

  // Pinch zooms around the spot between your fingers, like the double tap
  // (Dan, Dec 5), and moving both fingers pans. The photo point under the
  // fingers at the start stays under them: scale is center-origin, so with
  // d the fingers' offset from center, translate = d - scale * q, where q
  // is that point in the photo's own unscaled coordinates.
  const pinchStart = useRef({ q: { x: 0, y: 0 } });
  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .onStart(e => {
      const s0 = savedScale.value;
      pinchStart.current.q = {
        x: (e.focalX - W / 2 - translateX.value) / s0,
        y: (e.focalY - H / 2 - translateY.value) / s0,
      };
    })
    .onUpdate(e => {
      const s = Math.min(Math.max(savedScale.value * e.scale, 1), 5);
      const { q } = pinchStart.current;
      scale.value = s;
      translateX.value = e.focalX - W / 2 - s * q.x;
      translateY.value = e.focalY - H / 2 - s * q.y;
      onTouch();
    })
    .onEnd(() => {
      if (scale.value <= 1.02) {
        resetZoom();
      } else {
        savedScale.value = scale.value;
        savedTranslateX.value = translateX.value;
        savedTranslateY.value = translateY.value;
        setZoomed(true);
        onZoomChange(true);
      }
    });

  // One finger only: two-finger moves belong to the pinch above.
  const pan = Gesture.Pan()
    .enabled(zoomed)
    .maxPointers(1)
    .runOnJS(true)
    .onStart(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    })
    .onUpdate(e => {
      translateX.value = savedTranslateX.value + e.translationX;
      translateY.value = savedTranslateY.value + e.translationY;
      onTouch();
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  // Swipe up OR down (only while un-zoomed) closes the lightbox — either
  // direction reads as "pull this away", not just down. The image follows
  // the finger so the dismissal reads as a drag, then snaps back if the pull
  // wasn't decisive. activeOffsetY/failOffsetX keep horizontal swipes flowing
  // to the pager FlatList untouched.
  const dismissPan = Gesture.Pan()
    .enabled(!zoomed)
    .maxPointers(1)
    .activeOffsetY([-20, 20])
    .failOffsetX([-15, 15])
    .runOnJS(true)
    .onStart(() => onDragChange(true))
    .onUpdate(e => {
      translateY.value = e.translationY;
      drag.value = Math.min(1, Math.abs(e.translationY) / 400);
    })
    .onEnd(e => {
      if (Math.abs(e.translationY) > 120 || Math.abs(e.velocityY) > 800) {
        // Keep going the way it was thrown while everything else fades.
        const dir = Math.sign(e.translationY || e.velocityY) || 1;
        translateY.value = withTiming(dir * H * 0.6, { duration: CLOSE_MS, easing: REasing.out(REasing.quad) });
        onRequestClose(dir);
      } else {
        translateY.value = withTiming(0);
        drag.value = withTiming(0);
        onDragChange(false);
      }
    });

  // Double-tap toggles zoom: zoomed in → restore the default 1x view;
  // un-zoomed → zoom to 2.5x keeping the tapped spot under the finger.
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .runOnJS(true)
    .onEnd((e, success) => {
      if (!success) return;
      if (zoomed) {
        resetZoom();
      } else {
        const r = imageRect();
        if (e.x < r.left || e.x > r.right || e.y < r.top || e.y > r.bottom) return;
        const s = 2.5;
        // Scale is center-origin: a point at offset d from center lands at
        // d*s, so translating by -d*(s-1) keeps the tapped point stationary.
        const dx = e.x - W / 2;
        const dy = e.y - (FRAME_TOP + FRAME_H / 2);
        scale.value = withTiming(s);
        translateX.value = withTiming(-dx * (s - 1));
        translateY.value = withTiming(-dy * (s - 1));
        savedScale.value = s;
        savedTranslateX.value = -dx * (s - 1);
        savedTranslateY.value = -dy * (s - 1);
        setZoomed(true);
        onZoomChange(true);
      }
      onTouch();
    });

  const tap = Gesture.Tap()
    .runOnJS(true)
    .maxDuration(250)
    .onEnd((e, success) => {
      if (!success) return;
      handleTapAt(e.x, e.y);
    });

  const composed = Gesture.Simultaneous(pinch, pan, dismissPan, Gesture.Exclusive(doubleTap, tap));

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={composed}>
      <View style={[styles.page, { width: W }]} accessible accessibilityRole="image" accessibilityLabel={image.title || 'Photo'}>
        <Reanimated.View style={[{ width: FRAME_W, height: FRAME_H }, animatedStyle]}>
          <Image
            source={{ uri: image.live ? image.url : npsImage(image.url) }}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            cachePolicy={image.live ? 'memory' : 'memory-disk'}
            onLoad={e => { naturalSize.current = { w: e.source.width, h: e.source.height }; }}
          />
        </Reanimated.View>
      </View>
    </GestureDetector>
  );
}

// ── Lightbox ──────────────────────────────────────────────────────────────────

// Rendered ONLY by lib/imageLightbox's ImageLightboxHost (mounted once at
// the app root, see _layout.tsx) — never call this directly from a screen.
// Use openImageLightbox() instead. This used to be a self-contained
// component any screen rendered inline via a real RN <Modal>, but multi-
// touch gestures (pinch) don't reliably register inside a Modal on iOS —
// confirmed by two failed attempts to force it to work there (missing
// registration, then a nested GestureHandlerRootView that flashed the
// whole screen black and crashed). Hosting this at the true app root
// instead sidesteps the Modal problem entirely and, as a side effect, also
// isn't clipped by whatever overflow:hidden ancestor the triggering screen
// happens to have (e.g. PostCard's own card wrapper).
export function ImageLightboxView({
  images, initialIndex = 0, onClose, loop = true,
}: {
  images: LightboxImage[];
  initialIndex?: number;
  // Called with whichever image was on screen when the lightbox closed, so a
  // caller with its own carousel (e.g. PostCard) can stay in sync instead of
  // resetting to wherever it was before the lightbox opened.
  onClose: (index: number) => void;
  // Photos wrap around, except the ones being added to a visit, which stop
  // at each end.
  loop?: boolean;
}) {
  const insets = useSafeAreaInsets();
  // The viewer's own measured size. The list pages by its real width, so a
  // window size that lags behind it (an iPad turned to landscape) left the
  // photo off center with half of the next one showing. The window's size is
  // only a first guess, until the viewer is laid out.
  const win = useWindowDimensions();
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const { width: W, height: H } = measured ?? win;
  const frame = useMemo(() => frameFor(W, H), [W, H]);
  const [idx, setIdx] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);
  const listRef = useRef<FlatList<LightboxImage>>(null);
  const n = images.length;
  const wraps = loop && n > 1;
  const idxRef = useRef(idx);
  idxRef.current = idx;
  // Reads the index at call time (not whatever `idx` a stale closure captured),
  // so it reports the last-viewed image regardless of which handler fires.
  const handleClose = useCallback(() => onClose(idxRef.current), [onClose]);

  // Opening: the backdrop fades in and the photo grows from 94%. Closing runs
  // it backwards (or, after a swipe, the photo carries on off screen). The
  // glass buttons only mount once it's fully open, and unmount while closing
  // or dragging: glass under a fading parent renders no material.
  const appear = useSharedValue(0);
  const drag = useSharedValue(0);
  const [opened, setOpened] = useState(false);
  const [dragging, setDragging] = useState(false);
  const closing = useRef(false);
  useEffect(() => {
    appear.value = withTiming(1, { duration: OPEN_MS, easing: REasing.out(REasing.cubic) });
    const t = setTimeout(() => setOpened(true), OPEN_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const closeAnimated = useCallback((dir?: number) => {
    if (closing.current) return;
    closing.current = true;
    setOpened(false);
    appear.value = withTiming(0, { duration: CLOSE_MS, easing: dir ? REasing.linear : REasing.in(REasing.quad) });
    setTimeout(handleClose, CLOSE_MS);
  }, [appear, handleClose]);
  const backdropStyle = useAnimatedStyle(() => ({ opacity: appear.value * (1 - drag.value * 0.8) }));
  const pagerStyle = useAnimatedStyle(() => ({
    opacity: appear.value,
    transform: [{ scale: 0.94 + 0.06 * appear.value }],
  }));
  const chromeStyle = useAnimatedStyle(() => ({ opacity: appear.value * (1 - Math.min(1, drag.value * 2)) }));
  const showGlass = opened && !dragging;

  // For wrap-around swiping, pad the real data with a clone of the last image
  // up front and a clone of the first image at the end. List index `k` maps
  // to real image index `k - 1`. Landing on a clone snaps silently (no
  // animation) to its real counterpart, giving the illusion of an infinite loop.
  // Non-looping galleries use the images array as-is and simply stop at the ends.
  const loopData = wraps ? [images[n - 1], ...images, images[0]] : images;
  const initialListIndex = wraps ? initialIndex + 1 : initialIndex;

  const goTo = (k: number) => {
    if (n <= 1) return;
    if (wraps) {
      const real = ((k % n) + n) % n;
      listRef.current?.scrollToIndex({ index: real + 1, animated: true });
      setIdx(real);
    } else {
      const real = Math.max(0, Math.min(n - 1, k));
      listRef.current?.scrollToIndex({ index: real, animated: true });
      setIdx(real);
    }
  };

  // Arrows and the counter chip fade out after a few seconds of no
  // interaction, and reappear briefly whenever the visible image changes or
  // the user touches anything.
  const chromeOpacity = useRef(new Animated.Value(1)).current;
  const [chromeVisible, setChromeVisible] = useState(true);
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // With VoiceOver on, the chrome never hides: the close button and arrows
  // would vanish while someone is still finding them.
  const screenReader = useScreenReader();
  const screenReaderRef = useRef(screenReader);
  screenReaderRef.current = screenReader;
  const showChromeBriefly = useCallback(() => {
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
    setChromeVisible(true);
    chromeOpacity.setValue(1);
    if (screenReaderRef.current) return;
    fadeTimer.current = setTimeout(() => {
      Animated.timing(chromeOpacity, { toValue: 0, duration: 400, useNativeDriver: true })
        .start(() => setChromeVisible(false));
    }, ARROW_FADE_DELAY);
  }, [chromeOpacity]);

  // Tap-to-hide: chromeVisible flips immediately (the close button unmounts
  // and taps fall through right away) while the rest fades out fast.
  const hideChrome = useCallback(() => {
    if (screenReaderRef.current) return;
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
    setChromeVisible(false);
    Animated.timing(chromeOpacity, { toValue: 0, duration: 200, useNativeDriver: true }).start();
  }, [chromeOpacity]);

  const chromeVisibleRef = useRef(chromeVisible);
  chromeVisibleRef.current = chromeVisible;
  const toggleChrome = useCallback(() => {
    if (chromeVisibleRef.current) hideChrome();
    else showChromeBriefly();
  }, [hideChrome, showChromeBriefly]);

  useEffect(() => {
    showChromeBriefly();
    return () => { if (fadeTimer.current) clearTimeout(fadeTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  // Keep the current photo's thumbnail in view, centered where it can be.
  const thumbsRef = useRef<ScrollView>(null);
  useEffect(() => {
    if (n < 2) return;
    const contentW = THUMB_PAD * 2 + n * THUMB_W + (n - 1) * THUMB_GAP;
    const center = THUMB_PAD + idx * (THUMB_W + THUMB_GAP) + THUMB_W / 2;
    const x = Math.max(0, Math.min(center - W / 2, contentW - W));
    thumbsRef.current?.scrollTo({ x, animated: true });
  }, [idx, n, W]);

  useEffect(() => { if (screenReader) showChromeBriefly(); }, [screenReader, showChromeBriefly]);

  // Pages are as wide as the viewer, so after it changes size the list sits
  // between two of them: put the current photo back in place, and again once
  // a rotation has finished, in case iOS moved the list during it.
  const sizedFor = useRef(W);
  const settledFor = useRef(W);
  useEffect(() => {
    if (sizedFor.current === W) return;
    sizedFor.current = W;
    const recenter = () => {
      listRef.current?.scrollToIndex({ index: wraps ? idxRef.current + 1 : idxRef.current, animated: false });
    };
    const now = setTimeout(recenter, 0);
    const settled = setTimeout(() => { settledFor.current = W; recenter(); }, 500);
    return () => { clearTimeout(now); clearTimeout(settled); };
  }, [W, wraps]);

  return (
    // Drawn over the screen rather than in a Modal, so VoiceOver is kept
    // inside it here; escape (two-finger Z) closes it.
    <View
      style={[StyleSheet.absoluteFillObject, { zIndex: 300 }]}
      onLayout={e => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0) setMeasured({ width, height });
      }}
      accessibilityViewIsModal
      onAccessibilityEscape={() => closeAnimated()}
    >
      <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.bg, backdropStyle]} />
      <View style={{ flex: 1 }}>
        <Reanimated.View style={[StyleSheet.absoluteFill, pagerStyle]}>
        {/* Fullscreen pager — swipe anywhere to change image, wraps at the ends.
            Disabled while zoomed in so a pan-to-inspect never also flips pages.
            Chrome wakes on swipes/pinches/pans, but NOT on every touch — a tap
            on the image toggles it, so a blanket onTouchStart would fight the
            hide half of that toggle. */}
        <FlatList
          ref={listRef}
          data={loopData}
          keyExtractor={(_, k) => String(k)}
          horizontal
          pagingEnabled
          scrollEnabled={!zoomed}
          showsHorizontalScrollIndicator={false}
          onScrollBeginDrag={showChromeBriefly}
          style={StyleSheet.absoluteFill}
          initialScrollIndex={initialListIndex}
          extraData={frame}
          getItemLayout={(_, index) => ({ length: W, offset: W * index, index })}
          onMomentumScrollEnd={e => {
            // A swipe cut off by a rotation ends at a position from the old
            // width, which would read as a different photo.
            if (n <= 1 || settledFor.current !== W) return;
            const listIndex = Math.round(e.nativeEvent.contentOffset.x / W);
            if (!wraps) { setIdx(listIndex); return; }
            if (listIndex === 0) {
              listRef.current?.scrollToIndex({ index: n, animated: false });
              setIdx(n - 1);
            } else if (listIndex === n + 1) {
              listRef.current?.scrollToIndex({ index: 1, animated: false });
              setIdx(0);
            } else {
              setIdx(listIndex - 1);
            }
          }}
          renderItem={({ item, index }) => (
            <LightboxPage
              image={item}
              frame={frame}
              active={wraps ? index === idx + 1 : index === idx}
              drag={drag}
              onRequestClose={closeAnimated}
              onDragChange={setDragging}
              onZoomChange={setZoomed}
              onTouch={showChromeBriefly}
              onToggleChrome={toggleChrome}
            />
          )}
        />
        </Reanimated.View>

        {/* The v2.1 redesign's lightbox chrome (Dan, Dec 5): "3 of 12" in plain
            type top left and the glass close top right; glass arrows at the
            sides; the caption and a strip of every photo (the current one
            ringed, the rest dimmed) at the bottom. Text and thumbnails fade
            with inactivity; the glass buttons mount and unmount instead,
            since glass under a faded parent renders no material. */}
        {n > 1 && (
          <Reanimated.View pointerEvents="none" style={[styles.counter, { top: insets.top + 22 }, chromeStyle]}>
            <Animated.View style={{ opacity: chromeOpacity }}>
              <Text style={styles.counterText}>{idx + 1} of {n}</Text>
            </Animated.View>
          </Reanimated.View>
        )}

        {showGlass && chromeVisible && (
          <GlassButton
            style={[styles.close, { top: insets.top + 12 }]}
            onPress={() => closeAnimated()}
            hitSlop={16} onMedia fallbackColor="rgba(0,0,0,0.35)"
            accessibilityLabel="Close">
            <Ionicons name="close" size={22} color="#FFFBF1" />
          </GlassButton>
        )}

        {showGlass && chromeVisible && n > 1 && (!wraps ? idx > 0 : true) && (
          <GlassButton
            style={[styles.navBtn, { left: 14 }]}
            onPress={() => goTo(idx - 1)}
            onMedia fallbackColor="rgba(0,0,0,0.35)"
            accessibilityLabel="Previous photo">
            <Ionicons name="chevron-back" size={22} color="#FFFBF1" />
          </GlassButton>
        )}
        {showGlass && chromeVisible && n > 1 && (!wraps ? idx < n - 1 : true) && (
          <GlassButton
            style={[styles.navBtn, { right: 14 }]}
            onPress={() => goTo(idx + 1)}
            onMedia fallbackColor="rgba(0,0,0,0.35)"
            accessibilityLabel="Next photo">
            <Ionicons name="chevron-forward" size={22} color="#FFFBF1" />
          </GlassButton>
        )}

        <Reanimated.View
          pointerEvents={chromeVisible ? 'box-none' : 'none'}
          style={[styles.bottom, { paddingBottom: insets.bottom + 16 }, chromeStyle]}
        >
        <Animated.View pointerEvents="box-none" style={{ opacity: chromeOpacity }}>
          {images[idx]?.title ? (
            <Text style={styles.captionText} numberOfLines={2}>{images[idx].title}</Text>
          ) : null}
          {images[idx]?.link && (
            <TouchableOpacity
              accessibilityRole="link"
              onPress={() => openPage(images[idx].link!.url)}
              activeOpacity={0.7}
              style={styles.link}
            >
              <Text style={styles.linkText}>{images[idx].link!.label}</Text>
              <Ionicons name="open-outline" size={16} color="#FFFBF1" />
            </TouchableOpacity>
          )}
          {/* Not for webcams: it would load every camera's full picture at once. */}
          {n > 1 && !images[0].live && (
            <ScrollView
              ref={thumbsRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.thumbs}
            >
              {images.map((img, k) => {
                const on = k === idx;
                return (
                  <TouchableOpacity accessibilityRole="button"
                    key={k}
                    onPress={() => goTo(k)}
                    activeOpacity={0.85}
                    style={[styles.thumbRing, on && styles.thumbRingOn]}
                    accessibilityLabel={`Photo ${k + 1} of ${n}`}
                    accessibilityState={{ selected: on }}
                  >
                    <Image
                      source={{ uri: npsImage(img.url) }}
                      style={[styles.thumb, !on && styles.thumbOff]}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                    />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </Animated.View>
        </Reanimated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Solid near-black in the app's warm dark, so the page behind doesn't show.
  bg: {
    backgroundColor: '#0C0B09',
  },
  page: {
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counter: {
    position: 'absolute',
    left: 20,
  },
  counterText: {
    color: '#FFFBF1',
    fontSize: 15,
    fontWeight: '700',
  },
  close: {
    position: 'absolute',
    right: 18,
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  navBtn: {
    position: 'absolute',
    top: '50%',
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: 12,
  },
  captionText: {
    marginHorizontal: 20,
    color: 'rgba(255,251,241,0.85)',
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  link: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 7,
    marginHorizontal: 20, marginTop: 12, paddingHorizontal: 16, minHeight: 44, borderRadius: 22,
    backgroundColor: 'rgba(255,251,241,0.16)',
  },
  linkText: { color: '#FFFBF1', fontSize: 15, fontWeight: '600' },
  thumbs: { paddingHorizontal: THUMB_PAD, gap: THUMB_GAP },
  // The park page strip's look: a cream ring round the current photo.
  thumbRing: {
    width: THUMB_W,
    height: THUMB_H,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'transparent',
    padding: 2,
  },
  thumbRingOn: { borderColor: '#FFFBF1' },
  thumb: { flex: 1, borderRadius: 6 },
  thumbOff: { opacity: 0.45 },
});
