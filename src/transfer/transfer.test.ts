import { describe, expect, it } from "vitest";
import type { FilePaste, Paste, TextPaste } from "../pastes/types";
import { CHUNK_BYTES, encodeChunk } from "./protocol";
import { createReceiver, type Progress } from "./receive";
import { sendOverChannel } from "./send";
import { fakeDataChannelPair } from "../test/dataChannel";

const MAX = 10 * 1024 * 1024;
const ID = "6f1c2a9e-1b2c-4d3e-8f90-a1b2c3d4e5f6";

function filePaste(size: number, kind: "file" | "image" = "file"): FilePaste {
	const bytes = new Uint8Array(size).map((_, i) => i % 251);
	return {
		id: crypto.randomUUID(),
		paste_type: kind,
		text_content: "",
		file_name: kind === "image" ? "photo.png" : "report.pdf",
		file_type: kind === "image" ? "image/png" : "application/pdf",
		file_size: size,
		file_buffer: bytes.buffer,
		live_paste: true,
	};
}

/** A sender and a receiver joined by a fake data channel. */
function link() {
	const [a, b] = fakeDataChannelPair();
	const received: Paste[] = [];
	const progress: Progress[] = [];
	const receiver = createReceiver({
		maxBytes: MAX,
		onPaste: (paste) => void received.push(paste),
		onProgress: (p) => progress.push(p),
	});
	b.addEventListener("message", (event) => receiver.handle(event.data));
	return { a, b, received, progress, receiver };
}

describe("cancelling", () => {
	it("stops sending a file when cancelled, and the receiver drops it, saying why", async () => {
		const { a, received, progress } = link();
		const paste = filePaste(CHUNK_BYTES * 50);
		const controller = new AbortController();

		const sending = sendOverChannel(a, paste, (bytes) => {
			if (bytes >= CHUNK_BYTES * 3) controller.abort();
		}, { signal: controller.signal });

		await expect(sending).rejects.toThrow(/cancel/i);
		await a.flush();
		expect(a.binarySizes().length).toBeLessThan(10);
		expect(received).toEqual([]);
		expect(progress.at(-1)).toMatchObject({ failed: true, reason: "cancelled" });
	});

	it("lets the receiver cancel a file on its way: it is dropped and the sender told", () => {
		const answers: unknown[] = [];
		const progress: Progress[] = [];
		const r = createReceiver({ maxBytes: MAX, onPaste: () => true, onProgress: (p) => progress.push(p), reply: (m) => answers.push(m) });
		r.handle(JSON.stringify({ id: ID, type: "file-meta", kind: "file", name: "a", mime: "x/y", size: CHUNK_BYTES * 2, chunks: 2 }));

		expect(r.cancel(ID)).toBe(true);
		r.handle(encodeChunk(ID, 0, new Uint8Array(CHUNK_BYTES)));

		expect(answers).toEqual([{ id: ID, type: "refused", reason: "cancelled" }]);
		expect(progress.at(-1)).toMatchObject({ id: ID, failed: true, reason: "cancelled" });
		expect(r.cancel(ID)).toBe(false);
	});
});

