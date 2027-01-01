import { useState } from 'react';
import { FlatList, Linking, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { webcamLine, type ParkWebcam } from '@parkquest/types';
import { Text } from '@/components/Text';
import { STATIC as C } from '@/lib/palette';
import { useCardScale } from '@/lib/responsive';

// A park's webcams: each camera's latest picture, which opens its page on
// nps.gov. Cameras with live video, or no recent picture, show an icon in its
// place. On the web: components/park/WebcamStrip.tsx.

const CARD_W = 232;
const GAP = 10;

function Cam({ cam, width }: { cam: ParkWebcam; width: number }) {
  const [failed, setFailed] = useState(false);
  const picture = failed ? null : cam.image;
  const line = webcamLine(failed ? { ...cam, image: null } : cam);
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={() => Linking.openURL(cam.url).catch(() => {})}
      style={[styles.card, { width }]}
      accessibilityRole="link"
      accessibilityLabel={`${cam.title}. ${line}`}
      accessibilityHint="Opens the webcam on nps.gov"
    >
      <View style={styles.picture}>
        {picture ? (
          // Memory only: each picture is replaced within minutes, so saving
          // them would fill the phone with old ones.
          <Image
            source={{ uri: picture.url }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory"
            transition={200}
            onError={() => setFailed(true)}
          />
        ) : (
          <Ionicons name={cam.streaming ? 'play-circle-outline' : 'videocam-outline'} size={32} color={C.inkMute} />
        )}
      </View>
      <View style={styles.words}>
        <Text style={styles.title} numberOfLines={2}>{cam.title}</Text>
        <Text style={styles.line}>{line}</Text>
      </View>
    </TouchableOpacity>
  );
}

/** Runs to both edges of a park page section (its 16pt padding). */
export function WebcamStrip({ webcams }: { webcams: ParkWebcam[] }) {
  const width = CARD_W * useCardScale();
  return (
    // A list, not a ScrollView: some parks have 18 cameras, and each picture
    // is full size, so only the ones near the screen load.
    <FlatList
      horizontal
      data={webcams}
      keyExtractor={cam => cam.id}
      renderItem={({ item }) => <Cam cam={item} width={width} />}
      showsHorizontalScrollIndicator={false}
      style={styles.strip}
      contentContainerStyle={styles.content}
      snapToInterval={width + GAP}
      decelerationRate="fast"
      initialNumToRender={2}
      maxToRenderPerBatch={2}
      windowSize={3}
    />
  );
}

const styles = StyleSheet.create({
  strip: { marginHorizontal: -16 },
  content: { gap: GAP, paddingHorizontal: 16 },
  card: { borderRadius: 14, overflow: 'hidden', backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline },
  picture: { aspectRatio: 16 / 9, alignItems: 'center', justifyContent: 'center', backgroundColor: C.hairline },
  words: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 3 },
  title: { fontSize: 14, lineHeight: 18, fontWeight: '700', color: C.ink },
  line: { fontSize: 12.5, color: C.inkMute },
});
