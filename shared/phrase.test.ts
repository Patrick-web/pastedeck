import { describe, expect, it } from "vitest";
import { MAX_PHRASE_WORDS, normalizePhrase, phraseFromLink, phraseLink, phraseWords, splitWords } from "./phrase";

describe("splitWords", () => {
	it("splits on spaces, dashes and new lines, dropping empties", () => {
		expect(splitWords("GDG-KE  2027\nSPEAKER1-")).toEqual(["GDG", "KE", "2027", "SPEAKER1"]);
	});

	it("folds look-alike characters (full-width, ligatures) with NFKC", () => {
		expect(splitWords("ＧＤＧ ﬁle")).toEqual(["GDG", "file"]);
	});
});

describe("normalizePhrase", () => {
	it("lowercases and joins with dashes", () => {
		expect(normalizePhrase("GDG-KE-2027-SPEAKER1")).toBe("gdg-ke-2027-speaker1");
		expect(normalizePhrase("  maple river tiger cloud ")).toBe("maple-river-tiger-cloud");
	});

	it("treats the same words in any case, spacing or width as one name", () => {
		expect(normalizePhrase("Gdg ke 2027 speaker1")).toBe(normalizePhrase("ＧＤＧ-KE-2027-SPEAKER1"));
	});

	it("accepts any letters, digits and symbols, including accents, other scripts and emoji", () => {
		expect(normalizePhrase("café Nairobi 🚀")).toBe("café-nairobi-🚀");
		expect(normalizePhrase("Ελλάδα 東京")).toBe("ελλάδα-東京");
	});

	it("takes one to six words", () => {
		expect(normalizePhrase("solo")).toBe("solo");
		expect(normalizePhrase("a b c d e f")).toBe("a-b-c-d-e-f");
		expect(normalizePhrase("a b c d e f g")).toBeNull();
		expect(normalizePhrase("   ")).toBeNull();
		expect(MAX_PHRASE_WORDS).toBe(6);
	});

	it("limits a word to 24 characters and the name to 80", () => {
		expect(normalizePhrase("x".repeat(24))).not.toBeNull();
		expect(normalizePhrase("x".repeat(25))).toBeNull();
		expect(normalizePhrase(Array.from({ length: 4 }, () => "y".repeat(19)).join(" "))).not.toBeNull(); // 79 with dashes
		expect(normalizePhrase(Array.from({ length: 5 }, () => "y".repeat(20)).join(" "))).toBeNull();
	});

	it("counts emoji and accented letters as one character each", () => {
		expect(normalizePhrase("🚀".repeat(24))).not.toBeNull();
	});

	it("refuses control characters and the link's own punctuation", () => {
		expect(normalizePhrase("bad\u0000word")).toBeNull();
		expect(normalizePhrase("a#b")).toBeNull();
		expect(normalizePhrase("a/b")).toBeNull();
		expect(normalizePhrase("a?b")).toBeNull();
		expect(normalizePhrase("a%b")).toBeNull();
	});

	it("keeps today's four-word codes as they are", () => {
		expect(normalizePhrase("maple-river-tiger-cloud")).toBe("maple-river-tiger-cloud");
	});
});

describe("phraseWords", () => {
	it("gives the words of a normalized name", () => {
		expect(phraseWords("gdg-ke-2027-speaker1")).toEqual(["gdg", "ke", "2027", "speaker1"]);
	});
});

describe("links", () => {
	it("round-trips any name through a link's #fragment", () => {
		for (const name of ["maple-river-tiger-cloud", "gdg-ke-2027-speaker1", "café-東京-🚀"]) {
			const link = phraseLink("https://pastedeck.example", name);
			expect(phraseFromLink(new URL(link).hash)).toBe(name);
		}
	});

	it("reads links typed with spaces, capitals or encoding", () => {
		expect(phraseFromLink("#GDG-KE-2027-SPEAKER1")).toBe("gdg-ke-2027-speaker1");
		expect(phraseFromLink("#caf%C3%A9-nairobi")).toBe("café-nairobi");
		expect(phraseFromLink("#%E0%A4%A")).toBeNull();
		expect(phraseFromLink("")).toBeNull();
	});
});

describe("phraseId", () => {
	it("turns a name into a stable 16-byte id, different for rooms and events", async () => {
		const { phraseId } = await import("./phrase");
		const { isEventId } = await import("./eventIds");
		const room = await phraseId("room", "gdg-ke-2027-speaker1");
		expect(isEventId(room)).toBe(true);
		expect(await phraseId("room", "gdg-ke-2027-speaker1")).toBe(room);
		expect(await phraseId("event", "gdg-ke-2027-speaker1")).not.toBe(room);
		expect(await phraseId("room", "gdg-ke-2027-speaker2")).not.toBe(room);
	});
});
