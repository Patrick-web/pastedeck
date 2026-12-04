import { wordlist } from "@scure/bip39/wordlists/english.js";

/**
 * Room codes are four words from the BIP-39 English list (2048 common words),
 * joined by dashes: "maple-river-tiger-cloud". That is 44 bits of randomness,
 * and rooms only exist while someone is in them.
 */
export const ROOM_CODE_WORDS = 4;

const WORDS: ReadonlySet<string> = new Set(wordlist);

/** A new random room code. Uses crypto.getRandomValues, so it is safe to share. */
export function newRoomCode(): string {
	const picks = crypto.getRandomValues(new Uint16Array(ROOM_CODE_WORDS));
	// 2048 divides 65536 evenly, so taking the low 11 bits has no bias.
	return Array.from(picks, (n) => wordlist[n % wordlist.length]).join("-");
}

/**
 * Turn what someone typed into a room code: lowercase, any spaces or
 * punctuation between words become dashes. Returns null if it isn't four
 * words from the list.
 */
export function normalizeRoomCode(input: string): string | null {
	const words = input.toLowerCase().split(/[^a-z]+/).filter(Boolean);
	const code = words.join("-");
	return isRoomCode(code) ? code : null;
}

/** True only for a code in its exact normalized form. */
export function isRoomCode(code: string): boolean {
	const words = code.split("-");
	return words.length === ROOM_CODE_WORDS && words.every((word) => WORDS.has(word));
}
