import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { GlassButton } from '@/components/GlassButton';
import { STATIC as C, useColors, colorStr } from '@/lib/palette';

// The Location map on a park's page (Dan, Jan 1, 2027: pinch, move it around,
// and a home button once the pin is out of view).
//
// It sits in the middle of a page that scrolls, so a finger that lands on it
// on the way past has to keep scrolling the page. Pinching always works; one
// finger moves the map only after a tap or a pinch has picked it up, until the
// page is scrolled again (`release`, called by the page's scroll view).

const SPAN = 1.2; // degrees across at the start

export interface ParkLocationMapHandle { release: () => void }

export const ParkLocationMap = forwardRef<ParkLocationMapHandle, { latitude: number; longitude: number }>(
  function ParkLocationMap({ latitude, longitude }, ref) {
    const { primary } = useColors();
    const map = useRef<MapView>(null);
    const [held, setHeld] = useState(false);
    const [pinAway, setPinAway] = useState(false);
    useImperativeHandle(ref, () => ({ release: () => setHeld(false) }), []);

    const home = useMemo<Region>(
      () => ({ latitude, longitude, latitudeDelta: SPAN, longitudeDelta: SPAN }),
      [latitude, longitude],
    );

    const onRegion = (r: Region) => {
      // The short way around, for a map moved across the date line.
      const dLng = Math.abs(((longitude - r.longitude + 540) % 360 + 360) % 360 - 180);
      setPinAway(Math.abs(latitude - r.latitude) > r.latitudeDelta / 2 || dLng > r.longitudeDelta / 2);
    };

    return (
      <View
        style={styles.box}
        onTouchStart={e => { if (e.nativeEvent.touches.length >= 2) setHeld(true); }}
      >
        <MapView
          ref={map}
          style={styles.map}
          initialRegion={home}
          scrollEnabled={held}
          zoomEnabled
          rotateEnabled={false}
          pitchEnabled={false}
          showsUserLocation={false}
          showsMyLocationButton={false}
          showsCompass={false}
          toolbarEnabled={false}
          moveOnMarkerPress={false}
          onPress={() => setHeld(true)}
          onRegionChange={onRegion}
          onRegionChangeComplete={onRegion}
        >
          <Marker coordinate={{ latitude, longitude }} pinColor={primary} />
        </MapView>
        {pinAway && (
          <GlassButton
            style={styles.home}
            fallbackColor={colorStr(C.surface)}
            onPress={() => map.current?.animateToRegion(home, 450)}
            accessibilityLabel="Back to the park"
          >
            <Ionicons name="home-outline" size={19} color={primary} />
          </GlassButton>
        )}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  box: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: C.hairline,
    height: 200,
  },
  map: { flex: 1 },
  home: {
    position: 'absolute', top: 10, right: 10,
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
  },
});
