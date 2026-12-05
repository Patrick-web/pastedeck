/**
 * Builds a theme's whole palette from a seed, the way Linear (base + accent + contrast) and
 * Material 3 (every role from one seed) do, in OKLCH so equal numbers look equally light
 * whatever the hue. One seed gives both light and dark, at normal or increased contrast.
 *
 *   neutral  greys with a trace of the theme's hue: page, cards, lines, text.
 *   accent   the theme's colour at full strength, only on lit things (selected chips, main keys).
 *   status   success, info (sending), warning, danger.
 *   devices  eight colours, one per device (deviceColour.ts picks which).
 *   kinds    code, link, file, image: a colour each for their markers.
 *   code     syntax colours for code pastes, spread round the wheel from the seed's code hue.
 *
 * Every colour that is read is moved in lightness until it passes both WCAG 2 (4.5:1, 7:1 with
 * more contrast) and APCA (Lc 60, 75 with more contrast) on every surface it can sit on: WCAG 2
 * alone overrates light text on dark pages. Status and device colours differ in lightness as well
 * as hue, so they stay apart for people with red-green or blue-yellow colour blindness
 * (colorPairs.test.ts measures it).
 */
import { apca } from "./apca";
import { contrast, oklch } from "./tokens";

export type PaletteScheme = "light" | "dark";
export type ContrastLevel = "normal" | "more";

export const CODE_ROLES = ["keyword", "string", "number", "comment", "title", "type", "attr", "meta"] as const;
export type CodeRole = (typeof CODE_ROLES)[number];
export type CodePalette = Record<CodeRole, string>;

/** Hue turns from the code hue for each role; `comment` is a grey and has none. */
export type CodeTurns = Record<Exclude<CodeRole, "comment">, number>;

/** The default spread: the roles far apart round the wheel. */
export const WIDE_CODE_TURNS: CodeTurns = { keyword: 0, string: 130, number: 200, title: 270, type: 60, attr: 165, meta: 30 };

export interface ThemeSeed {
  /** Hue and chroma of the neutrals (chroma 0: pure greys). */
  neutral: { hue: number; chroma: number };
  /** Hue and chroma of the accent; null: the accent is the ink itself (Mono). */
  accent: { hue: number; chroma: number } | null;
  /** Lightness of the page in each scheme, to make a theme darker or lighter than the default. */
  base?: { light?: number; dark?: number };
  /** Pure black (dark) or white (light) page and wells; cards and lines as if the page were `base`. */
  pure?: boolean;
  /** Where the code colours start on the wheel, and how they spread from there. */
  code: { hue: number; turns?: CodeTurns };
}

export interface PaletteInput {
  seed: ThemeSeed;
  scheme: PaletteScheme;
  contrast?: ContrastLevel;
}

export interface Palette {
  surface: { base: string; raised: string; overlay: string; sunken: string; inverse: string };
  line: { subtle: string; default: string; strong: string };
  ink: { primary: string; secondary: string; muted: string; onInverse: string };
  accent: string;
  onAccent: string;
  status: { success: string; info: string; warning: string; danger: string; onDanger: string };
  devices: string[];
  kinds: { code: string; link: string; file: string; image: string };
  code: CodePalette;
  scrim: string;
}

/** A starting hue and lightness; `fit` only moves the lightness further from the page. */
type Tone = readonly [hue: number, lightness: number];

/**
 * Status colours: green, blue, amber, red. Lightness differs as well as hue, so success and
 * danger don't merge for someone with deuteranopia. Chosen by a search over hue and lightness
 * for the largest smallest distance with typical vision and the three colour blindnesses, within
 * the contrast each setting needs; with more contrast there is less lightness to spread over.
 */
const STATUS_TONES: Record<ContrastLevel, Record<PaletteScheme, Record<"success" | "info" | "warning" | "danger", Tone>>> = {
  normal: {
    dark: { success: [145, 0.9], info: [240, 0.78], warning: [80, 0.84], danger: [22, 0.72] },
    light: { success: [140, 0.36], info: [240, 0.5], warning: [70, 0.5], danger: [20, 0.3] },
  },
  more: {
    dark: { success: [140, 0.94], info: [235, 0.88], warning: [85, 0.88], danger: [32, 0.98] },
    light: { success: [140, 0.38], info: [255, 0.29], warning: [70, 0.2], danger: [17, 0.41] },
  },
};

/** Eight device colours, chosen the same way. */
export const DEVICE_TONES: Record<ContrastLevel, Record<PaletteScheme, readonly Tone[]>> = {
  normal: {
    dark: [[15, 0.81], [90, 0.87], [240, 0.87], [120, 0.78], [315, 0.81], [195, 0.81], [135, 0.93], [30, 0.93]],
    light: [[15, 0.5], [225, 0.46], [90, 0.5], [45, 0.3], [345, 0.38], [285, 0.34], [300, 0.5], [135, 0.38]],
  },
  more: {
    dark: [[30, 0.92], [120, 0.98], [195, 0.94], [330, 0.88], [120, 0.94], [195, 0.86], [150, 0.88], [90, 0.88]],
    light: [[240, 0.41], [45, 0.32], [300, 0.32], [270, 0.2], [195, 0.26], [120, 0.41], [0, 0.41], [345, 0.2]],
  },
};

const KIND_HUES = { code: 300, link: 240, file: 75, image: 170 } as const;

interface Target {
  /** WCAG 2 ratio. */
  ratio: number;
  /** APCA |Lc|. */
  lc: number;
}

