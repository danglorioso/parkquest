import { useEffect, useRef, useState } from 'react';
import { PixelRatio, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, {
  Circle, Defs, Ellipse, G, Line, Path as SvgPath, RadialGradient, Stop, Text as SvgText, TextPath,
} from 'react-native-svg';
import { isDrawnStampVersion, stampImagePath, stampInk } from '@parkquest/types';
import { useResolvedScheme } from '@/lib/palette';
import { SAVED_STAMP_PX, useSavedStamps } from '@/lib/offlineStamps';
import { stampImageUri, useStampInks, useStampVersions } from '@/lib/stampVersions';

// ── Stamp palette + helpers ───────────────────────────────────────────────────

/** The URL of a park's full stamp image as ParkStamp draws it, so it can be
 *  fetched ahead (the National Parks card's stamp popups). */
export function fullStampUri(parkCode: string, version: string, { size, dark, inkColor, blur = false }: {
  size: number;
  dark: boolean;
  inkColor?: string;
  blur?: boolean;
}) {
  return stampImageUri(stampImagePath(parkCode, version, {
    ...(inkColor ? { ink: inkColor } : { theme: dark ? 'dark' : 'light' }),
    format: 'png',
    width: PixelRatio.getPixelSizeForLayoutSize(size),
    blur,
  }));
}

const STAMP_COLORS = ['#5A2418', '#1F3D2E', '#2D4F66', '#3A2E5C', '#7B3A1F'];
// Same 5 hues, lightened for legibility against a dark page — the light-mode
// inks are tuned for contrast against cream paper and read as near-black on
// a dark background.
const STAMP_COLORS_DARK = ['#E0A98C', '#7FCBA0', '#8FBEDE', '#B3A0E0', '#E8B37E'];

// react-native-svg's iOS backend doesn't honor textAnchor on <TextPath> —
// text always renders start-aligned from startOffset regardless of the
// anchor value, so a 50%/"middle" pairing (which would center on other
// renderers) reads left-shifted here. The state-code text is short and
// near-constant length ("★ XX ★"), so instead of relying on textAnchor at
// all, force it to a known width via textLength and hand-compute the
// startOffset that centers exactly that width on the arc.
const TEXT_ARC_R        = 33; // matches the topId/botId path radius below
const TEXT_ARC_LEN      = Math.PI * TEXT_ARC_R; // semicircle (180° sweep)
const STATE_TEXT_LEN    = 44; // forced glyph width for "★ XX ★" at fontSize 6.5
const STATE_START_OFFSET = `${((TEXT_ARC_LEN - STATE_TEXT_LEN) / 2 / TEXT_ARC_LEN * 100).toFixed(2)}%`;
// Leaves a small margin at each end of the arc so text doesn't touch the
// path's own start/end points.
const NAME_ARC_MAX_LEN  = TEXT_ARC_LEN - 6;

/** startOffset that centers a forced-width run of text on the shared name/state arc. */
function centerOffset(textLen: number): string {
  return `${((TEXT_ARC_LEN - textLen) / 2 / TEXT_ARC_LEN * 100).toFixed(2)}%`;
}

// ── Perforated edge ───────────────────────────────────────────────────────────
// The die-cut/perforated silhouette real postage stamps have, instead of a
// plain circular border: a ring of small, perfectly even outward scallops
// (unlike the ink texture above, real perforation is machine-cut — uniform,
// not seeded/random) traced through `count` points on a base circle, each
// pair joined by a quadratic Bezier bulging out to a peak on a slightly
// larger circle. Solved directly for the control point that makes the curve
// pass through that peak at t=0.5 (for quadratic B(t), B(0.5) = P solves to
// control = 2P − (A+B)/2), so the bump shape is exact regardless of how SVG
// arc sweep flags resolve on a given renderer — no guessing needed.
function scallopedCirclePath(cx: number, cy: number, rBase: number, amplitude: number, count: number): string {
  const step = (Math.PI * 2) / count;
  const pt = (theta: number, r: number) => ({ x: cx + r * Math.cos(theta), y: cy + r * Math.sin(theta) });
  const base = Array.from({ length: count + 1 }, (_, i) => pt(i * step, rBase));
  let d = `M ${base[0].x.toFixed(2)} ${base[0].y.toFixed(2)} `;
  for (let i = 0; i < count; i++) {
    const a = base[i], b = base[i + 1];
    const peak = pt((i + 0.5) * step, rBase + amplitude);
    const ctrl = { x: 2 * peak.x - 0.5 * (a.x + b.x), y: 2 * peak.y - 0.5 * (a.y + b.y) };
    d += `Q ${ctrl.x.toFixed(2)} ${ctrl.y.toFixed(2)} ${b.x.toFixed(2)} ${b.y.toFixed(2)} `;
  }
  return d + 'Z';
}
// Same base radius the plain outer ring used to sit at, so nothing else
// (tick marks, text arcs, the halo) needs to move. Computed once — every
// park's stamp shares the same physical "die", same as a real perforation
// machine punches an identical pattern regardless of what's printed inside.
const OUTER_SCALLOP = scallopedCirclePath(50, 50, 44, 3, 30);

// A park's own seed for its stamp's ink and tilt (pass it as colorIdx). Used
// where many stamps sit together: parkGradientIndex sums the code's letters,
// which puts many parks on the same ink and the same tilt.
export function stampSeed(parkCode: string): number {
  let h = 7;
  for (const ch of parkCode) h = (h * 31 + ch.charCodeAt(0)) % 100003;
  return h;
}

export function stampColor(idx: number, dark = false): string {
  return (dark ? STAMP_COLORS_DARK : STAMP_COLORS)[idx % STAMP_COLORS.length];
}

// ── Ink-worn texture ─────────────────────────────────────────────────────────
// A vector stamp with perfectly uniform rings reads as a sticker, not ink on
// paper. These add the texture of an actual rubber-stamp impression — uneven
// pickup, speckle, a faint double-strike — without SVG filter primitives
// (feTurbulence etc. render inconsistently across react-native-svg's
// iOS/Android backends). Everything here is seeded off parkCode so a given
// park's stamp looks identical everywhere it appears, not re-randomized
// per mount.

function seededRand(seed: string, i: number): number {
  let h = 0;
  const s = `${seed}#${i}`;
  for (let k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) >>> 0;
  return (h % 10000) / 10000;
}

// Scattered ink specks in and around the ring band — the fine grain a rubber
// stamp leaves from uneven ink-pad contact.
function inkSpecks(seed: string, count: number): { x: number; y: number; r: number; op: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = seededRand(seed, i * 4) * Math.PI * 2;
    const radius = 26 + seededRand(seed, i * 4 + 1) * 22;
    return {
      x: 50 + Math.cos(angle) * radius,
      y: 50 + Math.sin(angle) * radius,
      r: 0.3 + seededRand(seed, i * 4 + 2) * 0.6,
      op: 0.08 + seededRand(seed, i * 4 + 3) * 0.22,
    };
  });
}

