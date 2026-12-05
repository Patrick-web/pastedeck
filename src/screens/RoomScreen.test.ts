import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { reactive } from "vue";
import RoomScreen from "./RoomScreen.vue";
import { createTimeline } from "../timeline/timeline";
import { fakeUrls } from "../test/fakes";
import { ICONS } from "../ui/icons";
import { appInstaller } from "../pwa/installer";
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

describe("RoomScreen: a device that can't be reached", () => {
	function stuck() {
		const session = fakeSession();
		session.state.room.peers = [
			{ id: "a", name: "Phone" },
			{ id: "b", name: "Tidy Dolphin" },
		];
		session.state.connected = ["a"];
		session.state.unreachable = { b: "failed" };
		return setup(session);
	}

	it("stops saying Connecting once the link gave up, and says so instead", () => {
		const { wrapper } = stuck();
		expect(wrapper.find("[data-test=room-led]").attributes("data-state") ?? "").not.toBe("connecting");
		expect(wrapper.find("[data-test=status-strip]").text()).toContain("1 can't connect");
		expect(wrapper.find("[data-test=status-strip]").text()).not.toContain("connecting");
		expect(wrapper.text()).not.toContain("Connecting to Tidy Dolphin");
	});

	it("tries every device it gave up on again when asked", async () => {
		const { wrapper, session } = stuck();
		await wrapper.find("[data-test=retry-peers]").trigger("click");
		expect(session.retryPeer).toHaveBeenCalledWith("b");
		expect(session.retryPeer).toHaveBeenCalledTimes(1);
	});

	it("says it can't reach the only other device, rather than connecting", () => {
		const session = fakeSession();
		session.state.room.peers = [{ id: "b", name: "Tidy Dolphin" }];
		session.state.unreachable = { b: "no-relay" };
		const { wrapper } = setup(session);
		expect(wrapper.text()).toContain("Can't reach Tidy Dolphin");
		expect(wrapper.text()).not.toContain("Connecting to");
	});
});

describe("RoomScreen: first paint", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("lays out for its real width straight away, not the phone layout first", async () => {
		vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} });
		vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 1440, height: 900 } as DOMRect);
		const { wrapper } = setup();
		await flushPromises();
		expect(wrapper.find("[data-test=room-screen]").classes()).toContain("expanded");
	});
});

