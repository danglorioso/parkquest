// Mirrors apps/web/src/lib/stateNames.ts
export const STATE_NAMES: Record<string, string> = {
  AL: 'Alabama',       AK: 'Alaska',        AZ: 'Arizona',       AR: 'Arkansas',
  CA: 'California',    CO: 'Colorado',      CT: 'Connecticut',   DE: 'Delaware',
  FL: 'Florida',       GA: 'Georgia',       HI: 'Hawaii',        ID: 'Idaho',
  IL: 'Illinois',      IN: 'Indiana',       IA: 'Iowa',          KS: 'Kansas',
  KY: 'Kentucky',      LA: 'Louisiana',     ME: 'Maine',         MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan',      MN: 'Minnesota',     MS: 'Mississippi',
  MO: 'Missouri',      MT: 'Montana',       NE: 'Nebraska',      NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey',    NM: 'New Mexico',    NY: 'New York',
  NC: 'North Carolina',ND: 'North Dakota',  OH: 'Ohio',          OK: 'Oklahoma',
  OR: 'Oregon',        PA: 'Pennsylvania',  RI: 'Rhode Island',  SC: 'South Carolina',
  SD: 'South Dakota',  TN: 'Tennessee',     TX: 'Texas',         UT: 'Utah',
  VT: 'Vermont',       VA: 'Virginia',      WA: 'Washington',    WV: 'West Virginia',
  WI: 'Wisconsin',     WY: 'Wyoming',
  AS: 'American Samoa', VI: 'Virgin Islands',
  DC: 'D.C.',           MP: 'N. Mariana Is.', GU: 'Guam',          PR: 'Puerto Rico',
};

export function fullStateName(code: string | null | undefined): string {
  if (!code) return '';
  return code
    .split(',')
    .map(s => STATE_NAMES[s.trim()] ?? s.trim())
    .join(', ');
}

/**
 * Every state a park is in (Dan, Dec 12): "Utah", "North Carolina and
 * Tennessee", "Wyoming, Montana and Idaho". Where a line has room for about
 * `max` characters, a longer list falls back to codes ("WY, MT, ID"), then to
 * a count ("14 states") for the long trails. One state is its name, or its
 * code when even that is too long.
 */
export function statesLabel(states: string | null | undefined, max = Infinity): string {
  const codes = (states ?? '').split(',').map(s => s.trim()).filter(Boolean);
  if (codes.length <= 1) {
    const name = fullStateName(codes[0]);
    return name.length <= max ? name : (codes[0] ?? '');
  }
  const names = codes.map(c => fullStateName(c));
  const full = `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  if (full.length <= max) return full;
  const short = codes.join(', ');
  return short.length <= max ? short : `${codes.length} states`;
}
