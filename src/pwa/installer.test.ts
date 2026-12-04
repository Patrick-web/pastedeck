import { describe, expect, it, vi } from "vitest";
import { createInstaller, type InstallerWindow } from "./installer";

function fakeWindow(over: { ua?: string; touch?: number; standalone?: boolean; install?: () => Promise<unknown> } = {}) {
	const target = new EventTarget();
	const storage = new Map<string, string>();
	const win: InstallerWindow = {
		addEventListener: target.addEventListener.bind(target),
		navigator: {
			userAgent: over.ua ?? "Mozilla/5.0 (Macintosh) Chrome/158.0.0.0 Safari/537.36",
			maxTouchPoints: over.touch ?? 0,
			...(over.install ? { install: over.install } : {}),
		},
		matchMedia: () => ({ matches: over.standalone ?? false, addEventListener: () => {} }),
		localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, v) },
	};
	return { win, fire: (e: Event) => target.dispatchEvent(e), storage };
}

function promptEvent(outcome: "accepted" | "dismissed") {
	const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
	e.prompt = vi.fn(async () => {});
	e.userChoice = Promise.resolve({ outcome });
	return e;
}

describe("installer", () => {
	it("keeps the browser's own install bar away and offers its prompt instead", async () => {
		const { win, fire } = fakeWindow();
		const installer = createInstaller(win);
		expect(installer.state.method).toBe("none");
		const e = promptEvent("accepted");
		fire(e);
		expect(e.defaultPrevented).toBe(true);
		expect(installer.state.method).toBe("prompt");
		expect(await installer.install()).toBe("installed");
		expect(e.prompt).toHaveBeenCalledOnce();
		// The event works once; after that the method falls back.
		expect(installer.state.method).toBe("none");
	});

	it("reports a prompt the person turned down", async () => {
		const { win, fire } = fakeWindow();
		const installer = createInstaller(win);
		fire(promptEvent("dismissed"));
		expect(await installer.install()).toBe("dismissed");
		expect(installer.state.outcome).toBe("dismissed");
	});

	it("uses navigator.install when the browser has it, and tells a cancel from a failure", async () => {
		const ok = createInstaller(fakeWindow({ install: async () => ({}) }).win);
		expect(ok.state.method).toBe("api");
		expect(await ok.install()).toBe("installed");
		const cancelled = createInstaller(fakeWindow({ install: async () => { throw new DOMException("no", "AbortError"); } }).win);
		expect(await cancelled.install()).toBe("dismissed");
		const failed = createInstaller(fakeWindow({ install: async () => { throw new DOMException("bad", "DataError"); } }).win);
		expect(await failed.install()).toBe("failed");
	});

	it("asks for the steps sheet on iPhone, where nothing can install from a button", async () => {
		const installer = createInstaller(fakeWindow({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) Version/26.1 Mobile Safari/604.1", touch: 5 }).win);
		expect(installer.state.method).toBe("ios");
		expect(await installer.install()).toBe("steps");
	});

	it("remembers an install, so the room stops suggesting it", () => {
		const { win, fire, storage } = fakeWindow();
		const installer = createInstaller(win);
		fire(new Event("appinstalled"));
		expect(installer.state.outcome).toBe("installed");
		expect(JSON.parse(storage.get("pd-install") ?? "{}").installed).toBe(true);
	});

	it("offers nothing inside the installed app", () => {
		const installer = createInstaller(fakeWindow({ standalone: true, install: async () => ({}) }).win);
		expect(installer.state.standalone).toBe(true);
		expect(installer.state.method).toBe("none");
	});
});
