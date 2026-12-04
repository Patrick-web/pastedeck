import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { reactive } from "vue";
import RoomScreen from "./RoomScreen.vue";
import { createTimeline } from "../timeline/timeline";
import { fakeUrls } from "../test/fakes";
import type { RoomSession, RoomSessionState } from "../room/session";
import type { Paste, SendOptions, SendResult } from "../pastes/types";

function fakeSession(over: Partial<RoomSessionState["room"]> = {}) {
	const state: RoomSessionState = reactive({
		room: { status: "connected", selfId: "me", peers: [], iceServers: null, refusal: null, attempt: 0, error: null, offline: false, ...over },
		connected: [],
		relayed: [],
		unreachable: {},
	});
	const calls: Array<{ paste: Paste; options?: SendOptions }> = [];
	let reply: (paste: Paste, options?: SendOptions) => Promise<Exclude<SendResult, "empty">> = async (paste, options) => {
		const targets = options?.to ? [options.to] : state.connected;
		for (const id of targets) options?.onPeerProgress?.(id, 5, "sent");
		return "sent";
	};
	const session: RoomSession & { calls: typeof calls; reply(fn: typeof reply): void } = {
		state,
		get connected() {
			return state.room.status === "connected";
		},
		calls,
		reply(fn) {
			reply = fn;
		},
		send: vi.fn(async (paste: Paste, _onProgress?: (n: number) => void, options?: SendOptions) => {
			calls.push({ paste, options });
			return reply(paste, options);
		}),
		retryNow: vi.fn(),
		rename: vi.fn(),
		retryPeer: vi.fn(),
		close: vi.fn(),
	};
	return session;
}

function setup(session = fakeSession(), props: Record<string, unknown> = {}) {
	const timeline = createTimeline({ urls: fakeUrls() });
	const wrapper = mount(RoomScreen, {
		props: { code: "maple-river-tiger-cloud", session, timeline, deviceName: "Laptop", canPost: true, ...props },
		global: { directives: { highlightjs: {} } },
		attachTo: document.body,
	});
	return { wrapper, session, timeline };
}

const phoneAndMac = (session: ReturnType<typeof fakeSession>) => {
	session.state.room.peers = [
		{ id: "a", name: "Phone" },
		{ id: "b", name: "Mac" },
	];
	session.state.connected = ["a", "b"];
};

async function type(wrapper: ReturnType<typeof setup>["wrapper"], text: string) {
	await wrapper.find("[data-test=composer-text]").setValue(text);
	await wrapper.find("[data-test=composer] form, form[data-test=composer]").trigger("submit");
	await flushPromises();
}

beforeEach(() => {
	URL.createObjectURL = vi.fn(() => "blob:x");
	URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
	document.body.innerHTML = "";
	vi.useRealTimers();
});

describe("RoomScreen: header", () => {
	it("shows a chosen name as its words, with any number of them", () => {
		const { wrapper } = setup(undefined, { code: "gdg-ke-2027-café-x" });
		const header = wrapper.find("[data-test=room-code]");

		expect(header.text()).toBe("gdg-ke-2027-café-x");
		expect(header.attributes("title")).toBe("gdg ke 2027 café x");
	});

	it("shows the room code and who is here", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		session.state.relayed = ["b"];
		const { wrapper } = setup(session);

		expect(wrapper.find("[data-test=room-code]").text()).toBe("maple-river-tiger-cloud");
		expect(wrapper.find("[data-test=room-status]").text()).toBe("Relay 03 devices · 01 relayed");
		expect(wrapper.find("[data-test=room-led]").attributes("data-state")).toBe("relay");
		expect(wrapper.findAll("[data-test=peer]").map((p) => p.attributes("title"))).toEqual(["Phone", "Mac"]);
	});

	it("leaves and opens settings", async () => {
		const { wrapper } = setup();
		await wrapper.find("[data-test=leave-room]").trigger("click");
		await wrapper.find("[data-test=open-settings]").trigger("click");
		expect(wrapper.emitted("leave")).toHaveLength(1);
		expect(wrapper.emitted("settings")).toHaveLength(1);
	});

	it("shows how to add a device where the feed will be in the empty room, until a device joins", async () => {
		const session = fakeSession();
		const { wrapper } = setup(session);
		expect(wrapper.find("[data-test=room-pairing] [data-test=pairing]").exists()).toBe(true);
		expect(wrapper.find("[data-test=room-status]").text()).toBe("Live Just you so far");
		expect(wrapper.find("[data-test=add-device]").exists()).toBe(false);

		phoneAndMac(session);
		await flushPromises();
		expect(wrapper.find("[data-test=room-pairing]").exists()).toBe(false);
		expect(wrapper.find("[data-test=empty-timeline]").exists()).toBe(true);
	});

	it("keeps the feed once something arrived, even alone, with pairing in the header", async () => {
		const { wrapper, timeline } = setup();
		timeline.addReceived({ id: "t", paste_type: "text", text_content: "still here", live_paste: true }, "a", "Phone");
		await flushPromises();
		expect(wrapper.find("[data-test=room-pairing]").exists()).toBe(false);
		expect(wrapper.text()).toContain("still here");
		await wrapper.find("[data-test=add-device]").trigger("click");
		expect(wrapper.find("[data-test=add-dialog] [data-test=pairing]").exists()).toBe(true);
	});

	it("opens the add-a-device dialog once others are here", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper } = setup(session);

		await wrapper.find("[data-test=add-device]").trigger("click");

		expect(wrapper.find("[data-test=add-dialog] [data-test=pairing]").exists()).toBe(true);
	});
});