// Coarser, elongated ink blotches — patchier uneven-pickup pooling to sit
// alongside the fine specks above, so the ink reads as absorbed into paper
// fiber rather than a flat vector fill.
function inkBlotches(seed: string, count: number): { x: number; y: number; rx: number; ry: number; rot: number; op: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = seededRand(seed, i * 5 + 500) * Math.PI * 2;
    const radius = 20 + seededRand(seed, i * 5 + 501) * 24;
    return {
      x: 50 + Math.cos(angle) * radius,
      y: 50 + Math.sin(angle) * radius,
      rx: 1.8 + seededRand(seed, i * 5 + 502) * 2.6,
      ry: 0.8 + seededRand(seed, i * 5 + 503) * 1.4,
      rot: seededRand(seed, i * 5 + 504) * 180,
      op: 0.03 + seededRand(seed, i * 5 + 505) * 0.05,
    };
  });
}

const STATE_ABBR: Record<string, string> = {
  Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA',
  Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', Florida: 'FL', Georgia: 'GA',
  Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA',
  Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD',
  Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS',
  Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH',
  'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC',
  'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR', Pennsylvania: 'PA',
  'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD',
  Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT', Virginia: 'VA',
  Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY',
};

export function stateCode(states: string): string {
  const first = states.split(',')[0]?.trim() ?? states;
  if (first.length <= 3) return first.toUpperCase();
  return STATE_ABBR[first] ?? first.slice(0, 2).toUpperCase();
}

// ── Stamp ─────────────────────────────────────────────────────────────────────

