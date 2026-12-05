import { describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { isRoomCode } from "../../../shared/roomCode";
import RoomPicker from "./RoomPicker.vue";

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

describe("RoomPicker", () => {
	it("creates a new room with random words you can keep with Enter", async () => {
		const wrapper = mount(RoomPicker);

		await wrapper.find("[data-test=create-room]").trigger("click");
		const suggested = words(wrapper, "new-name");
		expect(isRoomCode(suggested.join("-"))).toBe(true);
		await enter(wrapper, "new-name");

		expect(joined(wrapper)).toEqual([suggested.join("-")]);
	});

	it("rolls new random words on the random key", async () => {
		const wrapper = mount(RoomPicker);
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
		const wrapper = mount(RoomPicker);
		await wrapper.find("[data-test=create-room]").trigger("click");

		await type(wrapper, "new-name", "GDG-KE-2027-Speaker1");
		await wrapper.find("[data-test=new-name-form]").trigger("submit");

		expect(joined(wrapper)).toEqual(["gdg-ke-2027-speaker1"]);
	});

	it("offers to rejoin the last room, and only when there is one", async () => {
		expect(mount(RoomPicker).find("[data-test=rejoin]").exists()).toBe(false);
		const wrapper = mount(RoomPicker, { props: { lastRoom: "maple-river-tiger-cloud" } });

		expect(wrapper.find("[data-test=rejoin]").text()).toContain("maple river tiger cloud");
		await wrapper.find("[data-test=rejoin]").trigger("click");

		expect(joined(wrapper)).toEqual(["maple-river-tiger-cloud"]);
	});

	it("hosts an event under random words or a name you choose", async () => {
		const wrapper = mount(RoomPicker);

		await wrapper.find("[data-test=host-event]").trigger("click");
		const suggested = words(wrapper, "new-name");
		expect(isRoomCode(suggested.join("-"))).toBe(true);
		await type(wrapper, "new-name", "GDG KE 2027 ");
		await enter(wrapper, "new-name");

		expect(wrapper.emitted("hostEvent")).toEqual([["gdg-ke-2027"]]);
		expect(joined(wrapper)).toEqual([]);
	});

	it("hides the random-words hint once you type your own, and brings it back with new random words", async () => {
		const wrapper = mount(RoomPicker);
		await wrapper.find("[data-test=create-room]").trigger("click");
		expect(wrapper.find("[data-test=name-hint]").exists()).toBe(true);

		await type(wrapper, "new-name", "mine");
		expect(wrapper.find("[data-test=name-hint]").exists()).toBe(false);

		await wrapper.find("[data-test=reroll]").trigger("click");
		expect(wrapper.find("[data-test=name-hint]").exists()).toBe(true);
	});

	it("keeps events to one quiet row: Join one opens the event name box in place, Cancel closes it", async () => {
		const wrapper = mount(RoomPicker);
		const row = wrapper.find("[data-test=event-row]");
		expect(row.find("[data-test=open-join-event]").text()).toBe("Join one");
		expect(row.find("[data-test=host-event]").text()).toBe("Host one");
		expect(wrapper.find("[data-test=event-name-input]").exists()).toBe(false);

		await row.find("[data-test=open-join-event]").trigger("click");
		expect(wrapper.find("[data-test=event-name-input]").exists()).toBe(true);
		expect(wrapper.find("[data-test=join-form]").exists()).toBe(false);

		await wrapper.find("[data-test=cancel-event]").trigger("click");
		expect(wrapper.find("[data-test=event-name-input]").exists()).toBe(false);
		expect(wrapper.find("[data-test=join-form]").exists()).toBe(true);
	});

	it("joins an event by its name", async () => {
		const wrapper = mount(RoomPicker);
		await wrapper.find("[data-test=open-join-event]").trigger("click");

		await type(wrapper, "event-name-input", "GDG KE 2027 SPEAKER1 ");
		await enter(wrapper, "event-name-input");

		expect(wrapper.emitted("joinEvent")).toEqual([["gdg-ke-2027-speaker1"]]);
		expect(joined(wrapper)).toEqual([]);
	});

	it("joins an event from a pasted event link", async () => {
		const wrapper = mount(RoomPicker);
		await wrapper.find("[data-test=open-join-event]").trigger("click");
		await wrapper
			.find("[data-test=event-name-input] [data-test=word-draft]")
			.trigger("paste", { clipboardData: { getData: () => "https://pastedeck.example/#e=gdg-ke" } });

		await wrapper.find("[data-test=join-event-form]").trigger("submit");

		expect(wrapper.emitted("joinEvent")).toEqual([["gdg-ke"]]);
	});

	it("explains when an event name isn't valid", async () => {
		const wrapper = mount(RoomPicker);
		await wrapper.find("[data-test=open-join-event]").trigger("click");

		await wrapper.find("[data-test=join-event-form]").trigger("submit");

		expect(wrapper.find("[data-test=event-name-error]").text()).toMatch(/1 to 6 words/);
		expect(wrapper.emitted("joinEvent")).toBeUndefined();
	});

	it("shows why an event couldn't be created", () => {
		const wrapper = mount(RoomPicker, { props: { hostError: "Couldn't create the event." } });

		expect(wrapper.find("[data-test=host-error]").text()).toBe("Couldn't create the event.");
	});

	it("joins a room by any name, from a pasted link too", async () => {
		const wrapper = mount(RoomPicker);
		await wrapper
			.find("[data-test=room-code-input] [data-test=word-draft]")
			.trigger("paste", { clipboardData: { getData: () => "https://pastedeck.example/#GDG-KE-caf%C3%A9" } });

		await wrapper.find("[data-test=join-form]").trigger("submit");

		expect(joined(wrapper)).toEqual(["gdg-ke-café"]);
	});

	it("joins a room from the code someone typed", async () => {
		const wrapper = mount(RoomPicker);

		await type(wrapper, "room-code-input", "  Maple river TIGER cloud ");
		await enter(wrapper, "room-code-input");

		expect(joined(wrapper)).toEqual(["maple-river-tiger-cloud"]);
	});

	it("makes Join the primary key once a code is typed", async () => {
		const wrapper = mount(RoomPicker);
		const join = () => wrapper.find("[data-test=join]");
		expect(join().classes()).not.toContain("primary");

		await type(wrapper, "room-code-input", "maple");

		expect(join().classes()).toContain("primary");
	});

	it("explains when the name isn't valid", async () => {
		const wrapper = mount(RoomPicker);

		await enter(wrapper, "room-code-input");
		expect(wrapper.find("[data-test=room-code-error]").text()).toMatch(/1 to 6 words/i);

		await type(wrapper, "room-code-input", "a#b ");
		await wrapper.find("[data-test=join-form]").trigger("submit");

		expect(joined(wrapper)).toEqual([]);
		expect(wrapper.find("[data-test=room-code-error]").exists()).toBe(true);
	});

	it("puts the likeliest action first: Rejoin, then New room as the main key, then joining by name", () => {
		const wrapper = mount(RoomPicker, { props: { lastRoom: "maple-river-tiger-cloud" } });
		const order = ["rejoin", "create-room", "join-form", "event-row"].map((t) => wrapper.find(`[data-test=${t}]`).element);
		for (let i = 1; i < order.length; i++) {
			expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		}
		expect(wrapper.find("[data-test=create-room]").classes()).toContain("primary");
		expect(wrapper.find("[data-test=create-room]").text()).toBe("New room");
	});

	it("draws a still board beside the form, hidden from screen readers", () => {
		const board = mount(RoomPicker).find("[data-test=start-board]");
		expect(board.exists()).toBe(true);
		expect(board.attributes("aria-hidden")).toBe("true");
	});

	it("links the acceptable-use rules next to hosting an event", () => {
		const link = mount(RoomPicker).find("[data-test=acceptable-use]");
		expect(link.attributes("href")).toBe("/acceptable-use.html");
	});
});

describe("RoomPicker: opened from a shortcut or a share", () => {
	it("starts naming a new room or event straight away", async () => {
		const room = mount(RoomPicker, { props: { startWith: "room" } });
		await flushPromises();
		expect(room.find("[data-test=new-name-form]").exists()).toBe(true);
		expect(room.find("[data-test=name-go]").text()).toBe("Open");
		const event = mount(RoomPicker, { props: { startWith: "event" } });
		await flushPromises();
		expect(event.find("[data-test=name-go]").text()).toBe("Host");
	});

	it("says where something shared will go", () => {
		const wrapper = mount(RoomPicker, { props: { note: "Pick a room to send what you shared." } });
		expect(wrapper.find("[data-test=start-note]").text()).toBe("Pick a room to send what you shared.");
	});
});

describe("RoomPicker: Nearby", () => {
	it("offers Nearby next to New room, and opens it", async () => {
		const wrapper = mount(RoomPicker);
		const button = wrapper.find("[data-test=open-nearby]");
		expect(button.text()).toContain("Nearby");
		expect(button.text()).toContain("same Wi-Fi");
		await button.trigger("click");
		expect(wrapper.emitted("nearby")).toHaveLength(1);
	});

	it("hides it while naming a room", async () => {
		const wrapper = mount(RoomPicker);
		await wrapper.find("[data-test=create-room]").trigger("click");
		expect(wrapper.find("[data-test=open-nearby]").exists()).toBe(false);
	});
});
