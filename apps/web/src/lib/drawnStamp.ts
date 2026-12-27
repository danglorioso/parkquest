import { DRAWN_STAMP_PREFIX } from '@parkquest/types';
import { STAMP_GLYPHS } from './stampGlyphs';

// The stamp for a park with no stamp art of its own: every monument, historic
// site, seashore, and so on (the 64 National Parks have uploaded art, see
// packages/types/src/parkStamps.ts). Drawn by the server in the same style, so
// the two sit together on a page: one ink, a double frame, a scene, and the
// name cut out of a solid band.
//
// The kind of park picks the scene and the frame. The park's code picks the
// ink and which way the scene faces, so neighbors don't look stamped from one
// block.
//
// Everything is painted white (ink) and black (bare paper) into one mask over
// a sheet of ink, which lets a shape in front cut a clean gap around itself.

/** Raise this when the art changes, so phones fetch the new images. */
const ART_VERSION = 1;

type Scene = 'buttes' | 'obelisk' | 'house' | 'hall' | 'fort' | 'wave' | 'lake' | 'forest' | 'peaks' | 'pueblo' | 'prairie';
type Frame = 'arch' | 'notched' | 'crest' | 'octagon' | 'round' | 'soft' | 'gable';

const INKS = ['#7B3A1F', '#1F3D2E', '#2D4F66', '#3A2E5C', '#5A2418', '#8A5A12', '#1F5C5C', '#7A2E3E'];

const DESERT = /\b(AZ|NM|UT|NV|CO|WY|MT|ID|TX|OK|SD|ND|NE|CA|Arizona|New Mexico|Utah|Nevada|Colorado|Wyoming|Montana|Idaho|Texas|Oklahoma|South Dakota|North Dakota|Nebraska|California)\b/;

/** Every kind of park the app may track, longest first so "National Historical Park" wins over "National Park". */
const KINDS: [RegExp, string][] = [
  [/\s*National Monument (?:and|&) Historic Shrine$/i, 'National Monument'],
  [/\s*National Historical Park(?: (?:and|&) (?:Ecological )?Preserve)?$/i, 'National Historical Park'],
  [/\s*(?:International|National) Historic Site$/i, 'National Historic Site'],
  [/\s*National Recreation Area$/i, 'National Recreation Area'],
  [/\s*National Military Park$/i, 'National Military Park'],
  [/\s*National Battlefield(?: Park| Site)?$/i, 'National Battlefield'],
  [/\s*National Lakeshore$/i, 'National Lakeshore'],
  [/\s*National Seashore$/i, 'National Seashore'],
  [/\s*National Memorial$/i, 'National Memorial'],
  [/\s*National Monument(?: (?:and|&) Preserve)?$/i, 'National Monument'],
  [/\s*(?:Ecological (?:and|&) Historic|National) Preserve$/i, 'National Preserve'],
  [/\s*National (?:Reserve|Historical Reserve)$/i, 'National Reserve'],
  [/\s*National Parkway$/i, 'National Parkway'],
  [/\s*National (?:Wild and )?(?:Scenic )?River(?:way|ways)?(?: (?:and|&) Recreation Area)?$/i, 'National River'],
  [/\s*National Parks?(?: (?:and|&) Preserve)?$/i, 'National Park'],
];

/**
 * Parks whose name says more than their kind does. The sites of massacres,
 * incarceration camps, and burial or ceremonial mounds get a quiet landscape,
 * never the flag and columns.
 */
