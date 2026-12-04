import { linkUrl } from "../utils/index";

/** How a text paste is shown: plain, a one-time code, a link, or formatted text. */
export type TextLook = "text" | "otp" | "link" | "markdown";

/** How to show a text paste. Links count only if `linkUrl` accepts them (http(s) only). */
export function textLook(text: string): TextLook {
	const t = text.trim();
	if (/^\d{4,8}$/.test(t.replace(/\s/g, ""))) return "otp";
	if (!/\s/.test(t) && linkUrl(t)) return "link";
	if (/^(#{1,3} |[-*] |\d+\. |> )/m.test(t) && /(\*\*|^#{1,3} |^[-*] )/m.test(t)) return "markdown";
	return "text";
}

/** Whether pasted text is most likely code, so the composer can send it as code. */
export function looksLikeCode(text: string): boolean {
	const t = text.trim();
	if (/^(---|\+\+\+|@@)/m.test(t)) return true;
	const marks = (t.match(/[;{}=<>]|=>|\bconst\b|\bdef\b|\bfunction\b|\breturn\b|^\s{2,}\S/gm) ?? []).length;
	return marks >= 4;
}
