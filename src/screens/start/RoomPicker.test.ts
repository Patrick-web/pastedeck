import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { isRoomCode } from "../../../shared/roomCode";
import RoomPicker from "./RoomPicker.vue";

const device = vi.hoisted(() => ({ canScan: false }));
vi.mock("../../scan/camera", () => ({ canScan: () => device.canScan }));
afterEach(() => (device.canScan = false));

/** Type into a WordInput's box, as a keyboard would. */
async function type(wrapper: ReturnType<typeof mount>, scope: string, text: string) {
	const input = wrapper.find<HTMLInputElement>(`[data-test=${scope}] [data-test=word-draft]`);
	input.element.value = text;
	await input.trigger("input");
}
async function enter(wrapper: ReturnType<typeof mount>, scope: string) {
	await wrapper.find(`[data-test=${scope}] [data-test=word-draft]`).trigger("keydown", { key: "Enter" });
}
const words = (wrapper: ReturnType<typeof mount>, scope: string) =>
	wrapper.findAll(`[data-test=${scope}] [data-test=word] .text`).map((w) => w.text());

const joined = (wrapper: ReturnType<typeof mount>) => (wrapper.emitted("join") ?? []).map(([code]) => code);

/** Mount the start screen with one of the three ways in picked. */
async function on(way: "nearby" | "room" | "event", props: Record<string, unknown> = {}) {
	const wrapper = mount(RoomPicker, { props });
	if (way !== "nearby") await wrapper.find(`[data-test=way-${way}]`).trigger("click");
	return wrapper;
}

describe("RoomPicker: layout", () => {
	it("has the app's logo and name in the header, and Settings", async () => {
		const wrapper = mount(RoomPicker);
		const header = wrapper.find("[data-test=start-header]");
		expect(header.find("img.logo").exists()).toBe(true);
		expect(header.find("h1").text()).toBe("Paste Deck");
		await header.find("[data-test=open-settings]").trigger("click");
		expect(wrapper.emitted("settings")).toHaveLength(1);
	});

	it("offers three ways in as tabs, Nearby first and picked", () => {
		const tabs = mount(RoomPicker).findAll("[role=tab]");
		expect(tabs.map((t) => t.attributes("data-test"))).toEqual(["way-nearby", "way-room", "way-event"]);
		expect(tabs.map((t) => t.text())).toEqual(["Nearby", "Room", "Events"]);
		expect(tabs.map((t) => t.attributes("aria-selected"))).toEqual(["true", "false", "false"]);
	});

	it("shows the picked way's panel, titled, and only that one", async () => {
		const wrapper = await on("room");
		expect(wrapper.find("[data-test=way-room]").attributes("aria-selected")).toBe("true");
		expect(wrapper.find("[role=tabpanel] h2").text()).toBe("Room");
		expect(wrapper.find("[data-test=open-nearby]").exists()).toBe(false);
		expect(wrapper.find("[data-test=create-room]").exists()).toBe(true);
	});

	it("moves between the tabs with the arrow keys", async () => {
		const wrapper = mount(RoomPicker, { attachTo: document.body });
		await wrapper.find("[data-test=way-nearby]").trigger("keydown", { key: "ArrowRight" });
		expect(wrapper.find("[data-test=way-room]").attributes("aria-selected")).toBe("true");
		expect(document.activeElement).toBe(wrapper.find("[data-test=way-room]").element);
		await wrapper.find("[data-test=way-room]").trigger("keydown", { key: "ArrowLeft" });
		await wrapper.find("[data-test=way-nearby]").trigger("keydown", { key: "ArrowLeft" });
		expect(wrapper.find("[data-test=way-event]").attributes("aria-selected")).toBe("true");
		wrapper.unmount();
	});

	it("draws the lanes from this device to each way as decoration, lighting the picked one", async () => {
		const wrapper = mount(RoomPicker);
		const board = wrapper.find("[data-test=start-board]");
		expect(board.attributes("aria-hidden")).toBe("true");
		expect(wrapper.findAll("[data-test=lane].live")).toHaveLength(1);
		expect(wrapper.find("[data-test=lane].live").attributes("data-way")).toBe("nearby");
		await wrapper.find("[data-test=way-event]").trigger("click");
		expect(wrapper.find("[data-test=lane].live").attributes("data-way")).toBe("event");
	});
	it("hides the bottom bar of ways while a name is being typed, so the keyboard doesn't push it over the field", async () => {
		const wrapper = await on("room", { lastRoom: "maple-river" });
		const bar = () => wrapper.find(".board-col").classes();
		expect(bar()).not.toContain("typing");
		const box = wrapper.find("[data-test=room-code-input] [data-test=word-draft]");
		await box.trigger("focusin");
		expect(bar()).toContain("typing");
		// Moving from one word box to the next keeps it hidden
		await box.trigger("focusout", { relatedTarget: box.element });
		expect(bar()).toContain("typing");
		// A button isn't typing: the bar comes back
		await box.trigger("focusout", { relatedTarget: wrapper.find("[data-test=join]").element });
		expect(bar()).not.toContain("typing");
		await box.trigger("focusin");
		await box.trigger("focusout");
		expect(bar()).not.toContain("typing");
	});
	it("brings the bar back when the keyboard closes without the box losing focus, and hides it when it opens again", async () => {
		const height = (h: number) => {
			Object.defineProperty(window, "innerHeight", { value: h, configurable: true });
			window.dispatchEvent(new Event("resize"));
		};
		height(800);
		const wrapper = mount(RoomPicker, { attachTo: document.body });
		await wrapper.find("[data-test=way-room]").trigger("click");
		const bar = () => wrapper.find(".board-col").classes();
		const box = wrapper.find<HTMLInputElement>("[data-test=room-code-input] [data-test=word-draft]");
		box.element.focus();
		await flushPromises();
		expect(bar()).toContain("typing");
		height(450); // keyboard up
		await flushPromises();
		expect(bar()).toContain("typing");
		height(800); // Android's back gesture: keyboard down, box still focused
		await flushPromises();
		expect(bar()).not.toContain("typing");
		height(450); // tapped the box again
		await flushPromises();
		expect(bar()).toContain("typing");
		wrapper.unmount();
	});
});

