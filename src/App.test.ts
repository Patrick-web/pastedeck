import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import App from "./App.vue";

/** Stands in for the browser's WebSocket so the test can play the room. */
class FakeWebSocket {
	static all: FakeWebSocket[] = [];
	sent: unknown[] = [];
	private listeners: Record<string, Array<(event: { data?: string }) => void>> = {};
	constructor(readonly url: string) {
		FakeWebSocket.all.push(this);
	}
	addEventListener(type: string, listener: (event: { data?: string }) => void) {
		(this.listeners[type] ??= []).push(listener);
	}
	send(data: string) {
		this.sent.push(JSON.parse(data));
	}
	close() {}
	emit(type: string, event: { data?: string } = {}) {
		for (const listener of this.listeners[type] ?? []) listener(event);
	}
	receive(message: unknown) {
		this.emit("message", { data: JSON.stringify(message) });
	}
}

function mountApp() {
	return mount(App, {
		global: {
			stubs: { Settings: true, UploadContainer: true, PasteViewer: true },
			directives: { highlightjs: {} },
		},
	});
}

const lastSocket = () => {
	const socket = FakeWebSocket.all.at(-1);
	if (!socket) throw new Error("no socket");
	return socket;
};

beforeEach(() => {
	FakeWebSocket.all = [];
	vi.stubGlobal("WebSocket", FakeWebSocket);
	history.replaceState(null, "", "/");
});
afterEach(() => {
	vi.unstubAllGlobals();
});

describe("App", () => {
	it("asks to create or join a room when the link has no room", () => {
		const wrapper = mountApp();

		expect(wrapper.find("[data-test=create-room]").exists()).toBe(true);
		expect(FakeWebSocket.all).toEqual([]);
	});

	it("joins the room in the link", async () => {
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		await flushPromises();

		expect(lastSocket().url).toMatch(/\/ws\/maple-river-tiger-cloud$/);
		expect(wrapper.find("[data-test=room-code]").text()).toBe("maple-river-tiger-cloud");
	});

	it("joins a room picked in the app and puts it in the link", async () => {
		const wrapper = mountApp();

		await wrapper.find("[data-test=room-code-input]").setValue("maple river tiger cloud");
		await wrapper.find("form").trigger("submit");
		await flushPromises();

		expect(location.hash).toBe("#maple-river-tiger-cloud");
		expect(lastSocket().url).toMatch(/\/ws\/maple-river-tiger-cloud$/);
	});

	it("shows text pasted on another device in the room", async () => {
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		const socket = lastSocket();
		socket.emit("open");
		socket.receive({ type: "welcome", id: "me", peers: [{ id: "a", name: "Phone" }] });
		socket.receive({
			type: "paste",
			from: "a",
			paste: { id: "p1", paste_type: "text", text_content: "hello from the phone", live_paste: true },
		});
		await flushPromises();

		expect(wrapper.text()).toContain("hello from the phone");
	});

	it("opens the upload panel on screens where its + button is hidden (Tailwind sm, 640px and up)", async () => {
		vi.stubGlobal("innerWidth", 700);
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		await flushPromises();

		expect(wrapper.findComponent({ name: "UploadContainer" }).exists()).toBe(true);
	});

	it("leaves the room", async () => {
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		await flushPromises();

		await wrapper.find("[data-test=leave-room]").trigger("click");

		expect(location.hash).toBe("");
		expect(wrapper.find("[data-test=create-room]").exists()).toBe(true);
	});
});
