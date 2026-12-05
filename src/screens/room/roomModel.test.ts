import { describe, expect, it } from "vitest";
import { activityOf, chipsFor, deliveryStatesOf, devicesOf, incomingFor, justLanded, deviceIcon, litSteps, outgoingFor, statusLine, stepsAlong, terseWord, withGhosts } from "./roomModel";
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

	it("says can't connect for a device the mesh gave up on", () => {
		const peers = [
			{ id: "a", name: "Phone" },
			{ id: "b", name: "Mac" },
		];
		expect(devicesOf(peers, [], [], { b: "failed" }).map((x) => x.link)).toEqual(["connecting", "cant-connect"]);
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

	it("treats a paste the device confirmed as done, not still sending", () => {
		expect(outgoingFor([own("p", { a: d("arrived", 100) })], {}).a).toBeUndefined();
		expect(outgoingFor([own("p", { a: d("arrived", 100) })], { "p:a": 1 }).a?.state).toBe("landing");
		expect(outgoingFor([own("n", { a: d("arrived", 100) }), own("p", { a: d("failed", 10) })], {}).a).toBeUndefined();
	});

	it("shows a paste the device refused as failed", () => {
		expect(outgoingFor([own("p", { a: d("refused", 0) })], {}).a?.state).toBe("failed");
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
		expect(statusLine(base, [{ id: "a", name: "A", link: "direct" }, { id: "b", name: "B", link: "cant-connect" }])).toBe("3 devices · 1 can't connect");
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

describe("withGhosts", () => {
	const a = { id: "a", name: "A", link: "direct" as const };
	const b = { id: "b", name: "B", link: "direct" as const };
	it("puts a device that left back where it was, marked gone", () => {
		expect(withGhosts([b], [{ device: a, index: 0 }]).map((m) => [m.device.id, m.gone])).toEqual([["a", true], ["b", false]]);
	});
	it("drops a ghost that came back", () => {
		expect(withGhosts([a], [{ device: a, index: 0 }])).toHaveLength(1);
	});
});

describe("chipsFor", () => {
	const phone = { id: "a", name: "Phone", link: "direct" as const };
	const mac = { id: "b", name: "Mac", link: "relayed" as const };
	const members = [{ device: phone, gone: false }, { device: mac, gone: false }];

	it("gives each device a reference, an LED and a short state", () => {
		const chips = chipsFor(members, "everyone", [own("p", { a: d("sending", 42) })], [], {});
		expect(chips.map((c) => [c.ref, c.led, c.terse])).toEqual([["D1", "live", "↑42%"], ["D2", "relay", "RELAY"]]);
	});

	it("dims the devices you are not sending to, unless they are busy", () => {
		const chips = chipsFor(members, "b", [], [arrival({ from: "a", received: 10 })], {});
		expect(chips.map((c) => [c.chosen, c.dim])).toEqual([[false, false], [true, false]]);
		expect(chipsFor(members, "b", [], [], {})[0]!.dim).toBe(true);
	});

	it("marks a device that left", () => {
		const [chip] = chipsFor([{ device: phone, gone: true }], "everyone", [], [], {});
		expect(chip).toMatchObject({ gone: true, terse: "LEFT", dim: false });
	});
});

describe("terseWord", () => {
	const dev = { id: "a", name: "A", link: "direct" as const };
	const act = (word: string) => ({ ...activityOf(dev, false, undefined, undefined), word });
	it("shortens the state for the phone strip", () => {
		expect(terseWord(act("SENDING 42%"), dev, false)).toBe("↑42%");
		expect(terseWord(act("RECEIVING 7%"), dev, false)).toBe("↓7%");
		expect(terseWord(act("CONNECTING"), { ...dev, link: "connecting" }, false)).toBe("JOINING");
		expect(terseWord(act("CAN'T CONNECT"), { ...dev, link: "cant-connect" }, false)).toBe("NO LINK");
		expect(terseWord(act("LEFT EARLY"), dev, true)).toBe("LEFT");
		expect(terseWord(act("SENT"), dev, false)).toBe("SENT");
	});
});

describe("stepsAlong", () => {
	const line = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
	const base = activityOf({ id: "a", name: "A", link: "direct" }, false, undefined, undefined);
	it("cuts a trace into steps and lights the share that is through", () => {
		const steps = stepsAlong(line, 10, { ...base, t: 0.5, dir: "out" }, null);
		expect(steps).toHaveLength(10);
		expect(steps.filter((s) => s.lit)).toHaveLength(5);
		expect(steps[0]!.lit).toBe(true);
	});
	it("lights from the far end when receiving, and dashes past a via", () => {
		const steps = stepsAlong(line, 10, { ...base, t: 0.2, dir: "in" }, 50);
		expect(steps.map((s) => s.lit).lastIndexOf(true)).toBe(9);
		expect(steps.filter((s) => s.under)).toHaveLength(5);
	});
});

describe("deliveryStatesOf and justLanded", () => {
	it("spots the moment a paste reaches a device", () => {
		const before = deliveryStatesOf([own("p", { a: d("sending", 10), b: d("sent", 100) })]);
		const now = deliveryStatesOf([own("p", { a: d("sent", 100), b: d("sent", 100) })]);
		expect(justLanded(now, before)).toEqual(["p:a"]);
		expect(justLanded(now, {})).toEqual([]);
	});

	it("counts a confirmed arrival as landing, but only once", () => {
		const sending = deliveryStatesOf([own("p", { a: d("sending", 10) })]);
		const sent = deliveryStatesOf([own("p", { a: d("sent", 100) })]);
		const arrived = deliveryStatesOf([own("p", { a: d("arrived", 100) })]);
		expect(justLanded(arrived, sending)).toEqual(["p:a"]);
		expect(justLanded(arrived, sent)).toEqual([]);
	});
});

describe("deviceIcon", () => {
	it("draws phones and tablets as themselves, and computers (or unknown devices) as a laptop", () => {
		expect(deviceIcon("phone")).toBe("phone");
		expect(deviceIcon("tablet")).toBe("tablet");
		expect(deviceIcon("computer")).toBe("laptop");
		expect(deviceIcon(undefined)).toBe("laptop");
	});

	it("keeps each peer's kind on its device", () => {
		expect(devicesOf([{ id: "a", name: "Pixel", kind: "phone" }, { id: "b", name: "" }], ["a"], []).map((d) => d.kind)).toEqual(["phone", undefined]);
	});
});