/** The tilt a stamp gets in the passport grid, -8° to 7°, fixed per park. */
export function stampAngle(colorIdx: number): number {
  return ((colorIdx * 37) % 16) - 8;
}

export function ParkStamp({
  parkCode, name, states, colorIdx, size = 96, rotated = true, idSuffix = '', inkColor, dark, blur = false, drawnFallback = false, onReady,
}: {
  parkCode: string;
  name: string;
  states: string;
  colorIdx: number;
  size?: number;
  rotated?: boolean;
  /** Keeps TextPath def ids unique when the same park renders on two mounted screens. */
  idSuffix?: string;
  /** Override the seeded park ink — e.g. gold foil on the dark passport cover,
      where the default dark inks don't have enough contrast. */
  inkColor?: string;
  /**
   * Renders against a dark page — picks the lightened ink variant instead of
   * the paper-tuned default. Ignored when inkColor is set. Left out, a full
   * stamp follows the app theme and the drawn stamp uses the light ink.
   */
  dark?: boolean;
  /** A stamp not earned yet: a soft smudge of its full stamp's shape, no art
      to read. Drawn stamps (no full stamp) aren't blurred. */
  blur?: boolean;
  /** Draw the ring stamp if the full stamp's image can't load (no signal and
      not saved on the phone), rather than leave the space empty. Parks with
      no uploaded art always do. */
  drawnFallback?: boolean;
  /** Called once the stamp is on screen: its image has loaded (or failed),
      or it's a drawn stamp. The stamp popup waits for it to press it in. */
  onReady?: () => void;
}) {
  const versions  = useStampVersions();
  const inks      = useStampInks();
  const savedStamps = useSavedStamps();
  const scheme    = useResolvedScheme();
  const rotate    = rotated ? `${stampAngle(colorIdx)}deg` : '0deg';
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const drawn = versions !== null && !versions[parkCode];
  useEffect(() => { if (drawn) onReadyRef.current?.(); }, [drawn]);

  // The image that couldn't load, so another park or size still gets its try.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [failedSaved, setFailedSaved] = useState<string | null>(null);

  // Full stamp (v2.1 redesign): the park's uploaded stamp as a PNG the server
  // inks for the theme; expo-image keeps it on disk. Until the list of
  // stamps is known, hold the space empty rather than flash the drawn stamp.
  if (versions === null) return <View style={{ width: size, height: size }} />;
  const version = versions?.[parkCode];
  const uri = version
    ? fullStampUri(parkCode, version, { size, dark: dark ?? scheme === 'dark', inkColor, blur })
    : null;
  // The stamp saved on the phone (Settings › Offline data), tinted to this
  // screen's ink: used as it is when it's the current one and big enough,
  // and otherwise only if the server's can't load.
  const saved = version && !blur ? savedStamps.get(parkCode) : undefined;
  if (saved && saved.uri !== failedSaved && uri && (failedUri === uri
    || (saved.version === version && PixelRatio.getPixelSizeForLayoutSize(size) <= SAVED_STAMP_PX))) {
    return (
      <View style={{ transform: [{ rotate }], width: size, height: size }}>
        <Image
          source={{ uri: saved.uri }}
          style={{ width: size, height: size }}
          contentFit="contain"
          cachePolicy="memory"
          tintColor={inkColor ?? stampInk(inks[parkCode] ?? '', (dark ?? scheme === 'dark') ? 'dark' : 'light')}
          transition={0}
          onLoad={() => onReadyRef.current?.()}
          // iOS can clear the file when the phone is full.
          onError={() => setFailedSaved(saved.uri)}
        />
      </View>
    );
  }
  const canDraw = drawnFallback || (!!version && isDrawnStampVersion(version));
  if (uri && !(canDraw && failedUri === uri)) {
    return (
      <View style={{ transform: [{ rotate }], width: size, height: size }}>
        <Image
          source={{ uri }}
          style={{ width: size, height: size }}
          contentFit="contain"
          cachePolicy="memory-disk"
          transition={0}
          onLoad={() => onReadyRef.current?.()}
          onError={() => { setFailedUri(uri); onReadyRef.current?.(); }}
        />
      </View>
    );
  }

  const c         = inkColor ?? stampColor(colorIdx, dark ?? (!!uri && scheme === 'dark'));
  const sc        = stateCode(states);
  // "National Park" is implied by the stamp itself (ring text/compass motif) —
  // drop it so e.g. "Wrangell-St. Elias National Park & Preserve" leaves room
  // for the part that actually distinguishes the park, "& Preserve". Only the
  // most extreme outliers get an ellipsis now — everything else is guaranteed
  // to fit the arc below via forced textLength rather than by truncating.
  const raw       = name.toUpperCase().replace(/NATIONAL PARK/g, '').replace(/\s+/g, ' ').trim();
  const shortName = raw.length > 30 ? raw.slice(0, 28) + '…' : raw;
  const nameFontSize = shortName.length > 24 ? 6 : shortName.length > 16 ? 7 : shortName.length > 13 ? 7.5 : shortName.length > 10 ? 8 : 9;
  const nameLetterSpacing = 1.5;
  // Estimated natural glyph width at this font size/spacing — only used to
  // cap textLength so it compresses (never stretches) short names.
  const nameNaturalLen = shortName.length * (nameFontSize * 0.62 + nameLetterSpacing);
  const nameTextLen    = Math.min(nameNaturalLen, NAME_ARC_MAX_LEN);
  const nameStartOffset = centerOffset(nameTextLen);
  const topId     = `top-${parkCode}${idSuffix}`;
  const botId     = `bot-${parkCode}${idSuffix}`;
  const bleedId   = `bleed-${parkCode}${idSuffix}`;

  const specks   = inkSpecks(parkCode, 16);
  const blotches = inkBlotches(parkCode, 8);
  // A second, faint impression offset a fraction of a mm — the classic
  // tell of a hand-stamped mark that shifted slightly between the first
  // and second press.
  const ghostDx = (seededRand(parkCode, 900) - 0.5) * 1.6;
  const ghostDy = (seededRand(parkCode, 901) - 0.5) * 1.6;
  const ghostRotate = (seededRand(parkCode, 902) - 0.5) * 6;

  return (
    <View style={{ transform: [{ rotate }] }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <SvgPath id={topId} d="M 17 55 A 33 33 0 0 1 83 55" />
          <SvgPath id={botId} d="M 17 50 A 33 33 0 0 0 83 50" />
          <RadialGradient id={bleedId} cx="50%" cy="50%" r="50%">
            <Stop offset="70%" stopColor={c} stopOpacity="0" />
            <Stop offset="100%" stopColor={c} stopOpacity="0.16" />
          </RadialGradient>
        </Defs>

        {/* Ink-bleed halo — paper soaking up ink at the ring's edge */}
        <Circle cx="50" cy="50" r="48" fill={`url(#${bleedId})`} />

        {/* Faint double-strike ghost, offset — a hand stamp rarely lands twice
            in exactly the same spot */}
        <G transform={`translate(${ghostDx} ${ghostDy}) rotate(${ghostRotate} 50 50)`} opacity="0.14">
          <Circle cx="50" cy="50" r="44" fill="none" stroke={c} strokeWidth="3.5" />
          <Circle cx="50" cy="50" r="37" fill="none" stroke={c} strokeWidth="1.1" />
        </G>

        {/* Emboss bevel — a faint light/dark offset pair behind the main
            rings, like a seal pressed into the paper rather than printed
            flat on top of it. Follows the same perforated silhouette as the
            outer ring below (wrapped in a translated G, since a Path has no
            cx/cy of its own to offset the way Circle did) — a plain-circle
            bevel sitting behind a scalloped ring would drift in and out from
            under it at every bump. No blur filter (unreliable cross-platform
            per the note above) — the sub-pixel offset alone reads as a bevel
            at this scale. */}
        <G transform="translate(-0.6 -0.6)">
          <SvgPath d={OUTER_SCALLOP} fill="none" stroke="white" strokeWidth="1.1" opacity="0.3" />
        </G>
        <G transform="translate(0.6 0.6)">
          <SvgPath d={OUTER_SCALLOP} fill="none" stroke="black" strokeWidth="1.1" opacity="0.22" />
        </G>

        {/* Outer edge — perforated/scalloped like a real postage stamp's
            die-cut border, replacing what used to be a second plain circle
            here. The inner ring stays a plain line, same as before — a
            "ribbon" of perforation around a plain engraved border. Stops at
            r=40.5, clear of the r=33 name/state text arcs below — a ring
            any closer overlaps the lettering. */}
        <SvgPath d={OUTER_SCALLOP} fill="none" stroke={c} strokeWidth="3.5" opacity="0.92" strokeLinejoin="round" />
        <Circle cx="50" cy="50" r="40.5" fill="none" stroke={c} strokeWidth="1"   opacity="0.75" />

        {/* Ink specks — the fine grain an ink pad leaves around the ring */}
        {specks.map((s, i) => (
          <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill={c} opacity={s.op} />
        ))}

        {/* Ink blotches — coarser, elongated pooling alongside the fine
            specks above, so ink reads as absorbed into paper fiber */}
        {blotches.map((b, i) => (
          <Ellipse
            key={i} cx={b.x} cy={b.y} rx={b.rx} ry={b.ry} fill={c} opacity={b.op}
            transform={`rotate(${b.rot} ${b.x} ${b.y})`}
          />
        ))}

        {/* Tick marks between rings at 8 positions (cardinal + diagonal),
            each with a touch of seeded wear so they don't all match */}
        {([
          ['88.5', '50', '93', '50'], ['11.5', '50', '7', '50'],
          ['50', '88.5', '50', '93'], ['50', '11.5', '50', '7'],
          ['77.2', '77.2', '80.4', '80.4'], ['22.8', '77.2', '19.6', '80.4'],
          ['22.8', '22.8', '19.6', '19.6'], ['77.2', '22.8', '80.4', '19.6'],
        ] as const).map(([x1, y1, x2, y2], i) => (
          <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth="1.4" opacity={0.6 + seededRand(parkCode, 800 + i) * 0.35} />
        ))}

        {/* Horizontal band dividers — create 3-section stamp layout */}
        <Line x1="17"   y1="34"   x2="83"   y2="34"   stroke={c} strokeWidth="0.9" opacity="0.8" />
        <Line x1="17"   y1="66"   x2="83"   y2="66"   stroke={c} strokeWidth="0.9" opacity="0.8" />

        {/* Park name on top arc — startOffset/textLength forced (like the
            state code below) so a long name compresses to fit the arc
            instead of overflowing past its start and getting clipped. */}
        <SvgText fill={c} fontWeight="800" fontSize={nameFontSize} letterSpacing={nameLetterSpacing} opacity="0.92">
          <TextPath
            href={`#${topId}`}
            startOffset={nameStartOffset}
            textLength={nameTextLen}
            lengthAdjust="spacingAndGlyphs"
          >
            {shortName}
          </TextPath>
        </SvgText>

        {/* State code on bottom arc — startOffset/textLength hand-computed
            to center (see TEXT_ARC_* constants above), not textAnchor */}
        <SvgText fill={c} fontWeight="700" fontSize="6.5" letterSpacing="1.8" opacity="0.88">
          <TextPath
            href={`#${botId}`}
            startOffset={STATE_START_OFFSET}
            textLength={STATE_TEXT_LEN}
            lengthAdjust="spacingAndGlyphs"
          >
            ★ {sc} ★
          </TextPath>
        </SvgText>

        {/* Center scene, the same for every park without a full stamp */}
        {/* Back mountain (left, lighter for depth) */}
        <SvgPath d="M 18 63 L 36 44 L 54 63 Z" fill={c} opacity="0.38" />
        {/* Front mountain (center, taller) */}
        <SvgPath d="M 33 63 L 53 37 L 73 63 Z" fill={c} opacity="0.88" />
        {/* Snow cap on front peak */}
        <SvgPath d="M 53 37 L 47 48 L 59 48 Z" fill="white" opacity="0.28" />
        {/* Pine trees — left */}
        <SvgPath d="M 18 63 L 21 56 L 24 63 Z" fill={c} opacity="0.9" />
        <SvgPath d="M 23 63 L 27 55 L 31 63 Z" fill={c} opacity="0.9" />
        {/* Pine trees — right */}
        <SvgPath d="M 72 63 L 75 56 L 78 63 Z" fill={c} opacity="0.9" />
        <SvgPath d="M 77 63 L 80 55 L 83 63 Z" fill={c} opacity="0.88" />
        {/* Sun */}
        <Circle cx="72" cy="43" r="2.8" fill={c} opacity="0.88" />
      </Svg>
    </View>
  );
}
