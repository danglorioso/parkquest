import { shape } from './drawnRecreationAreas';
import { dune, grass, sea } from './drawnSeashores';
import { box, cloud, cut, dot, f1, gull, ink, lifted, line, pine, sun, tree } from './drawnStampShapes';

// A scene for each national preserve, by park code, in place of the moonlit
// forest they would mostly share. Same pen as the other drawn stamps
// (drawnStamp.ts). The arched frame shows x 43 to 357 below y 178, narrowing
// to a point at y 44, and the name's band starts at y 268.

/** Raise this when a scene here changes, so phones fetch the new images. */
export const PRESERVE_ART_VERSION = 1;

export const PRESERVE_INKS: Record<string, string> = {
  bela: '#3D4B5C', bicy: '#1F3D2E', bith: '#7A2E3E', liri: '#2D4F66', moja: '#8C3F1B',
  noat: '#3A2E5C', tapr: '#8A5A12', timu: '#1F5C5C', vall: '#4A5638', yuch: '#5A2418',
};

// ── Pieces ────────────────────────────────────────────────────────────────────

/** A bald cypress: a flared foot, a straight trunk, and a flat, ragged top. */
const cypress = (x: number, y: number, h: number, s: number) =>
  lifted(`M${x - 24 * s} ${y}C${x - 12 * s} ${y - 14 * s} ${x - 9 * s} ${y - 34 * s} ${x - 7 * s} ${y - h}H${x + 7 * s}C${x + 9 * s} ${y - 34 * s} ${x + 12 * s} ${y - 14 * s} ${x + 24 * s} ${y}Z`, 4)
  + line(`M${x - 6 * s} ${y - 8 * s}L${x - 2 * s} ${y - 40 * s}M${x + 7 * s} ${y - 6 * s}L${x + 3 * s} ${y - 32 * s}`, 2.8, 'black')
  + [[1, -h - 44, 13], [-5, -h - 32, 20], [6, -h - 19, 25], [-7, -h - 5, 29], [6, -h + 9, 31]].map(([dx, dy, w]) =>
    lifted(`M${x + dx - w * s} ${y + dy + 8}C${x + dx - w * 0.8 * s} ${y + dy - 5} ${x + dx - w * 0.3 * s} ${y + dy - 9} ${x + dx} ${y + dy - 9}C${x + dx + w * 0.3 * s} ${y + dy - 9} ${x + dx + w * 0.8 * s} ${y + dy - 5} ${x + dx + w * s} ${y + dy + 8}L${x + dx + w * 0.6 * s} ${y + dy + 3}L${x + dx + w * 0.3 * s} ${y + dy + 9}L${x + dx} ${y + dy + 3}L${x + dx - w * 0.3 * s} ${y + dy + 9}L${x + dx - w * 0.6 * s} ${y + dy + 3}Z`, 2.6)).join('');

/** A Joshua tree's tuft of blades. */
export const tuft = (x: number, y: number, r: number) =>
  dot(x, y, r * 0.5)
  + ink(Array.from({ length: 13 }, (_, i) => {
    const a = (i * 2 * Math.PI) / 13, p = (d: number, b: number) => `${f1(x + Math.cos(b) * d)} ${f1(y + Math.sin(b) * d)}`;
    return `M${p(r * 0.35, a - 0.4)}L${p(r, a)}L${p(r * 0.35, a + 0.4)}Z`;
  }).join(''));

