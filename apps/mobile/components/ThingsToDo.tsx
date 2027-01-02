import { useState } from 'react';
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { openPage } from '@/lib/openPage';
import { Image } from 'expo-image';
import { thingPhoto, type ThingToDo } from '@parkquest/types';
import { Text } from '@/components/Text';
import { STATIC as C, useColors } from '@/lib/palette';
import { useCardScale } from '@/lib/responsive';

// Things to do at a park, from NPS: each opens its page on nps.gov. A Hikes
// filter shows when a park has hikes and other things too. On the web:
// components/park/ThingsToDo.tsx.

const CARD_W = 212;
const GAP = 10;

/** Runs to both edges of a park page section (its 16pt padding). */
export function ThingsToDo({ things }: { things: ThingToDo[] }) {
  const T = useColors();
  const width = CARD_W * useCardScale();
  const [hikesOnly, setHikesOnly] = useState(false);
  const hikes = things.filter(t => t.hike);
  const canFilter = hikes.length > 0 && hikes.length < things.length;
  const shown = canFilter && hikesOnly ? hikes : things;

  return (
    <View>
      {canFilter && (
        <View style={styles.filters}>
          {[false, true].map(hikeChip => {
            const on = hikesOnly === hikeChip;
            return (
              <TouchableOpacity
                key={String(hikeChip)}
                onPress={() => setHikesOnly(hikeChip)}
                activeOpacity={0.7}
                hitSlop={{ top: 6, bottom: 6 }}
                style={[styles.chip, on && { backgroundColor: T.primary, borderColor: T.primary }]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{hikeChip ? `Hikes ${hikes.length}` : `All ${things.length}`}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      {/* A list, not a ScrollView: Yellowstone has 88, and only the ones near the screen load. */}
      <FlatList
        // A new filter starts from the first card.
        key={String(hikesOnly)}
        horizontal
        data={shown}
        keyExtractor={t => t.id}
        renderItem={({ item }) => (
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => openPage(item.url)}
            style={[styles.card, { width }]}
            accessibilityRole="link"
            accessibilityLabel={[item.title, item.line, item.season].filter(Boolean).join('. ')}
            accessibilityHint="Opens its page on nps.gov"
          >
            <Image source={{ uri: thingPhoto(item.image) }} style={styles.photo} contentFit="cover" transition={200} recyclingKey={item.id} />
            <View style={styles.words}>
              <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
              {!!item.line && <Text style={styles.line} numberOfLines={2}>{item.line}</Text>}
              {!!item.season && <Text style={styles.line}>{item.season}</Text>}
            </View>
          </TouchableOpacity>
        )}
        showsHorizontalScrollIndicator={false}
        style={styles.strip}
        contentContainerStyle={styles.content}
        snapToInterval={width + GAP}
        decelerationRate="fast"
        // The list takes the tallest card on screen's height, so enough draw at
        // once to set it.
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={5}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 99, borderWidth: 0.5, borderColor: C.hairline, backgroundColor: C.surfaceAlt },
  chipText: { fontSize: 13, fontWeight: '600', color: C.ink },
  chipTextOn: { color: '#FFFBF1' },
  strip: { marginHorizontal: -16 },
  content: { gap: GAP, paddingHorizontal: 16 },
  card: { borderRadius: 14, overflow: 'hidden', backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline },
  photo: { width: '100%', aspectRatio: 3 / 2, backgroundColor: C.hairline },
  words: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 3 },
  title: { fontSize: 14, lineHeight: 18, fontWeight: '700', color: C.ink },
  line: { fontSize: 12.5, color: C.inkMute },
});