describe("RoomScreen: connection", () => {
	it("says it is reconnecting, dims the board and keeps the draft", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper } = setup(session);
		await wrapper.find("[data-test=composer-text]").setValue("draft");

		session.state.room.status = "reconnecting";
		session.state.room.attempt = 2;
		session.state.connected = [];
		await flushPromises();

		expect(wrapper.find("[data-test=room-status]").text()).toMatch(/reconnecting/i);
		expect(wrapper.find("[data-test=room-led]").attributes("data-state")).toBe("offline");
		expect(wrapper.find("[data-test=room-rail]").classes()).toContain("offline");
		expect(wrapper.find("[data-test=send]").attributes("aria-label")).toBe("Reconnecting");
		expect((wrapper.find("[data-test=composer-text]").element as HTMLTextAreaElement).value).toBe("draft");

		await wrapper.find("[data-test=retry-now]").trigger("click");
		expect(session.retryNow).toHaveBeenCalled();
	});

	it("still sends over direct links that stayed up while the room reconnects", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper } = setup(session);

		session.state.room.status = "reconnecting";
		await flushPromises();
		expect(wrapper.find("[data-test=send]").attributes("aria-label")).not.toBe("Reconnecting");

		await type(wrapper, "still linked");
		expect(session.calls).toHaveLength(1);
	});

	it("says when the server refuses", () => {
		const { wrapper } = setup(fakeSession({ status: "refused", refusal: "too-many" }));
		expect(wrapper.find("[data-test=room-status]").text()).toMatch(/too many connection attempts/i);
		expect(wrapper.find("[data-test=retry-now]").exists()).toBe(true);
	});

	it("shows a banner only once connecting takes a while", async () => {
		vi.useFakeTimers();
		const { wrapper } = setup(fakeSession({ status: "connecting" }));
		expect(wrapper.find("[data-test=room-status]").text()).toBe("Connecting");
		expect(wrapper.find("[data-test=room-led]").attributes("data-state")).toBe("connecting");
		expect(wrapper.find("[data-test=room-banner]").exists()).toBe(false);

		vi.advanceTimersByTime(1500);
		await wrapper.vm.$nextTick();
		expect(wrapper.find("[data-test=room-banner]").text()).toContain("Connecting");
	});

	it("hides the composer when the room is full", () => {
		const { wrapper } = setup(fakeSession({ status: "full" }));
		expect(wrapper.find("[data-test=composer]").exists()).toBe(false);
	});
});

