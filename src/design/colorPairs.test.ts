/**
 * Every colour pair the app draws, checked in every theme, light and dark, normal and increased
 * contrast, and at several Signature hues.
 *
 * The pairs come from the styles themselves: the scan below reads every `color:` and
 * `background:` that uses a --pd-* variable. A new pair fails "knows every pair the styles draw"
 * until it is added to a rule here, so nothing new escapes the contrast checks.
 *
 * Measures: WCAG 2 ratio, APCA Lc (apca.ts), OKLab distance with and without simulated
 * protanopia, deuteranopia and tritanopia (Machado 2009, via culori), and sRGB gamut.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { differenceEuclidean, filterDeficiencyDeuter, filterDeficiencyProt, filterDeficiencyTrit, formatHex, interpolate, parse, type Color } from "culori";
import { describe, expect, it } from "vitest";
import { apca } from "./apca";
import { DEFAULT_THEME, THEME_ORDER, themeVariables } from "./theme";
import { contrast } from "./tokens";

// ---------------------------------------------------------------------------
// What the styles draw

/** Variables (without --pd-) that a rule's `color:` uses, and what its `background` uses. */
function scanStyles(dir = "src") {
  const files: string[] = [];
  (function walk(d: string) {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(vue|css)$/.test(f)) files.push(p);
    }
  })(dir);
  const vars = (s: string) => [...s.matchAll(/var\(--pd-((?:color|device|kind|code)-[a-z0-9-]+)/g)].map((m) => m[1] ?? "");
  const pairs = new Set<string>();
  const inherited = new Set<string>();
  for (const file of files) {
    let css = readFileSync(file, "utf8");
    if (file.endsWith(".vue")) css = (css.match(/<style[^>]*>[\s\S]*?<\/style>/g) ?? []).join("\n");
    css = css.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [, , body = ""] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const fg: string[] = [];
      const bg: string[] = [];
      for (const decl of body.split(";")) {
        const [prop = "", ...rest] = decl.split(":");
        const value = rest.join(":");
        if (prop.trim() === "color") fg.push(...vars(value));
        else if (prop.trim().startsWith("background")) bg.push(...vars(value));
      }
      for (const f of fg) {
        if (bg.length) for (const b of bg) pairs.add(`${f} on ${b}`);
        else inherited.add(f);
      }
    }
  }
  return { pairs, inherited };
}

/** The four surfaces a colour without its own background can sit on. */
const SURFACES = ["color-bg", "color-surface", "color-surface-overlay", "color-surface-sunken"];
const CODE = ["attr", "comment", "keyword", "meta", "number", "string", "title", "type"].map((r) => `code-${r}`);
const DEVICES = Array.from({ length: 8 }, (_, i) => `device-${i}`);
const KINDS = ["code", "file", "image", "link"].map((k) => `kind-${k}`);
const STATUS = ["success", "info", "warning", "danger"].map((s) => `color-${s}`);

type Level = "body" | "content" | "shape" | "decoration";
interface Rule {
  fg: string;
  /** Variable names, or a colour mixed from two (`mix:a:b:share of a`) as color-mix(in oklab) does. */
  on: string[];
  level: Level;
  why: string;
  /** Only at this contrast setting (a style that `prefers-contrast: more` turns off). */
  only?: "normal";
}

