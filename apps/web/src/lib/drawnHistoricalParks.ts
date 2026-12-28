import { arched, bareTree, cannon, ground, holes, house, lampPost, marks, pickets, portico, sage, steps, veranda, wheel, win, wins } from './drawnPieces';
import { cabbagePalm } from './drawnPreserves';
import { grass, sea } from './drawnSeashores';
import { box, cloud, cut, dot, f1, flag, gull, ink, lifted, line, pine, star, sun, tree } from './drawnStampShapes';

// Scenes for the national historical parks, by park code, in place of the hall
// they would otherwise share. Same pen as the other drawn stamps
// (drawnStamp.ts). The octagon shows x 40 to 360, with its corners cut from
// y 44 to y 77. Carvings that are sacred or belong to a clan (Hōnaunau, Sitka)
// are left out rather than made up.

/** Raise this when a scene here changes, so phones fetch the new images. */
export const HISTORICAL_PARK_ART_VERSION = 1;

export const HISTORICAL_PARK_INKS: Record<string, string> = {
  abli: '#3D3A36', adam: '#4A5638', apco: '#2D4F66', blrv: '#5A2418', bost: '#7B3A1F', brvb: '#8A5A12', cari: '#1F3D2E',
  cebe: '#3D4B5C', chcu: '#3A2E5C', choh: '#1F3D2E', colo: '#7A2E3E', colt: '#2D4F66', cuga: '#8C3F1B', daav: '#2D4F66',
  edis: '#8A5A12', fosu: '#3D4B5C', frst: '#7B3A1F', gero: '#3D4B5C', gosp: '#7A2E3E', hafe: '#1F3D2E', hart: '#8A5A12',
  hatu: '#3A2E5C', hocu: '#4A5638', home: '#8C3F1B', inde: '#7A2E3E', jazz: '#8A5A12', jela: '#1F3D2E', jica: '#4A5638',
  kaho: '#1F5C5C', kala: '#2D4F66', kewe: '#5A2418', klgo: '#3D4B5C', klse: '#A03E22', lewi: '#1F3D2E', lowe: '#7B3A1F',
  lyjo: '#1F5C5C', mabi: '#A03E22', malu: '#7B3A1F', mapr: '#3D3A36', mima: '#4A5638', morr: '#8C3F1B', natc: '#A03E22',
  nebe: '#2D4F66', nepe: '#7B3A1F', ocmu: '#4A5638', paal: '#8C3F1B', pagr: '#1F5C5C', peco: '#A03E22', puho: '#1F5C5C',
  pull: '#7A2E3E', reer: '#5A2418', rori: '#2D4F66', saan: '#8A5A12', safr: '#3D4B5C', saga: '#1F3D2E', sajh: '#1F5C5C',
  sama: '#2D4F66', sara: '#3A2E5C', sari: '#1F5C5C', sitk: '#7A2E3E', stge: '#8A5A12', tuma: '#8C3F1B', vafo: '#3D4B5C',
  wapa: '#1F5C5C', wefa: '#A03E22', wori: '#3A2E5C',
};

/** Hills or mountains across the back, with their folds. */
const range = (d: string, folds = '') => ink(`${d}V260H0Z`) + (folds ? marks(folds) : '');
/** A split-rail fence from a to b. */
const rails = (a: number, b: number, y: number, n: number) => {
  const d = Array.from({ length: n + 1 }, (_, i) => `M${f1(a + ((b - a) * i) / n)} ${y}V${y - 26}`).join('') + `M${a} ${y - 8}H${b}M${a} ${y - 19}H${b}`;
  return line(d, 9, 'black') + line(d, 4);
};
/** An American locomotive of the 1860s, its pilot at the left (or right with `d` of -1). */
const engine = (x: number, y: number, s: number, d: 1 | -1, balloon: boolean) =>
  `<g transform="translate(${x} ${y}) scale(${s * d} ${s})">`
  + lifted('M36 -20V-70H78V-20Z', 4) + lifted('M30 -68V-78H86V-68Z', 3) + holes([44, -62, 12, 18], [60, -62, 12, 18])
  + lifted('M-48 -28V-60H38V-28Z', 4) + marks('M-26 -58V-30M-2 -58V-30M18 -58V-30') + lifted('M-54 -26V-62H-44V-26Z', 3)
  + lifted(balloon ? 'M-42 -60V-76L-54 -96H-20L-32 -76V-60Z' : 'M-42 -60V-92H-47V-100H-27V-92H-32V-60Z', 4)
  + lifted('M-16 -60C-16 -76 2 -76 2 -60ZM14 -60C14 -72 28 -72 28 -60Z', 3) + lifted('M-62 -62V-76H-48V-62Z', 2.6) + dot(-55, -69, 3.4, 'black')
  + lifted('M-58 -14V-30H84V-14Z', 3) + lifted('M-58 -28L-84 0H-46V-14Z', 4) + marks('M-60 -24L-74 -3M-54 -22L-62 -3')
  + wheel(24, -17, 15) + wheel(60, -17, 15) + wheel(-34, -9, 7.5) + wheel(-12, -9, 7.5) + line('M24 -14H60', 7, 'black') + line('M24 -14H60', 4) + '</g>';
/** A square-rigged ship on `y`, bow to the right; with sails, or bare spars. */
const ship = (x: number, y: number, s: number, sails: boolean) => {
  const masts: [number, number][] = [[-46, 104], [0, 122], [44, 108]];
  const spars = masts.map(([mx, h]) => `M${mx} -16V${-h}`).join('') + 'M74 -20L112 -38M-46 -104L-84 -22M44 -108L108 -36M0 -122L44 -60M-46 -104L0 -60';
  const yards = masts.map(([mx, h]) => [0.38, 0.62, 0.84].map((f, i) => `M${mx - 21 + i * 4} ${f1(-h * f)}H${mx + 21 - i * 4}`).join('')).join('');
  return `<g transform="translate(${x} ${y}) scale(${s})">` + line(spars, 6, 'black') + line(spars, 2.2) + line(masts.map(([mx, h]) => `M${mx} -16V${-h}`).join(''), 4) + line(yards, 7, 'black') + line(yards, 3)
    + (sails ? masts.map(([mx, h]) => [0.38, 0.62, 0.84].map((f, i) => { const w = 21 - i * 4, t = -h * f + 1, b = i ? -h * [0.38, 0.62][i - 1] - 3 : -22; return lifted(`M${mx - w} ${f1(t)}H${mx + w}C${mx + w + 8} ${f1(t * 0.6 + b * 0.4)} ${mx + w + 7} ${f1(b * 0.7 + t * 0.3)} ${mx + w + 3} ${f1(b)}H${mx - w}C${mx - w + 5} ${f1(b * 0.6 + t * 0.4)} ${mx - w + 5} ${f1(t * 0.6 + b * 0.4)} ${mx - w} ${f1(t)}Z`, 1.8); }).join('')).join('') : '')
    + lifted('M-84 -26L-74 4H64C74 -4 80 -14 84 -24L62 -18H-56Z', 5) + marks('M-72 -10H70') + '</g>';
};
/** A row of maples in leaf along `y`. */
const maples = (y: number, ...all: [number, number][]) => all.map(([x, s]) => tree(x, y, s)).join('');
/** A log hut with a stone chimney, its gable to the front. */
const hut = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})">` + lifted('M-34 0V-34H34V0Z', 4) + lifted('M-44 -32L0 -66L44 -32Z', 4) + marks('M-34 -24H34M-34 -14H34M-34 -4H34M-22 -42H22') + holes([-8, -28, 16, 28]) + '</g>';

// ── Scenes ────────────────────────────────────────────────────────────────────