describe("RoomPicker: Nearby", () => {
	it("explains Nearby and opens it", async () => {
		const wrapper = mount(RoomPicker);
		expect(wrapper.text()).toContain("same Wi-Fi");
		await wrapper.find("[data-test=open-nearby]").trigger("click");
		expect(wrapper.emitted("nearby")).toHaveLength(1);
	});
});

describe("RoomPicker: rooms", () => {
	it("creates a new room with random words you can keep with Enter", async () => {
		const wrapper = await on("room");

		await wrapper.find("[data-test=create-room]").trigger("click");
		const suggested = words(wrapper, "new-name");
		expect(isRoomCode(suggested.join("-"))).toBe(true);
		await enter(wrapper, "new-name");

		expect(joined(wrapper)).toEqual([suggested.join("-")]);
	});

	it("rolls new random words on the random key", async () => {
		const wrapper = await on("room");
		await wrapper.find("[data-test=create-room]").trigger("click");
		const first = words(wrapper, "new-name").join("-");

		let rolled = first;
		for (let i = 0; i < 5 && rolled === first; i++) {
			await wrapper.find("[data-test=reroll]").trigger("click");
			rolled = words(wrapper, "new-name").join("-");
		}

		expect(rolled).not.toBe(first);
		expect(isRoomCode(rolled)).toBe(true);
	});

	it("creates a room with a name you choose, normalized", async () => {
		const wrapper = await on("room");
		await wrapper.find("[data-test=create-room]").trigger("click");

		await type(wrapper, "new-name", "GDG-KE-2027-Speaker1");
		await wrapper.find("[data-test=new-name-form]").trigger("submit");

		expect(joined(wrapper)).toEqual(["gdg-ke-2027-speaker1"]);
	});

	it("hides the random-words hint once you type your own, and brings it back with new random words", async () => {
		const wrapper = await on("room");
		await wrapper.find("[data-test=create-room]").trigger("click");
		expect(wrapper.find("[data-test=name-hint]").exists()).toBe(true);

		await type(wrapper, "new-name", "mine");
		expect(wrapper.find("[data-test=name-hint]").exists()).toBe(false);

		await wrapper.find("[data-test=reroll]").trigger("click");
		expect(wrapper.find("[data-test=name-hint]").exists()).toBe(true);
	});

	it("goes back from naming with Cancel", async () => {
		const wrapper = await on("room");
		await wrapper.find("[data-test=create-room]").trigger("click");
		await wrapper.find("[data-test=cancel-name]").trigger("click");
		expect(wrapper.find("[data-test=new-name-form]").exists()).toBe(false);
		expect(wrapper.find("[data-test=create-room]").exists()).toBe(true);
	});

	it("joins a room by any name, from a pasted link too", async () => {
		const wrapper = await on("room");
		await wrapper
			.find("[data-test=room-code-input] [data-test=word-draft]")
			.trigger("paste", { clipboardData: { getData: () => "https://pastedeck.example/#GDG-KE-caf%C3%A9" } });

		await wrapper.find("[data-test=join-form]").trigger("submit");

		expect(joined(wrapper)).toEqual(["gdg-ke-café"]);
	});

	it("joins a room from the code someone typed", async () => {
		const wrapper = await on("room");

		await type(wrapper, "room-code-input", "  Maple river TIGER cloud ");
		await enter(wrapper, "room-code-input");

		expect(joined(wrapper)).toEqual(["maple-river-tiger-cloud"]);
	});

	it("makes Join the primary key once a code is typed, and New room the main key until then", async () => {
		const wrapper = await on("room");
		const join = () => wrapper.find("[data-test=join]");
		expect(join().classes()).not.toContain("primary");
		expect(wrapper.find("[data-test=create-room]").classes()).toContain("primary");

		await type(wrapper, "room-code-input", "maple");

		expect(join().classes()).toContain("primary");
	});

	it("explains when the name isn't valid", async () => {
		const wrapper = await on("room");

		await enter(wrapper, "room-code-input");
		expect(wrapper.find("[data-test=room-code-error]").text()).toMatch(/1 to 6 words/i);

		await type(wrapper, "room-code-input", "a#b ");
		await wrapper.find("[data-test=join-form]").trigger("submit");

		expect(joined(wrapper)).toEqual([]);
		expect(wrapper.find("[data-test=room-code-error]").exists()).toBe(true);
	});

	it("offers to rejoin the last room, whichever way is picked, and only when there is one", async () => {
		expect(mount(RoomPicker).find("[data-test=rejoin]").exists()).toBe(false);
		const wrapper = mount(RoomPicker, { props: { lastRoom: "maple-river-tiger-cloud" } });

		expect(wrapper.find("[data-test=rejoin]").text()).toContain("maple river tiger cloud");
		await wrapper.find("[data-test=way-event]").trigger("click");
		await wrapper.find("[data-test=rejoin]").trigger("click");

		expect(joined(wrapper)).toEqual(["maple-river-tiger-cloud"]);
	});
});

