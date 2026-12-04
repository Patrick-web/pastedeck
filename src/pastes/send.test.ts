import { describe, expect, it } from "vitest";
import { sendFiles, sendPaste } from "./send";
import type { TextPaste } from "./types";
import { fakeChannel } from "../test/fakes";

const paste: TextPaste = { id: "p1", paste_type: "text", text_content: "hi", live_paste: true };
const file = (name: string) => new File(["x"], name, { type: "application/pdf" });

describe("sendPaste", () => {
	it("sends the paste when connected", () => {
		const channel = fakeChannel();

		expect(sendPaste(channel, paste)).toBe("sent");
		expect(channel.sent).toEqual([paste]);
	});

	it("reports not-connected instead of quietly queueing the paste", () => {
		const channel = fakeChannel({ connected: false });

		expect(sendPaste(channel, paste)).toBe("not-connected");
		expect(channel.sent).toEqual([]);
	});

	it("reports not-connected when there is no room yet", () => {
		expect(sendPaste(undefined, paste)).toBe("not-connected");
	});

	it("passes on why the room refused it", () => {
		expect(sendPaste(fakeChannel({ refuse: "too-big" }), paste)).toBe("too-big");
	});
});

describe("sendFiles", () => {
	it("sends each file in order", async () => {
		const channel = fakeChannel();
		const counts: number[] = [];

		expect(await sendFiles(channel, "file", [file("a.pdf"), file("b.pdf")], (n) => counts.push(n))).toBe("sent");
		expect(channel.sent.map((p) => (p.paste_type === "file" ? p.file_name : ""))).toEqual(["a.pdf", "b.pdf"]);
		expect(counts).toEqual([1, 2]);
	});

	it("stops at the first file the room refuses", async () => {
		const channel = fakeChannel({ refuse: "files-unavailable" });

		expect(await sendFiles(channel, "file", [file("a.pdf"), file("b.pdf")])).toBe("files-unavailable");
	});

	it("reports empty and not-connected", async () => {
		expect(await sendFiles(fakeChannel(), "file", [])).toBe("empty");
		expect(await sendFiles(fakeChannel({ connected: false }), "file", [file("a.pdf")])).toBe("not-connected");
	});
});
