/**
 * Design tokens for every skin (docs/design/guidelines/12-tokens.md).
 *
 * Three tiers: primitives (raw values in this file), semantic roles (the
 * `SkinTokens` shape every component uses) and skins (the values each skin
 * gives those roles). Components only ever read semantic roles, as CSS
 * custom properties from `cssVariables()`.
 *
 * Sizes are CSS px. Numbers come from docs/design/research/02-platform-reference.md.
 */

export const SKINS = ["ios", "android", "mac", "windows", "signature"] as const;
export type SkinName = (typeof SKINS)[number];
export const SCHEMES = ["light", "dark"] as const;
export type Scheme = (typeof SCHEMES)[number];

export interface ColorSet {
	/** The window or page background. */
	bg: string;
	/** Default surface for content (timeline cards, composer). */
	surface: string;
	/** Surfaces above `surface` (menus, sheets, popovers). */
	surfaceRaised: string;
	/** Inset areas (fields, code blocks, the pairing well). */
	surfaceSunken: string;
	text: string;
	/** Secondary text (timestamps, sizes, hints). Still meets 4.5:1. */
	textSecondary: string;
	/** Filled primary buttons and selected states. */
	accent: string;
	onAccent: string;
	/** Links and accent-coloured text. */
	accentText: string;
	border: string;
	focus: string;
	success: string;
	/** Icons and fills only; warning text uses `text` next to a warning icon. */
	warning: string;
	danger: string;
	onDanger: string;
	/** Behind sheets and dialogs. */
	scrim: string;
}

export interface TypeStyle {
	size: number;
	line: number;
	weight: number;
	/** Letter spacing in px. */
	tracking?: number;
}

export const TYPE_ROLES = ["largeTitle", "title", "headline", "body", "callout", "subhead", "footnote", "caption", "code"] as const;
export type TypeRole = (typeof TYPE_ROLES)[number];

/** A spring for mass 1: stiffness k and damping c, as in the Web Animations spring helpers. */
export interface Spring {
	stiffness: number;
	damping: number;
}

export interface Motion {
	/** Durations in ms for small (state change), medium (enter/exit) and large (screen-sized) motion. */
	short: number;
	medium: number;
	long: number;
	/** For things that move within the screen. */
	easeStandard: string;
	/** For things that enter. */
	easeEnter: string;
	/** For things that leave. */
	easeExit: string;
	/** For gesture-driven and interruptible motion (sheets, cards in flight). */
	spring: Spring;
}

export interface SkinTokens {
	skin: SkinName;
	scheme: Scheme;
	colors: ColorSet;
	font: { ui: string; display: string; mono: string };
	type: Record<TypeRole, TypeStyle>;
	/** Base grid unit. */
	space: number;
	radius: { control: number; field: number; card: number; sheet: number };
	size: {
		/** Minimum hit target. */
		target: number;
		/** Standard button and field height. */
		control: number;
		/** Top bar height. */
		bar: number;
		/** Screen margin. */
		margin: number;
	};
	motion: Motion;
}

export interface SkinOptions {
	scheme?: Scheme;
	/** Hue for the Signature skin, in degrees. Default 0 (today's pink). */
	hue?: number;
	/** `prefers-contrast: more`. */
	contrastMore?: boolean;
	/** `pointer: coarse` makes desktop skins use touch sizes. */
	pointer?: "fine" | "coarse";
}

// ---------------------------------------------------------------------------
// Colour maths

function linear(channel: number): number {
	const c = channel / 255;
	return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
	const n = Number.parseInt(hex.slice(1, 7), 16);
	return 0.2126 * linear(n >> 16) + 0.7152 * linear((n >> 8) & 255) + 0.0722 * linear(n & 255);
}

/** WCAG 2 contrast ratio between two #RRGGBB colours. */
export function contrast(a: string, b: string): number {
	const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
	return (light + 0.05) / (dark + 0.05);
}