describe("RoomScreen: header", () => {
	it("shows a chosen name as its words, with any number of them", () => {
		const { wrapper } = setup(undefined, { code: "gdg-ke-2027-café-x" });
		const header = wrapper.find("[data-test=room-code]");

		expect(header.text()).toBe("gdg-ke-2027-café-x");
		expect(header.attributes("title")).toBe("gdg ke 2027 café x");
	});

	it("sets a long name smaller, so all six words fit on a phone", () => {
		const long = setup(undefined, { code: "northwind-holdings-quarterly-engineering-offsite-reykjavík" }).wrapper;
		expect(long.find("[data-test=room-code]").classes()).toContain("long");
		const short = setup(undefined, { code: "maple-river-tiger-cloud" }).wrapper;
		expect(short.find("[data-test=room-code]").classes()).not.toContain("long");
	});

	it("keeps the status words apart from Try now, so a long status can't push it off", () => {
		const { wrapper } = setup(fakeSession({ status: "reconnecting", offline: true }));
		const status = wrapper.find("[data-test=room-status]");
		expect(status.find(".st-text").exists()).toBe(true);
		expect(status.find(".st-text [data-test=retry-now]").exists()).toBe(false);
	});

	it("shows the room code and who is here", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		session.state.relayed = ["b"];
		const { wrapper } = setup(session);

		expect(wrapper.find("[data-test=room-code]").text()).toBe("maple-river-tiger-cloud");
		expect(wrapper.find("[data-test=room-status]").text()).toBe("Relay 03 devices · 01 relayed");
		expect(wrapper.find("[data-test=room-led]").attributes("data-state")).toBe("relay");
		expect(wrapper.findAll("[data-test=room-strip] [data-test=peer]").map((p) => p.attributes("title"))).toEqual(["Phone", "Mac"]);
	});

	it("keeps the header to the name and Add device; the status lives in the strip along the bottom", () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper } = setup(session);
		const header = wrapper.find("[data-test=room-header]");

		expect(header.find("[data-test=room-status]").exists()).toBe(false);
		expect(header.find("[data-test=open-settings]").exists()).toBe(false);
		expect(header.find("[data-test=leave-room]").exists()).toBe(false);
		expect(header.text()).not.toMatch(/^room/i);
		expect(header.find("[data-test=add-device]").exists()).toBe(false);
		expect(wrapper.find("[data-test=status-strip] [data-test=room-status]").exists()).toBe(true);
	});

	it("puts Settings and Leave room at the bottom of the rail on wide screens", async () => {
		const { wrapper } = setup();
		(wrapper.vm as unknown as { width: number }).width = 1280;
		await flushPromises();
		const foot = wrapper.find("[data-test=rail-foot]");

		expect(foot.find("[data-test=open-settings]").text()).toBe("Settings");
		expect(foot.find("[data-test=leave-room]").text()).toBe("Leave room");
		expect(foot.find("[data-test=leave-room] path").attributes("d")).toBe(ICONS.leave);
		await foot.find("[data-test=leave-room]").trigger("click");
		await foot.find("[data-test=open-settings]").trigger("click");
		expect(wrapper.emitted("leave")).toHaveLength(1);
		expect(wrapper.emitted("settings")).toHaveLength(1);
	});

	it("puts Settings and Leave room in a small menu on phones, closed with Escape", async () => {
		const { wrapper } = setup();
		(wrapper.vm as unknown as { width: number }).width = 390;
		await flushPromises();
		expect(wrapper.find("[data-test=rail-foot]").exists()).toBe(false);
		expect(wrapper.find("[data-test=open-settings]").exists()).toBe(false);

		const menuBtn = wrapper.find("[data-test=room-menu]");
		await menuBtn.trigger("click");
		expect(menuBtn.attributes("aria-expanded")).toBe("true");
		const menu = wrapper.find("[data-test=room-menu-list]");
		expect(menu.find("[data-test=open-settings]").text()).toBe("Settings");
		await menu.find("[data-test=open-settings]").trigger("click");
		expect(wrapper.emitted("settings")).toHaveLength(1);
		expect(wrapper.find("[data-test=room-menu-list]").exists()).toBe(false);

		await menuBtn.trigger("click");
		document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
		await flushPromises();
		expect(wrapper.find("[data-test=room-menu-list]").exists()).toBe(false);

		await menuBtn.trigger("click");
		await wrapper.find("[data-test=room-menu-list] [data-test=leave-room]").trigger("click");
		expect(wrapper.emitted("leave")).toHaveLength(1);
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
		await wrapper.find("[data-test=add-slot]").trigger("click");
		expect(wrapper.find("[data-test=add-dialog] [data-test=pairing]").exists()).toBe(true);
	});

	it("opens the add-a-device dialog once others are here", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper } = setup(session);

		await wrapper.find("[data-test=add-slot]").trigger("click");

		expect(wrapper.find("[data-test=add-dialog] [data-test=pairing]").exists()).toBe(true);
		expect(wrapper.find("[data-test=add-dialog] [data-test=pair-status]").text()).toBe("3 devices here");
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
		expect(wrapper.find("[data-test=status-strip] [data-test=retry-now]").exists()).toBe(true);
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

	it("says it is connecting in the status strip, with no separate banner", async () => {
		vi.useFakeTimers();
		const { wrapper } = setup(fakeSession({ status: "connecting" }));
		expect(wrapper.find("[data-test=room-status]").text()).toBe("Connecting");
		expect(wrapper.find("[data-test=room-led]").attributes("data-state")).toBe("connecting");

		vi.advanceTimersByTime(5000);
		await wrapper.vm.$nextTick();
		expect(wrapper.find("[data-test=room-banner]").exists()).toBe(false);
	});

	it("says the room is full in the status strip", () => {
		const { wrapper } = setup(fakeSession({ status: "full" }));
		expect(wrapper.find("[data-test=status-strip] [data-test=room-status]").text()).toMatch(/room full/i);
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
		// Once it got there, the card stays quiet (the delivery line is only for sending or failures).
		expect(wrapper.find("[data-test=paste-card] [data-test=delivery]").exists()).toBe(false);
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

	it("shows the board with every device until something is sent or arrives", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session);
		await flushPromises();
		const board = wrapper.find("[data-test=empty-board]");
		expect(board.find("[data-test=stage]").exists()).toBe(true);
		expect(board.text()).toContain("PHONE");
		expect(board.text()).toContain("MAC");

		timeline.addReceived({ id: "t", paste_type: "text", text_content: "hi", live_paste: true }, "a", "Phone");
		await flushPromises();
		expect(wrapper.find("[data-test=empty-board]").exists()).toBe(false);
	});

	it("says in one line what to do until something arrives, with no count heading", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session);
		const empty = wrapper.find("[data-test=empty-timeline]");
		expect(empty.element.tagName).toBe("P");
		expect(empty.text()).toBe("Paste or type below to send it to your other devices.");
		expect(wrapper.find("[data-test=timeline-count]").exists()).toBe(false);

		timeline.addReceived({ id: "t", paste_type: "text", text_content: "hi", live_paste: true }, "a", "Phone");
		await flushPromises();
		expect(wrapper.find("[data-test=empty-timeline]").exists()).toBe(false);
	});

	it("shows the delivery line only while a paste is on its way or failed, not once it got there", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		let finish: (() => void) | undefined;
		session.reply((_paste, options) => {
			for (const id of session.state.connected) options?.onPeerProgress?.(id, 2, "sending");
			return new Promise((resolve) => {
				finish = () => {
					for (const id of session.state.connected) options?.onPeerProgress?.(id, 5, "arrived");
					resolve("sent");
				};
			});
		});
		const { wrapper } = setup(session);
		await type(wrapper, "on its way");
		expect(wrapper.find("[data-test=delivery]").exists()).toBe(true);

		finish?.();
		await flushPromises();
		expect(wrapper.find("[data-test=delivery]").exists()).toBe(false);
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

	it("names the sender only when it changes, however far apart the pastes are", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session);
		const now = Date.now();
		timeline.addReceived({ id: "1", paste_type: "text", text_content: "one", live_paste: true }, "a", "Phone", now - 60 * 60_000);
		timeline.addReceived({ id: "2", paste_type: "text", text_content: "two", live_paste: true }, "a", "Phone", now);
		timeline.addReceived({ id: "3", paste_type: "text", text_content: "three", live_paste: true }, "b", "Mac", now);
		await flushPromises();

		expect(wrapper.findAll("[data-test=sender]").map((x) => x.text())).toEqual(["Phone", "Mac"]);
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
		expect(wrapper.find("[data-test=board-panel]").exists()).toBe(false);

		await resize(wrapper, 390);
		expect(wrapper.find("[data-test=room-strip]").exists()).toBe(true);
		expect(wrapper.find("[data-test=room-rail]").exists()).toBe(false);
		expect(wrapper.findAll("[data-test=room-strip] [data-test=peer]").map((p) => p.attributes("title"))).toEqual(["Phone", "Mac"]);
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

describe("RoomScreen: installing", () => {
	beforeEach(() => localStorage.removeItem("pd-install"));
	afterEach(() => {
		appInstaller().state.method = "none";
		document.body.innerHTML = "";
	});

	it("in Nearby, doesn't count a paste still waiting to be allowed", async () => {
		appInstaller().state.method = "prompt";
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session, { code: "nearby", nearby: true, deviceName: "Amber Fox" });
		timeline.addReceived({ id: "t", paste_type: "text", text_content: "hi", live_paste: true }, "a", "Phone");
		await flushPromises();
		expect(wrapper.find("[data-test=install-nudge]").exists()).toBe(false);

		await wrapper.find("[data-test=allow-sender]").trigger("click");
		expect(wrapper.find("[data-test=install-nudge]").exists()).toBe(true);
	});

	it("suggests installing only once something has arrived, and Not now puts it away", async () => {
		appInstaller().state.method = "prompt";
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session);
		expect(wrapper.find("[data-test=install-nudge]").exists()).toBe(false);

		timeline.addReceived({ id: "t", paste_type: "text", text_content: "hi", live_paste: true }, "a", "Phone");
		await flushPromises();
		expect(wrapper.find("[data-test=install-nudge]").exists()).toBe(true);

		await wrapper.find("[data-test=nudge-dismiss]").trigger("click");
		expect(wrapper.find("[data-test=install-nudge]").exists()).toBe(false);
		expect(JSON.parse(localStorage.getItem("pd-install") ?? "{}").dismissals).toBe(1);
	});

	it("doesn't pop in later on its own: it waits for the next paste, which moves the feed anyway", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session);
		timeline.addReceived({ id: "t", paste_type: "text", text_content: "hi", live_paste: true }, "a", "Phone");
		await flushPromises();
		appInstaller().state.method = "prompt";
		await flushPromises();
		expect(wrapper.find("[data-test=install-nudge]").exists()).toBe(false);

		timeline.addReceived({ id: "u", paste_type: "text", text_content: "again", live_paste: true }, "a", "Phone");
		await flushPromises();
		expect(wrapper.find("[data-test=install-nudge]").exists()).toBe(true);
	});

	it("shows the Add to Home Screen steps on iPhone, with the room's link to copy", async () => {
		appInstaller().state.method = "ios";
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session);
		timeline.addReceived({ id: "t", paste_type: "text", text_content: "hi", live_paste: true }, "a", "Phone");
		await flushPromises();

		await wrapper.find("[data-test=nudge-install]").trigger("click");
		await flushPromises();
		const dialog = wrapper.find("[data-test=install-dialog]");
		expect(dialog.text()).toContain("Add to Home Screen");
		expect(dialog.find("[data-test=copy-room-link]").exists()).toBe(true);
	});

	it("puts what another app shared into the composer", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper } = setup(session, { shared: { text: "shared text", files: [] } });
		await flushPromises();
		expect((wrapper.find("[data-test=composer-text]").element as HTMLTextAreaElement).value).toBe("shared text");
		expect(wrapper.emitted("shared-taken")).toHaveLength(1);
	});
});

