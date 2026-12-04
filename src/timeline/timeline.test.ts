import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FilePaste, ListedFilePaste, TextPaste } from "../pastes/types";
import { fakeUrls } from "../test/fakes";
import type { IncomingProgress } from "../transfer/receive";
import { createTimeline, type Timeline } from "./timeline";

const text = (id: string, content = id): TextPaste => ({ id, paste_type: "text", text_content: content, live_paste: true });
const file = (id: string, size = 3): FilePaste => ({
	id,
	paste_type: "file",
	text_content: `${id}.bin`,
	file_name: `${id}.bin`,
	file_type: "application/octet-stream",
	file_size: size,
	file_buffer: new Uint8Array(size).buffer,
	live_paste: true,
});
const ids = (t: Timeline) => t.items.map((e) => e.id);
const urlOf = (t: Timeline, id: string) => (t.items.find((e) => e.id === id)?.paste as ListedFilePaste).file_url;
const progress = (over: Partial<IncomingProgress>): IncomingProgress => ({
	id: "f",
	from: "zz",
	name: "big.zip",
	size: 100,
	received: 0,
	done: false,
	failed: false,
	...over,
});

function setup(max = 10) {
	const urls = fakeUrls();
	let clock = 1000;
	const timeline = createTimeline({ max, urls, now: () => clock++ });
	return { timeline, urls };
}

describe("received pastes", () => {
	it("lists them newest first, with who sent them and when they arrived", () => {
		const { timeline } = setup();

		timeline.addReceived(text("a"), "zz", "Phone");
		timeline.addReceived(text("b"), "yy", "Tablet");

		expect(ids(timeline)).toEqual(["b", "a"]);
		expect(timeline.items[1]).toMatchObject({ id: "a", from: "zz", fromName: "Phone", at: 1000, to: "everyone" });
		expect(timeline.items[1]?.delivery).toBeUndefined();
	});

	it("keeps the time an event post was made, when the event gives one", () => {
		const { timeline } = setup();

		timeline.addReceived(text("a"), "host", "Host", 42);

		expect(timeline.items[0]).toMatchObject({ id: "a", at: 42 });
	});

	it("shows a paste only once if it arrives twice", () => {
		const { timeline, urls } = setup();

		expect(timeline.addReceived(file("a"), "zz", "Phone")).toBe(true);
		expect(timeline.addReceived(file("a"), "zz", "Phone")).toBe(false);

		expect(ids(timeline)).toEqual(["a"]);
		expect(urls.live.size).toBe(1);
	});

	it("gives files a local blob URL of a safe type, never the sender's", () => {
		const { timeline, urls } = setup();

		timeline.addReceived({ ...file("h"), file_type: "text/html" }, "zz", "Phone");

		expect(urls.blobs.get(urlOf(timeline, "h"))?.type).toBe("application/octet-stream");
	});
});

describe("your own pastes", () => {
	it("are listed from you, waiting for each device they go to", () => {
		const { timeline } = setup();

		timeline.addOwn(file("f", 5), "everyone", ["b", "c"]);

		expect(timeline.items[0]).toMatchObject({ id: "f", from: "me", to: "everyone" });
		expect(timeline.items[0]?.delivery).toEqual({
			b: { state: "waiting", bytes: 0, total: 5 },
			c: { state: "waiting", bytes: 0, total: 5 },
		});
		expect(urlOf(timeline, "f")).toMatch(/^blob:/);
	});

	it("only wait for the one device a paste was sent to", () => {
		const { timeline } = setup();

		timeline.addOwn(text("t", "héllo"), "c", ["b", "c"]);

		expect(timeline.items[0]?.to).toBe("c");
		expect(timeline.items[0]?.delivery).toEqual({ c: { state: "waiting", bytes: 0, total: 6 } });
	});

	it("follow each device's progress", () => {
		const { timeline } = setup();
		timeline.addOwn(file("f", 5), "everyone", ["b", "c"]);

		timeline.progress("f", "b", 2, "sending");
		timeline.progress("f", "c", 5, "sent");

		expect(timeline.items[0]?.delivery).toEqual({
			b: { state: "sending", bytes: 2, total: 5 },
			c: { state: "sent", bytes: 5, total: 5 },
		});
	});

	it("ignore progress for pastes that aren't yours or aren't listed", () => {
		const { timeline } = setup();
		timeline.addReceived(text("r"), "zz", "Phone");

		timeline.progress("r", "zz", 1, "sending");
		timeline.progress("missing", "zz", 1, "sending");

		expect(timeline.items[0]?.delivery).toBeUndefined();
	});

	it("keep a file's batch while it arrives", () => {
		const { timeline } = setup();
		const batch = crypto.randomUUID();
		timeline.trackArrival({ id: "f", from: "zz", name: "a.pdf", size: 10, received: 3, done: false, failed: false, batch });
		expect(timeline.arrivals[0]).toMatchObject({ batch });
	});

	it("say why a file stopped arriving", () => {
		const { timeline } = setup();
		timeline.trackArrival({ id: "f", from: "zz", name: "a.pdf", size: 10, received: 3, done: false, failed: true, reason: "cancelled" });
		expect(timeline.arrivals[0]).toMatchObject({ failed: true, reason: "cancelled" });
	});

	it("keep each device's answer and its reason, and never mark a delivered paste failed", () => {
		const { timeline } = setup();
		timeline.addOwn(text("t"), "everyone", ["b", "c", "d"]);
		timeline.progress("t", "b", 2, "arrived");
		timeline.progress("t", "c", 0, "refused", "busy");

		timeline.failOwn("t");

		expect(timeline.items[0]?.delivery?.b).toMatchObject({ state: "arrived" });
		expect(timeline.items[0]?.delivery?.c).toMatchObject({ state: "refused", reason: "busy" });
		expect(timeline.items[0]?.delivery?.d).toMatchObject({ state: "failed" });
	});

	it("mark every unfinished delivery failed when sending fails", () => {
		const { timeline } = setup();
		timeline.addOwn(text("t"), "everyone", ["b", "c"]);
		timeline.progress("t", "b", 1, "sent");

		timeline.failOwn("t");

		expect(timeline.items[0]?.delivery?.b?.state).toBe("sent");
		expect(timeline.items[0]?.delivery?.c?.state).toBe("failed");
	});
});

