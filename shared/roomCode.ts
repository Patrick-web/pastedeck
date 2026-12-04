import { wordlist } from "@scure/bip39/wordlists/english.js";

/**
 * Room codes are four words joined by dashes: "maple-river-tiger-cloud".
 * The words are the BIP-39 English list (2048 common words) minus the
 * unpleasant ones below, which leaves about 1970: roughly 43.7 bits for a
 * code. Rooms only exist while someone is in them.
 */
export const ROOM_CODE_WORDS = 4;

/** Words about violence, crime, illness, insults or sadness. Nobody wants "warfare-cigar-nasty-swear". */
const UNPLEASANT = new Set(
	(
		"abuse addict alcohol angry anger arrest assault attack awful bitter blame bleak blood bomb broken " +
		"bullet burden casino cigar crime cruel cry damage danger destroy disease divorce dumb enemy evil exile " +
		"fatal fever flee fury gun guilt hazard horror hurt illegal injury insane knife lazy lonely misery nasty " +
		"nuclear orphan panic penalty pistol poverty prison punch rifle rude sad scare shock shoot sick skull " +
		"swear sword tragic trash ugly virus warfare weapon wreck"
	).split(" "),
);

const WORDS: readonly string[] = wordlist.filter((word) => !UNPLEASANT.has(word));
const WORD_SET: ReadonlySet<string> = new Set(WORDS);

/** A new random room code. Uses crypto.getRandomValues, so it is safe to share. */
export function newRoomCode(): string {
	return Array.from({ length: ROOM_CODE_WORDS }, () => WORDS[randomIndex(WORDS.length)]).join("-");
}

/**
 * A uniform random integer in [0, n). Numbers past the last whole multiple
 * of n are drawn again, so every word is equally likely.
 */
function randomIndex(n: number): number {
	const limit = Math.floor(0x1_0000_0000 / n) * n;
	const draw = new Uint32Array(1);
	for (;;) {
		crypto.getRandomValues(draw);
		const value = draw[0] ?? 0;
		if (value < limit) return value % n;
	}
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
	return words.length === ROOM_CODE_WORDS && words.every((word) => WORD_SET.has(word));
}
