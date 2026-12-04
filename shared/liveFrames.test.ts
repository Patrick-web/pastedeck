import { describe, expect, it } from "vitest";
import { LIVE_CHUNK_BYTES, LIVE_FRAME_HEADER, liveChunkCount, liveFrame, MAX_LIVE_FRAME, parseLiveFrame } from "./liveFrames";

describe("live file frames", () => {
	const fileId = crypto.randomUUID();

	it("round-trips file id, chunk index, last flag and the sealed bytes", () => {
		const sealed = new Uint8Array([1, 2, 3, ...new Array(16).fill(9)]);
		const frame = liveFrame(fileId, 7, true, sealed);

		expect(frame.length).toBe(LIVE_FRAME_HEADER + sealed.length);
		expect(parseLiveFrame(frame.buffer)).toEqual({ fileId, index: 7, last: true, sealed });
	});

	it("refuses frames that are too short, too long or have a bad flag", () => {
		expect(parseLiveFrame(new Uint8Array(LIVE_FRAME_HEADER + 15).buffer)).toBeNull();
		expect(parseLiveFrame(new Uint8Array(MAX_LIVE_FRAME + 1).buffer)).toBeNull();
		const frame = liveFrame(fileId, 0, false, new Uint8Array(32));
		frame[20] = 7;
		expect(parseLiveFrame(frame.buffer)).toBeNull();
	});

	it("refuses a file id that isn't a version 4 UUID", () => {
		const frame = liveFrame(fileId, 0, false, new Uint8Array(32));
		frame[6] = 0x00;
		expect(parseLiveFrame(frame.buffer)).toBeNull();
	});

	it("counts chunks: at least one, then one per started 64 KB", () => {
		expect(liveChunkCount(0)).toBe(1);
		expect(liveChunkCount(LIVE_CHUNK_BYTES)).toBe(1);
		expect(liveChunkCount(LIVE_CHUNK_BYTES + 1)).toBe(2);
	});
});
