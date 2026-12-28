import { box, cloud, cut, dot, f1, gull, ink, lifted, line, star, sun } from './drawnStampShapes';

// A scene for each national seashore, by park code, in place of the wave they
// would all share: what that shore is known for. Same pen and frame as the
// other drawn stamps (drawnStamp.ts). The round frame shows x 40 to 360 at its
// widest, less toward the top, and the name's band starts at y 268.

/** Raise this when a scene here changes, so phones fetch the new images. */
export const SEASHORE_ART_VERSION = 1;

/** Each one's ink, so no two seashores match. */
export const SEASHORE_INKS: Record<string, string> = {
  asis: '#7B3A1F', cana: '#2D4F66', caco: '#7A2E3E', caha: '#1F3D2E', calo: '#3A2E5C',
  cuis: '#4A5638', fiis: '#5A2418', guis: '#8A5A12', pais: '#1F5C5C', pore: '#3D4B5C',
};

// ── Lighthouses ───────────────────────────────────────────────────────────────

interface Tower { x: number; top: number; foot: number; topHalf: number; footHalf: number }

/** A spot on a tower: `u` from its left edge (-1) to its right (1), `v` from its top (0) to its foot (1). */
const on = (t: Tower, u: number, v: number) => {
  const cu = Math.max(-1, Math.min(1, u)), cv = Math.max(0, Math.min(1, v));
  return `${f1(t.x + cu * (t.topHalf + (t.footHalf - t.topHalf) * cv))} ${f1(t.top + (t.foot - t.top) * cv)}`;
};
const outline = (t: Tower) => `M${on(t, -1, 0)}L${on(t, 1, 0)}L${on(t, 1, 1)}L${on(t, -1, 1)}Z`;

/** The bare tower: paper inside an ink edge, for its markings to go on. */
const tower = (t: Tower) =>
  `<path d="${outline(t)}" fill="black" stroke="black" stroke-width="16" stroke-linejoin="round"/>`
  + `<path d="${outline(t)}" fill="black" stroke="white" stroke-width="4.5" stroke-linejoin="round"/>`;

/** Ink from `a` to `b` down the tower, dropping by `lean` across it. */
const stripe = (t: Tower, a: number, b: number, lean = 0) => {
  const us = Array.from({ length: 13 }, (_, i) => -1 + i / 6);
  const edge = (v: number, list: number[]) => list.map(u => on(t, u, v + (lean * (u + 1)) / 2));
  return ink(`M${[...edge(a, us), ...edge(b, [...us].reverse())].join('L')}Z`);
};

/** The gallery, lamp, and roof on top of a tower, `s` times full size. */
const lamp = (x: number, y: number, s: number) => {
  const p = (dx: number, dy: number) => `${f1(x + dx * s)} ${f1(y + dy * s)}`;
  return lifted(`M${p(-13, -8)}V${f1(y - 30 * s)}L${p(-16, -30)}C${p(-13, -42)} ${p(-5, -47)} ${p(-2, -49)}V${f1(y - 58 * s)}H${f1(x + 2 * s)}V${f1(y - 49 * s)}C${p(5, -47)} ${p(13, -42)} ${p(16, -30)}L${p(13, -30)}V${f1(y - 8 * s)}Z`, 5)
    + cut(`M${p(-9, -10)}V${f1(y - 27 * s)}H${f1(x - 2 * s)}V${f1(y - 10 * s)}ZM${p(2, -10)}V${f1(y - 27 * s)}H${f1(x + 9 * s)}V${f1(y - 10 * s)}Z`)
    + lifted(`M${p(-22, -8)}H${f1(x + 22 * s)}V${f1(y - 2 * s)}L${p(15, 5)}H${f1(x - 15 * s)}L${p(-22, -2)}Z`, 3);
};

// ── Shore pieces ──────────────────────────────────────────────────────────────

/** Beach grass: blades fanning out from one spot. */
const grass = (x: number, y: number, h: number) =>
  [[-0.62, 0.62], [-0.34, 0.86], [-0.08, 1], [0.22, 0.9], [0.5, 0.7]].map(([lean, tall]) => {
    const tx = x + lean * h * 0.8, ty = y - h * tall;
    return lifted(`M${f1(x - 2.6)} ${y}Q${f1(x + lean * h * 0.12)} ${f1(y - h * tall * 0.6)} ${f1(tx)} ${f1(ty)}Q${f1(x + lean * h * 0.3 + 3)} ${f1(y - h * tall * 0.5)} ${f1(x + 2.6)} ${y}Z`, 1.8);
  }).join('');

