import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Path } from 'react-native-svg';
import { TOP_FAVORITES, shortParkName, type FavoritePark } from '@parkquest/types';
import { Text } from '@/components/Text';
import { EXPORT_W } from '@/components/PassportExportCard';
import { PASSPORT_CARD_RADIUS } from '@/components/PassportFace';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { statesLabel } from '@/lib/stateNames';

// Your top five favorite parks as a share image (2.2; Dan, Dec 29): the
// National Parks card's dark surface and fixed colors, so it looks the same
// whatever the phone's appearance, with a stamp for each park in order.

export const FAVORITES_H = 500;

const BG = '#201D17';
const EDGE = 'rgba(240,234,217,0.14)';
const INK = '#F0EAD9';
const INK_SOFT = '#CDC6B5';
const INK_MUTE = '#948D7E';
const PAD = 26;

export function FavoritesExportCard({ name, username, avatarUrl, favorites }: {
  name: string;
  username: string;
  avatarUrl: string | null;
  favorites: FavoritePark[];
}) {
  const top = favorites.slice(0, TOP_FAVORITES);
  const handle = username && name ? `@${username}` : null;
  return (
    <View style={st.card}>
      <View style={st.who}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={st.avatar} />
        ) : (
          <View style={[st.avatar, st.avatarEmpty]}><Ionicons name="person" size={20} color={INK_MUTE} /></View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.name} numberOfLines={1} allowFontScaling={false}>{name || username}</Text>
          {handle ? <Text style={st.handle} numberOfLines={1} allowFontScaling={false}>{handle}</Text> : null}
        </View>
      </View>
      <Text style={st.title} allowFontScaling={false}>{top.length > 1 ? `My top ${top.length} parks` : 'My favorite park'}</Text>
      <View style={st.list}>
        {top.map((p, i) => (
          <View key={p.park_code} style={st.row}>
            <Text style={st.place} allowFontScaling={false}>{i + 1}</Text>
            <ParkStamp parkCode={p.park_code} name={p.name} states={p.states} colorIdx={stampSeed(p.park_code)} size={52} idSuffix="-share" dark />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={st.park} numberOfLines={1} allowFontScaling={false}>{shortParkName(p.name)}</Text>
              <Text style={st.state} numberOfLines={1} allowFontScaling={false}>{statesLabel(p.states, 28)}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={st.footer}>
        <View style={st.brand}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#4E8264" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: -2 }}>
            <Path d="M3 20L9 9l3 5 3-7 6 13H3z" />
            <Circle cx={20} cy={4} r={3.5} fill="#D89A3A" stroke="none" />
          </Svg>
          <Text style={st.brandName} allowFontScaling={false}>Park<Text style={{ fontWeight: '500' }} allowFontScaling={false}>Quest</Text></Text>
        </View>
        <Text style={st.url} allowFontScaling={false}>parkquest.me</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: {
    width: EXPORT_W, height: FAVORITES_H, padding: PAD, paddingBottom: 22,
    backgroundColor: BG, borderRadius: PASSPORT_CARD_RADIUS, borderWidth: 0.5, borderColor: EDGE,
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  avatarEmpty: { backgroundColor: 'rgba(240,234,217,0.08)', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3, color: INK },
  handle: { fontSize: 13.5, color: INK_MUTE, marginTop: 1 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.6, color: INK, marginTop: 18 },
  list: { flex: 1, justifyContent: 'center', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  place: { width: 18, fontSize: 20, fontWeight: '800', color: INK_SOFT, fontVariant: ['tabular-nums'] },
  park: { fontSize: 17, fontWeight: '700', color: INK },
  state: { fontSize: 13, color: INK_MUTE, marginTop: 1 },
  footer: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderTopWidth: 0.5, borderTopColor: EDGE, paddingTop: 14,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandName: { fontSize: 16, fontWeight: '800', letterSpacing: -0.4, color: INK },
  url: { fontSize: 13.5, fontWeight: '600', color: INK_SOFT },
});
