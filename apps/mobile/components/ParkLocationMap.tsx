import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { type GestureResponderEvent, Linking, StyleSheet, TouchableOpacity, useColorScheme, View, type ViewProps } from 'react-native';
import { openPage } from '@/lib/openPage';
import MapView, { Marker, Polygon, type Region } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { outlineView, PLACE_LABELS, placeLine, type ParkPlace } from '@parkquest/types';
import { GlassButton } from '@/components/GlassButton';
import { outlineShapes, PlaceMarker, PLACES, useParkOutline } from '@/components/ParkPlaces';
import { Text } from '@/components/Text';
import { STATIC as C, useColors, colorStr } from '@/lib/palette';

// The Location map on a park's page (Dan, Jan 1, 2027: pinch, move it around,
// and a home button once it's off the view it started at; then the park's outline with
// its visitor centers and campgrounds, in place of one pin). Tapping one shows
// its name under the map. A park with no outline keeps the pin.
//
// A finger that lands on the map moves the map and never the page (Dan, Jan 1,
// 2027): `onTouching` has the page stop scrolling until every finger is off it.
// While the page is still moving, a finger goes to the page instead (`gateRef`).

const SPAN = 1.2; // degrees across at the start, with no outline

/** More than a hair apart, in place or in zoom. */
function apart(a: Region, b: Region) {
  // The short way around, for a map moved across the date line.
  const dLng = Math.abs(((a.longitude - b.longitude + 540) % 360 + 360) % 360 - 180);
  return Math.abs(a.latitude - b.latitude) > b.latitudeDelta * 0.03
    || dLng > b.longitudeDelta * 0.03
    || Math.abs(Math.log(a.longitudeDelta / b.longitudeDelta)) > 0.04;
}

/** Lets touches through to the page behind while it moves. Its own state, so the map doesn't redraw for it. */
function TouchGate({ gateRef, ...rest }: ViewProps & { gateRef: RefObject<((pageMoving: boolean) => void) | null> }) {
  const [pageMoving, setPageMoving] = useState(false);
  useEffect(() => {
    gateRef.current = setPageMoving;
    return () => { gateRef.current = null; };
  }, [gateRef]);
  return <View {...rest} pointerEvents={pageMoving ? 'none' : 'auto'} />;
}