/** A pitcher plant: a pale, veined trumpet with its hood standing over the mouth. */
const pitcher = (x: number, y: number, h: number, lean: number, d: 1 | -1) => {
  const tx = x + lean, ty = y - h, w = h * 0.17;
  const at = (dx: number, dy: number) => `${f1(tx + dx * w * d)} ${f1(ty + dy * w)}`;
  return shape(`M${x - 3} ${y}C${x - 3} ${f1(y - h * 0.45)} ${f1(tx - w * 0.7)} ${f1(y - h * 0.65)} ${f1(tx - w)} ${ty}H${f1(tx + w)}C${f1(tx + w * 0.7)} ${f1(y - h * 0.65)} ${x + 4} ${f1(y - h * 0.45)} ${x + 4} ${y}Z`)
    + line([-0.5, 0, 0.5].map(k => `M${f1(tx + k * w)} ${ty + 9}C${f1(tx + k * w * 0.8)} ${f1(y - h * 0.68)} ${f1(x + lean * 0.4 + k * 5)} ${f1(y - h * 0.5)} ${f1(x + lean * 0.12 + k * 3)} ${f1(y - h * (0.3 - Math.abs(k) * -0.16))}`).join(''), 2.4)
    + shape(`M${at(-0.95, 0.1)}C${at(-1.1, -0.5)} ${at(-1.5, -0.9)} ${at(-1.4, -1.4)}C${at(-1.1, -2.1)} ${at(0.2, -2.3)} ${at(1.5, -1.7)}C${at(1.6, -1.1)} ${at(0.9, -0.7)} ${at(0.1, -0.7)}C${at(-0.3, -0.6)} ${at(-0.4, -0.3)} ${at(-0.4, 0.1)}Z`)
    + line(`M${at(-0.7, -0.4)}C${at(-0.7, -1.2)} ${at(0, -1.5)} ${at(0.9, -1.45)}M${at(-0.75, -0.8)}C${at(-0.9, -1.2)} ${at(-0.6, -1.7)} ${at(0, -1.85)}`, 2.4)
    // Its open mouth.
    + `<ellipse cx="${f1(tx)}" cy="${ty}" rx="${f1(w + 3)}" ry="${f1(w * 0.42)}" fill="white"/><ellipse cx="${f1(tx)}" cy="${f1(ty - 0.5)}" rx="${f1(w - 1.5)}" ry="${f1(w * 0.42 - 4)}" fill="black"/>`;
};

/** An elk, small, facing right (or left with `d` of -1). */
const elk = (x: number, y: number, s: number, d: 1 | -1, antlers = true) =>
  `<g transform="translate(${x} ${y}) scale(${s * d} ${s})">`
  + lifted('M-26 -34C-24 -42 -12 -42 0 -40C10 -40 16 -46 20 -56L24 -62L36 -57C38 -54 36 -51 32 -51L28 -50C28 -42 24 -34 20 -28L18 -16L19 0H14L12 -16L8 -24H-10L-14 -14L-12 0H-17L-20 -14L-22 -24C-26 -26 -27 -30 -26 -34Z', 4)
  + (antlers ? [8, 3.6].map((w, i) => line('M24 -60C12 -64 2 -74 -2 -90M0 -80L-10 -84M6 -70L-4 -70M26 -61C22 -72 24 -84 30 -94M24 -78L16 -88M23 -70L34 -76', w, i ? 'white' : 'black')).join('') : '')
  + '</g>';

/** A cabbage palm: a straight trunk and a round head of fans. */
export const cabbagePalm = (x: number, y: number, h: number, r: number) => {
  const ty = y - h;
  const fans = Array.from({ length: 11 }, (_, i) => {
    const a = Math.PI * 0.86 + (i * Math.PI * 1.28) / 10, p = (d: number, b: number) => `${f1(x + Math.cos(b) * d)} ${f1(ty + Math.sin(b) * d)}`;
    return lifted(`M${p(2, a)}L${p(r * 0.8, a - 0.17)}L${p(r, a - 0.07)}L${p(r * 0.86, a)}L${p(r, a + 0.07)}L${p(r * 0.8, a + 0.17)}Z`, 1.6);
  }).join('');
  return lifted(box(x - 4.5, ty, 9, h), 3) + fans;
};

// ── Scenes ────────────────────────────────────────────────────────────────────

