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
import { codeColors, codeVariables } from "./codeColors";
import { buildPalette, type Palette, type PaletteInput } from "./palette";
import { cssVariables, skinTokens, type ColorSet, type Scheme, type SkinTokens } from "./tokens";

export interface TerminalTheme extends Palette {
  label: string;
  /** null: follows the light/dark setting. */
  scheme: "light" | "dark" | null;
}

/** Mono keeps its pure black and white page and ink; status, device and kind colours come from the generator. */
const MONO_SURFACES = {
  dark: {
    surface: { base: "#000000", raised: "#0c0c0c", overlay: "#161616", sunken: "#000000", inverse: "#f2f2f2" },
    line: { subtle: "#262626", default: "#4d4d4d", strong: "#8c8c8c" },
    ink: { primary: "#f2f2f2", secondary: "#a6a6a6", muted: "#5c5c5c", onInverse: "#000000" },
    accent: "#f2f2f2",
    onAccent: "#000000",
  },
  light: {
    surface: { base: "#ffffff", raised: "#ffffff", overlay: "#ffffff", sunken: "#f0f0f0", inverse: "#000000" },
    line: { subtle: "#e3e3e3", default: "#a8a8a8", strong: "#000000" },
    ink: { primary: "#000000", secondary: "#575757", muted: "#9e9e9e", onInverse: "#ffffff" },
    accent: "#000000",
    onAccent: "#ffffff",
  },
} as const;

function mono(scheme: "light" | "dark"): TerminalTheme {
  const generated = buildPalette({ scheme, neutral: { hue: 0, chroma: 0 }, accent: null, base: scheme === "dark" ? 0.13 : 1 });
  return { ...generated, ...MONO_SURFACES[scheme], label: "Mono", scheme: null };
}

/** The coloured themes' inputs: a hue for the neutrals, an accent, and how light the page is. */
const RECIPES: Record<"graphite" | "phosphor" | "paper", PaletteInput> = {
  /** Blue-grey, with a clear blue for what's lit. */
  graphite: { scheme: "dark", neutral: { hue: 255, chroma: 0.016 }, accent: { hue: 255, chroma: 0.15 }, base: 0.19 },
  /** A terminal green, kept to what's lit; the rest is a green-tinged grey. */
  phosphor: { scheme: "dark", neutral: { hue: 160, chroma: 0.014 }, accent: { hue: 150, chroma: 0.19 }, base: 0.16 },
  /** Warm paper with a vermilion stamp. */
  paper: { scheme: "light", neutral: { hue: 85, chroma: 0.016 }, accent: { hue: 35, chroma: 0.17 }, base: 0.965 },
};

export const THEMES: Record<"mono" | "graphite" | "phosphor" | "paper" | "hue", { label: string; scheme: "light" | "dark" | null }> = {
  mono: { label: "Mono (black and white)", scheme: null },
  graphite: { label: "Graphite", scheme: "dark" },
  phosphor: { label: "Phosphor green", scheme: "dark" },
  paper: { label: "Paper", scheme: "light" },
  hue: { label: "Signature colour", scheme: null },
};
export type ThemeId = keyof typeof THEMES;
export const THEME_ORDER = Object.keys(THEMES) as ThemeId[];

export function themeFor(id: ThemeId, scheme: "light" | "dark", hue = 0): TerminalTheme {
  if (id === "mono") return mono(scheme);
  if (id === "hue") {
    const palette = buildPalette({ scheme, neutral: { hue, chroma: 0.012 }, accent: { hue, chroma: 0.15 } });
    return { ...palette, label: THEMES.hue.label, scheme: null };
  }
  const recipe = RECIPES[id];
  return { ...buildPalette(recipe), label: THEMES[id].label, scheme: recipe.scheme };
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
  /** Light/dark for themes that follow it. */
  scheme: "system" | Scheme;
  /** The Signature colour's hue (theme "hue" only). */
  hue: number;
}

/** New devices start in colour: Signature in blue, light or dark like the system. */
export const DEFAULT_THEME: ThemeSettings = { theme: "hue", scheme: "system", hue: 240 };

/** The light/dark a theme ends up in: fixed by Graphite, Phosphor and Paper, else the setting or the system's. */
export function resolveScheme(settings: ThemeSettings, systemDark: boolean): Scheme {
  const fixed = THEMES[settings.theme].scheme;
  if (fixed) return fixed;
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
  const theme = themeFor(settings.theme, scheme, settings.hue);
  return { ...cssVariables(terminalTokens(tokens, theme)), ...hierarchyVars(theme), ...codeVariables(codeColors(settings.theme, scheme, settings.hue)) };
}

const KEY = "pd-theme";

/** Read saved settings; anything missing or unknown falls back to the default. */
export function loadThemeSettings(storage: Pick<Storage, "getItem"> = localStorage): ThemeSettings {
  try {
    const raw: unknown = JSON.parse(storage.getItem(KEY) ?? "null");
    if (!raw || typeof raw !== "object") return { ...DEFAULT_THEME };
    const v = raw as Record<string, unknown>;
    // Amber was retired: it lives on as Signature colour in amber, dark.
    if (v.theme === "amber") return { theme: "hue", scheme: "dark", hue: 60 };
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