describe("sending over a data channel", () => {
	it("sends a text paste", async () => {
		const { a, received } = link();
		const paste: TextPaste = { id: crypto.randomUUID(), paste_type: "code", text_content: "x = 1", live_paste: true };

		await sendOverChannel(a, paste);
		await a.flush();

		expect(received).toEqual([paste]);
	});

	it("sends a file in 64 KB chunks and rebuilds it exactly", async () => {
		const { a, received } = link();
		const paste = filePaste(CHUNK_BYTES * 3 + 123);

		await sendOverChannel(a, paste);
		await a.flush();

		expect(a.binarySizes()).toEqual([CHUNK_BYTES, CHUNK_BYTES, CHUNK_BYTES, 123].map((n) => n + 20));
		expect(received).toHaveLength(1);
		const got = received[0] as FilePaste;
		expect({ ...got, file_buffer: undefined }).toEqual({ ...paste, file_buffer: undefined });
		expect(new Uint8Array(got.file_buffer)).toEqual(new Uint8Array(paste.file_buffer));
	});

	it("carries a file's batch to the paste and its progress", async () => {
		const { a, received, progress } = link();
		const batch = crypto.randomUUID();
		const paste = { ...filePaste(10), batch_id: batch };

		await sendOverChannel(a, paste);
		await a.flush();

		expect(received[0]).toMatchObject({ batch_id: batch });
		expect(progress[0]).toMatchObject({ batch });
	});

	it("sends an empty file", async () => {
		const { a, received } = link();

		await sendOverChannel(a, filePaste(0));
		await a.flush();

		expect((received[0] as FilePaste).file_size).toBe(0);
	});

	it("waits while the channel's buffer is full instead of queueing everything", async () => {
		const { a } = link();

		await sendOverChannel(a, filePaste(CHUNK_BYTES * 10), undefined, { highWater: CHUNK_BYTES * 2 });

		expect(a.maxBuffered).toBeLessThanOrEqual(CHUNK_BYTES * 3);
	});

	it("reports progress on both sides", async () => {
		const { a, progress } = link();
		const sent: number[] = [];

		await sendOverChannel(a, filePaste(CHUNK_BYTES * 2 + 5), (bytes) => sent.push(bytes));
		await a.flush();

		expect(sent).toEqual([CHUNK_BYTES, CHUNK_BYTES * 2, CHUNK_BYTES * 2 + 5]);
		expect(progress.filter((p) => !p.done).map((p) => p.received)).toEqual([0, CHUNK_BYTES, CHUNK_BYTES * 2, CHUNK_BYTES * 2 + 5]);
		expect(progress.at(-1)).toMatchObject({ name: "report.pdf", size: CHUNK_BYTES * 2 + 5, done: true });
	});
});