export const PRESERVE_SCENES: Record<string, () => string> = {
  // Bering Land Bridge: a musk ox, face on.
  bela: () => gull(92, 150, 0.7) + gull(312, 142, 0.7)
    + ink('M0 232L48 214L84 222L120 206H280L316 222L352 210L400 230V274H0Z')
    + lifted('M78 274C72 222 88 160 118 124C142 94 172 76 200 76C228 76 258 94 282 124C312 160 328 222 322 274Z', 6)
    + line('M112 162C104 186 100 210 100 236M96 212C92 230 90 246 92 262M124 206C118 226 116 246 118 266M144 228C140 242 140 256 142 268M288 162C296 186 300 210 300 236M304 212C308 230 310 246 308 262M276 206C282 226 284 246 282 266M256 228C260 242 260 256 258 268M160 100C152 106 146 112 140 120M182 88C176 90 172 92 168 95M240 100C248 106 254 112 260 120M218 88C224 90 228 92 232 95', 3.8, 'black')
    // Ears, face, and the horns that part in the middle and hook up at the ends.
    + lifted('M150 158L122 160L112 172C126 180 142 178 154 170ZM250 158L278 160L288 172C274 180 258 178 246 170Z', 3)
    + lifted('M162 132H238L234 196C232 226 218 244 200 244C182 244 168 226 166 196Z', 5)
    + ['M196 112C174 100 146 110 138 136C132 160 130 182 114 192C102 198 92 190 90 174C80 200 94 222 116 216C142 210 146 182 154 162C160 148 178 142 196 146Z', 'M204 112C226 100 254 110 262 136C268 160 270 182 286 192C298 198 308 190 310 174C320 200 306 222 284 216C258 210 254 182 246 162C240 148 222 142 204 146Z'].map(shape).join('')
    + dot(178, 174, 4.4, 'black') + dot(222, 174, 4.4, 'black') + cut('M182 214C188 204 212 204 218 214C218 228 210 236 200 236C190 236 182 228 182 214Z')
    + dot(192, 217, 3.4) + dot(208, 217, 3.4) + line('M193 228H207', 3) + line('M188 160L192 196M212 160L208 196', 3.2, 'black'),

  // Big Cypress: an alligator among the cypress.
  bicy: () => sun(200, 112, 32)
    + ink('M0 206C50 198 90 204 130 200H270C310 204 350 198 400 206V222H0Z')
    + cypress(150, 212, 62, 0.62) + cypress(254, 212, 66, 0.62) + sea(210)
    + cypress(96, 232, 90, 1) + cypress(308, 232, 94, 1)
    + lifted('M54 250C82 246 104 230 132 222L138 214L146 219L153 211L161 216L169 208L177 213L186 206L194 212L203 206L211 211L220 207L228 212L240 210C248 210 254 208 260 202C266 196 278 197 282 205L330 220C340 223 342 231 334 235L282 240C270 250 254 254 240 254L238 264H222L222 255C200 258 178 257 164 254L158 264H142L146 251C116 250 84 254 54 250Z', 5)
    + line('M284 229L334 229', 3, 'black') + cut('M294 229L298 235L302 229ZM310 229L314 235L318 229Z') + dot(270, 207, 3.2, 'black')
    + line('M118 238C132 232 150 228 166 226M184 224C202 222 222 224 240 228M176 240C196 244 216 244 236 240', 3.4, 'black'),

  // Big Thicket: pitcher plants under the longleaf pines.
  bith: () => sun(134, 112, 24)
    + ink('M0 232C60 222 130 228 200 224C270 228 340 222 400 232V274H0Z')
    + [[72, 230, 124], [328, 230, 128]].map(([x, y, h]) => lifted(`M${x - 4} ${y}L${x - 2.5} ${y - h * 0.8}H${x + 2.5}L${x + 4} ${y}Z`, 2.5)
      + [[0, 1, 0.2], [-0.13, 0.84, 0.17], [0.14, 0.78, 0.17], [-0.1, 0.64, 0.14], [0.1, 0.58, 0.13]].map(([dx, dy, r]) => lifted(`M${f1(x + dx * h - r * h)} ${f1(y - dy * h + 5)}Q${f1(x + dx * h)} ${f1(y - dy * h - r * h * 1.1)} ${f1(x + dx * h + r * h)} ${f1(y - dy * h + 5)}Q${f1(x + dx * h)} ${f1(y - dy * h - 2)} ${f1(x + dx * h - r * h)} ${f1(y - dy * h + 5)}Z`, 2)).join('')).join('')
    + line('M52 250H88M312 250H348', 3.6, 'black')
    + pitcher(150, 270, 90, -20, -1) + pitcher(250, 270, 96, 20, 1) + pitcher(200, 272, 118, 2, 1)
    + pitcher(172, 272, 46, -10, -1) + pitcher(228, 272, 50, 8, 1)
    + grass(116, 272, 32) + grass(286, 272, 32),

  // Little River Canyon: Little River Falls, dropping between the bluffs.
  liri: () => sun(200, 96, 28) + tree(84, 144, 0.8) + tree(122, 148, 0.62) + tree(278, 148, 0.62) + tree(316, 144, 0.8)
    + ink('M0 146C40 138 90 142 146 146L152 156H248L254 146C310 142 360 138 400 146V274H0Z')
    // The river spilling over its broad lip.
    + cut('M150 152H250L262 168H138Z') + line('M166 160H196M210 160H238', 3)
    + cut('M138 172H262L268 232H132Z') + ink('M176 172L182 188L178 204L188 216L186 232H196L198 212L192 196L196 172Z')
    + line('M146 176L142 228M155 176L152 222M164 178L162 230M172 190L170 226M204 176V228M213 178L214 220M222 176L224 230M232 178L235 222M242 176L246 228M252 178L257 224', 3.8)
    // Bluffs in ledges on both sides.
    + line('M44 162C66 158 86 164 116 160M44 178C60 176 72 180 84 178M98 180L124 178M44 198C70 192 92 200 122 196M44 216C58 214 70 218 80 216M94 220L120 216M356 162C334 158 314 164 284 160M356 178C340 176 328 180 316 178M302 180L276 178M356 198C330 192 308 200 278 196M356 216C342 214 330 218 320 216M306 220L280 216M44 236C56 234 66 238 80 236M356 236C344 234 334 238 320 236', 3.8, 'black')
    + cut('M120 234C150 226 250 226 280 234C300 246 296 258 276 262H124C104 258 100 246 120 234Z') + line('M134 240C144 234 154 242 164 238C176 234 186 242 198 238C210 234 222 242 234 238C246 234 256 242 268 238M140 252H188M208 252H262', 4)
    + lifted('M88 272C86 254 98 246 112 248C126 250 132 260 130 272ZM270 272C270 256 284 246 298 250C312 252 316 262 314 272Z', 4),

  // Mojave: a Joshua tree by the Kelso Dunes.
  moja: () => sun(262, 104, 34) + cloud(300, 158, 40)
    + ink('M0 214L60 196L104 204L150 186L200 200L400 196V214Z')
    // Each dune's shaded side.
    + ink('M400 188C360 170 326 150 300 148C268 156 230 184 170 214H400Z') + cut('M300 148C288 164 296 176 280 188C266 200 262 206 262 216H176C230 188 268 158 300 148Z')
    + line('M300 148C268 156 230 184 172 214', 4.5) + line('M284 168C270 176 258 184 244 196M262 196C254 200 248 206 242 212', 3)
    + dune('M0 274V218C60 206 120 214 190 222C260 230 330 214 400 220V274Z')
    + line('M196 236C230 242 270 240 344 230M176 252C220 258 280 256 340 248M60 246H92', 3.8, 'black')
    // The tree.
    + line('M130 270V204M130 212C128 190 104 188 100 164M130 206C132 184 156 180 160 152M100 178C88 174 80 164 78 148M158 170C170 166 182 160 184 146M130 204C130 180 126 160 128 132', 19, 'black')
    + line('M130 270V204M130 212C128 190 104 188 100 164M130 206C132 184 156 180 160 152M100 178C88 174 80 164 78 148M158 170C170 166 182 160 184 146M130 204C130 180 126 160 128 132', 10)
    + tuft(76, 146, 18) + tuft(103, 154, 14) + tuft(187, 144, 18) + tuft(159, 146, 14) + tuft(128, 122, 23)
    + grass(90, 272, 24) + grass(172, 272, 22),

  // Noatak: a caribou, on the way through.
  noat: () => sun(108, 128, 28) + gull(306, 128, 0.7)
    + ink('M0 214L56 172L84 190L128 160L166 194L214 176L262 150L300 184L334 164L400 206V218H0Z') + cut('M128 160L116 173L126 178L134 172L144 178Z')
    + dune('M0 274V220C60 210 130 216 200 212C270 208 340 216 400 212V274Z') + line('M50 238H96M300 236H348M62 256H88M306 254H340', 3.8, 'black')
    + lifted('M148 196L158 224L154 260H165L170 224L164 194ZM220 194L224 224L221 260H232L236 224L236 190Z', 3)
    + lifted('M120 172C122 156 146 150 172 152C196 154 212 148 222 136L236 120C242 110 256 108 264 114L292 128C297 134 293 141 285 141L262 142C258 158 254 176 246 190L238 200L242 228L238 260H227L227 230L218 202C196 206 172 204 152 196C148 206 142 214 140 224L144 260H133L128 226C130 214 130 204 128 196C120 190 118 182 120 172Z', 5)
    + line('M232 140C234 156 230 172 220 184M244 142C246 158 242 174 234 186M256 142C256 154 252 164 248 172', 3.6, 'black') + dot(262, 122, 3, 'black') + lifted('M240 118L224 114L236 126Z', 2)
    // Antlers: a long sweep back and up, with a small shovel over the brow.
    + [9.5, 5.2].map((w, i) => line('M246 112C222 108 204 92 206 66C207 58 212 52 218 48M206 76L190 66M209 62L198 50M216 96L202 98M254 110C250 92 256 72 276 62M262 78L254 62M270 66L268 52M258 106L274 100L282 106M274 100L280 94', w, i ? 'white' : 'black')).join(''),

  // Tallgrass Prairie: the limestone ranch house on its hill.
  tapr: () => sun(100, 138, 26) + cloud(268, 104, 50) + gull(130, 98, 0.7) + tree(74, 226, 0.9) + tree(324, 226, 1)
    + ink('M0 230C70 220 130 206 200 204C270 206 330 220 400 230V274H0Z') + line('M56 244C90 236 116 230 140 226M344 244C310 236 284 230 260 226', 3.8, 'black')
    // Three storeys, the top one under a mansard roof.
    + lifted('M162 100V80H176V100ZM224 100V80H238V100Z', 2) + lifted('M138 136L148 96H252L262 136Z', 4) + [168, 200, 232].map(x => lifted(`M${x - 10} 134V114A10 10 0 0 1 ${x + 10} 114V134Z`, 2.6) + cut(box(x - 5, 115, 10, 14))).join('')
    + lifted('M142 214V138H258V214Z', 4) + [154, 178, 210, 234].map(x => cut(box(x, 147, 12, 20))).join('') + [154, 234].map(x => cut(box(x, 182, 12, 22))).join('') + cut(box(191, 180, 18, 34)) + ink(box(195, 184, 10, 30))
    + line('M146 154H150M170 150H175M226 158H231M146 194H150M250 190H254', 2.6, 'black') + line('M174 212V180M226 212V180', 9, 'black') + line('M174 212V180M226 212V180', 4.5) + lifted('M166 180V172H234V180Z', 3)
    // Bluestem as tall as you are.
    + [[62, 46], [84, 58], [108, 42], [130, 30], [270, 30], [292, 44], [314, 58], [338, 46]].map(([x, h]) => grass(x, 274, h)).join('')
    + [[160, 24], [184, 18], [214, 18], [242, 24]].map(([x, h]) => grass(x, 274, h)).join(''),

  // Timucuan: cabbage palms over a tidal creek in the salt marsh.
  timu: () => sun(232, 116, 34) + gull(292, 142, 0.8) + gull(264, 80, 0.7) + gull(148, 78, 0.6)
    + ink('M0 200C40 194 90 198 130 196L400 198V274H0Z')
    + tree(320, 202, 0.5) + tree(342, 204, 0.6) + tree(294, 202, 0.4)
    // The creek.
    + cut('M262 206C228 208 206 212 214 220C224 228 272 228 268 238C262 248 196 246 162 272H292C300 258 330 246 322 232C314 220 256 220 252 214C250 210 258 208 268 207Z')
    + line('M232 216C244 222 288 226 294 236C298 246 262 250 244 262M218 262C228 254 240 252 252 248', 3.2)
    + line('M150 216H190M70 214H98M330 216H350M176 232H214', 3.4, 'black')
    + cabbagePalm(122, 238, 108, 40) + cabbagePalm(84, 246, 72, 34) + cabbagePalm(160, 236, 62, 30)
    + grass(64, 272, 34) + grass(96, 272, 42) + grass(128, 272, 34) + grass(154, 270, 24) + grass(338, 272, 40) + grass(314, 272, 28),

  // Valles Caldera: elk in the great meadow, below the lava domes.
  vall: () => sun(200, 104, 30) + cloud(262, 84, 40)
    + ink('M0 196C36 160 76 142 112 146C146 150 164 172 186 182C214 158 256 136 296 146C340 156 370 176 400 196V214H0Z')
    + line('M84 162C98 158 112 160 124 166M262 160C280 154 300 156 316 164M66 180C80 176 92 176 104 180M286 178C304 174 322 178 336 184', 3.8, 'black')
    + [58, 78, 98, 122, 144].map((x, i) => pine(x, 206, 32 + (i % 2) * 12, 3)).join('') + [262, 282, 304, 324, 346].map((x, i) => pine(x, 206, 34 + ((i + 1) % 2) * 12, 3)).join('')
    // The meadow stays open, with a creek looping across it.
    + ink('M0 206H400V212H0Z') + line('M46 226H92M300 224H346M58 262H120M286 262H340', 3.6)
    + elk(196, 262, 1.3, 1) + elk(118, 252, 0.62, 1, false) + elk(290, 252, 0.66, -1, false)
    + grass(92, 268, 16) + grass(250, 268, 16),

  // Yukon-Charley Rivers: the Yukon, winding out past its bluffs.
  yuch: () => sun(178, 116, 32) + cloud(228, 84, 46) + gull(126, 104, 0.7)
    + ink('M0 172C50 156 90 150 130 160C160 166 180 160 206 156L400 170V274H0Z')
    + lifted('M400 118L330 122L300 132L276 134L262 156L240 164L226 180L400 214Z', 5) + line('M344 132L336 158M318 138L308 166M290 144L282 170M264 164L256 176M348 176L300 172', 4, 'black')
    // The river: thin at the horizon, wide by the time it reaches you.
    + cut('M186 162C160 166 144 170 154 177C172 186 262 184 268 198C272 214 122 210 98 232C86 246 100 262 118 274H262C224 262 192 250 208 240C236 226 330 220 324 196C316 176 214 178 196 171C192 168 200 165 210 163Z')
    + line('M182 178C214 182 288 184 296 198C300 214 196 218 156 236M228 218C190 224 146 232 138 246C134 256 150 264 164 270M176 246C176 254 190 262 204 268', 3.4)
    + lifted('M160 214C176 208 206 206 216 210C206 216 176 220 160 214Z', 2)
    + pine(62, 246, 62) + pine(84, 232, 42) + pine(50, 268, 46) + pine(78, 270, 60) + pine(292, 272, 58) + pine(318, 270, 78) + pine(344, 268, 60) + pine(268, 272, 38),
};
