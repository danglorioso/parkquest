import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { PASSPORT_INK } from '@/components/PassportFace';
import type { YouStamp } from '@/components/YouTabs';
import { useLargeText } from '@/lib/responsive';

// Your first and latest stamps in gold on the open passport's cover (Dan,
// Dec 26), like the share image's, but with the words beside each stamp, so
// the row stays short and the stats page under it stays in view.

export interface PassportStampItem {
  label: string;
  stamp: YouStamp;
  /** The park's short name. */
  park: string;
  date: string;
}

export function PassportStamps({ items, small, onOpen }: {
  items: PassportStampItem[];
  /** A short screen: smaller stamps, so more of the stats page shows. */
  small?: boolean;
  onOpen: (stamp: YouStamp) => void;
}) {
  // At the accessibility text sizes the words go under the stamp.
  const large = useLargeText();
  return (
    <View style={st.row} pointerEvents="box-none">
      {items.map(({ label, stamp, park, date }) => (
        <TouchableOpacity
          key={label}
          style={[st.item, large && st.itemStacked]}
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
          <View style={large ? undefined : st.words}>
            <Text style={st.label} numberOfLines={large ? 2 : 1}>{label}</Text>
            <Text style={st.park} numberOfLines={3}>{park}</Text>
            <Text style={st.date} numberOfLines={1}>{date}</Text>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  // 20 in from the card's edges, as the face's own rows.
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingBottom: 22 },
  item: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  words: { flex: 1, minWidth: 0 },
  label: { fontSize: 11, fontWeight: '600', color: PASSPORT_INK.soft },
  park: { fontSize: 13, lineHeight: 16, fontWeight: '700', color: PASSPORT_INK.cream, letterSpacing: -0.2, marginTop: 1 },
  date: { fontSize: 11.5, color: PASSPORT_INK.soft, marginTop: 1 },
});
