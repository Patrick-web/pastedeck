import { describe, expect, it } from "vitest";
import { sendPaste } from "./send";
import type { TextPaste } from "./types";
import { fakeSocket } from "../test/fakes";

const paste: TextPaste = { id: "p1", paste_type: "text", text_content: "hi", live_paste: true };

describe("sendPaste", () => {
	it("sends the paste when connected", () => {
		const socket = fakeSocket(true);

		expect(sendPaste(socket, paste)).toBe("sent");
		expect(socket.sent).toEqual([paste]);
	});

	it("reports not-connected instead of quietly queueing the paste", () => {
		const socket = fakeSocket(false);

		expect(sendPaste(socket, paste)).toBe("not-connected");
		expect(socket.sent).toEqual([]);
	});

	it("reports not-connected when there is no socket yet", () => {
		expect(sendPaste(undefined, paste)).toBe("not-connected");
	});
});
