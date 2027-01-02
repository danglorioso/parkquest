import { useState } from 'react';
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { openPage } from '@/lib/openPage';
import { Image } from 'expo-image';
import { thingPhoto, type ThingToDo } from '@parkquest/types';
import { StripSizer } from '@/components/StripSizer';
import { Text } from '@/components/Text';
import { STATIC as C, useColors } from '@/lib/palette';
import { useCardScale } from '@/lib/responsive';

// Things to do at a park, from NPS: each opens its page on nps.gov. A Hikes
// filter shows when a park has hikes and other things too. On the web:
// components/park/ThingsToDo.tsx.

const CARD_W = 212;
const GAP = 10;

function Words({ thing }: { thing: ThingToDo }) {
  return (
    <View style={styles.words}>
      <Text style={styles.title} numberOfLines={2}>{thing.title}</Text>
      {!!thing.line && <Text style={styles.line} numberOfLines={2}>{thing.line}</Text>}
      {!!thing.season && <Text style={styles.line}>{thing.season}</Text>}
    </View>
  );
}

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
      <StripSizer
        cards={shown.map(t => (
          <View key={t.id} style={[styles.card, { width }]}>
            <View style={styles.photo} />
            <Words thing={t} />
          </View>
        ))}
      >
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
              <Words thing={item} />
            </TouchableOpacity>
          )}
          showsHorizontalScrollIndicator={false}
          style={styles.list}
          contentContainerStyle={styles.content}
          snapToInterval={width + GAP}
          decelerationRate="fast"
          initialNumToRender={4}
          maxToRenderPerBatch={4}
          windowSize={5}
        />
      </StripSizer>
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 99, borderWidth: 0.5, borderColor: C.hairline, backgroundColor: C.surfaceAlt },
  chipText: { fontSize: 13, fontWeight: '600', color: C.ink },
  chipTextOn: { color: '#FFFBF1' },
  list: { flex: 1 },
  content: { gap: GAP, paddingHorizontal: 16 },
  card: { borderRadius: 14, overflow: 'hidden', flexShrink: 0, backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline },
  photo: { width: '100%', aspectRatio: 3 / 2, backgroundColor: C.hairline },
  words: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 3 },
  title: { fontSize: 14, lineHeight: 18, fontWeight: '700', color: C.ink },
  line: { fontSize: 12.5, color: C.inkMute },
});
