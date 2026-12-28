import { arched, bareTree, cannon, ground, holes, house, lampPost, marks, pickets, portico, sage, steps, tipi, veranda, wheel, win, wins } from './drawnPieces';
import { cabbagePalm } from './drawnPreserves';
import { grass, sea } from './drawnSeashores';
import { box, cloud, cut, dot, f1, flag, gull, ink, lifted, line, pine, star, sun, tree } from './drawnStampShapes';

// Scenes for the national historic sites, by park code, in place of the one
// house they would otherwise share. Same pen as the other drawn stamps
// (drawnStamp.ts). The notched frame shows x 45 to 355 from about y 75, and
// the forts' crest shows x 43 to 357 from y 49.

/** Raise this when a scene here changes, so phones fetch the new images. */
export const SITE_ART_VERSION = 1;

export const SITE_INKS: Record<string, string> = {
  alpo: '#5A2418', amch: '#8A5A12', ande: '#3D3A36', anjo: '#7A2E3E', beol: '#A03E22', blsc: '#8C3F1B', boaf: '#7B3A1F',
  carl: '#1F3D2E', cawo: '#5A2418', chpi: '#4A5638', chri: '#1F5C5C', chsc: '#8A5A12', clba: '#3D4B5C', edal: '#3D3A36',
  eise: '#1F3D2E', elro: '#4A5638', euon: '#2D4F66', fila: '#7A2E3E', fobo: '#8C3F1B', foda: '#A03E22', fola: '#2D4F66',
  fols: '#8A5A12', fopo: '#A03E22', fora: '#1F3D2E', fosc: '#3D4B5C', fosm: '#5A2418', foth: '#7B3A1F', fous: '#8C3F1B',
  fova: '#4A5638', frdo: '#3A2E5C', frhi: '#4A5638', frla: '#1F3D2E', glde: '#7A2E3E', grko: '#5A2418', hamp: '#A03E22',
  heho: '#1F5C5C', hofr: '#2D4F66', hofu: '#3D3A36', hono: '#1F5C5C', hstr: '#3D4B5C', hutr: '#8C3F1B', jaga: '#3D4B5C',
  jofi: '#1F3D2E', jomu: '#8A5A12', knri: '#7B3A1F', liho: '#7B3A1F', loea: '#7A2E3E', long: '#8A5A12', mamc: '#3A2E5C',
  manz: '#3D4B5C', mava: '#8A5A12', mawa: '#7A2E3E', miin: '#2D4F66', mimi: '#3D3A36', neph: '#4A5638', nico: '#8C3F1B',
  nisi: '#7B3A1F', puhe: '#5A2418', sacr: '#2D4F66', sahi: '#4A5638', sair: '#5A2418', saju: '#8C3F1B', sand: '#3A2E5C',
  sapa: '#3D3A36', spar: '#2D4F66', stea: '#3D3A36', thco: '#8C3F1B', thrb: '#7B3A1F', thri: '#1F5C5C', thst: '#A03E22',
  tosy: '#2D4F66', tuai: '#7A2E3E', tuin: '#A03E22', ulsg: '#1F5C5C', vama: '#3A2E5C', waba: '#7A2E3E', whmi: '#1F3D2E',
  wicl: '#1F5C5C', wiho: '#5A2418',
};

/** A headstone standing on `y`. */
const stone = (x: number, y: number, w: number, h: number) => lifted(arched(x - w / 2, y, w, h), 2.5) + marks(`M${x - w * 0.24} ${f1(y - h * 0.58)}H${x + w * 0.24}`);
/** Mountains across the back. */
const range = (d: string, folds: string) => ink(`${d}V250H0Z`) + marks(folds);
/** Bare bands of cloud over quiet places. */
const lowSun = (x: number, y: number, r: number) => dot(x, y, r) + line(`M${x - r - 34} ${y - 12}H${x + r - 12}M${x - r + 14} ${y + 6}H${x + r + 38}`, 4, 'black');

// ── Scenes ────────────────────────────────────────────────────────────────────

