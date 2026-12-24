// Text for the passport's machine-readable lines (the MRZ under the card).
// A real MRZ only has A–Z, 0–9 and the filler '<', so accented and special
// Latin letters are spelled without their marks (José → JOSE, Søren → SOREN,
// Weiß → WEISS) instead of being dropped (tester, Dec 18: "Jose" came out as
// "JOS"). Letters from other scripts have no spelling here and still drop out;
// the lines fall back to UNKNOWN / EXPLORER when nothing is left.

const SPECIAL: Record<string, string> = {
  ß: 'SS', ẞ: 'SS', Æ: 'AE', æ: 'AE', Œ: 'OE', œ: 'OE', Ø: 'O', ø: 'O',
  Þ: 'TH', þ: 'TH', Ð: 'D', ð: 'D', Đ: 'D', đ: 'D', Ł: 'L', ł: 'L', ı: 'I',
};

/** Uppercase, with accents and special Latin letters spelled in plain A–Z. */
export function mrzLatin(s: string): string {
  return s
    .replace(/[ßẞÆæŒœØøÞþÐðĐđŁłı]/g, c => SPECIAL[c] ?? c)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

/** The name as MRZ words: plain A–Z only, split on spaces. */
export function mrzNameParts(name: string): string[] {
  return mrzLatin(name).replace(/[^A-Z ]/g, '').split(' ').filter(Boolean);
}

/** A handle for the MRZ: A–Z and 0–9, anything else as the filler '<'. */
export function mrzHandle(username: string): string {
  return mrzLatin(username).replace(/[^A-Z0-9]/g, '<');
}
