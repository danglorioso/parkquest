import { StyleSheet, View } from 'react-native';
import { DuskScene } from '@/components/DuskScene';
import { EXPORT_H, EXPORT_W, PassportExportCard, type PassportExportData } from '@/components/PassportExportCard';
import { PASSPORT_CARD_RADIUS } from '@/components/PassportFace';

// The shared image (v3 redesign; Dan, Dec 11, after Flighty's share sheet):
// the passport card on a background, at a size picked for where it's going.
// Story is 9:16 for Instagram and the like, Post is 4:5 for a feed, and
// Sticker is the card alone on a clear background, to drop onto your own
// photo. Laid out at a fixed design width (360pt) so a 3x capture is 1080px
// wide.

export type ShareSize = 'story' | 'post' | 'sticker';
export type ShareBackground = 'cream' | 'forest' | 'dusk' | 'none';

const CARD_H = EXPORT_H.square;

export const SHARE_SIZES: Record<ShareSize, { w: number; h: number }> = {
  story: { w: 360, h: 640 },
  post: { w: 360, h: 450 },
  sticker: { w: EXPORT_W, h: CARD_H },
};

// How big the card sits on each canvas: room on the sides, and on a Post
// room above and below, so it reads as a card on a background.
const CARD_SCALE: Record<ShareSize, number> = {
  story: 0.84,
  post: (450 - 2 * 28) / CARD_H,
  sticker: 1,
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
  const s = CARD_SCALE[size];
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
          { width: EXPORT_W * s, height: CARD_H * s, borderRadius: PASSPORT_CARD_RADIUS * s },
          !sticker && st.shadow,
        ]}
      >
        <View style={{ flex: 1, borderRadius: PASSPORT_CARD_RADIUS * s, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', top: 0, left: 0, transform: [{ scale: s }], transformOrigin: 'top left' }}>
            <PassportExportCard data={data} variant="square" />
          </View>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  shadow: {
    backgroundColor: '#2F4430',
    shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.35, shadowRadius: 22,
  },
});