export function ParkLocationMap({ parkCode, latitude, longitude, places, onTouching, gateRef }: {
  parkCode: string; latitude: number; longitude: number;
  /** Visitor centers and campgrounds. */
  places: ParkPlace[];
  /** True while a finger is on the map. */
  onTouching: (touching: boolean) => void;
  /** Filled in here; the page calls it when it starts and stops moving. */
  gateRef: RefObject<((pageMoving: boolean) => void) | null>;
}) {
  const { primary } = useColors();
  // Apple's dark map is green too, so the palette's color disappears into it.
  const onMap = useColorScheme() === 'dark' ? '#FFFBF1' : primary;
  const map = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const [away, setAway] = useState(false);
  const outline = useParkOutline(parkCode);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = places.find(p => p.id === pickedId) ?? null;
  // Once someone moves the map, late data doesn't move it back.
  const touched = useRef(false);

  const touching = useRef(false);
  const setTouching = (on: boolean) => {
    if (touching.current === on) return;
    touching.current = on;
    onTouching(on);
  };
  const onLift = (e: GestureResponderEvent) => { if (e.nativeEvent.touches.length === 0) setTouching(false); };
  // Gone with a finger still on it: the page gets its scrolling back.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => setTouching(false), []);

  const home = useMemo<Region>(() => {
    if (!outline) return { latitude, longitude, latitudeDelta: SPAN, longitudeDelta: SPAN };
    const [w, s, e, n] = outlineView(outline, places);
    return { latitude: (s + n) / 2, longitude: (w + e) / 2, latitudeDelta: n - s, longitudeDelta: e - w };
  }, [outline, places, latitude, longitude]);
  const firstRegion = useRef(home).current;
  // Where the map came to rest at home. Apple Maps widens a region to fit the
  // view, so this is never quite the one asked for. Only a resting place no
  // finger has had a part in counts.
  const homeSeen = useRef<Region | null>(null);
  const fingered = useRef(false);
  const goHome = (ms: number) => {
    fingered.current = false;
    setAway(false);
    map.current?.animateToRegion(home, ms);
  };

  useEffect(() => {
    if (!ready) return;
    if (!touched.current) { goHome(1); return; }
    homeSeen.current = null; // home has changed under a moved map
    setAway(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, home]);

  const onRegion = (r: Region) => {
    if (!fingered.current) { homeSeen.current = r; return; }
    touched.current = true;
    setAway(!homeSeen.current || apart(r, homeSeen.current));
  };

  const shapes = useMemo(() => outlineShapes(outline), [outline]);
  const kinds = (['visitorCenter', 'campground'] as const)
    .map(kind => ({ kind, count: places.filter(p => p.kind === kind).length }))
    .filter(k => k.count > 0);

  return (
    <View>
      <TouchGate
        gateRef={gateRef}
        style={styles.box}
        onTouchStart={() => { fingered.current = true; setTouching(true); }}
        onTouchEnd={onLift}
        onTouchCancel={onLift}
      >
        <MapView
          ref={map}
          style={styles.map}
          initialRegion={firstRegion}
          onMapReady={() => setReady(true)}
          scrollEnabled
          zoomEnabled
          rotateEnabled={false}
          pitchEnabled={false}
          showsUserLocation={false}
          showsMyLocationButton={false}
          showsCompass={false}
          toolbarEnabled={false}
          moveOnMarkerPress={false}
          onPress={e => {
            // A tap on a marker lands here too.
            if (e.nativeEvent.action === 'marker-press') return;
            setPickedId(null);
          }}
          onRegionChange={onRegion}
          onRegionChangeComplete={onRegion}
        >
          {shapes.map((s, i) => (
            <Polygon
              key={i}
              coordinates={s.edge}
              holes={s.holes}
              strokeColor={onMap}
              strokeWidth={2}
              fillColor={`${onMap}2E`}
            />
          ))}
          {!outline && <Marker coordinate={{ latitude, longitude }} pinColor={primary} />}
          {places.map(p => (
            <PlaceMarker
              key={p.id}
              place={p}
              on={p.id === pickedId}
              onPress={() => { touched.current = true; setPickedId(p.id === pickedId ? null : p.id); }}
            />
          ))}
        </MapView>
        {away && (
          <GlassButton
            style={styles.home}
            fallbackColor={colorStr(C.surface)}
            onPress={() => { touched.current = false; goHome(450); }}
            accessibilityLabel="Back to the park"
          >
            <Ionicons name="home-outline" size={19} color={onMap} />
          </GlassButton>
        )}
      </TouchGate>

      {/* What's picked, or what the markers mean. */}
      {picked ? (
        <View style={styles.below}>
          <View style={styles.pickedWords}>
            <Text style={styles.name}>{picked.name}</Text>
            <Text style={styles.line}>{placeLine(picked)}</Text>
          </View>
          <View style={styles.links}>
            <TouchableOpacity
              accessibilityRole="link"
              hitSlop={10}
              onPress={() => Linking.openURL(`https://maps.apple.com/?daddr=${picked.latitude},${picked.longitude}`).catch(() => {})}
            >
              <Text style={[styles.link, { color: primary }]}>Directions</Text>
            </TouchableOpacity>
            {picked.url && (
              <TouchableOpacity accessibilityRole="link" hitSlop={10} onPress={() => openPage(picked.url!)}>
                <Text style={[styles.link, { color: primary }]}>Hours and details</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : kinds.length > 0 && (
        <View style={styles.below}>
          {kinds.map(({ kind, count }) => (
            <View key={kind} style={styles.key}>
              <View style={[styles.keyDot, { backgroundColor: PLACES[kind].color }]}>
                <Ionicons name={PLACES[kind].icon} size={11} color="#FFFBF1" />
              </View>
              <Text style={styles.line}>{count} {(count === 1 ? PLACE_LABELS[kind].one : PLACE_LABELS[kind].many).toLowerCase()}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: C.hairline,
    height: 280,
  },
  map: { flex: 1 },
  home: {
    position: 'absolute', top: 10, right: 10,
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
  },
  below: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 6, minHeight: 40, marginTop: 10 },
  pickedWords: { flexGrow: 1, flexShrink: 1, minWidth: 160 },
  name: { fontSize: 15, fontWeight: '700', color: C.ink },
  line: { fontSize: 13, color: C.inkMute },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 8 },
  link: { fontSize: 14, fontWeight: '700' },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyDot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