describe("keeping the timeline small", () => {
	it("drops the oldest entries past the limit and frees their URLs", () => {
		const { timeline, urls } = setup(2);
		timeline.addOwn(file("old"), "everyone", []);
		const oldUrl = urlOf(timeline, "old");
		timeline.addReceived(text("mid"), "zz", "Phone");
		timeline.addReceived(file("new"), "zz", "Phone");

		expect(ids(timeline)).toEqual(["new", "mid"]);
		expect(urls.live.has(oldUrl)).toBe(false);
		expect(urls.live.size).toBe(1);
	});

	it("can be given a new limit", () => {
		const { timeline, urls } = setup(2);
		timeline.setMax(4);
		["a", "b", "c", "d"].forEach((id) => timeline.addReceived(file(id), "zz", "Phone"));

		timeline.setMax(2);

		expect(ids(timeline)).toEqual(["d", "c"]);
		expect(urls.live.size).toBe(2);
	});

	it("frees every URL and forgets arrivals when cleared", () => {
		const { timeline, urls } = setup();
		timeline.addReceived(file("a"), "zz", "Phone");
		timeline.addOwn(file("b"), "everyone", ["zz"]);
		timeline.trackArrival(progress({ id: "c" }));

		timeline.clear();

		expect(timeline.items).toEqual([]);
		expect(timeline.arrivals).toEqual([]);
		expect(urls.live.size).toBe(0);
	});
});

describe("arrivals", () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it("shows a file while it arrives, with who it is from", () => {
		const { timeline } = setup();

		timeline.trackArrival(progress({ received: 10 }));
		timeline.trackArrival(progress({ received: 40 }));

		expect(timeline.arrivals).toEqual([{ id: "f", from: "zz", name: "big.zip", size: 100, received: 40, failed: false }]);
	});

	it("drops a file once it is in", () => {
		const { timeline } = setup();
		timeline.trackArrival(progress({ received: 10 }));

		timeline.trackArrival(progress({ received: 100, done: true }));

		expect(timeline.arrivals).toEqual([]);
	});

	it("keeps a failed file for a few seconds, then drops it", () => {
		const { timeline } = setup();
		timeline.trackArrival(progress({ received: 10 }));

		timeline.trackArrival(progress({ received: 10, failed: true }));
		expect(timeline.arrivals[0]?.failed).toBe(true);

		vi.advanceTimersByTime(4999);
		expect(timeline.arrivals).toHaveLength(1);
		vi.advanceTimersByTime(1);
		expect(timeline.arrivals).toEqual([]);
	});

	it("doesn't drop a file that started again after failing", () => {
		const { timeline } = setup();
		timeline.trackArrival(progress({ failed: true }));
		timeline.trackArrival(progress({ received: 5 }));

		vi.advanceTimersByTime(5000);

		expect(timeline.arrivals).toHaveLength(1);
	});

	it("stops its timers when cleared", () => {
		const { timeline } = setup();
		timeline.trackArrival(progress({ failed: true }));

		timeline.clear();

		expect(vi.getTimerCount()).toBe(0);
	});
});
