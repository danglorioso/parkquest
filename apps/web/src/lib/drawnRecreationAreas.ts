import { dune, grass, lamp, sea, stripe, tower, type Tower } from './drawnSeashores';
import { box, cloud, cut, dot, f1, gull, ink, lifted, line, pine, sun, tree } from './drawnStampShapes';

// A scene for each national recreation area, by park code, in place of the
// lake they would all share. Same pen as the other drawn stamps
// (drawnStamp.ts). The soft square frame shows x 40 to 360 from y 46, and the
// name's band starts at y 268.

/** Raise this when a scene here changes, so phones fetch the new images. */
export const REC_AREA_ART_VERSION = 1;

export const REC_AREA_INKS: Record<string, string> = {
  amis: '#1F5C5C', bica: '#5A2418', biso: '#8A5A12', boha: '#2D4F66', chat: '#1F3D2E', chic: '#4A5638',
  cure: '#3A2E5C', dewa: '#1F3D2E', gari: '#2D4F66', gate: '#3D4B5C', glca: '#8C3F1B', goga: '#7A2E3E',
  lake: '#1F5C5C', lamr: '#7B3A1F', laro: '#2D4F66', miss: '#5A2418', samo: '#8A5A12', whis: '#1F3D2E',
};

// ── Pieces ────────────────────────────────────────────────────────────────────

/** A canoe seen from the side, with two people paddling. */
const canoe = (x: number, y: number, s: number) => {
  const p = (dx: number, dy: number) => `${f1(x + dx * s)} ${f1(y + dy * s)}`;
  const paddler = (at: number) =>
    lifted(`M${p(at - 9, 0)}C${p(at - 10, -16)} ${p(at - 6, -23)} ${p(at, -23)}C${p(at + 6, -23)} ${p(at + 10, -16)} ${p(at + 9, 0)}Z`, 3)
    + dot(x + at * s, y - 32 * s, 9.5 * s, 'black') + dot(x + at * s, y - 32 * s, 7 * s)
    + line(`M${p(at + 4, -24)}L${p(at + 22, 12)}`, 9 * s, 'black') + line(`M${p(at + 4, -24)}L${p(at + 22, 12)}`, 3.6 * s);
  return paddler(-28) + paddler(22)
    + lifted(`M${p(-72, -12)}C${p(-60, -2)} ${p(-50, 0)} ${p(-40, 0)}H${f1(x + 40 * s)}C${p(50, 0)} ${p(60, -2)} ${p(72, -12)}C${p(72, 6)} ${p(60, 16)} ${p(44, 16)}H${f1(x - 44 * s)}C${p(-60, 16)} ${p(-72, 6)} ${p(-72, -12)}Z`, 4);
};

const palm = (x: number, y: number, h: number, lean: number) => {
  const tx = x + lean, ty = y - h;
  const fronds = [[-46, 22], [-52, -4], [-34, -26], [-4, -36], [30, -28], [50, -6], [44, 20]].map(([dx, dy]) =>
    lifted(`M${tx} ${ty}Q${f1(tx + dx * 0.5)} ${f1(ty + dy * 0.5 - 17)} ${tx + dx} ${ty + dy}Q${f1(tx + dx * 0.5)} ${f1(ty + dy * 0.5 - 3)} ${tx} ${ty}Z`, 2.4)).join('');
  return lifted(`M${x - 6} ${y}Q${f1(x + lean * 0.2)} ${f1(y - h * 0.5)} ${tx - 3} ${ty}H${tx + 3}Q${f1(x + lean * 0.2 + 9)} ${f1(y - h * 0.5)} ${x + 6} ${y}Z`, 3) + fronds + dot(tx, ty + 2, 5);
};

/** A pale shape: bare paper inside an ink edge. */
export const shape = (d: string) =>
  `<path d="${d}" fill="black" stroke="black" stroke-width="13" stroke-linejoin="round"/><path d="${d}" fill="black" stroke="white" stroke-width="4" stroke-linejoin="round"/>`;

