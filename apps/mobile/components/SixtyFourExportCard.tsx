import { Image, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Path } from 'react-native-svg';
import { EXPORT_W } from '@/components/PassportExportCard';
import { PASSPORT_CARD_RADIUS } from '@/components/PassportFace';
import { NATIONAL_PARK_COUNT, parkCountName, parkDotColumns } from '@parkquest/types';

// The National Parks card as a share image (v2.1 redesign; Dan, Dec 23): Explore's
// card of one dot per National Park, green for visited, a gold ring for the
// bucket list, and a faint ring for the rest, with whose it is and the
// ParkQuest name, since people outside the app see it. Drawn on the app's
// dark surface in fixed colors, whatever the phone's appearance: the green
// and gold read best on it, and the image looks the same for everyone. The
// same width as the passport card, so the share screen's sizes fit both.

export type ParkDot = 'visited' | 'bucket' | 'none';

export const SIXTY_FOUR_H = 436;

const BG = '#201D17';
const EDGE = 'rgba(240,234,217,0.14)';
const INK = '#F0EAD9';
const INK_SOFT = '#CDC6B5';
const INK_MUTE = '#948D7E';
const VISITED = '#5DB582';
const GOLD = '#E0A44A';
const NONE = 'rgba(240,234,217,0.24)';
const ACCENT = '#D8814F';
const BRAND = '#4E8264';
const SUN = '#D89A3A';

const PAD = 26;
const GAP = 5;

export function SixtyFourExportCard({ name, username, avatarUrl, dots }: {
  name: string;
  username: string;
  avatarUrl: string | null;
  /** One per National Park, in Explore's order (by name). */
  dots: ParkDot[];
}) {
  const total = dots.length || NATIONAL_PARK_COUNT;
  const visited = dots.filter(d => d === 'visited').length;
  const toGo = total - visited;
  const cols = parkDotColumns(total);
  const dot = Math.floor((EXPORT_W - PAD * 2 - GAP * (cols - 1)) / cols);
  const dotSize = { width: dot, height: dot, borderRadius: dot / 2 };
  const title = name || username;

  return (
    <View style={st.card}>
      {/* Whose it is */}
      <View style={st.who}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={st.avatar} />
        ) : (
          <View style={[st.avatar, st.avatarEmpty]}>
            <Ionicons name="person" size={20} color={INK_MUTE} />
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          {title ? <Text style={st.name} numberOfLines={1}>{title}</Text> : null}
          {username && name ? <Text style={st.handle} numberOfLines={1}>@{username}</Text> : null}
        </View>
      </View>

      {/* As on Explore: the card's name and what's left, then the count */}
      <View style={st.labelRow}>
        <Text style={st.label}>The {parkCountName(total)}</Text>
        <Text style={st.toGo}>{toGo > 0 ? `${toGo} to go` : 'Every one'}</Text>
      </View>
      <View style={st.countRow}>
        <Text style={st.bigNum}>{visited}</Text>
        <Text style={st.bigOf}>of {total} National Parks</Text>
      </View>

      {/* Full rows (five of 13), each spread edge to edge: rounding the dot down
          leaves a few points over, and the grid should end on the same
          right edge as "to go" above it. */}
      <View style={st.dots}>
        {Array.from({ length: Math.ceil(total / cols) }, (_, row) => row).map(row => (
          <View key={row} style={st.dotRow}>
            {dots.slice(row * cols, (row + 1) * cols).map((d, i) => (
              <View
                key={i}
                style={[
                  dotSize,
                  d === 'visited' ? { backgroundColor: VISITED } : { borderWidth: 1.2, borderColor: d === 'bucket' ? GOLD : NONE },
                ]}
              />
            ))}
          </View>
        ))}
      </View>

      {/* What the dots mean, for people who've never seen the app */}
      <View style={st.legend}>
        <Key swatch={{ backgroundColor: VISITED }} label="Visited" />
        <Key swatch={{ borderWidth: 1.2, borderColor: GOLD }} label="Bucket list" />
        <Key swatch={{ borderWidth: 1.2, borderColor: NONE }} label="Not yet" />
      </View>

      <View style={{ flex: 1 }} />

      <View style={st.footer}>
        <View style={st.brand}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={BRAND} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: -2 }}>
            <Path d="M3 20L9 9l3 5 3-7 6 13H3z" />
            <Circle cx={20} cy={4} r={3.5} fill={SUN} stroke="none" />
          </Svg>
          <Text style={st.brandName}>Park<Text style={{ fontWeight: '500' }}>Quest</Text></Text>
        </View>
        <Text style={st.url}>parkquest.me</Text>
      </View>
    </View>
  );
}

function Key({ swatch, label }: { swatch: object; label: string }) {
  return (
    <View style={st.key}>
      <View style={[st.keyDot, swatch]} />
      <Text style={st.keyText}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  card: {
    width: EXPORT_W, height: SIXTY_FOUR_H, padding: PAD,
    backgroundColor: BG, borderRadius: PASSPORT_CARD_RADIUS,
    borderWidth: 0.5, borderColor: EDGE,
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 28 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  avatarEmpty: { backgroundColor: 'rgba(240,234,217,0.08)', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3, color: INK },
  handle: { fontSize: 13.5, color: INK_MUTE, marginTop: 1 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 16, fontWeight: '800', letterSpacing: -0.3, color: INK },
  toGo: { fontSize: 14, fontWeight: '700', color: ACCENT },
  countRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 6 },
  bigNum: { fontSize: 60, fontWeight: '800', letterSpacing: -2, lineHeight: 62, color: INK },
  bigOf: { fontSize: 17, color: INK_SOFT },
  dots: { gap: GAP, marginTop: 18 },
  dotRow: { flexDirection: 'row', justifyContent: 'space-between' },
  legend: { flexDirection: 'row', gap: 16, marginTop: 16 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyDot: { width: 9, height: 9, borderRadius: 4.5 },
  keyText: { fontSize: 12.5, color: INK_SOFT },
  footer: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderTopWidth: 0.5, borderTopColor: EDGE, paddingTop: 16,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandName: { fontSize: 16, fontWeight: '800', letterSpacing: -0.4, color: INK },
  url: { fontSize: 13.5, fontWeight: '600', color: INK_SOFT },
});
