/**
 * Syntax colours for code pastes. Each theme's palette (palette.ts) builds them from its seed:
 * the roles spread round the wheel from the seed's code hue, each one fitted to read on cards
 * and wells (colorPairs.test.ts). This file only turns them into CSS variables.
 */
import { CODE_ROLES, type CodePalette } from "./palette";

export { CODE_ROLES, type CodePalette, type CodeRole } from "./palette";

/** The palette as --pd-code-<role> custom properties. */
export function codeVariables(palette: CodePalette): Record<string, string> {
  return Object.fromEntries(CODE_ROLES.map((role) => [`--pd-code-${role}`, palette[role]]));
}