describe("RoomScreen: Nearby", () => {
	const text = (text_content: string): Paste => ({ id: crypto.randomUUID(), live_paste: true, paste_type: "text", text_content });
	const nearby = (session = fakeSession()) => setup(session, { code: "nearby", nearby: true, deviceName: "Amber Fox" });
	const strangers = (session: ReturnType<typeof fakeSession>) => {
		session.state.room.peers = [
			{ id: "a", name: "Quiet Owl", kind: "phone" },
			{ id: "b", name: "Lucky Seal", kind: "computer" },
		];
		session.state.connected = ["a", "b"];
	};

	it("is titled Nearby and says what this device is called here, with no room words", () => {
		const { wrapper } = nearby();
		expect(wrapper.find("[data-test=nearby-title]").text()).toBe("Nearby");
		expect(wrapper.find("[data-test=nearby-self]").text()).toContain("Amber Fox");
		expect(wrapper.find("[data-test=room-code]").exists()).toBe(false);
	});

	it("explains how to add a device while alone: the same Wi-Fi, and a QR code for Nearby", () => {
		const { wrapper } = nearby();
		const help = wrapper.find("[data-test=nearby-help]");
		expect(help.text()).toContain("same Wi-Fi");
		expect(help.find("[data-test=pair-qr]").attributes("aria-label")).toContain("Nearby");
		expect(wrapper.find("[data-test=pair-words]").exists()).toBe(false);
	});

	it("shows it's listening for devices on the board while alone, not in the card", () => {
		const { wrapper } = nearby();
		expect(wrapper.find("[data-test=listening]").text()).toBe("Listening");
		expect(wrapper.find("[data-test=nearby-help]").text()).not.toContain("Looking");
		expect(wrapper.find("[data-test=room-pairing] .pd-pads").exists()).toBe(false);
	});

	it("explains the same from Add device", async () => {
		const session = fakeSession();
		strangers(session);
		const { wrapper } = nearby(session);
		await wrapper.find("[data-test=add-slot]").trigger("click");
		expect(wrapper.find("[data-test=add-dialog] [data-test=nearby-help]").exists()).toBe(true);
	});

	it("keeps another device's pastes back until you allow it, then shows them and what it sends later", async () => {
		const session = fakeSession();
		strangers(session);
		const { wrapper, timeline } = nearby(session);
		timeline.addReceived(text("hello from the owl"), "a", "Quiet Owl");
		timeline.addReceived(text("second"), "a", "Quiet Owl");
		await flushPromises();

		expect(wrapper.text()).not.toContain("hello from the owl");
		const request = wrapper.find("[data-test=nearby-request]");
		expect(request.text()).toMatch(/Quiet Owl [AB] wants to send you 2 things/);

		await request.find("[data-test=allow-sender]").trigger("click");
		expect(wrapper.text()).toContain("hello from the owl");
		expect(wrapper.find("[data-test=nearby-request]").exists()).toBe(false);
		timeline.addReceived(text("third"), "a", "Quiet Owl");
		await flushPromises();
		expect(wrapper.text()).toContain("third");
	});

	it("hides everything from a device you block, now and later", async () => {
		const session = fakeSession();
		strangers(session);
		const { wrapper, timeline } = nearby(session);
		timeline.addReceived(text("spam"), "b", "Lucky Seal");
		await flushPromises();
		expect(wrapper.find("[data-test=nearby-request]").text()).toMatch(/Lucky Seal [AB] wants to send you 1 thing/);

		await wrapper.find("[data-test=block-sender]").trigger("click");
		timeline.addReceived(text("more spam"), "b", "Lucky Seal");
		await flushPromises();
		expect(wrapper.text()).not.toContain("spam");
		expect(wrapper.find("[data-test=nearby-request]").exists()).toBe(false);
	});

	it("asks for each device separately, and always shows your own pastes", async () => {
		const session = fakeSession();
		strangers(session);
		const { wrapper, timeline } = nearby(session);
		timeline.addReceived(text("owl"), "a", "Quiet Owl");
		timeline.addReceived(text("seal"), "b", "Lucky Seal");
		timeline.addOwn(text("mine"), "everyone", ["a", "b"]);
		await flushPromises();
		expect(wrapper.findAll("[data-test=nearby-request]")).toHaveLength(2);
		expect(wrapper.text()).toContain("mine");
	});

	it("shows a code from each device's id, which a copycat can't take, next to its name", async () => {
		const session = fakeSession({ selfId: "Zq81xxxxxxxxxxxxxxxxxx" });
		session.state.room.peers = [
			{ id: "Ab12aaaaaaaaaaaaaaaaaa", name: "Amber Fox" },
			{ id: "Cd34bbbbbbbbbbbbbbbbbb", name: "Amber Fox" },
		];
		session.state.connected = ["Ab12aaaaaaaaaaaaaaaaaa", "Cd34bbbbbbbbbbbbbbbbbb"];
		const { wrapper, timeline } = nearby(session);
		timeline.addReceived(text("one"), "Ab12aaaaaaaaaaaaaaaaaa", "Amber Fox");
		timeline.addReceived(text("two"), "Cd34bbbbbbbbbbbbbbbbbb", "Amber Fox");
		await flushPromises();

		expect(wrapper.find("[data-test=nearby-self]").text()).toContain("ZQ81");
		const cards = wrapper.findAll("[data-test=nearby-request]").map((c) => c.text());
		expect(cards[0]).toContain("AB12");
		expect(cards[1]).toContain("CD34");
	});

	it("doesn't show the board activity from a device you haven't allowed", async () => {
		const session = fakeSession();
		strangers(session);
		const { wrapper, timeline } = nearby(session);
		timeline.addReceived(text("owl"), "a", "Quiet Owl");
		await flushPromises();
		const strip = wrapper.findComponent({ name: "RoomStrip" });
		expect((strip.props("items") as unknown[]).length).toBe(0);
		await wrapper.find("[data-test=allow-sender]").trigger("click");
		expect((strip.props("items") as unknown[]).length).toBe(1);
	});

	describe("auto-allow", () => {
		beforeEach(() => localStorage.removeItem("pd-near-auto"));

		it("is off at first; turning it on shows what was waiting and what comes later, and is remembered", async () => {
			const session = fakeSession();
			strangers(session);
			const { wrapper, timeline } = nearby(session);
			const toggle = wrapper.find<HTMLInputElement>("[data-test=auto-allow]");
			expect(toggle.element.checked).toBe(false);
			timeline.addReceived(text("owl"), "a", "Quiet Owl");
			await flushPromises();
			expect(wrapper.find("[data-paste]").exists()).toBe(false);

			await toggle.setValue(true);
			await flushPromises();
			expect(wrapper.find("[data-test=nearby-request]").exists()).toBe(false);
			expect(wrapper.find("[data-paste]").text()).toContain("owl");
			timeline.addReceived(text("seal says hi"), "b", "Lucky Seal");
			await flushPromises();
			expect(wrapper.text()).toContain("seal says hi");
			expect(localStorage.getItem("pd-near-auto")).toBe("1");

			const again = nearby(fakeSession());
			expect(again.wrapper.find<HTMLInputElement>("[data-test=auto-allow]").element.checked).toBe(true);
		});

		it("still hides a device you blocked", async () => {
			const session = fakeSession();
			strangers(session);
			const { wrapper, timeline } = nearby(session);
			timeline.addReceived(text("spam"), "b", "Lucky Seal");
			await flushPromises();
			await wrapper.find("[data-test=block-sender]").trigger("click");
			await wrapper.find("[data-test=auto-allow]").setValue(true);
			timeline.addReceived(text("more spam"), "b", "Lucky Seal");
			await flushPromises();
			expect(wrapper.text()).not.toContain("spam");
		});

		it("isn't offered in a room", () => {
			const { wrapper } = setup();
			expect(wrapper.find("[data-test=auto-allow]").exists()).toBe(false);
		});
	});

	it("shows a room's pastes straight away, as before", async () => {
		const session = fakeSession();
		phoneAndMac(session);
		const { wrapper, timeline } = setup(session);
		timeline.addReceived(text("room paste"), "a", "Phone");
		await flushPromises();
		expect(wrapper.text()).toContain("room paste");
		expect(wrapper.find("[data-test=nearby-request]").exists()).toBe(false);
	});
});
