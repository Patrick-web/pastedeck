/**
 * Circuit board details on a paste card: the silkscreen reference line (1), the chip
 * marking per kind (4) and numbers as readouts (28).
 */
import { pad } from "../board/readout";
import type { TextLook } from "../textKind";
import { formatBytes } from "../../utils/index";

export type CardKind = TextLook | "code" | "image" | "file";

/** The kind as a chip marking. */
export const CHIP: Record<CardKind, string> = { text: "TXT", otp: "OTP", link: "URL", code: "CODE", markdown: "MD", image: "IMG", file: "FILE" };

const SILK: Record<CardKind, string> = { text: "Text", otp: "One-time code", link: "Link", code: "Code", markdown: "Formatted", image: "Image", file: "File" };

/** Numbers as fixed-width readouts: "05 min", "007%", "002 KB", "02.5 MB". Other text is left alone. */
export function readout(text: string): string {
	return text.replace(/\b(\d+)(\.\d+)?(\s?)(Bytes|KB|MB|GB|min)\b|\b(\d+)%/g, (m: string, int?: string, dec?: string, sp?: string, unit?: string, pct?: string) => {
		if (pct !== undefined) return `${pad(Number(pct), 3)}%`;
		if (int === undefined || unit === undefined) return m;
		const width = unit === "min" ? 2 : Math.max(1, 3 - (dec ? dec.length - 1 : 0));
		return `${pad(Number(int), width)}${dec ?? ""}${sp ?? ""}${unit}`;
	});
}

/** "P03 · Text · 002 KB": the paste's place in the room timeline (none for event posts: 0), kind and size. */
export function silkLine({ number, kind, bytes }: { number: number; kind: CardKind; bytes: number }): string {
	return [number > 0 ? `P${pad(number)}` : null, SILK[kind], readout(formatBytes(bytes))].filter(Boolean).join(" · ");
}
