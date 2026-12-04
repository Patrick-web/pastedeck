import { describe, expect, it } from "vitest";
import { CHUNK_BYTES, chunkCount, decodeChunk, encodeChunk, parseControl } from "./protocol";

const ID = "6f1c2a9e-1b2c-4d3e-8f90-a1b2c3d4e5f6";

describe("chunk frames", () => {
	it("round-trips the transfer id, sequence number and bytes", () => {
		const data = new Uint8Array([1, 2, 3, 250]);

		const decoded = decodeChunk(encodeChunk(ID, 7, data));

		expect(decoded).toEqual({ id: ID, seq: 7, data: data.buffer });
	});

	it("carries a full 64 KB chunk", () => {
		const data = new Uint8Array(CHUNK_BYTES).fill(9);

		expect(decodeChunk(encodeChunk(ID, 0, data))?.data.byteLength).toBe(CHUNK_BYTES);
	});

	it("rejects frames that are too short, too long or not ours", () => {
		expect(decodeChunk(new ArrayBuffer(5))).toBeNull();
		expect(decodeChunk(encodeChunk(ID, 0, new Uint8Array(CHUNK_BYTES + 1)))).toBeNull();
		expect(decodeChunk(new Uint8Array(40).fill(255).buffer)).toBeNull();
	});
});

describe("chunkCount", () => {
	it("splits a size into 64 KB chunks", () => {
		expect(chunkCount(0)).toBe(0);
		expect(chunkCount(1)).toBe(1);
		expect(chunkCount(CHUNK_BYTES)).toBe(1);
		expect(chunkCount(CHUNK_BYTES + 1)).toBe(2);
	});
});

describe("parseControl", () => {
	const parse = (value: unknown) => parseControl(JSON.stringify(value));

	it("accepts text, file-meta and file-end", () => {
		const messages = [
			{ id: ID, type: "text", content: "hi" },
			{ id: ID, type: "code", content: "x = 1" },
			{ id: ID, type: "file-meta", kind: "image", name: "a.png", mime: "image/png", size: 70_000, chunks: 2 },
			{ id: ID, type: "file-end" },
		];
		for (const message of messages) expect(parse(message)).toEqual(message);
	});

	it("accepts the receiver's answers: arrived, or refused with a reason", () => {
		expect(parse({ id: ID, type: "ack" })).toEqual({ id: ID, type: "ack" });
		for (const reason of ["too-big", "busy", "invalid"]) {
			expect(parse({ id: ID, type: "refused", reason })).toEqual({ id: ID, type: "refused", reason });
		}
		expect(parse({ id: ID, type: "refused", reason: "cancelled" })).toEqual({ id: ID, type: "refused", reason: "cancelled" });
		expect(parse({ id: ID, type: "cancel" })).toEqual({ id: ID, type: "cancel" });
		expect(parse({ id: ID, type: "refused", reason: "rude" })).toBeNull();
		expect(parse({ id: ID, type: "refused" })).toBeNull();
	});

	it("carries a file's batch id, if it is a UUID", () => {
		const meta = { id: ID, type: "file-meta", kind: "file", name: "a", mime: "x/y", size: 1, chunks: 1 };
		const batch = crypto.randomUUID();
		expect(parse({ ...meta, batch })).toEqual({ ...meta, batch });
		expect(parse({ ...meta, batch: "nope" })).toBeNull();
	});

	it("drops unknown fields", () => {
		expect(parse({ id: ID, type: "file-end", file_url: "https://evil.example" })).toEqual({ id: ID, type: "file-end" });
	});

	it("rejects anything inconsistent or unknown", () => {
		for (const bad of [
			"nope",
			{ id: ID, type: "text", content: "" },
			{ id: "not-a-uuid", type: "file-end" },
			{ id: ID, type: "file-meta", kind: "image", name: "a.png", mime: "image/png", size: 70_000, chunks: 1 },
			{ id: ID, type: "file-meta", kind: "image", name: "a.png", mime: "image/png", size: -1, chunks: 0 },
			{ id: ID, type: "file-meta", kind: "zip", name: "a", mime: "x/y", size: 1, chunks: 1 },
			{ id: ID, type: "file-meta", kind: "file", name: "", mime: "x/y", size: 1, chunks: 1 },
			{ id: ID, type: "file-chunk", seq: 0 },
		]) {
			expect(parseControl(typeof bad === "string" ? bad : JSON.stringify(bad))).toBeNull();
		}
	});
});
