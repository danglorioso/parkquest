import { cabbagePalm, tuft } from './drawnPreserves';
import { dune, grass, sea } from './drawnSeashores';
import { box, cloud, cut, dot, f1, flag, gull, ink, lifted, line, pine, star, sun, tree } from './drawnStampShapes';

// Scenes for the national monuments, by park code, in place of the buttes and
// obelisk they would otherwise share. Same pen as the other drawn stamps
// (drawnStamp.ts). Frames vary: the western arch shows x 43 to 357 below
// y 178, narrowing to a point at y 44; the eastern gable peaks at y 40 and is
// full width from y 105; forts have the straight-sided crest.

/** Raise this when a scene here changes, so phones fetch the new images. */
export const MONUMENT_ART_VERSION = 1;

export const MONUMENT_INKS: Record<string, string> = {
  buis: '#1F5C5C', cach: '#8C3F1B', cagr: '#8A5A12', cavo: '#4A5638', cebr: '#A03E22', colm: '#7B3A1F',
  depo: '#3D4B5C', deto: '#3A2E5C', elmo: '#8A5A12', fobu: '#5A2418', foma: '#2D4F66', gicl: '#7A2E3E',
  hove: '#8C3F1B', joda: '#A03E22', moca: '#7B3A1F', muwo: '#1F3D2E', nabr: '#5A2418', orpi: '#1F5C5C',
  petr: '#3D3A36', rabr: '#A03E22', scbl: '#2D4F66', stli: '#1F5C5C', sucr: '#3A2E5C', wupa: '#7A2E3E',
  afbg: '#3D3A36', agfo: '#8A5A12', alfl: '#7A2E3E', ania: '#2D4F66', azru: '#7B3A1F', band: '#A03E22', bepa: '#3A2E5C',
  bicr: '#5A2418', bowa: '#4A5638', cabr: '#2D4F66', cacl: '#7B3A1F', cakr: '#1F5C5C', camo: '#7A2E3E', cane: '#1F3D2E',
  casa: '#8A5A12', cech: '#5A2418', chyo: '#2D4F66', cibs: '#3D4B5C', crmo: '#3D3A36', dino: '#7B3A1F', efmo: '#1F3D2E',
  elma: '#8C3F1B', flfo: '#4A5638', fofr: '#1F5C5C', fomc: '#7A2E3E', fomr: '#3D4B5C', fopu: '#8C3F1B', fost: '#1F3D2E',
  foun: '#A03E22', frpe: '#7B3A1F', frri: '#2D4F66', gewa: '#4A5638', gois: '#8C3F1B', grpo: '#1F3D2E', gwca: '#1F5C5C',
  hafo: '#8A5A12', jeca: '#3A2E5C', kaww: '#2D4F66', labe: '#5A2418', libi: '#4A5638', memy: '#1F5C5C', misp: '#3D4B5C',
  nava: '#A03E22', orca: '#1F5C5C', para: '#7A2E3E', pipe: '#7A2E3E', pisp: '#8C3F1B', popo: '#4A5638', ruca: '#1F3D2E',
  sapu: '#A03E22', spra: '#3D4B5C', ston: '#7A2E3E', tica: '#5A2418', till: '#2D4F66', tont: '#8C3F1B', tule: '#3D4B5C',
  tusk: '#8A5A12', tuzi: '#7B3A1F', vicr: '#2D4F66', waca: '#4A5638', waco: '#5A2418', yuho: '#1F5C5C',
};

// ── Pieces ────────────────────────────────────────────────────────────────────

const ground = (y: number) => dune(`M0 274V${y}C60 ${y - 6} 130 ${y + 4} 200 ${y}C270 ${y - 4} 340 ${y + 4} 400 ${y}V274Z`);
const marks = (d: string) => line(d, 3.8, 'black');
/** Dark doors and windows, as [x, y, width, height]. */
const holes = (...all: [number, number, number, number][]) => cut(all.map(b => box(...b)).join(''));
/** Sagebrush: a low, ragged clump. */
const sage = (x: number, y: number, s: number) =>
  lifted(`M${x - 20 * s} ${y}C${x - 28 * s} ${y - 12 * s} ${x - 14 * s} ${y - 20 * s} ${x - 10 * s} ${y - 16 * s}C${x - 6 * s} ${y - 28 * s} ${x + 8 * s} ${y - 26 * s} ${x + 9 * s} ${y - 17 * s}C${x + 20 * s} ${y - 20 * s} ${x + 27 * s} ${y - 8 * s} ${x + 20 * s} ${y}Z`, 3);

/** A window with its glazing bars. */
const win = (x: number, y: number, w = 13, h = 20) =>
  cut(box(x, y, w, h)) + line(`M${x + w / 2} ${y}V${y + h}M${x} ${y + h / 2}H${x + w}`, 2.2);
