/**
 * Paste Deck's theme system: the circuit board / terminal look (decided 2026-12-04, docs/design/guidelines/12-tokens.md).
 * No rounded corners, Google Sans Flex for reading, Space Grotesk for headings, labels and drawings,
 * black and white by default.
 *
 * Every theme fills the same ladders, so hierarchy reads the same in all of them:
 *
 *   surface  base     the page; level 0. Regions sit on it and are told apart by rules, not fills.
 *            raised   level 1: cards and panels inside a region.
 *            overlay  level 2: sheets, menus, popovers, dialogs (always with a strong line).
 *            sunken   wells: fields, code, the pairing well, empty meters.
 *            inverse  selected / lit: the ink colour as a fill (inverse video).
 *   line     subtle   between items of one list, inside a card.
 *            default  around cards and fields: one thing vs. the next.
 *            strong   between regions (sidebar | timeline, header | body) and around overlays.
 *   ink      primary, secondary (still 4.5:1), muted (decoration and disabled only).
 *
 * Beyond the ladders, every theme has (palette.ts): the accent, only on lit things (the inverse
 * fill: selected chips, main keys); four status colours; eight device colours; four paste-kind
 * colours. The page, text and lines stay near-neutral, so the colour means something where it shows.
 */
import { buildPalette, type ContrastLevel, type Palette, type ThemeSeed } from "./palette";
import { codeVariables } from "./codeColors";
import { cssVariables, skinTokens, type ColorSet, type Scheme, type SkinTokens } from "./tokens";

export interface TerminalTheme extends Palette {
  label: string;
}

/** What the picker says about a theme. */
export interface ThemeInfo {
  label: string;
  /** A few words on where the look comes from. */
  blurb: string;
}

/**
 * The themes, in picker order. Each is a seed (palette.ts) that gives both light and dark,
 * so the light/dark setting works in all of them. Signature colour's seed comes from its hue.
 */
export const THEMES = {
  mono: { label: "Mono", blurb: "Black and white, nothing else" },
  graphite: { label: "Graphite", blurb: "Blue-grey, with a clear blue" },
  phosphor: { label: "Phosphor", blurb: "A green terminal; light is green-bar paper" },
  paper: { label: "Paper", blurb: "Warm paper and a vermilion stamp; dark is carbon" },
  copper: { label: "Copper", blurb: "Copper traces on a green circuit board" },
  vfd: { label: "VFD", blurb: "The teal glow of a vacuum fluorescent display" },
  ultraviolet: { label: "Ultraviolet", blurb: "The violet of a chip's erase window" },
  hue: { label: "Signature", blurb: "Any colour you pick" },
} satisfies Record<string, ThemeInfo>;
export type ThemeId = keyof typeof THEMES;
export const THEME_ORDER = Object.keys(THEMES) as ThemeId[];

const SEEDS: Record<Exclude<ThemeId, "hue">, ThemeSeed> = {
  /** Pure black or white pages; the accent is the ink itself. Code keeps a familiar red-first spread. */
  mono: { neutral: { hue: 0, chroma: 0 }, accent: null, pure: true, base: { dark: 0.13, light: 1 }, code: { hue: 25 } },
  graphite: { neutral: { hue: 255, chroma: 0.016 }, accent: { hue: 255, chroma: 0.15 }, base: { dark: 0.19, light: 0.975 }, code: { hue: 255 } },
  /** Greens for most of the code, with cyan and yellow so the roles still separate. */
  phosphor: {
    neutral: { hue: 160, chroma: 0.014 },
    accent: { hue: 150, chroma: 0.19 },
    base: { dark: 0.16, light: 0.975 },
    code: { hue: 150, turns: { keyword: 45, string: 0, number: -65, title: 115, type: 80, attr: -30, meta: -110 } },
  },
  /** Ink colours, like a printed listing. */
  paper: {
    neutral: { hue: 85, chroma: 0.016 },
    accent: { hue: 35, chroma: 0.17 },
    base: { dark: 0.2, light: 0.965 },
    code: { hue: 25, turns: { keyword: 0, string: 115, number: 235, title: 290, type: 50, attr: 190, meta: 65 } },
  },
  copper: { neutral: { hue: 165, chroma: 0.018 }, accent: { hue: 55, chroma: 0.13 }, base: { dark: 0.18, light: 0.97 }, code: { hue: 55 } },
  vfd: { neutral: { hue: 200, chroma: 0.016 }, accent: { hue: 190, chroma: 0.13 }, base: { dark: 0.15, light: 0.975 }, code: { hue: 190 } },
  ultraviolet: { neutral: { hue: 300, chroma: 0.018 }, accent: { hue: 305, chroma: 0.17 }, base: { dark: 0.16, light: 0.975 }, code: { hue: 305 } },
};

/** A theme's seed; Signature colour's follows its hue. */
export function seedFor(id: ThemeId, hue = 0): ThemeSeed {
  if (id === "hue") return { neutral: { hue, chroma: 0.012 }, accent: { hue, chroma: 0.15 }, code: { hue } };
  return SEEDS[id];
}

