import { describe, expect, it } from "vitest";
import { sendPaste } from "./send.js";

function fakeSocket(connected) {
	const sent = [];
	return { connected, sent, emit: (event, data) => sent.push([event, data]) };
}

const paste = { id: "p1", paste_type: "text", text_content: "hi", live_paste: true };

describe("sendPaste", () => {
	it("sends the paste when connected", () => {
		const socket = fakeSocket(true);

		expect(sendPaste(socket, paste)).toBe("sent");
		expect(socket.sent).toEqual([["new-paste", paste]]);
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
