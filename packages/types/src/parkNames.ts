/**
 * A park's name without its designation, for labels and lines where space is
 * tight: "Zion National Park" → "Zion", "Saugus Iron Works National Historic
 * Site" → "Saugus Iron Works", "Boston Harbor Islands National Recreation
 * Area" → "Boston Harbor Islands", "Cape Cod National Seashore" → "Cape Cod".
 * Handles "National Park & Preserve", "National and State Parks" and the one
 * park named "National Park of American Samoa" (a prefix, not a suffix).
 * One copy for both apps, so every map and list shortens the same way.
 */
export function shortParkName(name: string): string {
  return name
    .replace(/^National Park of (the )?/i, '')
    .replace(/ National (?:Historical )?(?:and State )?Parks?(?: (?:&|and) Preserve)?$/i, '')
    .replace(/ National (?:Monuments?|Historic Sites?|Preserve|Recreation Area|Seashore|Lakeshore|Memorial|Battlefield(?: Park| Site)?|Military Park|Parkway|Scenic Riverways?|Scenic River|Wild and Scenic River|River|Reserve)(?: (?:&|and) Preserve)?$/i, '')
    .trim();
}
