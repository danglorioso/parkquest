import { INTERESTS, parkSuitsInterest, type InterestId } from './interests';
import { shortParkName } from './parkNames';
import type { Collection } from './collections';

// How well a park fits someone, worked out on the device from their own trips
// and interests (2.1.1). Shared by the app and the web, so Picked for you, the
// "N% match" line and Great in {month} all agree.
//
// 1. Each park becomes a list of traits (canyons, coast, wildlife…), from its
//    NPS activities and topics and the curated collections. Traits few parks
//    have count for more, and the average park is taken away, so what's left
//    is what makes a park different.
// 2. Someone's taste adds up the parks they've been to. A trip counts for more
//    the more recent it is and the more they liked it, and a trip they didn't
//    enjoy counts against parks like it. What they did there counts a little.
// 3. A park's fit mixes the interests they picked with how close it is to that
//    taste. The more trips there are to go on, the more taste counts.
//
// Ratings only ever steer the order: nothing on screen may mention them, say
// that a park was liked or disliked, or show a trip that didn't go well.

export interface TasteTrip {
  park_code: string;
  park_name?: string | null;
  visited_date?: string | null;
  is_bucket_list?: boolean | null;
  rating?: number | null;
  would_return?: string | null;
  activities?: string[] | null;
}

export interface ParkFit {
  /** 0 to 1. */
  score: number;
  /** The picked interests the park suits. */
  hits: InterestId[];
  /** The short name of a recent trip this park is a lot like, or null. */
  like: string | null;
}

export interface Taste {
  /** Null when there's nothing to go on, or nothing that fits. */
  fit: (parkCode: string) => ParkFit | null;
  /** How alike two parks are: 1 = the same traits, 0 = no more than average. */
  alike: (a: string, b: string) => number;
  /** True once there's at least one trip to a park with known traits. */
  hasTrips: boolean;
}

// NPS activity and topic names, lowercase, that show a trait. Names nearly
// every park has (shopping, park film, junior ranger program) are left out.
const TRAITS: Record<string, readonly string[]> = {
  peaks: ['mountains', 'mountain climbing', 'mountaineering'],
  ice: ['glaciers', 'arctic', 'tundra', 'ice climbing', 'aurora borealis', 'dog sledding'],
  canyons: ['canyons and canyonlands', 'canyoneering', 'arches', 'buttes', 'plateaus and mesas', 'rock landscapes and features'],
  caves: ['caves, caverns and karst', 'caving'],
  volcanic: ['volcanoes', 'geothermal', 'geysers', 'hot springs'],
  dunes: ['dunes'],
  coast: ['coasts, islands and atolls', 'oceans', 'estuaries and mangroves', 'saltwater swimming', 'saltwater fishing', 'surfing', 'lighthouses'],
  reef: ['coral reefs', 'snorkeling', 'scuba diving', 'diving', 'the tropics'],
  lakes: ['lakes', 'freshwater swimming', 'motorized boating', 'boating', 'sailing'],
  paddling: ['paddling', 'kayaking', 'canoeing', 'stand up paddleboarding', 'water trails', 'canoe or kayak camping'],
  rivers: ['river and riparian', 'whitewater rafting', 'rafting', 'river tubing', 'tubing', 'headwaters'],
  waterfalls: ['waterfalls'],
  wetlands: ['wetlands', 'swamps', 'marshes', 'alligators or crocodiles'],
  forest: ['forests and woodlands', 'coniferous forests', 'deciduous forests', 'rainforest'],
  prairie: ['grasslands', 'prairies', 'bison', 'horses (wild)'],
  bigAnimals: ['wolves', 'elk', 'cats (wild)', 'whales', 'bison', 'migrations'],
  wildlife: ['wildlife watching', 'wildlife', 'animals'],
  birds: ['birdwatching', 'birding'],
  nightSky: ['stargazing', 'astronomy', 'night sky', 'planetarium'],
  hiking: ['hiking', 'front-country hiking'],
  backcountry: ['backcountry hiking', 'backcountry camping', 'backpacking', 'wilderness', 'off-trail permitted hiking'],
  climbing: ['climbing', 'rock climbing', 'bouldering', 'mountain climbing'],
  snow: ['skiing', 'cross-country skiing', 'downhill skiing', 'snowshoeing', 'snow play', 'snowmobiling', 'snow tubing'],
  camping: ['camping', 'car or front country camping', 'rv camping', 'group camping'],
  driving: ['scenic driving', 'self-guided tours - auto', 'auto and atv'],
  fishing: ['fishing', 'fly fishing', 'freshwater fishing', 'saltwater fishing'],
  biking: ['biking', 'road biking', 'mountain biking', 'cycling'],
  horseback: ['horseback riding', 'horse trekking', 'horse camping (see also horse/stock use)', 'horse camping (see also camping)'],
  fossils: ['fossils and paleontology', 'dinosaur', 'petrified wood', 'ancient seas'],
  nativeHistory: ['ruins', 'cliff dwellings', 'archeology', 'hunting and gathering'],
  military: ['military', 'battlefields', 'forts', 'civil war', 'american revolution', 'wars and conflicts', 'artillery', 'world war ii'],
  people: ['presidents', 'civil rights', 'african american heritage', 'social movements', "women's history", 'birthplace', 'enslavement'],
  industry: ['industry', 'mining', 'trains and railroads', 'factories', 'mills', 'canals', 'engineering', 'maritime'],
  museums: ['museum exhibits', 'living history', 'architecture and building', 'guided tours', 'tours'],
};
const TRAIT_IDS = Object.keys(TRAITS);

