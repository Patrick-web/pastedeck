import { describe, expect, it } from "vitest";
import { createTimeline } from "../../timeline/timeline";
import type { Paste } from "../../pastes/types";
import { fakeEventSession } from "./fakeSession";
import { EVENT_PEER, postRefusal, postToEvent } from "./hostPost";
import { fakeUrls } from "../../test/fakes";

const text = (id = crypto.randomUUID()): Paste => ({ id, live_paste: true, paste_type: "text", text_content: "hello" });
const file = (size: number): Paste => ({
	id: crypto.randomUUID(),
	live_paste: true,
	paste_type: "file",
	text_content: "a.bin",
	file_name: "a.bin",
	file_type: "application/octet-stream",
	file_size: size,
	file_buffer: new ArrayBuffer(0),
});
const MB = 1024 * 1024;

describe("postToEvent", () => {
	it("lists the post as yours and marks it sent", async () => {
		const session = fakeEventSession();
		const timeline = createTimeline({ urls: fakeUrls() });
		const paste = text();

		expect(await postToEvent(session, timeline, paste)).toBe("sent");

		expect(session.sent).toEqual([paste]);
		expect(timeline.items[0]).toMatchObject({ id: paste.id, from: "me" });
		expect(timeline.items[0]?.delivery?.[EVENT_PEER]?.state).toBe("sent");
		// The event's echo of the same post isn't listed twice.
		expect(timeline.addReceived(paste, "host", "Host")).toBe(false);
	});

	it("follows a file's progress", async () => {
		const session = fakeEventSession({ progress: [MB] });
		const timeline = createTimeline({ urls: fakeUrls() });
		const seen: number[] = [];
		session.onProgress = () => seen.push(timeline.items[0]?.delivery?.[EVENT_PEER]?.bytes ?? -1);

		await postToEvent(session, timeline, file(2 * MB));

		expect(seen).toEqual([MB]);
	});

	it("marks a refused post failed", async () => {
		const session = fakeEventSession({ result: "failed" });
		const timeline = createTimeline({ urls: fakeUrls() });

		expect(await postToEvent(session, timeline, text())).toBe("failed");
		expect(timeline.items[0]?.delivery?.[EVENT_PEER]?.state).toBe("failed");
	});

	it("refuses before listing what the plan can't take", async () => {
		const timeline = createTimeline({ urls: fakeUrls() });
		expect(await postToEvent(fakeEventSession({ files: "live" }), timeline, file(30 * MB))).toBe("too-big");
		expect(await postToEvent(fakeEventSession(), timeline, file(101 * MB))).toBe("too-big");
		expect(await postToEvent(fakeEventSession({ connected: false }), timeline, text())).toBe("not-connected");
		expect(timeline.items).toHaveLength(0);

		const full = createTimeline({ max: 600, urls: fakeUrls() });
		for (let i = 0; i < 500; i++) full.addReceived(text(), "host", "Host");
		expect(await postToEvent(fakeEventSession(), full, text())).toBe("full");
	});
});

describe("postRefusal", () => {
	it("explains each refusal with the plan's limits", () => {
		expect(postRefusal("sent", "free", false)).toBe("");
		expect(postRefusal("too-big", "free", true)).toMatch(/25 MB/);
		expect(postRefusal("too-big", "free", false)).toMatch(/100 MB/);
		expect(postRefusal("full", "free", false)).toMatch(/no posts left/i);
	});
});
