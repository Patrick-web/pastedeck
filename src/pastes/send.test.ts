import { describe, expect, it } from "vitest";
import { sendFiles, sendPaste, type FilesProgress } from "./send";
import type { TextPaste } from "./types";
import { fakeChannel } from "../test/fakes";

const paste: TextPaste = { id: "p1", paste_type: "text", text_content: "hi", live_paste: true };
const file = (name: string, size = 1) => new File([new Uint8Array(size)], name, { type: "application/pdf" });

describe("sendPaste", () => {
	it("sends the paste when connected", async () => {
		const channel = fakeChannel();

		expect(await sendPaste(channel, paste)).toBe("sent");
		expect(channel.sent).toEqual([paste]);
	});

	it("reports not-connected instead of quietly queueing the paste", async () => {
		const channel = fakeChannel({ connected: false });

		expect(await sendPaste(channel, paste)).toBe("not-connected");
		expect(channel.sent).toEqual([]);
	});

	it("reports not-connected when there is no room yet", async () => {
		expect(await sendPaste(undefined, paste)).toBe("not-connected");
	});

	it("passes on why it couldn't be sent", async () => {
		expect(await sendPaste(fakeChannel({ refuse: "no-peers" }), paste)).toBe("no-peers");
	});
});

describe("sendFiles", () => {
	it("sends each file in order", async () => {
		const channel = fakeChannel();

		expect(await sendFiles(channel, "file", [file("a.pdf"), file("b.pdf")])).toBe("sent");
		expect(channel.sent.map((p) => (p.paste_type === "file" ? p.file_name : ""))).toEqual(["a.pdf", "b.pdf"]);
	});

	it("reports progress in bytes across all the files", async () => {
		const channel = fakeChannel();
		const progress: FilesProgress[] = [];

		await sendFiles(channel, "file", [file("a.pdf", 30), file("b.pdf", 10)], (p) => progress.push({ ...p }));

		expect(progress.at(-1)).toEqual({ filesSent: 2, files: 2, bytesSent: 40, bytes: 40 });
		expect(progress.map((p) => [p.filesSent, p.bytesSent])).toEqual([[0, 0], [0, 30], [1, 30], [1, 40], [2, 40]]);
	});

	it("stops at the first file that can't be sent", async () => {
		const channel = fakeChannel({ refuse: "failed" });

		expect(await sendFiles(channel, "file", [file("a.pdf"), file("b.pdf")])).toBe("failed");
	});

	it("reports empty and not-connected", async () => {
		expect(await sendFiles(fakeChannel(), "file", [])).toBe("empty");
		expect(await sendFiles(fakeChannel({ connected: false }), "file", [file("a.pdf")])).toBe("not-connected");
	});
});
