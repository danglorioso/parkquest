import { useWindowDimensions } from 'react-native';
import { useContentWidth } from '@/lib/tabBar';

// Larger Text (v2.1.1, Dan, Dec 26): iOS's accessibility text sizes start at
// 1.79x in React Native (AX1). From there, text that sat beside other text
// goes under it and two-up grids go one-up, the way iOS's own apps switch
// at those sizes. See components/Text.tsx for how far text grows.
export const LARGE_TEXT_SCALE = 1.6;

/** True at iOS's accessibility text sizes. */
export function useLargeText() {
  return useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
}

/** How much wider a fixed-width card in a sideways row draws so its text
    fits: the text size, from 1 up to 1.8. */
export function useCardScale() {
  const { fontScale } = useWindowDimensions();
  return Math.min(Math.max(fontScale, 1), 1.8);
}

// iPad mini portrait (744pt) is the narrowest real iPad — comfortably above
// any iPhone's portrait width (max ~430pt, Pro Max) since the app is
// portrait-locked (app.json orientation: "portrait"), so this only trips on
// iPad-class screens, not a wide iPhone. Width-based rather than
// Platform.isPad so Split View/Slide Over at a narrow width correctly falls
// back to one column instead of cramming a grid into a slice of the screen.
const GRID_BREAKPOINT = 700;
// Gap between grid columns/rows and the two cards' combined width can't
// exceed the container width, so each column is (100% - gap) / 2 wide —
// callers multiply this fraction by their own content width.
export const FEED_GRID_GAP = 16;

// Feed-style post lists (main feed, profile posts, park community posts) go
// two-up at iPad width instead of one full-width column — a single post's
// photo filling the whole iPad screen was too large to see a full post
// without scrolling. Returns 1 on phones/narrow Split View, 2 at iPad width.
export function useFeedColumns(): 1 | 2 {
  const width = useContentWidth();
  return width >= GRID_BREAKPOINT ? 2 : 1;
}

// You (v2.1 redesign, iPad): the page and the passport behind it are a centered
// column this wide on iPad, so the card doesn't stretch across the screen and
// rotating doesn't break it (both iPad orientations are wider, so it's the
// same width either way). Phones are narrower, so nothing changes there.
export const YOU_COLUMN = 600;

// Map (v2.1 redesign, iPad): the park sheet is a column this wide on the left,
// inset from the edge, instead of spanning the screen. Its half and full
// stops work as on iPhone.
export const MAP_PANEL_W = 440;
export const MAP_PANEL_INSET = 16;


// Explore (v2.1 redesign, iPad): when the page beside the sidebar is at least
// this wide (iPad 11" and 13" in landscape), Your recent trips, Great in
// {month} and Trending move into a rail on the right, as on the web. The rail
// is this wide, its padding included; the main column takes the rest.
// Narrower (portrait, iPad mini, Split View) keeps one column.
// The main column's cards end 20pt before the rail, the same as the gap
// between the sidebar and the page (Dan, Dec 11). Its sideways rows (Picked
// for you, Collections) are clipped `left` short of the rail, so a cut-off
// card doesn't touch it: the column is drawn that much wider than it shows.
export const EXPLORE_RAIL_MIN = 860;
export const EXPLORE_RAIL_W = 330;
export const EXPLORE_RAIL_PAD = { left: 12, right: 20 };

/** True when Explore shows its right rail (iPad, wide enough). */
export function useExploreRail() {
  return useContentWidth() >= EXPLORE_RAIL_MIN;
}

// You (v2.1 redesign, iPad): when the page beside the sidebar is at least this
// wide (11" and 13" in landscape), the passport card and the Support /
// Account groups are a left column this wide, 20pt in, and Stamps · Journal
// · Badges fill the rest (parkquest-design-details.md). Narrower keeps the
// centered YOU_COLUMN. The design drew the column 380pt; Dan, Dec 11: the
// card should be at least as wide as on a phone (400pt on a Pro Max), so 460.
export const YOU_SPLIT_MIN = 860;
export const YOU_LEFT_W = 460;
export const YOU_SPLIT_PAD = 20;
export const YOU_SPLIT_GAP = 24;

// Park page (Dan, Jan 1, 2027): on an iPad on its side, two photos share the
// cover and Info is two columns, like the website's. Every full-size iPad and
// the mini are wider than this in landscape; portrait keeps one column, even on
// the 13" (1024pt), because it's taller than it is wide.
const PARK_SPLIT_MIN = 1000;
export const PARK_WIDE_W = 1240;

/** True when the park's full page is two columns (iPad in landscape). */
export function useParkSplit() {
  const { height } = useWindowDimensions();
  const width = useContentWidth();
  return width >= PARK_SPLIT_MIN && width > height;
}

/** True when You is two columns (iPad, wide enough). */
export function useYouSplit() {
  return useContentWidth() >= YOU_SPLIT_MIN;
}
