import { describe, expect, it } from "vitest";
import { readIncomingPaste } from "../pastes/incoming";
import { MAX_SEND_BYTES } from "../pastes/limits";
import { TEXT_FIXTURES } from "./fixtures";

describe("TEXT_FIXTURES", () => {
	it("have unique ids", () => {
		const ids = TEXT_FIXTURES.map((fixture) => fixture.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it("explain why each one exists", () => {
		for (const fixture of TEXT_FIXTURES) expect(fixture.why.length, fixture.id).toBeGreaterThan(10);
	});

	it("are all accepted unchanged by readIncomingPaste, so the prototypes show what the app would", () => {
		for (const fixture of TEXT_FIXTURES) {
			const paste = readIncomingPaste(
				{ id: fixture.id, paste_type: fixture.paste_type, text_content: fixture.text },
				{ maxBytes: MAX_SEND_BYTES },
			);
			expect(paste?.text_content, fixture.id).toBe(fixture.text);
		}
	});

	it("cover every text-like kind the composer must handle", () => {
		const kinds = new Set(TEXT_FIXTURES.map((fixture) => fixture.kind));
		for (const kind of ["plain", "link", "code", "markdown", "international", "large", "hostile"]) {
			expect(kinds, kind).toContain(kind);
		}
	});
});
