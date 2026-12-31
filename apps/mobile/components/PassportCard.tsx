import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, InteractionManager, StyleSheet, View } from 'react-native';
import { useContentWidth } from '@/lib/tabBar';
import { HolographicShine, prepareShine } from '@/components/HolographicShine';
import { PASSPORT_CARD_RADIUS, PASSPORT_COVER, PASSPORT_LINES, PassportFace, passportSeal } from '@/components/PassportFace';
import { buildMrzLines } from '@/lib/passport';
import { NATIONAL_PARK_COUNT } from '@parkquest/types';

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

const cardWidth = (width: number) => Math.min(width - CARD_INSET * 2, 560);

/** Works out the card's engraving before a page that opens on it, once this one is idle. */
export function usePreparePassportCard() {
  const cardW = cardWidth(useContentWidth());
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() =>
      prepareShine(cardW, CARD_H, passportSeal(cardW, CARD_H * 0.5), PASSPORT_LINES.fineWaves));
    return () => task.cancel();
  }, [cardW]);
}

const monthYear = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase();

export function PassportCard({ person, onShare, foilAfter }: {
  person: PassportPerson; onShare?: () => void;
  /** Milliseconds to wait before the engraving, which then fades in. It's the
      slow part to draw, so a page that opens on the card shows everything
      else first and keeps its entrance smooth. */
  foilAfter?: number;
}) {
  const cardW = cardWidth(useContentWidth());
  const [foil, setFoil] = useState(!foilAfter);
  const foilIn = useRef(new Animated.Value(foilAfter ? 0 : 1)).current;
  useEffect(() => {
    if (!foilAfter) return;
    const t = setTimeout(() => setFoil(true), foilAfter);
    return () => clearTimeout(t);
  }, [foilAfter]);
  useEffect(() => {
    if (foil && foilAfter) Animated.timing(foilIn, { toValue: 1, duration: 450, useNativeDriver: true }).start();
  }, [foil, foilAfter, foilIn]);

  const seal = useMemo(() => passportSeal(cardW, CARD_H * 0.5), [cardW]);
  const name = person.name || person.username || 'Explorer';

  const microprint = useMemo(() => {
    const since = person.firstStamp?.date ?? person.joinedAt;
    const parts = [
      name.toUpperCase(),
      since ? `HOLDER SINCE ${monthYear(since)}` : null,
      person.firstStamp ? `FIRST STAMP ${person.firstStamp.parkName.toUpperCase()}` : null,
      `${person.parksVisited} OF ${person.parksTotal || NATIONAL_PARK_COUNT}`,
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
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: foilIn }]} pointerEvents="none">
        {foil ? (
          <HolographicShine
            staticSize={{ w: cardW, h: CARD_H }}
            seal={seal}
            edgeLockup={false}
            wavesAboveSeal
            {...PASSPORT_LINES}
          />
        ) : null}
      </Animated.View>
      <PassportFace
        avatarUrl={person.avatarUrl}
        name={person.name}
        username={person.username}
        microprint={microprint}
        stats={[
          { label: 'National Parks', value: String(person.parksVisited), of: String(person.parksTotal || NATIONAL_PARK_COUNT) },
          { label: 'Park Areas', value: String(person.areasVisited) },
          { label: 'Badges', value: String(person.badgeCount) },
        ]}
        ticksFilled={person.parksVisited}
        ticksTotal={person.parksTotal}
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
