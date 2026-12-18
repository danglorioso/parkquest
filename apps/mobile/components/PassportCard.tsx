import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useContentWidth } from '@/lib/tabBar';
import { HolographicShine } from '@/components/HolographicShine';
import { PASSPORT_CARD_RADIUS, PASSPORT_COVER, PASSPORT_LINES, PassportFace, passportSeal } from '@/components/PassportFace';
import { buildMrzLines } from '@/lib/passport';

// The holographic passport card for any person (v2.1 redesign): the same
// face, foil, seal, microprint and MRZ as the You page, on a card of its own.
// The You page keeps its own version (the card is a hole in the page that
// opens into the full passport); everything else uses this.

export interface PassportPerson {
  userId: string;
  name: string | null;
  username: string | null;
  avatarUrl: string | null;
  /** ISO date the account was made. */
  joinedAt: string | null;
  parksVisited: number;
  parksTotal: number;
  areasVisited: number;
  badgeCount: number;
  /** Their first visit we can see, for the microprint. */
  firstStamp?: { parkName: string; date: string } | null;
}

const CARD_INSET = 16;
// About the card's height, for the pattern and the seal (constants, so the
// pattern isn't rebuilt when the card is laid out).
const CARD_H = 330;

const monthYear = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase();

export function PassportCard({ person, onShare }: { person: PassportPerson; onShare?: () => void }) {
  const width = useContentWidth();
  const cardW = Math.min(width - CARD_INSET * 2, 560);

  const seal = useMemo(() => passportSeal(cardW, CARD_H * 0.5), [cardW]);
  const name = person.name || person.username || 'Explorer';

  const microprint = useMemo(() => {
    const since = person.firstStamp?.date ?? person.joinedAt;
    const parts = [
      name.toUpperCase(),
      since ? `HOLDER SINCE ${monthYear(since)}` : null,
      person.firstStamp ? `FIRST STAMP ${person.firstStamp.parkName.toUpperCase()}` : null,
      `${person.parksVisited} OF ${person.parksTotal || 64}`,
    ].filter(Boolean);
    return `${parts.join(' ✦ ')} ✦ `.repeat(3);
  }, [name, person.firstStamp, person.joinedAt, person.parksVisited, person.parksTotal]);

  const [mrzLine1, mrzLine2] = buildMrzLines({
    name,
    username: person.username ?? '',
    userId: person.userId,
    createdAt: person.joinedAt ? new Date(person.joinedAt) : null,
    visitedCount: person.parksVisited,
  });

  return (
    <View style={[styles.card, { width: cardW, backgroundColor: PASSPORT_COVER }]}>
      <HolographicShine
        staticSize={{ w: cardW, h: CARD_H }}
        seal={seal}
        edgeLockup={false}
        wavesAboveSeal
        {...PASSPORT_LINES}
      />
      <PassportFace
        avatarUrl={person.avatarUrl}
        name={person.name}
        username={person.username}
        microprint={microprint}
        stats={[
          { label: 'National Parks', value: String(person.parksVisited), of: String(person.parksTotal || 64) },
          { label: 'Park Areas', value: String(person.areasVisited) },
          { label: 'Badges', value: String(person.badgeCount) },
        ]}
        ticksFilled={person.parksVisited}
        mrzLine1={mrzLine1}
        mrzLine2={mrzLine2}
        onShare={onShare}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // One view clips every layer (foil, lines, seal, bands) to the corners.
  // No shadow here: a shadow on a clipping view is cut off, so a card that
  // needs one wraps this in an unclipped view that carries it.
  card: {
    alignSelf: 'center',
    borderRadius: PASSPORT_CARD_RADIUS,
    overflow: 'hidden',
  },
});