const BY_NAME: [RegExp, Scene][] = [
  [/Sand Creek|Washita|Minidoka|Honouliuli|Amache|Tule Lake|Andersonville|Little Bighorn|Carlisle|African Burial|Mounds|Hopewell Culture|Poverty Point|Knife River|Nicodemus|Homestead|Tallgrass|Pipestone|Minuteman Missile|Palo Alto|Nez Perce|New Philadelphia|Ninety Six|Springfield 1908/i, 'prairie'],
  [/Manzanar|Whitman Mission|Craters of the Moon|Sunset Crater|Capulin|Aniakchak|Postpile|Lava Beds|Caldera|Klondike|Cumberland Gap|Castle Mountains|Timpanogos|Oregon Caves|Harpers Ferry/i, 'peaks'],
  [/Chaco|Pueblo|Aztec|Pecos|Bandelier|Casa Grande|Gila Cliff|Hovenweep|Montezuma|Tonto|Tuzigoot|Walnut Canyon|Wupatki|Navajo|Canyon de Chelly|Tumac[aá]cori|San Antonio Missions|Canyons of the Ancients|Petroglyph|El Morro|Yucca House|Hubbell/i, 'pueblo'],
  [/Cabrillo|Kaloko|uhonua|Kalaupapa|ukohol|Coral Reef|Buck Island|War In The Pacific|San Juan Island|Saint Croix Island|Salt River Bay|Krusenstern/i, 'wave'],
  [/Muir Woods|Katahdin|Marsh|Sitka|Lewis and Clark|Grand Portage|Jean Lafitte/i, 'forest'],
  [/Maritime|Whaling|Canal\b|Blackstone|Great Falls|Christiansted/i, 'lake'],
  [/\b(?:Fort|Fortress|Castillo|Castle Clinton|Presidio)\b|^San Juan National Historic|Battlefield/i, 'fort'],
];

interface Look { scene: Scene; frame: Frame }

function lookFor(kind: string, name: string, states: string): Look {
  const byName = BY_NAME.find(([re]) => re.test(name))?.[1];
  if (byName === 'fort') return { scene: 'fort', frame: 'crest' };
  const usual = lookForKind(kind, states);
  return byName ? { ...usual, scene: byName } : usual;
}

function lookForKind(kind: string, states: string): Look {
  switch (kind) {
    case 'National Monument': return DESERT.test(states) ? { scene: 'buttes', frame: 'arch' } : { scene: 'obelisk', frame: 'gable' };
    case 'National Memorial': return { scene: 'obelisk', frame: 'gable' };
    case 'National Historic Site': return { scene: 'house', frame: 'notched' };
    case 'National Historical Park': return { scene: 'hall', frame: 'octagon' };
    case 'National Military Park':
    case 'National Battlefield': return { scene: 'fort', frame: 'crest' };
    case 'National Seashore':
    case 'National Lakeshore': return { scene: 'wave', frame: 'round' };
    case 'National Recreation Area':
    case 'National River': return { scene: 'lake', frame: 'soft' };
    case 'National Preserve':
    case 'National Reserve': return { scene: 'forest', frame: 'arch' };
    default: return { scene: 'peaks', frame: 'octagon' };
  }
}

