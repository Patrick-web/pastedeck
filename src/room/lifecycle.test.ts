import { describe, expect, it, vi } from "vitest";
import { browserLifecycle, createWakeLock } from "./lifecycle";

describe("browserLifecycle", () => {
	it("passes on the network and page events the room cares about, until stopped", () => {
		const target = new EventTarget();
		const doc = Object.assign(new EventTarget(), { visibilityState: "visible" as DocumentVisibilityState });
		const life = browserLifecycle({ window: target, document: doc, navigator: { onLine: false } });
		const seen: string[] = [];
		const stop = [
			life.on("online", () => seen.push("online")),
			life.on("offline", () => seen.push("offline")),
			life.on("visible", () => seen.push("visible")),
			life.on("freeze", () => seen.push("freeze")),
		];

		expect(life.online()).toBe(false);
		target.dispatchEvent(new Event("offline"));
		target.dispatchEvent(new Event("online"));
		doc.dispatchEvent(new Event("visibilitychange"));
		doc.dispatchEvent(new Event("freeze"));
		target.dispatchEvent(new Event("pagehide"));
		for (const s of stop) s();
		target.dispatchEvent(new Event("online"));

		expect(seen).toEqual(["offline", "online", "visible", "freeze", "freeze"]);
	});

	it("says nothing when the page goes to the background", () => {
		const doc = Object.assign(new EventTarget(), { visibilityState: "hidden" as DocumentVisibilityState });
		const life = browserLifecycle({ window: new EventTarget(), document: doc, navigator: { onLine: true } });
		const seen: string[] = [];
		life.on("visible", () => seen.push("visible"));
		doc.dispatchEvent(new Event("visibilitychange"));
		expect(seen).toEqual([]);
	});
});

describe("createWakeLock", () => {
	function fakeWakeLock() {
		const held: Array<{ released: boolean }> = [];
		return {
			held,
			request: vi.fn(async () => {
				const sentinel = { released: false, release: async () => void (sentinel.released = true) };
				held.push(sentinel);
				return sentinel;
			}),
		};
	}

	it("keeps the screen on while anything holds it, and lets go after the last", async () => {
		const wake = fakeWakeLock();
		const lock = createWakeLock(wake);

		const a = lock.hold();
		const b = lock.hold();
		await Promise.resolve();
		expect(wake.request).toHaveBeenCalledTimes(1);

		a();
		await Promise.resolve();
		expect(wake.held[0]?.released).toBe(false);
		b();
		await vi.waitFor(() => expect(wake.held[0]?.released).toBe(true));
		b();
	});

	it("does nothing where the browser has no wake lock, or refuses it", async () => {
		expect(() => createWakeLock(undefined).hold()()).not.toThrow();
		const refusing = { request: async () => Promise.reject(new Error("NotAllowed")) };
		const release = createWakeLock(refusing).hold();
		await Promise.resolve();
		expect(() => release()).not.toThrow();
	});
});
