import { describe, expect, it } from "vitest";
import { activityOf, devicesOf, incomingFor, litSteps, outgoingFor, statusLine } from "./roomModel";
import type { ListedPaste } from "../../pastes/types";
import type { Arrival, Delivery, TimelineEntry } from "../../timeline/types";

const paste = (id: string): ListedPaste => ({ id, paste_type: "text", text_content: id, live_paste: true });
const own = (id: string, delivery: Record<string, Delivery>): TimelineEntry => ({
	id,
	paste: paste(id),
	from: "me",
	fromName: "You",
	at: 0,
	to: "everyone",
	delivery,
});
const d = (state: Delivery["state"], bytes = 0, total = 100): Delivery => ({ state, bytes, total });
const arrival = (over: Partial<Arrival>): Arrival => ({ id: "f", from: "a", name: "x.zip", size: 100, received: 0, failed: false, ...over });

describe("devicesOf", () => {
	it("is connecting until connected, then direct or relayed", () => {
		const peers = [
			{ id: "a", name: "Phone" },
			{ id: "b", name: "Mac" },
			{ id: "c", name: "iPad" },
		];
		expect(devicesOf(peers, ["b", "c"], ["c"]).map((x) => x.link)).toEqual(["connecting", "direct", "relayed"]);
	});
});

describe("outgoingFor", () => {
	it("follows the newest of your pastes still going to each device, and how many are", () => {
		// items are newest first
		const out = outgoingFor([own("new", { a: d("sending", 50) }), own("old", { a: d("waiting"), b: d("sent", 100, 100) })], {});
		expect(out.a).toMatchObject({ entry: { id: "new" }, state: "sending", progress: 0.5, count: 2 });
		expect(out.b).toBeUndefined();
	});

	it("shows a paste landing for a moment once it is sent", () => {
		const out = outgoingFor([own("p", { a: d("sent", 100) })], { "p:a": 1 });
		expect(out.a?.state).toBe("landing");
	});

	it("keeps a failure on the device until a newer paste goes through", () => {
		expect(outgoingFor([own("p", { a: d("failed", 10) })], {}).a?.state).toBe("failed");
		expect(outgoingFor([own("n", { a: d("sent", 100) }), own("p", { a: d("failed", 10) })], {}).a).toBeUndefined();
	});
});

describe("incomingFor", () => {
	it("follows the newest file arriving from each device", () => {
		const inc = incomingFor([arrival({ id: "1", received: 10 }), arrival({ id: "2", received: 30 })]);
		expect(inc.a).toMatchObject({ id: "2" });
	});
});

describe("activityOf", () => {
	const device = { id: "a", name: "Phone", link: "direct" as const };

	it("says what is happening, in steps and words", () => {
		const out = outgoingFor([own("p", { a: d("sending", 42) })], {}).a;
		expect(activityOf(device, false, out, undefined)).toMatchObject({ word: "SENDING 42%", t: 0.42, dir: "out", path: "accent" });
		expect(activityOf(device, false, undefined, arrival({ received: 25 }))).toMatchObject({ word: "RECEIVING 25%", dir: "in" });
		expect(activityOf(device, false, undefined, undefined)).toMatchObject({ word: "", busy: false });
	});

	it("connection state wins over transfers", () => {
		expect(activityOf({ ...device, link: "connecting" }, false, undefined, undefined).word).toBe("CONNECTING");
		expect(activityOf({ ...device, link: "relayed" }, false, undefined, undefined).word).toBe("RELAYED");
	});

	it("says when a device left", () => {
		expect(activityOf(device, true, undefined, undefined).word).toBe("LEFT");
	});

	it("names the device and its link for screen readers", () => {
		expect(activityOf({ ...device, link: "relayed" }, false, undefined, undefined).aria).toBe("Phone, relayed, still encrypted end to end");
	});
});

describe("litSteps", () => {
	it("never rounds up to done", () => {
		expect(litSteps(10, 0.99)).toBe(9);
		expect(litSteps(10, 1)).toBe(10);
		expect(litSteps(10, null)).toBe(0);
	});
});

describe("statusLine", () => {
	const base = { status: "connected" as const, attempt: 0, refusal: null };
	it("counts devices and how they are linked", () => {
		expect(statusLine(base, [])).toBe("Just you so far");
		expect(
			statusLine(base, [
				{ id: "a", name: "A", link: "direct" },
				{ id: "b", name: "B", link: "relayed" },
				{ id: "c", name: "C", link: "connecting" },
			]),
		).toBe("4 devices · 1 relayed · 1 connecting");
	});

	it("formats the counts as asked (readouts)", () => {
		const pad = (n: number) => String(n).padStart(2, "0");
		expect(statusLine(base, [{ id: "a", name: "A", link: "relayed" }], pad)).toBe("02 devices · 01 relayed");
	});

	it("says when it is reconnecting, refused, connecting or full", () => {
		expect(statusLine({ ...base, status: "reconnecting", attempt: 3 }, [])).toBe("Connection lost · reconnecting (attempt 3)");
		expect(statusLine({ ...base, status: "refused", refusal: "too-many" }, [])).toBe("Too many connection attempts · wait a minute");
		expect(statusLine({ ...base, status: "refused", refusal: "not-allowed" }, [])).toBe("This site can't open rooms");
		expect(statusLine({ ...base, status: "connecting" }, [])).toBe("Connecting…");
		expect(statusLine({ ...base, status: "full" }, [])).toBe("Room full · 8 devices max");
	});
});