export function themeFor(id: ThemeId, scheme: Scheme, hue = 0, contrast: ContrastLevel = "normal"): TerminalTheme {
  return { ...buildPalette({ seed: seedFor(id, hue), scheme, contrast }), label: THEMES[id].label };
}

const SANS = `"Google Sans Flex Variable", system-ui, sans-serif`;
/** Labels, headings, numbers and drawings. Code itself keeps a real monospace (hierarchy.css). */
const LABEL_FACE = `"Space Grotesk Variable", system-ui, sans-serif`;

/** Tokens for Orbit: the theme mapped onto the shared colour names, square corners, the two faces. */
export function terminalTokens(tokens: SkinTokens, theme: TerminalTheme): SkinTokens {
  const colors: ColorSet = {
    bg: theme.surface.base,
    surface: theme.surface.raised,
    surfaceRaised: theme.surface.overlay,
    surfaceSunken: theme.surface.sunken,
    text: theme.ink.primary,
    textSecondary: theme.ink.secondary,
    accent: theme.accent,
    onAccent: theme.onAccent,
    accentText: theme.ink.primary,
    border: theme.line.default,
    focus: theme.ink.primary,
    success: theme.status.success,
    warning: theme.status.warning,
    danger: theme.status.danger,
    onDanger: theme.status.onDanger,
    scrim: theme.scrim,
  };
  return {
    ...tokens,
    colors,
    font: { ui: SANS, display: LABEL_FACE, mono: LABEL_FACE },
    radius: { control: 0, field: 0, card: 0, sheet: 0 },
  };
}

/** The extra hierarchy variables the shared colour names don't cover. */
export function hierarchyVars(theme: TerminalTheme): Record<string, string> {
  return {
    "--pd-color-surface-overlay": theme.surface.overlay,
    "--pd-color-surface-inverse": theme.surface.inverse,
    "--pd-color-on-inverse": theme.ink.onInverse,
    "--pd-color-border-subtle": theme.line.subtle,
    "--pd-color-border-strong": theme.line.strong,
    "--pd-color-text-muted": theme.ink.muted,
    "--pd-color-info": theme.status.info,
    ...Object.fromEntries(theme.devices.map((c, i) => [`--pd-device-${i}`, c])),
    "--pd-kind-code": theme.kinds.code,
    "--pd-kind-link": theme.kinds.link,
    "--pd-kind-file": theme.kinds.file,
    "--pd-kind-image": theme.kinds.image,
  };
}

export interface ThemeSettings {
  theme: ThemeId;
  /** Light, dark, or as the system is. Every theme has both. */
  scheme: "system" | Scheme;
  /** The Signature colour's hue (theme "hue" only). */
  hue: number;
}

/** New devices start in colour: Signature in blue, light or dark like the system. */
export const DEFAULT_THEME: ThemeSettings = { theme: "hue", scheme: "system", hue: 240 };

/** The light/dark the app ends up in: the setting, or the system's. */
export function resolveScheme(settings: ThemeSettings, systemDark: boolean): Scheme {
  if (settings.scheme !== "system") return settings.scheme;
  return systemDark ? "dark" : "light";
}

/** Every --pd-* custom property for these settings. */
export function themeVariables(
  settings: ThemeSettings,
  env: { systemDark: boolean; contrastMore: boolean; pointer: "fine" | "coarse" },
): Record<string, string> {
  const scheme = resolveScheme(settings, env.systemDark);
  const tokens = skinTokens("signature", { scheme, hue: settings.hue, contrastMore: env.contrastMore, pointer: env.pointer });
  const theme = themeFor(settings.theme, scheme, settings.hue, env.contrastMore ? "more" : "normal");
  return { ...cssVariables(terminalTokens(tokens, theme)), ...hierarchyVars(theme), ...codeVariables(theme.code) };
}

const KEY = "pd-theme";

/** Read saved settings; anything missing or unknown falls back to the default. */
export function loadThemeSettings(storage: Pick<Storage, "getItem"> = localStorage): ThemeSettings {
  try {
    const raw: unknown = JSON.parse(storage.getItem(KEY) ?? "null");
    if (!raw || typeof raw !== "object") return { ...DEFAULT_THEME };
    const v = raw as Record<string, unknown>;
    const theme = typeof v.theme === "string" && v.theme in THEMES ? (v.theme as ThemeId) : DEFAULT_THEME.theme;
    const scheme = v.scheme === "light" || v.scheme === "dark" || v.scheme === "system" ? v.scheme : DEFAULT_THEME.scheme;
    const hue = typeof v.hue === "number" && Number.isFinite(v.hue) ? ((Math.round(v.hue) % 360) + 360) % 360 : DEFAULT_THEME.hue;
    return { theme, scheme, hue };
  } catch {
    return { ...DEFAULT_THEME };
  }
}

export function saveThemeSettings(settings: ThemeSettings, storage: Pick<Storage, "setItem"> = localStorage): void {
  try {
    storage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* private mode: the choice lasts this visit only */
  }
}