const RULES: Rule[] = [
  { fg: "color-text", on: SURFACES, level: "body", why: "body text" },
  { fg: "color-text-secondary", on: SURFACES, level: "content", why: "timestamps, sizes, hints" },
  ...[...STATUS, ...CODE, ...DEVICES, ...KINDS].map((fg): Rule => ({ fg, on: SURFACES, level: "content", why: "status, code, device names, kind markers" })),
  // Hovering a lit key moves its fill toward the text colour, away from its label (controls.css).
  { fg: "color-on-inverse", on: ["color-surface-inverse", "mix:color-surface-inverse:color-text:0.88"], level: "content", why: "lit keys, selection, hover" },
  // The board's tints (board.css): text over 3% and 8% of the text colour on the page.
  { fg: "color-text-secondary", on: ["mix:color-text:color-bg:0.03", "mix:color-text:color-bg:0.08"], level: "content", why: "text on the board's tints", only: "normal" },
  { fg: "color-on-accent", on: ["color-accent"], level: "content", why: "the room board's lit node" },
  { fg: "color-bg", on: ["color-danger", "color-text"], level: "content", why: "destructive keys; selected list rows (inverse video)" },
  { fg: "color-on-danger", on: ["color-danger"], level: "content", why: "failed marker" },
  { fg: "color-surface-inverse", on: SURFACES, level: "shape", why: "selected outlines, the lit key's border" },
  { fg: "color-border-strong", on: ["color-bg", "color-surface"], level: "shape", why: "region lines, overlay outlines" },
  { fg: "color-focus", on: SURFACES, level: "shape", why: "focus rings" },
  { fg: "color-text-muted", on: SURFACES, level: "decoration", why: "silkscreen labels, line numbers, disabled keys" },
];

/** Pairs the scan finds that rules above already cover, and why. */
const COVERED_ELSEWHERE: Record<string, string> = {
  "color-text on color-bg": "body",
  "color-text on color-surface": "body",
  "color-text on color-surface-raised": "surface-raised is surface-overlay (tokens.ts)",
  "color-text on color-surface-sunken": "body",
  "color-text-secondary on color-bg": "content",
  "color-text-secondary on color-surface": "content",
  "color-text-muted on color-bg": "decoration",
  "color-text-muted on color-surface-sunken": "decoration (the disabled Send key)",
  "color-on-inverse on color-surface-inverse": "lit",
  "color-bg on color-danger": "destructive key",
  "color-bg on color-text": "selected list row",
  "color-on-danger on color-danger": "failed marker",
  // Text colours with an inherited background: checked on all four surfaces, or with their fill.
  "color-on-inverse": "inside a lit fill",
  "color-on-accent": "inside the accent fill",
  "color-surface-inverse": "the ↵ hint on a lit key: decoration, with empty alt text",
};

/** Minimums for each level, by contrast setting. Decoration has none at normal contrast (WCAG exempts it). */
const MIN: Record<"normal" | "more", Record<Level, { ratio: number; lc: number }>> = {
  normal: { body: { ratio: 4.5, lc: 75 }, content: { ratio: 4.5, lc: 60 }, shape: { ratio: 3, lc: 30 }, decoration: { ratio: 1, lc: 0 } },
  more: { body: { ratio: 7, lc: 75 }, content: { ratio: 7, lc: 75 }, shape: { ratio: 3, lc: 30 }, decoration: { ratio: 4.5, lc: 45 } },
};

// ---------------------------------------------------------------------------
// Every theme

interface Case {
  name: string;
  level: "normal" | "more";
  vars: Record<string, string>;
}

function cases(): Case[] {
  const out: Case[] = [];
  for (const theme of THEME_ORDER) {
    for (const scheme of ["light", "dark"] as const) {
      for (const level of ["normal", "more"] as const) {
        for (const hue of theme === "hue" ? [0, 30, 60, 90, 150, 200, 250, 300] : [0]) {
          const vars = themeVariables({ ...DEFAULT_THEME, theme, scheme, hue }, { systemDark: false, contrastMore: level === "more", pointer: "fine" });
          out.push({ name: `${theme}/${scheme}/${level}${theme === "hue" ? `/${hue}` : ""}`, level, vars });
        }
      }
    }
  }
  return out;
}
const ALL = cases();

function colour(vars: Record<string, string>, ref: string): string {
  if (ref.startsWith("mix:")) {
    const [, a = "", b = "", share = "1"] = ref.split(":");
    return formatHex(interpolate([colour(vars, b), colour(vars, a)], "oklab")(Number(share))) ?? "";
  }
  const v = vars[`--pd-${ref}`];
  if (!v) throw new Error(`no --pd-${ref}`);
  return v;
}

