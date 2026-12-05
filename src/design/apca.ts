/**
 * APCA (Accessible Perceptual Contrast Algorithm, APCA-W3 0.0.98G-4g): lightness contrast Lc of
 * text on a background. Unlike the WCAG 2 ratio it is polarity-aware, so it doesn't overrate light
 * text on dark pages. Positive: dark text on light; negative: light text on dark. Thresholds used
 * here (|Lc|): 75 body text, 60 other content text, 45 large text and lines, 30 non-text minimum.
 */
const TRC = 2.4;
const [R, G, B] = [0.2126729, 0.7151522, 0.072175];

function y(hex: string): number {
	const n = Number.parseInt(hex.slice(1, 7), 16);
	const lum = R * ((n >> 16) / 255) ** TRC + G * (((n >> 8) & 255) / 255) ** TRC + B * ((n & 255) / 255) ** TRC;
	return lum < 0.022 ? lum + (0.022 - lum) ** 1.414 : lum;
}

/** Lc of #RRGGBB `text` on #RRGGBB `bg`. */
export function apca(text: string, bg: string): number {
	const [t, b] = [y(text), y(bg)];
	if (Math.abs(b - t) < 0.0005) return 0;
	if (b > t) {
		const s = (b ** 0.56 - t ** 0.57) * 1.14;
		return s < 0.1 ? 0 : (s - 0.027) * 100;
	}
	const s = (b ** 0.65 - t ** 0.62) * 1.14;
	return s > -0.1 ? 0 : (s + 0.027) * 100;
}