function oklchToLinearRgb(l: number, c: number, h: number): [number, number, number] {
	const a = c * Math.cos((h * Math.PI) / 180);
	const b = c * Math.sin((h * Math.PI) / 180);
	const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
		-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
		-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
	];
}

const inGamut = (rgb: number[]) => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4);

function encode(v: number): string {
	const clamped = Math.min(1, Math.max(0, v));
	const srgb = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
	return Math.round(srgb * 255)
		.toString(16)
		.padStart(2, "0")
		.toUpperCase();
}

/**
 * OKLCH to #RRGGBB. Out-of-gamut colours keep their lightness and hue and lose
 * chroma until they fit, which is how CSS Color 4 maps them.
 */
export function oklch(l: number, c: number, h: number): string {
	let rgb = oklchToLinearRgb(l, c, h);
	if (!inGamut(rgb)) {
		let low = 0;
		let high = c;
		for (let i = 0; i < 24; i++) {
			const mid = (low + high) / 2;
			if (inGamut(oklchToLinearRgb(l, mid, h))) low = mid;
			else high = mid;
		}
		rgb = oklchToLinearRgb(l, low, h);
	}
	return `#${rgb.map(encode).join("")}`;
}

/** Darken (or lighten, on dark backgrounds) `fg` in OKLCH until it reaches `ratio` against `bg`. */
function ensureContrast(fg: string, bg: string, ratio: number, l: number, c: number, h: number): string {
	let color = fg;
	const step = luminance(bg) > 0.18 ? -0.01 : 0.01;
	let lightness = l;
	while (contrast(color, bg) < ratio && lightness > 0 && lightness < 1) {
		lightness += step;
		color = oklch(lightness, c, h);
	}
	return color;
}

// ---------------------------------------------------------------------------
// Skin colours

type Palette = Record<Scheme, ColorSet> & { more: Record<Scheme, Partial<ColorSet>> };

const IOS: Palette = {
	light: {
		bg: "#F2F2F7",
		surface: "#FFFFFF",
		surfaceRaised: "#FFFFFF",
		surfaceSunken: "#E5E5EA",
		text: "#000000",
		textSecondary: "#5E5E63",
		// Apple's increased-contrast blue: the default #0088FF gives white labels only 3.5:1.
		accent: "#1E6EF4",
		onAccent: "#FFFFFF",
		accentText: "#0060C7",
		border: "#C6C6C8",
		focus: "#0088FF",
		success: "#1F7A35",
		warning: "#C45500",
		danger: "#D70015",
		onDanger: "#FFFFFF",
		scrim: "rgba(0, 0, 0, 0.4)",
	},
	dark: {
		bg: "#000000",
		surface: "#1C1C1E",
		surfaceRaised: "#2C2C2E",
		surfaceSunken: "#111113",
		text: "#FFFFFF",
		textSecondary: "#AEAEB2",
		accent: "#1E6EF4",
		onAccent: "#FFFFFF",
		accentText: "#409CFF",
		border: "#38383A",
		focus: "#0091FF",
		success: "#30D158",
		warning: "#FF9F0A",
		danger: "#FF6961",
		onDanger: "#000000",
		scrim: "rgba(0, 0, 0, 0.6)",
	},
	more: {
		light: { textSecondary: "#3A3A3C", border: "#8E8E93", accentText: "#0040DD", focus: "#0040DD" },
		dark: { textSecondary: "#D1D1D6", border: "#8E8E93", accentText: "#5CB8FF", focus: "#5CB8FF" },
	},
};