describe("RoomPicker: events", () => {
	it("joins an event by its name, straight from the Events tab", async () => {
		const wrapper = await on("event");

		await type(wrapper, "event-name-input", "GDG KE 2027 SPEAKER1 ");
		await enter(wrapper, "event-name-input");

		expect(wrapper.emitted("joinEvent")).toEqual([["gdg-ke-2027-speaker1"]]);
		expect(joined(wrapper)).toEqual([]);
	});

	it("joins an event from a pasted event link", async () => {
		const wrapper = await on("event");
		await wrapper
			.find("[data-test=event-name-input] [data-test=word-draft]")
			.trigger("paste", { clipboardData: { getData: () => "https://pastedeck.example/#e=gdg-ke" } });

		await wrapper.find("[data-test=join-event-form]").trigger("submit");

		expect(wrapper.emitted("joinEvent")).toEqual([["gdg-ke"]]);
	});

	it("explains when an event name isn't valid", async () => {
		const wrapper = await on("event");

		await wrapper.find("[data-test=join-event-form]").trigger("submit");

		expect(wrapper.find("[data-test=event-name-error]").text()).toMatch(/1 to 6 words/);
		expect(wrapper.emitted("joinEvent")).toBeUndefined();
	});

	it("hosts an event under random words or a name you choose", async () => {
		const wrapper = await on("event");

		await wrapper.find("[data-test=host-event]").trigger("click");
		const suggested = words(wrapper, "new-name");
		expect(isRoomCode(suggested.join("-"))).toBe(true);
		await type(wrapper, "new-name", "GDG KE 2027 ");
		await enter(wrapper, "new-name");

		expect(wrapper.emitted("hostEvent")).toEqual([["gdg-ke-2027"]]);
		expect(joined(wrapper)).toEqual([]);
	});

	it("shows why an event couldn't be created, on the Events tab", () => {
		const wrapper = mount(RoomPicker, { props: { hostError: "Couldn't create the event." } });

		expect(wrapper.find("[data-test=way-event]").attributes("aria-selected")).toBe("true");
		expect(wrapper.find("[data-test=host-error]").text()).toBe("Couldn't create the event.");
	});

	it("links the acceptable-use rules on the Events tab", async () => {
		const link = (await on("event")).find("[data-test=acceptable-use]");
		expect(link.attributes("href")).toBe("/acceptable-use.html");
		expect(link.text()).toBe("Read acceptable use");
	});
});