describe("RoomScreen: sending", () => {
	it("sends to everyone connected and records it in the timeline with each device's progress", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session);

		await type(wrapper, "hello");

		expect(session.calls[0]?.options?.to).toBeUndefined();
		expect(timeline.items[0]).toMatchObject({ from: "me", to: "everyone" });
		expect(timeline.items[0]?.delivery).toMatchObject({ a: { state: "sent" }, b: { state: "sent" } });
		expect(wrapper.find("[data-test=paste-card] [data-test=delivery]").text()).toBe("SENT TO ALL 2");
	});

	it("sends to one device when it is picked, and to everyone when it is tapped again", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session);

		await wrapper.findAll("[data-test=peer]")[1]!.trigger("click");
		await type(wrapper, "for the mac");
		expect(session.calls[0]?.options?.to).toBe("b");
		expect(timeline.items[0]).toMatchObject({ to: "b" });
		expect(Object.keys(timeline.items[0]?.delivery ?? {})).toEqual(["b"]);

		await wrapper.findAll("[data-test=peer]")[1]!.trigger("click");
		await type(wrapper, "for all");
		expect(session.calls[1]?.options?.to).toBeUndefined();
	});

	it("won't send while you are alone", async () => {
		const { wrapper, session } = setup();
		await wrapper.find("[data-test=composer-text]").setValue("x");
		expect(wrapper.find("[data-test=send]").attributes("aria-label")).toBe("No one else here");
		expect(session.send).not.toHaveBeenCalled();
	});

	it("says when the picked device left, and offers everyone", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper } = setup(session);
		await wrapper.findAll("[data-test=peer]")[0]!.trigger("click");

		session.state.room.peers = [{ id: "b", name: "Mac" }];
		session.state.connected = ["b"];
		await flushPromises();

		expect(wrapper.find("[data-test=composer-status]").text()).toContain("Phone left");
		await wrapper.find("[data-test=status-action]").trigger("click");
		expect(wrapper.find("[data-test=everyone]").attributes("aria-checked")).toBe("true");
	});

	it("marks a failed send and sends it again to the devices that missed it", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		session.reply(async (_paste, options) => {
			options?.onPeerProgress?.("a", 5, "sent");
			options?.onPeerProgress?.("b", 1, "failed");
			return "failed";
		});
		const { wrapper, timeline } = setup(session);

		await type(wrapper, "hello");
		expect(timeline.items[0]?.delivery?.b?.state).toBe("failed");
		expect(wrapper.find("[data-test=delivery]").text()).toBe("SENT TO 1 OF 2");

		session.reply(async (paste, options) => {
			options?.onPeerProgress?.("b", 5, "sent");
			return "sent";
		});
		await wrapper.find("[data-test=retry]").trigger("click");
		await flushPromises();

		expect(session.calls[1]?.options?.to).toBe("b");
		expect(session.calls[1]?.paste).not.toHaveProperty("file_url");
		expect(timeline.items[0]?.delivery?.b?.state).toBe("sent");
		expect(wrapper.find("[data-test=retry]").exists()).toBe(false);
	});
});

describe("RoomScreen: answers", () => {
	it("offers to send again to a device that was busy, and shows it refused meanwhile", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		session.reply(async (_paste, options) => {
			options?.onPeerProgress?.("a", 5, "arrived");
			options?.onPeerProgress?.("b", 0, "refused", "busy");
			return "sent";
		});
		const { wrapper } = setup(session);

		await type(wrapper, "hello");

		expect(wrapper.find("[data-test=delivery]").text()).toBe("SENT TO 1 OF 2");
		await wrapper.find("[data-test=retry]").trigger("click");
		await flushPromises();
		expect(session.calls[1]?.options?.to).toBe("b");
	});
});

describe("RoomScreen: timeline", () => {
	it("lists received pastes and files on their way", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session);

		timeline.addReceived({ id: "t", paste_type: "text", text_content: "hello from the phone", live_paste: true }, "a", "Phone");
		timeline.trackArrival({ id: "f", from: "b", name: "big.zip", size: 100, received: 40, done: false, failed: false });
		await flushPromises();

		expect(wrapper.text()).toContain("hello from the phone");
		expect(wrapper.find("[data-test=arrival]").text()).toContain("RECEIVING 40%");
		expect(wrapper.find("[data-test=arrival]").text()).toContain("Mac");
		expect(wrapper.find("[data-test=arrival] [role=meter]").attributes("aria-valuenow")).toBe("40");
		expect(wrapper.findAll("[data-test=arrival] [role=meter] span.on")).toHaveLength(8);
	});

	it("shows an empty board until something arrives, and counts pastes as a readout", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session);
		expect(wrapper.find("[data-test=empty-timeline]").text()).toMatch(/no pastes yet/i);
		expect(wrapper.find("[data-test=timeline-count]").text()).toBe("00");

		timeline.addReceived({ id: "t", paste_type: "text", text_content: "hi", live_paste: true }, "a", "Phone");
		await flushPromises();
		expect(wrapper.find("[data-test=empty-timeline]").exists()).toBe(false);
		expect(wrapper.find("[data-test=timeline-count]").text()).toBe("01");
	});

	it("says on the status line when a retry has nowhere to go, then clears it", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		session.reply(async (paste, options) => {
			if (options?.to) options.onPeerProgress?.(options.to, 0, "failed");
			return "failed";
		});
		const { wrapper } = setup(session);
		await type(wrapper, "hello");
		session.state.connected = [];
		await flushPromises();

		vi.useFakeTimers();
		await wrapper.find("[data-test=retry]").trigger("click");
		expect(wrapper.find("[data-test=room-notice]").text()).toBe("Not connected");

		vi.advanceTimersByTime(4000);
		await wrapper.vm.$nextTick();
		expect(wrapper.find("[data-test=room-notice]").exists()).toBe(false);
	});

	it("views an image and closes it with Escape", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session);
		timeline.addReceived(
			{ id: "i", paste_type: "image", text_content: "p.png", file_name: "p.png", file_type: "image/png", file_size: 3, file_buffer: new ArrayBuffer(3), live_paste: true },
			"a",
			"Phone",
		);
		await flushPromises();

		await wrapper.find("[data-test=view]").trigger("click");
		expect(wrapper.find("[data-test=viewer] img").attributes("src")).toMatch(/^blob:/);

		document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
		await flushPromises();
		expect(wrapper.find("[data-test=viewer]").exists()).toBe(false);
	});
});

