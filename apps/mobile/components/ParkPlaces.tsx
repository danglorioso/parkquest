import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Marker } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { outlinePath, PLACE_LABELS, type ParkOutline, type ParkPlace, type ParkPlaceKind } from '@parkquest/types';

// What the Location map on a park's page and the Map tab both draw: a park's
// outline, and its visitor centers and campgrounds.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

export const PLACES: Record<ParkPlaceKind, { icon: 'information' | 'bonfire'; color: string }> = {
  visitorCenter: { icon: 'information', color: '#1F5C7A' },
  campground: { icon: 'bonfire', color: '#9A5320' },
};

// Outlines only change with an app release's worth of time, so once per session.
const outlines = new Map<string, ParkOutline>();

/** A park's outline. null: not in yet. false: it has none, or there's no signal. */
export function useParkOutline(parkCode: string | null): ParkOutline | false | null {
  const [state, setState] = useState<{ code: string; outline: ParkOutline | false } | null>(null);

  useEffect(() => {
    if (!parkCode || outlines.has(parkCode)) return;
    let cancelled = false;
    const done = (outline: ParkOutline | false) => { if (!cancelled) setState({ code: parkCode, outline }); };
    fetch(`${BASE}${outlinePath(parkCode)}`)
      .then(r => (r.ok ? r.json() as Promise<ParkOutline> : null))
      .then(o => {
        if (o?.polygons) outlines.set(parkCode, o);
        done(o?.polygons ? o : false);
      })
      .catch(() => done(false));
    return () => { cancelled = true; };
  }, [parkCode]);

  if (!parkCode) return null;
  return outlines.get(parkCode) ?? (state?.code === parkCode ? state.outline : null);
}

const ring = (points: [number, number][]) => points.map(([longitude, latitude]) => ({ latitude, longitude }));

/** An outline in the shape react-native-maps' Polygon takes. */
export const outlineShapes = (outline: ParkOutline | false | null) =>
  (outline ? outline.polygons.map(([edge, ...holes]) => ({ edge: ring(edge), holes: holes.length ? holes.map(ring) : undefined })) : []);

export function PlaceMarker({ place, on, onPress, zBase = 0 }: {
  place: ParkPlace; on: boolean; onPress: () => void;
  /** Added to the draw order, to sit above a map's other markers. */
  zBase?: number;
}) {
  return (
    <Marker
      coordinate={{ latitude: place.latitude, longitude: place.longitude }}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={zBase + (on ? 3 : place.kind === 'visitorCenter' ? 2 : 1)}
      onPress={e => { e.stopPropagation(); onPress(); }}
      accessibilityLabel={`${place.name}, ${PLACE_LABELS[place.kind].one.toLowerCase()}`}
    >
      <View style={styles.hit}>
        <View style={[styles.pin, { backgroundColor: PLACES[place.kind].color }, on && styles.pinOn]}>
          <Ionicons name={PLACES[place.kind].icon} size={on ? 18 : 14} color="#FFFBF1" />
        </View>
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  // A finger-sized target around a small marker.
  hit: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  pin: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#FFFBF1' },
  pinOn: { width: 32, height: 32, borderRadius: 16, borderWidth: 2.5 },
});