export const HISTORICAL_PARK_SCENES: Record<string, () => string> = {
  // Abraham Lincoln Birthplace: the memorial at the top of its steps.
  abli: () => tree(66, 210, 1.15) + tree(334, 210, 1.15) + ink('M0 206H400V274H0Z')
    + lifted('M108 206V100H292V206Z', 6) + lifted('M100 102V90H300V102Z', 3) + lifted('M122 90V76H278V90Z', 3) + lifted('M140 76L200 60L260 76Z', 3) + marks('M108 116H292')
    + holes([128, 128, 144, 78]) + ink(box(188, 160, 24, 46)) + line([134, 160, 186, 214, 240, 266].map(x => `M${x} 130V206`).join(''), 10) + line([134, 160, 186, 214, 240, 266].map(x => `M${x - 5} 128H${x + 5}`).join(''), 5)
    + lifted('M134 206H266L304 274H96Z', 4) + marks('M128 216H272M122 226H278M116 237H284M110 248H290M104 260H296') + ink('M0 214H100L74 274H0ZM300 214H400V274H326Z'),

  // Adams: the saltbox birthplace at the foot of Penn's Hill.
  adam: () => flag(322, 86, 160, 38) + tree(64, 232, 1.2) + ground(240)
    + lifted('M112 244V148H232L286 206V244Z', 6) + lifted('M100 152L134 98H214L296 208L286 214L222 152Z', 5) + marks('M130 112H220M118 130H232') + ink(box(162, 70, 32, 34)) + lifted(box(158, 68, 40, 8), 2)
    + marks('M112 166H230M112 214H278') + wins([124, 206], 158, 18, 28) + wins([124, 206], 204, 18, 30) + holes([164, 200, 22, 44]) + ink(box(168, 205, 14, 39)) + lifted('M156 200L175 188L194 200Z', 2) + wins([246], 212, 14, 20)
    + lifted('M40 268V254C70 248 100 252 140 252V268ZM214 268V252C260 250 300 250 360 256V268Z', 3) + marks('M56 258H76M88 262H108M118 258H132M230 260H250M264 256H284M296 262H318M330 260H350'),

  // Appomattox Court House: the McLean House.
  apco: () => tree(66, 236, 1.35) + bareTree(340, 238, 1.35) + ground(238)
    + house({ x: 118, y: 238, w: 170, sh: 50, bays: 5, roof: 'side', rh: 34, ch: [130, 276] }) + veranda(110, 296, 238, 50, 6) + line('M114 222H188M218 222H292', 3) + line(Array.from({ length: 9 }, (_, i) => `M${118 + i * 8} 222V238M${222 + i * 8} 222V238`).join(''), 1.8)
    + steps(203, 256, 34, 4) + rails(44, 176, 272, 5) + rails(230, 356, 272, 5),

  // Blackstone River Valley: Slater Mill, beside its dam.
  blrv: () => tree(330, 210, 1.2) + ink('M0 206H400V274H0Z') + house({ x: 84, y: 214, w: 196, sh: 42, bays: 7, roof: 'side', rh: 38, ch: [], door: -1, ww: 13 }) + marks('M88 172H276')
    + lifted('M158 110V92H206V110Z', 4) + lifted('M162 94V74H202V94Z', 3) + lifted('M156 76C160 60 176 60 182 52C188 60 204 60 208 76Z', 3) + cut([168, 179, 190].map(x => arched(x, 92, 7, 14)).join(''))
    + lifted('M278 214V164H318V214Z', 4) + lifted('M272 168L284 144H312L324 168Z', 3) + wins([288, 302], 176, 9, 18)
    // The river going over.
    + cut('M0 222H400V228H0Z') + cut('M60 230H340L352 256H48Z') + line(Array.from({ length: 17 }, (_, i) => `M${72 + i * 16} 232L${f1(64 + i * 17)} 253`).join(''), 4) + line('M44 264q7 -6 14 0t14 0t14 0t14 0M176 266q7 -6 14 0t14 0t14 0t14 0M290 264q7 -6 14 0t14 0t14 0', 3.8, 'black'),

  // Boston: Faneuil Hall, with the Bunker Hill Monument behind.
  bost: () => lifted('M76 220L84 92L93 76L102 92L110 220Z', 4) + marks('M86 120H100M85 150H102M83 180H104') + ink('M0 222C40 206 140 206 180 222V274H0Z') + tree(56, 238, 0.7) + tree(340, 246, 1.05) + ground(246)
    + lifted('M138 248V146H310V248Z', 6) + lifted('M128 150V140H320V150Z', 3) + lifted('M138 140L224 94L310 140Z', 4) + dot(224, 122, 9, 'black') + dot(224, 122, 5)
    + lifted('M206 100V76H242V100Z', 4) + lifted('M202 78C204 62 216 58 224 50C232 58 244 62 246 78Z', 3) + line('M224 50V38M224 38H234', 3) + cut([212, 227].map(x => arched(x, 98, 9, 16)).join(''))
    + cut([150, 183, 215, 247, 279].map(x => arched(x, 190, 19, 32)).join('') + [150, 183, 247, 279].map(x => arched(x, 236, 19, 32)).join('') + arched(212, 248, 25, 44)) + line([150, 183, 215, 247, 279].map(x => `M${x + 9.5} 160V190M${x} 178H${x + 19}`).join('') + [150, 183, 247, 279].map(x => `M${x + 9.5} 206V236M${x} 224H${x + 19}`).join(''), 2.2) + ink(arched(217, 248, 15, 36)) + marks('M138 197H310') + steps(224, 260, 44) + lampPost(116, 264, 84),

  // Brown v. Board of Education: Monroe Elementary School.
  brvb: () => ground(246) + flag(66, 100, 160, 40) + tree(344, 250, 1.15)
    + house({ x: 78, y: 248, w: 92, sh: 50, bays: 3, rh: 22, door: -1, ww: 18 }) + house({ x: 230, y: 248, w: 92, sh: 50, bays: 3, rh: 22, door: -1, ww: 18 })
    + lifted('M152 250V126H248V250Z', 6) + lifted('M144 130V118H256V130Z', 3) + marks('M160 124H240M152 186H248') + wins([162, 187, 220], 142, 18, 34)
    + cut(arched(174, 250, 52, 58)) + ink(arched(180, 250, 40, 48)) + cut(arched(186, 218, 28, 12)) + marks('M200 220V250M186 220H214') + cut(box(189, 226, 7, 18) + box(204, 226, 7, 18)) + steps(200, 262, 66, 3) + marks('M60 262H130M270 262H340'),

  // Cane River Creole: a quarters cabin beneath the live oaks.
  cari: () => ground(238)
    + house({ x: 186, y: 240, w: 116, st: 1, sh: 42, bays: 4, roof: 'side', rh: 38, ch: [244], door: 1 }) + veranda(178, 310, 240, 40, 5) + line('M182 240H306', 4, 'black')
    + lifted('M58 274C80 246 92 222 84 192C70 172 50 160 34 154L48 142C70 150 88 160 98 166C104 148 96 128 88 116L104 112C116 128 118 146 118 158C140 136 180 124 232 122L236 132C190 138 152 154 134 180C126 212 134 246 158 274Z', 6)
    + lifted('M20 150C12 118 34 96 60 98C66 66 116 52 144 70C172 48 228 54 240 78C278 66 330 84 326 112C330 134 296 144 272 134C250 150 212 146 196 134C172 150 138 146 126 132C104 148 70 146 60 138C48 152 28 156 20 150Z', 5)
    + marks('M72 104C84 96 98 98 106 106M150 84C164 76 182 80 188 90M236 98C250 90 268 94 276 104M108 78C118 72 130 74 136 82M202 112C212 106 224 108 230 116')
    + line('M150 144V160M172 142V154M214 144V158M288 138V152M56 144V160', 3) + marks('M180 262H250M270 258H330') + grass(330, 272, 22),

  // Cedar Creek and Belle Grove: the limestone manor.
  cebe: () => range('M0 170C60 150 100 146 150 152C230 140 320 142 400 166') + tree(56, 246, 1.35) + tree(348, 246, 1.25) + ground(244)
    + lifted('M88 246V158H312V246Z', 6) + lifted('M76 162L104 124H296L324 162Z', 5) + marks('M96 136H304') + [112, 146, 238, 272].map(x => ink(box(x, 100, 16, 30))).join('')
    + marks('M92 176H106M124 236H146M96 220H108M292 178H308M254 236H276M294 222H308') + wins([102, 136, 246, 280], 178, 18, 32) + holes([106, 222, 10, 12], [140, 222, 10, 12], [250, 222, 10, 12], [284, 222, 10, 12])
    + cut(box(166, 162, 68, 50)) + ink(box(190, 172, 20, 40)) + portico(164, 236, 212, 48, 4, 26) + lifted('M172 212H228L250 254H150Z', 4) + marks('M168 221H232M163 231H237M158 242H242') + marks('M70 262H140M262 262H330'),

  // Chaco Culture: Fajada Butte under the turning stars.
  chcu: () => dot(196, 118, 3.6) + [22, 40, 58, 76, 94, 112, 130, 148].map((r, i) => [0, 1, 2].map(k => { const a = i * 0.7 + k * 2.1, b = a + 1.1 + (i % 3) * 0.2; return line(`M${f1(196 + Math.cos(a) * r)} ${f1(118 + Math.sin(a) * r)}A${r} ${r} 0 0 1 ${f1(196 + Math.cos(b) * r)} ${f1(118 + Math.sin(b) * r)}`, 3); }).join('')).join('')
    + lifted('M0 236L88 224L128 200L144 176L148 154L164 150L170 158H190L196 148L232 150L240 160L246 182L276 206L318 224L400 234V274H0Z', 7)
    + marks('M160 164V184M178 170V192M200 160V188M222 162V190M150 200L132 214M250 202L270 216M178 210H222')
    + lifted('M0 244H120V236H176V248H232V240H290V250H400V274H0Z', 4) + marks('M50 254H76M90 250H112M124 246H148M156 256H178M196 258H218M238 250H262M272 258H296M310 260H340M64 266H100M136 266H166M226 268H256') + holes([98, 256, 12, 16], [186, 260, 10, 12], [262, 256, 12, 16]),

  // Chesapeake & Ohio Canal: a boat behind its mules.
  choh: () => maples(168, [62, 1.3], [112, 1], [156, 1.15], [250, 1.05], [298, 1.25], [342, 1.1]) + pine(204, 166, 88) + ink('M0 162C100 156 300 156 400 162V194H0Z')
    + marks('M0 182C100 178 300 178 400 182')
    // The mule on the towpath, and its line.
    + '<g transform="translate(-28 0)">' + lifted('M290 176C290 164 296 158 306 158H330L342 144L345 134L350 142L362 152L358 160L346 158L340 170L338 194H331L329 178H308L304 194H297H297L296 178Z', 5) + '</g>' + line('M262 164C230 170 216 190 206 204', 3, 'black') + line('M262 164C230 170 216 190 206 204', 1.8)
    + cut('M0 194H400V200H0Z') + ink('M0 200H400V274H0Z') + lifted('M64 216L70 246H214L230 214H200V208H76V216Z', 5) + lifted('M88 210V190H128V210ZM150 210V194H190V210Z', 3) + holes([96, 196, 9, 8], [112, 196, 9, 8], [158, 199, 9, 7], [174, 199, 9, 7]) + marks('M76 226H222') + lifted('M52 214L62 208L72 246L64 250Z', 2)
    + line('M44 260q7 -6 14 0t14 0t14 0t14 0t14 0t14 0t14 0M196 258q7 -6 14 0t14 0t14 0M262 240q7 -6 14 0t14 0t14 0t14 0M270 262q7 -6 14 0t14 0t14 0t14 0', 3.8, 'black'),

  // Colonial: a gun firing on the Yorktown line.
  colo: () => sun(94, 110, 24) + maples(196, [60, 0.8], [96, 0.95], [330, 0.7]) + pine(136, 196, 80) + ground(196)
    + lifted('M44 214C80 196 140 196 170 214V226H44Z', 4) + marks('M66 216H92M106 210H140')
    + cannon(150, 262, 1.5, 1) + lifted('M262 180C254 166 268 152 284 158C288 138 316 134 326 150C346 142 364 158 356 174C370 186 358 206 342 202C334 216 308 216 302 204C284 212 266 200 270 190Z', 5) + marks('M288 172C296 164 308 166 312 174M322 178C332 172 342 176 344 184M290 192C300 186 312 188 316 194')
    + rails(248, 356, 270, 4) + grass(66, 272, 24) + grass(222, 274, 18),

  // Coltsville: the onion dome over the armory, and Good Shepherd's spire.
  colt: () => cloud(284, 92, 50) + lifted('M66 228L82 74L88 54L94 74L110 228Z', 5) + marks('M80 110H96M78 136H98M76 162H100') + cut(arched(82, 206, 12, 28)) + ink('M0 226H400V274H0Z')
    + house({ x: 126, y: 246, w: 210, st: 2, sh: 34, bays: 9, roof: 'flat', rh: 8, door: -1, ww: 12 })
    + lifted('M200 170V146H262V170Z', 4) + line([206, 218, 231, 244, 256].map(x => `M${x} 122V146`).join(''), 4.6) + lifted('M198 124V116H264V124Z', 3)
    + lifted('M204 116C186 92 204 74 219 68C227 64 230 58 231 50C232 58 235 64 243 68C258 74 276 92 258 116Z', 5) + marks('M216 108C208 94 214 82 222 76M246 108C254 94 248 82 240 76M231 72V108') + line('M231 50V40', 3) + marks('M210 156H252')
    + line('M44 260q7 -6 14 0t14 0t14 0t14 0M150 262q7 -6 14 0t14 0t14 0t14 0t14 0M280 260q7 -6 14 0t14 0t14 0t14 0', 3.8, 'black'),

  // Cumberland Gap: the notch in the ridge, and the wagons bound for it.
  cuga: () => sun(204, 126, 28) + ink('M0 116C30 92 70 78 104 92C134 104 150 138 176 158C196 170 216 168 232 154C254 128 282 92 322 86C356 84 380 100 400 118V274H0Z')
    + marks('M70 98C86 116 94 140 96 164M106 108C122 128 132 150 136 172M306 100C294 122 286 146 284 168M338 98C334 124 330 146 332 170M270 128C262 144 258 158 258 174')
    + [[60, 262, 74], [92, 268, 58], [340, 262, 82], [308, 268, 58], [122, 270, 42]].map(([x, y, h]) => pine(x, y, h, 4)).join('')
    // A covered wagon on the road.
    + lifted('M196 246L188 218C202 208 238 208 252 218L244 246Z', 5) + marks('M204 214C200 224 200 236 204 244M220 212V244M236 214C240 224 240 236 236 244') + lifted('M190 256L194 244H246L250 256Z', 3) + wheel(204, 258, 10) + wheel(238, 258, 10),

  // Dayton Aviation Heritage: the Flyer over Huffman Prairie.
  daav: () => '<g transform="rotate(-5 200 130)">'
    + line('M76 104V146M112 104V146M148 104V146M184 104V146M220 104V146M256 104V146M292 104V146M328 104V146', 8, 'black') + line('M76 104V146M112 104V146M148 104V146M184 104V146M220 104V146M256 104V146M292 104V146M328 104V146', 3.4) + line('M76 104L112 146M112 104L76 146M112 104L148 146M148 104L112 146M256 104L292 146M292 104L256 146M292 104L328 146M328 104L292 146', 1.8)
    + lifted('M62 100C140 90 264 90 342 100V108C264 100 140 100 62 108Z', 4) + lifted('M62 146C140 138 264 138 342 146V154C264 148 140 148 62 154Z', 4)
    + lifted('M178 142V130H202L214 122L222 126L218 134H232V142Z', 3) + line('M170 154L160 170H246L236 154', 4) + line('M146 112V138M258 112V138', 6) + '</g>'
    + ink('M0 212C100 202 300 202 400 212V274H0Z') + house({ x: 76, y: 238, w: 80, st: 1, sh: 28, bays: 1, roof: 'front', rh: 20, door: 0 }) + marks('M80 222H100M130 222H152') + line('M196 240H344M206 248H336', 4, 'black') + tree(330, 214, 0.55) + tree(300, 212, 0.45) + grass(180, 272, 22) + grass(240, 274, 18) + grass(60, 272, 22) + grass(320, 272, 24),

  // Thomas Edison: his lamp, glowing over the West Orange laboratory.
  edis: () => line(Array.from({ length: 9 }, (_, i) => { const a = -Math.PI * 0.9 + (i * Math.PI * 0.8) / 8; return `M${f1(200 + Math.cos(a) * 62)} ${f1(116 + Math.sin(a) * 62)}L${f1(200 + Math.cos(a) * (i % 2 ? 76 : 86))} ${f1(116 + Math.sin(a) * (i % 2 ? 76 : 86))}`; }).join(''), 5)
    + ink('M200 66C168 66 150 90 152 116C154 138 174 148 178 170H222C226 148 246 138 248 116C250 90 232 66 200 66Z') + cut('M200 74C174 74 158 94 160 116C162 134 180 144 186 164H214C220 144 238 134 240 116C242 94 226 74 200 74Z') + line('M190 164V134C176 120 180 98 200 96C220 98 224 120 210 134V164', 4) + ink('M200 66L195 56H205Z')
    + lifted('M178 170H222V178H178ZM180 181H220V188H180ZM184 191H216V198H184Z', 1.6)
    + ink('M0 232H400V274H0Z') + house({ x: 252, y: 250, w: 120, st: 3, sh: 28, bays: 5, roof: 'flat', rh: 8, door: -1, ww: 12 }) + house({ x: 40, y: 250, w: 116, st: 1, sh: 38, bays: 5, roof: 'side', rh: 20, door: -1, ch: [70, 126], ww: 12 })
    + line('M84 198L72 130M116 198L128 130M100 192V130', 4) + line('M80 176H120M76 152H124M80 176L124 152M120 176L76 152', 2.4) + lifted('M72 132V104H128V132C120 142 80 142 72 132Z', 4) + lifted('M66 106L100 86L134 106Z', 3) + marks('M60 262H180M220 262H340'),

  // Fort Sumter: the fort in Charleston Harbor.
  fosu: () => sun(302, 100, 26) + gull(94, 110, 0.9) + gull(126, 128, 0.7) + flag(196, 72, 90, 56) + sea(224)
    + lifted('M58 230V172L78 160H322L342 172V230Z', 6) + lifted('M92 160V148H172V160ZM230 160V152H306V160Z', 3) + marks('M58 178H342')
    + cut([72, 98, 124, 150, 176, 202, 228, 254, 280, 306].map(x => arched(x, 212, 18, 24)).join('')) + ink([72, 124, 176, 228, 280].map(x => box(x + 3, 200, 12, 5)).join('')) + marks('M62 220H338')
    + lifted('M40 240L58 226L78 234L104 226L130 236L160 228L196 236L230 228L262 236L296 226L328 236L360 230V246H40Z', 3) + lifted('M262 160V148L292 142L330 138V146L294 152L276 160Z', 3),

  // First State: the Green at Dover, and the Old State House.
  frst: () => bareTree(66, 250, 1.75) + tree(342, 248, 1.2) + ground(246)
    + house({ x: 116, y: 248, w: 178, sh: 52, bays: 5, roof: 'side', rh: 28, ch: [130, 280], ww: 17 }) + marks('M116 196H294')
    + lifted('M184 120V98H226V120Z', 4) + lifted('M188 98V74H222V98Z', 3) + lifted('M182 76C186 60 198 56 205 48C212 56 224 60 228 76Z', 3) + line('M205 48V36', 3) + cut(arched(199, 96, 12, 18)) + cut(arched(192, 182, 26, 32)) + line('M205 152V182M192 168H218', 2.2) + lifted('M186 206L205 192L224 206Z', 2) + steps(205, 258, 32)
    + cut('M192 258H218L236 274H174Z') + line('M186 266H224', 3) + marks('M60 262H140M270 262H340'),

  // George Rogers Clark: the round memorial at Vincennes.
  gero: () => cloud(66, 104, 56) + cloud(284, 96, 50) + bareTree(62, 248, 1.2) + bareTree(338, 248, 1.35) + ground(244)
    + lifted('M112 246V226H288V246Z', 4) + lifted('M122 228V216H278V228Z', 3) + cut(box(132, 134, 136, 82)) + ink(box(150, 134, 100, 82)) + holes([188, 160, 24, 56])
    + line([137, 160, 184, 216, 240, 263].map(x => `M${x} 138V216`).join(''), 17, 'black') + line([137, 160, 184, 216, 240, 263].map(x => `M${x} 138V216`).join(''), 11) + marks([137, 160, 184, 216, 240, 263].map(x => `M${x} 146V210`).join(''))
    + lifted('M120 136V108C160 100 240 100 280 108V136C240 128 160 128 120 136Z', 4) + marks('M126 122C164 114 236 114 274 122') + lifted('M138 104V88C172 80 228 80 262 88V104C228 96 172 96 138 104Z', 3) + lifted('M156 86C172 72 228 72 244 86C228 80 172 80 156 86Z', 2) + steps(200, 262, 90, 4) + marks('M56 262H92M308 262H346'),

  // Golden Spike: Jupiter and No. 119, nose to nose.
  gosp: () => sun(200, 128, 30) + range('M0 184C60 166 110 160 160 172C220 156 300 156 400 180', 'M60 176C70 184 74 192 76 200M320 168C314 180 312 188 312 196')
    + line('M62 98C52 84 68 76 80 84C86 72 108 74 110 88M338 98C348 84 332 76 320 84C314 72 292 74 290 88', 4.6)
    + ink('M0 240H400V274H0Z') + engine(116, 240, 1.02, -1, true) + engine(284, 240, 1.02, 1, false)
    + marks('M40 249H360') + line(Array.from({ length: 14 }, (_, i) => `M${46 + i * 24} 254V264`).join(''), 6, 'black') + line('M200 228V246M194 226H206', 9, 'black') + line('M200 228V246M194 226H206', 4.6),

  // Harpers Ferry: the town on its point, where two rivers meet.
  hafe: () => sun(204, 92, 22) + ink('M0 112C60 84 120 96 160 140L186 168H0Z') + ink('M400 96C340 78 280 100 244 138L214 168H400Z') + marks('M54 108C74 122 88 140 94 158M104 108C120 122 134 142 142 160M344 98C326 116 312 138 308 158M296 108C282 122 270 142 264 160')
    + ink('M0 166H400V274H0Z') + cut('M0 184C70 178 130 172 188 170H214C270 172 330 178 400 184V250C360 262 300 270 250 274H150C100 270 40 262 0 250Z')
    + line('M54 192H110M280 190H346M60 206H88M310 206H350', 3.4)
    // The point, its houses, and St. Peter's.
    + ink('M96 274C104 232 150 204 200 202C250 204 296 232 304 274Z') + lifted('M182 206V170H206V206Z', 4) + lifted('M178 172L194 122L210 172Z', 4) + line('M194 122V110M189 115H199', 3) + holes([190, 180, 8, 14]) + lifted('M204 208V182H240V208Z', 3) + lifted('M200 184L212 170H234L244 184Z', 3) + holes([212, 190, 7, 11], [226, 190, 7, 11])
    + [[126, 246], [160, 236], [212, 236], [248, 244], [176, 262], [220, 264]].map(([x, y]) => lifted(`M${x} ${y}V${y - 18}L${x + 13} ${y - 30}L${x + 26} ${y - 18}V${y}Z`, 3) + holes([x + 5, y - 15, 5, 8], [x + 16, y - 15, 5, 8])).join('')
    // The railroad bridge.
    + line('M256 218L360 196', 12, 'black') + line('M256 218L360 196', 5) + line('M280 214V240M308 208V236M336 202V230', 6),

  // Harriet Tubman: Thompson Memorial A.M.E. Zion Church, Auburn.
  hart: () => tree(62, 248, 1.45) + ground(244) + house({ x: 268, y: 246, w: 74, sh: 36, bays: 3, roof: 'side', rh: 24, ch: [282], ww: 10 })
    + lifted('M132 248V160H258V248Z', 5) + lifted('M118 166L195 102L272 166L264 174L195 118L126 174Z', 4) + ink('M136 166L195 118L254 166Z') + marks('M132 214H258M132 228H164M226 228H258M132 200H150M240 200H258')
    + lifted('M170 126V90H220V126Z', 4) + lifted('M162 94L178 76H212L228 94Z', 3) + lifted('M178 78L195 40L212 78Z', 4) + line('M195 42V32', 3) + holes([180, 98, 10, 20], [200, 98, 10, 20])
    + cut(arched(180, 186, 30, 40)) + line('M195 148V186M180 168H210', 2.4) + cut(arched(144, 212, 18, 32) + arched(228, 212, 18, 32)) + line('M153 182V212M237 182V212', 2.2) + lifted('M170 206L195 190L220 206V212H170Z', 3) + holes([180, 212, 30, 36]) + ink(box(185, 217, 20, 31)) + marks('M195 218V248') + steps(195, 258, 40) + marks('M60 262H140M250 262H340'),

  // Harriet Tubman Underground Railroad: the marsh, and the North Star.
  hatu: () => star(200, 76, 15) + line('M200 50V56M200 96V102M174 76H180M220 76H226', 3)
    // The Dipper, whose last two stars point to it.
    + [[84, 118], [106, 106], [126, 112], [146, 118], [150, 138], [178, 136], [180, 114]].map(([x, y]) => dot(x, y, 4)).join('') + line('M84 118L106 106L126 112L146 118L150 138L178 136L180 114L146 118', 1.6) + dot(264, 108, 2.4) + dot(306, 94, 2.4) + dot(330, 130, 2.4) + dot(250, 146, 2) + dot(68, 146, 2) + dot(292, 152, 2)
    + pine(60, 186, 48, 3) + pine(80, 186, 60, 3) + pine(100, 186, 42, 3) + pine(306, 186, 46, 3) + pine(324, 186, 62, 3) + pine(344, 186, 50, 3) + ink('M0 182C100 176 300 176 400 182V274H0Z')
    + cut('M186 184C230 192 150 202 170 214C200 228 270 232 230 274H110C120 246 140 232 130 218C118 202 180 194 176 184Z') + line('M150 212H168M150 236H200M140 254H206', 3.4) + [[72, 226, 28], [96, 250, 34], [60, 268, 30], [286, 220, 26], [320, 236, 32], [270, 256, 30], [336, 268, 34], [300, 272, 26]].map(([x, y, h]) => grass(x, y, h)).join(''),

  // Hopewell Culture: the Mound City Group at sunrise.
  hocu: () => sun(110, 124, 28) + cloud(60, 92, 60) + cloud(290, 110, 48) + ink('M0 186C60 176 340 176 400 186V274H0Z') + [54, 78, 330, 350].map((x, i) => tree(x, 188, 0.42 + (i % 2) * 0.1)).join('')
    + tree(236, 206, 1.45)
    + lifted('M56 224C74 196 126 194 148 224Z', 5) + lifted('M250 222C268 200 312 200 332 222Z', 5) + lifted('M140 252C164 212 236 212 264 252Z', 6) + lifted('M58 262C74 242 112 242 128 262ZM282 262C296 242 332 242 350 262Z', 4) + marks('M82 214C92 208 108 208 118 212M172 236C188 226 212 226 228 234M274 214C284 210 296 210 304 212'),

  // Homestead: the Palmer-Epard cabin and the open prairie.
  home: () => sun(306, 116, 28) + cloud(60, 88, 54) + ink('M0 230C100 222 300 222 400 230V274H0Z')
    + lifted('M78 240V156L148 92L218 156V240Z', 6) + lifted('M64 164L148 84L232 164L224 172L148 100L72 172Z', 3) + marks('M78 172H218M78 188H218M78 204H218M78 220H218M112 140H184') + win(136, 116, 24, 20) + win(174, 180, 26, 30) + holes([98, 180, 32, 60]) + ink(box(104, 186, 20, 54))
    // A wagon wheel against the fence.
    + rails(244, 356, 252, 4) + wheel(300, 236, 25)
    + grass(64, 272, 26) + grass(140, 272, 22) + grass(180, 274, 26) + grass(228, 272, 22) + grass(292, 274, 26) + grass(344, 272, 28),

  // Independence: the Liberty Bell.
  inde: () => ink('M0 210H400V274H0Z') + house({ x: 40, y: 236, w: 88, sh: 34, bays: 4, roof: 'side', rh: 18, door: -1, ww: 10 }) + house({ x: 272, y: 236, w: 88, sh: 34, bays: 4, roof: 'side', rh: 18, door: -1, ww: 10 })
    + lifted('M100 94C98 74 116 66 134 70C176 60 224 60 266 70C284 66 302 74 300 94C300 108 286 112 274 108H126C114 112 100 108 100 94Z', 6) + marks('M120 84C160 74 240 74 280 84M126 98H274') + lifted('M182 114V102H218V114Z', 3)
    + lifted('M200 110C168 110 154 122 152 146C150 182 142 206 122 226C116 234 118 244 128 246H272C282 244 284 234 278 226C258 206 250 182 248 146C246 122 232 110 200 110Z', 7)
    + marks('M160 134C186 128 214 128 240 134M156 148C184 142 216 142 244 148M138 214C176 208 224 208 262 214M126 232C172 226 228 226 274 232')
    + line('M214 246L210 226L216 208L211 190L215 172', 6, 'black') + dot(212, 222, 3) + dot(214, 204, 3) + ink('M190 248H210L206 260H194Z') + marks('M50 262H170M230 262H350'),

  // New Orleans Jazz: a horn over an iron balcony.
  jazz: () => '<g transform="rotate(-14 200 130)">'
    + line('M84 128H262', 13) + lifted('M250 122C286 118 304 104 318 84V172C304 152 286 138 250 134Z', 6) + line('M318 82V174', 7) + lifted('M66 116H78V140H66Z', 2) + line('M78 128H90', 9)
    + line('M124 128C104 128 104 162 124 162H222C246 162 246 128 224 128', 17, 'black') + line('M124 128C104 128 104 162 124 162H222C246 162 246 128 224 128', 10)
    + [152, 174, 196].map(x => lifted(box(x - 6, 108, 13, 68), 3) + line(`M${x + 0.5} 106V94M${x - 6} 92H${x + 7}`, 5) + marks(`M${x - 5} 118H${x + 6}M${x - 5} 166H${x + 6}`)).join('') + '</g>'
    + [[78, 86, 1], [284, 214, 0.9]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">` + line('M8 0V-34L32 -40V-6', 4.6) + line('M8 -28L32 -34', 4.6) + `<ellipse cx="1" cy="1" rx="8.5" ry="6.4" fill="white"/><ellipse cx="25" cy="-5" rx="8.5" ry="6.4" fill="white"/></g>`).join('') + star(336, 206, 8) + star(66, 184, 7) + star(120, 196, 5)
    + ink('M0 222H400V230H0ZM0 256H400V274H0Z') + line(Array.from({ length: 14 }, (_, i) => { const x = 46 + i * 24; return `M${x} 228V258M${x + 12} 232C${x + 20} 236 ${x + 20} 242 ${x + 12} 243C${x + 4} 244 ${x + 4} 251 ${x + 12} 255`; }).join(''), 3.4),

  // Jean Lafitte: the Barataria swamp, and an alligator.
  jela: () => sun(212, 140, 28) + ink('M0 196C120 190 280 190 400 196V274H0Z')
    + [76, 332].map(x => lifted(`M${x - 12} 60L${x - 12} 190C${x - 14} 212 ${x - 26} 224 ${x - 34} 234H${x + 34}C${x + 26} 224 ${x + 14} 212 ${x + 12} 190L${x + 12} 60Z`, 5) + marks(`M${x - 2} 90V150M${x + 4} 160V206M${x - 6} 172L${x - 12} 218`)).join('')
    + lifted('M0 40H400V84C370 96 342 88 322 78C296 100 260 92 244 78C214 96 178 92 164 78C140 100 106 96 92 80C66 98 30 94 0 84Z', 4)
    // Spanish moss.
    + [[52, 90, 44], [104, 90, 60], [120, 92, 38], [150, 84, 50], [184, 88, 34], [208, 88, 26], [236, 80, 42], [262, 90, 64], [282, 92, 40], [304, 84, 56], [354, 90, 48]].map(([x, y, l]) => lifted(`M${x - 6} ${y - 6}C${x - 8} ${y + l * 0.4} ${x - 3} ${y + l * 0.7} ${x} ${y + l}C${x + 4} ${y + l * 0.7} ${x + 8} ${y + l * 0.4} ${x + 6} ${y - 6}Z`, 2)).join('')
    + cut('M0 206C120 200 280 200 400 206V212C280 206 120 206 0 212Z')
    // The alligator.
    + cut('M112 250C132 238 150 232 176 230C182 222 194 222 198 230C222 228 240 232 252 236C258 228 268 228 272 236L316 246C322 250 318 256 310 256H130C122 256 114 254 112 250Z') + dot(264, 238, 2.6) + line('M284 250H308M150 242L156 236M168 238L174 232M206 236L212 231M222 236L228 232', 2.6) + line('M58 262q7 -6 14 0t14 0t14 0M330 262q7 -6 14 0t14 0M168 266q7 -6 14 0t14 0t14 0t14 0t14 0', 3.8, 'black') + grass(54, 246, 24) + grass(346, 244, 26),

  // Jimmy Carter: the boyhood farm at Archery.
  jica: () => tree(342, 244, 0.95) + ground(242)
    // The windmill.
    + line('M296 242L310 118M332 242L318 118', 4.4) + line('M308 142H320M306 164H323M303 188H326M300 212H329M308 142L323 164M320 142L306 164M306 164L326 188M323 164L303 188', 2.4) + dot(314, 106, 26, 'black') + Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return line(`M${f1(314 + Math.cos(a) * 8)} ${f1(106 + Math.sin(a) * 8)}L${f1(314 + Math.cos(a) * 22)} ${f1(106 + Math.sin(a) * 22)}`, 5.4); }).join('') + dot(314, 106, 4) + lifted('M316 104L346 92V116Z', 2)
    + lifted('M74 244V184H264V244Z', 5) + lifted('M60 190L118 128H220L278 190Z', 5) + marks('M104 146H236M88 164H252') + lifted('M140 150L150 130H190L200 150Z', 3) + holes([152, 138, 14, 9], [174, 138, 14, 9]) + ink(box(116, 104, 16, 32))
    + holes([84, 194, 170, 46]) + line('M84 217H156M184 217H254M108 194V240M132 194V240M206 194V240M230 194V240', 3) + ink(box(158, 200, 24, 44)) + marks('M170 204V240') + [80, 154, 186, 258].map(x => lifted(`M${x - 6} 244V220H${x + 6}V244Z`, 1.6) + line(`M${x} 192V220`, 5)).join('') + steps(170, 254, 34) + sage(100, 262, 0.9) + sage(234, 264, 0.9),

  // Kaloko-Honokōhau: a honu, the fishpond wall, and Hualālai.
  kaho: () => sun(280, 116, 26) + ink('M0 168C80 152 140 118 200 114C262 116 320 150 400 166V190H0Z') + cut('M0 176H400V181H0Z') + ink('M0 181H400V274H0Z')
    + lifted('M220 200L400 184V208L236 220Z', 4) + marks('M246 206H264M276 202H298M310 200H330M342 196H360M260 212H282M296 210H318M330 206H350')
    + line('M54 196q7 -6 14 0t14 0t14 0t14 0t14 0M240 236q7 -6 14 0t14 0t14 0t14 0t14 0t14 0M280 262q7 -6 14 0t14 0t14 0t14 0M50 262q7 -6 14 0t14 0t14 0', 3.8, 'black')
    // The turtle.
    + cut('M112 234C106 214 124 200 150 200C178 198 202 214 204 230C202 246 176 256 152 254C132 254 116 246 112 234Z') + cut('M200 226C206 216 220 212 228 218C236 224 232 236 222 238C212 240 204 236 200 230Z') + cut('M178 208C186 196 204 186 216 190C214 200 202 212 190 216ZM176 246C186 254 196 268 208 268C210 258 200 246 188 240ZM124 208C114 200 104 198 98 202C102 210 112 216 120 216ZM122 244C112 248 104 256 102 262C110 264 122 258 128 250Z') + dot(222, 224, 2.4)
    + line('M136 208L148 220L136 236M148 220H172L182 212M172 220L184 236L174 248M136 236H148L158 248M148 220L158 236L172 220M158 236V248M184 236L198 230M136 236L118 234', 2.8),

  // Kalaupapa: the sea cliffs of Molokaʻi.
  kala: () => sun(100, 118, 26) + cloud(130, 92, 54) + gull(150, 146, 0.8) + ink('M400 60L352 68L324 82L300 112L288 116L270 146L256 152L240 182L222 200H400Z')
    + marks('M344 84C336 116 330 150 334 190M318 100C308 134 304 160 306 192M292 128C284 152 280 172 280 194M266 160C260 174 258 184 258 196M356 92V150M356 164V196')
    + sea(200) + lifted('M150 208C190 196 240 192 400 194V226C340 218 260 226 206 220C180 218 158 214 150 208Z', 4) + cut('M150 210C200 224 280 230 400 226V232C290 236 190 230 146 212Z')
    // The lighthouse on the point, and St. Philomena's.
    + lifted('M182 208L186 168H196L200 208Z', 3) + lifted('M182 168V160H200V168ZM184 160L191 150L198 160Z', 2) + lifted('M250 212V190H280V212Z', 3) + lifted('M246 192L254 180H278L284 192Z', 3) + lifted('M242 212V178H256V212ZM240 180L249 164L258 180Z', 3) + holes([246, 184, 6, 9], [262, 196, 5, 9], [271, 196, 5, 9]) + cabbagePalm(312, 212, 46, 12) + cabbagePalm(338, 214, 56, 14),

  // Keweenaw: the Quincy Mine shaft-rockhouse.
  kewe: () => cloud(64, 100, 50) + cloud(276, 88, 56) + ground(238)
    + lifted('M126 240V108L150 92V76L176 60H206L216 76V92L236 108V240Z', 6) + marks('M126 112H236M126 146H236M126 180H236M126 212H236') + wins([140, 170, 204], 120, 14, 18) + wins([140, 170, 204], 154, 14, 18) + wins([140, 204], 188, 14, 18) + holes([166, 214, 28, 26]) + holes([176, 74, 14, 14])
    // The skip road down to the hoist, and its sheave stands.
    + line('M232 126L340 240', 16, 'black') + line('M232 126L340 240', 8) + line('M262 158V240M292 190V240', 5)
    + lifted('M54 244V200H112V244Z', 4) + lifted('M46 204L60 180H106L120 204Z', 4) + wins([64, 88], 212, 13, 18) + ink(box(92, 150, 12, 34))
    + marks('M60 256H160M180 262H260M280 256H340') + pine(340, 246, 62, 4) + pine(66, 270, 40, 3),

  // Klondike Gold Rush, Skagway: the climb over Chilkoot Pass.
  klgo: () => ink('M0 176L58 132L84 146L132 96L158 66L176 56L198 72L222 60L262 104L292 90L340 142L400 170V274H0Z') + marks('M158 80L150 104L136 124M222 74L232 100L250 122M292 104L300 126L316 144M84 156L76 172M196 84L190 96')
    // The Golden Stairs, and the line of stampeders.
    + cut('M186 72L128 200L108 236H176L190 200L200 72Z') + Array.from({ length: 11 }, (_, i) => { const t = i / 10, x = 188 - t * 50, y = 88 + t * 134, s = 0.42 + t * 0.62; return dot(+f1(x), +f1(y - 15 * s), +f1(4 * s)) + ink(`M${f1(x - 5 * s)} ${f1(y)}V${f1(y - 11 * s)}H${f1(x + 5 * s)}V${f1(y)}Z`) + ink(`M${f1(x + 4 * s)} ${f1(y - 13 * s)}H${f1(x + 11 * s)}V${f1(y - 3 * s)}H${f1(x + 4 * s)}Z`); }).join('')
    // Skagway's false fronts.
    + ink('M0 236H400V274H0Z') + lifted('M214 250V186H270V250Z', 4) + lifted('M210 188V178H274V188Z', 2) + marks('M224 200H260') + wins([222, 250], 212, 13, 22) + holes([238, 214, 10, 36]) + lifted('M276 250V200L304 174L332 200V250Z', 4) + marks('M284 204H324') + wins([284, 312], 214, 13, 20) + holes([299, 216, 10, 34]) + lifted('M338 250V192H400V250Z', 4) + wins([344], 206, 13, 24) + marks('M214 260H350') + pine(62, 268, 66, 4) + pine(94, 270, 48, 4),

  // Klondike Gold Rush, Seattle: the Cadillac Hotel below Mount Rainier.
  klse: () => ink('M0 190C60 176 100 150 132 116L160 84L186 70L214 74L244 104C280 144 330 178 400 190V230H0Z') + marks('M186 84L176 108L188 124M214 88L222 112L212 130M156 106L146 128M246 124L258 146M134 134L120 156')
    + ink('M0 246H400V274H0Z') + lifted('M104 250V132H296V250Z', 6) + lifted('M96 136V122H304V136Z', 3) + line(Array.from({ length: 14 }, (_, i) => `M${108 + i * 14} 130V138`).join(''), 4, 'black')
    + cut([116, 146, 176, 206, 236, 266].map(x => arched(x, 170, 17, 26) + box(x, 178, 17, 22)).join('')) + line([116, 146, 176, 206, 236, 266].map(x => `M${x} 159H${x + 17}M${x} 189H${x + 17}M${x + 8.5} 146V170M${x + 8.5} 178V200`).join(''), 2.2) + marks('M104 207H296')
    + cut([112, 148, 218, 254].map(x => box(x, 214, 28, 28)).join('')) + ink([112, 148, 218, 254].map(x => box(x + 4, 222, 9, 20) + box(x + 15, 222, 9, 20)).join('')) + cut(arched(186, 250, 26, 36)) + ink(arched(191, 250, 16, 28))
    + lifted('M302 152H330V212H302Z', 3) + line('M296 158H304M296 206H304', 4) + marks('M308 160H324M308 170H324M308 180H324M308 190H324M308 200H324') + lampPost(72, 264, 88) + marks('M50 262H60M100 262H190M210 262H320'),

  // Lewis and Clark: Fort Clatsop among the Sitka spruce.
  lewi: () => [[58, 150], [92, 176], [128, 158], [166, 186], [234, 184], [270, 160], [306, 178], [342, 150]].map(([x, h]) => pine(x, 226, h, 4)).join('') + ground(224)
    + lifted('M56 246V194H160V246Z', 5) + lifted('M46 198L62 176H166L170 198Z', 4) + marks('M56 208H160M56 220H160M56 232H160M56 188H164') + lifted('M240 246V194H344V246Z', 5) + lifted('M230 198L234 176H338L354 198Z', 4) + marks('M240 208H344M240 220H344M240 232H344M236 188H344')
    + holes([84, 206, 14, 14], [300, 206, 14, 14]) + lifted([164, 174, 184, 206, 216, 226].map(x => `M${x} 246V188L${x + 4.5} 180L${x + 9} 188V246Z`).join(''), 2) + holes([194, 200, 12, 46]) + lifted('M160 200V192H240V200Z', 2) + flag(200, 122, 70, 34) + marks('M70 260H150M176 256H224M250 260H330'),

  // Lowell: the Boott Cotton Mills on the canal.
  lowe: () => cloud(276, 86, 60) + lifted('M88 220L94 74H112L118 220Z', 4) + marks('M94 84H112M94 92H112') + ink('M0 218H400V274H0Z')
    + house({ x: 164, y: 230, w: 186, st: 4, sh: 27, bays: 9, roof: 'flat', rh: 7, door: -1, ww: 11 }) + lifted('M126 232V98H172V232Z', 5) + lifted('M120 102V90H178V102Z', 3) + line('M126 86V92M138 86V92M150 86V92M162 86V92M172 86V92', 5) + wins([134, 152], 112, 11, 18) + wins([134, 152], 144, 11, 18) + wins([134, 152], 176, 11, 18) + wins([134, 152], 206, 11, 16)
    // The counting house and its belfry.
    + lifted('M40 234V194H122V234Z', 4) + lifted('M34 198L50 170H112L130 198Z', 4) + lifted('M60 172V148H82V172Z', 3) + lifted('M56 150L71 128L86 150Z', 3) + dot(71, 160, 6, 'black') + wins([50, 72, 94], 206, 12, 18)
    + line('M40 236H360M40 246H360', 3, 'black') + line(Array.from({ length: 27 }, (_, i) => `M${46 + i * 12} 236V246`).join(''), 2.4, 'black') + line('M50 262q7 -6 14 0t14 0t14 0t14 0t14 0t14 0M180 264q7 -6 14 0t14 0t14 0t14 0t14 0M286 262q7 -6 14 0t14 0t14 0t14 0', 3.8, 'black'),

  // Lyndon B. Johnson: the Texas White House.
  lyjo: () => ground(240) + lifted('M218 244V154L262 110L306 154V244Z', 6) + lifted('M206 160L262 102L318 160L310 168L262 118L214 168Z', 3) + marks('M222 172H302M222 206H302') + win(253, 130, 18, 24) + wins([232, 276], 178, 16, 24) + wins([232, 276], 212, 16, 28)
    + lifted('M90 244V156H220V244Z', 5) + lifted('M80 160L96 128H226L222 160Z', 4) + marks('M94 142H220') + ink(box(130, 108, 16, 24)) + holes([98, 162, 116, 34], [98, 206, 116, 38]) + ink([110, 142, 174].map(x => box(x, 168, 14, 28) + box(x, 212, 14, 32)).join('') + box(196, 168, 10, 28))
    + line('M96 160V244M128 160V244M160 160V244M192 160V244M218 160V244', 5) + line('M92 200H220', 6) + line('M96 184H218', 3) + line('M100 198L114 186M114 198L100 186M118 198L126 186M132 198L156 186M156 198L132 186M164 198L188 186M188 198L164 186M196 198L214 186M214 198L196 186', 1.8)
    // The live oak.
    + lifted('M322 274C334 240 332 200 326 150L346 146L350 182C352 214 354 246 364 274Z', 4) + lifted('M282 122C274 94 304 74 328 84C344 66 392 74 396 104C410 134 392 164 364 158C346 174 312 170 306 154C290 156 278 140 282 122Z', 5) + marks('M304 112C314 104 326 106 330 114M344 98C354 94 364 98 366 106M328 142C338 136 348 138 352 146') + flag(66, 118, 130, 32) + marks('M80 258H190M230 262H300'),

  // Marsh-Billings-Rockefeller: autumn on Mount Tom, and the Pogue.
  mabi: () => sun(290, 98, 24) + range('M0 150C40 118 90 98 136 108C176 116 206 142 246 134C300 122 350 134 400 152', 'M86 116C98 130 104 146 106 162M140 122C152 136 160 150 164 166M300 140C308 150 314 160 316 170')
    + cut('M0 190C120 178 280 178 400 190V196H0Z') + ink('M0 196H400V210H0Z') + maples(204, [56, 0.72], [86, 0.95], [120, 0.7], [152, 0.86], [186, 0.64], [220, 0.84], [254, 0.7], [288, 0.98], [322, 0.76], [350, 0.9])
    + cut('M0 208H400V274H0Z') + ink('M0 250C60 240 110 252 140 274H0ZM400 246C350 238 300 252 276 274H400Z') + line('M54 218H98M116 218H170M190 218H244M262 218H318M332 218H350M84 228H142M168 228H210M236 228H300M120 238H176M212 238H262M160 250H238M178 262H230', 4.4)
    // A sugar maple leaf, falling.
    + lifted('M200 142L194 128L180 134L183 122L168 118L178 110L170 98L184 100L187 90L195 100L200 82L205 100L213 90L216 100L230 98L222 110L232 118L217 122L220 134L206 128Z', 5) + line('M200 124V152', 3.4) + marks('M200 104V132M200 126L186 112M200 126L214 112'),

  // Martin Luther King, Jr.: Ebenezer Baptist Church.
  malu: () => tree(60, 250, 1.15) + tree(344, 250, 1.1) + ground(248)
    + lifted('M142 250V130L200 92L258 130V250Z', 6) + marks('M150 132L200 100L250 132') + cut(arched(170, 172, 17, 40) + arched(191.5, 172, 17, 52) + arched(213, 172, 17, 40)) + line('M178 136V172M200 124V172M221 136V172M170 156H187M191 150H209M213 156H230', 2.4)
    + [[100, 72], [254, 88]].map(([x, t]) => lifted(`M${x} 250V${t}H${x + 46}V250Z`, 5) + lifted(`M${x - 5} ${t + 4}V${t - 6}H${x + 51}V${t + 4}Z`, 3) + marks(`M${x + 4} ${t + 14}H${x + 42}`) + cut(arched(x + 14, t + 70, 18, 46)) + line(`M${x + 23} ${t + 28}V${t + 70}M${x + 14} ${t + 52}H${x + 32}`, 2.4) + win(x + 15, 176, 16, 26)).join('')
    + marks('M142 186H258') + win(191, 196, 18, 18) + holes([110, 214, 26, 36], [264, 214, 26, 36]) + ink(box(115, 219, 7, 31) + box(124, 219, 7, 31) + box(269, 219, 7, 31) + box(278, 219, 7, 31)) + wins([156, 188, 224], 224, 18, 18) + steps(123, 260, 32) + steps(277, 260, 32) + marks('M160 262H240'),

  // Manhattan Project: the B Reactor on the Hanford plain.
  mapr: () => cloud(66, 98, 60) + cloud(276, 120, 60) + range('M0 194C80 176 160 182 220 178C300 172 350 180 400 190')
    + lifted('M258 232L263 72H281L286 232Z', 4) + marks('M263 84H281M263 94H281') + ink('M0 226H400V274H0Z')
    + lifted('M78 240V202H128V176H156V136H182V112H232V146H254V192H318V240Z', 6) + marks('M128 202H250M156 176H250M182 146H232M156 138V174M182 114V144M228 150V236M128 206V236M254 194V236') + holes([192, 122, 10, 12], [212, 122, 10, 12], [164, 152, 9, 12], [138, 186, 9, 10], [90, 212, 12, 12], [108, 212, 12, 12], [268, 204, 12, 14], [292, 204, 12, 14], [184, 212, 24, 28])
    + line('M196 112V92M218 112V98', 4) + marks('M50 254H140M170 260H260M280 252H350') + sage(66, 272, 0.8) + sage(338, 272, 0.9) + sage(220, 274, 0.6),

  // Minute Man: the North Bridge, and the farmer with his musket.
  mima: () => maples(180, [60, 1.05], [100, 0.8], [300, 0.9], [342, 1.15]) + ink('M0 178C100 172 300 172 400 178V210H0Z')
    + sea(214) + line('M130 214C190 182 280 182 356 206', 22, 'black') + line('M130 214C190 182 280 182 356 206', 9) + line('M136 190C194 160 282 160 356 184', 4.6) + line('M150 182V206M184 170V196M218 165V190M252 164V190M286 168V194M320 176V200', 4.4) + line('M184 200V244M184 226L202 200M252 196V246M286 200V246M320 206V242M218 196V246', 5) + line('M184 200V244M252 196V246M286 200V246M320 206V242M218 196V246', 5)
    + ink('M0 204C50 200 110 206 136 222L128 274H0Z')
    // The statue: hat, coat, musket, and the plow at his side.
    + lifted('M74 232V190H120V232ZM68 194V184H126V194ZM66 240V230H128V240Z', 4) + marks('M84 204H110M84 214H110')
    + lifted('M90 184L94 152L88 128C88 118 94 114 100 114C108 114 112 120 112 128L108 150L114 184H105L101 160L98 184Z', 4) + dot(100, 105, 9.5, 'black') + dot(100, 105, 7) + lifted('M88 102C94 95 106 95 112 102L108 98H92Z', 2) + line('M116 182L120 92', 8, 'black') + line('M116 182L120 92', 3.6) + line('M108 126L118 136M90 126L82 146L78 166', 4.6) + lifted('M66 184L82 164L90 184Z', 2),

  // Morristown: the Wick House at Jockey Hollow.
  morr: () => ground(240) + house({ x: 152, y: 242, w: 172, st: 1, sh: 52, bays: 4, roof: 'side', rh: 62, ch: [238], door: 1, ww: 18 }) + ink(box(224, 96, 28, 40)) + lifted(box(220, 94, 36, 8), 2)
    + lifted('M70 274C80 240 82 206 76 176L56 156L66 148L82 160L88 130H100L98 160L120 142L128 150L102 178C98 210 102 244 114 274Z', 5)
    + lifted('M36 146C26 118 44 94 68 96C76 72 116 70 126 92C152 90 164 122 148 142C142 160 112 162 102 148C88 162 54 164 36 146Z', 5) + marks('M58 118C66 108 80 110 86 118M104 102C114 98 126 104 128 112M108 134C118 128 130 130 134 138')
    + [[134, 176], [152, 196], [44, 190], [130, 214]].map(([x, y]) => ink(`M${x} ${y}l5 -6l5 6l-5 6z`)).join('') + rails(126, 356, 274, 7),

  // Natchez: Melrose.
  natc: () => tree(58, 250, 1.5) + tree(346, 250, 1.45) + ground(246)
    + lifted('M94 248V126H306V248Z', 6) + lifted('M84 130V118H316V130Z', 3) + marks('M94 136H306') + line(Array.from({ length: 15 }, (_, i) => `M${130 + i * 10} 98V88`).join(''), 2.6) + line('M126 88H274M126 98H274', 4) + lifted('M100 118L120 100H280L300 118Z', 3) + wins([102, 280], 148, 16, 32) + wins([102, 280], 200, 16, 34) + line('M98 148V180M122 148V180M276 148V180M300 148V180M98 200V234M122 200V234M276 200V234M300 200V234', 4, 'black')
    + holes([134, 140, 132, 108]) + ink(box(160, 152, 14, 30) + box(192, 150, 16, 32) + box(226, 152, 14, 30) + box(160, 204, 14, 34) + box(191, 200, 18, 48) + box(226, 204, 14, 34)) + line('M134 190H266', 5) + line('M134 178H266', 2.6) + line(Array.from({ length: 16 }, (_, i) => `M${138 + i * 8.3} 178V190`).join(''), 1.6)
    + portico(128, 272, 248, 112, 4, 38) + steps(200, 260, 100, 3) + marks('M56 262H120M280 262H344'),

  // New Bedford Whaling: a whale's flukes beside a whaleship.
  nebe: () => sun(92, 104, 24) + gull(300, 88, 0.9) + gull(330, 106, 0.7) + ship(268, 212, 0.86, true) + sea(206)
    + `<path d="M118 262C130 236 132 212 126 186C106 188 76 180 56 150C82 142 110 146 130 166C146 142 172 132 202 138C192 170 166 186 148 186C146 212 152 238 172 262Z" fill="white" stroke="black" stroke-width="14" paint-order="stroke" stroke-linejoin="round"/>` + marks('M76 156C94 158 110 166 122 176M184 146C168 150 154 160 144 174M136 196C140 214 138 232 134 250')
    + line('M92 262C104 252 118 250 126 258C134 248 152 248 160 258C172 250 188 254 196 264', 6, 'black') + line('M92 268C104 258 118 256 126 264C134 254 152 254 160 264C172 256 188 260 196 270', 4),

  // Nez Perce: a tipi below the Clearwater hills.
  nepe: () => sun(98, 108, 24) + [[270, 88], [288, 80], [306, 86], [324, 96], [252, 98]].map(([x, y]) => gull(x, y, 0.55)).join('') + range('M0 176C40 150 80 138 120 146C180 124 260 130 300 148C340 142 372 156 400 172', 'M70 152C80 164 84 176 86 190M300 156C294 168 290 178 290 190M334 154C340 166 342 178 342 190M116 154C122 164 126 174 126 184')
    + ground(226) + line('M200 112L168 54M200 112L184 48M200 112L200 44M200 112L216 48M200 112L234 56', 7, 'black') + line('M200 112L168 54M200 112L184 48M200 112L200 44M200 112L216 48M200 112L234 56', 3.4)
    + lifted('M122 252L194 106H206L278 252C230 260 170 260 122 252Z', 7) + marks('M182 130C194 134 206 134 218 130M200 136V196') + cut('M186 256C186 226 192 212 200 202C208 212 214 226 214 256Z')
    + line('M132 236L142 250L152 236L162 252L172 237L180 253M268 236L258 250L248 236L238 252L228 237L220 253', 3.4, 'black') + lifted('M206 108L232 122L222 142Z', 3) + pine(62, 254, 60, 4) + pine(338, 254, 70, 4) + pine(314, 256, 46, 4) + marks('M60 264H110M290 264H340'),

  // Ocmulgee Mounds: the earth lodge, and the Great Temple Mound.
  ocmu: () => sun(302, 112, 26) + cloud(76, 98, 60) + ink('M0 192C100 186 300 186 400 192V274H0Z') + tree(52, 194, 0.55) + tree(346, 194, 0.55) + tree(326, 194, 0.42)
    + lifted('M74 200L112 136H226L266 200Z', 6) + marks('M126 148H212M160 160V196M178 160V196M160 166H178M160 176H178M160 186H178')
    + lifted('M128 258C138 212 184 184 236 184C290 184 334 214 344 258Z', 7) + marks('M160 226C172 210 188 202 204 198M268 198C288 202 304 214 314 228') + holes([212, 214, 48, 44]) + lifted('M206 260V210H218V260ZM254 260V210H266V260Z', 3) + lifted('M200 214V204H272V214Z', 3) + ink(box(226, 222, 20, 36))
    + ground(256) + grass(68, 272, 28) + grass(104, 270, 24) + grass(172, 274, 18) + grass(300, 274, 20) + grass(338, 272, 26),

  // Palo Alto: a Mexican eight-pounder on the coastal prairie.
  paal: () => sun(200, 120, 36) + line('M60 96H126M280 92H340M66 134H118M284 136H344', 4) + ink('M0 196C100 190 300 190 400 196V274H0Z') + [56, 80, 104, 296, 322, 346].map((x, i) => sage(x, 198, 0.7 + (i % 3) * 0.16)).join('')
    // Spanish dagger.
    + line('M320 262V214', 13, 'black') + line('M320 262V214', 7) + line(Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1.1 - (i * 1.2) / 10); return `M320 212L${f1(320 + Math.cos(a) * 32)} ${f1(212 - Math.sin(a) * 32)}`; }).join(''), 7, 'black') + line(Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1.1 - (i * 1.2) / 10); return `M320 212L${f1(320 + Math.cos(a) * 32)} ${f1(212 - Math.sin(a) * 32)}`; }).join(''), 4)
    + cannon(178, 258, 1.7, 1)
    + grass(66, 270, 26) + grass(104, 272, 24) + grass(240, 274, 24) + grass(280, 272, 26) + grass(350, 272, 22),

  // Paterson Great Falls: the Passaic going over, under the footbridge.
  pagr: () => cloud(66, 92, 56) + maples(142, [60, 0.7], [90, 0.56], [320, 0.72], [348, 0.56]) + ink('M0 140L130 136L142 150L138 188L148 226L140 274H0ZM400 138L272 134L262 150L268 186L256 226L262 274H400Z')
    + marks('M108 150V190M84 158V214M122 170V232M60 150V194M100 206V250M292 150V196M314 160V218M338 150V190M284 206V250M304 230V258M70 230V256')
    + line('M128 134C168 106 234 106 274 134', 5) + line('M120 126H282', 7) + line('M120 112H282', 3) + line(Array.from({ length: 14 }, (_, i) => `M${124 + i * 12} 112V126`).join(''), 2) + line('M150 124V122M176 124V113M200 124V112M226 124V113M250 124V122', 3)
    // The water.
    + ink('M150 148H254L262 160L268 188L258 226V250H146V226L138 188L142 160Z') + line('M158 154C156 180 160 210 156 240M174 152C176 180 172 208 176 238M192 152C190 184 194 208 190 242M210 152C212 180 208 210 212 240M228 152C226 180 232 206 228 238M244 154C246 180 242 208 246 236', 6, 'black')
    + ink('M0 250H400V274H0Z') + cut('M132 250C140 238 154 240 160 246C168 236 184 236 190 246C200 236 214 236 220 246C230 236 244 238 248 246C256 240 268 242 272 252C230 258 170 258 132 250Z') + line('M52 262q7 -6 14 0t14 0t14 0t14 0M176 266q7 -6 14 0t14 0t14 0M276 262q7 -6 14 0t14 0t14 0t14 0', 3.8, 'black')
    + lifted('M40 262V216H92V262Z', 4) + lifted('M34 220L66 198L98 220Z', 3) + cut(arched(48, 250, 14, 24) + arched(70, 250, 14, 24)),

  // Pecos: the mission church, and a ladder out of a kiva.
  peco: () => sun(312, 106, 24) + cloud(60, 100, 54) + cloud(250, 86, 40) + range('M0 192C80 176 300 176 400 188')
    + lifted('M80 230V176L90 170V136L104 128L112 132V122L132 110L150 116V104L178 92L208 96L222 108V126L238 134V160L254 172L258 194L284 204V230Z', 7)
    + holes([116, 146, 24, 22], [186, 122, 22, 24]) + ink(box(116, 142, 24, 4)) + marks('M96 184H120M150 134H172M150 172H176M196 162H218M212 188H240M112 206H140M168 206H196M222 212H246M96 150H106M156 118H168')
    + ground(224) + lifted('M210 246C216 232 306 230 316 246C312 260 218 262 210 246Z', 4) + cut('M222 246C230 238 296 238 304 246C296 254 230 254 222 246Z') + line('M250 250L276 164M268 250L294 164M255 234H273M260 218H278M265 202H283M270 186H288', 8, 'black') + line('M250 250L276 164M268 250L294 164M255 234H273M260 218H278M265 202H283M270 186H288', 3.8)
    + lifted('M44 262V248H150V240H186V262Z', 3) + marks('M56 254H76M90 256H112M124 252H142M156 248H176') + sage(336, 262, 1) + sage(330, 226, 0.6),

  // Pu'uhonua o Hōnaunau: the Great Wall, a thatched house, and the cove.
  puho: () => sun(96, 122, 26) + [[180, 150], [212, 130], [306, 158], [338, 138], [272, 118]].map(([x, h], i) => cabbagePalm(x, 226, h, 20 + (i % 2) * 3)).join('') + ink('M0 220H400V274H0Z')
    + lifted('M200 232V190H376V232Z', 5) + marks('M212 200H236M248 198H270M284 202H306M320 198H344M222 212H246M260 212H280M296 214H320M334 212H354M208 224H232M246 226H268M284 226H304M322 226H346')
    // The thatched house.
    + lifted('M82 236L128 144H134L180 236Z', 6) + marks('M126 160L112 190M131 156V190M136 160L150 190M106 200L96 222M120 200L114 226M144 200L148 226M156 200L166 222') + cut(box(120, 206, 22, 30))
    + cut('M0 238C80 230 160 246 240 240C300 236 350 244 400 240V247C340 252 290 244 240 248C160 254 80 238 0 246Z')
    // A canoe drawn up at the landing.
    + lifted('M206 260C230 270 296 270 326 254L330 260C300 280 224 280 202 266Z', 3) + line('M236 264C232 250 250 246 262 246M292 264C288 250 296 246 304 244M246 246H318', 3.4, 'black') + line('M54 262q7 -6 14 0t14 0t14 0t14 0t14 0t14 0', 3.8, 'black'),

  // Pullman: the clock tower of the Administration Building.
  pull: () => ground(246) + house({ x: 44, y: 248, w: 118, st: 2, sh: 34, bays: 6, roof: 'side', rh: 24, door: -1, ww: 10 }) + house({ x: 238, y: 248, w: 118, st: 3, sh: 34, bays: 6, roof: 'side', rh: 22, door: -1, ch: [256, 330], ww: 10 })
    + lifted('M150 250V156H250V250Z', 5) + lifted('M140 160L166 134H234L260 160Z', 4) + cut([160, 188, 216].map(x => arched(x, 212, 24, 40)).join('')) + line([160, 188, 216].map(x => `M${x + 12} 174V212M${x} 196H${x + 24}`).join(''), 2.4) + marks('M150 220H250')
    + lifted('M174 160V96H226V160Z', 5) + lifted('M168 100V90H232V100Z', 3) + dot(200, 116, 15, 'black') + dot(200, 116, 11.4) + line('M200 116V107M200 116L207 120', 2.6, 'black') + cut(arched(182, 156, 14, 18) + arched(204, 156, 14, 18)) + lifted('M172 90L188 58H212L228 90Z', 4) + marks('M182 78H218') + lifted('M190 60V52H210V60Z', 2) + lifted('M190 52L200 34L210 52Z', 2)
    + cut(arched(184, 250, 32, 26)) + ink(arched(190, 250, 20, 19)) + steps(200, 260, 44) + lampPost(110, 264, 60) + lampPost(290, 264, 60),

  // Reconstruction Era: Brick Baptist Church on Saint Helena.
  reer: () => ground(246) + lifted('M126 248V142H272V248Z', 6) + lifted('M112 148L199 92L286 148Z', 5) + marks('M136 142L199 102L262 142') + dot(199, 124, 8, 'black') + dot(199, 124, 4) + marks('M126 196H272M126 156H140M258 156H272M126 230H138M260 230H272')
    + wins([142, 188, 234], 158, 20, 32) + holes([144, 208, 24, 40], [230, 208, 24, 40]) + ink(box(149, 213, 6, 35) + box(157, 213, 6, 35) + box(235, 213, 6, 35) + box(243, 213, 6, 35)) + lifted('M136 212L144 200H168L176 212ZM222 212L230 200H254L262 212Z', 3) + win(190, 210, 18, 24) + steps(156, 258, 32) + steps(242, 258, 32)
    + [64, 336].map(x => lifted(`M${x - 14} 262C${x - 6} 236 ${x - 6} 200 ${x - 10} 160H${x + 10}C${x + 6} 200 ${x + 6} 236 ${x + 14} 262Z`, 4) + lifted(`M${x - 46} 150C${x - 52} 116 ${x - 22} 96 ${x} 106C${x + 24} 94 ${x + 54} 118 ${x + 46} 148C${x + 34} 164 ${x + 10} 162 ${x} 152C${x - 14} 164 ${x - 38} 162 ${x - 46} 150Z`, 4) + [-34, -22, -8, 8, 20, 34].map((d, i) => lifted(`M${x + d - 4} 150C${x + d - 5} ${166 + (i % 3) * 10} ${x + d - 1} ${178 + (i % 3) * 10} ${x + d} ${186 + (i % 3) * 10}C${x + d + 3} ${176 + (i % 3) * 10} ${x + d + 5} ${166 + (i % 3) * 10} ${x + d + 4} 150Z`, 1.6)).join('')).join('') + marks('M80 268H140M260 268H320'),

  // Rosie the Riveter: a whirley crane over a Liberty ship on the ways.
  rori: () => sun(96, 104, 24) + cloud(230, 84, 50) + ink('M0 206H400V274H0Z')
    // The crane.
    + line('M286 214L296 130M334 214L324 130M290 176H330M288 196H332M296 152H324M290 176L324 152M330 176L296 152', 9, 'black') + line('M286 214L296 130M334 214L324 130', 5.4) + line('M290 176H330M288 196H332M296 152H324M290 176L324 152M330 176L296 152', 3) + lifted('M290 132V104H336V132Z', 4) + lifted('M286 106L300 92H328L340 106Z', 3) + holes([298, 112, 12, 11])
    + line('M298 116L168 62M306 94L168 62M306 94V74L334 100M306 74L168 62', 7, 'black') + line('M298 116L168 62M306 94L168 62', 4.4) + line('M280 90L276 107M256 83L248 95M232 78L222 85M306 94V74L334 100M306 74L168 62', 2.4) + line('M170 64V130', 2.6) + lifted('M152 146V132H188V146Z', 2) + line('M170 122L156 132M170 122L184 132', 2.4)
    // The ship.
    + lifted('M56 198L70 254H268L300 188H270V198Z', 6) + marks('M66 214H290M72 236H278') + dot(276, 204, 3, 'black') + lifted('M130 200V178H206V200ZM146 180V162H194V180Z', 4) + holes([152, 168, 8, 7], [166, 168, 8, 7], [180, 168, 8, 7], [138, 185, 8, 7], [154, 185, 8, 7], [170, 185, 8, 7], [186, 185, 8, 7]) + line('M92 198V156M244 198V152M92 160L112 190M244 158L224 190', 4)
    + line(Array.from({ length: 9 }, (_, i) => `M${80 + i * 23} 258L${74 + i * 24} 272`).join(''), 5, 'black'),

  // San Antonio Missions: the bell wall at Espada.
  saan: () => sun(94, 112, 26) + cloud(280, 100, 56) + tree(344, 244, 1.05) + ground(240)
    + lifted('M104 244V170H120V150H280V170H296V244Z', 5) + lifted('M138 158V112H154V84H168C170 68 184 60 200 54C216 60 230 68 232 84H246V112H262V158Z', 6) + line('M200 56V46M195 50H205', 3)
    + cut(arched(188, 98, 24, 28) + arched(154, 146, 26, 32) + arched(220, 146, 26, 32)) + [[200, 80, 1], [167, 124, 1.05], [233, 124, 1.05]].map(([x, y, s]) => ink(`M${x} ${y - 5 * s}C${x - 6 * s} ${y - 4 * s} ${x - 6 * s} ${y + 6 * s} ${x - 9 * s} ${y + 11 * s}H${x + 9 * s}C${x + 6 * s} ${y + 6 * s} ${x + 6 * s} ${y - 4 * s} ${x} ${y - 5 * s}Z`) + line(`M${x - 11 * s} ${y - 6 * s}H${x + 11 * s}`, 2.6)).join('')
    + marks('M144 104H160M240 104H256M146 154H168M232 156H256M112 184H136M264 180H288M116 206H140M262 206H286M108 228H132M268 228H290')
    // The broken Moorish arch over the door.
    + cut('M176 244V206C168 204 166 194 172 188C172 176 186 168 200 168C214 168 228 176 228 188C234 194 232 204 224 206V244Z') + ink('M184 244V204C178 200 178 192 184 188C186 180 192 176 200 176C208 176 214 180 216 188C222 192 222 200 216 204V244Z') + marks('M200 182V244M188 212H212')
    + lifted('M40 260V232L56 226L70 236L86 238V260Z', 4) + marks('M48 240H60M56 250H76') + sage(316, 266, 0.9) + sage(116, 266, 0.7),

  // San Francisco Maritime: Balclutha at Hyde Street Pier, with Alcatraz beyond.
  safr: () => gull(88, 104, 0.9) + gull(318, 96, 0.8) + ink('M232 188L250 174L282 168H322L346 178L364 188Z') + lifted('M306 170V138H314V170Z', 2) + dot(310, 136, 5) + lifted('M268 170V160H298V170Z', 2) + ink('M0 186C40 172 90 170 130 186Z')
    + ship(190, 218, 1.22, false) + sea(212)
    + lifted('M280 230V216H400V230Z', 4) + line('M292 230V262M318 230V262M344 230V262', 10, 'black') + line('M292 230V262M318 230V262M344 230V262', 5.4) + line('M286 208H400M296 208V218M320 208V218M344 208V218', 7, 'black') + line('M286 208H400M296 208V218M320 208V218M344 208V218', 3),

  // Saint-Gaudens: Aspet, and Mount Ascutney across the river.
  saga: () => range('M0 170C60 158 100 130 140 104C160 92 178 94 198 108C240 140 310 156 400 166', 'M150 112C158 128 160 142 158 156M176 108C188 122 196 138 200 152M118 130C124 140 126 150 126 158')
    + ground(240) + house({ x: 130, y: 242, w: 146, sh: 46, bays: 5, roof: 'side', rh: 30, ch: [144, 262], dormers: 1, ww: 12 }) + veranda(272, 332, 242, 44, 4) + lifted('M190 206C190 194 216 194 216 206Z', 2)
    // Birches.
    + [[62, 0], [92, 1], [346, 0]].map(([x, k]) => line(`M${x} 262C${x + 3} 210 ${x - 3} 150 ${x + (k ? 6 : -4)} 84`, 12, 'black') + line(`M${x} 262C${x + 3} 210 ${x - 3} 150 ${x + (k ? 6 : -4)} 84`, 7) + line([240, 218, 196, 174, 152, 130].map((y, i) => `M${x - (i % 2 ? 3 : 0)} ${y}H${x + (i % 2 ? 1 : 4)}`).join(''), 2.6, 'black') + line(`M${x} 150L${x + 20} 118M${x - 1} 136L${x - 18} 106M${x - 1} 118L${x + 14} 92`, 7, 'black') + line(`M${x} 150L${x + 20} 118M${x - 1} 136L${x - 18} 106M${x - 1} 118L${x + 14} 92`, 3)).join('')
    + lifted('M116 268V252H188V268ZM218 268V252H322V268Z', 3) + marks('M126 260H176M230 260H310') + cut('M192 248H214L222 274H184Z') + line('M190 256H216M187 265H219', 3),

  // San Juan Island: American Camp above the strait, and an orca.
  sajh: () => sun(300, 116, 28) + ink('M0 152C40 146 120 142 180 152L230 166H0Z') + flag(112, 62, 88, 42) + lifted('M138 154V132H182V154Z', 3) + lifted('M132 134L144 120H176L188 134Z', 3) + wins([144, 156, 168], 138, 7, 10) + pine(66, 152, 40, 3) + pine(84, 152, 30, 3)
    + ink('M0 162H400V274H0Z') + cut('M0 166C80 160 160 164 232 170L400 168V173L232 176C160 170 80 166 0 172Z') + line('M250 188q7 -6 14 0t14 0t14 0t14 0t14 0M60 190q7 -6 14 0t14 0t14 0M44 214q7 -6 14 0t14 0t14 0', 3.8, 'black')
    // The orca.
    + `<path d="M124 228C146 202 178 192 210 194C214 176 222 158 236 146C238 164 240 182 246 196C274 200 300 214 318 230C304 238 286 240 268 240C240 246 190 246 160 238C146 234 134 232 124 228Z" fill="white" stroke="black" stroke-width="14" paint-order="stroke" stroke-linejoin="round"/>` + cut('M146 220C152 212 166 208 176 212C170 220 156 224 146 220ZM136 230C170 236 200 232 220 238C200 244 160 240 136 230ZM238 206C250 202 264 206 270 214C258 218 246 214 238 206Z') + dot(140, 223, 2, 'black')
    + lifted('M306 224C322 220 330 208 334 194L346 208L364 204C356 222 338 236 312 238Z', 4) + line('M52 262q7 -6 14 0t14 0t14 0t14 0M150 260q7 -6 14 0t14 0t14 0M250 262q7 -6 14 0t14 0t14 0t14 0', 3.8, 'black'),

  // Salem Maritime: Friendship at Derby Wharf, and the wharf's light.
  sama: () => sun(96, 110, 22) + cloud(110, 84, 46) + ship(222, 210, 1.18, false) + sea(208)
    + ink('M0 214H98L112 230H0Z') + lifted('M54 222V164H92V222Z', 5) + lifted('M48 166V158H98V166Z', 2) + lifted('M62 158V142H84V158Z', 3) + lifted('M58 144L73 130L88 144Z', 2) + win(66, 178, 14, 18) + holes([68, 204, 11, 18]) + cut(box(66, 146, 4, 10) + box(76, 146, 4, 10))
    + lifted('M0 224H124V236H0Z', 3) + marks('M50 230H70M82 230H104') + line('M52 238V258M78 238V258M104 238V256', 7, 'black'),

  // Saratoga: the monument at Victory, over the fields.
  sara: () => lifted('M164 226L182 96L200 50L218 96L236 226Z', 6) + marks('M188 104H212M186 124H214M183 146H217') + cut(arched(192, 122, 16, 22) + arched(190, 178, 20, 34)) + line('M200 148V178M190 164H210', 2.4)
    + lifted('M150 236V194L174 164L190 194V236ZM210 236V194L226 164L250 194V236Z', 4) + lifted('M172 238V194L200 158L228 194V238Z', 5) + cut(arched(186, 238, 28, 40)) + ink(arched(191, 238, 18, 33)) + holes([164, 200, 9, 18], [227, 200, 9, 18])
    + pine(62, 238, 112) + pine(94, 238, 84) + pine(338, 238, 118) + pine(308, 238, 84) + pine(124, 236, 56) + pine(280, 236, 56) + ground(236) + cannon(98, 272, 0.62, 1) + cannon(302, 272, 0.62, -1) + marks('M170 254H230M180 264H220'),

  // Salt River Bay: a kayak among the mangroves.
  sari: () => sun(292, 108, 24) + cloud(80, 100, 54) + range('M0 184C50 156 100 130 150 134C200 140 230 166 270 168C320 160 360 164 400 176', 'M112 146C122 158 128 170 130 182M156 146C168 158 176 168 180 180')
    + lifted('M126 142V122H190V142Z', 3) + lifted('M120 124L132 112H184L196 124Z', 3) + holes([134, 128, 8, 14], [148, 128, 8, 14], [162, 128, 8, 14], [176, 128, 8, 14]) + cabbagePalm(98, 156, 46, 12) + cabbagePalm(216, 158, 44, 12) + sea(190)
    // Mangroves on their stilts.
    + [[62, 1.05], [342, 1.1]].map(([x, s]) => line(`M${x} ${200}L${x - 26 * s} 238M${x} 200L${x - 12 * s} 240M${x} 200L${x + 3} 242M${x} 200L${x + 16 * s} 240M${x} 200L${x + 28 * s} 236`, 9, 'black') + line(`M${x} ${200}L${x - 26 * s} 238M${x} 200L${x - 12 * s} 240M${x} 200L${x + 3} 242M${x} 200L${x + 16 * s} 240M${x} 200L${x + 28 * s} 236`, 4) + lifted(`M${x - 36 * s} 204C${x - 50 * s} 182 ${x - 30 * s} 162 ${x - 12 * s} 170C${x - 2} 154 ${x + 26 * s} 160 ${x + 26 * s} 174C${x + 46 * s} 178 ${x + 44 * s} 204 ${x + 24 * s} 206C${x + 8} 212 ${x - 20 * s} 214 ${x - 36 * s} 204Z`, 4)).join('')
    // The kayak and paddler.
    + lifted('M116 244C150 254 250 254 288 240C262 266 146 268 116 244Z', 5) + lifted('M188 246L192 220C194 212 210 212 212 220L216 246Z', 3) + dot(202, 204, 11, 'black') + dot(202, 204, 8) + line('M156 206L250 236', 7, 'black') + line('M156 206L250 236', 3.4) + lifted('M148 200L166 204L160 214ZM246 230L262 240L250 244Z', 2) + marks('M140 252H262'),

  // Sitka: a salmon running, below the spruce.
  sitk: () => sun(208, 98, 24) + ink('M0 168C40 150 90 146 130 156C190 138 280 142 330 152C360 150 380 158 400 164V190H0Z') + [[56, 96], [82, 116], [110, 88], [298, 92], [324, 118], [350, 98], [136, 62], [272, 64]].map(([x, h]) => pine(x, 184, h, 4)).join('') + sea(184)
    // The salmon.
    + `<path d="M84 236C104 206 152 186 206 188C246 190 276 204 294 218L334 192C330 212 330 228 340 246L298 236C268 256 220 266 176 262C136 260 104 250 84 236Z" fill="white" stroke="black" stroke-width="14" paint-order="stroke" stroke-linejoin="round"/>` + lifted('M186 190L204 172L226 190Z', 2) + lifted('M170 262L184 274H200L196 262Z', 2)
    + dot(112, 226, 5, 'black') + dot(112, 226, 2) + line('M138 206C148 220 148 240 138 254M84 238C96 238 108 240 116 244', 3.8, 'black') + line('M156 226C200 220 250 220 292 226', 3, 'black') + [[166, 208], [186, 204], [208, 206], [230, 204], [252, 210], [176, 240], [200, 242], [224, 240], [248, 238]].map(([x, y]) => line(`M${x} ${y - 4}C${x + 6} ${y - 3} ${x + 6} ${y + 3} ${x} ${y + 4}`, 2.8, 'black')).join('') + line('M316 212L328 202M314 224L332 228', 3, 'black'),

  // Ste. Geneviève: a French house of upright logs, its porch all around.
  stge: () => tree(62, 244, 1.3) + ground(240)
    + lifted('M74 206L142 92H258L326 206Z', 6) + marks('M134 112H266M122 134H278M108 156H292M94 180H306') + ink(box(186, 66, 28, 34)) + lifted(box(182, 64, 36, 8), 2)
    + holes([84, 208, 232, 34]) + ink(box(104, 208, 192, 34)) + marks(Array.from({ length: 23 }, (_, i) => `M${110 + i * 8} 210V240`).join('')) + holes([128, 212, 18, 22], [254, 212, 18, 22], [172, 210, 18, 32], [210, 210, 18, 32]) + ink(box(131, 215, 12, 16) + box(257, 215, 12, 16) + box(175, 213, 12, 29) + box(213, 213, 12, 29))
    + line('M82 204V244M116 204V244M156 204V244M200 204V244M244 204V244M284 204V244M318 204V244', 9, 'black') + line('M82 204V244M116 204V244M156 204V244M200 204V244M244 204V244M284 204V244M318 204V244', 5) + lifted('M72 246V238H328V246Z', 3) + steps(200, 258, 40) + pickets(44, 170, 274, 28) + pickets(232, 356, 274, 28),

  // Tumacácori: the mission church, its bell tower never finished.
  tuma: () => sun(88, 112, 24) + cloud(120, 88, 50) + range('M0 196L50 178L84 188L300 186L340 164L366 176L400 188') + lifted('M206 148C206 116 246 116 246 148Z', 4) + ground(238)
    + lifted('M106 242V122C126 118 136 100 160 96C184 100 194 118 214 122V242Z', 6) + lifted('M214 242V158H304V242Z', 5) + lifted('M218 162V104H230V96H262V104H280V162Z', 5) + cut(arched(236, 146, 26, 32)) + marks('M222 112H234M266 112H278M222 150H232M266 152H276M222 128H230M268 132H278')
    + marks('M112 128H208M112 168H208M118 110V118') + line('M126 130V166M140 130V166M180 130V166M194 130V166M126 172V240M140 172V240M180 172V240M194 172V240', 4.4, 'black') + holes([152, 138, 16, 24]) + cut(arched(146, 242, 28, 50)) + ink(arched(150, 242, 20, 44)) + marks('M160 202V240M226 180H250M268 196H292M232 214H256M276 226H296')
    + cut('M142 246H178L210 274H110Z') + line('M136 254H184M124 264H198', 3) + tree(338, 250, 0.9) + sage(72, 264, 1) + sage(262, 264, 0.8),

  // Valley Forge: the soldiers' huts, and the Memorial Arch on its hill.
  vafo: () => cloud(66, 100, 50) + cloud(282, 96, 50) + ink('M0 206C80 188 140 176 200 174C260 176 320 188 400 206V274H0Z')
    + lifted('M154 178V84H246V178Z', 6) + lifted('M146 88V76H254V88ZM158 78V66H242V78Z', 3) + marks('M154 100H246M166 72H234') + cut(arched(178, 178, 44, 66)) + marks('M160 108V174M240 108V174')
    + bareTree(112, 200, 0.95) + bareTree(290, 200, 0.95)
    + hut(72, 230, 0.82) + hut(328, 230, 0.82) + hut(116, 262, 1.1) + hut(284, 262, 1.1) + cut('M186 182H214L236 274H164Z') + line('M184 200H214M178 220H222M172 242H228', 3.4),

  // War in the Pacific: Asan Beach, and the islet off Apaca Point.
  wapa: () => sun(200, 142, 40) + sea(186)
    + lifted('M254 196L262 172L276 162L294 166L306 184L314 196Z', 4) + bareTree(282, 168, 0.5) + lifted('M264 140C262 126 282 120 288 128C302 126 306 142 294 146C284 152 266 150 264 140Z', 2) + line('M176 200H224M168 210H232M182 220H218', 5, 'black')
    + lifted('M0 220C60 208 120 214 170 234C220 252 280 240 400 236V274H0Z', 5) + cut('M0 214C60 202 126 208 176 228C226 246 290 234 400 229V234C290 240 224 252 172 234C122 214 60 208 0 220Z') + cabbagePalm(76, 246, 150, 27) + cabbagePalm(112, 252, 112, 23) + cabbagePalm(336, 254, 84, 19) + grass(150, 268, 20) + grass(220, 272, 18) + grass(300, 270, 22),

  // Weir Farm: the painter's house and barn behind the stone wall.
  wefa: () => tree(66, 236, 1.4) + ground(236)
    + lifted('M282 240V156L314 122L346 156V240Z', 4) + lifted('M274 162L314 116L354 162L348 168L314 130L280 168Z', 2) + marks('M296 162V236M314 150V236M332 162V236') + win(306, 160, 16, 20) + holes([298, 200, 32, 40]) + line('M298 200L330 240M330 200L298 240', 3)
    + house({ x: 104, y: 240, w: 164, sh: 46, bays: 5, roof: 'side', rh: 34, ch: [186], dormers: 3, ww: 13 }) + marks('M104 160H112M260 160H268M104 176H110M262 176H268') + veranda(116, 214, 240, 44, 5) + steps(186, 250, 26)
    + lifted('M40 272V254C80 248 130 254 160 252V272ZM208 272V252C250 254 310 248 360 254V272Z', 3) + marks('M50 260H68M80 264H100M112 258H130M140 264H154M218 260H238M250 264H270M284 258H304M316 264H336M344 258H356') + sage(118, 252, 0.7),

  // Women's Rights: the Wesleyan Chapel, and a sunflower for suffrage.
  wori: () => ground(246)
    + lifted('M108 248V146L186 96L264 146V248Z', 6) + lifted('M94 152L186 88L278 152L270 160L186 104L102 160Z', 3) + marks('M108 196H264') + cut(arched(174, 146, 24, 24)) + line('M186 122V146', 2.4) + wins([122, 156, 200, 234], 162, 18, 28) + wins([122, 234], 208, 18, 30) + holes([158, 204, 24, 44], [192, 204, 24, 44]) + ink(box(163, 210, 14, 38) + box(197, 210, 14, 38)) + marks('M108 172H116M256 178H264M108 226H118M108 210H116') + steps(187, 258, 70)
    // The sunflowers.
    + [[318, 132, 1.25, 264], [286, 190, 0.8, 266], [342, 200, 0.74, 266], [72, 178, 0.95, 264]].map(([x, y, s, b]) => line(`M${x} ${b}V${y}`, 10, 'black') + line(`M${x} ${b}V${y}`, 5) + lifted(`M${x} ${b - 14}C${x + 10 * s} ${b - 36} ${x + 24 * s} ${b - 36} ${x + 28 * s} ${b - 32}C${x + 24 * s} ${b - 18} ${x + 12 * s} ${b - 12} ${x} ${b - 14}Z`, 2) + dot(x, y, 27 * s, 'black') + ink(Array.from({ length: 14 }, (_, i) => { const a = (i * Math.PI) / 7, q = (r: number, o: number) => `${f1(x + Math.cos(a + o) * r * s)} ${f1(y + Math.sin(a + o) * r * s)}`; return `M${q(9, -0.2)}L${q(19, -0.17)}L${q(26, 0)}L${q(19, 0.17)}L${q(9, 0.2)}Z`; }).join('')) + dot(x, y, 11.5 * s, 'black') + dot(x, y, 8.6 * s)).join(''),
};
