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
 * Status colours stay in every theme so errors still read as errors.
 */
import { codeColors, codeVariables } from "./codeColors";
import { cssVariables, skinTokens, type ColorSet, type Scheme, type SkinTokens } from "./tokens";

export interface TerminalTheme {
  label: string;
  /** null: follows the light/dark setting. */
  scheme: "light" | "dark" | null;
  surface: { base: string; raised: string; overlay: string; sunken: string; inverse: string };
  line: { subtle: string; default: string; strong: string };
  ink: { primary: string; secondary: string; muted: string; onInverse: string };
  accent: string;
  onAccent: string;
  status: { success: string; warning: string; danger: string; onDanger: string };
  scrim: string;
}

const MONO_DARK: TerminalTheme = {
  label: "Mono",
  scheme: "dark",
  surface: { base: "#000000", raised: "#0c0c0c", overlay: "#161616", sunken: "#000000", inverse: "#f2f2f2" },
  line: { subtle: "#262626", default: "#4d4d4d", strong: "#8c8c8c" },
  ink: { primary: "#f2f2f2", secondary: "#a6a6a6", muted: "#5c5c5c", onInverse: "#000000" },
  accent: "#f2f2f2",
  onAccent: "#000000",
  status: { success: "#f2f2f2", warning: "#e6c34a", danger: "#ff5f56", onDanger: "#000000" },
  scrim: "rgba(0, 0, 0, 0.72)",
};

const MONO_LIGHT: TerminalTheme = {
  label: "Mono",
  scheme: "light",
  surface: { base: "#ffffff", raised: "#ffffff", overlay: "#ffffff", sunken: "#f0f0f0", inverse: "#000000" },
  line: { subtle: "#e3e3e3", default: "#a8a8a8", strong: "#000000" },
  ink: { primary: "#000000", secondary: "#575757", muted: "#9e9e9e", onInverse: "#ffffff" },
  accent: "#000000",
  onAccent: "#ffffff",
  status: { success: "#000000", warning: "#8a6400", danger: "#c4170f", onDanger: "#ffffff" },
  scrim: "rgba(0, 0, 0, 0.4)",
};

const PHOSPHOR: TerminalTheme = {
  label: "Phosphor",
  scheme: "dark",
  surface: { base: "#020a04", raised: "#06140a", overlay: "#0b1f10", sunken: "#000000", inverse: "#5cff8a" },
  line: { subtle: "#1b5a2a", default: "#2a8a43", strong: "#4fd673" },
  ink: { primary: "#5cff8a", secondary: "#3bbf5f", muted: "#1f6b33", onInverse: "#020a04" },
  accent: "#5cff8a",
  onAccent: "#020a04",
  status: { success: "#5cff8a", warning: "#e6d84a", danger: "#ff6b5c", onDanger: "#020a04" },
  scrim: "rgba(0, 0, 0, 0.75)",
};

const AMBER: TerminalTheme = {
  label: "Amber",
  scheme: "dark",
  surface: { base: "#0d0700", raised: "#160c02", overlay: "#211305", sunken: "#000000", inverse: "#ffb000" },
  line: { subtle: "#5a3a0a", default: "#8c5a10", strong: "#d18a14" },
  ink: { primary: "#ffb000", secondary: "#c98c12", muted: "#6e450b", onInverse: "#0d0700" },
  accent: "#ffb000",
  onAccent: "#0d0700",
  status: { success: "#ffb000", warning: "#ffd966", danger: "#ff5c4d", onDanger: "#0d0700" },
  scrim: "rgba(0, 0, 0, 0.75)",
};

const PAPER: TerminalTheme = {
  label: "Paper",
  scheme: "light",
  surface: { base: "#f4f1ea", raised: "#fbf9f4", overlay: "#ffffff", sunken: "#e9e5db", inverse: "#1a1814" },
  line: { subtle: "#ddd8cc", default: "#a39d8f", strong: "#1a1814" },
  ink: { primary: "#1a1814", secondary: "#5a554b", muted: "#a39d8f", onInverse: "#f4f1ea" },
  accent: "#1a1814",
  onAccent: "#f4f1ea",
  status: { success: "#1a1814", warning: "#8a6400", danger: "#b3261e", onDanger: "#ffffff" },
  scrim: "rgba(26, 24, 20, 0.4)",
};

export const THEMES: Record<"mono" | "phosphor" | "amber" | "paper" | "hue", { label: string; scheme: "light" | "dark" | null }> = {
  mono: { label: "Mono (black and white)", scheme: null },
  phosphor: { label: "Phosphor green", scheme: "dark" },
  amber: { label: "Amber", scheme: "dark" },
  paper: { label: "Paper", scheme: "light" },
  hue: { label: "Signature colour", scheme: null },
};
export type ThemeId = keyof typeof THEMES;
export const THEME_ORDER = Object.keys(THEMES) as ThemeId[];

export function themeFor(id: ThemeId, scheme: "light" | "dark", tokens: SkinTokens): TerminalTheme {
  if (id === "mono") return scheme === "dark" ? MONO_DARK : MONO_LIGHT;
  if (id === "phosphor") return PHOSPHOR;
  if (id === "amber") return AMBER;
  if (id === "paper") return PAPER;
  return fromColors(tokens.colors, scheme);
}

/** The Signature hue palette, fitted onto the same ladders. */
function fromColors(c: ColorSet, scheme: "light" | "dark"): TerminalTheme {
  return {
    label: "Signature colour",
    scheme: null,
    surface: { base: c.bg, raised: c.surface, overlay: c.surfaceRaised, sunken: c.surfaceSunken, inverse: c.accent },
    line: {
      subtle: `color-mix(in oklab, ${c.border} 55%, ${c.bg})`,
      default: c.border,
      strong: scheme === "dark" ? c.textSecondary : c.text,
    },
    ink: { primary: c.text, secondary: c.textSecondary, muted: `color-mix(in oklab, ${c.textSecondary} 55%, ${c.bg})`, onInverse: c.onAccent },
    accent: c.accent,
    onAccent: c.onAccent,
    status: { success: c.success, warning: c.warning, danger: c.danger, onDanger: c.onDanger },
    scrim: c.scrim,
  };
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
  };
}

export interface ThemeSettings {
  theme: ThemeId;
  /** Light/dark for themes that follow it. */
  scheme: "system" | Scheme;
  /** The Signature colour's hue (theme "hue" only). */
  hue: number;
}

export const DEFAULT_THEME: ThemeSettings = { theme: "mono", scheme: "system", hue: 0 };

/** The light/dark a theme ends up in: fixed by Phosphor, Amber and Paper, else the setting or the system's. */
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
  const theme = themeFor(settings.theme, scheme, tokens);
  return { ...cssVariables(terminalTokens(tokens, theme)), ...hierarchyVars(theme), ...codeVariables(codeColors(settings.theme, scheme, settings.hue)) };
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