describe("receiving", () => {
	const meta = (size: number, extra: object = {}) =>
		JSON.stringify({ id: ID, type: "file-meta", kind: "file", name: "a.bin", mime: "x/y", size, chunks: Math.ceil(size / CHUNK_BYTES), ...extra });
	const chunk = (seq: number, size: number) => encodeChunk(ID, seq, new Uint8Array(size));
	const end = JSON.stringify({ id: ID, type: "file-end" });

	function receiver(accept = true) {
		const received: Paste[] = [];
		const progress: Progress[] = [];
		const answers: unknown[] = [];
		const r = createReceiver({
			maxBytes: CHUNK_BYTES * 4,
			onPaste: (p) => {
				received.push(p);
				return accept;
			},
			onProgress: (p) => progress.push(p),
			reply: (message) => answers.push(message),
		});
		return { r, received, progress, answers };
	}

	it("says a text arrived", () => {
		const { r, answers } = receiver();
		r.handle(JSON.stringify({ id: ID, type: "text", content: "hi" }));
		expect(answers).toEqual([{ id: ID, type: "ack" }]);
	});

	it("says a file arrived only once all of it is in", () => {
		const { r, answers } = receiver();
		r.handle(meta(10));
		r.handle(chunk(0, 10));
		expect(answers).toEqual([]);
		r.handle(end);
		expect(answers).toEqual([{ id: ID, type: "ack" }]);
	});

	it("refuses a paste the app won't take", () => {
		const { r, answers } = receiver(false);
		r.handle(JSON.stringify({ id: ID, type: "text", content: "hi" }));
		expect(answers).toEqual([{ id: ID, type: "refused", reason: "invalid" }]);
	});

	it("tells the sender why a file was refused: too big, busy, or broken", () => {
		const big = receiver();
		big.r.handle(meta(CHUNK_BYTES * 5));
		expect(big.answers).toEqual([{ id: ID, type: "refused", reason: "too-big" }]);

		const busy = receiver();
		const ids = Array.from({ length: 5 }, () => crypto.randomUUID());
		for (const id of ids) busy.r.handle(JSON.stringify({ id, type: "file-meta", kind: "file", name: "a", mime: "x/y", size: 1, chunks: 1 }));
		expect(busy.answers).toEqual([{ id: ids[4], type: "refused", reason: "busy" }]);

		const broken = receiver();
		broken.r.handle(meta(CHUNK_BYTES * 2));
		broken.r.handle(chunk(1, CHUNK_BYTES));
		expect(broken.answers).toEqual([{ id: ID, type: "refused", reason: "invalid" }]);

		const short = receiver();
		short.r.handle(meta(CHUNK_BYTES + 1));
		short.r.handle(chunk(0, CHUNK_BYTES));
		short.r.handle(end);
		expect(short.answers).toEqual([{ id: ID, type: "refused", reason: "invalid" }]);
	});

	it("passes the other device's answers on, and doesn't treat them as pastes", () => {
		const heard: unknown[] = [];
		const r = createReceiver({ maxBytes: 100, onPaste: () => true, onAnswer: (id, answer) => heard.push({ id, ...answer }) });
		r.handle(JSON.stringify({ id: ID, type: "ack" }));
		r.handle(JSON.stringify({ id: ID, type: "refused", reason: "busy" }));
		expect(heard).toEqual([
			{ id: ID, type: "ack" },
			{ id: ID, type: "refused", reason: "busy" },
		]);
	});

	it("refuses a file over the size limit before any data arrives", () => {
		const { r, received, progress } = receiver();

		r.handle(meta(CHUNK_BYTES * 5));
		r.handle(chunk(0, CHUNK_BYTES));

		expect(received).toEqual([]);
		expect(progress).toEqual([]);
	});

	it("drops a transfer whose chunks arrive out of order", () => {
		const { r, received, progress } = receiver();

		r.handle(meta(CHUNK_BYTES * 2));
		r.handle(chunk(1, CHUNK_BYTES));
		r.handle(chunk(0, CHUNK_BYTES));
		r.handle(end);

		expect(received).toEqual([]);
		expect(progress.at(-1)).toMatchObject({ failed: true });
	});

	it("drops a transfer that sends more or fewer bytes than it said", () => {
		const { r, received } = receiver();

		r.handle(meta(10));
		r.handle(chunk(0, 11));
		r.handle(end);
		r.handle(meta(CHUNK_BYTES + 1));
		r.handle(chunk(0, CHUNK_BYTES));
		r.handle(end);

		expect(received).toEqual([]);
	});

	it("ignores chunks for transfers it never heard of, and junk", () => {
		const { r, received } = receiver();

		r.handle(chunk(0, 10));
		r.handle(end);
		r.handle("not json");
		r.handle(new ArrayBuffer(3));

		expect(received).toEqual([]);
	});

	it("limits how many files can arrive at once", () => {
		const { r, progress } = receiver();
		const ids = Array.from({ length: 6 }, () => crypto.randomUUID());

		for (const id of ids) r.handle(JSON.stringify({ id, type: "file-meta", kind: "file", name: "a", mime: "x/y", size: 1, chunks: 1 }));

		expect(new Set(progress.map((p) => p.id)).size).toBe(4);
	});

	it("reports a file still arriving as failed when the link closes, saying why", () => {
		const { r, progress } = receiver();
		r.handle(meta(CHUNK_BYTES * 2));
		r.handle(chunk(0, CHUNK_BYTES));

		r.clear();

		expect(progress.at(-1)).toMatchObject({ id: ID, failed: true, reason: "disconnected", received: CHUNK_BYTES });
	});

	it("frees partial transfers when cleared", () => {
		const { r, received } = receiver();
		r.handle(meta(10));

		r.clear();
		r.handle(chunk(0, 10));
		r.handle(end);

		expect(received).toEqual([]);
	});
});
