/**
 * Names for rooms and events: one to six words that people choose, like
 * "GDG KE 2027 SPEAKER1", or random ones from the word list (roomCode.ts).
 *
 * A name is case-insensitive and folded with NFKC, so "GDG", "gdg" and full-width
 * "ＧＤＧ" are the same room. Words are separated by spaces or dashes, so neither can be
 * inside a word; anything else can (accents, other scripts, emoji), except control
 * characters and the link's own punctuation (# / ? %). Names are not secret: anyone who
 * knows one can join (decided 2026-12-04; Paste Deck isn't for sensitive information).
 *
 * The normalized form is lowercase words joined by dashes ("gdg-ke-2027-speaker1"). It
 * is what a link carries in its #fragment. The server never sees it: it gets `phraseId`,
 * a hash, instead.
 */
import { toBase64Url } from "./eventIds";

export const MAX_PHRASE_WORDS = 6;
export const MAX_WORD_CHARS = 24;
export const MAX_PHRASE_CHARS = 80;

const SEPARATORS = /[\s\-‐‑‒–—―]+/u;
const FORBIDDEN = /[\p{Cc}\p{Cf}#/?%\\]/u;

/** The words someone typed or pasted, as they wrote them (folded with NFKC). */
export function splitWords(input: string): string[] {
	return input.normalize("NFKC").split(SEPARATORS).filter(Boolean);
}

/** Characters as people count them: an emoji or an accented letter is one. */
function length(text: string): number {
	return Array.from(text).length;
}

/** True if this single word may be part of a name. */
export function isPhraseWord(word: string): boolean {
	return word.length > 0 && length(word) <= MAX_WORD_CHARS && !FORBIDDEN.test(word) && !SEPARATORS.test(word);
}

/** The normalized name, or null if it isn't one to six allowed words within the limits. */
export function normalizePhrase(input: string): string | null {
	const words = splitWords(input).map((word) => word.toLocaleLowerCase("und"));
	if (words.length < 1 || words.length > MAX_PHRASE_WORDS || !words.every(isPhraseWord)) return null;
	const name = words.join("-");
	return length(name) <= MAX_PHRASE_CHARS ? name : null;
}

/** The words of a normalized name. */
export function phraseWords(name: string): string[] {
	return name.split("-");
}

/** A link to a room by name. Non-ASCII words are percent-encoded so the link survives being shared. */
export function phraseLink(origin: string, name: string): string {
	return `${origin}/#${encodeURIComponent(name)}`;
}

/** The normalized name in a link's #fragment, or null. */
export function phraseFromLink(hash: string): string | null {
	let text: string;
	try {
		text = decodeURIComponent(hash.replace(/^#/, ""));
	} catch {
		return null;
	}
	return normalizePhrase(text);
}

/**
 * What the server knows a named room or event by: the first 16 bytes of
 * SHA-256("pastedeck <kind> v1\0" + name), as base64url (the same shape as a random
 * event id). Rooms and events of the same name get different ids.
 */
export async function phraseId(kind: "room" | "event", name: string): Promise<string> {
	const data = new TextEncoder().encode(`pastedeck ${kind} v1\0${name}`);
	const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
	return toBase64Url(digest.slice(0, 16));
}
