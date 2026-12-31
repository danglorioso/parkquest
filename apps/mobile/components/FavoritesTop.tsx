import { StyleSheet, TouchableOpacity, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TOP_FAVORITES, shortParkName, type FavoritePark } from '@parkquest/types';
import { Text } from '@/components/Text';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { STATIC as C } from '@/lib/palette';
import { useLargeText } from '@/lib/responsive';

// The top five favorite parks on You and on someone's profile (2.2; Dan,
// Dec 29): their stamps in order. On your own, the places still open show as
// dashed rings, and with nothing ranked yet it's one row that starts the list.
export function FavoritesTop({ title, favorites, own = false, onOpenPark, onOpenAll }: {
  title: string;
  favorites: FavoritePark[];
  own?: boolean;
  onOpenPark: (park: FavoritePark) => void;
  /** The whole list: to rank it on your own, to read it on someone else's. */
  onOpenAll: () => void;
}) {
  const isDark = useColorScheme() === 'dark';
  // Five names side by side don't fit at the largest text sizes.
  const large = useLargeText();

  if (favorites.length === 0) {
    if (!own) return null;
    return (
      <TouchableOpacity style={[st.card, st.start]} onPress={onOpenAll} activeOpacity={0.7} accessibilityRole="button">
        <View style={{ flex: 1 }}>
          <Text style={st.title}>Rank your favorite parks</Text>
          <Text style={st.sub}>Start with the one you’d go back to first.</Text>
        </View>
        <Ionicons name="chevron-forward" size={17} color={C.inkMute} />
      </TouchableOpacity>
    );
  }

  const top = favorites.slice(0, TOP_FAVORITES);
  const open = own && !large ? TOP_FAVORITES - top.length : 0;
  return (
    <View style={st.card}>
      <View style={st.head}>
        <Text style={[st.title, { flex: 1 }]} accessibilityRole="header">{title}</Text>
        {(own || favorites.length > TOP_FAVORITES) && (
          <TouchableOpacity onPress={onOpenAll} activeOpacity={0.6} hitSlop={12} accessibilityRole="button" accessibilityLabel={own ? 'Edit your favorite parks' : `See all ${favorites.length} favorite parks`}>
            <Text style={st.link}>{own ? 'Edit' : `See all ${favorites.length}`}</Text>
          </TouchableOpacity>
        )}
      </View>
      <View style={large ? st.list : st.row}>
        {top.map((p, i) => (
          <TouchableOpacity
            key={p.park_code}
            style={large ? st.itemLarge : st.item}
            onPress={() => onOpenPark(p)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Number ${i + 1}, ${shortParkName(p.name)}`}
          >
            <ParkStamp
              parkCode={p.park_code} name={p.name} states={p.states}
              colorIdx={stampSeed(p.park_code)} size={58} idSuffix="-favorite" dark={isDark}
            />
            <Text style={large ? st.nameLarge : st.name} numberOfLines={large ? 3 : 2}>
              <Text style={st.place}>{i + 1}</Text>  {shortParkName(p.name)}
            </Text>
          </TouchableOpacity>
        ))}
        {Array.from({ length: open }, (_, i) => (
          <TouchableOpacity key={i} style={st.item} onPress={onOpenAll} activeOpacity={0.7} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <View style={st.ring}><Ionicons name="add" size={18} color={C.inkMute} /></View>
            <Text style={st.name}><Text style={st.place}>{top.length + i + 1}</Text></Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: {
    borderRadius: 20, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    paddingHorizontal: 16, paddingVertical: 14, gap: 12,
  },
  start: { flexDirection: 'row', alignItems: 'center' },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  title: { fontSize: 17, fontWeight: '800', color: C.ink },
  sub: { fontSize: 14, color: C.inkMute, marginTop: 2 },
  link: { fontSize: 14, fontWeight: '700', color: C.visited },
  row: { flexDirection: 'row', gap: 4, marginHorizontal: -4 },
  item: { flex: 1, minWidth: 0, alignItems: 'center', gap: 5 },
  name: { fontSize: 11.5, fontWeight: '600', lineHeight: 14, textAlign: 'center', color: C.ink },
  place: { fontWeight: '800', color: C.visited },
  list: { gap: 10 },
  itemLarge: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nameLarge: { flex: 1, fontSize: 15, fontWeight: '700', color: C.ink },
  ring: {
    width: 50, height: 50, margin: 4, borderRadius: 25,
    borderWidth: 1.2, borderStyle: 'dashed', borderColor: C.inkMute, opacity: 0.55,
    alignItems: 'center', justifyContent: 'center',
  },
});