/** Points along a curve from `a` to `b`, pulled toward `c`. */
const along = (a: [number, number], c: [number, number], b: [number, number], n: number) =>
  Array.from({ length: n }, (_, i) => {
    const t = (i + 1) / (n + 1), q = 1 - t;
    return [q * q * a[0] + 2 * q * t * c[0] + t * t * b[0], q * q * a[1] + 2 * q * t * c[1] + t * t * b[1]] as [number, number];
  });

// ── Scenes ────────────────────────────────────────────────────────────────────

export const REC_AREA_SCENES: Record<string, () => string> = {
  // Amistad: a bass jumping, with the highway bridge over the reservoir.
  amis: () => sun(300, 104, 34) + cloud(70, 84, 52)
    + ink(box(0, 176, 400, 8)) + [56, 100, 144, 188, 232, 276, 320].map(x => ink(box(x, 182, 7, 32))).join('')
    + sea(210)
    + '<g transform="translate(196 150) rotate(-38)">'
    + lifted('M-70 2L-108 -28C-100 -8 -100 10 -108 34Z', 5)
    + lifted('M-34 -30L-26 -54L-8 -50L8 -54L24 -46L34 -32ZM-62 -18L-56 -36L-40 -30L-36 -20ZM-34 24L-30 44L-8 34L-4 26Z', 4)
    + lifted('M-76 2C-50 -30 6 -46 56 -26L88 -10C90 -6 88 -3 84 -2L62 4L82 14C84 18 82 22 78 24C40 40 -36 34 -76 2Z', 5)
    + line('M-62 2C-40 -4 -10 -8 22 -8', 5, 'black') + line('M36 -26C26 -10 26 12 38 28', 4, 'black') + dot(58, -13, 4.6, 'black')
    + lifted('M8 10L-14 22L10 26Z', 2.5) + '</g>'
    // The splash it left.
    + lifted('M66 238C66 224 58 214 50 208C66 206 80 212 88 222C88 208 84 200 78 192C94 196 106 208 110 222C116 208 126 200 140 198C134 206 132 214 132 222C142 212 156 208 170 210C160 216 154 226 154 238Z', 4)
    + line('M84 246H138', 4, 'black') + dot(56, 192, 4) + dot(166, 192, 3.6) + dot(150, 184, 3),

  // Bighorn Canyon: a bighorn ram above the canyon.
  bica: () => sun(300, 98, 32) + cloud(58, 88, 40)
    + ink('M400 178L352 184L340 200L300 206L286 232L262 274H400ZM0 196L52 200L66 218L100 274H0Z') + line('M306 220H400M290 240H400M0 216H56M0 238H70', 3.6, 'black')
    + lifted('M190 92C214 92 238 104 262 124L294 146C304 154 306 166 298 174C290 182 274 184 258 182L240 190C230 206 234 236 252 274H84C92 236 104 206 120 184Z', 6)
    + line('M282 160C288 158 294 158 298 162M276 176C284 174 290 172 296 172', 3.2, 'black') + dot(238, 128, 4.6, 'black')
    + line('M150 226C162 240 166 254 168 268M184 218C194 234 200 250 204 268M122 224C130 238 134 254 134 268', 4, 'black')
    // The horn, curling all the way around.
    + lifted('M218 104C206 58 134 46 102 88C70 132 88 194 136 206C174 214 208 194 214 158C198 176 170 178 152 162C132 142 138 114 158 106C174 100 190 108 196 122Z', 6)
    + line('M190 72L182 100M162 62L160 98M132 68L144 104M106 90L134 120M92 122L128 138M94 154L132 154M110 184L142 168M138 202L156 176M168 202L172 180M194 188L188 178', 3.6, 'black')
    + lifted('M214 116C224 104 236 100 246 102C242 114 232 122 220 124Z', 3),

  // Big South Fork: one of its sandstone arches, with the woods on top.
  biso: () => sun(206, 214, 34) + ink('M100 274V246C140 232 170 250 200 242C240 234 270 246 300 240V274Z')
    + lifted('M0 274V138C40 122 90 116 130 110C180 102 230 104 274 114C320 122 360 128 400 140V274H308C304 222 262 178 202 176C142 178 100 222 94 274Z', 6)
    + pine(76, 134, 66) + pine(112, 126, 54) + pine(150, 119, 62) + pine(196, 114, 48) + pine(236, 116, 64) + pine(280, 126, 54) + pine(322, 134, 66)
    + line('M48 150C90 136 140 130 176 128M206 128C250 130 300 138 352 152M50 176C74 164 104 154 132 150M262 148C296 156 326 166 352 176M50 206C62 196 76 188 90 182M312 184C328 192 342 200 352 208M52 238C58 230 64 224 72 218M330 220C338 226 346 234 352 242M170 146C190 142 214 142 234 146', 4, 'black'),

  // Boston Harbor Islands: Boston Light, with the city behind.
  boha: () => {
    const t: Tower = { x: 150, top: 98, foot: 240, topHalf: 18, footHalf: 34 };
    return sun(292, 98, 30) + gull(80, 104, 0.8) + gull(222, 92, 0.8) + gull(68, 134, 0.6)
      // The skyline.
      + ink('M226 214V190H236V176H248V196H256V158H270V186H278V168H284L290 156L296 168V192H304V146H320V184H328V172H342V196H352V186H400V214Z')
      + line('M262 168V200M312 156V204M290 176V206M335 182V206', 2.6, 'black')
      + sea(212)
      + tower(t) + [0.2, 0.36, 0.52, 0.68, 0.84].map(v => stripe(t, v, v + 0.022)).join('')
      + ink(box(146, 112, 8, 11) + box(146, 160, 8, 11)) + lamp(150, 98, 1.08)
      // The small houses at its foot.
      + lifted('M84 248V222L104 204L124 222V248Z', 4) + cut(box(98, 226, 12, 12)) + lifted('M170 250V222L194 200L218 222V250Z', 4) + cut(box(187, 224, 14, 26))
      + lifted('M0 274V252C40 238 90 240 150 244C210 246 244 256 280 274Z', 5) + line('M70 256H112M140 258H190', 3.6, 'black');
  },

  // Chattahoochee River: a great blue heron, fishing the shallows.
  chat: () => sun(120, 100, 32) + gull(178, 78, 0.6)
    + tree(70, 200, 1.15) + tree(116, 202, 0.85) + tree(338, 202, 1) + ink('M0 196C60 190 110 200 160 198H260C300 194 350 200 400 194V214H0Z')
    + sea(212)
    + lifted('M202 188H209L206 224L210 262H203L199 224ZM222 186H229L236 222L232 262H225L229 224Z', 3)
    + lifted('M126 212C140 176 164 148 200 142C228 138 250 150 248 170C246 190 220 200 196 196C172 194 150 200 126 212Z', 5)
    + lifted('M234 168C252 158 252 144 240 132C226 118 216 104 226 86C232 76 246 72 256 78L308 90L258 94C248 92 242 98 244 106C248 120 268 130 266 150C264 164 252 176 238 178Z', 4)
    + lifted('M246 78C232 68 214 68 198 74C212 76 224 82 236 88Z', 2.5) + dot(248, 83, 2.8, 'black')
    + line('M152 190C172 174 192 166 218 164M172 190C188 180 204 176 224 176', 3.8, 'black')
    + line('M188 262H248M196 250H216M222 250H244', 3.4, 'black'),

  // Chickasaw: one of its bison, which have a pasture in the park.
  chic: () => sun(104, 100, 34) + cloud(236, 78, 54) + gull(170, 88, 0.6)
    + ink('M0 206C50 186 110 188 160 200C230 186 320 180 400 200V274H0Z') + tree(330, 200, 1) + tree(362, 204, 0.75) + tree(62, 200, 0.75)
    + dune('M0 274V236C70 228 130 236 200 234C270 230 330 236 400 230V274Z')
    // Tail and far legs, then the bison.
    + line('M100 172C86 182 88 200 82 212', 11, 'black') + line('M100 172C86 182 88 200 82 212', 4.6) + dot(81, 214, 4.6)
    + lifted('M146 200L156 230L154 256H166L170 228L166 198ZM204 206L206 232L202 256H214L220 232L222 204Z', 3)
    + lifted('M94 178C96 158 114 148 138 146C162 144 176 128 198 114C222 102 248 108 260 126C278 128 292 144 296 164C300 180 296 198 286 210C280 218 274 218 268 214C264 226 258 236 250 242C246 230 244 222 238 214L236 234L240 258H224L220 236C216 224 208 218 198 214C176 218 156 214 144 208C140 218 138 226 140 238L144 258H129L124 238C118 226 112 216 110 206C98 200 92 190 94 178Z', 6)
    // Where the shaggy front starts, its horn, eye, and coat.
    + line('M182 128C190 142 184 152 194 164C186 176 196 188 190 200', 4.4, 'black')
    + `<path d="M252 146C260 148 268 142 268 130C276 142 270 158 256 160Z" fill="black"/>` + dot(276, 172, 3.6, 'black') + line('M284 196C288 194 290 192 292 190', 3, 'black')
    + line('M210 134L216 146M228 126L232 138M208 164L214 176M228 156L234 168M218 188L226 198M240 182L246 194M252 204L254 218', 3.6, 'black')
    + grass(120, 272, 26) + grass(298, 270, 38) + grass(322, 272, 26) + grass(66, 270, 34),

  // Curecanti: the Dillon Pinnacles over Blue Mesa Reservoir.
  cure: () => sun(98, 98, 30) + cloud(150, 74, 54) + cloud(292, 82, 44)
    + ink('M0 210V186L64 168L88 160L96 128L106 122L112 134L120 112L130 108L138 122L148 98L160 94L168 108L178 92L190 88L198 104L208 90L220 88L228 104L238 96L250 98L256 114L266 104L276 108L284 126L294 122L302 142L318 160L360 176L400 184V210Z')
    + line('M112 138L108 172M124 120L122 176M138 126V170M152 106V178M168 112L170 172M184 96V180M198 108L200 170M214 96V180M228 108V172M244 104L246 178M258 118L260 170M272 114L276 174M286 130L292 168', 3.6, 'black')
    + line('M70 190C110 180 150 194 190 186M214 194C256 184 300 196 344 188', 3.6, 'black')
    + sea(210)
    + lifted('M0 274V250C60 240 110 254 170 252C240 250 320 240 400 254V274Z', 5)
    + [[70, 262, 1], [108, 266, 0.8], [296, 264, 1], [334, 262, 0.85]].map(([x, y, s]) => lifted(`M${x - 18 * s} ${y}C${x - 22 * s} ${y - 14 * s} ${x - 12 * s} ${y - 20 * s} ${x - 6 * s} ${y - 17 * s}C${x - 2 * s} ${y - 26 * s} ${x + 10 * s} ${y - 24 * s} ${x + 10 * s} ${y - 15 * s}C${x + 20 * s} ${y - 16 * s} ${x + 22 * s} ${y - 6 * s} ${x + 18 * s} ${y}Z`, 3)).join(''),

  // Delaware Water Gap: the notch the river cut, and a canoe.
  dewa: () => sun(196, 122, 30) + cloud(150, 72, 50) + gull(222, 92, 0.7)
    + ink('M0 112C44 96 84 104 116 134C140 158 154 190 168 216H0Z')
    + ink('M400 84C350 84 312 104 282 142C258 172 240 196 226 216H400Z')
    + line('M52 132L104 150M46 156L122 180M48 182L138 204M352 112L300 136M356 138L276 170M352 166L258 198M354 194L300 206', 4, 'black')
    + ink('M150 216C168 204 186 210 200 206C214 202 232 210 250 216Z')
    + sea(214)
    + canoe(200, 246, 0.95),

  // Gauley River: a raft in the rapids.
  gari: () => sun(200, 100, 32) + cloud(268, 74, 46)
    + ink('M0 104C40 84 84 96 116 132C140 156 164 172 200 176C236 172 260 156 284 132C316 96 360 84 400 104V212H0Z')
    + line('M52 118C74 116 90 128 104 144M48 146C70 144 90 156 106 172M348 118C326 116 310 128 296 144M352 146C330 144 310 156 294 172', 4, 'black')
    + pine(60, 208, 62) + pine(92, 206, 48) + pine(340, 208, 62) + pine(308, 206, 48)
    + lifted('M0 274V204C30 186 52 204 70 212C84 190 108 188 122 208H282C296 186 322 188 334 210C350 198 372 188 400 204V274Z', 6)
    // Two rows of paddlers, then the raft.
    + [[166, 152], [234, 152]].map(([x, y]) => lifted(`M${x - 15} ${y + 40}C${x - 17} ${y + 18} ${x - 9} ${y + 10} ${x} ${y + 10}C${x + 9} ${y + 10} ${x + 17} ${y + 18} ${x + 15} ${y + 40}Z`, 4) + dot(x, y, 14, 'black') + dot(x, y, 10.5)).join('')
    + [[134, 172, -1], [266, 172, 1]].map(([x, y, d]) =>
      line(`M${x - d * 6} ${y + 12}L${x + d * 42} ${y + 54}`, 11, 'black') + line(`M${x - d * 6} ${y + 12}L${x + d * 36} ${y + 48}`, 4.5)
      + lifted(`M${x - 17} ${y + 44}C${x - 19} ${y + 20} ${x - 10} ${y + 11} ${x} ${y + 11}C${x + 10} ${y + 11} ${x + 19} ${y + 20} ${x + 17} ${y + 44}Z`, 4) + dot(x, y, 15.5, 'black') + dot(x, y, 11.5)
      + lifted(`M${x + d * 30} ${y + 42}L${x + d * 40} ${y + 36}L${x + d * 56} ${y + 58}L${x + d * 44} ${y + 66}Z`, 3)).join('')
    + lifted('M108 214C112 196 136 194 156 200C184 206 216 206 244 200C264 194 288 196 292 214C294 240 264 256 200 256C136 256 106 240 108 214Z', 6)
    + line('M122 220C150 232 250 232 278 220', 5, 'black') + line('M170 230L166 252M230 230L234 252', 3.6, 'black')
    // White water breaking over it.
    + lifted('M40 274C40 246 62 238 78 246C86 228 112 230 116 246C128 240 142 250 144 274ZM360 274C360 246 338 238 322 246C314 228 288 230 284 246C272 240 258 250 256 274Z', 5)
    + line('M60 262C64 252 74 252 78 260M100 260C104 250 114 252 116 262M284 262C288 252 298 252 302 260M324 260C328 250 338 252 342 262', 3.6, 'black')
    + dot(92, 222, 4) + dot(74, 230, 3) + dot(308, 222, 4) + dot(326, 230, 3) + dot(146, 238, 3, 'black') + dot(254, 238, 3, 'black'),

  // Gateway: an osprey on its nest, across the bay from the city.
  gate: () => sun(94, 104, 28) + gull(296, 82, 0.7) + gull(322, 104, 0.55)
    + ink('M196 214V186H206V174H216V192H222V160H234V182H240V170H252V190H258V136L264 128V112H267V128L273 136V186H280V164H286L291 146L296 164V188H304V172H318V192H326V180H340V196H350V188H400V214Z')
    + line('M228 170V204M266 144V204M291 168V206M311 180V206', 2.6, 'black')
    + sea(212)
    + lifted('M142 274V176H156V274Z', 4) + line('M149 200V262', 2.6, 'black')
    // The nest.
    + lifted('M100 156C120 164 178 164 198 156L184 182H114Z', 5) + line('M98 160L132 174M112 152L150 176M200 158L164 174M186 152L144 178M92 168L126 164M206 168L170 164', 3.6) + line('M120 168L142 174M154 172L178 166', 3, 'black')
    // The bird, pale in front and dark behind, with its mask.
    + shape('M136 162C136 136 140 114 154 102C148 86 158 70 176 70C190 70 198 78 200 88L210 98C210 104 208 108 204 110L194 104C200 126 194 148 180 162Z')
    + ink('M154 102C138 112 126 134 108 172L122 168L126 174C148 164 168 140 168 112Z') + ink('M154 92L196 84L200 90L158 101Z') + ink('M196 88L210 98C210 104 208 108 204 110L196 101Z')
    + line('M154 118C148 134 138 148 128 158M160 128C154 142 146 152 138 160', 3.2, 'black') + line('M180 124L182 134M176 142L177 150', 3)
    + grass(70, 270, 46) + grass(94, 272, 30) + grass(330, 270, 44) + grass(302, 272, 28) + grass(208, 272, 24),

  // Glen Canyon: Horseshoe Bend from the overlook.
  glca: () => sun(96, 82, 24) + cloud(164, 76, 60) + cloud(284, 88, 44)
    + ink('M0 112L56 108L76 114L140 108L160 104H238L262 110L324 106L346 112L400 106V274H0Z')
    // The river: narrow where it slips behind the butte, wide where it bends toward you.
    + cut('M142 126C96 138 62 162 62 194C62 238 124 256 200 256C276 256 338 238 338 194C338 162 304 138 258 126L254 134C284 146 304 166 302 188C300 214 256 224 200 224C144 224 100 214 98 188C96 166 116 146 146 134Z')
    + line('M106 148C86 162 76 178 78 196C82 230 140 244 200 244C260 244 318 230 322 196C324 178 314 162 294 148M88 184C88 214 140 234 200 234', 3.4)
    // The butte: a flat crown, then cliffs dropping to the water all around.
    + line('M148 142L164 128H236L252 142L264 160L240 172L200 176L160 172L136 160Z', 4.4, 'black')
    + line('M170 140H226M184 150H214', 3.6, 'black')
    + line('M138 168L122 184M152 178L140 200M170 182L164 208M188 184L186 212M212 184L214 212M230 182L236 208M248 178L260 200M262 168L278 184', 4, 'black')
    // The near walls.
    + line('M48 128L88 126M46 148L70 142M352 128L312 126M354 148L330 142M48 226L60 236M352 226L340 236M44 246L84 258M356 246L316 258', 4, 'black'),

  // Golden Gate: the bridge, coming out of the fog.
  goga: () => {
    const top: [number, number] = [146, 64], far: [number, number] = [318, 126];
    const hang = (pts: [number, number][]) => line(pts.map(([x, y]) => `M${f1(x)} ${f1(y)}V196`).join(''), 2.4);
    return sun(258, 92, 28) + gull(214, 118, 0.7)
      + ink('M236 214C268 176 300 168 330 166C356 158 380 160 400 154V214Z') + line('M286 196C306 186 330 186 350 182', 3.6, 'black')
      + sea(214)
      // The far tower, then the near one, with the deck through both.
      + lifted('M308 218V122H314V218ZM322 218V122H328V218Z', 2.5) + ink(box(308, 122, 20, 6) + box(308, 144, 20, 5) + box(308, 168, 20, 5))
      + hang(along(top, [236, 226], far, 13)) + hang(along([0, 180], [92, 150], top, 9)) + hang(along(far, [350, 176], [400, 186], 5))
      + line('M0 180Q92 150 146 64', 11, 'black') + line('M146 64Q236 226 318 126Q350 176 400 186', 9, 'black')
      + line('M0 180Q92 150 146 64Q236 226 318 126Q350 176 400 186', 5)
      + lifted('M0 196H400V206H0Z', 3) + line('M0 211H400', 2.6)
      + lifted('M124 246V60H138V246ZM154 246V60H168V246Z', 4)
      + ink(box(124, 58, 44, 12) + box(124, 92, 44, 11) + box(124, 128, 44, 11) + box(124, 164, 44, 12) + box(120, 196, 52, 10))
      + line('M140 212L152 240M152 212L140 240', 4) + lifted('M108 256V244H184V256Z', 4)
      // Fog.
      + lifted('M0 236C24 222 48 228 58 236C74 226 96 230 100 242C106 252 90 258 76 256H0ZM400 240C372 226 352 230 344 240C326 232 306 238 304 248C304 258 320 260 336 258H400Z', 5);
  },

  // Lake Mead: a kayaker between the walls of Black Canyon.
  lake: () => sun(200, 112, 30)
    + ink('M150 214L166 176L186 164L204 172L224 158L246 178L256 214Z')
    + lifted('M0 70L62 76L80 98L104 104L112 138L134 146L140 182L160 192L166 218H0Z', 5) + lifted('M400 62L346 70L326 94L300 100L292 132L272 142L264 178L244 190L238 218H400Z', 5)
    + line('M48 100L78 112M46 130L96 140M48 160L118 168M46 192L142 200M352 94L318 110M354 124L302 138M354 156L280 168M356 190L262 200M84 118V136M116 150V166M312 116V134M284 148V164', 4, 'black')
    + sea(214)
    // The kayak, coming toward you.
    + lifted('M200 274C172 266 158 250 160 238C162 226 180 220 200 220C220 220 238 226 240 238C242 250 228 266 200 274Z', 6) + line('M200 252V270', 4, 'black')
    + line('M108 166L292 236', 12, 'black')
    + lifted('M176 238C172 206 180 190 200 190C220 190 228 206 224 238Z', 5) + line('M190 194V236M210 194V236', 3.4, 'black')
    + dot(200, 172, 17, 'black') + dot(200, 172, 12.5) + lifted('M176 168H224L214 160C212 152 188 152 186 160Z', 2.5)
    + line('M120 170L282 232', 5.5) + lifted('M88 150C100 146 118 156 124 168C116 178 96 174 86 164ZM312 252C300 256 282 246 276 234C284 224 304 228 314 238Z', 3),

  // Lake Meredith: a windmill on the breaks, over the lake.
  lamr: () => {
    const [cx, cy] = [120, 112];
    const blades = Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6, p = (r: number, b: number) => `${f1(cx + Math.cos(b) * r)} ${f1(cy + Math.sin(b) * r)}`;
      return `M${p(11, a - 0.12)}L${p(38, a - 0.17)}L${p(38, a + 0.17)}L${p(11, a + 0.12)}Z`;
    }).join('');
    return sun(278, 104, 34) + cloud(186, 82, 48)
      + ink('M176 214L184 182L200 176L206 156H300L310 172L330 176L342 200L400 206V214Z') + line('M206 168H304M198 186H326M190 200H338', 3.6, 'black')
      + sea(212)
      // A boat out on it.
      + lifted('M256 228H300L304 216H312L318 228H334C330 240 322 246 312 246H270C262 246 258 238 256 228Z', 4) + line('M278 226V212', 4) + line('M246 246H258M332 240H350', 3.4, 'black')
      + lifted('M0 274V216C30 206 70 210 100 212L160 216L176 232L198 240L212 258L236 274Z', 5) + line('M52 232H150M60 250H184', 4, 'black')
      // The tower, wheel, and tail.
      + line('M116 122L92 214M124 122L148 214', 13, 'black') + line('M117 118L92 214M123 118L148 214M110 144H130M104 170H136M98 194H142M110 146L136 170M130 146L104 170M104 172L142 194M136 172L98 194', 4)
      + lifted('M124 108H172L188 94V130L172 116H124Z', 3) + dot(cx, cy, 43, 'black') + ink(blades) + line(`M${cx - 26} ${cy}A26 26 0 1 1 ${cx + 26} ${cy}A26 26 0 1 1 ${cx - 26} ${cy}`, 2.6) + dot(cx, cy, 6.5)
      + grass(66, 216, 24) + grass(166, 222, 22);
  },

  // Lake Roosevelt: a bald eagle over the upper Columbia.
  laro: () => ink('M0 214V170L46 148L90 164L128 150L160 178L206 164L250 180L292 146L334 162L366 144L400 158V214Z')
    + line('M56 164L48 190M98 174L106 196M130 166L122 190M292 162L282 188M336 174L344 196M210 178L204 196', 3.8, 'black')
    + sea(212) + pine(66, 270, 74) + pine(98, 272, 54) + pine(336, 270, 80) + pine(304, 272, 56) + pine(44, 272, 50) + pine(360, 272, 52)
    // Wings, tail, and body.
    + lifted('M190 118C176 96 150 80 118 74L62 66L74 78L56 80L72 90L56 96L76 102L64 112L86 112L80 122L104 118C130 122 160 134 184 150Z', 6)
    + lifted('M210 118C224 96 250 80 282 74L338 66L326 78L344 80L328 90L344 96L324 102L336 112L314 112L320 122L296 118C270 122 240 134 216 150Z', 6)
    + line('M96 84L150 106M100 98L152 118M118 110L160 130M304 84L250 106M300 98L248 118M282 110L240 130', 3.4, 'black')
    + shape('M186 158L172 194L186 190L200 198L214 190L228 194L214 158Z') + line('M193 166L188 186M207 166L212 186', 3)
    + lifted('M200 96C218 96 224 116 220 138C218 154 210 166 200 166C190 166 182 154 180 138C176 116 182 96 200 96Z', 4)
    + `<path d="M182 104C180 84 188 70 202 70C212 70 218 76 220 84L236 92C238 98 234 102 228 102L218 98C220 104 220 108 218 112L208 106L200 114L192 106Z" fill="black" stroke="black" stroke-width="12" stroke-linejoin="round"/><path d="M182 104C180 84 188 70 202 70C212 70 218 76 220 84C220 90 220 96 218 112L208 106L200 114L192 106Z" fill="black" stroke="white" stroke-width="4" stroke-linejoin="round"/>` + ink('M219 82L236 91C239 97 235 104 230 103L219 98Z') + dot(209, 84, 3),

  // Mississippi: Minneapolis's Stone Arch Bridge, and a canoe.
  miss: () => sun(100, 98, 28)
    + ink('M156 176V146H170V130H184V150H192V104H198V94H214V104H220V146H228V118H238L246 108L254 118V150H262V88H284V146H292V126H306V150H316V138H332V176Z')
    + line('M206 112V160M246 126V160M273 98V160M299 136V160M177 138V160', 2.8, 'black')
    + ink('M0 160C40 150 90 154 130 164L160 176H0Z') + ink('M330 176C350 160 380 158 400 162V176Z')
    + lifted('M0 172H400V226H0Z', 5) + line('M0 181H400', 3, 'black')
    + cut([14, 66, 118, 170, 222, 274, 326, 378].map(x => `M${x - 20} 228V210A20 20 0 0 1 ${x + 20} 210V228Z`).join(''))
    + sea(224) + canoe(200, 250, 0.72),

  // Santa Monica Mountains: palms, a board, and the hills over the water.
  samo: () => sun(218, 122, 38) + gull(296, 82, 0.8) + gull(326, 100, 0.6)
    + ink('M400 122C372 120 356 138 334 146C314 152 304 172 284 182C268 190 254 198 240 206H400Z') + line('M352 144C340 160 322 172 304 184M356 170C344 182 330 190 314 196', 3.8, 'black')
    + sea(204)
    + lifted('M0 274V240C60 226 120 238 180 246C240 254 320 246 400 256V274Z', 6)
    + palm(118, 262, 158, -14) + palm(78, 258, 110, 8)
    + lifted('M292 262C280 226 284 184 302 160C320 184 324 226 312 262Z', 5) + line('M302 172V256', 3.4, 'black') + line('M289 206H315M290 216H314', 3.4, 'black')
    + grass(338, 268, 28),

  // Whiskeytown: Whiskeytown Falls, down through the woods.
  whis: () => pine(118, 116, 46) + pine(150, 110, 58) + pine(232, 110, 60) + pine(264, 114, 50) + pine(292, 118, 40)
    + ink('M0 128C40 110 90 104 140 100L260 102C310 106 360 114 400 130V274H0Z')
    + line('M60 146L92 138M52 176L104 166M58 206L118 196M126 128L148 122M270 128L300 134M282 160L330 166M296 194L342 200M116 222L148 216', 4, 'black')
    // The water, stepping down to the right.
    + cut('M168 98H212L218 132L236 142L242 172L262 184L276 236H186L184 196L172 184L176 146L164 134Z')
    + line('M180 104L178 130L188 142L186 178L198 192L200 228M194 102L196 134L206 146L206 182L218 196L222 230M206 106L208 128M222 148L226 174L240 192L246 230M212 206L212 226M254 200L260 226', 4)
    // The pool, with boulders around it.
    + cut('M120 240C150 230 300 230 330 244C340 256 320 268 200 268C100 268 100 252 120 240Z') + line('M150 250H206M226 246H298M176 260H270', 3.8)
    + pine(62, 272, 142) + pine(100, 274, 96) + pine(340, 272, 134) + pine(310, 274, 84)
    + lifted('M134 268C132 252 146 244 158 248C170 250 174 260 172 270ZM262 270C262 256 276 250 286 256C294 260 296 266 294 272Z', 4),
};
