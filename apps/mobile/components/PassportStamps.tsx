import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { PASSPORT_INK } from '@/components/PassportFace';
import type { YouStamp } from '@/components/YouTabs';

// Your first and latest stamps in gold on the open passport's cover (Dan,
// Dec 26), like the share image's, but with the words beside each stamp, so
// the row stays short and the stats page under it stays in view. For the same
// reason the words grow only a little with the text size; at the large sizes
// the stats page says the same in full (YourStats).
const MAX_SCALE = 1.2;

export interface PassportStampItem {
  label: string;
  stamp: YouStamp;
  /** The park's short name. */
  park: string;
  date: string;
}

export function PassportStamps({ items, small, onOpen }: {
  items: PassportStampItem[];
  /** A short or narrow phone: smaller stamps, so more of the stats page
      shows and the names fit beside them. */
  small?: boolean;
  onOpen: (stamp: YouStamp) => void;
}) {
  // Only a first stamp: it sits in the middle of the row, as wide as its words.
  const one = items.length === 1;
  return (
    <View style={[st.row, small && st.rowSmall, one && st.rowOne]} pointerEvents="box-none">
      {items.map(({ label, stamp, park, date }) => (
        <TouchableOpacity
          key={label}
          style={one ? st.itemOne : st.item}
          onPress={() => onOpen(stamp)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${park}, ${date}`}
        >
          <ParkStamp
            parkCode={stamp.park_code}
            name={stamp.name}
            states={stamp.states}
            colorIdx={stampSeed(stamp.park_code)}
            size={small ? 52 : 62}
            idSuffix={`-cover-${label}`}
            inkColor={PASSPORT_INK.gold}
          />
          <View style={one ? st.wordsOne : st.words}>
            <Text style={st.label} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE} adjustsFontSizeToFit={!one} minimumFontScale={0.8}>{label}</Text>
            <Text style={[st.park, small && st.parkSmall]} numberOfLines={3} maxFontSizeMultiplier={MAX_SCALE} adjustsFontSizeToFit={!one} minimumFontScale={0.85}>{park}</Text>
            <Text style={st.date} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE} adjustsFontSizeToFit={!one} minimumFontScale={0.8}>{date}</Text>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  // 20 in from the card's edges, as the face's own rows.
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingBottom: 22 },
  rowSmall: { paddingBottom: 14 },
  rowOne: { justifyContent: 'center' },
  item: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemOne: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  words: { flex: 1, minWidth: 0 },
  wordsOne: { flexShrink: 1 },
  label: { fontSize: 11, fontWeight: '600', color: PASSPORT_INK.soft },
  park: { fontSize: 13, lineHeight: 16, fontWeight: '700', color: PASSPORT_INK.cream, letterSpacing: -0.2, marginTop: 1 },
  parkSmall: { fontSize: 12, lineHeight: 15 },
  date: { fontSize: 11.5, color: PASSPORT_INK.soft, marginTop: 1 },
});