describe("RoomPicker: opened from a shortcut or a share", () => {
	it("starts naming a new room or event straight away, on its tab", async () => {
		const room = mount(RoomPicker, { props: { startWith: "room" } });
		await flushPromises();
		expect(room.find("[data-test=way-room]").attributes("aria-selected")).toBe("true");
		expect(room.find("[data-test=new-name-form]").exists()).toBe(true);
		expect(room.find("[data-test=name-go]").text()).toBe("Open");
		const event = mount(RoomPicker, { props: { startWith: "event" } });
		await flushPromises();
		expect(event.find("[data-test=way-event]").attributes("aria-selected")).toBe("true");
		expect(event.find("[data-test=name-go]").text()).toBe("Host");
	});

	it("says where something shared will go", () => {
		const wrapper = mount(RoomPicker, { props: { note: "Pick a room to send what you shared." } });
		expect(wrapper.find("[data-test=start-note]").text()).toBe("Pick a room to send what you shared.");
	});
});

describe("RoomPicker: scanning a QR code", () => {
	const scanner = { template: "<div data-test=qr-scanner />", emits: ["found", "close"] };
	const scanOn = (way: "room" | "event") => {
		const wrapper = mount(RoomPicker, { global: { stubs: { QrScanner: scanner } } });
		return wrapper.find(`[data-test=way-${way}]`).trigger("click").then(() => wrapper);
	};

	it("offers a Scan key beside Join on the Room and Events tabs, on devices that can scan", async () => {
		device.canScan = true;
		for (const way of ["room", "event"] as const) {
			const wrapper = await scanOn(way);
			const scan = wrapper.find("[data-test=scan]");
			expect(scan.attributes("aria-label")).toBe("Scan a QR code");
			expect(scan.element.closest(".row")?.querySelector(way === "room" ? "[data-test=join]" : "[data-test=join-event]")).not.toBeNull();
		}
	});

	it("has no Scan key on laptops or where the camera can't be used", async () => {
		expect((await scanOn("room")).find("[data-test=scan]").exists()).toBe(false);
		expect((await scanOn("event")).find("[data-test=scan]").exists()).toBe(false);
	});

	it("opens the scanner, and opens what it scanned", async () => {
		device.canScan = true;
		const wrapper = await scanOn("room");
		expect(wrapper.find("[data-test=qr-scanner]").exists()).toBe(false);
		await wrapper.find("[data-test=scan]").trigger("click");
		await wrapper.findComponent(scanner).vm.$emit("found", "#e=gdg-ke");
		expect(wrapper.emitted("openLink")).toEqual([["#e=gdg-ke"]]);
		await flushPromises();
		expect(wrapper.find("[data-test=qr-scanner]").exists()).toBe(false);
	});

	it("closes the scanner without opening anything", async () => {
		device.canScan = true;
		const wrapper = await scanOn("event");
		await wrapper.find("[data-test=scan]").trigger("click");
		await wrapper.findComponent(scanner).vm.$emit("close");
		await flushPromises();
		expect(wrapper.find("[data-test=qr-scanner]").exists()).toBe(false);
		expect(wrapper.emitted("openLink")).toBeUndefined();
	});

	it("puts focus back on the Scan key when the scanner closes", async () => {
		device.canScan = true;
		const wrapper = mount(RoomPicker, { attachTo: document.body, global: { stubs: { QrScanner: scanner } } });
		await wrapper.find("[data-test=way-room]").trigger("click");
		await wrapper.find("[data-test=scan]").trigger("click");
		await wrapper.findComponent(scanner).vm.$emit("close");
		await flushPromises();
		expect(document.activeElement).toBe(wrapper.find("[data-test=scan]").element);
		wrapper.unmount();
	});
});
