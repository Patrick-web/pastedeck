import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import App from "./App.vue";
import { newEventId, newSecret } from "../shared/eventIds";
import { encryptJson, importEventKey } from "./events/crypto";
import { createPeerMesh } from "./room/mesh";
import { FakePeerConnection } from "./test/webrtc";
import type { Paste } from "./pastes/types";
import { CLOSE_TOO_MANY } from "../shared/closeCodes";
import { phraseId } from "../shared/phrase";
import { savedKey } from "./screens/event/EventHost.vue";
import RoomPicker from "./screens/start/RoomPicker.vue";
import WordInput from "./ui/WordInput.vue";
import { namedEvent } from "./events/nameKey";

/** Stands in for the browser's WebSocket so the test can play the room. */
class FakeWebSocket {
	static all: FakeWebSocket[] = [];
	sent: unknown[] = [];
	/** Called with each message the app sends. */
	onSend: (message: { type: string; to?: string; data?: unknown }) => void = () => {};
	private listeners: Record<string, Array<(event: { data?: string }) => void>> = {};
	constructor(readonly url: string) {
		FakeWebSocket.all.push(this);
	}
	addEventListener(type: string, listener: (event: { data?: string; code?: number }) => void) {
		(this.listeners[type] ??= []).push(listener);
	}
	send(data: string) {
		const message = JSON.parse(data);
		this.sent.push(message);
		this.onSend(message);
	}
	close() {}
	emit(type: string, event: { data?: string; code?: number } = {}) {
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

/** The room's socket, once the app has worked out the room's id (a hash of its name). */
const roomSocket = () => vi.waitFor(lastSocket);

/** Type a room's name under Join a room and press Enter. */
async function joinByName(wrapper: ReturnType<typeof mountApp>, name: string) {
	await wrapper.find("[data-test=way-room]").trigger("click");
	const input = wrapper.find<HTMLInputElement>("[data-test=room-code-input] [data-test=word-draft]");
	input.element.value = name;
	await input.trigger("input");
	await input.trigger("keydown", { key: "Enter" });
	await input.trigger("keydown", { key: "Enter" });
}

// Unmount each test's app, so a leftover one can't reconnect and become lastSocket() in the next test.
enableAutoUnmount(afterEach);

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

		expect(wrapper.find("[data-test=start-header]").exists()).toBe(true);
		expect(FakeWebSocket.all).toEqual([]);
	});

	it("joins the room in the link", async () => {
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		const socket = await roomSocket();
		await flushPromises();

		expect(socket.url).toMatch(new RegExp(`/ws/${await phraseId("room", "maple-river-tiger-cloud")}$`));
		expect(wrapper.find("[data-test=room-code]").text()).toBe("maple-river-tiger-cloud");
	});

	it("joins a room by a chosen name, telling the server only its hash", async () => {
		history.replaceState(null, "", "/#GDG-KE-2027-caf%C3%A9");
		const wrapper = mountApp();
		const socket = await roomSocket();
		await flushPromises();

		expect(socket.url).toMatch(new RegExp(`/ws/${await phraseId("room", "gdg-ke-2027-café")}$`));
		expect(socket.url).not.toMatch(/gdg/i);
		expect(wrapper.find("[data-test=room-code]").text()).toBe("gdg-ke-2027-café");
	});

	it("joins a room picked in the app and puts it in the link", async () => {
		const wrapper = mountApp();

		await joinByName(wrapper, "Maple river tiger Café");
		const socket = await roomSocket();

		expect(location.hash).toBe("#maple-river-tiger-caf%C3%A9");
		expect(socket.url).toMatch(new RegExp(`/ws/${await phraseId("room", "maple-river-tiger-café")}$`));
	});

	it("shows pastes sent directly from another device in the room", async () => {
		vi.stubGlobal("RTCPeerConnection", FakePeerConnection);
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		const socket = await roomSocket();
		// The phone: a second device, reaching the app through the fake room.
		const phone = createPeerMesh({
			maxBytes: 1_000_000,
			onPaste: () => {},
			sendSignal: (to, data) => to === "me" && socket.receive({ type: "signal", from: "aa", data }),
			createConnection: () => new FakePeerConnection(),
		});
		socket.onSend = (message) => {
			if (message.type === "signal" && message.to === "aa") phone.handleSignal("me", message.data);
		};
		phone.update("aa", [{ id: "me", name: "Mac" }]);
		socket.emit("open");
		socket.receive({ type: "welcome", id: "me", peers: [{ id: "aa", name: "Phone" }] });
		await vi.waitFor(() => expect(phone.state.connected).toEqual(["me"]));

		const text: Paste = { id: crypto.randomUUID(), paste_type: "text", text_content: "hello from the phone", live_paste: true };
		const file: Paste = {
			id: crypto.randomUUID(),
			paste_type: "file",
			text_content: "",
			file_name: "notes.pdf",
			file_type: "application/pdf",
			file_size: 70_000,
			file_buffer: new ArrayBuffer(70_000),
			live_paste: true,
		};
		expect(await phone.send(text)).toBe("sent");
		expect(await phone.send(file)).toBe("sent");

		await vi.waitFor(() => {
			expect(wrapper.text()).toContain("hello from the phone");
			expect(wrapper.text()).toContain("notes.pdf");
		});
		expect(wrapper.find("[data-test=peer]").attributes("title")).toBe("Phone");

		// Following a link to the same room (hashchange) keeps what arrived.
		window.dispatchEvent(new HashChangeEvent("hashchange"));
		await flushPromises();
		expect(wrapper.text()).toContain("hello from the phone");
	});

	it("tells the room when this device is renamed in Settings", async () => {
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		(await roomSocket()).emit("open");
		lastSocket().receive({ type: "welcome", id: "me", peers: [] });
		await flushPromises();

		await wrapper.find("[data-test=open-settings]").trigger("click");
		wrapper.findComponent({ name: "SettingsSheet" }).vm.$emit("device-name", "Work laptop");
		await flushPromises();

		expect(lastSocket().sent.at(-1)).toEqual({ type: "rename", name: "Work laptop" });
	});

	it("shows the composer once in the room, on any screen size", async () => {
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		(await roomSocket()).emit("open");
		lastSocket().receive({ type: "welcome", id: "me", peers: [] });
		await flushPromises();

		expect(wrapper.findComponent({ name: "Composer" }).exists()).toBe(true);
	});

	it("shows the composer only once in the room, and keeps it (and its drafts) through a reconnect", async () => {
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		const composers = () => wrapper.findAllComponents({ name: "Composer" }).length;
		await roomSocket();
		await flushPromises();
		// While connecting, the one composer is there but can't send yet.
		expect(composers()).toBe(1);
		expect(wrapper.find("[data-test=send]").attributes("disabled")).toBeDefined();

		lastSocket().emit("open");
		lastSocket().receive({ type: "welcome", id: "me", peers: [] });
		await flushPromises();
		expect(composers()).toBe(1);
		await wrapper.find("[data-test=composer-text]").setValue("draft");

		lastSocket().emit("close");
		await flushPromises();
		expect(wrapper.find("[data-test=room-status]").text()).toMatch(/reconnecting/i);
		expect(composers()).toBe(1);
		expect(wrapper.find<HTMLTextAreaElement>("[data-test=composer-text]").element.value).toBe("draft");
	});

	it("says when the server refuses the connection, and tries again only when asked", async () => {
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		await roomSocket();
		await flushPromises();

		lastSocket().emit("close", { code: CLOSE_TOO_MANY });
		await flushPromises();
		expect(wrapper.find("[data-test=room-status]").text()).toMatch(/too many connection attempts/i);
		expect(FakeWebSocket.all).toHaveLength(1);

		await wrapper.find("[data-test=retry-now]").trigger("click");

		expect(FakeWebSocket.all).toHaveLength(2);
		expect(wrapper.find("[data-test=room-status]").text()).toMatch(/connecting/i);
	});

	it("hides the composer when the room is full", async () => {
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		(await roomSocket()).emit("open");
		lastSocket().receive({ type: "error", error: "room-full" });
		await flushPromises();

		expect(wrapper.findComponent({ name: "Composer" }).exists()).toBe(false);
	});

	it("starts each room with an empty list: pastes from the last room don't carry over", async () => {
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		await roomSocket();
		await flushPromises();
		(wrapper.vm as unknown as { timeline: { addReceived(p: Paste, from: string, name: string): void } }).timeline.addReceived(
			{ id: crypto.randomUUID(), paste_type: "text", text_content: "from the first room", live_paste: true },
			"phone",
			"Phone",
		);
		await flushPromises();
		expect(wrapper.text()).toContain("from the first room");

		await wrapper.find("[data-test=leave-room]").trigger("click");
		await joinByName(wrapper, "ocean lamp river stone");
		await flushPromises();

		expect(wrapper.text()).not.toContain("from the first room");
	});

	it("leaves the room", async () => {
		history.replaceState(null, "", "/#maple-river-tiger-cloud");
		const wrapper = mountApp();
		await roomSocket();
		await flushPromises();

		await wrapper.find("[data-test=leave-room]").trigger("click");

		expect(location.hash).toBe("");
		expect(wrapper.find("[data-test=start-header]").exists()).toBe(true);
	});

	describe("Nearby", () => {
		const randomName = /^[A-Z][a-z]+ [A-Z][a-z]+$/;

		it("opens Nearby from #nearby: /ws/near, under a random name, never the device's own", async () => {
			localStorage.removeItem("pd-last-room");
			history.replaceState(null, "", "/#nearby");
			const wrapper = mountApp();
			const socket = await roomSocket();
			socket.emit("open");
			await flushPromises();

			expect(socket.url).toMatch(/\/ws\/near$/);
			const join = socket.sent[0] as { type: string; name: string };
			expect(join.type).toBe("join");
			expect(join.name).toMatch(randomName);
			expect(wrapper.find("[data-test=nearby-title]").exists()).toBe(true);
			expect(wrapper.text()).toContain(join.name);
			// Nearby isn't a room to rejoin.
			expect(localStorage.getItem("pd-last-room")).toBeNull();
		});

		it("doesn't tell the network this device's new name when it is renamed", async () => {
			history.replaceState(null, "", "/#nearby");
			const wrapper = mountApp();
			const socket = await roomSocket();
			socket.emit("open");
			socket.receive({ type: "welcome", id: "me", peers: [] });
			await flushPromises();

			await wrapper.find("[data-test=open-settings]").trigger("click");
			wrapper.findComponent({ name: "SettingsSheet" }).vm.$emit("device-name", "Work laptop");
			await flushPromises();
			expect(socket.sent.some((m) => (m as { type: string }).type === "rename")).toBe(false);
		});

		it("opens Nearby from the start screen", async () => {
			const wrapper = mountApp();
			await wrapper.findComponent(RoomPicker).vm.$emit("nearby");
			const socket = await roomSocket();
			expect(location.hash).toBe("#nearby");
			expect(socket.url).toMatch(/\/ws\/near$/);
		});

		it("opens Nearby from its home-screen shortcut", async () => {
			history.replaceState(null, "", "/?do=nearby");
			mountApp();
			const socket = await roomSocket();
			expect(location.search).toBe("");
			expect(location.hash).toBe("#nearby");
			expect(socket.url).toMatch(/\/ws\/near$/);
		});

		it("leaves Nearby", async () => {
			history.replaceState(null, "", "/#nearby");
			const wrapper = mountApp();
			await roomSocket();
			await flushPromises();

			await wrapper.find("[data-test=leave-room]").trigger("click");
			expect(location.hash).toBe("");
			expect(wrapper.find("[data-test=start-header]").exists()).toBe(true);
		});
	});

	describe("events", () => {
		const eventId = newEventId();
		const key = newSecret();

		/** The event API, creating whichever event the app asks for. */
		const eventApi = (answer?: (url: string) => Response | null) =>
			vi.fn(async (url: string, init?: RequestInit) => {
				const custom = answer?.(url);
				if (custom) return custom;
				if (url !== "/api/events") return Response.json({ reportEmail: null, turnstileSiteKey: null });
				const body = JSON.parse(String(init?.body)) as { eventId?: string };
				return Response.json({ eventId: body.eventId ?? eventId }, { status: 201 });
			});

		/** Host an event from the start screen, with these words (or the random ones it offers). */
		async function hostNamed(wrapper: ReturnType<typeof mountApp>, words?: string[]) {
			await wrapper.find("[data-test=way-event]").trigger("click");
			await wrapper.find("[data-test=host-event]").trigger("click");
			if (words) await wrapper.findComponent(WordInput).vm.$emit("update:modelValue", words);
			await wrapper.find("[data-test=new-name-form]").trigger("submit");
		}

		it("joins the event in an attendee link, without host tools", async () => {
			history.replaceState(null, "", `/#event=${eventId}.${key}`);
			const wrapper = mountApp();
			await flushPromises();

			expect(lastSocket().url).toMatch(new RegExp(`/ws/event/${eventId}$`));
			lastSocket().emit("open");
			expect(lastSocket().sent).toEqual([{ type: "join" }]);
			lastSocket().receive({ type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 1 });
			await flushPromises();

			expect(wrapper.find("[data-test=event-status]").text()).toMatch(/live/i);
			expect(wrapper.find("[data-test=qr]").exists()).toBe(false);
			expect(wrapper.find("[data-test=room-code]").exists()).toBe(false);
		});

		it("shows attendees the report link when the server has a report address", async () => {
			vi.stubGlobal("fetch", vi.fn(async () => Response.json({ reportEmail: "reports@pastedeck.example", turnstileSiteKey: null })));
			history.replaceState(null, "", `/#event=${eventId}.${key}`);
			const wrapper = mountApp();
			await flushPromises();
			lastSocket().emit("open");
			lastSocket().receive({ type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 1 });

			// The feed's footer carries the report link once the address arrives.
			await vi.waitFor(() => expect(wrapper.find('a[href^="mailto:reports@pastedeck.example"]').exists()).toBe(true));
		});

		it("creates an event under the chosen name and opens it as host", async () => {
			vi.stubGlobal("fetch", eventApi());
			const wrapper = mountApp();
			const named = await namedEvent("gdg-ke-2027");

			await hostNamed(wrapper, ["GDG", "KE", "2027"]);
			await vi.waitFor(() => expect(location.hash).toMatch(new RegExp(`^#event=${named.eventId}\\.${named.key}\\..+&n=gdg-ke-2027$`)));
			await vi.waitFor(() => expect(FakeWebSocket.all.length).toBe(1));

			expect(lastSocket().url).toMatch(new RegExp(`/ws/event/n/${named.eventId}$`));
			lastSocket().emit("open");
			const hostToken = location.hash.split("&")[0]?.split(".")[2];
			expect(lastSocket().sent).toEqual([{ type: "join", hostToken }]);
		});

		it("says Name in use when a live event has the name", async () => {
			vi.stubGlobal("fetch", eventApi((url) => (url === "/api/events" ? new Response("Name in use", { status: 409 }) : null)));
			const wrapper = mountApp();

			await hostNamed(wrapper, ["GDG", "KE"]);

			await vi.waitFor(() => expect(wrapper.find("[data-test=host-error]").text()).toBe("Name in use"));
			expect(FakeWebSocket.all).toEqual([]);
		});

		it("opens a name link as an attendee, with the key worked out from the name", async () => {
			const named = await namedEvent("gdg-ke-2027");
			history.replaceState(null, "", "/#e=gdg-ke-2027");
			const wrapper = mountApp();
			await vi.waitFor(() => expect(FakeWebSocket.all.length).toBe(1));

			expect(lastSocket().url).toMatch(new RegExp(`/ws/event/n/${named.eventId}$`));
			lastSocket().emit("open");
			expect(lastSocket().sent).toEqual([{ type: "join" }]);
			lastSocket().receive({ type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 1 });
			const data = await encryptJson(await importEventKey(named.key), { paste_type: "text", text_content: "slides here" });
			lastSocket().receive({ type: "items", items: [{ id: crypto.randomUUID(), data, at: 1 }] });

			await vi.waitFor(() => expect(wrapper.find("[data-test=post]").text()).toContain("slides here"));
			expect(wrapper.find("[data-test=event-title]").text()).toBe("gdg ke 2027");
		});

		it("joins an event typed by name on the start screen", async () => {
			const named = await namedEvent("gdg-ke-2027");
			const wrapper = mountApp();

			await wrapper.findComponent(RoomPicker).vm.$emit("joinEvent", "gdg-ke-2027");
			await vi.waitFor(() => expect(FakeWebSocket.all.length).toBe(1));

			expect(location.hash).toBe("#e=gdg-ke-2027");
			expect(lastSocket().url).toMatch(new RegExp(`/ws/event/n/${named.eventId}$`));
		});

		it("opens a scanned link, a room or an event, from the start screen", async () => {
			const named = await namedEvent("gdg-ke-2027");
			const wrapper = mountApp();

			await wrapper.findComponent(RoomPicker).vm.$emit("openLink", "#e=gdg-ke-2027");
			await vi.waitFor(() => expect(FakeWebSocket.all.length).toBe(1));

			expect(location.hash).toBe("#e=gdg-ke-2027");
			expect(lastSocket().url).toMatch(new RegExp(`/ws/event/n/${named.eventId}$`));
		});

		it("shows the start screen for a broken event link, not a room", async () => {
			history.replaceState(null, "", "/#e=a/b");
			const wrapper = mountApp();
			await vi.waitFor(() => expect(wrapper.find("[data-test=start-header]").exists()).toBe(true));

			expect(FakeWebSocket.all).toEqual([]);
		});

		it("runs the bot check before creating an event, when the server asks for one", async () => {
			const fetch = eventApi((url) => (url === "/api/config" ? Response.json({ reportEmail: null, turnstileSiteKey: "site-key" }) : null));
			vi.stubGlobal("fetch", fetch);
			vi.stubGlobal("turnstile", {
				render: (_: HTMLElement, o: { callback(t: string): void }) => (queueMicrotask(() => o.callback("human")), "w"),
				remove: () => {},
			});
			const wrapper = mountApp();

			await hostNamed(wrapper);
			await vi.waitFor(() => expect(location.hash).toMatch(/^#event=/));

			const create = fetch.mock.calls.find(([url]) => url === "/api/events") as unknown as [string, RequestInit];
			expect(JSON.parse(String(create[1].body))).toMatchObject({ turnstileToken: "human" });
		});

		it("says so when the event can't be created", async () => {
			vi.stubGlobal("fetch", vi.fn(async () => new Response("slow down", { status: 429 })));
			const wrapper = mountApp();

			await hostNamed(wrapper);
			await vi.waitFor(() => expect(wrapper.find("[data-test=host-error]").exists()).toBe(true));

			expect(FakeWebSocket.all).toEqual([]);
		});

		it("shows the event's posts, decrypted, to an attendee who can't post", async () => {
			history.replaceState(null, "", `/#event=${eventId}.${key}`);
			const wrapper = mountApp();
			await flushPromises();
			lastSocket().emit("open");
			lastSocket().receive({ type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 1 });
			const data = await encryptJson(await importEventKey(key), { paste_type: "text", text_content: "slides at example.com" });
			lastSocket().receive({ type: "items", items: [{ id: crypto.randomUUID(), data, at: 1 }] });

			await vi.waitFor(() => expect(wrapper.find("[data-test=post]").text()).toContain("slides at example.com"));
			expect(wrapper.findComponent({ name: "Composer" }).exists()).toBe(false);
		});

		it("shows a late attendee every post the event holds, not only the newest 100", async () => {
			history.replaceState(null, "", `/#event=${eventId}.${key}`);
			const wrapper = mountApp();
			await flushPromises();
			lastSocket().emit("open");
			lastSocket().receive({ type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 1, plan: "free" });
			const eventKey = await importEventKey(key);
			const items = await Promise.all(
				Array.from({ length: 150 }, async (_, i) => ({
					id: crypto.randomUUID(),
					data: await encryptJson(eventKey, { paste_type: "text", text_content: `post ${i}` }),
					at: i,
				})),
			);
			lastSocket().receive({ type: "items", items });

			await vi.waitFor(() => expect(wrapper.findAll("[data-test=post]")).toHaveLength(150), { timeout: 10_000 });
			// The oldest post is still there, past the 100 a room keeps.
			expect(wrapper.findAll("[data-test=post]").at(-1)?.text()).toContain("post 0");
		}, 15_000);

		it("lists posted files for an attendee to download", async () => {
			history.replaceState(null, "", `/#event=${eventId}.${key}`);
			const wrapper = mountApp();
			await flushPromises();
			lastSocket().emit("open");
			lastSocket().receive({ type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 1 });
			const meta = {
				paste_type: "file",
				file_name: "talk.pdf",
				file_type: "application/pdf",
				file_size: 5000,
				file: { fileId: crypto.randomUUID(), prefix: "AAAAAAAAAAA", size: 5000 },
			};
			const data = await encryptJson(await importEventKey(key), meta);
			lastSocket().receive({ type: "item", item: { id: crypto.randomUUID(), data, at: 1 } });

			await vi.waitFor(() => expect(wrapper.find("[data-test=event-file]").text()).toContain("talk.pdf"));
		});

		it("lets the host end the event, after confirming", async () => {
			localStorage.setItem(savedKey(eventId), "1");
			history.replaceState(null, "", `/#event=${eventId}.${key}.${newSecret()}`);
			const wrapper = mountApp();
			await flushPromises();
			lastSocket().emit("open");
			lastSocket().receive({ type: "welcome", host: true, state: "live", expiresAt: 1, attendees: 0 });
			await flushPromises();

			// Narrow screen: the event panel opens in a sheet, and End is in Manage.
			await wrapper.find("[data-test=open-panel]").trigger("click");
			await wrapper.find("[data-test=manage]").trigger("click");
			await wrapper.find("[data-test=end-event]").trigger("click");
			expect(lastSocket().sent.at(-1)).not.toEqual({ type: "end" });
			await wrapper.find("[data-test=confirm-end]").trigger("click");

			expect(lastSocket().sent.at(-1)).toEqual({ type: "end" });
		});

		it("clears the posts and says so when the event expires", async () => {
			history.replaceState(null, "", `/#event=${eventId}.${key}`);
			const wrapper = mountApp();
			await flushPromises();
			lastSocket().emit("open");
			lastSocket().receive({ type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 1 });
			const data = await encryptJson(await importEventKey(key), { paste_type: "text", text_content: "slides here" });
			lastSocket().receive({ type: "item", item: { id: crypto.randomUUID(), data, at: 1 } });
			await vi.waitFor(() => expect(wrapper.text()).toContain("slides here"));

			lastSocket().receive({ type: "state", state: "expired", expiresAt: 1 });
			await flushPromises();

			expect(wrapper.text()).not.toContain("slides here");
			expect(wrapper.find("[data-test=event-expired]").text()).toMatch(/event ended/i);
		});

		it("asks the host to save the host link first, then gives them the composer", async () => {
			localStorage.removeItem(savedKey(eventId));
			history.replaceState(null, "", `/#event=${eventId}.${key}.${newSecret()}`);
			const wrapper = mountApp();
			await flushPromises();
			lastSocket().emit("open");
			lastSocket().receive({ type: "welcome", host: true, state: "live", expiresAt: 1, attendees: 0 });
			await flushPromises();
			expect(wrapper.findComponent({ name: "Composer" }).exists()).toBe(false);

			await wrapper.find("[data-test=save-tick]").setValue(true);
			await wrapper.find("[data-test=save-continue]").trigger("click");

			expect(wrapper.findComponent({ name: "Composer" }).exists()).toBe(true);
		});

		it("leaves the event", async () => {
			history.replaceState(null, "", `/#event=${eventId}.${key}`);
			const wrapper = mountApp();
			await flushPromises();

			await wrapper.find("[data-test=event-menu]").trigger("click");
			await wrapper.find("[data-test=leave-event]").trigger("click");

			expect(location.hash).toBe("");
			expect(wrapper.find("[data-test=start-header]").exists()).toBe(true);
		});
	});
});

