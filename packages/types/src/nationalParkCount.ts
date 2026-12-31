/**
 * How many National Parks there are, for a screen that has to show a number
 * before the parks load, and for copy built into a page (the site's title and
 * share card). Everything else counts the parks with `is_national_park` set.
 * Raise it when Congress adds one: Ocmulgee Mounds became the 65th on
 * December 30, 2026.
 */
export const NATIONAL_PARK_COUNT = 65;

/**
 * Columns for a grid of one dot per National Park: whichever of 13 to 17 fills
 * the last row best, and the most columns on a tie. 64 is four rows of 16, and
 * 65 is five of 13.
 */
export function parkDotColumns(total: number): number {
  let best = 16;
  let bestEmpty = Infinity;
  for (let cols = 17; cols >= 13; cols--) {
    const empty = (cols - (total % cols)) % cols;
    if (empty < bestEmpty) {
      best = cols;
      bestEmpty = empty;
    }
  }
  return best;
}

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

/** The count as the dots card's name: 65 is "Sixty-Five". Digits outside 20 to 99. */
export function parkCountName(total: number): string {
  if (!Number.isInteger(total) || total < 20 || total > 99) return String(total);
  const ones = ONES[total % 10];
  return TENS[Math.floor(total / 10)] + (ones && `-${ones}`);
}