/** Open water from `y` down to the band, with a few lines of swell. */
const sea = (y: number) => {
  const wave = (wy: number, from: number, to: number) => {
    let d = `M${from} ${wy}`;
    for (let x = from; x < to; x += 28) d += `q7 -6 14 0t14 0`;
    return line(d, 3.8, 'black');
  };
  return ink(`M0 ${y}H400V274H0Z`) + [[y + 13, 62, 160], [y + 13, 236, 330], [y + 27, 104, 250], [y + 27, 290, 350], [y + 41, 64, 140], [y + 41, 210, 320]]
    .filter(([wy]) => wy < 262).map(([wy, a, b]) => wave(wy, a, b)).join('');
};

const dune = (d: string, gap = 6) => lifted(d, gap);

// ── Scenes ────────────────────────────────────────────────────────────────────

export const SEASHORE_SCENES: Record<string, () => string> = {
  // Assateague Island: one of its wild horses, on the beach.
  asis: () => sun(118, 108, 34) + gull(196, 78, 0.8) + gull(228, 94, 0.6)
    + sea(206)
    + dune('M0 274V250C70 238 130 246 200 242C270 238 330 246 400 240V274Z')
    // Tail, then the far legs, then the horse.
    + lifted('M150 146C130 146 120 166 122 190C123 204 118 212 112 218C128 218 138 204 140 188C142 174 146 164 154 158Z', 4)
    + lifted('M176 190L170 214L176 234L174 252H185L187 233L183 214L194 196ZM240 186L247 214L244 234L247 252H258L256 233L258 212L256 184Z', 3)
    + lifted('M146 152C152 140 168 137 184 141C202 145 216 145 230 138C242 130 250 112 262 98C266 93 272 90 277 89L277 75L283 86L287 77L289 91C297 98 304 110 311 122C315 129 315 136 309 139C303 142 296 139 291 133C284 129 278 129 273 132C268 140 266 152 264 164C262 178 254 188 244 192L240 214L236 234L239 252H227L225 234L227 214L222 196C204 201 186 200 174 194C172 204 162 210 158 216L160 236L166 252H154L148 236L146 214C150 204 150 196 148 188C142 176 141 162 146 152Z', 5)
    + line('M270 97C258 108 250 124 242 137M276 104C266 114 258 128 254 140', 3.4, 'black') + dot(289, 104, 2.8, 'black')
    + grass(82, 268, 50) + grass(330, 268, 46) + grass(108, 270, 28) + grass(302, 270, 26),

  // Canaveral: a launch, as seen from Playalinda Beach.
  cana: () => star(120, 96, 7) + star(96, 150, 5) + star(286, 104, 6) + star(310, 152, 5) + star(148, 134, 4) + star(262, 142, 4)
    + sea(226)
    // Smoke rolling out from under it.
    + lifted('M60 230C56 214 76 206 88 212C92 196 118 192 128 204C136 192 156 192 164 200C172 190 184 186 190 178H210C216 186 228 190 236 200C244 192 264 192 272 204C282 192 308 196 312 212C324 206 344 214 340 230Z', 5)
    + line('M88 222C94 212 106 212 112 220M140 218C146 208 158 210 162 218M238 218C244 208 256 208 262 218M290 222C296 212 306 212 312 220', 3.6, 'black')
    // The trail, the boosters, and the rocket.
    + lifted('M184 158L190 200H210L216 158Z', 4) + cut('M194 160L200 192L206 160Z')
    + lifted('M172 156V96C172 88 176 82 179 78C182 82 186 88 186 96V156ZM214 156V96C214 88 218 82 221 78C224 82 228 88 228 96V156Z', 4)
    + lifted('M187 160V78C187 62 194 50 200 42C206 50 213 62 213 78V160Z', 5)
    + line('M189 84H211M189 134H211', 3.4, 'black') + line('M200 94V124', 3.4, 'black') + line('M173 104H185M215 104H227M173 144H185M215 144H227', 3, 'black')
    + ink('M174 160H184L182 172H176ZM216 160H226L224 172H218Z')
    + grass(76, 270, 34) + grass(322, 270, 34) + grass(100, 272, 22) + grass(300, 272, 20),

  // Cape Cod: Nauset Light, dark above and white below, with the keeper's house.
  caco: () => {
    const t: Tower = { x: 168, top: 104, foot: 252, topHalf: 17, footHalf: 27 };
    return sun(270, 112, 32) + gull(104, 120, 0.9) + gull(80, 148, 0.65)
      + ink('M0 218C40 214 80 218 120 216L400 216V274H0Z') + line('M62 230H120M84 242H132M306 228H350', 3.6, 'black')
      // The house.
      + lifted('M214 252V200H322V252Z', 5) + lifted('M206 202L226 170H310L330 202Z', 5) + lifted('M290 178V156H303V178Z', 3)
      + cut(box(226, 212, 15, 18) + box(294, 212, 15, 18) + box(260, 210, 16, 42)) + line('M233.500 212V230M226 221H241M301.500 212V230M294 221H309', 2.6)
      + line('M216 190H320', 3, 'black')
      + tower(t) + stripe(t, 0, 0.5) + cut('M164 126H172V142H164Z') + ink('M164 192H172V206H164Z') + ink('M160 252V232A8 8 0 0 1 176 232V252Z')
      + lamp(168, 104, 1)
      + dune('M0 274V252C50 240 96 246 140 250C210 256 280 244 400 254V274Z')
      + grass(92, 266, 40) + grass(116, 268, 26) + grass(330, 268, 34);
  },

  // Cape Hatteras: the spiral stripes, over the surf.
  caha: () => {
    const t: Tower = { x: 206, top: 92, foot: 240, topHalf: 16, footHalf: 26 };
    return cloud(92, 118, 52) + cloud(262, 98, 46) + gull(118, 150, 0.8) + gull(292, 138, 0.8) + gull(268, 158, 0.6)
      + sea(214)
      + tower(t) + [-0.2, 0.06, 0.32, 0.58, 0.84].map(v => stripe(t, v, v + 0.13, 0.2)).join('')
      + lamp(206, 92, 1.05)
      // Its brick base.
      + lifted('M172 256L176 234H236L240 256Z', 5) + line('M178 245H234M192 236V244M206 236V244M220 236V244M186 247V255M200 247V255M214 247V255M228 247V255', 2.8, 'black')
      + dune('M0 274V244C46 232 92 240 134 250C180 260 236 258 280 250C320 242 360 236 400 242V274Z')
      + grass(94, 264, 50) + grass(124, 268, 30) + grass(318, 264, 48) + grass(290, 268, 28);
  },

  // Cape Lookout: the diamonds, across the water with a boat going by.
  calo: () => {
    const t: Tower = { x: 150, top: 96, foot: 238, topHalf: 17, footHalf: 28 };
    const rows = 4, p = 1 / rows;
    const diamonds = Array.from({ length: rows * 3 }, (_, i) => {
      const u = (i % 3) - 1, v = (Math.floor(i / 3) + 0.5) * p;
      return ink(u === 0
        ? `M${on(t, 0, v - p / 2)}L${on(t, 0.5, v)}L${on(t, 0, v + p / 2)}L${on(t, -0.5, v)}Z`
        : `M${on(t, u, v - p / 2)}L${on(t, u * 0.5, v)}L${on(t, u, v + p / 2)}Z`);
    }).join('');
    return sun(270, 124, 38) + gull(96, 104, 0.8) + gull(218, 88, 0.8) + gull(76, 134, 0.6)
      + sea(212)
      + tower(t) + diamonds + lamp(150, 96, 1.05)
      // A sailboat.
      + lifted('M286 156V214H252C262 196 276 176 286 156Z', 5) + lifted('M294 170C304 184 312 200 316 214H294Z', 5) + lifted('M246 220H324C320 232 312 236 304 236H264C256 236 250 230 246 220Z', 5)
      + dune('M0 274V236C50 224 100 230 150 234C200 238 226 252 270 260C310 266 350 266 400 264V274Z')
      + grass(84, 262, 44) + grass(108, 266, 26) + grass(206, 268, 32);
  },

  // Cumberland Island: live oaks hung with Spanish moss.
  cuis: () => {
    // A clump of moss: thin strands of different lengths.
    const moss = (x: number, y: number, h: number) =>
      [[-9, 0.55], [-4.5, 0.85], [0, 1], [4.5, 0.75], [9, 0.45]].map(([dx, tall], i) =>
        line(`M${x + dx} ${y - 6}C${x + dx + 2} ${f1(y + h * tall * 0.35)} ${x + dx - 3} ${f1(y + h * tall * 0.65)} ${f1(x + dx * 0.7 + (i % 2 ? 1 : -1))} ${f1(y + h * tall)}`, 2.7)).join('');
    return dot(200, 206, 44) + [204, 216, 227].map((y, i) => line(`M150 ${y}H250`, 3 + i, 'black')).join('')
      + ink('M0 238H400V274H0Z')
      // Two trunks leaning together over the path.
      + lifted('M74 268C92 240 94 208 84 176C78 156 60 144 40 138L48 118C76 124 96 138 106 154C124 136 156 126 196 124L198 138C160 144 130 158 120 180C112 204 118 240 134 268Z', 5)
      + lifted('M326 268C308 240 306 208 316 176C322 156 340 144 360 138L352 118C324 124 304 138 294 154C276 136 244 126 204 124L202 138C240 144 270 158 280 180C288 204 282 240 266 268Z', 5)
      // The canopy.
      + lifted('M30 146C22 120 44 104 60 106C64 80 96 70 114 82C124 58 162 48 182 64C196 48 232 48 244 66C266 54 296 66 298 88C320 80 346 96 342 114C362 118 374 136 366 150C348 160 334 152 326 144C312 154 296 152 286 142C272 152 250 150 240 140C226 148 206 148 198 138C184 150 164 150 154 140C140 152 120 152 110 142C98 154 78 154 70 146C58 154 42 156 30 146Z', 6)
      + line('M84 108C92 98 104 98 112 106M150 92C160 80 176 82 182 92M218 88C228 78 242 82 248 92M280 108C288 98 302 100 308 110M118 126C126 118 138 118 144 126M196 118C204 110 216 110 222 118M256 124C264 116 274 118 280 124', 4, 'black')
      + moss(66, 142, 38) + moss(136, 140, 34) + moss(160, 138, 52) + moss(182, 140, 30) + moss(222, 140, 40) + moss(244, 138, 56) + moss(268, 142, 30) + moss(336, 142, 40)
      // The path, and palmettos beside it.
      + cut('M186 240H214L250 274H150Z')
      + grass(66, 270, 36) + grass(334, 270, 36) + grass(140, 270, 24) + grass(262, 270, 24);
  },

  // Fire Island: the boardwalk through the dunes, and its banded lighthouse.
  fiis: () => {
    const t: Tower = { x: 262, top: 98, foot: 226, topHalf: 12, footHalf: 20 };
    const planks = [222, 228, 235, 243, 252, 262].map(y => {
      const f = (y - 214) / 56;
      return line(`M${f1(168 - f * 74)} ${y}H${f1(190 + f * 50)}`, 2.6 + f * 1.8, 'black');
    }).join('');
    const posts = [0, 0.22, 0.52, 0.95].map(f => {
      const y = 214 + f * 56, h = 18 + f * 34;
      return line(`M${f1(168 - f * 74)} ${f1(y)}V${f1(y - h)}M${f1(190 + f * 50)} ${f1(y)}V${f1(y - h)}`, 3.4 + f * 3);
    }).join('');
    return sun(130, 122, 36) + gull(200, 88, 0.8) + gull(176, 108, 0.6)
      + ink('M0 200H400V274H0Z') + line('M64 209H120M136 206H158', 3.2, 'black')
      + tower(t) + stripe(t, 0, 0.25) + stripe(t, 0.5, 0.75) + lamp(262, 98, 0.86)
      + dune('M186 274C196 240 216 218 250 218C290 214 340 224 400 214V274Z')
      + dune('M0 274V216C40 206 100 214 140 218C156 222 150 250 120 274Z')
      // The walk, over bare paper so it reads against the dunes.
      + cut('M162 212H196L252 276H84Z') + ink('M168 214H190L240 272H94Z') + planks
      + line('M168 196L98 220M190 196L238 220', 9, 'black') + posts + line('M168 197L98 217M190 197L238 217', 4)
      + grass(70, 258, 40) + grass(318, 258, 44) + grass(290, 266, 28) + grass(278, 246, 24);
  },

  // Gulf Islands: a brown pelican on a piling.
  guis: () => sun(118, 116, 34) + cloud(262, 92, 44) + gull(290, 128, 0.7) + gull(312, 146, 0.55)
    + sea(204)
    + lifted('M178 274V206H222V274Z', 5) + line('M190 214V262M204 218V268M213 212V250', 3, 'black') + lifted('M170 208V196H230V208Z', 4)
    + lifted('M94 274V232H114V274ZM292 274V226H314V274Z', 4) + lifted('M90 234V226H118V234ZM288 228V220H318V228Z', 3)
    // Feet, body and tail, then the neck and the long bill resting on it.
    + lifted('M190 198V184H198V198ZM206 198V184H214V198Z', 2)
    + lifted('M160 142C164 122 190 116 212 124C238 132 254 154 268 182C256 182 248 180 240 176C228 188 208 192 192 188C170 182 156 164 160 142Z', 4)
    + line('M190 140C210 140 230 154 240 172M184 154C200 156 216 164 226 176M182 168C192 170 202 174 208 180', 3.6, 'black')
    + lifted('M176 134C166 122 172 108 178 98C182 90 180 84 174 82C164 80 158 72 162 64C168 54 186 54 194 66C204 82 196 98 194 112C192 122 194 128 196 134Z', 4)
    + lifted('M168 66C160 68 154 74 150 84L122 146C136 142 156 122 170 86Z', 4) + line('M162 76L130 136', 3, 'black') + dot(177, 69, 3.4, 'black'),

  // Padre Island: Kemp's ridley hatchlings heading for the surf.
  pais: () => {
    const turtle = (x: number, y: number, s: number, turn: number) =>
      `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">`
      + lifted('M-20 -22C-38 -40 -62 -36 -70 -14C-54 -22 -40 -16 -26 -4ZM20 -22C38 -40 62 -36 70 -14C54 -22 40 -16 26 -4Z', 5)
      + lifted('M-20 26C-34 30 -40 42 -36 54C-28 48 -18 44 -10 38ZM20 26C34 30 40 42 36 54C28 48 18 44 10 38Z', 5)
      + lifted('M-11 -34C-14 -52 -8 -64 0 -64C8 -64 14 -52 11 -34Z', 5)
      + lifted('M0 -42C24 -42 36 -20 34 4C32 28 14 44 0 48C-14 44 -32 28 -34 4C-36 -20 -24 -42 0 -42Z', 5)
      + line('M0 -34L13 -22L9 -6H-9L-13 -22ZM-9 -6L-14 12L0 24L14 12L9 -6M0 24V42M-13 -22L-28 -20M13 -22L28 -20M-14 12L-30 14M14 12L30 14', 3.6, 'black')
      + dot(-5, -54, 2.4, 'black') + dot(5, -54, 2.4, 'black') + '</g>';
    return sun(200, 98, 40) + gull(112, 104, 0.8) + gull(292, 112, 0.7)
      + ink('M0 126H400V156C360 166 330 150 290 158C250 166 220 150 180 158C140 166 110 150 70 158C40 164 20 160 0 156Z')
      + line('M84 137H140M164 142H216M250 136H306', 3.6, 'black')
      + line('M20 168C60 176 100 162 140 170C180 178 220 162 260 170C300 178 340 164 380 170', 4.5)
      + turtle(176, 224, 0.72, 8) + turtle(278, 204, 0.4, -10) + turtle(98, 212, 0.4, 16) + turtle(262, 252, 0.34, 6)
      + [[70, 246], [84, 254], [124, 246], [116, 190], [230, 200], [226, 186], [316, 230], [304, 246], [330, 200], [236, 232], [146, 188]].map(([x, y]) => dot(x, y, 2.4)).join('');
  },

  // Point Reyes: the lighthouse far down its stairs, at the end of the headland.
  pore: () => {
    // Down the face, following the slope's edge just inside it.
    const slope = [[70, 130], [106, 150], [146, 190], [194, 222]];
    const steps = slope.slice(1).map(([x, y], i) => {
      const [fx, fy] = slope[i], n = Math.round((x - fx) / 9);
      return `h${f1((x - fx) / n)}v${f1((y - fy) / n)}`.repeat(n);
    }).join('');
    return sun(286, 104, 32) + cloud(196, 92, 44) + gull(176, 126, 0.7) + gull(312, 158, 0.6)
      + sea(222)
      // Sea stacks.
      + lifted('M306 236L312 206L322 196L332 210L338 236Z', 5)
      + lifted('M0 274V104C30 98 62 104 82 118L112 134L150 172L196 204C214 206 238 204 252 210L262 226L272 240L284 274Z', 6)
      + line('M58 142L68 178L58 220M94 164L100 204L90 246M132 200L136 230L128 258M172 226L176 250M216 222L222 252M246 226L252 254', 4, 'black')
      + `<path d="M70 130${steps}" fill="none" stroke="black" stroke-width="4.5" stroke-linejoin="round"/>`
      // The squat tower.
      + lifted('M204 206L208 170H240L244 206Z', 5) + cut(box(218, 180, 12, 14)) + line('M210 200H238', 3, 'black')
      + lamp(224, 168, 1);
  },
};