describe("App: opened from a shortcut or a share", () => {
	it("starts naming a new room from the New room shortcut, and drops it from the address", async () => {
		history.replaceState(null, "", "/?do=new-room");
		const wrapper = mountApp();
		await flushPromises();
		expect(wrapper.find("[data-test=new-name-form]").exists()).toBe(true);
		expect(location.search).toBe("");
	});

	it("says so when a share couldn't be taken", async () => {
		history.replaceState(null, "", "/?share=failed");
		const wrapper = mountApp();
		await flushPromises();
		expect(wrapper.find("[data-test=start-note]").text()).toContain("Try sharing again");
	});

	it("takes a share into the last room's composer", async () => {
		const { storeShare } = await import("./pwa/share");
		const stores = new Map<string, Map<string, Response>>();
		const fakeCaches = {
			open: async (name: string) => {
				const store = stores.get(name) ?? new Map<string, Response>();
				stores.set(name, store);
				return { put: async (k: string, v: Response) => void store.set(k, v), match: async (k: string) => store.get(k)?.clone() };
			},
			delete: async (name: string) => stores.delete(name),
		};
		vi.stubGlobal("caches", fakeCaches);
		const id = "0b6c3f9e-1d2a-4c5b-9e8f-7a6b5c4d3e2f";
		await storeShare(fakeCaches, id, { text: "from another app", files: [] });
		localStorage.setItem("pd-last-room", "maple-river-tiger-cloud");
		history.replaceState(null, "", `/?share=${id}`);

		const wrapper = mountApp();
		await vi.waitFor(() => expect(wrapper.find("[data-test=composer-text]").exists()).toBe(true));
		expect(location.hash).toBe("#maple-river-tiger-cloud");
		expect((wrapper.find("[data-test=composer-text]").element as HTMLTextAreaElement).value).toBe("from another app");
		expect(stores.size).toBe(0);
		localStorage.removeItem("pd-last-room");
	});
});
