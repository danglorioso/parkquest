import { FlatList, StyleSheet, TouchableOpacity, View, useColorScheme } from 'react-native';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { shortParkName } from '@parkquest/types';
import { LineIcon } from '@/components/LineIcon';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { PopupCard } from '@/components/PopupCard';
import { rowActions } from '@/lib/a11y';
import { npsImage } from '@/lib/npsImage';
import { STATIC as C } from '@/lib/palette';
import { parkColor } from '@/lib/parkColors';
import { statesLabel } from '@/lib/stateNames';

const GOLD = '#E0A44A';

export interface SheetPark { park_code: string; name: string; states: string; image_url: string | null }

// A popup list of parks from someone's profile (2.2; Dan, Dec 30): the ones
// you've both been to, with their stamps, or with `bucket`, the ones they've
// been to that you haven't, with their photos and a collection page's + to
// add each to your bucket list. Tapping a park opens its page. The counts above
// open it too: your parks, and all of theirs, where the ones you've been to
// (`visited`) say so in place of the +, and `note` covers any they keep private.
export function ParksSheet<P extends SheetPark>({ title, parks, bucket, visited, note, onClose }: {
  title: string;
  parks: P[];
  bucket?: { has: (parkCode: string) => boolean; toggle: (park: P) => void };
  visited?: Set<string>;
  note?: string | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  return (
    <PopupCard title={title} count={parks.length ? `${parks.length} National ${parks.length === 1 ? 'Park' : 'Parks'}` : undefined} onClose={onClose}>
      {dismiss => (
        <FlatList
          data={parks}
          keyExtractor={p => p.park_code}
          style={{ flexGrow: 0, flexShrink: 1 }}
          contentContainerStyle={{ paddingBottom: 10 }}
          bounces={false}
          showsVerticalScrollIndicator={false}
          initialNumToRender={9}
          ListFooterComponent={note ? <Text style={styles.note}>{note}</Text> : null}
          renderItem={({ item: p }) => {
            const been = !!visited?.has(p.park_code);
            const add = been ? undefined : bucket;
            const listed = !!add?.has(p.park_code);
            const img = npsImage(p.image_url);
            const label = listed ? 'Remove from bucket list' : 'Add to bucket list';
            return (
              <TouchableOpacity
                style={styles.row}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`${shortParkName(p.name)}, ${statesLabel(p.states)}${been ? ", you've been" : listed ? ', on your bucket list' : ''}`}
                {...rowActions([add && { name: 'bucket', label, run: () => add.toggle(p) }])}
                onPress={() => dismiss(() => router.push({
                  pathname: '/park/[id]',
                  params: { id: p.park_code, name: p.name, states: p.states, imageUrl: p.image_url ?? '' },
                } as never))}
              >
                {bucket ? (
                  <View style={[styles.photo, { backgroundColor: parkColor(p.park_code) }]}>
                    {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" recyclingKey={p.park_code} /> : null}
                  </View>
                ) : (
                  <ParkStamp
                    parkCode={p.park_code} name={p.name} states={p.states}
                    colorIdx={stampSeed(p.park_code)} size={56} idSuffix="-list" dark={isDark}
                  />
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.name} numberOfLines={2}>{shortParkName(p.name)}</Text>
                  <Text style={styles.sub} numberOfLines={1}>{statesLabel(p.states, 30)}</Text>
                  {been && <Text style={styles.been}>You've been</Text>}
                  {listed && <Text style={styles.listed}>On your bucket list</Text>}
                </View>
                {add ? (
                  <TouchableOpacity
                    style={[styles.btn, listed && styles.btnListed]}
                    onPress={() => add.toggle(p)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                  >
                    {listed
                      ? <LineIcon name="bookmark" size={15} strokeWidth={2} color={GOLD} fill={GOLD} />
                      : <LineIcon name="plus" size={16} strokeWidth={2.2} color={C.ink} />}
                  </TouchableOpacity>
                ) : (
                  <Ionicons name="chevron-forward" size={16} color={C.inkMute} />
                )}
              </TouchableOpacity>
            );
          }}
        />
      )}
    </PopupCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 8 },
  photo: { width: 56, height: 56, borderRadius: 14, overflow: 'hidden' },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
  sub: { fontSize: 14, color: C.inkMute, marginTop: 1 },
  listed: { fontSize: 12.5, fontWeight: '700', color: GOLD, marginTop: 2 },
  been: { fontSize: 12.5, fontWeight: '700', color: C.visited, marginTop: 2 },
  note: { fontSize: 14, color: C.inkMute, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10 },
  btn: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center', backgroundColor: C.surfaceAlt,
  },
  btnListed: { backgroundColor: 'rgba(224,164,74,0.16)' },
});
