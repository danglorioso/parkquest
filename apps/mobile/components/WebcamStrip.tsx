import { useState } from 'react';
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { openPage } from '@/lib/openPage';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { webcamLine, type ParkWebcam } from '@parkquest/types';
import { StripSizer } from '@/components/StripSizer';
import { Text } from '@/components/Text';
import { STATIC as C } from '@/lib/palette';
import { useCardScale } from '@/lib/responsive';
import { openImageLightbox } from '@/lib/imageLightbox';

// A park's webcams: each camera's latest picture, which opens larger with a
// link to its page on nps.gov. Cameras with live video, or no recent picture,
// show an icon in its place and go straight to that page. On the web: components/park/WebcamStrip.tsx.

const CARD_W = 232;
const GAP = 10;

function Words({ title, line }: { title: string; line: string }) {
  return (
    <View style={styles.words}>
      <Text style={styles.title} numberOfLines={2}>{title}</Text>
      <Text style={styles.line}>{line}</Text>
    </View>
  );
}

function Cam({ cam, width, failed, onFail, onOpen }: { cam: ParkWebcam; width: number; failed: boolean; onFail: () => void; onOpen: () => void }) {
  const picture = failed ? null : cam.image;
  const line = webcamLine(failed ? { ...cam, image: null } : cam);
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={picture ? onOpen : () => { openPage(cam.url); }}
      style={[styles.card, { width }]}
      accessibilityRole={picture ? 'imagebutton' : 'link'}
      accessibilityLabel={`${cam.title}. ${line}`}
      accessibilityHint={picture ? 'Opens the picture full screen' : 'Opens the webcam on nps.gov'}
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
            onError={onFail}
          />
        ) : (
          <Ionicons name={cam.streaming ? 'play-circle-outline' : 'videocam-outline'} size={32} color={C.inkMute} />
        )}
      </View>
      <Words title={cam.title} line={line} />
    </TouchableOpacity>
  );
}

/** Runs to both edges of a park page section (its 16pt padding). */
export function WebcamStrip({ webcams }: { webcams: ParkWebcam[] }) {
  const width = CARD_W * useCardScale();
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const open = (id: string) => {
    const pictured = webcams.filter(c => c.image && !failed.has(c.id));
    openImageLightbox({
      images: pictured.map(c => ({
        url: c.image!.url, title: `${c.title}, ${webcamLine(c).toLowerCase()}`, live: true,
        link: { label: 'View on nps.gov', url: c.url },
      })),
      initialIndex: Math.max(0, pictured.findIndex(c => c.id === id)),
      onClose: () => {},
    });
  };
  return (
    // A list, not a ScrollView: some parks have 18 cameras, and each picture
    // is full size, so only the ones near the screen load.
    <StripSizer
      cards={webcams.map(cam => (
        <View key={cam.id} style={[styles.card, { width }]}>
          <View style={styles.picture} />
          <Words title={cam.title} line={webcamLine(failed.has(cam.id) ? { ...cam, image: null } : cam)} />
        </View>
      ))}
    >
      <FlatList
        horizontal
        data={webcams}
        keyExtractor={cam => cam.id}
        extraData={failed}
        renderItem={({ item }) => (
          <Cam
            cam={item}
            width={width}
            failed={failed.has(item.id)}
            onFail={() => setFailed(f => new Set(f).add(item.id))}
            onOpen={() => open(item.id)}
          />
        )}
        showsHorizontalScrollIndicator={false}
        style={styles.list}
        contentContainerStyle={styles.content}
        snapToInterval={width + GAP}
        decelerationRate="fast"
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={3}
      />
    </StripSizer>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { gap: GAP, paddingHorizontal: 16 },
  card: { borderRadius: 14, overflow: 'hidden', flexShrink: 0, backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline },
  picture: { aspectRatio: 16 / 9, alignItems: 'center', justifyContent: 'center', backgroundColor: C.hairline },
  words: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 3 },
  title: { fontSize: 14, lineHeight: 18, fontWeight: '700', color: C.ink },
  line: { fontSize: 12.5, color: C.inkMute },
});