describe("colour pairs", () => {
  it("knows every pair the styles draw", () => {
    const { pairs, inherited } = scanStyles();
    const ruled = new Set(RULES.flatMap((r) => (r.on === SURFACES ? [r.fg] : [])));
    const unknown = [
      ...[...pairs].filter((p) => !COVERED_ELSEWHERE[p]),
      ...[...inherited].filter((f) => !ruled.has(f) && !COVERED_ELSEWHERE[f]),
    ];
    expect(unknown, "add these to RULES or COVERED_ELSEWHERE").toEqual([]);
  });

  it("every value is an sRGB colour, so nothing is clipped on screen", () => {
    for (const { name, vars } of ALL) {
      for (const [k, v] of Object.entries(vars)) {
        if (!k.startsWith("--pd-color-") && !k.startsWith("--pd-device-") && !k.startsWith("--pd-kind-") && !k.startsWith("--pd-code-")) continue;
        expect(v, `${name} ${k}`).toMatch(/^(#[0-9A-Fa-f]{6}|rgba\(\d+, \d+, \d+, [\d.]+\))$/);
      }
    }
  });

  for (const rule of RULES) {
    it(`${rule.fg} reads on ${rule.on.length === 4 ? "every surface" : rule.on.join(", ")} (${rule.why})`, () => {
      const failures: string[] = [];
      for (const { name, level, vars } of ALL) {
        if (rule.only && rule.only !== level) continue;
        const min = MIN[level][rule.level];
        const fg = colour(vars, rule.fg);
        for (const on of rule.on) {
          const bg = colour(vars, on);
          const [ratio, lc] = [contrast(fg, bg), Math.abs(apca(fg, bg))];
          if (ratio < min.ratio || lc < min.lc) failures.push(`${name}: ${fg} on ${on} ${bg} = ${ratio.toFixed(2)}:1, Lc ${lc.toFixed(0)}`);
        }
      }
      expect(failures).toEqual([]);
    });
  }
});

describe("colour blindness", () => {
  const distance = differenceEuclidean("oklab");
  const vision: Record<string, (c: Color) => Color> = {
    typical: (c) => c,
    protanopia: filterDeficiencyProt(1),
    deuteranopia: filterDeficiencyDeuter(1),
    tritanopia: filterDeficiencyTrit(1),
  };
  const asColour = (hex: string): Color => {
    const c = parse(hex);
    if (!c) throw new Error(`not a colour: ${hex}`);
    return c;
  };
  /** The closest two colours of a set, as someone with each kind of vision sees them. */
  const closest = (colours: string[], see: (c: Color) => Color) => {
    const seen = colours.map((c) => see(asColour(c)));
    let min = Infinity;
    for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) min = Math.min(min, distance(seen[i] as Color, seen[j] as Color));
    return min;
  };

  // OKLab distance: about 0.02 is just noticeable; these keep colours clearly apart.
  const sets = [
    { name: "status", vars: STATUS, typical: 0.1, cvd: 0.05 },
    { name: "devices", vars: DEVICES, typical: 0.08, cvd: 0.04 },
  ];
  for (const set of sets) {
    it(`keeps the ${set.name} colours apart, with and without colour blindness`, () => {
      const failures: string[] = [];
      for (const { name, vars } of ALL) {
        const colours = set.vars.map((v) => colour(vars, v));
        for (const [kind, see] of Object.entries(vision)) {
          const d = closest(colours, see);
          const min = kind === "typical" ? set.typical : set.cvd;
          if (d < min) failures.push(`${name} ${kind}: ${d.toFixed(3)}`);
        }
      }
      expect(failures).toEqual([]);
    });
  }

  it("keeps the code roles apart for typical vision", () => {
    for (const { name, vars } of ALL) {
      const roles = ["keyword", "string", "number", "title", "type"].map((r) => colour(vars, `code-${r}`));
      expect(closest(roles, (c) => c), name).toBeGreaterThan(0.04);
    }
  });
});