// Material 3 baseline scheme. A web page can't read Material You colours (PR §5).
const ANDROID: Palette = {
	light: {
		bg: "#FEF7FF",
		surface: "#F3EDF7",
		surfaceRaised: "#F7F2FA",
		surfaceSunken: "#E6E0E9",
		text: "#1D1B20",
		textSecondary: "#49454F",
		accent: "#6750A4",
		onAccent: "#FFFFFF",
		accentText: "#6750A4",
		border: "#CAC4D0",
		focus: "#625B71",
		success: "#386A20",
		warning: "#8B5000",
		danger: "#B3261E",
		onDanger: "#FFFFFF",
		scrim: "rgba(0, 0, 0, 0.32)",
	},
	dark: {
		bg: "#141218",
		surface: "#211F26",
		surfaceRaised: "#2B2930",
		surfaceSunken: "#0F0D13",
		text: "#E6E0E9",
		textSecondary: "#CAC4D0",
		accent: "#D0BCFF",
		onAccent: "#381E72",
		accentText: "#D0BCFF",
		border: "#49454F",
		focus: "#CCC2DC",
		success: "#9CD67D",
		warning: "#FFB95C",
		danger: "#F2B8B5",
		onDanger: "#601410",
		scrim: "rgba(0, 0, 0, 0.5)",
	},
	more: {
		light: { textSecondary: "#2E2B33", border: "#79747E" },
		dark: { textSecondary: "#E6E0E9", border: "#938F99" },
	},
};

const MAC: Palette = {
	light: {
		bg: "#ECECEC",
		surface: "#FFFFFF",
		surfaceRaised: "#FFFFFF",
		surfaceSunken: "#E3E3E3",
		text: "#1D1D1F",
		textSecondary: "#5E5E63",
		accent: "#1E6EF4",
		onAccent: "#FFFFFF",
		accentText: "#0060C7",
		border: "#D1D1D1",
		// #0088FF is only 2.98:1 on the light window background.
		focus: "#0071E3",
		success: "#1F7A35",
		warning: "#C45500",
		danger: "#D70015",
		onDanger: "#FFFFFF",
		scrim: "rgba(0, 0, 0, 0.25)",
	},
	dark: {
		bg: "#1E1E1E",
		surface: "#2A2A2A",
		surfaceRaised: "#323232",
		surfaceSunken: "#161616",
		text: "#EDEDED",
		textSecondary: "#A1A1A6",
		accent: "#1E6EF4",
		onAccent: "#FFFFFF",
		accentText: "#409CFF",
		border: "#3D3D3D",
		focus: "#1A8CFF",
		success: "#30D158",
		warning: "#FF9F0A",
		danger: "#FF6961",
		onDanger: "#000000",
		scrim: "rgba(0, 0, 0, 0.45)",
	},
	more: {
		light: { textSecondary: "#3A3A3C", border: "#8E8E93", accentText: "#0040DD" },
		dark: { textSecondary: "#D1D1D6", border: "#8E8E93", accentText: "#5CB8FF" },
	},
};

const WINDOWS: Palette = {
	light: {
		bg: "#F3F3F3",
		surface: "#FBFBFB",
		surfaceRaised: "#FFFFFF",
		surfaceSunken: "#EBEBEB",
		text: "#1A1A1A",
		textSecondary: "#5D5D5D",
		accent: "#005FB8",
		onAccent: "#FFFFFF",
		accentText: "#005FB8",
		border: "#E0E0E0",
		focus: "#1A1A1A",
		success: "#0F7B0F",
		warning: "#9D5D00",
		danger: "#C42B1C",
		onDanger: "#FFFFFF",
		scrim: "rgba(0, 0, 0, 0.3)",
	},
	dark: {
		bg: "#202020",
		surface: "#2B2B2B",
		surfaceRaised: "#323232",
		surfaceSunken: "#1C1C1C",
		text: "#FFFFFF",
		textSecondary: "#C5C5C5",
		accent: "#60CDFF",
		onAccent: "#000000",
		accentText: "#99EBFF",
		border: "#3A3A3A",
		focus: "#FFFFFF",
		success: "#6CCB5F",
		warning: "#FCE100",
		danger: "#FF99A4",
		onDanger: "#000000",
		scrim: "rgba(0, 0, 0, 0.5)",
	},
	more: {
		light: { textSecondary: "#3B3B3B", border: "#8A8A8A" },
		dark: { textSecondary: "#E0E0E0", border: "#8A8A8A" },
	},
};

