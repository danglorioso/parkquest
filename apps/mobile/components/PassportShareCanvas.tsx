import { StyleSheet, View } from 'react-native';
import { DuskScene } from '@/components/DuskScene';
import { EXPORT_H, EXPORT_W, PassportExportCard, type PassportExportData } from '@/components/PassportExportCard';
import { PASSPORT_CARD_RADIUS } from '@/components/PassportFace';

// The shared image (v2.1 redesign; Dan, Dec 11, after Flighty's share sheet):
// the passport card on a background, at a size picked for where it's going.
// Story is 9:16 for Instagram and the like, Post is 4:5 for a feed, and
// Sticker is the card alone on a clear background, to drop onto your own
// photo. The card is drawn at its own size (360pt) and never scaled inside
// the image, which read a bit pixely (Dan, Dec 18): each canvas is sized
// around it instead, so a 3x capture draws the card at full resolution
// (Story about 1290 × 2290px, Post about 1425 × 1780px).

export type ShareSize = 'story' | 'post' | 'sticker';
export type ShareBackground = 'cream' | 'forest' | 'dusk' | 'none';

const CARD_H = EXPORT_H.square;

// How much of each canvas's width the card takes: room on the sides, and on
// a Post room above and below, so it reads as a card on a background. (The
// same proportions as when the canvases were 360pt wide and the card shrank.)
const CARD_SHARE: Record<ShareSize, number> = {
  story: 0.84,
  post: (450 - 2 * 28) / CARD_H,
  sticker: 1,
};

const canvasW = (size: ShareSize) => Math.round(EXPORT_W / CARD_SHARE[size]);
export const SHARE_SIZES: Record<ShareSize, { w: number; h: number }> = {
  story: { w: canvasW('story'), h: Math.round(canvasW('story') * 16 / 9) },
  post: { w: canvasW('post'), h: Math.round(canvasW('post') * 5 / 4) },
  sticker: { w: EXPORT_W, h: CARD_H },
};

export const SHARE_BG_COLORS: Record<Exclude<ShareBackground, 'dusk' | 'none'>, string> = {
  cream: '#F2EBDB',
  forest: '#141D16',
};

export function PassportShareCanvas({ data, size, background }: {
  data: PassportExportData;
  size: ShareSize;
  background: ShareBackground;
}) {
  const { w, h } = SHARE_SIZES[size];
  const sticker = size === 'sticker';
  const bg = sticker || background === 'none' ? 'transparent'
    : background === 'dusk' ? '#0E1B24'
    : SHARE_BG_COLORS[background];
  return (
    <View style={{ width: w, height: h, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {!sticker && background === 'dusk' && <DuskScene still style={StyleSheet.absoluteFillObject} />}
      {/* Two views: the outer casts the shadow, the inner clips the card's
          corners (one view's clip cuts its own shadow off). No shadow on a
          sticker, which is cut out to the card's own edge. */}
      <View
        style={[
          { width: EXPORT_W, height: CARD_H, borderRadius: PASSPORT_CARD_RADIUS },
          !sticker && st.shadow,
        ]}
      >
        <View style={{ flex: 1, borderRadius: PASSPORT_CARD_RADIUS, overflow: 'hidden' }}>
          <PassportExportCard data={data} variant="square" />
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  shadow: {
    backgroundColor: '#2F4430',
    // As it was at 360pt wide, grown with the canvas.
    shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.35, shadowRadius: 26,
  },
});