const wins = (xs: number[], y: number, w = 13, h = 20) => xs.map(x => win(x, y, w, h)).join('');
/** An arched opening standing on `y`. */
const arched = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y}V${y - h + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y - h + w / 2}V${y}Z`;
/** A spoked wheel. */
const wheel = (x: number, y: number, r: number) =>
  dot(x, y, r + 3.5, 'black') + dot(x, y, r) + dot(x, y, r * 0.74, 'black')
  + line([0, 1, 2, 3].map(i => { const a = (i * Math.PI) / 4, c = Math.cos(a) * r * 0.8, t = Math.sin(a) * r * 0.8; return `M${f1(x - c)} ${f1(y - t)}L${f1(x + c)} ${f1(y + t)}`; }).join(''), 3) + dot(x, y, r * 0.24);
/** A field gun pointing right (or left with `d` of -1), its wheel on `y`. */
const cannon = (x: number, y: number, s: number, d: 1 | -1) =>
  `<g transform="translate(${x} ${y}) scale(${s * d} ${s})">` + lifted('M-14 -34L-78 -6V2H-68L-8 -20Z', 4)
  + lifted('M-26 -46C-32 -44 -32 -34 -26 -32L-10 -30L66 -42V-54L-10 -50Z', 4) + wheel(0, -24, 24) + '</g>';
/** A saguaro standing on `y`. */
const saguaro = (x: number, y: number, h: number) => [h * 0.16 + 8, h * 0.16].map((w, i) =>
  line(`M${x} ${y}V${y - h}M${x} ${f1(y - h * 0.36)}H${f1(x - h * 0.24)}V${f1(y - h * 0.68)}M${x} ${f1(y - h * 0.46)}H${f1(x + h * 0.24)}V${f1(y - h * 0.8)}`, w, i ? 'white' : 'black')).join('')
  + line(`M${x} ${y - 4}V${f1(y - h * 0.95)}`, 2, 'black');
/** Dripstone hanging from `y`, as [x, width, length]. */
const drips = (y: number, ...all: [number, number, number][]) =>
  ink(all.map(([x, w, l]) => `M${x - w / 2} ${y - 4}C${x - w * 0.2} ${y + l * 0.3} ${x - 2} ${y + l * 0.7} ${x} ${y + l}C${x + 2} ${y + l * 0.7} ${x + w * 0.2} ${y + l * 0.3} ${x + w / 2} ${y - 4}Z`).join(''));
/** Dripstone rising from `y`. */
const risers = (y: number, ...all: [number, number, number][]) =>
  ink(all.map(([x, w, l]) => `M${x - w / 2} ${y + 4}C${x - w * 0.3} ${y - l * 0.4} ${x - 5} ${y - l} ${x} ${y - l}C${x + 5} ${y - l} ${x + w * 0.3} ${y - l * 0.4} ${x + w / 2} ${y + 4}Z`).join(''));

// ── Scenes ────────────────────────────────────────────────────────────────────

export const MONUMENT_SCENES: Record<string, () => string> = {
  // Buck Island Reef: elkhorn coral under the surface.
  buis: () => line('M40 112C66 102 88 122 114 112C140 102 162 122 188 112C214 102 236 122 262 112C288 102 310 122 336 112C350 107 360 110 370 112', 5)
    + line('M84 134C100 128 112 140 128 134M270 134C286 128 298 140 314 134', 3.6)
    + ink('M0 250C60 236 120 246 200 242C280 246 340 236 400 250V274H0Z')
    + [27, 17].map((w, i) => line('M200 262V226M200 234C176 222 150 214 134 188L110 172M134 188L128 156M160 214L158 176L142 150M158 180L174 152M200 230C196 200 204 184 194 146M200 190L216 156M200 234C226 222 252 214 266 190L292 174M266 190L272 156M240 214L242 180L256 146M242 184L230 158', w, i ? 'white' : 'black')).join('')
    + ['M74 196C84 184 104 184 114 196L124 188V206L114 199C104 210 84 210 74 196Z', 'M330 212C320 200 302 200 292 212L282 204V222L292 215C302 226 320 226 330 212Z'].map(d => lifted(d, 3)).join('') + dot(84, 195, 2.4, 'black') + dot(320, 211, 2.4, 'black')
    + dot(306, 158, 4) + dot(314, 144, 3) + dot(90, 164, 3.4),

  // Canyon de Chelly: Spider Rock, standing alone on the canyon floor.
  cach: () => sun(276, 112, 28) + cloud(84, 124, 44)
    + ink('M0 170L70 164L88 178L98 206L122 218L132 246H0ZM400 160L336 158L318 172L310 204L286 216L276 246H400Z')
    + marks('M52 184H76M50 204L86 202M54 224H104M348 178H328M350 200L320 202M346 222H298')
    + lifted('M160 262L170 214L168 176L174 128L172 92L180 80L190 84L194 112L200 118L204 92L212 88L220 98L220 136L228 180L228 218L240 262Z', 6)
    + marks('M182 98L184 150L180 196M198 128V210M212 110L210 160L216 204M190 160L188 236M206 224L210 250')
    + ground(244) + marks('M66 256H112M286 256H340') + tree(130, 262, 0.42) + tree(264, 264, 0.42) + tree(288, 260, 0.34),

  // Casa Grande Ruins: the Great House under its big steel roof.
  cagr: () => ink('M0 232L60 220L110 226L300 224L350 216L400 230V274H0Z')
    + lifted('M126 244V188L136 180L142 186V158L158 150L168 158L178 144H226L236 156L250 150L258 162V182L268 178L276 190V244Z', 5)
    + marks('M142 196V240M258 194V240M150 172H172M182 162H212M224 172H250M186 214H214M156 222H176M228 224H248') + holes([192, 178, 15, 22], [160, 188, 11, 16], [232, 190, 11, 16], [194, 222, 15, 22])
    // The roof, on four leaning legs.
    + line('M104 128L88 246M296 128L312 246', 13, 'black') + line('M104 128L88 246M296 128L312 246', 6.5)
    + lifted('M58 118L126 88H274L342 118V126H58Z', 5) + lifted('M176 88L200 74L224 88Z', 3) + marks('M84 114H316')
    + line('M112 128L136 142L160 128L184 142L208 128L232 142L256 128L280 142L292 128', 3.4)
    + ground(246) + marks('M120 260H180M220 258H288'),

  // Capulin Volcano: a near-perfect cone, with the road winding round it.
  cavo: () => sun(296, 116, 26) + cloud(70, 136, 48)
    + ink('M20 242C80 226 116 172 152 128C160 118 170 114 180 120L200 126L222 118C234 114 242 120 250 130C284 176 320 226 384 242V274H20Z')
    + line('M168 126C184 138 214 138 234 124', 4, 'black')
    + line('M104 206C150 218 236 214 280 178C246 188 178 188 146 166C176 172 214 168 246 150', 4.4, 'black')
    + marks('M126 226H170M240 222H288')
    + ground(238)
    // Sunflowers out front.
    + [[72, 246, 15], [110, 256, 12], [326, 248, 15], [288, 258, 12]].map(([x, y, r]) => line(`M${x} ${y}V276`, 9, 'black') + line(`M${x} ${y}V276`, 4) + dot(x, y, r + 3, 'black')
      + ink(Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5; const p = (d: number, b: number) => `${f1(x + Math.cos(b) * d)} ${f1(y + Math.sin(b) * d)}`; return `M${p(3, a - 0.6)}L${p(r * 0.75, a - 0.26)}L${p(r, a)}L${p(r * 0.75, a + 0.26)}L${p(3, a + 0.6)}Z`; }).join('')) + dot(x, y, r * 0.42, 'black')).join('')
    + grass(150, 272, 22) + grass(200, 272, 20) + grass(248, 272, 22),

  // Cedar Breaks: fins and hoodoos stepping down the amphitheater.
  cebr: () => sun(200, 94, 26)
    + ink('M0 164C60 150 120 158 200 152C280 158 340 150 400 164V190H0Z') + [60, 80, 102, 298, 320, 340].map((x, i) => pine(x, 162, 30 + (i % 2) * 10, 3)).join('')
    + [[0, 178, 62], [1, 206, 74]].map(([k, y, w]) => ink(`M0 ${y + 4}H400V274H0Z`) + Array.from({ length: 7 }, (_, i) => {
      const x = i * w - (k ? 30 : 10), h = [20, 34, 26, 40, 24, 36, 22][(i + k * 3) % 7];
      return lifted(`M${x - w * 0.6} 274L${x - w * 0.24} ${y + 14}L${x - 9} ${y - h * 0.4}L${x - 7} ${y - h}H${x + 6}L${x + 9} ${y - h * 0.4}L${x + w * 0.26} ${y + 14}L${x + w * 0.6} 274Z`, 3.4)
        + line(`M${x - 8} ${y - h * 0.4 + 5}H${x + 8}M${x - w * 0.2} ${y + 18}H${x + w * 0.2}M${x - w * 0.3} ${y + 32}H${x + w * 0.3}M${x} ${y + 40}V${y + 60}`, 3, 'black');
    }).join('')).join(''),

  // Colorado: Independence Monument above the valley.
  colm: () => sun(110, 116, 28) + cloud(262, 116, 46)
    + ink('M0 196L70 190L110 196H400V274H0Z') + line('M44 208H356', 4, 'black')
    + ink('M400 158L322 156L312 168L306 196L284 214L268 244H400Z') + marks('M350 172H324M350 188L318 190M346 206H306M340 222L292 224')
    + lifted('M136 252L158 214L166 208L170 150L166 128L174 100L186 92L198 96L208 86L220 94L226 124L222 152L230 206L240 214L266 252Z', 6)
    + marks('M182 106L184 156L178 206M200 104L198 180L204 210M214 104L212 150L218 200M160 224H238M150 238H250')
    + ground(248) + sage(80, 270, 0.9) + sage(318, 270, 1) + sage(122, 272, 0.6) + sage(276, 272, 0.6),

  // Devils Postpile: a wall of basalt columns over its own rubble.
  depo: () => sun(116, 108, 24)
    + pine(300, 124, 58) + pine(326, 146, 50) + pine(274, 112, 44) + pine(82, 188, 52) + pine(62, 200, 40)
    + ink(Array.from({ length: 16 }, (_, i) => { const x = 94 + i * 17, t = [176, 162, 156, 146, 142, 132, 128, 122, 118, 114, 112, 108, 112, 118, 128, 142][i]; return `M${x} 246V${t + 5}L${x + 4} ${t}H${x + 10}L${x + 13.5} ${t + 5}V246Z`; }).join(''))
    + line('M128 196H140M179 170H191M230 204H242M264 160H276M298 190H310M196 220H208M162 214H174M315 214H327', 3, 'black')
    // Fallen columns, broken in lengths.
    + [[52, 250, 46, -14], [96, 240, 42, 18], [142, 246, 48, -10], [192, 238, 44, 14], [240, 246, 46, -18], [286, 238, 44, 10], [330, 248, 46, -12], [74, 266, 44, 8], [120, 264, 44, -20], [168, 266, 46, 12], [216, 264, 44, -8], [264, 266, 46, 16], [310, 266, 44, -6]].map(([x, y, w, a]) =>
      `<g transform="translate(${x} ${y}) rotate(${a})">${lifted(`M${-w / 2} -8L${w / 2 - 6} -8L${w / 2} 0L${w / 2 - 6} 9H${-w / 2}L${-w / 2 - 5} 0Z`, 3)}${line(`M${w / 2 - 11} -7L${w / 2 - 6} 0L${w / 2 - 11} 8`, 2.6, 'black')}</g>`).join(''),

  // Devils Tower: the fluted butte over the pines.
  deto: () => sun(94, 140, 24) + cloud(284, 126, 44) + gull(110, 98, 0.7)
    + ink('M0 246C50 232 90 224 116 206L142 194H258L284 206C310 224 350 232 400 246V274H0Z')
    + lifted('M122 214C146 190 156 140 162 92C164 80 176 74 200 74C226 73 238 80 240 92C246 140 254 190 280 214Z', 5)
    + marks('M168 96C166 140 156 184 142 208M179 90C178 140 170 186 160 208M190 87C190 140 186 186 180 208M201 86V208M212 87C213 140 216 186 222 208M223 90C225 140 232 186 242 208M233 96C236 140 246 184 260 208')
    + marks('M98 232H146M250 232H302M172 224H226')
    + [[64, 270, 74], [92, 272, 58], [120, 272, 44], [336, 270, 78], [308, 272, 58], [280, 272, 44], [150, 274, 32], [250, 274, 32]].map(([x, y, h]) => pine(x, y, h, 4)).join(''),

  // El Morro: the sandstone point, and the pool at its foot.
  elmo: () => sun(96, 122, 26) + cloud(120, 88, 50)
    + ink('M400 118L300 112L262 104L214 106L196 116L190 150L180 168L176 230H400Z')
    + marks('M206 122L202 170L194 220M222 116V198M238 116L236 218M256 116L258 180M274 120L272 220M294 122L298 190M314 124V218M334 126L330 200M352 180V222M246 206V224')
    + ink('M0 210L70 202L176 208V240H0Z') + [60, 84, 110, 138, 160].map((x, i) => pine(x, 226, 36 + (i % 3) * 9, 3)).join('')
    + ground(226) + cut('M126 246C160 234 260 234 296 246C300 262 130 264 126 246Z') + line('M150 246H206M226 243H274M180 254H244', 3.4)
    + grass(118, 268, 26) + grass(306, 268, 30) + grass(330, 270, 24) + sage(76, 270, 0.9),

  // Fossil Butte: a fish pressed in the stone.
  fobu: () => ink('M20 40H380V274H20Z')
    + cut('M146 112L166 78L184 74L206 70L228 74L248 82L266 92L282 106L280 140H150ZM186 218L200 252L222 248L244 240L264 228L272 206Z')
    + cut('M84 168C92 130 140 100 196 102C240 104 272 126 296 150L340 114C346 116 348 122 346 128C332 150 330 186 344 210C346 218 342 222 336 222L294 188C268 214 232 230 188 226C136 224 94 202 84 168Z')
    + ink('M94 168C104 138 142 114 188 114C182 134 178 150 180 168C178 188 182 202 188 214C142 214 106 196 94 168Z') + dot(128, 156, 11, 'black') + dot(128, 156, 5) + line('M92 172C104 176 114 176 126 172M160 126C150 144 148 184 162 206', 4, 'black')
    // Backbone, ribs, and tail rays.
    + line('M184 168C224 164 262 166 304 169', 7)
    + line(Array.from({ length: 9 }, (_, i) => { const x = 196 + i * 11, u = 46 - i * 4.4, v = 42 - i * 3.6; return `M${x} 166Q${x + 3} ${f1(166 - u * 0.6)} ${x + 13} ${f1(166 - u)}M${x} 170Q${x + 3} ${f1(170 + v * 0.6)} ${x + 13} ${f1(170 + v)}`; }).join(''), 3.8)
    + line('M304 169L338 122M306 169L332 144M308 169H328M306 170L332 194M304 171L336 214', 4)
    // Spines along the back and belly.
    + line('M172 98L174 84M190 95L194 78M208 96L214 78M226 99L234 82M244 106L254 90M260 114L271 102M206 230L214 244M224 226L236 240M242 220L254 232', 3.6)
    + line('M58 214L76 226L70 244M334 72L318 84L322 98', 3, 'black'),

  // Fort Matanzas: the watchtower at the inlet.
  foma: () => sun(94, 118, 26) + gull(130, 84, 0.8) + gull(312, 168, 0.7) + flag(222, 62, 60, 48)
    + ink('M0 216L60 210L400 214V230H0Z')
    + lifted('M172 200V112H166V102H294V112H288V200Z', 5) + marks('M174 116H286') + holes([194, 134, 14, 18], [248, 130, 12, 14], [230, 172, 18, 28])
    + marks('M182 164H204M262 158H280M186 184H210M260 184H282M216 144H236')
    + lifted('M98 246L106 196H312L322 246Z', 5) + marks('M112 206H306M118 222H152M172 222H206M228 222H262M282 222H306M110 236H136M156 236H188M210 236H242M264 236H296')
    // The sentry box on its corner, and guns on the deck.
    + lifted('M92 210V182H116V210L104 222Z', 4) + lifted('M88 182C90 168 98 164 104 160C110 164 118 168 120 182Z', 4) + holes([101, 190, 6, 10])
    + lifted('M126 184L160 180V188L128 194Z', 3) + dot(140, 194, 7)
    + sea(246) + line('M60 254H112M150 260H214M250 254H310', 3.8, 'black'),

  // Gila Cliff Dwellings: rooms built inside the caves.
  gicl: () => ink('M0 40H400V274H0Z')
    + marks('M100 104C140 88 190 82 250 92M130 78C160 68 200 66 236 70M62 150C68 140 76 132 86 128M300 112C318 120 332 134 340 150M60 236H104M296 240H346M70 252H130')
    + cut('M66 220C64 170 82 140 116 138C150 136 164 164 166 220ZM178 220C176 154 198 116 246 116C296 116 330 154 332 220Z')
    + ink('M78 220V184H94V174H128V190H150V220ZM190 220V178H212V152H246V166H274V184H300V196H318V220Z')
    + marks('M94 186V218M128 192V218M212 180V218M246 168V218M274 186V218') + holes([104, 188, 12, 15], [134, 200, 9, 20], [82, 196, 7, 9], [222, 162, 12, 15], [222, 194, 14, 26], [194, 190, 10, 12], [254, 180, 11, 13], [284, 196, 9, 24])
    + line('M254 224L262 192M266 224L274 192M256 216H269M259 206H272', 3.2)
    + cut('M0 220H400V226H0Z') + pine(60, 270, 40) + pine(338, 270, 46) + tree(168, 272, 0.5) + tree(200, 274, 0.42),

  // Hovenweep: Hovenweep Castle, with the sun low behind it.
  hove: () => dot(204, 154, 40) + line('M204 98V82M160 112L150 98M248 112L258 98M140 144L122 138M268 144L286 138', 5)
    + ink('M0 222L80 212L400 216V274H0Z')
    + lifted('M88 240L96 190L106 176L108 156L118 148L122 126L132 116L142 122L146 150L156 166L162 240Z', 5)
    + lifted('M156 240V188L170 184V170H188V180H214V166H234V240Z', 4) + lifted('M228 240L232 136L240 130V122H254V128H278V120H296V130L304 136L308 240Z', 5)
    + marks('M106 188H124M136 178H148M104 206H120M132 206H152M100 224H128M140 226H154M244 148H262M276 150H294M242 172H254M284 176H300M242 206H262M278 210H300M240 226H256M274 228H298M168 200H184M206 194H226M166 224H178')
    + holes([262, 160, 11, 14], [188, 208, 15, 32], [214, 210, 9, 11], [128, 156, 8, 11], [266, 190, 9, 11])
    + ground(238) + marks('M130 256H196M226 262H282') + sage(76, 268, 1) + sage(332, 268, 1.05) + sage(296, 272, 0.6),

  // John Day Fossil Beds: the Painted Hills in their bands.
  joda: () => sun(112, 112, 28) + cloud(214, 98, 58) + cloud(276, 126, 40)
    + ink('M0 206C36 188 70 172 100 168C124 164 140 178 158 172C188 142 226 128 262 144C300 160 340 186 400 200V274H0Z')
    // Soft stripes that sag in the gullies.
    + line('M50 196C74 182 92 180 104 182C126 184 140 192 162 186C194 158 226 146 258 160C292 176 330 196 356 204M46 212C74 198 92 194 106 198C128 202 142 208 168 202C198 178 226 166 254 178C288 194 324 212 352 218', 6.5, 'black')
    + line('M46 226C74 212 94 210 108 214C132 218 146 222 172 216C202 196 226 186 250 194C284 208 320 224 352 232', 3.8, 'black')
    + marks('M226 134C222 150 212 168 206 190M262 146C266 162 280 180 284 200M104 170C106 186 100 198 96 208')
    + ground(238) + grass(66, 272, 28) + grass(100, 272, 24) + grass(150, 272, 20) + grass(250, 272, 22) + grass(302, 272, 26) + grass(336, 272, 30),

  // Montezuma Castle: five storeys tucked in the limestone.
  moca: () => ink('M0 40H400V274H0Z')
    + marks('M120 74C160 60 236 60 280 78M64 146C74 128 92 112 112 104M300 104C324 118 338 136 344 154M56 186H84M54 208L90 206M322 184H348M318 206H350M60 234H112M292 234H344M126 92C160 80 230 80 262 92')
    + cut('M96 220C90 158 122 108 200 106C280 108 312 158 304 220Z')
    + ink('M114 220V186H130V164H154V138H172V124H236V142H256V168H278V190H290V220Z')
    + marks('M154 166V218M130 188H152M172 140H234M158 168H254M236 144V166M256 170V218M158 194H254M200 170V192') + holes([184, 126, 9, 10], [214, 126, 9, 10], [180, 146, 11, 15], [212, 146, 11, 15], [174, 176, 10, 12], [222, 176, 10, 12], [138, 172, 8, 10], [134, 198, 10, 13], [178, 202, 12, 18], [226, 200, 10, 12], [266, 178, 8, 10], [268, 200, 10, 13])
    + cut('M0 220H400V225H0Z')
    + [[62, 0.8], [104, 0.62], [306, 0.66], [342, 0.85]].map(([x, s]) => tree(x, 274, s)).join('') + marks('M150 242H188M210 254H256M156 260H180'),

  // Muir Woods: old redwoods, and the light coming down between them.
  muwo: () => ink('M182 40L120 274H176L200 40ZM214 40L236 274H292L236 40Z')
    + [[92, 38], [310, 42], [200, 30]].map(([x, w], k) => lifted(`M${x - w * 0.42} 30L${x - w * 0.5} 224C${x - w * 0.56} 246 ${x - w * 0.8} 260 ${x - w} 274H${x + w}C${x + w * 0.8} 260 ${x + w * 0.56} 246 ${x + w * 0.5} 224L${x + w * 0.42} 30Z`, 6)
      + line([-0.28, -0.06, 0.18, 0.36].map((d, i) => `M${f1(x + d * w)} ${70 + ((i + k) % 3) * 22}L${f1(x + d * w * 1.1)} ${148 + ((i + k) % 2) * 16}M${f1(x + d * w * 1.1)} ${178 + (i % 2) * 12}L${f1(x + d * w * 1.7)} 256`).join(''), 3.4, 'black')).join('')
    + cut('M200 274C188 252 190 224 200 212C210 224 212 252 200 274Z')
    + [[138, 34], [158, 24], [244, 28], [264, 36]].map(([x, h]) => grass(x, 274, h)).join('')
    + pine(148, 236, 46, 3) + pine(252, 232, 40, 3),

  // Natural Bridges: Owachomo, long and thin.
  nabr: () => sun(200, 184, 26) + cloud(168, 86, 60) + gull(118, 120, 0.7)
    + ink('M0 232L70 222L150 228L250 224L330 230L400 222V274H0Z')
    + lifted('M0 134L52 126L88 134C130 132 170 138 214 138C254 136 282 126 318 120L400 118V274H290L284 238C288 208 278 176 250 162C220 152 160 152 132 164C104 180 100 210 108 240L100 274H0Z', 6)
    + marks('M50 140H84M100 146C140 142 180 148 218 148M250 146C280 142 300 134 346 132M52 158L96 160M50 178L88 180M54 200L90 200M50 222L94 224M300 156L348 152M304 176L350 174M302 198L348 198M300 220H348')
    + ground(248) + sage(150, 270, 0.7) + sage(248, 270, 0.8) + marks('M180 262H216'),

  // Organ Pipe Cactus: the cactus itself, below the Ajo range.
  orpi: () => sun(302, 128, 26)
    + ink('M0 214L48 178L72 186L104 152L134 170L160 146L200 186L260 178L300 196L346 176L400 206V240H0Z') + marks('M104 166L92 200M134 182L126 208M162 162L172 200M302 206L292 220M344 190L336 214')
    + ground(234) + marks('M58 252H104M300 252H346')
    // Many arms from one foot.
    + [28, 18].map((w, i) => line('M200 262V92M196 262C178 250 174 226 174 200V112M204 262C222 250 226 226 226 200V104M192 264C156 254 148 232 148 208V138M208 264C244 254 252 232 252 208V130M188 266C130 262 122 240 122 220V172M212 266C270 262 278 240 278 220V166', w, i ? 'white' : 'black')).join('')
    + line('M200 256V96M174 236V116M226 236V108M148 226V142M252 226V134M122 232V176M278 232V170', 2.6, 'black')
    + sage(78, 270, 0.7) + sage(326, 270, 0.8),

  // Petroglyph: figures pecked in the dark boulders.
  petr: () => sun(300, 108, 26) + cloud(100, 116, 50)
    + ink('M0 176L70 168L120 158H400V200H0Z')
    + [['M196 160L262 144L330 160L356 206L340 236H214L192 204Z', 5], ['M36 196L74 172L140 170L172 196L168 230L40 236Z', 5], ['M74 274L82 226L120 186L198 176L252 198L272 240L268 274Z', 6], ['M262 274L272 232L310 214L364 224V274ZM30 274V236L66 228L90 246L92 274Z', 5]].map(([d, g]) => lifted(d as string, g as number)).join('')
    // A spiral, a hand, a bighorn, a star, and a face.
    + line('M170 226C170 220 178 220 178 227C178 236 163 236 162 226C161 212 186 210 188 227C189 244 156 246 153 228', 4.4, 'black')
    + line('M212 230H238M214 230V246M236 230V246M238 230L244 222M244 222C236 212 230 214 230 220M246 221C240 208 232 208 226 214', 4.4, 'black')
    + `<g transform="translate(9 10)">${cut('M100 234C100 226 122 226 122 234V242C122 254 100 254 100 242Z') + line('M102 234L99 218M108 230L107 211M115 230L116 211M120 233L124 217M101 243L90 233', 5, 'black')}</g>`
    + line('M280 172V196M268 184H292M271 175L289 193M289 175L271 193', 4, 'black') + line('M322 190A12 12 0 1 1 321.9 190M322 197A5 5 0 1 1 321.9 197', 4, 'black')
    + line('M76 200H96M86 190V210', 4, 'black') + line('M296 250L306 240L316 250L326 240L336 250', 4, 'black'),

  // Rainbow Bridge: the great arch over the creek.
  rabr: () => sun(212, 178, 24) + cloud(84, 92, 40)
    + ink('M0 200L60 190L110 198L300 196L352 178L400 186V274H0Z')
    + lifted('M84 252C92 200 104 144 142 108C176 78 232 72 272 96C308 118 326 170 334 252H262C264 204 256 156 236 136C214 118 184 126 168 150C148 180 144 216 148 252Z', 7)
    + marks('M104 236C110 194 122 150 154 122C182 100 226 94 258 112C288 132 304 176 310 236M126 232C130 200 138 166 160 142M250 128C272 150 284 190 286 232')
    + ground(248) + cut('M178 246C196 250 226 250 222 256C214 262 176 262 170 276H232C238 266 252 260 246 252C240 246 200 246 190 244Z') + line('M196 264C204 260 220 260 230 256', 3)
    + sage(74, 272, 0.8) + sage(118, 272, 0.6) + sage(300, 272, 0.8) + sage(336, 270, 0.7),

  // Scotts Bluff: the bluff, and a wagon on the trail below.
  scbl: () => sun(96, 118, 26) + cloud(118, 82, 44)
    + ink('M20 232L110 200L160 178L182 114L190 102L206 106L214 94L236 90L262 94L274 104L292 106L304 160L326 188L400 214V274H20Z')
    + marks('M198 118L192 164M214 108L212 168M230 104V160M248 106L250 168M264 110L268 160M282 118L290 164M172 180H312M144 194H330M112 210H344')
    + ground(228) + marks('M54 246H90M52 258H78')
    // Canvas, box, and wheels, behind a pair of oxen.
    + lifted('M196 226C188 206 190 190 198 184C226 176 280 174 308 180C320 190 318 210 308 226Z', 5) + line('M222 182C216 196 216 212 220 224M250 178C246 194 246 210 248 224M280 178C282 194 282 210 280 224', 3.4, 'black')
    + lifted('M194 228H312L306 246H200Z', 4) + [[218, 252], [288, 252]].map(([x, y]) => dot(x, y, 20, 'black') + dot(x, y, 16) + dot(x, y, 11.5, 'black') + line(`M${x - 12} ${y}H${x + 12}M${x} ${y - 12}V${y + 12}M${x - 8} ${y - 8}L${x + 8} ${y + 8}M${x + 8} ${y - 8}L${x - 8} ${y + 8}`, 2.8) + dot(x, y, 4)).join('')
    + line('M196 240H172', 4.5) + lifted('M176 226C158 222 140 222 128 226L120 218L108 222L102 232L108 238L120 238L126 246L128 266H134L137 250H160L164 266H170L172 248C178 242 180 234 176 226Z', 4) + line('M118 218C112 212 106 212 102 206', 4),

  // Statue of Liberty: Liberty and her torch, over the harbor.
  stli: () => Array.from({ length: 11 }, (_, i) => { const a = Math.PI + (Math.PI * (i + 0.5)) / 11, p = (r: number, b: number) => `${f1(200 + Math.cos(b) * r)} ${f1(180 + Math.sin(b) * r)}`; return ink(`M${p(74, a - 0.03)}L${p(230, a - 0.05)}L${p(230, a + 0.05)}L${p(74, a + 0.03)}Z`); }).join('')
    + dot(200, 160, 62, 'black')
    + lifted('M150 262L156 236H164L170 206H230L236 236H244L250 262Z', 6) + marks('M168 222H232M160 246H240') + holes([188, 226, 6, 14], [206, 226, 6, 14])
    // Robe, tablet, raised arm, head, and crown.
    + lifted('M176 206C178 178 174 156 180 136C184 126 192 122 200 122C210 122 218 126 221 136C228 158 224 180 226 206Z', 5)
    + lifted('M180 142L166 104L160 78L170 76L178 98L196 126Z', 4) + lifted('M157 78H173L170 68H160Z', 3) + lifted('M165 66C156 60 160 50 166 42C171 50 175 60 165 66Z', 3)
    + lifted('M191 122V108C190 96 210 96 210 108V122Z', 4) + line('M188 101L178 92M193 97L188 84M200 95V80M208 97L213 84M213 101L223 92', 4.4) + line('M190 103H211', 3, 'black')
    + lifted('M214 146L234 138L242 164L222 172Z', 3) + marks('M188 134C190 160 186 180 186 202M200 130C204 156 198 180 200 202M212 176C214 186 212 194 214 202M180 150C190 158 204 158 214 150')
    + ink('M94 270C96 258 110 254 128 254H272C290 254 304 258 306 270Z') + tree(116, 260, 0.4) + tree(284, 260, 0.4) + sea(260) + gull(94, 176, 0.8) + gull(304, 158, 0.8),

  // Sunset Crater: a cinder cone over its lava flow.
  sucr: () => sun(110, 124, 28) + cloud(286, 118, 40)
    + ink('M30 240C90 220 128 166 168 124C176 116 186 116 194 124L212 130L230 120C240 114 250 118 256 126C290 170 326 222 380 240V274H30Z')
    + cut('M172 126C186 138 230 140 250 124L262 138C236 156 186 154 160 138Z') + line('M170 138C194 148 230 148 252 136', 3.6)
    + marks('M154 160C146 180 130 200 112 216M182 164C178 186 170 204 160 220M212 166V222M242 162C248 184 258 204 268 220M268 156C280 178 298 200 314 214')
    // Broken black lava out front.
    + lifted('M0 274V238L46 230L62 238L84 224L104 236L128 228L150 240L176 226L196 238L226 230L246 242L270 226L296 236L320 226L342 238L400 230V274Z', 6)
    + marks('M62 250L84 240L98 252M128 244L146 254L164 244M192 256L214 246L234 256M264 244L282 254L304 242M322 254L344 250M110 262H138M240 264H266')
    + pine(68, 238, 52) + pine(330, 236, 56) + pine(304, 234, 36),

  // Wupatki: the red pueblo on its outcrop.
  wupa: () => sun(104, 118, 26) + cloud(236, 90, 50)
    + ink('M0 206L60 190L96 194L130 178L170 186H250L290 174L330 184L400 200V232H0Z')
    + lifted('M92 248V216L106 210V196H128V180L142 172L146 154L156 142L172 146L178 160H206V170H232L240 158L258 160L264 178H282V196H298V214L312 220V248Z', 5)
    + marks('M106 212H126M128 198H150M146 166H162M184 174H200M182 192H214M224 184H246M250 176H260M232 204H262M272 204H292M150 214H176M102 230H128M144 236H170M190 216H216M228 230H254M270 226H300')
    + holes([160, 178, 11, 14], [204, 222, 14, 26], [262, 186, 9, 11], [134, 208, 9, 12], [238, 212, 9, 11], [176, 222, 8, 10])
    + ground(246)
    // The round ball court.
    + '<ellipse cx="318" cy="258" rx="30" ry="9" fill="black"/><ellipse cx="318" cy="258" rx="22" ry="5" fill="white"/>' + sage(68, 270, 0.9) + sage(112, 272, 0.6) + marks('M160 262H230'),

  // African Burial Ground: the Ancestral Chamber, with the heart carved on it.
  afbg: () => ink(box(40, 112, 54, 140) + box(100, 90, 34, 160) + box(268, 92, 36, 160) + box(310, 114, 50, 140))
    + marks('M54 130V220M68 130V220M82 130V220M112 108V220M124 108V220M280 110V220M292 110V220M322 132V220M336 132V220M350 132V220')
    + lifted('M112 256L150 92H250L288 256Z', 8) + line('M156 100L122 250M244 100L278 250', 3, 'black')
    + line('M200 206V178M200 206C174 190 164 172 172 158C180 146 196 150 200 164C204 150 220 146 228 158C236 172 226 190 200 206M200 178C190 178 184 170 188 164M200 178C210 178 216 170 212 164M192 216C196 212 200 210 200 206C200 210 204 212 208 216', 5, 'black')
    + ground(254) + tree(74, 262, 0.72) + tree(326, 262, 0.72),

  // Agate Fossil Beds: the fossil hills, and a corkscrew burrow under them.
  agfo: () => sun(296, 116, 28) + cloud(96, 104, 56)
    + ink('M0 200L60 194L92 150L112 138H138L156 150L186 190L212 188L236 158L250 150H274L290 160L320 194L400 202V274H0Z')
    + marks('M100 152H148M90 166H162M82 180H174M240 164H284M230 178H298') + cut('M0 202C80 194 150 206 210 200C280 194 340 204 400 200V206C340 210 280 200 210 206C150 212 80 200 0 208Z')
    + marks('M56 224H132M60 244H118M268 226H344M284 246H340')
    + line('M200 204C224 206 224 218 200 218C176 218 176 230 200 230C224 230 224 242 200 242C176 242 176 254 200 254C214 254 224 258 240 264', 9, 'black')
    + grass(80, 204, 18) + grass(140, 206, 16) + grass(262, 204, 18) + grass(330, 206, 18),

  // Alibates Flint Quarries: a worked point of banded flint.
  alfl: () => ink('M0 214L50 196L112 192L130 204L270 204L290 190L346 194L400 212V274H0Z') + marks('M52 212H112M60 228H126M294 208H344M282 226H340M56 246H112M290 246H342')
    + lifted('M200 58L208 74L213 86L222 104L226 122L235 140L238 158L247 176L250 194L232 202L224 212L230 222L240 230L234 246L216 240L200 243L184 240L166 246L160 230L170 222L176 212L168 202L150 194L153 176L162 158L165 140L174 122L178 104L187 86L192 74Z', 8)
    // Flakes struck off from both edges.
    + line('M190 88C198 92 202 98 200 106M212 96C206 102 204 110 206 118M178 112C188 114 196 122 194 132M225 128C216 130 208 138 210 148M168 138C180 140 190 148 188 160M236 156C224 158 214 166 216 178M158 166C172 166 184 174 182 188M246 184C234 182 222 190 220 202M186 200C192 208 194 218 190 228M212 206C206 214 206 222 210 230M200 128C204 136 202 146 198 154M202 168C206 176 204 186 200 194', 3.6, 'black') + gull(104, 146, 0.8) + gull(306, 140, 0.8),

  // Aniakchak: the caldera from the air, with Vent Mountain and Surprise Lake inside.
  ania: () => gull(120, 118, 0.8) + cloud(214, 82, 60)
    + ink('M0 274V232L52 196L84 166L118 150L150 142L200 148L250 140L290 150L322 170L350 198L400 232V274Z')
    + cut('M92 186C108 164 152 156 200 158C250 156 296 166 312 188C318 212 266 232 200 232C136 232 84 212 92 186Z')
    + ink('M96 194C130 182 272 180 308 194C308 214 262 228 200 228C140 228 94 212 96 194Z')
    + lifted('M168 212L196 170H214L244 212Z', 4) + marks('M200 176L190 206M212 178L218 206') + cut('M112 200C128 192 152 194 160 202C156 212 122 212 112 200Z') + line('M124 202H146', 2.6)
    + marks('M70 200L58 226M100 222L88 252M140 238L132 264M200 242V266M260 238L268 264M302 222L314 252M332 202L344 226'),

  // Aztec Ruins: one doorway through the next.
  azru: () => ink('M20 274V104L70 98L112 104L160 92L214 96L262 90L320 100L380 96V274Z')
    + line('M44 124H92M112 118H170M232 116H290M308 122H356M56 142H124M272 140H334M44 162H104M296 160H356M60 182H128M272 180H330M44 202H106M294 202H356M58 222H126M274 222H340M44 244H108M292 244H356M186 110H216', 3.4, 'black')
    + [96, 146, 254, 304].map(x => dot(x, 108, 6, 'black') + dot(x, 108, 3)).join('')
    + cut('M142 268V136H258V268Z') + ink('M152 268V146H248V268Z') + cut('M164 268V160H236V268Z') + ink('M172 268V168H228V268Z') + cut('M182 268V182H218V268Z') + ink('M188 268V190H212V268Z') + cut('M194 268V204H206V268Z'),

  // Bandelier: rooms carved in the cliff, with Tyuonyi's ring below.
  band: () => sun(98, 110, 24)
    + ink('M0 178L52 160L84 164L110 128L128 120L142 92L168 84L188 92L214 72L246 78L262 94L290 90L320 116L400 120V274H0Z')
    + marks('M146 106L140 150M184 104V136M218 90L214 128M256 104L262 140M292 106L288 146M320 130L324 168')
    + [[158, 158, 11], [204, 148, 12], [248, 166, 11], [122, 180, 9], [292, 164, 11], [324, 186, 9], [180, 186, 8], [274, 192, 8]].map(([x, y, r]) => cut(arched(x - r, y + r, r * 2, r * 2.4))).join('')
    + line('M196 222L200 164M214 222L212 164M197 212H213M198 200H213M198 188H212M199 176H212', 3.6, 'black')
    + ground(222) + ['M112 248A88 17 0 1 0 288 248A88 17 0 1 0 112 248Z', 'M144 248A56 9 0 1 0 256 248A56 9 0 1 0 144 248Z'].map(d => line(d, 3.6, 'black')).join('')
    + line('M120 239L148 245M136 257L156 252M168 232L176 239M232 232L224 239M280 239L252 245M264 257L244 252M200 230V238', 3.2, 'black') + tree(70, 268, 0.6) + tree(334, 268, 0.6),

  // Belmont-Paul: the brick house on Capitol Hill, under its mansard roof.
  bepa: () => tree(66, 264, 0.95) + tree(336, 264, 0.95) + lifted('M114 86V66H132V86ZM268 86V66H286V86Z', 3)
    + ink('M100 126L112 84H288L300 126Z') + [136, 188, 240].map(x => lifted(`M${x - 4} 122V104L${x + 12} 92L${x + 28} 104V122Z`, 3) + win(x + 5, 104, 14, 17)).join('')
    + lifted('M104 262V132H296V262Z', 5) + marks('M108 140H292M108 196H292') + wins([122, 156, 232, 266], 152, 15, 32) + win(192, 152, 16, 32)
    + wins([122, 156, 232, 266], 210, 15, 34) + cut(arched(182, 258, 36, 54)) + ink(arched(188, 258, 24, 44)) + line('M200 218V256M182 230H218', 3, 'black')
    + lifted('M172 266V258H228V266Z', 3) + ground(264),

  // Birmingham Civil Rights: 16th Street Baptist Church, and doves over it.
  bicr: () => [[160, 86, 0.9], [240, 86, 0.9], [200, 70, 0.8], [200, 104, 0.8]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">${ink('M-18 2C-12 -4 -6 -4 0 -2C2 -12 10 -18 18 -18C16 -8 12 -2 8 2C4 8 -4 9 -10 6L-20 10Z')}</g>`).join('')
    + lifted('M136 262V156L200 122L264 156V262Z', 4) + lifted('M88 262V132H136V262ZM264 262V132H312V262Z', 5) + lifted('M84 132V122H140V132ZM260 132V122H316V132Z', 3)
    + lifted('M92 120C94 104 104 98 112 92C120 98 130 104 132 120ZM268 120C270 104 280 98 288 92C296 98 306 104 308 120Z', 3)
    + cut(arched(102, 172, 20, 32) + arched(278, 172, 20, 32)) + line('M112 144V170M288 144V170', 2.6) + wins([104, 280], 188, 16, 26) + wins([104, 280], 226, 16, 24)
    + dot(200, 164, 17, 'black') + dot(200, 164, 12) + line('M200 152V176M188 164H212', 2.6, 'black')
    + cut([146, 186, 226].map(x => arched(x, 244, 28, 50)).join('')) + ink([151, 191, 231].map(x => arched(x, 244, 18, 38)).join('')) + marks('M144 190H256')
    + lifted('M130 268V258H270V268ZM138 256V247H262V256Z', 2.5) + tree(60, 266, 0.7) + tree(340, 266, 0.7),

  // Booker T. Washington: the log cabin and its rail fence.
  bowa: () => sun(292, 120, 26) + tree(82, 236, 1.3) + ink('M0 230C80 218 160 224 220 222C290 220 340 226 400 230V274H0Z')
    + lifted('M262 232V120H288V232Z', 4) + marks('M268 134H280M272 150H284M268 166H278M272 182H284')
    + lifted('M136 232V168H264V232Z', 5) + marks('M140 180H260M140 192H260M140 204H260M140 216H260') + lifted('M122 170L146 120H254L278 170Z', 5) + marks('M152 134H250M144 148H258M136 160H266')
    + holes([186, 186, 26, 46]) + ink(box(191, 190, 16, 42)) + holes([228, 190, 18, 18]) + line('M237 190V208M228 199H246', 2.4)
    + ground(244) + line('M44 264L104 248M52 248L112 264M104 264L164 248M112 248L172 264M236 264L296 248M244 248L304 264M296 264L356 248M304 248L364 264', 5, 'black'),

  // Cabrillo: the Old Point Loma Lighthouse.
  cabr: () => sun(94, 146, 24) + gull(120, 104, 0.8) + gull(292, 124, 0.8)
    + ink('M0 206H150V230H0ZM260 206H400V230H260Z') + marks('M56 216H98M300 216H346')
    + ink('M0 240C60 226 120 222 200 220C280 222 340 228 400 240V274H0Z')
    + lifted('M182 150V104H222V150Z', 4) + lifted('M174 104V95H230V104Z', 3) + line('M178 94V84H226V94M194 94V84M210 94V84', 3)
    + ink('M188 94V68H216V94Z') + cut('M193 90V72H200V90ZM204 90V72H211V90Z') + lifted('M184 68C188 56 196 52 202 48C208 52 216 56 220 68Z', 3) + dot(202, 46, 3.4)
    + lifted('M128 236V178H276V236Z', 5) + ink('M116 182L144 132H260L288 182Z') + marks('M150 146H254M142 160H262')
    + lifted('M134 132V116H150V132ZM254 132V116H270V132Z', 3) + wins([144, 242], 192, 18, 26) + holes([192, 192, 20, 44]) + ink(box(196, 196, 12, 40))
    + ground(238) + line('M62 262V244M84 262V244M106 262V244M56 250H112M294 262V244M316 262V244M338 262V244M288 250H344', 4, 'black') + sage(150, 270, 0.6) + sage(256, 270, 0.6),

  // Castle Clinton: the round sandstone fort at the Battery.
  cacl: () => ink('M54 200V140H76V120H98V200ZM106 200V92H118V76H130V92H142V200ZM258 200V106H282V200ZM290 200V84L304 66L318 84V200ZM324 200V132H350V200Z')
    + marks('M64 154V192M86 134V192M118 104V170M130 104V170M270 118V180M300 98V180M308 98V180M336 146V192') + flag(200, 74, 60, 50)
    + lifted('M36 256V174C90 162 140 158 200 158C260 158 310 162 364 174V256Z', 6) + marks('M44 184C100 172 150 168 200 168C250 168 300 172 356 184')
    + marks('M56 200H88M100 194H140M262 194H300M312 200H344M64 220H110M126 214H148M254 214H276M292 220H336M56 240H96M112 238H146M256 238H290M306 240H344')
    + lifted('M158 256V146H242V256Z', 5) + lifted('M150 150V138H250V150Z', 3) + marks('M172 160V250M228 160V250') + cut(arched(180, 256, 40, 72)) + ink(arched(187, 256, 26, 58)) + line('M200 200V256M187 226H213', 3, 'black')
    + cut(box(68, 206, 14, 7) + box(318, 206, 14, 7)) + ground(256),

  // Cape Krusenstern: ridge after ridge of old beach, and a whale off shore.
  cakr: () => sun(286, 118, 26) + gull(104, 134, 0.8) + gull(140, 112, 0.7) + ink('M0 170L70 150L120 158L170 146L230 158L290 162H400V172H0Z')
    + ink('M0 180H400V274H0Z') + line('M214 196H258M232 214H274M330 214H352', 3.8, 'black')
    + cut('M0 186C70 182 150 192 196 214C238 234 250 254 252 274H0Z')
    + line('M36 196C96 194 152 204 190 224C220 240 232 256 236 274M36 210C88 208 138 218 172 236C196 248 206 260 210 274M36 226C82 224 122 232 150 248C168 258 178 266 182 276M36 242C74 240 104 246 126 260L142 274M36 258C64 256 84 260 104 272', 7)
    + cut('M304 234C304 220 302 212 296 206C284 206 274 200 270 188C284 186 298 190 308 202C318 190 332 186 346 188C342 200 332 206 320 206C314 212 312 220 312 234Z') + marks('M284 238C296 234 320 234 334 238'),

  // Castle Mountains: the Castle Peaks over Joshua trees.
  camo: () => sun(96, 122, 24) + cloud(284, 108, 40)
    + ink('M0 218L60 198L110 190L136 158L150 152L158 118L168 108L176 126L182 146L194 138L204 92L214 82L224 96L230 134L244 142L254 116L264 112L272 132L280 164L312 186L360 200L400 212V274H0Z')
    + marks('M168 122L164 160L152 184M212 98L208 146L198 182M222 112L226 164L238 186M262 126L262 166L272 190M186 160L178 192M100 206H134M280 202H330')
    + ground(226) + marks('M150 246H226M180 260H250')
    + [[92, 268, 0.86], [318, 270, 0.72]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">${[17, 9].map((w, i) => line('M0 0V-46M0 -40C0 -58 -26 -58 -28 -78M0 -44C2 -62 24 -62 28 -84M0 -46C0 -66 -2 -80 0 -98', w, i ? 'white' : 'black')).join('')}${dot(-28, -84, 20, 'black') + dot(28, -90, 20, 'black') + dot(0, -106, 22, 'black') + tuft(-28, -84, 18) + tuft(28, -90, 18) + tuft(0, -106, 21)}</g>`).join('')
    + sage(200, 272, 0.7) + sage(256, 272, 0.55),

  // Camp Nelson: rows of army tents under the flag.
  cane: () => flag(200, 66, 120, 62) + tree(64, 206, 0.8) + tree(100, 204, 0.6) + tree(300, 204, 0.6) + tree(336, 206, 0.8) + ink('M0 200H400V274H0Z')
    + [[84, 220, 0.62], [142, 220, 0.62], [258, 220, 0.62], [316, 220, 0.62], [110, 262, 1], [200, 262, 1], [290, 262, 1]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">`
      + lifted('M-38 0L-30 -14L0 -56L30 -14L38 0Z', 5) + cut('M-9 0L0 -42L9 0Z') + line('M0 -56V-64M-24 -4L-6 -40M24 -4L6 -40', 3, 'black') + line('M0 -56V-65', 4) + '</g>').join(''),

  // Castillo de San Marcos: a bastion and its sentry tower on the bay.
  casa: () => sun(318, 108, 24) + gull(276, 82, 0.8) + flag(196, 62, 84, 58) + cabbagePalm(326, 214, 62, 26) + cabbagePalm(298, 216, 44, 22)
    + ink('M0 206H400V230H0Z')
    + lifted('M150 240V146H164V136H180V146H196V136H212V146H228V136H244V146H262L270 240Z', 4) + marks('M154 158H260')
    + lifted('M40 244V142H58V132H74V142H90V132H106V142H128L158 244Z', 6) + marks('M44 156H130')
    + lifted('M114 150V118H140V150L127 162Z', 4) + lifted('M110 118C112 104 120 100 127 94C134 100 142 104 144 118Z', 4) + holes([124, 126, 7, 12]) + dot(127, 92, 3.6)
    + marks('M54 174H84M100 180H124M58 198H98M112 206H136M54 222H88M102 230H142M172 178H206M222 176H250M176 200H196M238 198H258')
    + cut(arched(200, 240, 30, 44)) + ink(arched(206, 240, 18, 32)) + cut('M0 240H400V274H0Z')
    + sea(246) + lifted('M190 238H360V246H190Z', 3) + line('M212 246V262M246 246V262M280 246V262M314 246V262', 9, 'black') + line('M212 246V262M246 246V262M280 246V262M314 246V262', 5),

  // César E. Chávez: grapevines running to the Tehachapi foothills.
  cech: () => sun(200, 122, 32) + ink('M0 190L56 166L96 176L140 150L184 172L232 154L276 172L326 156L400 186V210H0Z') + marks('M140 160L126 184M232 164L246 186M326 166L312 186')
    + ink('M0 206H400V274H0Z') + line('M196 210L96 274M200 210L160 274M204 210L240 274M208 210L304 274M192 210L36 262M212 210L364 262', 5, 'black')
    + lifted('M92 172C112 166 124 172 128 184C140 180 150 186 150 196C142 208 132 206 128 202C120 214 106 212 100 202C88 206 78 198 80 188C80 182 86 178 92 178Z', 4) + line('M114 202V182M114 190L98 186M114 190L132 192', 3, 'black')
    + lifted('M272 172C252 166 240 172 236 184C224 180 214 186 214 196C222 208 232 206 236 202C244 214 258 212 264 202C276 206 286 198 284 188C284 182 278 178 272 178Z', 4) + line('M250 202V182M250 190L266 186M250 190L232 192', 3, 'black')
    + [114, 250].map(cx => [[-18, 0], [-6, 0], [6, 0], [18, 0], [-12, 11], [0, 11], [12, 11], [-6, 22], [6, 22], [0, 33]].map(([dx, dy]) => dot(cx + dx, 220 + dy, 9.5, 'black')).join('') + [[-18, 0], [-6, 0], [6, 0], [18, 0], [-12, 11], [0, 11], [12, 11], [-6, 22], [6, 22], [0, 33]].map(([dx, dy]) => dot(cx + dx, 220 + dy, 6)).join('')).join(''),

  // Charles Young Buffalo Soldiers: Youngsholm, his house in Wilberforce.
  chyo: () => flag(322, 104, 156, 50) + tree(66, 264, 1) + lifted('M126 100V78H142V100ZM238 100V78H254V100Z', 3)
    + ink('M96 132L124 92H256L284 132Z') + marks('M126 106H254M116 118H264') + lifted('M106 260V136H274V260Z', 5) + marks('M112 194H268')
    + wins([120, 148, 218, 246], 150, 15, 30) + win(182, 150, 16, 30) + wins([120, 246], 208, 15, 32)
    + lifted('M146 192L190 168L234 192V200H146Z', 4) + cut(box(152, 202, 76, 58)) + line('M156 202V260M174 202V260M206 202V260M224 202V260', 6) + ink(box(183, 212, 14, 48))
    + lifted('M142 268V258H238V268Z', 3) + ground(262),

  // Carlisle: old trees around the empty parade ground.
  cibs: () => dot(200, 184, 38) + [186, 198].map(y => line(`M156 ${y}H244`, 4, 'black')).join('')
    + ink('M0 206C100 198 300 198 400 206V274H0Z') + lifted('M150 204V186H250V204Z', 4) + lifted('M142 188L158 174H242L258 188Z', 3) + wins([160, 180, 206, 226], 190, 9, 12)
    + tree(122, 214, 0.7) + tree(278, 214, 0.7) + tree(86, 230, 1.15) + tree(314, 230, 1.15)
    + marks('M130 226H176M220 230H276M96 246H150M190 250H250M282 246H330M140 262H190M230 264H286'),

  // Craters of the Moon: spatter cones and broken lava by moonlight.
  crmo: () => dot(268, 106, 30) + dot(254, 98, 26, 'black') + star(116, 116, 6) + star(152, 84, 5) + star(196, 104, 5) + star(320, 146, 5) + star(92, 152, 4.5) + star(214, 70, 4)
    + ink('M0 216C60 206 96 184 134 164C150 156 166 158 180 166C214 186 260 200 300 192C330 186 366 200 400 210V274H0Z') + marks('M136 178C120 190 106 200 90 206M166 176C178 188 196 198 214 204')
    + lifted('M196 238L226 196L234 192L242 198L250 192L260 198L294 238Z', 5) + marks('M228 204C238 210 250 210 260 204M222 218L212 234M238 220L236 236M266 214L278 232')
    + lifted('M0 274V242L40 232L62 240L90 226L118 240L140 230L170 244L200 230L236 242L262 232L292 244L322 230L350 242L400 234V274Z', 6)
    + marks('M58 252C68 246 78 246 86 254M70 262C78 256 86 258 92 264M116 252C128 244 142 246 150 256M130 262C136 258 142 258 146 264M196 246C208 240 222 244 228 254M206 258C212 254 218 256 220 262M264 250C276 242 290 246 296 256M278 262C282 258 288 258 290 264M324 246C334 242 344 246 348 254'),

  // Dinosaur: a long-necked sauropod, and the bones inside it.
  dino: () => sun(104, 116, 24) + ink('M0 206L60 196L120 200L250 196L300 176L400 184V220H0Z')
    + lifted('M44 232C84 226 108 212 130 196C152 176 184 166 214 170C240 172 254 160 262 138C268 118 276 98 292 90C306 84 324 88 330 98C332 104 326 108 318 108C304 106 296 112 292 126C286 154 278 180 262 196L258 214L262 254H244L240 222C222 228 198 228 178 222L176 254H158L156 216C140 214 126 220 108 228C88 236 64 238 44 232Z', 6)
    + dot(308, 96, 2.8, 'black') + line('M62 231C100 228 124 212 146 196C168 180 196 176 220 182C250 184 266 164 274 138C278 122 284 108 294 102', 3.4, 'black')
    + line('M172 188C168 200 172 210 178 216M186 184C182 198 186 210 192 218M200 182C198 196 202 210 208 218M214 184C214 198 218 208 224 214M168 224V246M250 214L253 246', 3.6, 'black')
    + line('M106 212L112 222M122 202L130 212M258 172L268 180M266 150L278 156M273 128L284 132', 3, 'black') + ground(252) + sage(78, 272, 0.6) + sage(320, 272, 0.7) + marks('M200 264H270'),

  // Effigy Mounds: the marching bears, seen from above.
  efmo: () => sun(200, 98, 26) + ink('M0 150C60 136 120 146 200 138C280 146 340 136 400 150V274H0Z') + cut('M0 158C80 148 140 160 200 152C260 160 320 148 400 158V166C320 156 260 168 200 160C140 168 80 156 0 166Z')
    // Two bears and a bird, low in the grass.
    + [[102, 212, 0.76], [300, 212, 0.76]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">${cut('M-58 -4C-56 -26 -34 -32 -14 -28C0 -26 10 -34 24 -34L28 -42L35 -34C46 -32 52 -24 62 -18C64 -10 56 -6 46 -8C38 -6 34 0 32 8L36 28H16L10 8C-4 12 -18 12 -28 8L-26 28H-46L-48 10C-54 8 -58 2 -58 -4Z') + ink('M-50 -5C-48 -20 -32 -25 -14 -21C0 -19 12 -27 26 -27C38 -26 44 -20 52 -16C48 -13 42 -14 38 -14C30 -10 26 -2 25 8L27 21H21L15 1C-2 6 -20 6 -36 1L-33 21H-40L-42 4C-47 2 -50 0 -50 -5Z')}</g>`).join('')
    + `<g transform="translate(200 220) scale(0.8) translate(-200 -220)">${cut('M200 190L206 202C222 198 238 206 252 224C238 220 224 222 212 226L220 250H180L188 226C176 222 162 220 148 224C162 206 178 198 194 202Z') + ink('M200 199L204 208C216 206 226 209 236 215C224 214 214 217 205 220L211 244H189L195 220C186 217 176 214 164 215C174 209 184 206 196 208Z')}</g>`
    + [[60, 22], [92, 18], [126, 20], [274, 20], [308, 18], [340, 22]].map(([x, h]) => grass(x, 274, h)).join(''),

  // El Malpais: La Ventana arch, above the lava.
  elma: () => sun(170, 138, 26) + cloud(96, 108, 40)
    + ink('M400 88L320 84L290 92L262 88C220 88 172 92 140 116C112 140 100 180 94 230H128C130 190 142 160 170 146C200 134 228 142 238 164C246 186 244 208 246 230H400Z')
    + marks('M300 104L294 160L298 214M326 100V210M344 120V220M274 104C270 130 264 150 268 212M250 104C210 104 172 112 150 132C130 154 120 186 114 222M250 122C260 130 256 160 258 210')
    + ink('M0 206L60 200L94 206V232H0Z') + pine(66, 226, 44) + pine(166, 230, 34) + pine(206, 232, 42)
    + lifted('M0 274V240L48 230L78 240L110 228L146 240L180 230L220 242L258 230L296 240L330 230L400 238V274Z', 6)
    + marks('M58 252L78 244L96 254M124 246L146 256L168 246M196 256L220 248L244 258M274 246L296 256L322 246M110 264H146M256 266H290'),

  // Florissant Fossil Beds: the Big Stump, a redwood turned to stone.
  flfo: () => sun(286, 112, 24) + pine(76, 222, 100) + pine(112, 218, 76) + pine(324, 222, 92) + pine(292, 218, 62) + ink('M0 218C80 208 320 208 400 218V274H0Z')
    + lifted('M118 250C132 238 138 216 140 188L138 158L150 146L160 152L172 138L190 144L204 134L222 142L236 138L248 150L260 146L264 162L260 188C262 216 270 238 284 250Z', 7)
    + marks('M156 162L154 204L142 240M172 152L174 210L164 244M190 156L188 220M206 148L208 200L204 246M224 154L220 214L230 244M242 162L244 208L256 240M182 230L180 246M160 180H166M212 176H218M232 192H238')
    + ground(248) + line('M44 262H112M56 254V272M96 254V272M288 262H356M302 254V272M342 254V272', 3.8, 'black') + grass(140, 272, 18) + grass(262, 272, 18),

  // Fort Frederica: the tabby magazine on the river, by a live oak.
  fofr: () => sun(290, 104, 26) + gull(328, 142, 0.7) + ink('M0 204H400V212H0Z') + line('M230 222H280M300 222H350', 4) + ink('M0 232C70 220 150 224 210 230C270 236 340 232 400 238V274H0Z')
    + lifted('M182 244V136H192V126H204V136H216V126H228V136H240V126H252V136H262V244Z', 6) + marks('M190 148H254M198 164H212M232 168H248M194 206H204M242 210H254M198 226H208') + cut(arched(210, 244, 26, 50)) + holes([216, 168, 10, 14])
    + lifted('M262 244V206L282 200L300 210V244Z', 4) + marks('M272 220H290')
    + lifted('M88 252C96 220 94 196 82 178L94 172L104 186L118 168L128 176C116 194 112 222 120 252Z', 4)
    + lifted('M46 160C36 136 54 114 74 114C82 92 118 88 130 106C152 100 172 118 164 138C176 152 162 172 144 168C130 180 108 176 100 170C80 184 52 180 46 160Z', 4)
    + line('M62 170V198M76 176V206M134 174V204M150 168V194M112 176V190', 4.5) + ground(248),

  // Fort McHenry: the great flag over the star fort.
  fomc: () => line('M150 60V232', 14, 'black') + line('M150 62V232', 6) + dot(150, 58, 6)
    + lifted('M154 68C194 52 236 86 326 66V160C236 180 194 146 154 162Z', 5) + cut('M160 74C180 66 200 70 222 76V122C200 116 180 112 160 118Z') + [[172, 84], [190, 82], [208, 86], [180, 96], [198, 98], [172, 108], [190, 110], [208, 112]].map(([x, y]) => star(x, y, 5)).join('')
    + line('M228 88C260 94 290 88 324 80M228 106C260 112 290 106 324 98M228 124C260 130 290 124 324 116M158 132C198 120 240 154 324 136M158 146C198 134 240 168 324 150', 5, 'black')
    + lifted('M96 226V196H136V226ZM168 226V200H214V226ZM232 226V196H286V226Z', 3) + lifted('M90 198L100 184H132L142 198ZM226 198L238 184H280L292 198Z', 3) + wins([102, 118, 244, 262], 202, 9, 14)
    + lifted('M30 262L84 224L118 238L200 218L282 238L316 224L370 262Z', 5) + marks('M52 256L88 234L120 248L200 228L280 248L312 234L348 256') + star(72, 100, 7) + star(106, 134, 5) + star(66, 150, 5) + ground(260),

  // Fort Monroe: the Old Point Comfort Light, and the fort across its moat.
  fomr: () => sun(302, 106, 26) + gull(116, 100, 0.9) + gull(84, 132, 0.7) + gull(254, 82, 0.7) + tree(286, 190, 0.7) + tree(324, 190, 0.8)
    + ink('M236 238V188H254V180H276V188H298V180H320V188H400V238Z') + marks('M244 200H356M256 214H284M304 212H338M268 228H300M320 228H350')
    + lifted('M96 238V194H148V238Z', 4) + lifted('M88 198L104 172H140L156 198Z', 4) + wins([104, 126], 206, 13, 18)
    + lifted('M158 242L170 118H214L226 242Z', 6) + lifted('M162 118V108H222V118Z', 3) + line('M166 106V94H218V106M184 106V94M200 106V94', 3)
    + ink('M176 106V76H208V106Z') + cut('M181 102V80H189V102ZM195 102V80H203V102Z') + lifted('M171 76C176 64 186 60 192 54C198 60 208 64 213 76Z', 3) + dot(192, 52, 3.6)
    + holes([187, 134, 10, 16], [187, 170, 10, 16]) + cut(arched(182, 242, 20, 32)) + cut('M0 242H400V274H0Z') + sea(246),

  // Fort Pulaski: casemate after casemate of brick arches.
  fopu: () => ink('M20 40H380V274H20Z')
    + line('M52 66H92M106 66H146M254 66H294M308 66H348M52 86H72M328 86H348M52 106H66M334 106H348M50 128H58M342 128H350M50 152H56M344 152H350M50 178H56M344 178H350M50 204H56M344 204H350M50 230H56M344 230H350M166 60H234', 3.4, 'black')
    + [[134, 188, 1], [122, 166, 0], [98, 138, 1], [88, 120, 0], [66, 92, 1], [58, 78, 0], [38, 52, 1]].map(([r, h, open]) => { const y = 270 - (134 - r) * 0.26, d = `M${200 - r} ${f1(y)}V${f1(y - h + r * 0.5)}C${200 - r} ${f1(y - h - r * 0.32)} ${200 + r} ${f1(y - h - r * 0.32)} ${200 + r} ${f1(y - h + r * 0.5)}V${f1(y)}Z`; return open ? cut(d) : ink(d); }).join('')
    + ink('M66 272L166 244H234L334 272Z') + line('M116 272L178 246M160 272L192 246M200 272V246M240 272L208 246M284 272L222 246', 3, 'black'),

  // Fort Stanwix: the log walls and blockhouse.
  fost: () => sun(146, 140, 22) + flag(66, 72, 130, 60)
    + ink('M0 214H400V274H0Z') + lifted('M196 210V152H308V210Z', 5) + lifted('M184 154V108H320V154Z', 5) + lifted('M174 112L200 74H304L330 112Z', 5) + marks('M204 88H300M194 100H310M190 124H314M190 138H314M200 168H304M200 182H304M200 196H304')
    + holes([208, 126, 14, 9], [244, 126, 16, 9], [282, 126, 14, 9], [240, 170, 24, 40]) + ink(box(245, 175, 14, 35))
    + lifted(Array.from({ length: 21 }, (_, i) => { const x = 32 + i * 16; return `M${x} 254V200L${x + 8} 188L${x + 16} 200V254Z`; }).join(''), 2) + line(Array.from({ length: 20 }, (_, i) => `M${48 + i * 16} 202V254`).join(''), 3, 'black') + line('M36 222H364', 3.4, 'black')
    + ground(254),

  // Fort Union: adobe walls and lone chimneys by the Santa Fe Trail.
  foun: () => sun(296, 104, 28) + cloud(70, 96, 70) + cloud(168, 78, 52) + ink('M0 206L80 194L150 202L260 192L400 204V274H0Z')
    + [[84, 126], [152, 146], [226, 118], [296, 140]].map(([x, t]) => lifted(`M${x - 11} 232V${t + 40}L${x - 7} ${t + 34}V${t}H${x + 8}V${t + 34}L${x + 12} ${t + 40}V232Z`, 5) + marks(`M${x - 3} ${t + 12}H${x + 4}M${x - 3} ${t + 26}H${x + 4}`) + cut(arched(x - 6, 232, 13, 20))).join('')
    + lifted('M44 234V196L56 188L66 202V234ZM98 234V204L112 192L126 198L134 212V234ZM170 234V198L184 186L196 196L206 190V234ZM246 234V206L258 196L276 202V234ZM314 234V192L328 184L342 200L356 196V234Z', 4) + holes([110, 210, 10, 14], [182, 206, 11, 16], [328, 208, 10, 14])
    + ground(234) + line('M180 276C186 260 214 250 270 242M212 276C216 264 244 254 300 244', 5, 'black') + grass(76, 270, 24) + grass(112, 272, 20) + grass(320, 272, 24),

  // Frances Perkins: the brick house above the Damariscotta.
  frpe: () => tree(70, 238, 1.2) + cloud(236, 92, 56) + ink('M0 232C80 220 320 220 400 232V274H0Z')
    + lifted('M160 94V72H176V94ZM246 152V130H260V152Z', 3) + lifted('M206 236V176H296V236Z', 4) + ink('M198 178L212 150H290L304 178Z') + wins([222, 270], 190, 14, 20) + holes([246, 190, 14, 46]) + ink(box(250, 194, 6, 42))
    + lifted('M296 236V190H352V236Z', 4) + lifted('M290 192L302 170H348L358 192Z', 3) + wins([308, 330], 202, 11, 14)
    + lifted('M112 240V134L160 92L208 134V240Z', 5) + line('M104 140L160 90L216 140', 6) + wins([126, 180], 152, 14, 24) + win(153, 152, 14, 24) + win(154, 116, 12, 16) + wins([126, 180, 153], 198, 14, 26)
    + ground(244) + [66, 96, 126, 158, 190, 222, 254, 286, 318, 344].map((x, i) => grass(x, 274, 26 + (i % 3) * 6)).join(''),

  // Freedom Riders: the bus.
  frri: () => cloud(110, 100, 60) + cloud(230, 84, 60) + gull(200, 122, 0.8) + ink('M0 232H400V274H0Z') + line('M56 258H108M146 258H198M236 258H288M326 258H356', 5, 'black')
    + lifted('M50 236V166C50 148 60 138 80 138H118L128 128H310C336 128 344 142 348 168L354 206V236Z', 7)
    + cut('M66 178V160C66 154 70 150 78 150H104V178ZM112 178V150H144V178ZM152 178V146H186V178ZM194 178V146H228V178ZM236 178V146H270V178ZM310 184V144H322C332 144 334 152 336 162L340 184Z') + cut('M280 230V146H302V230Z') + ink(box(285, 151, 12, 74)) + line('M285 190H297', 3, 'black')
    + marks('M58 190H270M58 200H270M58 210H96M150 210H246M312 196H344') + dot(342, 212, 5, 'black') + [122, 268].map(x => dot(x, 236, 25, 'black') + dot(x, 236, 19) + dot(x, 236, 9, 'black') + dot(x, 236, 4)).join(''),

  // George Washington Birthplace: the granite shaft at the end of its avenue.
  gewa: () => sun(276, 128, 24) + gull(132, 118, 0.8) + ink('M0 214C100 204 300 204 400 214V274H0Z')
    + lifted('M184 224L191 84L200 62L209 84L216 224Z', 6) + marks('M194 90H206') + lifted('M170 232V222H230V232Z', 3) + lifted('M156 242V232H244V242Z', 3)
    + cut('M190 246H210L252 274H148Z') + line('M200 252V270', 3.4)
    + [[132, 226, 60], [268, 226, 60], [104, 244, 92], [296, 244, 92], [66, 264, 128], [334, 264, 128]].map(([x, y, h]) => lifted(`M${x} ${y - h}C${x + h * 0.22} ${y - h * 0.62} ${x + h * 0.27} ${y - h * 0.3} ${x + h * 0.2} ${y - 8}H${x - h * 0.2}C${x - h * 0.27} ${y - h * 0.3} ${x - h * 0.22} ${y - h * 0.62} ${x} ${y - h}Z`, 4) + ink(box(x - 3, y - 9, 6, 10)) + line(`M${x} ${f1(y - h * 0.72)}L${f1(x - h * 0.09)} ${f1(y - h * 0.5)}M${f1(x + h * 0.04)} ${f1(y - h * 0.5)}L${f1(x + h * 0.12)} ${f1(y - h * 0.26)}M${f1(x - h * 0.03)} ${f1(y - h * 0.36)}L${f1(x - h * 0.12)} ${f1(y - h * 0.18)}`, 3, 'black')).join(''),

  // Governors Island: Castle Williams in the harbor.
  gois: () => sun(96, 128, 22) + gull(150, 98, 0.8) + gull(122, 158, 0.7) + ink('M288 200V120H300V96L308 74L316 96V120H330V200ZM336 200V138H354V200ZM262 200V146H280V200Z') + marks('M308 110V190M345 152V192M271 158V192')
    + lifted('M78 246V152C100 138 150 130 200 130C250 130 300 138 322 152V246Z', 6) + line('M84 162C110 148 154 142 200 142C246 142 290 148 316 162', 4, 'black') + line('M84 198C120 190 280 190 316 198', 3.4, 'black')
    + cut([92, 118, 146, 176, 206, 236, 264, 290].map((x, i) => { const w = [12, 15, 17, 18, 18, 17, 15, 12][i], up = [0, 4, 7, 8, 8, 7, 4, 0][i]; return arched(x, 188 - up, w, 20) + arched(x, 230 - up, w, 24); }).join(''))
    + flag(200, 72, 58, 46) + cut('M0 246H400V274H0Z') + ink('M62 256C68 246 84 244 100 244H300C316 244 332 246 338 256Z') + sea(252),

  // Grand Portage: the Great Hall, and a voyageurs' canoe on Lake Superior.
  grpo: () => sun(200, 90, 24) + ink('M0 196C60 168 120 150 180 152C240 154 320 172 400 196V214H0Z') + pine(66, 204, 60) + pine(92, 200, 44) + pine(334, 204, 60) + pine(308, 200, 44)
    + lifted('M132 208V166H268V208Z', 5) + ink('M118 170L142 130H258L282 170Z') + marks('M146 144H254M138 156H262') + lifted('M150 130V114H164V130ZM236 130V114H250V130Z', 3) + wins([144, 168, 222, 246], 178, 12, 16) + holes([192, 176, 18, 32])
    + lifted(Array.from({ length: 30 }, (_, i) => { const x = 50 + i * 10; return i > 13 && i < 17 ? '' : `M${x} 222V204L${x + 5} 197L${x + 10} 204V222Z`; }).join(''), 1.5) + line(Array.from({ length: 31 }, (_, i) => `M${50 + i * 10} 205V222`).join(''), 2.2, 'black')
    + ink('M0 222H400V274H0Z') + line('M56 234H96M306 234H350M50 262H92M316 260H348', 3.8, 'black')
    + lifted('M96 236C104 244 116 246 130 246H270C284 246 296 244 304 236C308 250 296 264 276 266H124C104 264 92 250 96 236Z', 5) + marks('M120 254H280')
    + [140, 176, 212, 248].map(x => dot(x, 222, 9, 'black') + dot(x, 222, 6) + lifted(`M${x - 8} 244C${x - 8} 232 ${x - 4} 229 ${x} 229C${x + 4} 229 ${x + 8} 232 ${x + 8} 244Z`, 2.5) + line(`M${x + 8} 232L${x + 18} 262`, 3.4)).join(''),

  // George Washington Carver: the plants he tended, and the cabin where he was born.
  gwca: () => sun(276, 122, 24) + tree(74, 214, 1) + tree(328, 214, 1) + ink('M0 212C100 202 300 202 400 212V274H0Z')
    + lifted('M262 212V180H318V212Z', 3) + lifted('M254 182L268 158H312L326 182Z', 3) + marks('M266 192H314M266 202H314') + holes([284, 188, 13, 24])
    + line('M170 274V132M170 236C146 236 132 222 128 204M170 220C194 220 208 206 212 188M170 192C150 192 140 180 136 166M170 178C190 178 200 166 204 152', 12, 'black') + line('M170 274V132M170 236C146 236 132 222 128 204M170 220C194 220 208 206 212 188M170 192C150 192 140 180 136 166M170 178C190 178 200 166 204 152', 5)
    + ['M130 214C108 214 96 200 96 182C116 182 132 192 130 214Z', 'M210 198C232 198 244 184 244 166C224 166 208 176 210 198Z', 'M138 176C118 176 108 162 108 146C126 146 140 156 138 176Z', 'M202 162C222 162 232 148 232 132C214 132 200 142 202 162Z', 'M168 242C146 250 128 244 118 230', 'M172 228C194 238 214 234 226 220'].slice(0, 4).map(d => lifted(d, 4)).join('') + line('M126 208L106 190M214 192L234 174M134 170L116 154M206 156L224 140', 2.8, 'black')
    + Array.from({ length: 8 }, (_, i) => `<ellipse cx="170" cy="112" rx="7" ry="15" transform="rotate(${i * 45} 170 128)" fill="white" stroke="black" stroke-width="5" paint-order="stroke"/>`).join('') + dot(170, 128, 10, 'black') + dot(170, 128, 6.5) + ground(252) + grass(96, 272, 22) + grass(248, 272, 24) + grass(300, 272, 20) + line('M170 276V246', 13, 'black') + line('M170 276V246', 5),

  // Hagerman Fossil Beds: the Hagerman horse on the Snake River bluffs.
  hafo: () => sun(102, 122, 26) + cloud(120, 88, 44) + ink('M400 158L320 154L296 168L274 200L200 210L0 214V232H400Z') + marks('M312 172H350M300 186H346M288 202H348')
    + cut('M0 222H400V228H0Z') + ink('M0 228H400V274H0Z')
    + lifted('M112 172C120 156 144 154 168 158C192 160 208 154 218 140L236 112L242 98L250 108L270 122L284 140C286 148 278 154 270 150L254 144C250 158 246 172 238 186L236 206L242 254H230L222 214L214 200C198 206 178 206 164 202L156 218L160 254H148L142 220L138 196C132 200 128 208 128 220L122 246L114 236C116 216 108 192 112 172Z', 6)
    + dot(256, 124, 3, 'black') + line('M234 120L212 154', 4, 'black') + line('M224 126L230 134M216 138L224 146M168 164C164 178 166 190 172 198M182 166C178 180 180 192 186 200M196 164C194 178 196 190 202 198M150 162C146 174 146 186 150 196M128 168L136 188', 4, 'black')
    + ground(250) + sage(76, 272, 0.6) + sage(320, 272, 0.75) + marks('M180 264H270'),

  // Jewel Cave: a passage lined with calcite crystals.
  jeca: () => ink('M0 30H400V274H0Z') + cut('M66 268C58 200 76 136 118 108C160 84 240 84 282 108C326 136 344 200 334 268Z')
    + [[70, 226, 84, 38], [74, 188, 66, 34], [88, 152, 44, 36], [116, 120, 22, 34], [156, 100, 4, 32], [200, 94, -6, 38], [244, 100, -18, 32], [284, 122, -38, 34], [312, 154, -54, 36], [328, 190, -74, 34], [332, 228, -92, 38], [92, 256, 100, 30], [312, 256, -110, 30]].map(([x, y, a, h]) =>
      `<g transform="translate(${x} ${y}) rotate(${a - 0})">${[[-13, 0.72, 14], [12, 0.8, -12], [0, 1, 0]].map(([dx, k, r]) => `<g transform="translate(${dx} 0) rotate(${r})">${lifted(`M-8 -8V${f1(h * k * 0.5)}L0 ${f1(h * k)}L8 ${f1(h * k * 0.5)}V-8Z`, 2) + line(`M0 -4V${f1(h * k * 0.86)}`, 2.2, 'black')}</g>`).join('')}</g>`).join('')
    + [[160, 196, 11], [236, 186, 9], [200, 154, 8], [196, 226, 7]].map(([x, y, r]) => ink(`M${x} ${y - r * 1.5}L${x + r * 0.35} ${y - r * 0.35}L${x + r * 1.5} ${y}L${x + r * 0.35} ${y + r * 0.35}L${x} ${y + r * 1.5}L${x - r * 0.35} ${y + r * 0.35}L${x - r * 1.5} ${y}L${x - r * 0.35} ${y - r * 0.35}Z`)).join('')
    + ink('M110 274C130 250 160 246 200 248C240 246 270 250 290 274Z'),

  // Katahdin Woods and Waters: the mountain, over the East Branch.
  kaww: () => sun(306, 116, 22) + cloud(76, 128, 44) + ink('M0 202L70 176L112 146L144 118L166 108L184 114L206 100L232 104L254 122L284 148L330 176L400 200V216H0Z')
    + cut('M166 118L152 136L160 142L170 134L178 146L190 126L206 112L214 134L224 126L234 140L246 130L230 112L206 108L186 122Z') + marks('M140 142L118 172M180 154L170 182M222 150L230 180M262 146L282 172')
    + [58, 82, 106, 130, 156, 244, 270, 294, 318, 342].map((x, i) => pine(x, 220, 38 + (i % 3) * 9, 3)).join('') + ink('M0 218H400V274H0Z') + line('M56 232H100M286 230H346M60 262H98M300 262H344M180 230H222', 3.8, 'black')
    + lifted('M112 238C120 248 130 250 142 250H258C270 250 280 248 288 238C292 254 280 266 262 266H138C120 266 108 254 112 238Z', 5) + marks('M134 258H266')
    + [168, 232].map(x => dot(x, 220, 11, 'black') + dot(x, 220, 7) + lifted(`M${x - 11} 250C${x - 11} 234 ${x - 6} 229 ${x} 229C${x + 6} 229 ${x + 11} 234 ${x + 11} 250Z`, 3)).join('') + line('M176 222L194 262M240 222L258 262', 4),

  // Lava Beds: looking out of a lava tube.
  labe: () => ink('M0 30H400V274H0Z') + cut('M92 244C84 180 110 122 200 116C290 122 318 180 308 244Z')
    + sun(238, 156, 22) + ink('M88 214L130 206L156 186L176 180L198 188L222 206L312 214V246H88Z') + sage(140, 236, 0.7) + sage(258, 236, 0.8) + sage(200, 238, 0.5)
    + marks('M78 236C70 170 100 108 200 100C300 108 332 170 322 236M62 214C62 150 100 88 200 80C300 88 340 150 338 214M130 76C160 64 240 64 270 76')
    + lifted('M0 274V246L52 238L88 246L126 236L168 246L210 238L256 246L292 236L340 246L400 238V274Z', 5) + line('M180 276L192 244M224 276L212 244M186 266H220M188 256H217', 4.4, 'black') + marks('M66 258H120M276 258H336'),

  // Little Bighorn: markers in the grass, on a quiet hill.
  libi: () => dot(200, 150, 44) + [142, 156, 170].map((y, i) => line(`M146 ${y}H254`, 3 + i, 'black')).join('') + cloud(92, 122, 50) + cloud(266, 108, 48)
    + ink('M0 214C60 200 110 176 176 168C240 164 300 190 400 210V274H0Z') + marks('M70 214C104 204 134 192 160 188M240 186C272 192 304 202 336 212')
    + [[172, 204, 0.6], [206, 198, 0.6], [240, 206, 0.6], [138, 222, 0.8], [196, 224, 0.85], [262, 226, 0.8], [106, 250, 1.1], [176, 256, 1.15], [244, 258, 1.1], [306, 248, 1.1]].map(([x, y, s]) => cut(arched(x - 7 * s, y, 14 * s, 24 * s))).join('')
    + [[60, 34], [84, 26], [132, 26], [156, 20], [206, 24], [222, 18], [276, 26], [332, 32], [350, 26]].map(([x, h]) => grass(x, 274, h)).join(''),

  // Medgar and Myrlie Evers Home: the ranch house and its carport.
  memy: () => sun(200, 90, 24) + tree(94, 206, 1.35) + tree(300, 206, 1.35) + ink('M0 222H400V274H0Z')
    + lifted('M60 230V172H344V230Z', 5) + lifted('M44 176L64 156H336L360 176V182H44Z', 5) + cut('M70 184H138V230H70Z') + line('M76 184V230M104 184V230M132 184V230', 4.5)
    + wins([156, 180], 192, 20, 20) + holes([212, 188, 18, 42]) + ink(box(216, 192, 10, 38)) + wins([246, 296], 192, 26, 18) + marks('M242 218H336M250 225H286M300 225H336') + sage(170, 236, 0.8) + sage(272, 236, 0.7) + sage(316, 236, 0.6)
    + ground(236) + cut('M82 242H126L186 276H92Z') + marks('M220 256H286M306 250H346'),

  // Mill Springs Battlefield: a lone gun at sundown.
  misp: () => dot(286, 176, 40) + [172, 186, 198].map((y, i) => line(`M240 ${y}H332`, 3 + i, 'black')).join('') + cloud(230, 98, 70) + cloud(76, 84, 60) + gull(196, 122, 0.8)
    + tree(82, 214, 1.4) + tree(130, 212, 1) + ink('M0 208C80 198 160 204 220 208C290 212 340 206 400 212V274H0Z') + marks('M54 226H120M280 224H346M60 246H104')
    + cannon(214, 262, 1.28, 1) + grass(84, 272, 24) + grass(300, 272, 24) + grass(334, 272, 28),

  // Navajo: Betatakin, small under its great alcove.
  nava: () => ink('M0 30H400V274H0Z') + marks('M96 118C92 160 90 190 92 218M78 140V210M304 118C308 160 310 190 308 218M322 140V210M150 66C184 58 216 58 250 66M62 176V226M338 176V226')
    + cut('M112 226C106 150 138 82 206 76C270 82 298 150 290 226Z') + line('M136 196C138 160 150 134 168 118M264 190C262 160 254 138 240 122M184 112C196 106 212 106 222 110', 3.4)
    + ink('M126 226V204H140V194H156V204H170V186H188V196H202V180H220V194H236V186H250V204H264V198H278V226Z') + marks('M140 206V224M170 206V224M202 198V224M236 196V224M264 206V224')
    + holes([129, 210, 6, 8], [146, 200, 6, 8], [176, 194, 7, 9], [208, 188, 7, 9], [224, 202, 7, 9], [242, 194, 6, 8], [188, 210, 8, 16], [252, 212, 7, 14], [156, 212, 7, 14])
    + cut('M0 226H400V232H0Z') + [70, 98, 126, 156, 188, 218, 248, 280, 308, 336].map((x, i) => tree(x, 274, 0.44 + (i % 3) * 0.09)).join(''),

  // Oregon Caves: marble halls hung with dripstone.
  orca: () => ink('M0 20H400V274H0Z') + cut('M62 254V166C70 128 120 104 200 100C280 104 330 128 338 166V254Z')
    + drips(120, [92, 20, 64], [118, 18, 40], [256, 18, 44], [286, 22, 66], [312, 18, 50]) + drips(100, [150, 20, 66], [178, 16, 44], [206, 22, 74], [232, 14, 40])
    + risers(250, [92, 28, 36], [150, 34, 52], [206, 30, 44], [256, 34, 62], [310, 28, 40])
    + lifted('M114 256C120 220 122 170 116 116H138C132 170 134 220 142 256Z', 3) + marks('M124 130C126 170 126 214 124 246M131 140V200')
    + lifted('M270 256C276 220 276 170 270 112H292C286 170 288 220 296 256Z', 3) + marks('M280 128C282 170 282 214 280 246')
    + ink('M0 250H400V274H0Z') + cut('M168 256C186 250 220 250 232 256C240 262 226 268 220 276H166C172 268 158 262 168 256Z') + line('M180 260H214M184 268H206', 3) + marks('M72 262H124M262 262H330M96 84C130 74 160 72 180 72M220 72C250 74 280 78 304 86'),

  // Grand Canyon-Parashant: the canyon stepping down to the river.
  para: () => sun(200, 128, 30) + cloud(98, 116, 50) + cloud(254, 100, 48)
    + ink('M0 172H112L126 184H144L156 200H176L186 216H214L224 200H244L256 184H274L288 172H400V274H0Z')
    + line('M44 188H118M44 204H142M44 220H160M282 188H356M258 204H356M240 220H356M60 178V186M88 178V186M308 178V186M334 178V186M72 208V218M104 208V218M294 208V218M328 208V218', 3.6, 'black')
    + cut('M196 216H206C204 226 220 230 216 238C212 248 178 252 170 274H240C244 260 236 252 236 242C236 230 212 226 206 216Z') + line('M206 236C206 246 188 252 184 266M222 246C216 254 214 262 216 268', 3)
    + lifted('M0 274V228L58 232L92 242L116 256L132 274ZM400 274V224L346 230L310 240L286 256L272 274Z', 5) + marks('M50 246H86M52 260H106M318 248H350M300 262H350') + pine(74, 238, 40, 3) + pine(336, 236, 44, 3) + pine(310, 246, 30, 3),

  // Pipestone: Winnewissa Falls over the quartzite.
  pipe: () => sun(200, 94, 24) + tree(80, 152, 0.8) + tree(120, 152, 0.62) + tree(326, 152, 0.8) + tree(286, 152, 0.6)
    + ink('M0 152L60 146L120 150L176 148V274H0ZM400 152L340 146L280 150L224 148V274H400Z') + ink('M170 158H230V246H170Z')
    + marks('M50 168H94M110 170H160M60 186H124M140 188H164M50 204H90M106 206H156M62 222H118M306 168H350M240 170H290M276 186H340M236 188H260M310 204H350M244 206H294M282 222H338M96 152V166M130 172V186M96 188V204M304 152V166M270 172V186M304 188V204')
    + cut('M178 146H222L226 242H174Z') + line('M186 150L183 236M196 150L195 240M206 150V236M216 150L218 238', 4.4)
    + cut('M130 240C160 232 240 232 270 240C286 250 276 262 250 272H150C124 262 114 250 130 240Z') + line('M150 248H188M212 250H250M168 260H232', 3.8)
    + [[72, 250], [98, 260], [304, 260], [330, 250]].map(([x, y]) => line(`M${x} ${y}V276`, 8, 'black') + line(`M${x} ${y}V276`, 3.6) + dot(x, y, 11, 'black') + star(x, y, 9.5) + dot(x, y, 2.6, 'black')).join(''),

  // Pipe Spring: Winsor Castle, the ponds, and the Vermilion Cliffs.
  pisp: () => sun(98, 122, 24) + ink('M400 106L330 102L306 112L266 108L240 122L196 124L170 142L120 148L84 164L0 170V220H400Z') + marks('M312 122V150M336 114V146M280 118L276 148M246 132L242 156M204 134L200 160M174 150L170 170M128 158V176')
    + lifted('M112 226V160H176V226ZM224 226V160H288V226Z', 5) + lifted('M106 162L118 144H170L182 162ZM218 162L230 144H282L294 162Z', 4) + lifted('M176 226V176H224V226Z', 3) + holes([182, 184, 36, 42]) + ink('M185 187H198.5V226H185ZM201.5 187H215V226H201.5Z') + line('M186 224L198 190M202 190L214 224', 2.6, 'black')
    + wins([126, 150, 238, 262], 170, 12, 16) + marks('M118 198H140M152 204H170M122 214H146M230 198H252M264 204H284M236 214H262') + tree(74, 234, 0.95) + tree(328, 234, 1.05)
    + ground(230) + cut('M112 246C150 238 250 238 288 246C294 262 106 264 112 246Z') + line('M136 246H190M212 252H260M160 256H200', 3.4) + grass(94, 272, 24) + grass(308, 272, 24),

  // Poverty Point: the great mound, and the rings of ridges before it.
  popo: () => sun(306, 122, 24) + gull(108, 118, 0.8) + cloud(170, 82, 56) + tree(60, 194, 0.62) + tree(340, 194, 0.62) + tree(314, 192, 0.46) + tree(86, 192, 0.46)
    + ink('M0 192H92C120 184 136 154 164 136C178 128 198 130 210 140C232 156 262 160 280 176C290 186 304 190 320 192H400V274H0Z') + marks('M150 162C164 150 180 146 196 152M136 180C164 168 220 168 252 180')
    + [[150, 62], [122, 49], [94, 36], [66, 23]].map(([rx, ry]) => line(`M${200 - rx} 274C${200 - rx} ${f1(274 - ry * 1.32)} ${200 + rx} ${f1(274 - ry * 1.32)} ${200 + rx} 274`, 5, 'black')).join('') + line('M200 226V272M112 236L160 272M288 236L240 272', 7),

  // Russell Cave: the cave mouth in the woods, and the creek running in.
  ruca: () => ink('M0 90L70 92L130 76L200 70L270 78L330 92L400 88V274H0Z') + marks('M96 112C130 96 170 90 210 92M250 96C280 102 304 112 322 124M70 140L98 128M300 144L334 156M56 180H88M316 184H346M64 214H90M312 216H344')
    + cut('M104 236C100 180 132 128 204 124C272 128 304 178 298 236Z') + ink('M116 236C116 186 146 142 204 138C258 142 288 184 286 236Z') + cut('M190 236H222C230 246 250 252 262 274H140C152 256 182 250 190 236Z') + line('M206 244C206 254 186 260 180 270M218 252C228 260 230 264 234 270', 3.4)
    + line('M150 170C166 156 184 150 204 150M160 198C172 180 188 172 206 172', 3.4, 'black')
    + [[74, 274, 1.5], [330, 274, 1.6]].map(([x, y, s]) => tree(x, y, s)).join('') + grass(124, 274, 26) + grass(280, 274, 28),

  // Salinas Pueblo Missions: the red walls of Quarai.
  sapu: () => sun(98, 128, 24) + cloud(118, 90, 46) + cloud(248, 82, 46) + ink('M0 220L70 206L140 212L300 206L400 218V274H0Z')
    + lifted('M118 244V176L130 164V138L142 124L156 128V112L172 104L186 112V150L200 156L214 148V108L230 100L246 110V126L262 122L272 142V166L290 178V244Z', 6)
    + marks('M130 182H152M166 124V146M140 152H156M228 118V140M250 142H264M136 204H162M150 222H176M232 176H258M244 198H276M236 220H260M262 232H282M128 232H146') + cut('M184 244V188H216V244Z') + line('M180 186H220', 6, 'black') + holes([192, 166, 16, 12], [234, 152, 9, 12], [148, 164, 9, 12])
    + lifted('M290 244V214L306 208L328 220V244ZM74 244V222L92 214L112 220V244Z', 4) + ground(244)
    + [[76, 264], [108, 268], [300, 268], [332, 264]].map(([x, y]) => dot(x, y, 10, 'black') + star(x, y, 8) + dot(x, y, 2.4, 'black')).join('') + marks('M150 260H196M220 262H262'),

  // Springfield 1908: the footings of the lost homes, in the grass.
  spra: () => dot(200, 146, 42) + [140, 154, 167].map((y, i) => line(`M150 ${y}H250`, 3 + i, 'black')).join('') + cloud(72, 124, 56) + cloud(272, 118, 56) + tree(66, 200, 0.85) + tree(98, 198, 0.6) + tree(334, 200, 0.85) + tree(302, 198, 0.6)
    + ink('M0 196C100 188 300 188 400 196V274H0Z')
    + [[78, 0], [170, 0], [262, 0]].map(([x]) => cut(`M${x} 214H${x + 62}L${x + 66} 246H${x - 4}Z`) + ink(`M${x + 8} 221H${x + 54}L${x + 56} 239H${x + 6}Z`) + line(`M${x + 14} 214V221M${x + 32} 214V221M${x + 48} 214V221M${x + 8} 239V246M${x + 26} 239V246M${x + 44} 239V246M${x} 230H${x + 7}M${x + 56} 230H${x + 64}`, 2.6)).join('')
    + marks('M56 206H100M150 204H206M260 206H330') + [58, 96, 150, 160, 244, 254, 320, 344].map((x, i) => grass(x, 274, 22 + (i % 3) * 4)).join(''),

  // Stonewall: the inn's front on Christopher Street, and the park's tulips.
  ston: () => ink('M44 250V126H104V250ZM296 250V126H356V250Z') + wins([56, 80, 308, 332], 144, 13, 24) + wins([56, 80, 308, 332], 188, 13, 24)
    + lifted('M106 252V110H294V252Z', 6) + lifted('M98 114V102H302V114Z', 3) + wins([126, 166, 216, 256], 124, 18, 26) + marks('M112 160H288')
    // A flag of six stripes.
    + line('M172 60V102', 4.5) + [0, 1, 2, 3, 4, 5].map(i => line(`M174 ${f1(63 + i * 5.4)}C188 ${f1(58 + i * 5.4)} 204 ${f1(68 + i * 5.4)} 222 ${f1(62 + i * 5.4)}`, 3.4)).join('')
    + cut(arched(122, 246, 56, 74) + box(222, 176, 54, 70)) + ink(arched(128, 246, 44, 62)) + line('M150 186V246M130 214H170', 3, 'black') + ink(box(228, 182, 42, 64)) + cut(box(234, 188, 30, 26)) + line('M249 214V246', 3, 'black')
    + ground(250) + [62, 86, 110, 136, 162, 188, 214, 240, 266, 292, 316, 340].map((x, i) => { const y = 256 + (i % 2) * 5; return line(`M${x} ${y}V276`, 3.4, 'black') + cut(`M${x - 6} ${y - 7}L${x - 3} ${y - 3}L${x} ${y - 9}L${x + 3} ${y - 3}L${x + 6} ${y - 7}V${y}C${x + 6} ${y + 6} ${x - 6} ${y + 6} ${x - 6} ${y}Z`); }).join(''),

  // Timpanogos Cave: the Great Heart, hanging in its chamber.
  tica: () => ink('M0 20H400V274H0Z') + cut('M64 256C56 190 72 128 120 104C160 88 240 88 280 104C328 128 344 190 336 256Z')
    + drips(106, [104, 18, 56], [128, 16, 40], [276, 16, 42], [300, 18, 60]) + drips(134, [84, 16, 46], [318, 16, 44])
    + ink('M148 90H252L240 112C262 116 270 136 262 158C252 184 220 202 202 238C182 202 150 186 140 158C132 136 140 116 160 112Z') + marks('M200 122V212M182 118C172 136 176 158 188 184M218 118C230 136 226 158 214 184M160 126C152 142 158 160 170 174M242 126C250 142 244 160 232 174')
    + risers(256, [98, 26, 34], [128, 22, 22], [276, 24, 26], [306, 28, 40]) + ink('M0 254H400V274H0Z') + line('M84 212L92 202L88 192M316 206L308 196L314 188', 3.6) + marks('M130 72C160 64 240 64 270 72M80 264H140M250 264H320'),

  // Emmett Till and Mamie Till-Mobley: the river, at first light.
  till: () => dot(200, 150, 38) + [144, 157, 168].map((y, i) => line(`M154 ${y}H246`, 3 + i, 'black')).join('') + ink('M0 176C60 166 120 172 170 170H230C280 172 340 166 400 176V274H0Z')
    + [[70, 186, 0.9], [104, 182, 0.7], [134, 178, 0.52], [330, 186, 0.9], [296, 182, 0.7], [266, 178, 0.52]].map(([x, y, s]) => tree(x, y, s)).join('')
    // The Tallahatchie, bending away.
    + cut('M188 178C166 186 170 194 196 200C236 208 262 216 246 230C226 246 128 246 112 274H292C300 254 326 244 322 226C318 206 268 200 238 192C218 188 212 184 222 178Z')
    + line('M204 182C190 188 204 192 226 198C262 206 296 214 290 230C284 244 250 250 238 268M274 222C270 238 214 244 190 268M152 262C166 254 180 252 196 250', 3.6)
    + marks('M54 206H120M50 226H150M330 210H350') + grass(66, 274, 36) + grass(92, 274, 28) + grass(318, 274, 30) + grass(342, 274, 36),

  // Tonto: the Lower Cliff Dwelling, among saguaros.
  tont: () => sun(92, 122, 22) + ink('M0 236L52 206L86 196L120 158L150 116L186 92L230 84L270 98L306 122L334 160L400 190V274H0Z') + marks('M180 106L160 132M230 96L220 112M274 112L292 134M312 146L326 172M104 192L84 220M314 192H346M316 214H350')
    + cut('M130 220C130 172 156 134 212 130C266 132 292 170 290 220Z') + ink('M146 220V194H162V182H184V170H212V182H232V174H254V194H274V220Z') + marks('M162 196V218M184 184V218M212 184V218M232 186V218M254 196V218') + holes([168, 190, 9, 11], [192, 178, 11, 13], [192, 200, 11, 20], [218, 192, 8, 10], [238, 184, 9, 11], [260, 202, 8, 18])
    + ground(222) + marks('M150 240H200M220 252H262') + saguaro(84, 272, 92) + saguaro(316, 272, 108) + sage(200, 272, 0.6) + sage(262, 272, 0.6),

  // Tule Lake: rows of barracks under the Peninsula's bluff.
  tule: () => dot(100, 132, 24) + cloud(250, 96, 56) + ink('M0 206L80 200L130 178L176 150L206 142L252 140L286 152L318 176L400 196V220H0Z') + marks('M206 152L196 178M230 150V180M256 150L262 176M284 164L296 186M178 162L166 184') + ink('M0 206H400V274H0Z')
    + [[60, 206, 0.6], [124, 206, 0.6], [188, 206, 0.6], [252, 206, 0.6], [316, 206, 0.6], [44, 228, 0.86], [134, 228, 0.86], [224, 228, 0.86], [314, 228, 0.86], [84, 262, 1.2], [210, 262, 1.2], [336, 262, 1.2]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">${lifted('M-40 0V-14L-30 -24H34L42 -14V0Z', 4) + line('M-40 -13H42', 2.6, 'black') + cut(box(-30, -9, 6, 6) + box(-14, -9, 6, 6) + box(2, -10, 6, 10) + box(18, -9, 6, 6))}</g>`).join(''),

  // Tule Springs Fossil Beds: a mammoth's tusk in the badlands.
  tusk: () => sun(108, 118, 24) + ink('M0 196L64 166L98 176L140 142L166 156L204 122L236 148L262 132L306 164L346 154L400 184V206H0Z') + cut('M204 122L184 142L194 150L204 142L214 154L226 142ZM140 142L126 156L138 162L150 152ZM262 132L250 144L262 152L276 146Z')
    + lifted('M0 236V206L56 196L96 200L112 214L150 202L196 200L214 214L254 198L310 202L400 194V236Z', 5) + marks('M66 208L58 226M92 210L98 228M136 214L128 230M168 210V228M194 212L202 230M244 212L236 230M276 210L282 228M312 212V228M340 208L346 226')
    + ground(232) + lifted('M98 236C126 288 256 290 286 226C300 184 270 150 226 156C256 164 270 190 256 214C236 246 166 248 122 226Z', 7) + line('M118 242C156 270 236 268 266 222C278 198 270 176 256 166M108 246L128 236M116 256L136 243', 3, 'black')
    + sage(318, 272, 0.8) + sage(346, 270, 0.5),

  // Tuzigoot: the hilltop pueblo over the Verde Valley.
  tuzi: () => sun(306, 122, 24) + cloud(84, 108, 60) + ink('M0 226C40 212 78 206 110 192L140 176H262L300 194C330 206 366 214 400 228V274H0Z')
    + lifted('M94 226V204H112V190H132V174H154V158H176V116H232V158H252V172H272V188H292V202H310V226Z', 5) + lifted('M170 118V110H238V118Z', 2.5)
    + marks('M184 130H204M214 138H226M184 150H200M210 154H226M160 172H180M196 172H222M234 172H246M138 188H162M176 190H204M220 188H242M254 188H266M118 206H142M158 206H186M204 208H232M248 206H270M280 206H300M102 218H126M172 220H204M260 220H290')
    + holes([200, 134, 10, 14], [144, 206, 11, 20], [234, 202, 11, 24]) + ground(228) + marks('M110 246C160 238 220 240 270 250M140 260H190') + sage(76, 270, 0.8) + sage(320, 270, 0.9) + sage(290, 272, 0.5),

  // Virgin Islands Coral Reef: a sea turtle over the coral.
  vicr: () => line('M40 108C66 98 88 118 114 108C140 98 162 118 188 108C214 98 236 118 262 108C288 98 310 118 336 108C350 103 360 106 370 108', 5) + ink('M0 248C80 236 320 236 400 248V274H0Z')
    + lifted('M146 178C124 176 104 188 92 210C116 214 142 206 158 192ZM222 186C238 200 248 218 246 238C228 232 212 214 206 194ZM138 160C124 150 112 146 102 148C106 160 120 170 138 172ZM250 150C262 148 268 140 280 138C294 138 302 148 300 156C296 166 278 168 258 166Z', 4)
    + lifted('M134 172C136 146 164 126 200 128C234 130 258 148 262 166C252 186 220 196 190 194C164 192 142 186 134 172Z', 5) + dot(284, 149, 3, 'black') + marks('M172 142L194 140L208 154L198 170L176 170L164 156ZM208 154L236 154M198 170L208 186M176 170L168 184M164 156L142 164M194 140L204 132M236 154L250 166')
    + lifted('M56 262C54 236 74 222 92 224C112 226 124 242 122 262Z', 4) + marks('M66 252C70 240 78 246 82 236C88 230 94 238 100 236M76 260C82 250 90 256 96 248C102 244 108 250 112 248')
    + line('M306 264V214M306 246C286 240 278 224 276 206M306 246C326 240 334 224 336 204M306 232C296 222 294 208 296 194M306 232C316 222 318 208 316 192', 15, 'black') + line('M306 264V214M306 246C286 240 278 224 276 206M306 246C326 240 334 224 336 204M306 232C296 222 294 208 296 194M306 232C316 222 318 208 316 192', 7.5)
    + line('M160 262V240M172 262V230M184 262V244M226 262V244M238 262V252', 13, 'black') + line('M160 262V240M172 262V230M184 262V244', 7) + dot(316, 146, 4) + dot(324, 134, 3),

  // Walnut Canyon: rooms along the ledges, and the San Francisco Peaks.
  waca: () => sun(104, 114, 22) + ink('M90 160L150 130L182 104L198 112L216 98L240 120L268 132L320 160Z') + cut('M216 98L200 116L210 122L218 114L226 124L234 116Z')
    + ink('M0 158C60 148 130 160 180 158L188 170H214L222 158C270 160 340 148 400 158V274H0Z') + [56, 78, 100, 124, 276, 300, 322, 344].map((x, i) => pine(x, 160, 28 + (i % 3) * 6, 3)).join('')
    + cut('M180 160H222L212 196L226 226L206 274H176L190 230L178 196Z') + line('M200 176V190M196 208L206 222M194 244L190 264', 3.4)
    + cut('M44 186C80 178 130 178 168 188V210H44ZM232 188C270 178 320 178 356 186V210H232ZM44 230C80 222 130 222 176 232L172 250H44ZM222 232C270 222 320 222 356 230V250H218Z')
    + ink('M58 210V192H88V210ZM98 210V194H122V210ZM246 210V194H274V210ZM290 210V192H324V210ZM74 250V236H104V250ZM126 250V237H150V250ZM240 250V237H268V250ZM300 250V235H332V250Z') + holes([69, 197, 8, 13], [106, 199, 8, 11], [256, 199, 8, 11], [303, 197, 8, 13], [85, 240, 8, 10], [250, 241, 8, 9], [312, 240, 8, 10])
    + marks('M46 172H120M284 172H354M46 218H150M248 218H354M46 262H140M250 262H354'),

  // Waco Mammoth: a Columbian mammoth.
  waco: () => sun(100, 122, 24) + ink('M0 220C80 208 320 208 400 220V274H0Z')
    + lifted('M286 206C294 184 292 158 276 140C262 122 238 124 224 118C208 90 176 84 158 104C146 118 142 136 142 152C138 176 130 200 128 226C126 240 120 246 110 244L108 252C124 258 138 250 142 232C146 214 150 198 158 188L162 200L160 256H188L192 216H232L236 256H264L266 222L276 256H292L288 222Z', 6)
    + lifted('M156 180C138 192 116 200 98 190C84 182 80 166 86 154C90 172 104 180 118 176C132 174 144 166 152 160Z', 4)
    + dot(162, 136, 3.4, 'black') + line('M186 118C204 124 208 146 198 164C188 164 180 154 178 142', 4, 'black') + marks('M226 134C222 150 224 168 230 182M250 142C246 158 248 176 254 190M270 160C268 174 270 186 274 196M150 200C146 206 144 212 144 218M168 246H180M244 246H256M202 208H226')
    + ground(250) + grass(76, 272, 24) + grass(210, 272, 20) + grass(318, 272, 26) + grass(342, 272, 20),

  // Yucca House: the unopened mounds, under Sleeping Ute Mountain.
  yuho: () => sun(286, 116, 26) + cloud(98, 114, 56) + ink('M0 200L54 190L82 172L98 168L110 176L128 172L150 152L170 148L188 158L214 156L236 166L262 164L282 176L312 184L400 198V240H0Z') + marks('M98 180L92 194M166 160L156 184M196 168L200 188M244 176L250 192M60 206H110M290 204H342')
    + lifted('M0 274V244C40 242 66 240 84 232C104 216 128 208 150 212C168 214 180 230 196 234C214 238 224 226 242 222C264 216 286 224 300 234C326 242 360 242 400 244V274Z', 6)
    // Stones showing through the brush.
    + line('M116 230H128M138 226H150M128 240H142M156 240H168M244 236H256M264 240H276M250 248H262', 5, 'black')
    + [[72, 272], [102, 274], [200, 274], [304, 274], [334, 272]].map(([x, y]) => Array.from({ length: 7 }, (_, i) => { const a = -Math.PI * 0.94 + (i * Math.PI * 0.88) / 6; return line(`M${x} ${y}L${f1(x + Math.cos(a) * 17)} ${f1(y + Math.sin(a) * 24)}`, 3.6, 'black'); }).join('')).join(''),
};