describe("RoomScreen: layout", () => {
	const resize = async (wrapper: ReturnType<typeof setup>["wrapper"], width: number) => {
		(wrapper.vm as unknown as { width: number }).width = width;
		await flushPromises();
	};

	it("puts the devices in a rail beside the feed on wide screens, and in a strip under the header on phones", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper } = setup(session);

		await resize(wrapper, 1280);
		expect(wrapper.find("[data-test=room-rail]").exists()).toBe(true);
		expect(wrapper.find("[data-test=room-strip]").exists()).toBe(false);
		expect(wrapper.find("[data-test=stage]").exists()).toBe(false);

		await resize(wrapper, 390);
		expect(wrapper.find("[data-test=room-strip]").exists()).toBe(true);
		expect(wrapper.find("[data-test=room-rail]").exists()).toBe(false);
		expect(wrapper.findAll("[data-test=peer]").map((p) => p.attributes("title"))).toEqual(["Phone", "Mac"]);
	});

	it("opens the add-a-device dialog from the add slot", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper } = setup(session);
		await wrapper.find("[data-test=add-slot]").trigger("click");
		expect(wrapper.find("[data-test=add-dialog] [data-test=pairing]").exists()).toBe(true);
	});

	it("keeps Tab inside the open board", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper } = setup(session);
		await resize(wrapper, 1280);
		await wrapper.find("[data-test=open-board]").trigger("click");
		await flushPromises();
		const close = wrapper.find<HTMLElement>("[data-test=board-close]").element;
		const panel = wrapper.find<HTMLElement>("[data-test=board-panel]").element;
		const controls = panel.querySelectorAll<HTMLElement>("button:not([disabled]), [tabindex]:not([tabindex='-1'])");
		controls[controls.length - 1]!.focus();

		document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));

		expect(document.activeElement).toBe(close);
	});

	it.each([1280, 390])("opens the whole board at %ipx, picks from it, and closes with Escape back to the button", async (width) => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper } = setup(session);
		await resize(wrapper, width);

		const opener = wrapper.find("[data-test=open-board]");
		(opener.element as HTMLElement).focus();
		await opener.trigger("click");
		const panel = wrapper.find("[data-test=board-panel]");
		expect(panel.attributes("role")).toBe("dialog");
		expect(panel.find("[data-test=stage]").exists()).toBe(true);

		await panel.findAll("[data-test=peer]")[1]!.trigger("click");
		expect(wrapper.find("[data-test=board-panel] [data-test=everyone]").attributes("aria-checked")).toBe("false");

		document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
		await flushPromises();
		expect(wrapper.find("[data-test=board-panel]").exists()).toBe(false);
		expect(document.activeElement).toBe(wrapper.find("[data-test=open-board]").element);
		// The pick stays: the strip or rail shows the Mac chosen.
		expect(wrapper.findAll("[data-test=peer]")[1]!.attributes("aria-checked")).toBe("true");
	});

	it("keeps the draft when the layout switches between compact and expanded", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper } = setup(session);
		await wrapper.find("[data-test=composer-text]").setValue("draft");

		const vm = wrapper.vm as unknown as { width: number };
		vm.width = vm.width >= 840 ? 500 : 1000;
		await flushPromises();

		expect(wrapper.findAll("[data-test=composer]")).toHaveLength(1);
		expect((wrapper.find("[data-test=composer-text]").element as HTMLTextAreaElement).value).toBe("draft");
	});
});
