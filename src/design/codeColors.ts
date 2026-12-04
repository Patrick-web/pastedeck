/**
 * Syntax colours for code pastes, one palette per theme. The rest of the UI stays black and
 * white (or the theme's one ink); code is where colour earns its place, so each role gets its own.
 * Every colour passes 4.5:1 on the card and sunken surfaces (codeColors.test.ts).
 */
import type { ThemeId } from "./theme";

export const CODE_ROLES = ["keyword", "string", "number", "comment", "title", "type", "attr", "meta"] as const;
export type CodeRole = (typeof CODE_ROLES)[number];
export type CodePalette = Record<CodeRole, string>;

const MONO_DARK: CodePalette = {
  keyword: "#ff7b72",
  string: "#a5d6ff",
  number: "#79c0ff",
  comment: "#8b949e",
  title: "#d2a8ff",
  type: "#ffa657",
  attr: "#7ee787",
  meta: "#f2cc60",
};

const MONO_LIGHT: CodePalette = {
  keyword: "#cf222e",
  string: "#0a3069",
  number: "#0550ae",
  comment: "#5c636b",
  title: "#6f3fd1",
  type: "#953800",
  attr: "#116329",
  meta: "#7d4e00",
};

/** Green phosphor: greens for most of it, with cyan and yellow so roles still separate. */
const PHOSPHOR: CodePalette = {
  keyword: "#7dfff0",
  string: "#5cff8a",
  number: "#e6d84a",
  comment: "#3fa55c",
  title: "#c8ffd6",
  type: "#9be8ff",
  attr: "#b3ff66",
  meta: "#ffb86b",
};

/** Amber: the amber family, plus a pale sand and a coral so roles still separate. */
const AMBER: CodePalette = {
  keyword: "#ffd966",
  string: "#ffb000",
  number: "#ff8c5a",
  comment: "#b07d1f",
  title: "#ffe9b8",
  type: "#ffc98a",
  attr: "#e8e07a",
  meta: "#ff9e7a",
};

/** Paper: ink colours, like a printed listing. */
const PAPER: CodePalette = {
  keyword: "#a1271d",
  string: "#2f5d1e",
  number: "#1f4f8a",
  comment: "#5f5a4e",
  title: "#5a3d8a",
  type: "#7a4a00",
  attr: "#245a6b",
  meta: "#7d4e00",
};

/** Signature colour: the roles spread around the wheel from the chosen hue. */
function fromHue(hue: number, scheme: "light" | "dark"): CodePalette {
  const [l, c] = scheme === "dark" ? [0.8, 0.12] : [0.47, 0.15];
  const at = (turn: number) => `oklch(${l} ${c} ${(hue + turn) % 360})`;
  return {
    keyword: at(0),
    string: at(130),
    number: at(200),
    comment: scheme === "dark" ? "oklch(0.68 0.02 0)" : "oklch(0.52 0.02 0)",
    title: at(270),
    type: at(60),
    attr: at(165),
    meta: at(30),
  };
}

export function codeColors(theme: ThemeId, scheme: "light" | "dark", hue: number): CodePalette {
  switch (theme) {
    case "mono":
      return scheme === "dark" ? MONO_DARK : MONO_LIGHT;
    case "phosphor":
      return PHOSPHOR;
    case "amber":
      return AMBER;
    case "paper":
      return PAPER;
    case "hue":
      return fromHue(hue, scheme);
  }
}

/** The palette as --pd-code-<role> custom properties. */
export function codeVariables(palette: CodePalette): Record<string, string> {
  return Object.fromEntries(CODE_ROLES.map((role) => [`--pd-code-${role}`, palette[role]]));
}