// Curated lists are a stronger sign than tags. Only the ones that say what a
// park is like: not where it is, how popular it is, or when to go.
const COLLECTION_TRAITS: Record<string, string> = {
  'dark-sky-parks': 'nightSky',
  'big-hikes': 'hiking',
  wildlife: 'wildlife',
  'water-days': 'lakes',
  'scenic-drives': 'driving',
  'under-the-radar': 'quiet',
  'giant-trees': 'forest',
  'fossils-and-dinosaurs': 'fossils',
  'volcano-country': 'volcanic',
  'cliff-homes-and-pueblos': 'nativeHistory',
};
const ALL_TRAITS = [...TRAIT_IDS, 'quiet'];

// NPS keeps Sequoia and Kings Canyon as one park.
const NPS_CODE: Record<string, string> = { sequ: 'seki', king: 'seki' };
/** A park's NPS activity and topic names, from a map keyed by NPS code. */
export const tagsFor = (tags: Map<string, Set<string>> | null | undefined, code: string) =>
  tags?.get(code) ?? tags?.get(NPS_CODE[code] ?? '');

type Vec = Float64Array;
const DAY = 86_400_000;
const HALF_LIFE_DAYS = 550;
// A great trip still says something years later.
const OLD_TRIP_FLOOR = 0.3;
const LIKE_MAX_DAYS = 3 * 365;
const LIKE_MIN = 0.55;

const dot = (a: Vec, b: Vec) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
function unit(v: Vec): Vec {
  const len = Math.sqrt(dot(v, v));
  return len > 0 ? v.map(x => x / len) : v;
}

/**
 * How much a trip was enjoyed, from -1 to 1. Ratings are read against the
 * person's own average, since some people give everything a 5. A trip with no
 * rating counts as a mildly good one: they chose to go.
 */
function enjoyment(t: TasteTrip, usual: number): number {
  let e = 0.45;
  if (t.rating != null && t.rating > 0) e = clamp(0.45 + (t.rating - usual) * 0.45 + (t.rating - 3.5) * 0.15, -1, 1);
  if (t.would_return === 'yes') e += 0.2;
  if (t.would_return === 'no') e -= 0.6;
  return clamp(e, -1, 1);
}