/**
 * The colour at hue `h`, chroma `c`, starting at lightness `l`, moved lighter (dark themes)
 * or darker (light themes) until it reaches `target` against every colour in `against`.
 */
export function fit(l: number, c: number, h: number, against: string[], target: Target, scheme: PaletteScheme): string {
  const step = scheme === "dark" ? 0.005 : -0.005;
  const passes = (colour: string) => against.every((bg) => contrast(colour, bg) >= target.ratio && Math.abs(apca(colour, bg)) >= target.lc);
  let lightness = l;
  let colour = oklch(lightness, c, h);
  while (!passes(colour) && lightness > 0 && lightness < 1) {
    lightness += step;
    colour = oklch(lightness, c, h);
  }
  return colour;
}

export function buildPalette({ seed, scheme, contrast: level = "normal" }: PaletteInput): Palette {
  const dark = scheme === "dark";
  const more = level === "more";
  const { hue: nh, chroma: nc } = seed.neutral;
  const n = (l: number, scale = 1) => oklch(Math.min(1, Math.max(0, l)), nc * scale, nh);
  const away = (l: number, by: number) => (dark ? l + by : l - by);

  // Text: 4.5:1 and Lc 60 for content, 7:1 and Lc 75 with more contrast; primary always Lc 75+.
  const read: Target = more ? { ratio: 7, lc: 75 } : { ratio: 4.5, lc: 60 };
  const body: Target = { ratio: read.ratio, lc: Math.max(read.lc, 75) };
  // Lines and fills that identify a control or a region (WCAG 1.4.11).
  const shape: Target = { ratio: 3, lc: 30 };

  const b = seed.base?.[scheme] ?? (dark ? 0.17 : 0.985);
  const card = dark
    ? { raised: n(b + 0.035), overlay: n(b + 0.075) }
    : { raised: n(Math.min(1, b + 0.012), 0.4), overlay: n(1, 0) };
  const page = seed.pure ? (dark ? "#000000" : "#FFFFFF") : n(b);
  const sunken = dark ? (seed.pure ? "#000000" : n(b - 0.03)) : n(seed.pure ? 0.955 : b - 0.035, seed.pure ? 0 : 1);
  const surface = { base: page, raised: card.raised, overlay: card.overlay, sunken };
  const onSurfaces = [surface.base, surface.raised, surface.overlay, surface.sunken];

  const line = {
    subtle: n(away(b, dark ? 0.12 : 0.07), 1.2),
    default: more ? fit(away(b, 0.23), nc * 1.2, nh, onSurfaces, shape, scheme) : n(away(b, dark ? 0.23 : 0.2), 1.2),
    strong: fit(away(b, dark ? 0.41 : 0.56), nc, nh, [surface.base, surface.raised], shape, scheme),
  };
  const ink = {
    primary: fit(dark ? 0.95 : 0.21, nc * 0.4, nh, onSurfaces, body, scheme),
    secondary: fit(dark ? 0.76 : 0.46, nc * 0.8, nh, onSurfaces, read, scheme),
    // Decoration (silkscreen labels, line numbers) and disabled things; readable with more contrast.
    muted: more ? fit(away(b, 0.33), nc * 0.8, nh, onSurfaces, { ratio: 4.5, lc: 45 }, scheme) : n(away(b, 0.33), 0.8),
  };

  // Lit things: the accent as a fill, with page-coloured (dark) or white (light) ink on it.
  let inverse: string;
  let onInverse: string;
  if (seed.accent) {
    onInverse = dark ? surface.base : "#FFFFFF";
    inverse = fit(dark ? 0.8 : 0.52, seed.accent.chroma, seed.accent.hue, [onInverse], read, dark ? "dark" : "light");
  } else {
    inverse = ink.primary;
    onInverse = surface.base;
  }

  // Colours that are read: on every surface, at the theme's contrast.
  const c = dark ? 0.14 : 0.16;
  const readable = ([h, l]: Tone, chroma = c) => fit(l, chroma, h, onSurfaces, read, scheme);
  const status = STATUS_TONES[level][scheme];
  const kindL = dark ? 0.78 : 0.5;

  const turns = seed.code.turns ?? WIDE_CODE_TURNS;
  const codeL = dark ? 0.8 : 0.47;
  const codeC = dark ? 0.12 : 0.15;
  const role = (turn: number) => readable([(seed.code.hue + turn + 360) % 360, codeL], codeC);
  const code: CodePalette = {
    keyword: role(turns.keyword),
    string: role(turns.string),
    number: role(turns.number),
    comment: fit(dark ? 0.7 : 0.52, 0.02, seed.code.hue, onSurfaces, read, scheme),
    title: role(turns.title),
    type: role(turns.type),
    attr: role(turns.attr),
    meta: role(turns.meta),
  };

  return {
    surface: { ...surface, inverse },
    line,
    ink: { ...ink, onInverse },
    accent: inverse,
    onAccent: onInverse,
    status: {
      success: readable(status.success),
      info: readable(status.info),
      warning: readable(status.warning),
      danger: readable(status.danger),
      onDanger: dark ? surface.base : "#FFFFFF",
    },
    devices: DEVICE_TONES[level][scheme].map((tone) => readable(tone)),
    kinds: {
      code: readable([KIND_HUES.code, kindL]),
      link: readable([KIND_HUES.link, kindL]),
      file: readable([KIND_HUES.file, kindL]),
      image: readable([KIND_HUES.image, kindL]),
    },
    code,
    scrim: dark ? "rgba(0, 0, 0, 0.72)" : "rgba(0, 0, 0, 0.4)",
  };
}
