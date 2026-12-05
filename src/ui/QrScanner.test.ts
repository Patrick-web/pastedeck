import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";

const camera = vi.hoisted(() => ({
	problem: null as null | "blocked" | "no-camera" | "failed",
	stop: vi.fn(),
	codes: [] as Array<string | null>,
}));

vi.mock("../scan/camera", async (original) => {
	const real = await original<typeof import("../scan/camera")>();
	return {
		...real,
		startCamera: vi.fn(async () => {
			if (camera.problem) throw new real.CameraError(camera.problem);
			return camera.stop;
		}),
		grabFrame: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
	};
});
vi.mock("../scan/qrReader", () => ({
	qrReader: async () => async () => camera.codes.shift() ?? null,
}));

import QrScanner, { SCAN_EVERY_MS } from "./QrScanner.vue";

const status = () => document.querySelector("[data-test=scan-status]")?.textContent;
async function tick() {
	await vi.advanceTimersByTimeAsync(SCAN_EVERY_MS);
	await flushPromises();
}

beforeEach(() => {
	vi.useFakeTimers();
	camera.problem = null;
	camera.codes = [];
	camera.stop.mockClear();
});
afterEach(() => {
	vi.useRealTimers();
	document.body.innerHTML = "";
});

describe("QrScanner", () => {
	it("opens full screen and asks to point the camera at the code", async () => {
		const wrapper = mount(QrScanner, { attachTo: document.body });
		await flushPromises();
		expect(document.querySelector("[data-test=qr-scanner]")?.getAttribute("role")).toBe("dialog");
		expect(status()).toBe("Point it at the QR code on the other device.");
		expect(document.activeElement).toBe(document.querySelector("[data-test=scan-close]"));
		wrapper.unmount();
	});

	it("keeps reading until it sees a Paste Deck link, then gives its #fragment and stops the camera", async () => {
		camera.codes = [null, "https://pastedeck.pages.dev/#maple-river"];
		const wrapper = mount(QrScanner, { attachTo: document.body });
		await flushPromises();
		await tick();
		expect(wrapper.emitted("found")).toBeUndefined();
		await tick();
		expect(wrapper.emitted("found")).toEqual([["#maple-river"]]);
		expect(camera.stop).toHaveBeenCalledOnce();
		wrapper.unmount();
	});

	it("says when a code isn't Paste Deck's and keeps going", async () => {
		camera.codes = ["https://example.com/menu", "https://pastedeck.pages.dev/#e=gdg-ke"];
		const wrapper = mount(QrScanner, { attachTo: document.body });
		await flushPromises();
		await tick();
		expect(status()).toBe("That's not a Paste Deck code.");
		await tick();
		expect(wrapper.emitted("found")).toEqual([["#e=gdg-ke"]]);
		wrapper.unmount();
	});

	it("explains a blocked or missing camera", async () => {
		camera.problem = "blocked";
		let wrapper = mount(QrScanner, { attachTo: document.body });
		await flushPromises();
		expect(status()).toBe("Camera blocked. Allow it in your browser's settings, or type the name.");
		wrapper.unmount();
		camera.problem = "no-camera";
		wrapper = mount(QrScanner, { attachTo: document.body });
		await flushPromises();
		expect(status()).toBe("No camera found. Type the name instead.");
		wrapper.unmount();
	});

	it("closes with the Close key or Escape, and turns the camera off when it goes", async () => {
		const wrapper = mount(QrScanner, { attachTo: document.body });
		await flushPromises();
		(document.querySelector("[data-test=scan-close]") as HTMLButtonElement).click();
		document.querySelector("[data-test=qr-scanner]")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
		expect(wrapper.emitted("close")).toHaveLength(2);
		wrapper.unmount();
		expect(camera.stop).toHaveBeenCalledOnce();
	});

	it("closes when the tab is hidden, so the camera isn't left on", async () => {
		const wrapper = mount(QrScanner, { attachTo: document.body });
		await flushPromises();
		Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
		document.dispatchEvent(new Event("visibilitychange"));
		expect(wrapper.emitted("close")).toHaveLength(1);
		Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
		wrapper.unmount();
	});
});