/** Signature colours are generated from the user's hue, so they meet AA at every hue. */
function signatureColors(hue: number, scheme: Scheme, more: boolean): ColorSet {
	const h = ((hue % 360) + 360) % 360;
	if (scheme === "light") {
		const bg = oklch(0.95, 0.025, h);
		const surface = oklch(0.985, 0.012, h);
		const sunken = oklch(0.915, 0.03, h);
		const accent = ensureContrast(oklch(0.55, 0.17, h), "#FFFFFF", 4.6, 0.55, 0.17, h);
		const accentText = ensureContrast(oklch(0.5, 0.16, h), sunken, 4.6, 0.5, 0.16, h);
		return {
			bg,
			surface,
			surfaceRaised: "#FFFFFF",
			surfaceSunken: sunken,
			text: oklch(0.2, 0.02, h),
			textSecondary: ensureContrast(oklch(more ? 0.36 : 0.44, 0.03, h), sunken, 4.6, more ? 0.36 : 0.44, 0.03, h),
			accent,
			onAccent: "#FFFFFF",
			accentText: more ? ensureContrast(accentText, sunken, 7, 0.4, 0.14, h) : accentText,
			border: oklch(more ? 0.6 : 0.85, 0.03, h),
			focus: accent,
			success: oklch(0.48, 0.12, 150),
			warning: oklch(0.62, 0.15, 65),
			danger: oklch(0.5, 0.19, 27),
			onDanger: "#FFFFFF",
			scrim: "rgba(0, 0, 0, 0.35)",
		};
	}
	const bg = oklch(0.17, 0.02, h);
	const raised = oklch(0.26, 0.03, h);
	const accent = oklch(0.74, 0.14, h);
	return {
		bg,
		surface: oklch(0.21, 0.025, h),
		surfaceRaised: raised,
		surfaceSunken: oklch(0.13, 0.015, h),
		text: oklch(0.96, 0.01, h),
		textSecondary: ensureContrast(oklch(more ? 0.85 : 0.76, 0.03, h), raised, 4.6, more ? 0.85 : 0.76, 0.03, h),
		accent,
		onAccent: oklch(0.18, 0.03, h),
		accentText: ensureContrast(oklch(more ? 0.88 : 0.8, 0.12, h), raised, 4.6, more ? 0.88 : 0.8, 0.12, h),
		border: oklch(more ? 0.55 : 0.32, 0.03, h),
		focus: accent,
		success: oklch(0.8, 0.14, 150),
		warning: oklch(0.82, 0.14, 75),
		danger: oklch(0.76, 0.14, 25),
		onDanger: oklch(0.2, 0.05, 25),
		scrim: "rgba(0, 0, 0, 0.55)",
	};
}

// ---------------------------------------------------------------------------
// Type, shape, size, motion

const t = (size: number, line: number, weight = 400, tracking?: number): TypeStyle =>
	tracking === undefined ? { size, line, weight } : { size, line, weight, tracking };