function seedOf(code: string): number {
  let h = 2166136261;
  for (let i = 0; i < code.length; i++) h = Math.imul(h ^ code.charCodeAt(i), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
}

// ── Painting ──────────────────────────────────────────────────────────────────

const ink = (d: string) => `<path d="${d}" fill="white"/>`;
const cut = (d: string) => `<path d="${d}" fill="black"/>`;
/** A shape with bare paper left around it, so it stands off what's behind. */
const lifted = (d: string, gap = 7) => `<path d="${d}" fill="white" stroke="black" stroke-width="${gap * 2}" stroke-linejoin="round" paint-order="stroke"/><path d="${d}" fill="white"/>`;
const line = (d: string, w: number, color = 'white') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x: number, y: number, r: number, color = 'white') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}H${x + w}V${y + h}H${x}Z`;

/** A sun with bands cut from its lower half. */
const sun = (x: number, y: number, r: number) =>
  dot(x, y, r) + [0.28, 0.54, 0.78].map((f, i) => line(`M${x - r - 6} ${y + r * f}H${x + r + 6}`, 3 + i * 1.6, 'black')).join('');

const star = (x: number, y: number, r: number) =>
  ink(Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r;
    return `${i ? 'L' : 'M'}${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`;
  }).join('') + 'Z');

/** A pine in tiers, its trunk standing on `y`. */
function pine(x: number, y: number, h: number, gap = 5): string {
  const tiers = 4, top = y - h, foot = y - h * 0.1, step = (foot - top) / tiers;
  // One side's corners, top to bottom: out to each tier's tip, then back in.
  const side: [number, number][] = [];
  for (let i = 1; i <= tiers; i++) {
    const half = (h * 0.25 * (i + 0.7)) / (tiers + 0.7), at = top + step * i;
    side.push([half, at]);
    if (i < tiers) side.push([half * 0.5, at - step * 0.12]);
  }
  const points = [[x, top], ...side.map(([dx, at]) => [x + dx, at]), ...side.reverse().map(([dx, at]) => [x - dx, at])];
  return lifted(`M${points.map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join('L')}Z`, gap)
    + ink(box(x - h * 0.03, foot - 1, h * 0.06, h * 0.1 + 1));
}

/** A round leafy tree. */
const tree = (x: number, y: number, s: number) =>
  lifted(`M${x - 4 * s} ${y}V${y - 22 * s}C${x - 34 * s} ${y - 18 * s} ${x - 36 * s} ${y - 48 * s} ${x - 20 * s} ${y - 54 * s}C${x - 18 * s} ${y - 78 * s} ${x + 18 * s} ${y - 78 * s} ${x + 20 * s} ${y - 54 * s}C${x + 36 * s} ${y - 48 * s} ${x + 34 * s} ${y - 18 * s} ${x + 4 * s} ${y - 22 * s}V${y}Z`, 5);

const cloud = (x: number, y: number, w: number) =>
  line(`M${x} ${y}C${x + w * 0.25} ${y - 9} ${x + w * 0.45} ${y + 7} ${x + w} ${y - 3}`, 4);

const gull = (x: number, y: number, s: number) =>
  line(`M${x - 15 * s} ${y - 5 * s}Q${x - 6 * s} ${y - 9 * s} ${x} ${y}Q${x + 6 * s} ${y - 9 * s} ${x + 15 * s} ${y - 5 * s}`, 4);

const flag = (x: number, y: number, h: number, w: number) => {
  const fh = w * 0.62, c = w * 0.3;
  const cloth = `M${x} ${y}C${x + c} ${y - 9} ${x + w - c} ${y + 9} ${x + w} ${y}V${y + fh}C${x + w - c} ${y + fh + 9} ${x + c} ${y + fh - 9} ${x} ${y + fh}Z`;
  return line(`M${x} ${y - 6}V${y + h}`, 5) + ink(cloth) + dot(x, y - 8, 4.5)
    + [0.34, 0.67].map(f => line(`M${x + 5} ${y + fh * f}C${x + c} ${y + fh * f - 9} ${x + w - c} ${y + fh * f + 9} ${x + w} ${y + fh * f}`, 3.4, 'black')).join('');
};

// ── Scenes, over the band that starts at y 268 ────────────────────────────────

const SCENES: Record<Scene, () => string> = {
  buttes: () => sun(118, 128, 40)
    + cloud(206, 76, 62) + cloud(60, 74, 40)
    + ink('M20 268V236L62 230L74 204H92L98 186H150L156 204H172L186 232L220 268Z')
    + line('M112 192V214M134 190V220', 3.4, 'black')
    + lifted('M168 268L198 206L214 200L222 118L240 112H298L312 120L320 196L340 206L372 268Z')
    + line('M240 126L236 196M258 122V214M278 122V190M298 128L303 206M214 212L198 246M330 214L344 244M258 228L254 250M284 218L290 246', 4, 'black')
    + lifted('M0 268V250C60 238 120 262 190 252C250 243 320 246 400 252V268Z', 5)
    // A saguaro in front.
    + lifted('M96 268V176A9 9 0 0 1 114 176V214H124V196A7.5 7.5 0 0 1 139 196V219A10 10 0 0 1 129 229H114V268ZM96 236H82A10 10 0 0 1 72 226V206A7.5 7.5 0 0 1 87 206V221H96Z', 5),

  obelisk: () => {
    // Rays from behind the stone.
    const rays = Array.from({ length: 12 }, (_, i) => {
      const a = Math.PI + (Math.PI * (i + 0.5)) / 12, w = 0.052;
      const p = (r: number, b: number) => `${(200 + Math.cos(b) * r).toFixed(1)} ${(214 + Math.sin(b) * r).toFixed(1)}`;
      return `M${p(66, a - w * 0.7)}L${p(210, a - w)}L${p(210, a + w)}L${p(66, a + w * 0.7)}Z`;
    }).join('');
    return ink(rays)
      + tree(92, 262, 1.05) + tree(52, 264, 0.8) + tree(308, 262, 1.05) + tree(348, 264, 0.8)
      + lifted('M179 236L188 84L200 60L212 84L221 236Z', 9)
      + line('M188 88H212', 4, 'black') + line('M200 104V222', 3.4, 'black')
      + lifted('M160 252V236H240V252Z', 5) + lifted('M138 270V250H262V270Z', 5);
  },

  house: () => cloud(52, 96, 54) + cloud(292, 84, 58) + flag(200, 52, 60, 44)
    + tree(56, 266, 1.25) + tree(344, 266, 1.25)
    + lifted('M96 156L200 98L304 156V170H96Z')
    + line('M122 152L200 109L278 152Z', 4, 'black') + dot(200, 136, 9, 'black') + dot(200, 136, 4)
    + ink(box(106, 176, 188, 10))
    + [116, 152, 188, 224, 260].map(x => ink(`M${x} 190H${x + 24}V197H${x + 20}V236H${x + 24}V243H${x}V236H${x + 4}V197H${x}Z`) + line(`M${x + 12} 201V232`, 3, 'black')).join('')
    + lifted('M94 256V247H306V256Z', 3) + lifted('M80 272V259H320V272Z', 3),

  hall: () => cloud(50, 104, 56) + cloud(290, 92, 56)
    + tree(48, 268, 1) + tree(352, 268, 1)
    // The two wings, then the bell tower between them.
    + ink('M82 270V190L94 172H306L318 190V270Z') + line('M84 194H316', 4, 'black')
    + [98, 130, 252, 284].map(x => cut(`M${x} 256V222A9 9 0 0 1 ${x + 18} 222V256Z`) + line(`M${x + 9} 216V254M${x} 236H${x + 18}`, 3)).join('')
    + lifted('M162 270V146H168V138H232V146H238V270Z')
    + lifted('M174 134V100H226V134Z', 4) + lifted('M178 98C178 82 190 76 197 72L200 40L203 72C210 76 222 82 222 98Z', 4)
    + cut('M186 134V116A6 6 0 0 1 198 116V134ZM202 134V116A6 6 0 0 1 214 116V134Z')
    + dot(200, 168, 17, 'black') + dot(200, 168, 12.5) + line('M200 160V168L206 172', 3, 'black')
    + cut('M184 270V216A16 16 0 0 1 216 216V270Z') + ink('M189 270V217A11 11 0 0 1 211 217V270Z') + line('M200 208V270', 3, 'black'),

  fort: () => cloud(48, 104, 50) + star(318, 92, 9) + star(344, 122, 6) + star(292, 122, 6)
    + flag(176, 58, 100, 78)
    // The wall, its battlements, and the gate.
    + ink('M20 270V186H44V170H70V186H94V170H120V186H280V170H306V186H330V170H356V186H380V270Z')
    + lifted('M126 270L134 156H128V136H150V148H170V136H190V148H210V136H230V148H250V136H272V156H266L274 270Z')
    + line('M136 166H264', 4, 'black')
    + cut('M174 270V222A26 26 0 0 1 226 222V270Z') + ink('M181 270V223A19 19 0 0 1 219 223V270Z') + line('M194 208V270M206 208V270M181 232H219M181 250H219', 3, 'black')
    + line('M30 206H62M86 206H112M44 226H80M96 226H116M30 246H56M76 246H104M288 206H316M338 206H368M292 226H322M344 226H372M300 246H330', 3.4, 'black')
    + cut('M150 186H156V206H150ZM244 186H250V206H244Z')
    // A cannon out front.
    + lifted('M262 246L346 216L352 232L276 264Z', 5) + lifted('M276 236A19 19 0 1 1 275.9 236Z', 5) + dot(276, 255, 13, 'black') + line('M276 242V268M263 255H289M267 246L285 264M285 246L267 264', 3) + dot(276, 255, 4),

  wave: () => sun(284, 126, 44) + gull(112, 92, 1) + gull(150, 118, 0.75) + gull(204, 84, 0.7)
    + ink('M0 270V212C52 214 74 136 150 124C206 115 250 146 246 186C236 166 212 160 196 170C174 184 184 216 220 226C270 238 330 214 400 220V270Z')
    // Foam along the crest, and the lines of the water.
    + line('M150 124C206 115 250 146 246 186', 9) + dot(250, 196, 5) + dot(262, 180, 4) + dot(236, 202, 4) + dot(254, 158, 3.5)
    + line('M34 236C80 226 98 158 154 144C180 138 206 142 220 154', 4.5, 'black')
    + line('M70 246C108 232 118 180 156 166C166 162 174 162 180 164', 4.5, 'black')
    + line('M118 256C140 244 138 210 158 190', 4.5, 'black')
    + line('M160 254C156 238 158 226 164 216', 4, 'black')
    + line('M196 244C240 256 300 236 384 240', 4.5, 'black') + line('M236 262C280 262 320 252 384 258', 4, 'black'),

  lake: () => sun(286, 110, 36) + cloud(180, 82, 54)
    + ink('M0 214L58 142L88 172L136 108L188 170L216 150L268 196L312 164L400 214Z')
    + cut('M136 118L121 138L130 144L138 135L148 147L154 138Z')
    + line('M104 164L88 190M150 158L166 188M206 170L198 192', 3.6, 'black')
    + cut('M0 214H400V270H0Z') + ink('M0 220H400V270H0Z')
    + line('M32 236H96M118 232H158M284 234H344M58 252H128M306 252H366M150 262H196', 4, 'black')
    + pine(52, 226, 84) + pine(84, 230, 62) + pine(28, 228, 58)
    // A boat on the water.
    + lifted('M220 116V222H168C186 194 208 156 220 116Z', 6) + lifted('M230 138C246 164 262 194 268 222H230Z', 6)
    + lifted('M158 230H280C274 246 262 252 250 252H186C172 252 162 242 158 230Z', 6),

  forest: () => {
    const moon = dot(278, 104, 32) + dot(264, 95, 28, 'black');
    return moon + star(112, 82, 6) + star(162, 62, 5) + star(214, 92, 5) + star(82, 118, 4.5) + star(322, 142, 4.5)
      + ink('M0 226C60 190 110 206 160 188C220 168 300 196 400 178V270H0Z')
      + [[150, 208, 70], [186, 204, 62], [222, 204, 70], [258, 206, 60]].map(([x, y, h]) => pine(x, y, h, 4)).join('')
      // A creek running down to the front.
      + `<path d="M206 206C188 218 236 226 214 238C188 250 160 254 150 272H270C262 256 246 250 244 238C242 224 210 220 216 206Z" fill="black"/>`
      + line('M212 246C202 252 192 256 188 264M226 250C228 256 234 260 236 266', 3.6)
      + pine(112, 248, 122) + pine(300, 248, 136) + pine(68, 262, 154) + pine(342, 262, 128) + pine(26, 266, 116) + pine(376, 268, 150);
  },

  pueblo: () => sun(318, 104, 34) + cloud(52, 92, 58)
    + ink('M0 262V214L40 196L78 204L96 262Z') + ink('M320 262L334 206L372 194L400 208V262Z')
    + ink('M138 158V112L142 106H212L216 112V158Z')
    + lifted('M96 212V162L101 154H262L267 162V212Z', 5)
    + lifted('M62 272V218L68 208H330L336 218V272Z', 5)
    // Doors, windows, and roof beams.
    + cut(box(168, 122, 16, 18) + box(118, 176, 15, 18) + box(196, 172, 17, 40) + box(236, 176, 15, 18) + box(84, 232, 16, 18) + box(178, 228, 20, 44) + box(262, 232, 16, 18) + box(300, 232, 16, 18))
    + line('M150 113H204', 3.4, 'black') + `<path d="M112 164H256M78 219H322" fill="none" stroke="black" stroke-width="5" stroke-dasharray="5 11"/>`
    // Ladders up to the next roof.
    + line('M126 262L148 152M146 262L168 152', 11, 'black') + line('M126 262L148 152M146 262L168 152M129 248H149M133 230H153M137 212H157M140 194H160M144 176H164', 4.5)
    + lifted('M0 272V258C80 250 150 262 220 258C290 254 350 256 400 262V272Z', 4),

  prairie: () => {
    // The sun going down behind low hills.
    const rays = Array.from({ length: 9 }, (_, i) => {
      const a = Math.PI + (Math.PI * (i + 1)) / 10;
      return `M${f1(200 + Math.cos(a) * 84)} ${f1(186 + Math.sin(a) * 84)}L${f1(200 + Math.cos(a) * 104)} ${f1(186 + Math.sin(a) * 104)}`;
    }).join('');
    const blade = (x: number, h: number, lean: number) => `M${x - 3} 274Q${x + lean * 0.2} ${274 - h * 0.6} ${x + lean} ${274 - h}Q${x + lean * 0.5 + 4} ${274 - h * 0.5} ${x + 4} 274Z`;
    const grass = [[34, 58, -10], [46, 78, 8], [58, 52, 16], [70, 66, -6], [84, 44, 12], [98, 32, -6], [116, 26, 8], [282, 28, -8], [300, 36, 8], [316, 52, -12], [330, 70, 6], [344, 86, -8], [356, 60, 14], [368, 74, 4]]
      .map(([x, h, lean]) => lifted(blade(x, h, lean), 2.5)).join('');
    return line(rays, 5) + dot(200, 186, 68) + [166, 180, 192].map((y, i) => line(`M120 ${y}H280`, 3 + i, 'black')).join('')
      + gull(104, 92, 0.9) + gull(136, 74, 0.7) + gull(300, 88, 0.8)
      + lifted('M0 274V204C50 184 104 182 156 198C210 212 270 176 330 184C360 188 384 196 400 202V274Z', 6)
      + line('M20 222C70 204 116 206 160 220M196 222C240 216 280 198 332 204M120 246C170 236 220 250 290 232', 4, 'black')
      + grass;
  },

  peaks: () => sun(300, 108, 34) + cloud(62, 84, 56)
    + ink('M0 240L74 150L112 190L150 150L230 250Z')
    + lifted('M96 270L208 84L238 128L254 116L352 270Z')
    + cut('M208 97L184 137L195 147L206 133L217 149L231 131Z')
    + line('M180 176L150 236M212 172L204 244M250 160L284 232', 4, 'black')
    + pine(62, 268, 92) + pine(96, 270, 70) + pine(30, 270, 66) + pine(330, 268, 88) + pine(362, 270, 66) + pine(298, 270, 60),
};

// ── Frames ────────────────────────────────────────────────────────────────────

const f1 = (v: number) => v.toFixed(1);
/** Each frame's outline, pulled in by `i` on every side. */
const FRAMES: Record<Frame, (i: number) => string> = {
  arch: i => { const l = 22 + i, r = 378 - i, b = 384 - i, t = 178; return `M${l} ${t}A${r - 200} ${156 - i} 0 0 1 ${r} ${t}V${b - 14}Q${r} ${b} ${r - 14} ${b}H${l + 14}Q${l} ${b} ${l} ${b - 14}Z`; },
  gable: i => { const l = 24 + i, r = 376 - i, b = 384 - i, k = i * 0.42; return `M${l} ${f1(94 + k)}L200 ${f1(16 + i * 1.09)}L${r} ${f1(94 + k)}V${b}H${l}Z`; },
  notched: i => { const l = 18 + i, r = 382 - i, t = 26 + i, b = 380 - i, n = 24; return `M${l + n} ${t}H${r - n}A${n} ${n} 0 0 0 ${r} ${t + n}V${b - n}A${n} ${n} 0 0 0 ${r - n} ${b}H${l + n}A${n} ${n} 0 0 0 ${l} ${b - n}V${t + n}A${n} ${n} 0 0 0 ${l + n} ${t}Z`; },
  octagon: i => { const l = 18 + i, r = 382 - i, t = 22 + i, b = 382 - i, n = 46 - i * 0.59; return `M${f1(l + n)} ${t}H${f1(r - n)}L${r} ${f1(t + n)}V${f1(b - n)}L${f1(r - n)} ${b}H${f1(l + n)}L${l} ${f1(b - n)}V${f1(t + n)}Z`; },
  crest: i => { const l = 22 + i, r = 378 - i, t = 28 + i; return `M${l} ${t}H${r}V316C${r} ${f1(350 - i * 0.5)} ${f1(286 - i * 0.4)} ${f1(368 - i)} 200 ${f1(392 - i * 1.05)}C${f1(114 + i * 0.4)} ${f1(368 - i)} ${l} ${f1(350 - i * 0.5)} ${l} 316Z`; },
  round: i => { const r = 184 - i; return `M${200 - r} 200A${r} ${r} 0 1 1 ${200 + r} 200A${r} ${r} 0 1 1 ${200 - r} 200Z`; },
  soft: i => { const l = 18 + i, r = 382 - i, t = 24 + i, b = 380 - i, q = Math.max(56 - i, 10); return `M${l + q} ${t}H${r - q}A${q} ${q} 0 0 1 ${r} ${t + q}V${b - q}A${q} ${q} 0 0 1 ${r - q} ${b}H${l + q}A${q} ${q} 0 0 1 ${l} ${b - q}V${t + q}A${q} ${q} 0 0 1 ${l + q} ${t}Z`; },
};

/** The lettering's middle and room in each frame's band: center y, widths of the name's lines, and the small line's y and width. */
const BANDS: Record<Frame, { mid: number; tall: number; wide: number; small: number; smallWide: number }> = {
  arch: { mid: 310, tall: 46, wide: 292, small: 358, smallWide: 262 },
  gable: { mid: 310, tall: 46, wide: 290, small: 357, smallWide: 262 },
  notched: { mid: 309, tall: 44, wide: 298, small: 353, smallWide: 236 },
  octagon: { mid: 309, tall: 45, wide: 296, small: 354, smallWide: 236 },
  crest: { mid: 302, tall: 35, wide: 284, small: 340, smallWide: 190 },
  round: { mid: 303, tall: 38, wide: 232, small: 341, smallWide: 160 },
  soft: { mid: 309, tall: 45, wide: 298, small: 353, smallWide: 246 },
};

// ── Lettering ─────────────────────────────────────────────────────────────────

const CAP = 0.7; // Bebas Neue's capitals, as a share of its size.
// A letter with a mark the outlines don't have (ō) falls back to the plain one.
const glyph = (ch: string): [number, string] =>
  STAMP_GLYPHS[ch] ?? STAMP_GLYPHS[ch.normalize('NFD')[0]] ?? [160, ''];
const widthOf = (text: string, spacing: number) =>
  [...text].reduce((w, ch) => w + glyph(ch)[0] / 1000 + spacing, -spacing);

function lettering(text: string, y: number, size: number, spacing: number): string {
  let x = 200 - (widthOf(text, spacing) * size) / 2;
  return [...text].map(ch => {
    const [w, d] = glyph(ch);
    const out = d ? `<path transform="translate(${f1(x)} ${f1(y)}) scale(${(size / 1000).toFixed(4)})" d="${d}" fill="black"/>` : '';
    x += (w / 1000 + spacing) * size;
    return out;
  }).join('');
}

/** The name on one line, or on two or three when that makes it bigger. */
function setName(name: string, wide: number, tall: number): { lines: string[]; size: number } {
  const words = name.split(' ');
  let best = { lines: [name], size: 0 };
  const tryLines = (lines: string[]) => {
    const gap = 0.16;
    const byWidth = Math.min(...lines.map(l => wide / widthOf(l, 0.05)));
    const byHeight = tall / (lines.length * CAP + (lines.length - 1) * gap);
    const size = Math.min(byWidth, byHeight, 74);
    if (size > best.size * (lines.length > best.lines.length ? 1.12 : 1)) best = { lines, size };
  };
  tryLines([name]);
  for (let a = 1; a < words.length; a++) tryLines([words.slice(0, a).join(' '), words.slice(a).join(' ')]);
  for (let a = 1; a < words.length - 1; a++) for (let b = a + 1; b < words.length; b++) {
    tryLines([words.slice(0, a).join(' '), words.slice(a, b).join(' '), words.slice(b).join(' ')]);
  }
  return best;
}

// ── The stamp ─────────────────────────────────────────────────────────────────

export interface DrawnStampPark { park_code: string; name: string; states: string | null; designation?: string | null }

export const drawnStampInk = (parkCode: string) => INKS[seedOf(parkCode) % INKS.length];

/** Changes with the art, or with what's written on this park's stamp. */
export function drawnStampVersion(p: DrawnStampPark): string {
  return `${DRAWN_STAMP_PREFIX}${ART_VERSION}-${seedOf(`${p.park_code}|${p.name}|${p.states ?? ''}`).toString(36)}`;
}

/** The 400x400 art sits in a slightly larger box, so it comes out the size the uploaded stamps do. */
export function drawnStampSvg(p: DrawnStampPark): string {
  const full = p.name.replace(/[’‘`ʻ]/g, "'").replace(/[–—]/g, '-').replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim();
  const found = KINDS.find(([re]) => re.test(full));
  const kind = found?.[1] ?? p.designation ?? 'National Park';
  const name = ((found && full.replace(found[0], '')) || full).toUpperCase();
  const { scene, frame } = lookFor(kind, full, p.states ?? '');
  const shape = FRAMES[frame];
  const band = BANDS[frame];
  const flip = (seedOf(p.park_code) >>> 5) % 2 === 1;

  const { lines, size } = setName(name, band.wide, band.tall);
  const cap = size * CAP, step = cap + size * 0.16;
  const first = band.mid - ((lines.length - 1) * step) / 2 + cap / 2;
  const small = kind.toUpperCase();
  const smallSize = Math.min(23, band.smallWide / widthOf(small, 0.14));

  const art = `<g clip-path="url(#in)"><g${flip ? ' transform="translate(400 0) scale(-1 1)"' : ''}>${SCENES[scene]()}</g>`
    + cut('M0 266C50 260 90 272 140 267C190 262 230 272 280 267C330 262 360 270 400 266V400H0Z')
    + ink('M0 274C50 268 90 280 140 275C190 270 230 280 280 275C330 270 360 278 400 274V400H0Z')
    + lines.map((l, i) => lettering(l, first + i * step, size, 0.05)).join('')
    + lettering(small, band.small, smallSize, 0.14)
    + '</g>';
  const label = p.name.replace(/[<>"&]/g, '');
  return `<svg color="${drawnStampInk(p.park_code)}" xmlns="http://www.w3.org/2000/svg" viewBox="-16 -16 432 432" role="img" aria-label="${label} stamp">`
    + `<defs><clipPath id="in"><path d="${shape(21)}"/></clipPath>`
    + `<mask id="art" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="400">${art}`
    + `<path d="${shape(5)}" fill="none" stroke="white" stroke-width="10" stroke-linejoin="round"/>`
    + `<path d="${shape(16)}" fill="none" stroke="white" stroke-width="3.5" stroke-linejoin="round"/></mask></defs>`
    + `<rect width="400" height="400" fill="currentColor" mask="url(#art)"/></svg>`;
}