export const SITE_SCENES: Record<string, () => string> = {
  // Fort Point: the brick fort under the south arch of the Golden Gate Bridge.
  fopo: () => line('M0 74H400M0 88H400', 5) + line(Array.from({ length: 17 }, (_, i) => `M${i * 24} 88L${i * 24 + 12} 74L${i * 24 + 24} 88`).join(''), 2.8)
    + line('M66 206C92 126 144 100 200 100C256 100 308 126 334 206', 9) + line('M84 206C108 144 150 116 200 116C250 116 292 144 316 206', 3.6)
    + line([88, 112, 136, 160, 184, 216, 240, 264, 288, 312].map(x => `M${x} 88V${f1(100 + ((x - 200) / 134) ** 2 * 92)}`).join(''), 3.4)
    + sea(238) + lifted('M92 244V166H308V244Z', 5) + marks('M92 178H308') + cut([106, 136, 166, 218, 248, 278].map(x => arched(x, 204, 16, 18) + arched(x, 234, 16, 18)).join('') + arched(191, 240, 18, 30))
    + lifted('M168 166V154H190V166ZM256 166V150H266V166Z', 3),

  // Allegheny Portage: the engine house at the head of the incline.
  alpo: () => pine(66, 224, 100) + pine(338, 224, 108) + pine(100, 222, 66) + pine(306, 222, 70)
    + lifted('M108 214V140H292V214Z', 5) + lifted('M94 144L142 96H258L306 144Z', 5) + marks('M130 118H270M114 132H286')
    + ink(box(186, 74, 26, 26)) + lifted('M180 76H218V68H180Z', 2)
    + cut(arched(140, 214, 46, 58) + arched(214, 214, 46, 58)) + holes([118, 162, 12, 20], [270, 162, 12, 20])
    + ink('M0 212H400V274H0Z') + line('M152 214L104 274M174 214L160 274M226 214L240 274M248 214L296 274', 5, 'black')
    + line('M146 222H176M138 234H172M126 248H170M112 264H166M224 222H254M228 234H262M230 248H274M234 264H288', 3.4, 'black'),

  // Amache: the rebuilt water tower over the empty blocks.
  amch: () => cloud(76, 112, 62) + cloud(262, 134, 58)
    + ink('M0 230L400 224V274H0Z')
    + line('M176 156L160 232M224 156L240 232M200 156V232', 6) + line('M172 178H228M166 204H234M172 178L234 204M228 178L166 204M166 204L240 232M234 204L160 232', 3)
    + lifted('M162 158V104H238V158Z', 5) + lifted('M154 106C166 92 186 84 200 80C214 84 234 92 246 106Z', 5)
    + cut([0, 1, 2].flatMap(r => [0, 1, 2, 3].filter(c => (r + c) % 2).map(c => box(164 + c * 18, 108 + r * 16, 18, 16))).join(''))
    + bareTree(82, 240, 0.9) + bareTree(324, 238, 1) + bareTree(118, 236, 0.5) + bareTree(286, 234, 0.55)
    + marks('M58 254H140M176 248H250M284 256H344M120 266H190') + sage(236, 270, 0.6),

  // Andersonville: the rebuilt stockade wall, and the open field.
  ande: () => lowSun(270, 124, 28)
    + ink('M0 232C90 224 300 226 400 232V274H0Z')
    + lifted(Array.from({ length: 17 }, (_, i) => `M${44 + i * 12} 234V${142 + (i % 3) * 3}L${50 + i * 12} ${134 + (i % 3) * 3}L${56 + i * 12} ${142 + (i % 3) * 3}V234Z`).join(''), 2)
    + marks(Array.from({ length: 16 }, (_, i) => `M${56 + i * 12} 146V232`).join(''))
    + lifted('M170 146V110H214V146Z', 4) + lifted('M162 112L192 92L222 112Z', 4) + holes([178, 118, 28, 14])
    + line('M264 238V212M288 238V212M312 238V212M336 238V212M258 213H342', 4.4) + marks('M70 252H150M196 256H260M290 254H344'),

  // Andrew Johnson: the brick homestead, with irises at the walk.
  anjo: () => flag(330, 100, 150, 38) + house({ x: 92, y: 246, w: 190, sh: 54, bays: 5, roof: 'side', rh: 34, ch: [104, 270] })
    + marks('M96 194H182M200 194H280') + ground(246) + steps(187, 252, 26)
    + [62, 88, 114, 140, 234, 260, 286, 312, 338].map((x, i) => grass(x, 272, 22 + (i % 2) * 8)).join(''),

  // Bent's Old Fort: the adobe trading post and its round tower.
  beol: () => sun(300, 116, 26) + cloud(70, 104, 54)
    + flag(196, 92, 60, 42) + ink('M0 226H400V274H0Z')
    + lifted('M118 236V160H352V236Z', 5) + lifted('M162 162V140H234V162Z', 4)
    + lifted('M52 240L58 140C76 132 114 132 132 140L138 240Z', 5) + marks('M58 150C80 156 112 156 132 150') + line('M64 160H70M84 162H90M104 162H110M122 160H126', 5, 'black')
    + cut(arched(178, 236, 40, 52)) + line('M198 188V236', 3) + holes([174, 146, 10, 8], [212, 146, 10, 8], [84, 186, 8, 14], [250, 186, 9, 12], [300, 186, 9, 12])
    + line([148, 166, 230, 248, 266, 284, 302, 320, 338].map(x => `M${x} 172H${x + 4}`).join(''), 5, 'black') + ground(238) + sage(76, 270, 1) + sage(320, 268, 1.1) + sage(258, 272, 0.6),

  // Blackwell School: the adobe schoolhouse in Marfa.
  blsc: () => cloud(66, 106, 60) + cloud(268, 116, 60)
    + range('M0 196L60 176L104 190L300 188L340 172L400 190', 'M300 200H340M60 190L74 206')
    + lifted('M92 244V150L200 96L308 150V244Z', 6) + lifted('M78 156L200 92L322 156L314 164L200 106L86 164Z', 3)
    + lifted('M186 96V72H214V96Z', 3) + holes([194, 78, 12, 14])
    + holes([184, 184, 32, 60]) + ink(box(189, 190, 10, 24) + box(201, 190, 10, 24) + box(189, 220, 10, 24) + box(201, 220, 10, 24))
    + wins([114, 146, 230, 262], 178, 22, 34) + marks('M176 144H224M176 154H224') + ground(244) + steps(200, 254, 46) + sage(70, 268, 0.9) + sage(330, 268, 0.9),

  // Boston African American: the African Meeting House.
  boaf: () => ink('M0 100H86V274H0ZM314 112H400V274H314Z') + wins([54, 70], 118, 9, 18) + wins([54, 70], 158, 9, 18) + wins([54, 70], 198, 9, 18) + wins([324, 342], 128, 9, 18) + wins([324, 342], 168, 9, 18) + wins([324, 342], 208, 9, 18)
    + lifted('M104 250V104H296V250Z', 6) + lifted('M96 108V96H304V108Z', 3) + lifted('M150 96L200 74L250 96Z', 3)
    + cut([118, 164, 210, 256].map(x => arched(x, 172, 26, 52)).join('')) + line([118, 164, 210, 256].map(x => `M${x + 13} 120V172M${x} 150H${x + 26}M${x} 136H${x + 26}`).join(''), 2.4)
    + marks('M104 184H296') + cut([128, 185, 242].map(x => arched(x, 250, 30, 54)).join('')) + ink([128, 185, 242].map(x => arched(x + 5, 250, 20, 46)).join('')) + marks('M143 206V250M200 206V250M257 206V250')
    + ink('M0 250H400V274H0Z') + marks('M50 262H120M150 262H250M280 262H350') + lampPost(92, 262, 74) + lampPost(308, 262, 74),

  // Carl Sandburg's Connemara: the house on its rise, and the goats.
  carl: () => range('M0 170C60 130 110 120 150 134C200 104 260 108 300 132C340 124 370 140 400 156', 'M84 144C96 152 104 162 108 176M296 146C306 156 314 164 318 178')
    + ink('M0 222C70 206 130 194 200 194C270 194 330 206 400 222V274H0Z') + line('M0 218C70 202 130 190 200 190C270 190 330 202 400 218', 5, 'black')
    + house({ x: 142, y: 198, w: 116, sh: 30, bays: 5, rh: 24, ch: [164, 236], ww: 9 }) + portico(172, 228, 184, 46, 4, 12) + steps(200, 202, 30, 4)
    + tree(98, 212, 0.8) + tree(304, 212, 0.85)
    // Two of the white goats.
    + [[92, 1], [308, -1]].map(([x, d]) => `<g transform="translate(${x} 268) scale(${(d as number) * 1.1} 1.1)">` + cut('M-28 -28C-12 -34 6 -34 14 -32L24 -48L34 -50L48 -38L45 -32L34 -31L28 -18L26 0H20L17 -13H-13L-16 0H-22L-26 -13ZM36 -32L42 -31L38 -20Z') + line('M28 -48C24 -58 18 -62 10 -62M33 -50C31 -58 26 -64 19 -66M-27 -27L-33 -34', 3.4, 'black') + dot(35, -42, 2) + '</g>').join('')
    + marks('M160 220C180 214 220 214 240 220M170 240H230M182 256H222'),

  // Charles Pinckney: the coastal cottage at Snee Farm.
  chpi: () => ground(244) + house({ x: 116, y: 244, w: 190, st: 1, sh: 62, bays: 5, roof: 'side', rh: 48, ch: [126, 296], dormers: 3 })
    + veranda(124, 298, 244, 58, 6) + steps(211, 254, 34)
    // The oak, and the moss hanging from it.
    + lifted('M56 274C66 240 66 200 58 160L40 140L78 128C120 116 160 98 196 100C170 108 130 128 96 146C88 176 88 236 104 274Z', 5)
    + lifted('M20 130C20 90 60 66 100 74C140 56 190 66 206 92C196 104 170 98 150 108C120 104 90 128 60 128C46 136 30 138 20 130Z', 5)
    + line('M64 132V160M78 126V150M108 114V140M122 110V130M150 106V126M168 102V118', 5, 'black') + line('M64 130V156M78 124V146M108 112V136M122 108V126M150 104V122M168 100V114', 3)
    + grass(140, 270, 20) + grass(330, 268, 26),

  // Christiansted: the harbor, the yellow fort, and the steeple.
  chri: () => sun(92, 118, 24) + ink('M0 214C40 186 90 170 130 176C190 156 260 150 310 168C350 164 380 176 400 184V230H0Z')
    + lifted('M232 214V146H262V214Z', 4) + lifted('M236 146V126H258V146Z', 3) + lifted('M234 128L247 84L260 128Z', 3) + line('M247 84V74M243 78H251', 3) + holes([242, 156, 10, 16], [243, 132, 8, 10])
    + lifted('M262 216V182H306V216Z', 4) + lifted('M256 184L268 166H300L312 184Z', 3) + holes([272, 192, 8, 14], [288, 192, 8, 14])
    + lifted('M86 226L92 174H208L214 226Z', 5) + marks('M92 186H208') + cut([102, 118, 134, 150, 166, 182].map(x => box(x, 172, 8, 6)).join('')) + holes([110, 198, 10, 12], [142, 194, 16, 32], [180, 198, 10, 12])
    + lifted('M122 176V152H178V176Z', 4) + wins([130, 146, 162], 158, 8, 11) + flag(150, 112, 42, 32)
    + cabbagePalm(66, 236, 78, 21) + cabbagePalm(330, 236, 86, 22) + sea(228)
    + lifted('M262 256L272 266H312L322 254Z', 4) + line('M290 254V214', 3) + lifted('M294 250V216L316 248Z', 3),

  // Little Rock Central High: the stepped front and its stairs.
  chsc: () => ink('M0 142H400V240H0Z') + marks('M0 152H400') + wins([48, 66, 84, 102, 284, 302, 320, 338], 164, 11, 22) + wins([48, 66, 84, 102, 284, 302, 320, 338], 202, 11, 22)
    + lifted('M118 244V118H138V100H160V82H240V100H262V118H282V244Z', 6) + marks('M160 100H240M138 118H262M150 126V240M250 126V240')
    + cut([164, 189, 214].map(x => arched(x, 170, 22, 46)).join('')) + line([164, 189, 214].map(x => `M${x + 11} 124V170M${x} 148H${x + 22}`).join(''), 2.2)
    + cut([164, 189, 214].map(x => arched(x, 226, 22, 40)).join('')) + line('M175 190V226M200 190V226M225 190V226', 3) + wins([126, 264], 140, 12, 24) + wins([126, 264], 190, 12, 24)
    + ink('M0 238H400V274H0Z') + lifted('M150 226H250L292 274H108Z', 4) + marks('M142 236H258M134 246H266M126 256H274M118 266H282') + tree(70, 264, 0.7) + tree(330, 264, 0.7),

  // Clara Barton: her Glen Echo house, with its stone towers.
  clba: () => tree(66, 254, 1.1) + tree(338, 254, 1.1)
    + lifted('M150 250V150L200 92L250 150V250Z', 6) + marks('M158 156H242M158 204H242') + win(191, 116, 18, 24) + wins([168, 214], 166, 18, 30) + holes([188, 212, 24, 38]) + ink(box(192, 216, 16, 34))
    + [[112, 1], [246, 0]].map(([x]) => lifted(`M${x} 250V112H${x + 42}V250Z`, 5) + lifted(`M${x - 5} 114V104H${x + 47}V114Z`, 3) + marks(`M${x + 4} 130H${x + 16}M${x + 26} 126H${x + 38}M${x + 3} 184H${x + 13}M${x + 28} 190H${x + 38}M${x + 6} 238H${x + 18}M${x + 24} 232H${x + 36}M${x + 30} 146H${x + 39}`) + win(x + 13, 140, 16, 28) + win(x + 13, 198, 16, 28)).join('')
    + ground(250) + steps(200, 258, 34) + marks('M70 264H120M280 264H330'),

  // Edgar Allan Poe: the raven, and his brick house in Philadelphia.
  edal: () => dot(142, 132, 52) + dot(142, 132, 46, 'black') + house({ x: 216, y: 252, w: 112, st: 3, sh: 42, bays: 3, roof: 'side', rh: 28, ch: [308], door: 0 })
    + ink('M0 252H400V274H0Z')
    + lifted('M112 274V204H168V274Z', 4) + lifted('M104 206V194H176V206Z', 3) + marks('M124 214V268M140 214V268M156 214V268')
    + `<path d="M190 116C176 106 158 108 150 120C140 124 128 138 122 156L92 196L112 192L120 184C132 194 154 192 164 176C172 162 172 146 172 134L198 126Z" fill="white" stroke="black" stroke-width="8" paint-order="stroke" stroke-linejoin="round"/>` + dot(164, 121, 3.4, 'black')
    + line('M130 160C136 172 148 174 158 164M120 176C128 182 136 184 144 182M138 148C144 158 152 160 160 154', 2.8, 'black') + line('M142 186V196M154 184V196', 4),

  // Eisenhower: the farmhouse at Gettysburg, and the putting green.
  eise: () => tree(66, 238, 0.9) + pine(340, 238, 96)
    + house({ x: 210, y: 236, w: 96, sh: 42, bays: 3, roof: 'side', rh: 30, ch: [292], door: -1 }) + house({ x: 104, y: 238, w: 118, sh: 46, bays: 4, roof: 'side', rh: 36, ch: [118, 208], door: 1 })
    + ground(238) + cut('M150 262C150 246 330 244 332 260C330 274 152 276 150 262Z') + line('M160 262C164 252 316 250 322 260', 3) + dot(236, 264, 3.6) + line('M284 262V212', 4, 'black') + line('M284 262V212', 2.6) + lifted('M286 212L310 220L286 228Z', 2),

  // Eleanor Roosevelt: Stone Cottage at Val-Kill.
  elro: () => pine(66, 240, 110) + pine(338, 240, 120) + pine(306, 240, 80)
    + ground(236) + house({ x: 98, y: 240, w: 196, st: 1, sh: 58, bays: 5, roof: 'side', rh: 58, ch: [118, 274], dormers: 3, ww: 17 })
    + marks('M102 194H114M130 226H142M150 232H164M222 232H238M260 194H272M278 226H290M104 214H112M238 192H246')
    + lifted('M172 184L196 164L220 184Z', 3) + cut('M184 242C176 256 160 264 150 274H226C224 262 212 252 208 242Z') + line('M176 262H212M170 270H218', 3)
    + sage(84, 262, 0.9) + sage(124, 256, 0.7) + sage(272, 256, 0.8) + sage(318, 262, 1),

  // Eugene O'Neill's Tao House: white walls and a tile roof under Las Trampas.
  euon: () => range('M0 168C50 140 90 132 130 140C190 104 260 100 310 130C350 128 380 146 400 158', 'M130 152C146 160 156 172 160 184M300 142C292 156 288 166 288 180M236 122C240 136 250 146 254 158')
    + lifted('M78 244V152H322V244Z', 5) + lifted('M66 156L88 124H312L334 156Z', 5) + marks(Array.from({ length: 17 }, (_, i) => `M${90 + i * 14} 130L${84 + i * 14.6} 152`).join(''))
    + wins([98, 288], 168, 16, 24) + wins([98, 288], 208, 16, 24)
    + cut(box(130, 164, 140, 30)) + line('M134 164V194M168 164V194M200 164V194M232 164V194M266 164V194', 4.5) + line('M130 184H270M130 194H270', 4) + line(Array.from({ length: 17 }, (_, i) => `M${138 + i * 8} 184V194`).join(''), 1.8)
    + cut(arched(136, 244, 36, 42) + arched(182, 244, 36, 42) + arched(228, 244, 36, 42)) + ink(box(192, 214, 16, 30)) + ground(244)
    + lifted('M46 266V246H164V266ZM236 266V246H354V266Z', 3) + marks('M56 254H100M120 258H156M246 256H290M310 254H346') + pine(56, 244, 72, 4) + pine(346, 244, 78, 4),

  // First Ladies: the Saxton McKinley House in Canton.
  fila: () => house({ x: 104, y: 246, w: 192, st: 2, sh: 54, bays: 5, roof: 'mansard', rh: 40, ch: [126, 274], dormers: 3 })
    + lifted('M176 138V100L200 74L224 100V138Z', 4) + win(192, 108, 16, 24)
    + veranda(84, 316, 246, 54, 9) + line('M88 232H176M224 232H312', 3.4) + line(Array.from({ length: 11 }, (_, i) => `M${92 + i * 8} 232V246M${228 + i * 8} 232V246`).join(''), 2)
    + ground(248) + steps(200, 262, 40, 4) + lampPost(62, 264, 74) + tree(342, 262, 0.8),

  // Fort Bowie: the last adobe walls below Bowie Peak.
  fobo: () => sun(104, 104, 24) + range('M0 178L60 160L104 172L160 124L200 96L226 88L262 118L300 150L344 158L400 180', 'M226 96L214 130L190 160M232 104L246 138L240 170M160 134L150 160M296 158L316 178M262 126L276 150')
    + flag(306, 122, 120, 38) + ground(222)
    + lifted('M62 252V212L70 194L84 190L92 206L104 212V230L118 236V252Z', 4) + lifted('M134 256V206L142 184L158 178L164 190L180 192L186 206L200 204L206 184L222 188L230 210V256Z', 5) + lifted('M250 250V226L262 214L276 220L284 206L298 212L304 250Z', 4)
    + holes([158, 212, 16, 22], [76, 212, 10, 16]) + marks('M140 242H150M190 224H204M184 242H222M264 236H292M100 242H112') + sage(330, 268, 1) + sage(116, 272, 0.7) + sage(244, 270, 0.7),

  // Fort Davis: officers' row at the mouth of the canyon.
  foda: () => ink('M0 104L70 92L122 96L150 132L176 168L210 170L236 130L262 92L330 84L400 96V230H0Z')
    + marks('M70 100V150M92 98V142M112 102V160M52 104V146M132 124V170M270 96V146M292 92V152M314 92V140M336 92V156M250 124V168M56 160H100M286 164H340')
    + flag(200, 76, 160, 44) + ground(224)
    + [66, 146, 266].map((x, i) => i === 1 ? '' : house({ x, y: 236, w: 74, st: 1, sh: 34, bays: 4, roof: 'side', rh: 24, ch: [x + 37], door: 1, ww: 9 }) + veranda(x - 2, x + 76, 236, 30, 5)).join('')
    + house({ x: 158, y: 240, w: 84, st: 1, sh: 36, bays: 3, roof: 'side', rh: 26, ch: [200], ww: 10 }) + veranda(154, 246, 240, 32, 5)
    + marks('M60 258H140M180 262H240M280 256H340'),

  // Fort Laramie: Old Bedlam, with its two tiers of porches.
  fola: () => cloud(60, 90, 56) + flag(326, 84, 170, 40) + ground(246)
    + lifted('M104 250V138H284V250Z', 5) + lifted('M88 142L118 98H270L300 142Z', 5) + marks('M118 112H270M108 126H280') + lifted('M142 100V76H160V100ZM228 100V76H246V100Z', 3)
    + holes([112, 146, 164, 42], [112, 200, 164, 50]) + ink(box(122, 156, 12, 32) + box(152, 156, 12, 32) + box(188, 152, 14, 36) + box(224, 156, 12, 32) + box(254, 156, 12, 32) + box(122, 210, 12, 30) + box(152, 210, 12, 30) + box(188, 206, 14, 44) + box(224, 210, 12, 30) + box(254, 210, 12, 30))
    + line('M100 142V250M144 142V250M178 142V250M212 142V250M244 142V250M288 142V250', 6) + lifted('M94 188H294V198H94Z', 2) + line('M100 174H288', 3) + line(Array.from({ length: 23 }, (_, i) => `M${104 + i * 8} 174V188`).join(''), 1.8)
    + lifted('M94 190L52 252H66L104 198Z', 3) + marks('M84 208H92M76 220H84M66 234H76') + marks('M120 262H200M230 264H310') + grass(330, 272, 20),

  // Fort Larned: the gun on the parade ground, and the barracks.
  fols: () => sun(98, 106, 24) + cloud(276, 104, 60) + flag(206, 76, 150, 46) + ground(218)
    + house({ x: 226, y: 226, w: 118, st: 1, sh: 38, bays: 5, roof: 'side', rh: 26, ch: [250, 320], ww: 10 }) + veranda(222, 348, 226, 34, 7)
    + house({ x: 58, y: 224, w: 110, st: 1, sh: 34, bays: 5, roof: 'side', rh: 24, ch: [82, 144], ww: 9 }) + veranda(54, 172, 224, 30, 7)
    + cannon(180, 272, 0.95, 1) + grass(66, 272, 22) + grass(96, 274, 18) + grass(320, 272, 24),

  // Fort Raleigh: the low earthwork among the trees.
  fora: () => sun(200, 132, 32) + [58, 92, 126, 274, 308, 342].map((x, i) => pine(x, 226, 118 - Math.abs(i - 2.5) * 6 + (i % 2) * 20)).join('') + pine(152, 222, 74) + pine(248, 222, 70)
    + ground(220) + cut('M70 256C82 236 110 240 130 238C146 222 160 220 172 222H228C240 220 254 222 270 238C290 240 318 236 330 256C322 266 300 268 286 262C270 270 250 262 236 258H164C150 262 130 270 114 262C100 268 78 266 70 256Z')
    + ink('M94 252C102 244 118 248 134 246C150 234 162 230 176 232H224C238 230 250 234 266 246C282 248 298 244 306 252C296 258 280 252 270 252C254 258 240 250 228 248H172C160 250 146 258 130 252C120 252 104 258 94 252Z') + marks('M186 240H214M140 250L156 242M260 250L244 242'),

  // Fort Scott: officers' quarters on the parade.
  fosc: () => flag(74, 92, 164, 42) + tree(338, 250, 1)
    + ground(248) + lifted('M118 250V146H306V250Z', 5) + lifted('M102 150L146 94H278L322 150Z', 5) + marks('M138 112H286M122 130H302') + ink('M150 96V74H168V96ZM256 96V74H274V96Z') + [172, 212, 252].map(x => lifted(`M${x - 11} 140V122L${x} 110L${x + 11} 122V140Z`, 3) + holes([x - 5, 122, 10, 13])).join('')
    + holes([126, 154, 172, 66]) + ink([134, 160, 232, 258, 280].map(x => box(x, 164, 12, 40)).join('') + box(192, 160, 22, 60))
    + line('M124 150V222M154 150V222M184 150V222M222 150V222M252 150V222M276 150V222M302 150V222', 6) + line('M124 206H184M222 206H302', 3) + lifted('M190 222H218L242 252H166Z', 3) + marks('M184 230H224M178 238H230M172 246H236'),

  // Fort Smith: the stone commissary, and a freight wagon.
  fosm: () => sun(306, 96, 24) + flag(84, 82, 160, 46) + ground(238)
    + lifted('M136 242V146H308V242Z', 5) + lifted('M122 150L150 104H294L322 150Z', 5) + marks('M144 118H300M132 134H312') + ink('M210 108V84H232V108Z')
    + marks('M142 166H160M188 160H206M240 170H258M286 162H302M144 206H158M236 212H252M288 220H302M148 230H166') + holes([166, 172, 16, 22], [262, 176, 16, 22], [206, 186, 28, 56]) + ink(box(211, 192, 18, 50))
    + lifted('M58 252C54 224 60 212 74 210H134C146 212 152 226 148 252Z', 5) + marks('M80 214C76 226 76 238 78 248M104 212V248M128 214C132 226 132 238 130 248') + lifted('M52 262L58 246H148L156 262Z', 4) + wheel(76, 260, 13) + wheel(132, 260, 13),

  // Ford's Theatre.
  foth: () => ink('M0 118H96V274H0ZM304 128H400V274H304Z') + wins([54, 74], 138, 11, 20) + wins([54, 74], 178, 11, 20) + wins([54, 74], 218, 11, 20) + wins([314, 334], 148, 11, 20) + wins([314, 334], 188, 11, 20) + wins([314, 334], 226, 11, 20)
    + lifted('M106 252V108L200 68L294 108V252Z', 6) + marks('M110 114H290M126 106L200 76L274 106') + dot(200, 97, 8, 'black') + dot(200, 97, 4)
    + cut([116, 151, 187, 223, 258].map(x => arched(x, 152, 26, 32)).join('')) + line([116, 151, 187, 223, 258].map(x => `M${x + 13} 120V152M${x} 140H${x + 26}`).join(''), 2.2) + marks('M106 162H294M106 198H294') + wins([120, 155, 191, 227, 262], 168, 18, 24)
    + cut([116, 151, 187, 223, 258].map(x => arched(x, 252, 26, 46)).join('')) + ink([116, 151, 187, 223, 258].map(x => arched(x + 5, 252, 16, 38)).join('')) + marks('M129 216V252M164 216V252M200 216V252M236 216V252M271 216V252')
    + ink('M0 252H400V274H0Z') + marks('M50 262H130M160 262H240M270 262H350') + lampPost(100, 264, 60) + lampPost(300, 264, 60),

  // Fort Union: the white bastion on the upper Missouri.
  fous: () => flag(218, 70, 140, 52) + ground(232)
    + lifted(Array.from({ length: 16 }, (_, i) => `M${160 + i * 14} 240V176L${167 + i * 14} 168L${174 + i * 14} 176V240Z`).join(''), 2) + marks(Array.from({ length: 15 }, (_, i) => `M${174 + i * 14} 180V238`).join(''))
    + lifted('M224 170V150H300V170Z', 3) + lifted('M214 154L232 134H292L310 154Z', 4) + holes([238, 156, 8, 10], [258, 156, 8, 10], [278, 156, 8, 10])
    + lifted('M96 244V140H164V244Z', 5) + lifted('M88 144L130 104L172 144Z', 5) + line('M130 104V90', 4) + marks('M100 164H160M108 190H122M138 206H154M104 224H118M140 178H152') + holes([108, 148, 8, 12], [126, 148, 8, 12], [144, 148, 8, 12], [124, 196, 12, 10])
    + holes([232, 196, 30, 44]) + line('M247 196V240', 3) + tipi(72, 260, 84) + tipi(322, 264, 72) + marks('M130 260H200M226 264H276'),

  // Fort Vancouver: the bastion, the stockade, and the garden.
  fova: () => range('M0 170L90 156L150 164L212 116L228 102L246 110L300 160L400 170', 'M228 110L218 136L228 148L220 164M240 116L254 142L248 160')
    + ground(210) + lifted(Array.from({ length: 22 }, (_, i) => `M${142 + i * 11} 226V170L${147.5 + i * 11} 162L${153 + i * 11} 170V226Z`).join(''), 2) + marks(Array.from({ length: 21 }, (_, i) => `M${153 + i * 11} 172V224`).join(''))
    + lifted('M74 230V158H142V230Z', 5) + lifted('M66 160V122L80 112H136L150 122V160Z', 5) + lifted('M60 124L108 80L156 124Z', 5) + line('M108 80V66', 4) + marks('M66 144H150M78 176H138M78 194H138M78 212H138') + holes([78, 128, 10, 10], [103, 128, 10, 10], [128, 128, 10, 10], [100, 184, 16, 14])
    + ink('M0 226H400V274H0Z') + line('M60 274L110 234M120 274L150 234M180 274L190 234M240 274L230 234M300 274L270 234M356 274L310 234', 4, 'black')
    + [[92, 264], [152, 262], [210, 264], [268, 262], [322, 264], [130, 244], [170, 244], [210, 244], [250, 244], [290, 246]].map(([x, y]) => lifted(`M${x - 11} ${y}C${x - 14} ${y - 9} ${x - 5} ${y - 15} ${x} ${y - 11}C${x + 5} ${y - 15} ${x + 14} ${y - 9} ${x + 11} ${y}Z`, 2.4)).join(''),

  // Frederick Douglass: Cedar Hill, up its long steps.
  frdo: () => tree(74, 218, 1.05) + tree(330, 218, 1.1)
    + ink('M0 230C80 212 130 204 200 204C270 204 320 212 400 230V274H0Z')
    + house({ x: 112, y: 212, w: 176, sh: 42, bays: 5, roof: 'side', rh: 32, ch: [126, 274], door: 2 }) + lifted('M170 130L200 88L230 130Z', 4) + win(193, 106, 14, 18)
    + veranda(106, 294, 212, 42, 7) + line('M110 200H186M214 200H290', 3)
    + cut('M178 214H222L250 274H150Z') + line('M178 222H222M174 231H226M170 241H230M165 252H235M159 264H241', 5),

  // Friendship Hill: Albert Gallatin's stone house above the Monongahela.
  frhi: () => tree(66, 246, 1.15) + house({ x: 214, y: 246, w: 124, st: 1, sh: 62, bays: 3, roof: 'side', rh: 42, ch: [322], dormers: 2, door: -1 })
    + house({ x: 88, y: 246, w: 136, st: 2, sh: 52, bays: 3, roof: 'side', rh: 36, ch: [102, 210], dormers: 2 }) + marks('M94 196H112M196 186H214M94 234H108M200 238H216M238 236H256M308 194H328M284 240H300')
    + veranda(222, 334, 246, 50, 5) + lifted('M134 206L156 188L178 206Z', 3) + line('M138 206V246M174 206V246', 5) + ground(248) + steps(156, 256, 34) + cut('M144 258C140 266 130 270 122 274H196C190 268 176 264 170 258Z') + line('M140 268H180', 3) + sage(270, 268, 0.9) + sage(310, 266, 0.8),

  // Frederick Law Olmsted: Fairsted under its vines, and the great elm.
  frla: () => house({ x: 122, y: 236, w: 176, sh: 46, bays: 5, roof: 'side', rh: 40, ch: [156, 262], door: 1 })
    + [[124, 232], [136, 228], [122, 218], [134, 212], [124, 202], [136, 198], [123, 186], [133, 180], [125, 170], [135, 164], [122, 156], [214, 198], [226, 204], [230, 192], [242, 200], [246, 188], [258, 196], [262, 184], [274, 194], [278, 182], [290, 190], [294, 178], [148, 222], [150, 206], [146, 188]].map(([x, y]) => dot(x, y, 9, 'black') + dot(x, y, 7)).join('')
    + ground(236) + lifted('M310 274C322 230 316 190 304 160L282 138L312 146L324 118L336 148L364 134L340 168C334 200 340 240 354 274Z', 5)
    + lifted('M232 118C226 88 262 62 296 74C326 52 380 70 392 104C400 132 372 146 350 136C332 152 306 148 296 136C276 148 238 142 232 118Z', 5) + marks('M264 104C276 98 288 102 294 110M318 92C330 88 342 92 346 102M334 124C344 128 354 124 360 118')
    + cut('M170 238C200 246 230 250 226 260C222 268 170 268 130 274H270C300 262 290 246 190 236Z') + sage(84, 262, 1.1) + sage(116, 250, 0.8) + tree(66, 240, 0.8),

  // Gloria Dei: Old Swedes', the oldest church in Philadelphia.
  glde: () => bareTree(68, 248, 1.25) + bareTree(338, 248, 1.2) + ground(244)
    + lifted('M196 248V150L262 108L300 150V248Z', 5) + lifted('M184 154L250 104H296L318 154Z', 4) + marks('M210 138H306M226 122H302') + cut(arched(238, 222, 20, 46) + arched(274, 222, 20, 46)) + line('M248 180V222M284 180V222M238 200H258M274 200H294', 2.4)
    + lifted('M130 250V136H206V250Z', 5) + lifted('M122 140L168 106L214 140Z', 4) + lifted('M154 116V90H182V116Z', 4) + lifted('M150 92L168 62L186 92Z', 4) + line('M168 62V50', 3) + holes([163, 96, 10, 14]) + cut(arched(154, 188, 28, 34) + arched(152, 250, 32, 44)) + ink(arched(157, 250, 22, 36)) + line('M168 156V188M154 174H182', 2.6)
    + [[78, 266], [110, 262], [236, 266], [270, 262], [304, 268], [334, 262]].map(([x, y], i) => line(`M${x - 9} ${y}V${y - 18 - (i % 2) * 4}A9 9 0 0 1 ${x + 9} ${y - 18 - (i % 2) * 4}V${y}`, 8, 'black') + stone(x, y + 1, 16, 24 + (i % 2) * 4)).join(''),

  // Grant-Kohrs Ranch: the ranch house, the Flint Creek Range, and cattle.
  grko: () => range('M0 172L56 128L88 146L128 104L164 134L204 92L244 132L282 106L322 146L356 124L400 160', 'M128 112L120 136L134 150M204 100L194 126L210 146M282 114L276 136L290 150M56 136L50 154M356 132L352 150')
    + ground(196) + house({ x: 176, y: 214, w: 154, sh: 30, bays: 7, roof: 'side', rh: 20, ch: [200, 306], ww: 9 }) + veranda(208, 298, 214, 28, 5) + pine(346, 214, 54, 3)
    // Two Herefords.
    + [[112, 268, 0.95], [262, 269, 0.72]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">` + lifted('M-44 -46C-20 -52 16 -50 34 -48L46 -56L60 -52L68 -38L62 -28L50 -30L40 -18L36 0H27L25 -16C8 -10 -14 -12 -26 -16L-28 0H-37L-42 -22Z', 5) + cut('M50 -50L58 -48L64 -38L60 -32L52 -34ZM-14 -48C0 -44 14 -42 22 -48C20 -34 0 -32 -14 -48Z') + line('M46 -56C44 -64 48 -67 52 -67M58 -53C62 -60 66 -61 69 -59M-44 -44C-50 -34 -50 -26 -48 -18', 3.4) + '</g>').join('')
    + grass(66, 272, 20) + grass(196, 274, 20) + grass(334, 272, 24),

  // Hampton: the Georgian mansion and its great cupola.
  hamp: () => ground(246) + [[62, 0], [268, 0]].map(([x]) => house({ x: x + 4, y: 246, w: 62, st: 1, sh: 44, bays: 2, roof: 'side', rh: 26, door: -1 })).join('')
    + house({ x: 118, y: 248, w: 164, sh: 48, bays: 5, rh: 32, ch: [138, 262] })
    + lifted('M178 122V94H222V122Z', 4) + lifted('M172 96C176 78 190 74 200 68C210 74 224 78 228 96Z', 4) + line('M200 68V58', 3.4) + cut([184, 196, 208].map(x => arched(x, 118, 9, 18)).join(''))
    + portico(172, 228, 248, 46, 4, 20) + steps(200, 258, 50) + marks('M58 262H130M150 268H250M270 262H342'),

  // Herbert Hoover: the two-room cottage where he was born.
  heho: () => sun(92, 116, 26) + tree(322, 240, 1.35) + ground(238)
    + lifted('M118 242V174H250V242Z', 5) + lifted('M104 178L132 120H236L264 178Z', 5) + marks('M128 134H242M122 148H248M114 162H256') + ink(box(176, 98, 18, 26)) + lifted('M172 100H198V92H172Z', 2)
    + marks('M118 192H250M118 208H250M118 224H250') + wins([130, 218], 190, 20, 32) + holes([170, 188, 28, 54]) + ink(box(175, 193, 18, 49)) + dot(189, 218, 2, 'black')
    + cut('M168 244H200L214 274H154Z') + line('M164 252H204M160 264H210', 3) + pickets(44, 152, 270, 32) + pickets(220, 356, 270, 32),

  // Franklin D. Roosevelt's Springwood.
  hofr: () => tree(56, 250, 0.9) + tree(346, 250, 0.9) + ground(248)
    + lifted('M66 250V156H128V250ZM272 250V156H334V250Z', 5) + lifted('M60 160V150H134V160ZM266 160V150H340V160Z', 3) + wins([76, 104, 282, 310], 170, 14, 24) + wins([76, 104, 282, 310], 208, 14, 26)
    + lifted('M126 250V132H274V250Z', 5) + lifted('M118 136V126H282V136Z', 3) + line(Array.from({ length: 19 }, (_, i) => `M${124 + i * 8.5} 126V116`).join(''), 2.6) + line('M120 114H280', 4.4) + lifted('M144 114V92H162V114ZM238 114V92H256V114Z', 3) + dot(200, 104, 7)
    + wins([136, 160, 224, 248], 146, 14, 24) + win(192, 146, 16, 24) + wins([136, 250], 200, 14, 28)
    + cut(box(162, 188, 76, 62)) + ink(box(190, 202, 20, 48)) + line('M166 192V250M184 192V250M216 192V250M234 192V250', 6.5) + lifted('M156 194C160 182 240 182 244 194V200H156Z', 3) + line('M158 180H242', 3.4) + line(Array.from({ length: 11 }, (_, i) => `M${160 + i * 8} 180V188`).join(''), 2) + steps(200, 262, 70, 3),

  // Hopewell Furnace: the cast house, and the stack behind it.
  hofu: () => pine(62, 236, 84) + pine(340, 236, 96) + tree(312, 240, 0.8) + ground(236)
    + lifted('M212 240L220 148H274L284 240Z', 5) + marks('M222 164H240M252 176H272M218 194H236M248 206H276M220 222H242') + ink(box(234, 122, 26, 28)) + line('M238 118C228 104 246 96 238 82M256 116C262 102 252 94 262 80', 5)
    + lifted('M96 242V168L152 122L208 168V242Z', 5) + lifted('M84 176L152 116L220 176L212 184L152 132L92 184Z', 3)
    + lifted('M140 126V96H164V126Z', 4) + lifted('M134 98L152 70L170 98Z', 4) + holes([146, 102, 12, 14]) + marks('M112 178V238M128 170V188M176 170V188M192 178V238') + cut(arched(132, 242, 40, 48)) + line('M132 214H172M152 196V242', 3)
    + marks('M70 258H130M220 262H300') + wheel(268, 250, 14) + lifted('M250 236H306L300 250H256Z', 3),

  // Honouliuli: rows of tents and barracks down in the gulch.
  hono: () => cloud(120, 98, 70) + range('M0 128C50 116 90 118 128 144C156 164 176 176 200 176C228 176 250 160 280 138C318 112 360 112 400 124', 'M66 134C82 150 92 166 96 186M100 136C116 154 126 168 130 188M318 132C306 148 298 164 294 184M284 146C274 160 268 172 266 188')
    + ground(186) + line('M0 186C130 180 270 180 400 186', 4, 'black')
    + [[196, 3, 12], [218, 4, 16], [246, 4, 21]].flatMap(([y, n, s], r) => Array.from({ length: n + 2 }, (_, i) => { const x = 200 + (i - (n + 1) / 2) * s * 3.1; return lifted(`M${f1(x - s)} ${y + s * 0.3}V${f1(y - s * 0.4)}L${f1(x)} ${y - s}L${f1(x + s)} ${f1(y - s * 0.4)}V${y + s * 0.3}Z`, 3) + (r ? holes([x - s * 0.18, y - s * 0.3, s * 0.36, s * 0.6]) : ''); })).join('')
    + cabbagePalm(62, 262, 90, 20) + cabbagePalm(342, 264, 96, 21) + grass(130, 274, 18) + grass(270, 274, 18),

  // Harry S Truman: the family home on Delaware Street.
  hstr: () => tree(56, 250, 1) + ground(246)
    + lifted('M118 248V152H300V248Z', 5) + lifted('M106 156L134 112H290L312 156Z', 5) + marks('M130 128H296M120 142H304')
    + lifted('M172 152V120L210 78L248 120V152Z', 5) + win(200, 104, 20, 26) + marks('M184 138H236') + ink(box(132, 90, 16, 28) + box(272, 90, 16, 28))
    + wins([130, 156, 186, 220, 250, 276], 162, 14, 26) + veranda(100, 284, 248, 48, 7) + holes([184, 208, 20, 40]) + ink(box(188, 212, 12, 36)) + wins([124, 150, 220, 248], 210, 14, 26)
    + lifted('M296 248V130L318 92L340 130V248Z', 4) + wins([310], 142, 16, 26) + wins([310], 204, 16, 26)
    + line('M44 256H176M224 256H356M44 270H176M224 270H356', 7, 'black') + line('M44 256H176M224 256H356M44 270H176M224 270H356' + Array.from({ length: 34 }, (_, i) => 44 + i * 9.4).filter(x => x < 178 || x > 222).map(x => `M${f1(x)} 274V250`).join(''), 2.6) + lifted('M172 274V244H182V274ZM218 274V244H228V274Z', 2),

  // Hubbell Trading Post: a Churro ram, and the stone post.
  hutr: () => sun(96, 112, 26) + cloud(230, 98, 70) + range('M0 180L84 176L100 158H190L206 178L400 172', 'M110 166V174M130 164V174M156 164V174M178 166V174')
    + ground(208) + lifted('M190 226V164H346V226Z', 5) + lifted('M182 168V156H354V168Z', 3) + marks('M196 180H214M240 176H256M322 180H338M200 214H212M276 216H296') + wins([222, 316], 184, 16, 20) + holes([264, 180, 24, 46]) + ink(box(269, 186, 14, 40)) + line([200, 224, 248, 304, 328].map(x => `M${x} 172H${x + 5}`).join(''), 4, 'black')
    // The ram: long fleece and two pairs of horns.
    + lifted('M72 232C66 206 84 192 108 194C130 188 150 190 158 200L168 184C176 176 192 178 198 188L206 204L200 212L186 210C184 222 180 232 176 240L174 246H164V268H154V250H100V268H90V248H78Z', 6)
    + marks('M90 210C94 220 92 230 96 240M106 206C110 218 108 230 112 242M122 204C126 216 124 230 128 242M138 204C142 216 140 230 144 242M154 208C158 218 156 228 160 238') + dot(190, 194, 2.4, 'black')
    + line('M174 182C168 158 174 142 188 134M182 180C184 160 192 148 204 146M172 186C156 176 148 188 156 198C162 204 170 200 170 194', 9, 'black') + line('M174 182C168 158 174 142 188 134M182 180C184 160 192 148 204 146M172 186C156 176 148 188 156 198C162 204 170 200 170 194', 5)
    + sage(238, 268, 0.9) + sage(326, 266, 1),

  // James A. Garfield: Lawnfield, and the porch he campaigned from.
  jaga: () => tree(342, 250, 0.95) + ground(246)
    + lifted('M88 248V146H306V248Z', 5) + lifted('M76 150L106 108H290L318 150Z', 5) + marks('M100 122H296M90 136H308') + [118, 268].map(x => ink(box(x, 84, 18, 28)) + lifted(box(x - 3, 82, 24, 7), 1.5)).join('')
    + [[150, 1], [230, 1]].map(([x]) => lifted(`M${x - 26} 150V126L${x} 92L${x + 26} 126V150Z`, 4) + win(x - 8, 118, 16, 24)).join('')
    + wins([100, 130, 160, 190, 220, 250, 280], 160, 13, 26) + wins([104, 134, 166, 244, 274], 208, 14, 28) + holes([200, 206, 22, 42]) + ink(box(204, 210, 14, 38))
    + veranda(78, 316, 248, 50, 9) + line('M82 234H194M228 234H312', 3.4) + line(Array.from({ length: 14 }, (_, i) => `M${88 + i * 8} 234V248`).join('') + Array.from({ length: 10 }, (_, i) => `M${232 + i * 8} 234V248`).join(''), 2) + steps(211, 260, 34) + tree(58, 258, 0.7),

  // John Fitzgerald Kennedy: the house on Beals Street.
  jofi: () => ground(246) + lifted('M126 248V136H262V248Z', 5) + lifted('M112 142L194 76L276 142Z', 5) + marks('M130 134H258M144 122H244') + lifted('M172 128V104L194 86L216 104V128Z', 3) + win(185, 104, 18, 20) + ink(box(236, 82, 16, 34))
    + marks('M126 154H262M126 168H262M126 182H262') + wins([140, 184, 228], 150, 18, 30) + veranda(120, 268, 248, 48, 4) + holes([140, 208, 24, 40]) + ink(box(145, 213, 14, 35)) + wins([184, 218], 210, 22, 28) + line('M172 238H264', 3) + steps(152, 260, 34, 4)
    + tree(322, 264, 1.45) + lampPost(78, 262, 118) + marks('M190 262H280'),

  // John Muir: the house in Martinez, with his two palms.
  jomu: () => range('M0 208C60 190 100 184 150 190H260C310 184 350 196 400 208', '') + ground(238)
    + house({ x: 120, y: 240, w: 160, sh: 46, bays: 5, rh: 26, ch: [142, 258] }) + lifted('M182 124V98H218V124Z', 4) + lifted('M176 100L200 82L224 100Z', 3) + wins([188, 202], 104, 9, 14) + veranda(162, 238, 240, 44, 4) + steps(200, 252, 34)
    + cabbagePalm(80, 250, 158, 30) + cabbagePalm(324, 250, 166, 31) + marks('M56 262H130M260 262H340') + sage(124, 262, 0.7) + sage(276, 262, 0.7),

  // Knife River: an earthlodge.
  knri: () => sun(100, 114, 26) + cloud(236, 104, 66) + ink('M0 226H400V274H0Z') + line('M0 210C40 204 70 210 100 206', 4)
    + lifted('M62 246C66 206 96 168 142 150C176 138 224 138 258 150C304 168 334 206 338 246Z', 6)
    + marks('M92 214C98 200 108 190 118 182M130 172C140 164 150 160 162 156M240 156C254 160 264 166 272 172M286 184C296 192 304 202 308 214M88 234H112M288 234H314M136 196H152M250 196H266M118 218H134M268 218H284')
    + line('M182 142L190 126M200 140V122M218 142L210 126', 5) + line('M196 114C186 104 204 98 196 86', 4)
    // The covered entry.
    + lifted('M164 252V192L172 184H228L236 192V252Z', 5) + marks('M170 194H230') + cut(box(180, 202, 40, 50)) + line('M174 204V250M226 204V250', 4) + line('M190 202V250M200 202V250M210 202V250', 1.8)
    + ground(248) + grass(68, 272, 28) + grass(106, 274, 22) + grass(300, 272, 24) + grass(336, 272, 30) + marks('M170 262H230'),

  // Lincoln Home: Eighth and Jackson, Springfield.
  liho: () => tree(334, 246, 1.25) + house({ x: 92, y: 238, w: 200, sh: 56, bays: 5, roof: 'side', rh: 28, ch: [112, 272], ww: 18 })
    // Shutters, eaves, and boards.
    + marks('M96 186H288M96 176H104M96 218H104M280 218H288') + line([112, 152, 192, 232, 272].map(x => `M${x - 14} 142V171M${x + 14} 142V171`).join('') + [112, 152, 232, 272].map(x => `M${x - 14} 198V227M${x + 14} 198V227`).join(''), 4, 'black')
    + lifted('M174 194V186H210V194Z', 2) + ink('M0 236H400V274H0Z') + lifted('M44 262V238H352V262Z', 3) + marks('M60 250H90M110 256H140M260 248H290M310 256H340M90 244H110M236 256H252') + line(Array.from({ length: 35 }, (_, i) => `M${46 + i * 9} 238V222`).join(''), 3) + line('M44 224H176M208 224H352', 3) + cut(box(176, 216, 32, 58)) + steps(192, 262, 26, 5) + ink('M160 262H224V274H160Z'),

  // Longfellow House, once Washington’s headquarters, in Cambridge.
  long: () => tree(60, 250, 1.1) + tree(342, 250, 1.1) + ground(246)
    + house({ x: 104, y: 246, w: 192, sh: 54, bays: 5, rh: 30, ch: [136, 264], ww: 15 }) + lifted('M170 144L200 116L230 144Z', 4) + line('M166 146V244M234 146V244M108 146V244M292 146V244', 8, 'black') + line('M168 146V244M232 146V244M110 146V244M290 146V244', 5.4)
    + line('M144 106H256', 4) + line(Array.from({ length: 12 }, (_, i) => `M${148 + i * 9.4} 106V114`).join(''), 2.4) + lifted('M184 200L200 190L216 200Z', 2) + lifted('M80 246V204H104V246ZM296 246V204H320V246Z', 3) + holes([84, 210, 16, 36], [300, 210, 16, 36]) + line('M76 202H104M296 202H324', 4)
    + cut('M186 248H214L232 274H168Z') + line('M182 256H218M176 266H224', 3) + sage(130, 262, 0.7) + sage(268, 262, 0.7),

  // Tenement Museum: 97 Orchard Street and its fire escapes.
  loea: () => ink('M0 96H92V274H0ZM308 88H400V274H308Z') + wins([52, 72], 112, 12, 22) + wins([52, 72], 152, 12, 22) + wins([52, 72], 192, 12, 22) + wins([318, 338], 106, 12, 22) + wins([318, 338], 146, 12, 22) + wins([318, 338], 186, 12, 22)
    + lifted('M104 262V84H296V262Z', 6) + lifted('M96 88V74H304V88Z', 3) + marks('M112 80H288') + cut([118, 154, 226, 262].flatMap(x => [96, 140, 184].map(y => arched(x, y + 26, 18, 28))).join('')) + line([118, 154, 226, 262].flatMap(x => [96, 140, 184].map(y => `M${x} ${y + 13}H${x + 18}`)).join(''), 2.4)
    // Balconies, rails, and ladders.
    + [128, 172, 216].map(y => lifted(box(144, y - 2, 112, 6), 3) + line(`M144 ${y - 16}H256`, 6, 'black') + line(`M144 ${y - 16}H256` + Array.from({ length: 13 }, (_, i) => `M${146 + i * 9} ${y}V${y - 16}`).join(''), 2.6)).join('')
    + line('M186 130L214 170M214 174L186 214', 13, 'black') + line('M182 130L210 170M192 130L220 170M208 174L180 214M218 174L190 214', 2.8) + line('M188 138H198M194 147H204M201 157H211M202 182H212M196 192H206M190 202H200', 2.4)
    + holes([116, 228, 72, 34], [212, 228, 72, 34]) + ink(box(122, 234, 26, 22) + box(154, 234, 28, 22) + box(218, 234, 26, 22) + box(250, 234, 28, 22)) + ink('M0 260H400V274H0Z') + marks('M50 267H350'),

  // Maggie L. Walker: her house in Jackson Ward.
  mawa: () => ink('M0 122H92V274H0ZM308 114H400V274H308Z') + wins([52, 72], 142, 12, 24) + wins([52, 72], 190, 12, 24) + wins([318, 338], 136, 12, 24) + wins([318, 338], 184, 12, 24)
    + lifted('M106 252V96H294V252Z', 6) + lifted('M98 100V86H302V100Z', 3) + line(Array.from({ length: 14 }, (_, i) => `M${108 + i * 14} 94V104`).join(''), 4, 'black')
    + cut([122, 166, 210, 254].map(x => arched(x, 160, 24, 44)).join('')) + line([122, 166, 210, 254].map(x => `M${x} 140H${x + 24}M${x + 12} 118V160`).join(''), 2.4)
    + holes([116, 196, 168, 56]) + ink(box(128, 204, 20, 48) + box(162, 208, 22, 30) + box(196, 208, 22, 30) + box(232, 208, 22, 30)) + marks('M138 204V252')
    // The striped awning.
    + lifted('M106 174H294L310 200H90Z', 4) + cut([118, 146, 174, 202, 230, 258].map(x => { const a = (v: number) => f1(200 + (v - 200) * 1.17); return `M${x} 176H${x + 14}L${a(x + 14)} 200H${a(x)}Z`; }).join('')) + line('M90 200H310', 4)
    + line('M106 202V254M160 202V254M240 202V254M294 202V254', 5) + line('M162 240H292', 3.4) + ink('M0 252H400V274H0Z') + steps(138, 268, 34, 3) + marks('M200 262H280'),

  // Manzanar: the cemetery monument below the Sierra.
  manz: () => range('M0 156L40 126L70 142L104 98L132 120L158 88L184 116L222 94L252 124L286 96L318 130L352 108L400 146', 'M104 108L96 132L108 146M158 98L150 126L164 144M222 104L214 128L228 142M286 106L278 130L292 146M352 118L346 138M70 152L64 166')
    + line('M0 196C120 190 280 190 400 196', 5, 'black') + ground(210)
    + lifted('M172 252V240H180V230H220V240H228V252Z', 4) + lifted('M182 232L188 126L200 112L212 126L218 232Z', 6)
    + line('M194 130L190 224M206 130L210 224', 2.6, 'black')
    + line('M76 254V228M118 250V226M282 250V226M324 254V228M76 236L118 233M282 233L324 236', 4.6, 'black') + sage(148, 266, 0.7) + sage(252, 266, 0.7) + sage(56, 272, 0.8) + sage(344, 272, 0.8) + marks('M160 262H240'),

  // Martin Van Buren: Lindenwald and its Italian tower.
  mava: () => tree(60, 250, 1) + ground(248)
    + lifted('M254 250V96H292V250Z', 5) + lifted('M248 100V90H298V100Z', 3) + lifted('M252 90L273 68L294 90Z', 3) + cut(arched(261, 128, 10, 24) + arched(275, 128, 10, 24)) + wins([264], 150, 18, 28)
    + house({ x: 100, y: 250, w: 164, sh: 50, bays: 5, roof: 'side', rh: 30, ch: [116], ww: 14 }) + lifted('M150 152L182 96L214 152Z', 4) + marks('M158 150H206') + cut(arched(172, 146, 20, 30)) + line('M182 116V146M172 132H192', 2.2)
    + veranda(158, 206, 250, 46, 4) + steps(182, 260, 36) + tree(334, 252, 0.95) + marks('M70 266H130M230 266H310'),

  // Mary McLeod Bethune Council House: the row house on Vermont Avenue.
  mamc: () => ink('M0 132H112V274H0ZM288 126H400V274H288Z') + marks('M0 144H112M288 138H400') + wins([54, 82], 156, 14, 28) + wins([54, 82], 204, 14, 28) + wins([300, 328], 150, 14, 28) + wins([300, 328], 200, 14, 28)
    + lifted('M120 254V132H280V254Z', 6) + lifted('M116 136L132 82H268L284 136Z', 5) + line('M134 78H266', 4) + marks('M128 124H272')
    + [156, 244].map(x => lifted(`M${x - 16} 130V104L${x} 90L${x + 16} 104V130Z`, 3) + win(x - 8, 104, 16, 22)).join('')
    // The bay, three sides and two floors.
    + lifted('M196 252V132L208 122H258L270 132V252Z', 4) + marks('M210 134V252M256 134V252M196 190H270') + wins([223], 144, 20, 34) + wins([223], 202, 20, 34) + holes([200, 146, 7, 32], [259, 146, 7, 32], [200, 204, 7, 32], [259, 204, 7, 32])
    + win(142, 144, 20, 34) + cut(arched(136, 240, 32, 48)) + ink(arched(141, 240, 22, 40)) + marks('M152 206V240') + ink('M0 252H400V274H0Z') + steps(152, 264, 32, 5) + lampPost(100, 266, 92) + marks('M200 262H280M310 262H350'),

  // Minidoka: folded cranes over the sagebrush, and the fence.
  miin: () => lowSun(200, 128, 34) + ink('M0 210C100 202 300 202 400 210V274H0Z')
    + [[104, 116, 1.15], [292, 104, 1.05], [252, 168, 0.8], [140, 178, 0.75]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">` + lifted('M-4 6L-30 -28L2 -8L22 -38L18 4L10 14Z', 4) + lifted('M-4 6L-44 -4L-14 12L10 14Z', 3) + lifted('M10 14L38 -12L50 -8L40 -4L20 16L-4 18Z', 3) + marks('M2 -8L6 12M-18 4L6 12') + '</g>').join('')
    + line('M48 234V198M104 230V196M160 228V194M240 228V194M296 230V196M352 234V198M44 208H356M44 220H356', 9, 'black') + line('M48 236V198M104 234V196M160 232V194M240 232V194M296 234V196M352 236V198', 5) + line('M44 208H356M44 220H356', 2.4)
    + sage(78, 264, 1.1) + sage(140, 268, 0.85) + sage(204, 262, 1) + sage(262, 270, 0.8) + sage(322, 264, 1.15),

  // Minuteman Missile: Delta-09, asleep under the prairie.
  mimi: () => cloud(66, 106, 60) + cloud(260, 96, 70) + sun(320, 136, 18)
    + ink('M0 160C120 154 280 154 400 160V274H0Z') + line('M60 162V138M96 160V138M268 160V138M304 160V138M340 162V138M54 142H100M262 142H346M54 150H100M262 150H346', 3)
    + cut('M158 160H242V274H158Z') + lifted('M96 162V150H160V162Z', 4) + line('M166 160V274M234 160V274', 4)
    + ink('M182 274V204C182 184 192 172 200 164C208 172 218 184 218 204V274Z') + marks('M184 206H216M182 232H218M182 238H218M190 190H210') + star(200, 220, 7).replace('white', 'black')
    + line('M166 196H180M220 196H234M166 246H180M220 246H234', 3)
    + marks('M60 184H92M108 200H140M54 222H84M100 240H138M66 260H110M264 182H300M320 198H346M258 220H290M308 236H344M264 258H310'),

  // New Philadelphia: the open ground where the town stood, and its streets.
  neph: () => sun(296, 118, 26) + cloud(66, 104, 74) + cloud(150, 136, 60)
    + tree(66, 196, 0.6) + tree(92, 194, 0.48) + tree(336, 194, 0.6) + tree(312, 192, 0.44) + ink('M0 192C110 182 290 182 400 192V274H0Z')
    // The town plat: blocks and streets, drawn in the grass.
    + line('M150 194L70 274M182 192L152 274M218 192L248 274M250 194L330 274M124 212H276M104 236H296M76 260H324', 5, 'black') + line('M166 194L112 274M200 192V274M234 194L288 274', 2.2, 'black') + grass(52, 270, 26) + grass(348, 270, 28) + grass(330, 226, 16) + grass(74, 224, 16),

  // Nicodemus: the township hall.
  nico: () => tree(330, 246, 1.2) + ground(242)
    + lifted('M106 246V160H288V246Z', 5) + lifted('M92 164L200 96L304 164Z', 5) + marks('M112 162H282M132 150H262') + marks('M112 176H132M168 172H186M240 178H260M112 208H124M264 212H282M112 234H130M250 236H272M156 232H172')
    + wins([122, 152, 226, 256], 186, 18, 34) + holes([182, 188, 32, 58]) + ink(box(187, 194, 10, 52) + box(199, 194, 10, 52)) + holes([170, 124, 60, 16]) + line('M178 132H222', 3.4) + steps(198, 256, 42)
    + flag(66, 140, 120, 36) + grass(96, 272, 20) + grass(280, 272, 22) + grass(312, 270, 18),

  // Ninety Six: the Star Fort.
  nisi: () => sun(312, 112, 24) + pine(62, 194, 86) + pine(94, 192, 64) + pine(344, 192, 74) + ink('M0 190C100 180 300 180 400 190V274H0Z')
    + lifted('M96 194L102 120H142L148 194Z', 4) + marks('M102 136H142M100 152H144M100 168H146M98 184H146') + lifted('M92 122V104H152V122Z', 4) + line('M98 104V92M146 104V92', 4) + lifted('M88 94L122 74L156 94Z', 3)
    // The star's walls, from above.
    + cut('M200 196L224 212L286 204L262 224L326 238L262 246L276 270L212 256L170 274L158 254L84 262L120 240L70 224L136 220L128 202L176 212Z') + ink('M200 204L220 220L262 214L246 228L292 238L248 242L256 260L210 248L176 262L166 246L112 252L138 238L98 228L148 226L144 212L178 220Z')
    + cut('M200 214L214 226L238 224L230 232L260 238L236 238L240 250L210 242L180 252L172 240L140 244L152 236L128 230L160 230L160 220L182 226Z') + cannon(296, 212, 0.5, -1),

  // Pu'ukohola Heiau: the great stone platform above the sea.
  puhe: () => sun(84, 122, 26) + range('M0 220C80 200 160 176 240 150C300 130 350 120 400 118', 'M300 146C316 150 330 150 344 148')
    + ink('M0 226C60 208 110 196 150 196H330C360 200 380 204 400 206V274H0Z')
    + lifted('M96 208L112 156H316L334 208Z', 6) + lifted('M118 158V146H152V156H300V146H314V158Z', 3)
    + marks('M108 172H130M144 170H168M184 174H206M222 170H248M262 174H284M296 172H314M104 188H122M136 186H158M174 190H198M212 186H236M250 190H272M288 188H318M116 200H140M156 202H180M196 200H220M238 202H262M280 202H306')
    + sea(240) + cut('M0 238C60 230 120 240 180 234C250 228 320 238 400 230V236C320 244 250 234 180 240C120 246 60 236 0 244Z') + cabbagePalm(346, 238, 72, 17) + cabbagePalm(62, 244, 60, 15),

  // Saint Croix Island: the island in the river, and the ship that came in 1604.
  sacr: () => sun(306, 114, 24) + gull(94, 110, 0.9) + ink('M0 188C60 178 110 184 150 188H400V214H0Z') + line('M0 204H400', 7, 'black')
    + ink('M0 214H400V274H0Z') + lifted('M182 226C196 208 220 204 244 204C280 202 316 206 334 226Z', 4) + [204, 222, 242, 262, 282, 300, 316].map((x, i) => pine(x, 212, [36, 50, 44, 60, 48, 54, 38][i], 3)).join('') + marks('M200 220H230M260 218H300')
    // The ship.
    + lifted('M58 224L66 252H142L158 216L136 222H82Z', 5) + marks('M72 236H146') + line('M88 222V130M118 222V116M146 220V150M154 218L176 202', 7, 'black') + line('M88 222V130M118 222V116M146 220V150M154 218L176 202', 3.4)
    + lifted('M70 172C74 160 74 150 72 142H104C108 152 108 162 104 172ZM72 206C76 194 76 186 72 178H106C110 188 110 198 106 206ZM100 162C104 148 104 138 102 128H136C140 140 140 152 136 162ZM98 206C104 192 104 180 100 168H138C142 182 142 194 138 206ZM138 200L146 160L160 194Z', 3) + lifted('M118 114L134 109L118 104Z', 2)
    + line('M54 262q7 -6 14 0t14 0t14 0t14 0t14 0M180 250q7 -6 14 0t14 0t14 0M260 244q7 -6 14 0t14 0t14 0M220 264q7 -6 14 0t14 0t14 0t14 0', 3.8, 'black'),

  // Sagamore Hill: Theodore Roosevelt's shingled house at Oyster Bay.
  sahi: () => tree(342, 250, 1) + ground(246)
    + lifted('M96 248V152H304V248Z', 5) + lifted('M82 156L112 106H288L318 156Z', 5) + marks('M108 120H292M98 134H302') + ink(box(132, 78, 18, 32) + box(252, 78, 18, 32))
    + lifted('M96 176V140L136 88L176 140V176Z', 5) + marks('M108 138H164M104 150H168') + win(127, 108, 18, 22) + wins([112, 146], 156, 16, 20) + lifted('M222 154V126L248 98L274 126V154Z', 4) + win(239, 120, 18, 24)
    + marks('M184 166H300M184 178H300') + wins([194, 226, 262], 162, 15, 24)
    + holes([90, 200, 220, 48]) + ink(box(108, 208, 16, 40) + box(144, 208, 16, 40) + box(182, 206, 24, 42) + box(226, 208, 16, 40) + box(262, 208, 16, 40)) + veranda(78, 322, 248, 54, 9) + line('M82 234H176M212 234H318', 3.6) + steps(194, 260, 36) + tree(58, 258, 0.75) + sage(270, 268, 0.8),

  // Saugus Iron Works: the forge wheels on the river.
  sair: () => tree(66, 196, 1.05) + tree(336, 196, 0.95) + ink('M0 196H400V236H0Z')
    + lifted('M164 218V146H314V218Z', 5) + lifted('M150 150L182 96H296L328 150Z', 5) + marks('M174 112H304M164 126H314M158 138H322M164 164H314M164 180H314M164 196H314') + lifted('M216 98V70H250V98Z', 4) + wins([252, 284], 164, 16, 22) + line('M226 62C218 52 236 48 230 38', 4)
    // The waterwheel and its flume.
    + dot(138, 204, 49, 'black') + `<circle cx="138" cy="204" r="42" fill="none" stroke="white" stroke-width="6"/><circle cx="138" cy="204" r="30" fill="none" stroke="white" stroke-width="3.4"/>`
    + line(Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return `M${f1(138 + Math.cos(a) * 30)} ${f1(204 + Math.sin(a) * 30)}L${f1(138 + Math.cos(a + 0.16) * 45)} ${f1(204 + Math.sin(a + 0.16) * 45)}`; }).join(''), 5) + line('M138 174V234M108 204H168M117 183L159 225M159 183L117 225', 4) + dot(138, 204, 7)
    + lifted('M48 158L136 150V158L48 168Z', 4) + line('M70 168V206M100 164V176', 5) + sea(236) + line('M100 240C112 246 164 246 178 240', 4, 'black'),

  // San Juan: El Morro on its headland, and a sentry box.
  saju: () => sun(292, 92, 24) + gull(250, 130, 0.9) + flag(190, 62, 60, 42) + sea(232)
    + lifted('M0 128L150 120H232V148H276V178H316V206L330 236H0Z', 5) + lifted('M118 122V106H226V122Z', 3) + marks('M0 140H232M0 160H276M0 184H316M150 126V138M190 126V138') + cut([164, 184, 204].map(x => box(x, 118, 8, 6)).join('') + [244, 260].map(x => box(x, 146, 8, 6)).join('') + [284, 300].map(x => box(x, 176, 8, 6)).join(''))
    + holes([172, 168, 12, 10], [208, 168, 12, 10], [250, 192, 12, 10], [176, 198, 12, 10]) + marks('M140 216H170M200 212H240M270 218H300')
    + lifted('M0 246V178H62V170H122V178H132L120 250Z', 5) + lifted('M66 172V116H118V172Z', 5) + lifted('M58 120C62 94 80 88 92 80C104 88 122 94 126 120Z', 5) + dot(92, 74, 6) + cut(arched(82, 168, 20, 36)) + holes([70, 128, 6, 12], [108, 128, 6, 12]) + marks('M62 126H122M40 194H118M50 212H80M94 212H122M44 230H70M84 230H118'),

  // Sand Creek: cottonwoods on the empty prairie, at sundown.
  sand: () => lowSun(200, 168, 46)
    + ink('M0 200C100 194 300 194 400 200V274H0Z') + bareTree(94, 214, 1.15) + bareTree(130, 208, 0.7) + bareTree(312, 212, 1.05) + bareTree(280, 208, 0.62) + bareTree(338, 208, 0.7)
    + cut('M0 222C60 214 110 232 170 226C230 220 260 238 320 230C350 226 380 230 400 232V240C360 238 330 242 300 244C250 246 220 232 170 236C120 240 60 226 0 232Z') + grass(66, 268, 26) + grass(120, 270, 20) + grass(200, 268, 22) + grass(262, 272, 20) + grass(334, 268, 28),

  // Saint Paul's: the fieldstone church in Mount Vernon.
  sapa: () => bareTree(64, 250, 1.45) + bareTree(342, 250, 1.35) + ground(246)
    + lifted('M190 250V152L262 114L310 152V250Z', 4) + lifted('M180 158L214 112H292L322 158Z', 4) + marks('M206 126H300M196 142H312') + cut(arched(222, 222, 20, 46) + arched(260, 222, 20, 46)) + line('M232 180V222M270 180V222M222 202H242M260 202H280', 2.4)
    + lifted('M122 252V126H198V252Z', 5) + marks('M128 144H142M168 138H190M128 172H140M180 168H192M126 206H140M178 200H194M128 232H142M180 226H194') + lifted('M114 130V120H206V130Z', 3) + lifted('M136 120V90H184V120Z', 4) + cut(arched(144, 116, 12, 20) + arched(164, 116, 12, 20)) + lifted('M130 92L160 58L190 92Z', 4) + line('M160 58V46', 3.4)
    + cut(arched(148, 184, 24, 34) + arched(144, 250, 32, 46)) + ink(arched(149, 250, 22, 38)) + line('M160 154V184M148 170H172', 2.4)
    + [[84, 268], [112, 264], [222, 266], [252, 262], [286, 268], [318, 264]].map(([x, y], i) => line(`M${x - 9} ${y}V${y - 18 - (i % 2) * 4}A9 9 0 0 1 ${x + 9} ${y - 18 - (i % 2) * 4}V${y}`, 8, 'black') + stone(x, y + 1, 16, 24 + (i % 2) * 4)).join(''),

  // Springfield Armory: the Main Arsenal's clock tower.
  spar: () => ground(246) + house({ x: 58, y: 248, w: 118, st: 3, sh: 32, bays: 5, roof: 'side', rh: 20, door: -1, ww: 11 }) + house({ x: 224, y: 248, w: 118, st: 3, sh: 32, bays: 5, roof: 'side', rh: 20, door: -1, ww: 11 })
    + lifted('M168 250V126H232V250Z', 6) + lifted('M160 130V120H240V130Z', 3) + lifted('M174 120V84H226V120Z', 4) + lifted('M166 88V80H234V88Z', 2) + dot(200, 104, 13, 'black') + dot(200, 104, 9.6) + line('M200 104V97M200 104L205 107', 2.6, 'black')
    + cut(arched(190, 172, 20, 32) + arched(186, 250, 28, 42)) + ink(arched(191, 250, 18, 35)) + line('M200 142V172M190 158H210', 2.4) + marks('M168 184H232') + win(191, 188, 18, 12) + line('M80 262H150M250 262H320', 3.8, 'black'),

  // Steamtown: an engine under steam.
  stea: () => line('M122 104C108 96 114 78 130 82C132 66 156 62 164 76C180 64 202 74 198 90C216 84 230 98 218 110', 6) + line('M232 96C246 88 262 94 260 106C276 102 288 112 280 122', 5)
    + ink('M0 250H400V274H0Z') + marks('M40 260H360') + line(Array.from({ length: 14 }, (_, i) => `M${50 + i * 24} 264V274`).join(''), 6, 'black')
    + lifted('M250 236V140H326V236Z', 5) + lifted('M240 144V132H340V144Z', 3) + holes([262, 154, 22, 26], [294, 154, 20, 26])
    + lifted('M96 212V154H254V212Z', 5) + marks('M130 156V210M168 156V210M206 156V210') + lifted('M80 214V152H100V214Z', 4) + dot(90, 183, 5, 'black')
    + lifted('M112 156V126H104V116H138V126H130V156Z', 4) + lifted('M156 156C156 138 180 138 180 156ZM206 156C206 142 228 142 228 156Z', 3) + lifted('M80 152V134H98V152Z', 3) + dot(89, 143, 4, 'black')
    + lifted('M74 236V212H330V236Z', 3) + lifted('M76 212L52 252H92V236Z', 4) + marks('M74 224L64 248M82 226L78 248')
    + [142, 188, 234].map(x => wheel(x, 230, 20)).join('') + wheel(98, 238, 11) + wheel(292, 238, 11) + line('M142 236H234', 8, 'black') + line('M118 230H142M142 236H234', 4.6),

  // Thomas Cole: Cedar Grove's porch, looking to the Catskills.
  thco: () => sun(92, 120, 22) + range('M0 186C40 160 70 140 104 134C136 128 156 146 184 142C220 128 262 140 300 150C340 156 370 170 400 180', 'M104 142C100 156 88 166 84 180M112 144C120 156 132 164 136 178')
    + ground(236) + house({ x: 158, y: 240, w: 164, sh: 48, bays: 5, roof: 'side', rh: 38, ch: [174, 306], dormers: 2 }) + veranda(146, 334, 240, 46, 8) + line('M150 226H224M256 226H330', 3) + line(Array.from({ length: 9 }, (_, i) => `M${154 + i * 8} 226V240M${260 + i * 8} 226V240`).join(''), 1.8) + steps(240, 252, 32)
    // His easel on the lawn.
    + line('M82 268L104 200L126 268M104 200V262', 8, 'black') + lifted('M76 240V194H132V240Z', 4) + cut(box(82, 200, 44, 34)) + ink('M82 234V222L98 208L108 218L116 212L126 224V234Z') + line('M82 270L88 244M126 270L120 244M74 244H134', 4.4, 'black') + marks('M180 264H300'),

  // Theodore Roosevelt Birthplace: the brownstone on East 20th Street.
  thrb: () => ink('M0 104H98V274H0ZM302 98H400V274H302Z') + wins([52, 76], 120, 13, 24) + wins([52, 76], 164, 13, 24) + wins([52, 76], 208, 13, 24) + wins([312, 336], 114, 13, 24) + wins([312, 336], 158, 13, 24) + wins([312, 336], 204, 13, 24)
    + lifted('M112 258V96H288V258Z', 6) + lifted('M104 100V88H296V100Z', 3) + lifted('M108 90L120 70H280L292 90Z', 3) + line(Array.from({ length: 11 }, (_, i) => `M${120 + i * 16} 96V104`).join(''), 4, 'black')
    + [130, 188, 246].map(x => win(x, 112, 24, 32) + line(`M${x - 4} 109H${x + 28}`, 4, 'black')).join('') + [130, 188].map(x => win(x, 160, 24, 38)).join('') + win(246, 160, 24, 38) + line('M126 202H278', 4.6, 'black') + line('M126 198H278', 3)
    + win(130, 214, 24, 34) + win(188, 214, 24, 34) + cut(box(238, 206, 36, 36)) + ink(box(244, 212, 24, 30)) + marks('M256 212V240') + lifted(box(232, 200, 48, 6), 2)
    + ink('M0 256H400V274H0Z') + steps(256, 262, 40, 4) + line('M232 262V236M280 262V236', 8, 'black') + line('M232 262V236M280 262V236', 4) + marks('M60 264H190'),

  // Theodore Roosevelt Inaugural: the Wilcox house in Buffalo.
  thri: () => tree(58, 252, 0.95) + tree(344, 252, 0.95) + ground(246)
    + lifted('M96 248V134H304V248Z', 5) + lifted('M84 138L116 104H284L316 138Z', 4) + marks('M108 116H292') + ink(box(120, 82, 16, 26) + box(264, 82, 16, 26)) + wins([104, 282], 152, 14, 26) + wins([104, 282], 204, 14, 28)
    + holes([124, 146, 152, 102]) + ink(box(136, 154, 16, 28) + box(168, 154, 16, 28) + box(216, 154, 16, 28) + box(248, 154, 16, 28) + box(136, 204, 16, 34) + box(168, 204, 16, 34) + box(216, 204, 16, 34) + box(248, 204, 16, 34) + box(191, 198, 18, 50)) + line('M124 190H276', 3.4)
    + portico(120, 280, 248, 106, 6, 42) + dot(200, 120, 8, 'black') + dot(200, 120, 4) + steps(200, 262, 130, 3) + flag(326, 152, 90, 28),

  // Thomas Stone: Haberdeventure, five parts in an arc.
  thst: () => tree(60, 236, 0.9) + sun(330, 112, 20) + ground(236)
    + [[54, 60], [286, 60]].map(([x, w]) => house({ x, y: 242, w, st: 1, sh: 40, bays: 2, roof: 'side', rh: 30, ch: [x + (x < 200 ? 8 : 52)], door: 1 })).join('') + lifted('M114 242V214H142V242ZM258 242V214H286V242Z', 3) + lifted('M108 218L118 200H142V218ZM292 218L282 200H258V218Z', 3) + holes([122, 222, 12, 20], [266, 222, 12, 20])
    + house({ x: 138, y: 244, w: 124, st: 1, sh: 62, bays: 3, roof: 'side', rh: 62, ch: [150, 250], dormers: 2, ww: 17 }) + marks('M138 198H168M232 198H262') + steps(200, 254, 30) + pickets(46, 160, 272, 20) + pickets(240, 356, 272, 20),

  // Touro Synagogue, Newport.
  tosy: () => tree(58, 250, 1) + tree(344, 250, 1) + ground(246)
    + lifted('M98 248V130H302V248Z', 6) + lifted('M84 134L122 92H278L316 134Z', 5) + marks('M114 106H286M100 120H300') + lifted('M90 136V128H310V136Z', 2) + marks('M98 188H302')
    + cut([112, 146, 191, 236, 270].map(x => arched(x, 180, 20, 36)).join('') + [112, 270].map(x => arched(x, 238, 20, 38)).join('')) + line([112, 146, 191, 236, 270].map(x => `M${x + 10} 144V180M${x} 164H${x + 20}`).join('') + [112, 270].map(x => `M${x + 10} 200V238M${x} 220H${x + 20}`).join(''), 2.4)
    + cut(box(152, 196, 96, 52)) + ink(arched(187, 248, 26, 44)) + marks('M200 206V248') + portico(154, 246, 248, 44, 4, 24) + steps(200, 260, 76, 3) + line('M44 268H140M260 268H356', 3.6, 'black'),

  // Tuskegee Airmen: a P-51 over the hangars at Moton Field.
  tuai: () => cloud(286, 172, 56) + ground(236)
    + [[74, 0], [230, 0]].map(([x]) => lifted(`M${x} 242V206C${x + 20} 184 ${x + 76} 184 ${x + 96} 206V242Z`, 5) + holes([x + 16, 210, 64, 32]) + line(`M${x + 32} 210V242M${x + 48} 210V242M${x + 64} 210V242`, 3)).join('')
    + lifted('M182 242V190H218V242Z', 4) + lifted('M174 194V174H226V194Z', 4) + holes([180, 178, 12, 11], [195, 178, 11, 11], [209, 178, 11, 11], [193, 218, 14, 24]) + marks('M60 258H150M180 260H250M280 258H340')
    // The Mustang, climbing.
    + '<g transform="translate(202 116) rotate(-10) scale(1.08)">' + lifted('M-104 4C-80 -8 -50 -12 -24 -14C-18 -26 6 -28 16 -14C46 -14 78 -10 92 0L96 4L92 8C70 16 40 18 16 18C10 26 -4 28 -10 18C-40 16 -80 12 -104 4Z', 6) + lifted('M-100 2L-112 -28H-98L-76 -6Z', 4) + lifted('M-92 4L-108 12H-96L-74 8Z', 2) + cut('M-18 -14C-14 -22 4 -23 10 -14Z') + line('M-6 -21V-14', 2.6) + lifted('M-24 4L-46 34H-30L26 6Z', 4)
    + line('M97 -24V30', 7, 'black') + line('M97 -24V30', 3.6) + marks('M74 -8V14M-66 -8V10M-76 -6V8') + star(-42, 1, 8).replace('white', 'black') + '</g>',

  // Tuskegee Institute: The Oaks, Booker T. Washington's home.
  tuin: () => tree(56, 252, 1.05) + tree(346, 250, 0.9) + ground(246)
    + lifted('M110 248V146H292V248Z', 5) + lifted('M96 150L130 100H274L306 150Z', 5) + marks('M122 114H282M112 130H294') + ink(box(140, 76, 18, 28) + box(248, 76, 18, 28)) + lifted('M170 150V122L202 86L234 122V150Z', 4) + wins([186, 206], 122, 13, 20)
    + marks('M114 198H290M116 160H124M282 166H290M116 186H122M166 162H176') + wins([124, 148, 194, 240, 264], 158, 15, 28) + lifted('M284 248V128H326V248Z', 5) + lifted('M276 132L305 88L334 132Z', 5) + wins([297], 144, 16, 28) + wins([297], 206, 16, 28)
    + veranda(92, 272, 248, 46, 7) + holes([190, 210, 22, 38]) + ink(box(194, 214, 14, 34)) + wins([112, 150, 232], 212, 15, 24) + line('M96 236H182M220 236H268', 3) + steps(201, 260, 34) + marks('M70 266H150M240 266H330'),

  // Ulysses S. Grant: White Haven, with its two-storey porch.
  ulsg: () => sun(330, 108, 20) + tree(64, 244, 1.05) + ground(240)
    + house({ x: 118, y: 242, w: 152, sh: 48, bays: 5, roof: 'side', rh: 38, ch: [] }) + lifted('M268 242V116L274 104H288L294 116V242Z', 4) + marks('M272 130H284M276 146H290M272 164H282M278 182H290M272 200H284M276 220H290')
    + line('M112 146V242M150 146V242M194 146V242M236 146V242M266 146V242', 10, 'black') + line('M112 146V242M150 146V242M194 146V242M236 146V242M266 146V242', 5.4) + lifted('M106 192H272V200H106Z', 2) + line('M112 178H266', 3.4) + line(Array.from({ length: 19 }, (_, i) => `M${116 + i * 8.2} 178V192`).join(''), 1.8) + lifted('M102 148H274V140H102Z', 2)
    + tree(328, 246, 0.9) + pickets(44, 176, 272, 28) + pickets(212, 356, 272, 28) + cut('M180 244H208L212 274H176Z') + line('M180 254H208M178 266H210', 3),

  // Vanderbilt Mansion, Hyde Park.
  vama: () => tree(54, 250, 0.85) + tree(348, 250, 0.85) + ground(248)
    + lifted('M76 250V132H324V250Z', 6) + lifted('M66 136V122H334V136Z', 3) + marks('M76 142H324') + line(Array.from({ length: 27 }, (_, i) => `M${72 + i * 9.8} 122V110`).join(''), 3) + line('M68 108H332', 5) + wins([88, 112, 276, 300], 152, 14, 26) + wins([88, 112, 276, 300], 202, 14, 32)
    + holes([136, 146, 128, 104]) + ink([146, 178, 208, 240].map(x => box(x, 156, 14, 28)).join('') + [146, 240].map(x => box(x, 204, 14, 34)).join('') + arched(186, 250, 28, 52)) + marks('M200 206V250')
    + line('M138 144V250M166 144V250M234 144V250M262 144V250', 16, 'black') + line('M138 144V250M166 144V250M234 144V250M262 144V250', 10) + line('M130 146H146M158 146H174M226 146H242M254 146H270', 5) + lifted('M124 142V126H276V142Z', 3) + lifted('M124 128L200 92L276 128Z', 4) + marks('M148 124L200 100L252 124') + steps(200, 264, 126, 3),

  // Washita: the Cheyenne camp on the river, at first light.
  waba: () => lowSun(200, 158, 40) + star(92, 104, 8) + dot(140, 94, 2.6) + dot(300, 100, 2.6) + dot(326, 128, 2) + dot(70, 136, 2)
    + range('M0 200C70 184 130 190 200 194C270 188 330 184 400 198', '') + bareTree(56, 232, 1) + bareTree(346, 230, 1.05) + ground(214)
    + tipi(150, 226, 62) + tipi(254, 226, 60) + tipi(104, 236, 80) + tipi(202, 236, 90) + tipi(300, 238, 82)
    + cut('M0 246C70 236 120 254 190 248C260 242 320 256 400 246V262C330 268 260 256 190 262C120 268 70 252 0 260Z') + line('M70 250H116M150 256H200M240 252H290M310 256H344', 3) + grass(70, 274, 18) + grass(330, 274, 18),

  // Whitman Mission: the millpond, the hill, and the lodges beside it.
  whmi: () => sun(94, 116, 24) + cloud(120, 98, 52) + ink('M0 214C80 204 140 196 190 168C220 150 246 134 270 132C298 134 330 170 400 196V240H0Z') + marks('M250 156C240 172 224 184 206 194M282 152C290 168 306 180 326 190')
    + lifted('M264 136L267 92L270 86L273 92L276 136Z', 4) + ground(222) + tree(70, 238, 1.05) + tree(334, 236, 0.9) + tipi(150, 238, 72) + tipi(202, 236, 58)
    + cut('M92 256C98 240 180 236 230 242C280 238 330 246 332 256C326 270 270 272 220 270C160 274 96 270 92 256Z') + line('M116 252H168M196 248H250M270 254H314M140 262H206M230 264H290', 3.6) + grass(92, 270, 26) + grass(112, 274, 18) + grass(326, 270, 26),

  // Bill Clinton's birthplace in Hope.
  wicl: () => tree(60, 246, 1.15) + ground(246)
    + lifted('M120 248V142H288V248Z', 5) + lifted('M102 148L154 96H254L306 148Z', 5) + marks('M146 112H262M130 128H278') + ink(box(248, 76, 18, 36)) + lifted('M180 144V122L204 100L228 122V144Z', 4) + wins([190, 206], 122, 12, 16)
    + marks('M120 158H288M120 170H288M120 182H288') + wins([134, 160, 224, 252], 154, 20, 32) + holes([112, 204, 184, 44]) + ink(box(126, 212, 24, 28) + box(166, 210, 20, 38) + box(204, 212, 24, 28) + box(248, 212, 24, 28)) + line('M138 212V240M216 212V240M260 212V240', 2.4, 'black')
    + veranda(106, 302, 248, 50, 4) + steps(176, 260, 40, 3) + tree(340, 256, 0.85) + marks('M220 264H310'),

  // William Howard Taft: the house on Auburn Avenue, Cincinnati.
  wiho: () => tree(346, 250, 0.95) + ground(246)
    + lifted('M112 248V140H288V248Z', 6) + lifted('M98 142V130H302V142Z', 3) + line(Array.from({ length: 14 }, (_, i) => `M${110 + i * 14} 142V150`).join(''), 5, 'black') + lifted('M116 130L142 108H258L284 130Z', 3) + line('M160 104H240', 4) + line(Array.from({ length: 9 }, (_, i) => `M${164 + i * 9} 104V108`).join(''), 2.4)
    + [126, 256].map(x => ink(box(x, 82, 20, 36)) + lifted(box(x - 4, 78, 28, 8), 1.5) + marks(`M${x + 10} 90V106`)).join('') + wins([126, 158, 190, 222, 256], 156, 18, 32) + line([126, 158, 190, 222, 256].map(x => `M${x - 2} 153H${x + 20}`).join(''), 4, 'black') + marks('M112 196H288')
    + wins([126, 256], 206, 18, 34) + cut(box(156, 202, 88, 46)) + ink(box(188, 210, 24, 38)) + marks('M200 210V248') + line('M160 206V248M178 206V248M222 206V248M240 206V248', 6) + lifted('M150 206V198H250V206Z', 2) + line('M154 188H246', 3) + line(Array.from({ length: 12 }, (_, i) => `M${156 + i * 8} 188V198`).join(''), 1.8)
    + steps(200, 262, 56, 4) + tree(58, 254, 1),

  // Carter G. Woodson: the row on Ninth Street, his in the middle.
  cawo: () => [[40, 104], [262, 100]].map(([x, t]) => lifted(`M${x} 254V${t}H${x + 98}V254Z`, 3) + lifted(box(x - 3, t - 4, 104, 10), 2) + wins([x + 14, x + 42, x + 70], t + 18, 15, 28) + wins([x + 14, x + 42, x + 70], t + 64, 15, 28) + wins([x + 14, x + 42], t + 110, 15, 26) + holes([x + 68, t + 108, 20, 46])).join('')
    + lifted('M142 256V92H258V256Z', 6) + lifted('M134 98V84H266V98Z', 3) + line(Array.from({ length: 8 }, (_, i) => `M${146 + i * 15.4} 92V102`).join(''), 5, 'black')
    + cut([154, 190, 226].map(x => arched(x, 146, 20, 36) + arched(x, 194, 20, 36)).join('')) + line([154, 190, 226].map(x => `M${x + 10} 110V146M${x} 130H${x + 20}M${x + 10} 158V194M${x} 178H${x + 20}`).join(''), 2.4)
    + cut(arched(154, 238, 20, 32) + arched(190, 238, 20, 32) + arched(222, 246, 28, 42)) + line('M164 206V238M200 206V238', 2.4) + ink(arched(227, 246, 18, 35)) + ink('M0 254H400V274H0Z') + steps(236, 262, 30, 4) + tree(92, 266, 1.15) + marks('M130 266H200M270 266H350'),
};