const APPLE_UI = `-apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
const APPLE_MONO = `ui-monospace, "SF Mono", Menlo, monospace`;

/** Springs from SwiftUI's duration/bounce form: k = (2π/d)², c = (1 − bounce)·4π/d. */
function appleSpring(duration: number, bounce: number): Spring {
	return { stiffness: Math.round((2 * Math.PI / duration) ** 2), damping: Math.round(((1 - bounce) * 4 * Math.PI) / duration * 10) / 10 };
}

/** Springs from Material's damping ratio and stiffness: c = 2ζ√k. */
function materialSpring(ratio: number, stiffness: number): Spring {
	return { stiffness, damping: Math.round(2 * ratio * Math.sqrt(stiffness) * 10) / 10 };
}

type Static = Omit<SkinTokens, "skin" | "scheme" | "colors">;

const STATIC: Record<SkinName, Static> = {
	ios: {
		font: { ui: APPLE_UI, display: APPLE_UI, mono: APPLE_MONO },
		type: {
			largeTitle: t(34, 41, 700),
			title: t(22, 28, 600),
			headline: t(17, 22, 600),
			body: t(17, 22),
			callout: t(16, 21),
			subhead: t(15, 20),
			footnote: t(13, 18),
			caption: t(12, 16),
			// 16 px, not 15: Safari zooms into fields with text under 16 px on focus.
			code: t(16, 21),
		},
		space: 4,
		radius: { control: 12, field: 10, card: 18, sheet: 28 },
		size: { target: 44, control: 44, bar: 44, margin: 16 },
		motion: {
			short: 200,
			medium: 350,
			long: 500,
			easeStandard: "cubic-bezier(0.25, 0.1, 0.25, 1)",
			easeEnter: "cubic-bezier(0, 0, 0.2, 1)",
			easeExit: "cubic-bezier(0.4, 0, 1, 1)",
			spring: appleSpring(0.5, 0.15),
		},
	},
	android: {
		font: { ui: `Roboto, "Google Sans Flex", system-ui, sans-serif`, display: `Roboto, system-ui, sans-serif`, mono: `"Roboto Mono", "Droid Sans Mono", monospace` },
		type: {
			largeTitle: t(28, 36),
			title: t(22, 28),
			headline: t(16, 24, 500, 0.15),
			body: t(16, 24, 400, 0.5),
			callout: t(14, 20, 400, 0.25),
			subhead: t(14, 20, 500, 0.1),
			footnote: t(12, 16, 400, 0.4),
			caption: t(11, 16, 500, 0.5),
			code: t(14, 20),
		},
		space: 4,
		radius: { control: 20, field: 4, card: 16, sheet: 28 },
		size: { target: 48, control: 40, bar: 64, margin: 16 },
		motion: {
			short: 150,
			medium: 300,
			long: 500,
			easeStandard: "cubic-bezier(0.2, 0, 0, 1)",
			easeEnter: "cubic-bezier(0.05, 0.7, 0.1, 1)",
			easeExit: "cubic-bezier(0.3, 0, 0.8, 0.15)",
			spring: materialSpring(0.8, 380),
		},
	},
	mac: {
		font: { ui: APPLE_UI, display: APPLE_UI, mono: APPLE_MONO },
		type: {
			largeTitle: t(26, 32, 700),
			title: t(17, 22, 600),
			headline: t(13, 16, 700),
			body: t(13, 16),
			callout: t(12, 15),
			subhead: t(11, 14, 500),
			footnote: t(10, 13),
			caption: t(10, 13, 500),
			code: t(12, 16),
		},
		space: 4,
		radius: { control: 6, field: 6, card: 10, sheet: 12 },
		size: { target: 28, control: 28, bar: 52, margin: 20 },
		motion: {
			short: 150,
			medium: 250,
			long: 350,
			easeStandard: "cubic-bezier(0.25, 0.1, 0.25, 1)",
			easeEnter: "cubic-bezier(0, 0, 0.2, 1)",
			easeExit: "cubic-bezier(0.4, 0, 1, 1)",
			spring: appleSpring(0.5, 0),
		},
	},
	windows: {
		font: {
			ui: `"Segoe UI Variable Text", "Segoe UI Variable", "Segoe UI", system-ui, sans-serif`,
			display: `"Segoe UI Variable Display", "Segoe UI Variable", "Segoe UI", system-ui, sans-serif`,
			mono: `"Cascadia Mono", Consolas, monospace`,
		},
		type: {
			largeTitle: t(28, 36, 600),
			title: t(20, 28, 600),
			headline: t(14, 20, 600),
			body: t(14, 20),
			callout: t(14, 20),
			subhead: t(12, 16, 600),
			footnote: t(12, 16),
			caption: t(12, 16),
			code: t(13, 20),
		},
		space: 4,
		radius: { control: 4, field: 4, card: 8, sheet: 8 },
		size: { target: 32, control: 32, bar: 32, margin: 16 },
		motion: {
			short: 83,
			medium: 167,
			long: 250,
			easeStandard: "cubic-bezier(0, 0, 0, 1)",
			easeEnter: "cubic-bezier(0, 0, 0, 1)",
			easeExit: "cubic-bezier(1, 0, 1, 1)",
			spring: { stiffness: 400, damping: 40 },
		},
	},
	signature: {
		font: {
			ui: `system-ui, -apple-system, "Segoe UI Variable Text", Roboto, sans-serif`,
			// Bundled, never fetched (proposal: Bricolage Grotesque, OFL; see 12-tokens §4).
			display: `"Paste Deck Display", system-ui, sans-serif`,
			mono: `ui-monospace, "SF Mono", "Cascadia Mono", "Roboto Mono", monospace`,
		},
		type: {
			largeTitle: t(36, 40, 750, -0.5),
			title: t(24, 30, 650, -0.2),
			headline: t(17, 22, 600),
			body: t(16, 24),
			callout: t(15, 22),
			subhead: t(14, 20, 600),
			footnote: t(13, 18),
			caption: t(12, 16, 500),
			code: t(14, 21),
		},
		space: 4,
		radius: { control: 14, field: 12, card: 22, sheet: 32 },
		size: { target: 44, control: 48, bar: 56, margin: 16 },
		motion: {
			short: 180,
			medium: 320,
			long: 520,
			easeStandard: "cubic-bezier(0.2, 0, 0, 1)",
			easeEnter: "cubic-bezier(0.05, 0.7, 0.1, 1)",
			easeExit: "cubic-bezier(0.3, 0, 0.8, 0.15)",
			spring: materialSpring(0.7, 300),
		},
	},
};

const PALETTES: Record<Exclude<SkinName, "signature">, Palette> = { ios: IOS, android: ANDROID, mac: MAC, windows: WINDOWS };

/** Touch sizes for desktop skins under a coarse pointer (density follows the pointer, not the skin). */
const COARSE_SIZE = { target: 44, control: 44 };

export function skinTokens(skin: SkinName, options: SkinOptions = {}): SkinTokens {
	const { scheme = "light", hue = 0, contrastMore = false, pointer = "fine" } = options;
	const base = STATIC[skin];
	const colors =
		skin === "signature"
			? signatureColors(hue, scheme, contrastMore)
			: { ...PALETTES[skin][scheme], ...(contrastMore ? PALETTES[skin].more[scheme] : {}) };
	const desktop = skin === "mac" || skin === "windows";
	const size = desktop && pointer === "coarse" ? { ...base.size, ...COARSE_SIZE } : base.size;
	return { ...base, size, skin, scheme, colors };
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Flatten tokens into `--pd-*` custom properties, e.g. `--pd-color-bg`, `--pd-type-body-size`. */
export function cssVariables(tokens: SkinTokens): Record<string, string> {
	const vars: Record<string, string> = {};
	for (const [name, value] of Object.entries(tokens.colors)) vars[`--pd-color-${kebab(name)}`] = value;
	for (const [name, value] of Object.entries(tokens.font)) vars[`--pd-font-${name}`] = value;
	for (const role of TYPE_ROLES) {
		const style = tokens.type[role];
		const prefix = `--pd-type-${kebab(role)}`;
		vars[`${prefix}-size`] = `${style.size}px`;
		vars[`${prefix}-line`] = `${style.line}px`;
		vars[`${prefix}-weight`] = String(style.weight);
		vars[`${prefix}-tracking`] = `${style.tracking ?? 0}px`;
	}
	vars["--pd-space"] = `${tokens.space}px`;
	for (const [name, value] of Object.entries(tokens.radius)) vars[`--pd-radius-${name}`] = `${value}px`;
	for (const [name, value] of Object.entries(tokens.size)) vars[`--pd-size-${name}`] = `${value}px`;
	const { spring, ...timing } = tokens.motion;
	for (const [name, value] of Object.entries(timing)) {
		vars[`--pd-motion-${kebab(name)}`] = typeof value === "number" ? `${value}ms` : value;
	}
	vars["--pd-motion-spring-stiffness"] = String(spring.stiffness);
	vars["--pd-motion-spring-damping"] = String(spring.damping);
	return vars;
}
