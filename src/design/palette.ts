/**
 * Builds a theme's whole palette from a few inputs, the way Linear (base + accent + contrast)
 * and Material 3 (primary, secondary, neutral families from one seed) do, in OKLCH so equal
 * numbers look equally light whatever the hue.
 *
 *   neutral  greys with a trace of the theme's hue: page, cards, lines, text.
 *   accent   the theme's colour at full strength, only on lit things (selected chips, main keys).
 *   status   success, info (sending), warning, danger: fixed hues, tuned to the theme's lightness.
 *   devices  eight hues, one per device (deviceColour.ts picks which).
 *   kinds    code, link, file, image: a colour each for their markers.
 *
 * Every text-like colour is nudged in lightness until it reads at 4.5:1 on the page and on cards.
 */
import { contrast, oklch } from "./tokens";

export type PaletteScheme = "light" | "dark";

export interface PaletteInput {
  scheme: PaletteScheme;
  /** Hue and chroma of the neutrals (chroma 0: pure greys). */
  neutral: { hue: number; chroma: number };
  /** Hue and chroma of the accent; null: the accent is the ink itself (Mono). */
  accent: { hue: number; chroma: number } | null;
  /** Lightness of the page, to make a theme darker or lighter than the default. */
  base?: number;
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
  scrim: string;
}

/** Status hues: green, blue, amber, red. */
const STATUS_HUES = { success: 150, info: 245, warning: 80, danger: 27 } as const;
/** Device hues, spread round the wheel so neighbours differ. */
export const DEVICE_HUES = [25, 65, 105, 150, 190, 230, 275, 325] as const;
const KIND_HUES = { code: 300, link: 240, file: 75, image: 170 } as const;

/**
 * The colour at hue `h`, chroma `c`, starting at lightness `l`, moved lighter (dark themes)
 * or darker (light themes) until it reaches `ratio` against every colour in `against`.
 */
export function fit(l: number, c: number, h: number, against: string[], ratio: number, scheme: PaletteScheme): string {
  const step = scheme === "dark" ? 0.01 : -0.01;
  let lightness = l;
  let colour = oklch(lightness, c, h);
  while (against.some((bg) => contrast(colour, bg) < ratio) && lightness > 0 && lightness < 1) {
    lightness += step;
    colour = oklch(lightness, c, h);
  }
  return colour;
}

export function buildPalette({ scheme, neutral, accent, base }: PaletteInput): Palette {
  const dark = scheme === "dark";
  const { hue: nh, chroma: nc } = neutral;
  const n = (l: number, scale = 1) => oklch(l, nc * scale, nh);

  const b = base ?? (dark ? 0.17 : 0.985);
  const surface = dark
    ? { base: n(b), raised: n(b + 0.035), overlay: n(b + 0.075), sunken: n(b - 0.03) }
    : { base: n(b), raised: n(Math.min(1, b + 0.012), 0.4), overlay: n(1, 0), sunken: n(b - 0.035) };
  const onSurfaces = [surface.base, surface.raised, surface.overlay, surface.sunken];
  const line = dark
    ? { subtle: n(b + 0.12, 1.2), default: n(b + 0.23, 1.2), strong: n(b + 0.41, 1) }
    : { subtle: n(b - 0.07, 1.2), default: n(b - 0.2, 1.2), strong: n(b - 0.56, 1) };
  const ink = {
    primary: fit(dark ? 0.95 : 0.21, nc * 0.4, nh, onSurfaces, 4.5, scheme),
    secondary: fit(dark ? 0.76 : 0.46, nc * 0.8, nh, onSurfaces, 4.5, scheme),
    muted: n(dark ? b + 0.33 : b - 0.3, 0.8),
  };

  // Lit things: the accent as a fill, with page-coloured (dark) or white (light) ink on it.
  let inverse: string;
  let onInverse: string;
  if (accent) {
    onInverse = dark ? surface.base : "#FFFFFF";
    inverse = fit(dark ? 0.8 : 0.52, accent.chroma, accent.hue, [onInverse], 4.5, dark ? "dark" : "light");
  } else {
    inverse = ink.primary;
    onInverse = surface.base;
  }

  // Colours that are read: status, devices and kinds, at one lightness and chroma per scheme.
  const [cl, cc] = dark ? [0.78, 0.13] : [0.5, 0.15];
  const readable = (h: number) => fit(cl, cc, h, [surface.base, surface.raised], 4.5, scheme);

  return {
    surface: { ...surface, inverse },
    line,
    ink: { ...ink, onInverse },
    accent: inverse,
    onAccent: onInverse,
    status: {
      success: readable(STATUS_HUES.success),
      info: readable(STATUS_HUES.info),
      warning: readable(STATUS_HUES.warning),
      danger: readable(STATUS_HUES.danger),
      onDanger: dark ? surface.base : "#FFFFFF",
    },
    devices: DEVICE_HUES.map(readable),
    kinds: { code: readable(KIND_HUES.code), link: readable(KIND_HUES.link), file: readable(KIND_HUES.file), image: readable(KIND_HUES.image) },
    scrim: dark ? "rgba(0, 0, 0, 0.72)" : "rgba(0, 0, 0, 0.4)",
  };
}