export function buildTaste({ collections, tags, interests, trips, now }: {
  collections: Collection[];
  /** Each park's NPS activity and topic names, lowercase, by NPS code. */
  tags: Map<string, Set<string>> | null | undefined;
  interests: InterestId[];
  trips: readonly TasteTrip[];
  now: Date;
}): Taste {
  const bySlug = new Map(collections.map(c => [c.slug, new Set(c.park_codes)]));

  const strengths = (code: string): Vec => {
    const v = new Float64Array(ALL_TRAITS.length);
    const has = tagsFor(tags, code);
    if (has) TRAIT_IDS.forEach((id, i) => { v[i] = Math.min(TRAITS[id].filter(t => has.has(t)).length, 2) / 2; });
    for (const [slug, trait] of Object.entries(COLLECTION_TRAITS)) {
      if (bySlug.get(slug)?.has(code)) v[ALL_TRAITS.indexOf(trait)] = 1.5;
    }
    return v;
  };

  // The average is taken over the big parks: most NPS units are small
  // historic sites, next to which every National Park looks the same.
  const rows = [...(tags?.keys() ?? [])].map(strengths);
  const big = rows.filter(v => v.filter(x => x > 0).length >= 10);
  const size = Math.max(big.length, 1);
  const mean = new Float64Array(ALL_TRAITS.length).map((_, i) => big.reduce((s, v) => s + v[i], 0) / size);
  const rarity = mean.map((_, i) => Math.log(1 + size / (1 + big.filter(v => v[i] > 0).length)));

  const vectors = new Map<string, Vec | null>();
  const vector = (code: string): Vec | null => {
    let v = vectors.get(code);
    if (v === undefined) {
      const raw = strengths(code);
      v = big.length && raw.some(x => x > 0) ? unit(raw.map((x, i) => (x - mean[i]) * rarity[i])) : null;
      vectors.set(code, v);
    }
    return v;
  };

  // Trips, added up by park. The person's average leans on 4 until there are
  // enough ratings to know it.
  const been = trips.filter(t => !t.is_bucket_list && t.visited_date);
  const rated = been.filter(t => t.rating != null && t.rating > 0);
  const usual = (rated.reduce((s, t) => s + t.rating!, 0) + 4 * 3) / (rated.length + 3);
  const parks = new Map<string, { weight: number; days: number; name: string | null; did: Set<string> }>();
  for (const t of been) {
    if (!vector(t.park_code)) continue;
    const days = Math.max(0, (now.getTime() - new Date(t.visited_date!).getTime()) / DAY);
    if (!Number.isFinite(days)) continue;
    const recency = OLD_TRIP_FLOOR + (1 - OLD_TRIP_FLOOR) * Math.pow(0.5, days / HALF_LIFE_DAYS);
    const at = parks.get(t.park_code) ?? { weight: 0, days: Infinity, name: null, did: new Set<string>() };
    // Going back again counts, but a local park shouldn't drown out the rest.
    at.weight = clamp(at.weight + enjoyment(t, usual) * recency, -1, 1.5);
    at.days = Math.min(at.days, days);
    at.name = t.park_name ?? at.name;
    if (Array.isArray(t.activities)) t.activities.forEach(a => at.did.add(String(a).trim().toLowerCase()));
    parks.set(t.park_code, at);
  }

  const tasteWithout = (skip: string) => {
    const sum = new Float64Array(ALL_TRAITS.length);
    let evidence = 0;
    for (const [code, p] of parks) {
      // A park's own visits don't score it.
      if (code === skip) continue;
      const v = vector(code)!;
      for (let i = 0; i < sum.length; i++) sum[i] += v[i] * p.weight;
      evidence += Math.abs(p.weight);
      if (p.weight > 0 && p.did.size) {
        const did = new Float64Array(sum.length);
        TRAIT_IDS.forEach((id, i) => { if (TRAITS[id].some(t => p.did.has(t))) did[i] = rarity[i]; });
        const u = unit(did);
        for (let i = 0; i < sum.length; i++) sum[i] += u[i] * p.weight * 0.35;
      }
    }
    return { direction: unit(sum), evidence };
  };
  const whole = tasteWithout('');

  const fit = (code: string): ParkFit | null => {
    const has = tagsFor(tags, code);
    const hits = interests.filter(id => parkSuitsInterest(id, code, bySlug, has));
    const v = vector(code);
    const taste = parks.has(code) ? tasteWithout(code) : whole;
    const known = v && taste.evidence > 0;
    if (!known) return hits.length ? { score: hits.length / interests.length, hits, like: null } : null;

    const close = dot(taste.direction, v);
    const byTaste = 0.5 + 0.5 * Math.tanh(close * 2.2);
    const trust = taste.evidence / (taste.evidence + 2);
    const score = interests.length
      ? (1 - trust * 0.6) * (hits.length / interests.length) + trust * 0.6 * byTaste
      // Few trips and no interests: stay near the middle.
      : 0.5 + (byTaste - 0.5) * (0.5 + trust * 0.5);

    let like: string | null = null;
    let best = LIKE_MIN;
    for (const [other, p] of parks) {
      if (other === code || !p.name || p.weight < 0.3 || p.days > LIKE_MAX_DAYS) continue;
      const s = dot(vector(other)!, v);
      if (s > best) { best = s; like = shortParkName(p.name); }
    }
    return { score: clamp(score, 0, 1), hits, like };
  };

  return {
    fit,
    alike: (a, b) => { const x = vector(a), y = vector(b); return x && y ? dot(x, y) : 0; },
    hasTrips: parks.size > 0,
  };
}

/**
 * The "N% match" line: the percentage and up to two reasons (none when it's
 * only the mix of trips), or null when the park isn't a match worth showing.
 */
export function parkMatch(fit: ParkFit | null): { pct: number; reasons: string[] } | null {
  if (!fit || (!fit.hits.length && fit.score < 0.6)) return null;
  return { pct: Math.round(fit.score * 100), reasons: fitReasons(fit) };
}

/** Up to two reasons: an interest it suits, and a recent trip it's like. */
export function fitReasons({ hits, like }: ParkFit): string[] {
  const labels = hits.map(id => INTERESTS.find(i => i.id === id)?.label ?? id);
  return like ? [...labels.slice(0, 1), `Like ${like}`] : labels.slice(0, 2);
}
