import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { HolographicShine } from '@/components/HolographicShine';
import {
  PASSPORT_COVER, PASSPORT_INK, PASSPORT_LINES, PassportFace, passportSeal,
} from '@/components/PassportFace';
import { NATIONAL_PARK_COUNT, shortParkName } from '@parkquest/types';
import { ParkStamp } from '@/components/ParkStamp';
import { stampDateStr } from '@/lib/passport';

// The image version of the passport — what actually gets captured and
// shared/saved from the pre-share screen. It is the passport card itself
// (v2.1 redesign; Dan, Dec 4: match the new design): the same face, cover,
// gold guilloche and seal, made taller for the first and latest stamps and a
// parkquest.me footer above the MRZ. Rendered at a fixed design width
// (EXPORT_W pt) so captureRef's device-pixel-ratio scaling yields a crisp
// ~1080px-wide export on 3x devices. Two aspect variants: 'square' (4:5,
// feed/messages) and 'story' (9:16, IG stories).

export const EXPORT_W = 360;
export const EXPORT_H: Record<ExportVariant, number> = {
  // Taller than a plain 4:5 (was 450) — the pre-share screen fits this card
  // into the space between its top bar and destination row, and at 450 that
  // left a lot of dead green above/below on most phones. Grown along with
  // the internal spacing/type below so the extra height reads as a more
  // generously laid-out card, not just a bigger blank flex spacer.
  square: 520,
  story:  640,
};

// About where the seal sits on the card (behind Badges and the top right).
const SEAL_CY = 175;

export type ExportVariant = 'square' | 'story';

export interface ExportStamp {
  park_code: string;
  name: string;
  states: string;
  colorIdx: number;
  visited_date: string | null;
}

export interface PassportExportData {
  name: string;
  username: string;
  avatarUrl: string | null;
  joinDate: string | null;
  visitedCount: number;
  totalParks: number;
  areasVisited: number;
  areasTotal: number;
  badgeCount: number;
  /** Null when it couldn't be loaded: the image leaves it out. */
  friendCount: number | null;
  totalBadges: number;
  passportNo: string;
  mrzLine1: string;
  mrzLine2: string;
  firstStamp: ExportStamp | null;
  latestStamp: ExportStamp | null;
}

export function PassportExportCard({ data, variant }: { data: PassportExportData; variant: ExportVariant }) {
  const story = variant === 'story';
  const H = EXPORT_H[variant];
  const seal = useMemo(() => passportSeal(EXPORT_W, SEAL_CY), []);

  // The band's line, as on the card.
  const microprint = useMemo(() => {
    const parts = [
      (data.name || data.username || 'Explorer').toUpperCase(),
      data.joinDate ? `JOINED ${data.joinDate.toUpperCase()}` : null,
      data.firstStamp ? `FIRST STAMP ${shortPark(data.firstStamp.name).toUpperCase()}` : null,
      `${data.visitedCount} OF ${data.totalParks || NATIONAL_PARK_COUNT}`,
      'PARKQUEST.ME',
    ].filter(Boolean);
    return `${parts.join(' ✦ ')} ✦ `.repeat(3);
  }, [data]);

  const chips = [
    ...(data.firstStamp  ? [{ label: 'First stamp',  s: data.firstStamp }]  : []),
    ...(data.latestStamp ? [{ label: 'Latest stamp', s: data.latestStamp }] : []),
  ];

  const extra = (
    <>
      {chips.length > 0 && (
        <View style={st.chipRow}>
          {chips.map(({ label, s }) => (
            <View key={label} style={st.chip}>
              <Text style={st.chipLabel}>{label}</Text>
              <ParkStamp
                parkCode={s.park_code}
                name={s.name}
                states={s.states}
                colorIdx={s.colorIdx}
                size={story ? 100 : 84}
                idSuffix={`-export-${variant}`}
                inkColor={PASSPORT_INK.gold}
              />
              <Text style={st.chipName} numberOfLines={1}>{shortPark(s.name)}</Text>
              {s.visited_date ? <Text style={st.chipDate}>{stampDateStr(s.visited_date)}</Text> : null}
            </View>
          ))}
        </View>
      )}
      <View style={{ flex: 1 }} />
      {/* A plain brand line: people outside the app see this image. */}
      <View style={st.footer}>
        <Text style={st.corner}>NO · {data.passportNo}</Text>
        <Text style={st.brand}>parkquest.me</Text>
      </View>
    </>
  );

  return (
    <View style={[st.card, { width: EXPORT_W, height: H }]}>
      <HolographicShine
        staticSize={{ w: EXPORT_W, h: H }}
        seal={seal}
        edgeLockup={false}
        wavesAboveSeal
        staticShimmer
        {...PASSPORT_LINES}
      />
      <PassportFace
        avatarUrl={data.avatarUrl}
        name={data.name}
        username={data.username || null}
        microprint={microprint}
        stats={[
          { label: 'National Parks', value: String(data.visitedCount), of: String(data.totalParks || NATIONAL_PARK_COUNT) },
          { label: 'Park Areas', value: String(data.areasVisited) },
          { label: 'Badges', value: String(data.badgeCount) },
          ...(data.friendCount == null ? [] : [{ label: data.friendCount === 1 ? 'Friend' : 'Friends', value: String(data.friendCount) }]),
        ]}
        ticksFilled={data.visitedCount}
        ticksTotal={data.totalParks}
        mrzLine1={data.mrzLine1}
        mrzLine2={data.mrzLine2}
        extra={extra}
        fill
      />
    </View>
  );
}

const shortPark = shortParkName;

const st = StyleSheet.create({
  card: { overflow: 'hidden', backgroundColor: PASSPORT_COVER },
  chipRow: { flexDirection: 'row', gap: 10 },
  chip: { flex: 1, alignItems: 'center', gap: 5 },
  // Sentence case, like the design's other small labels off the document lines.
  chipLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3, color: PASSPORT_INK.soft },
  chipName: { fontSize: 13, fontWeight: '700', color: PASSPORT_INK.cream },
  chipDate: { fontFamily: 'JetBrainsMono_400Regular', fontSize: 10, color: PASSPORT_INK.mrz },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  corner: { fontSize: 9, fontWeight: '700', letterSpacing: 1.2, color: PASSPORT_INK.soft },
  brand: { fontSize: 14, fontWeight: '800', color: PASSPORT_INK.cream },
});
