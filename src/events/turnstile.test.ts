import { afterEach, describe, expect, it, vi } from "vitest";
import { turnstileToken } from "./turnstile";

interface RenderOptions {
	sitekey: string;
	callback(token: string): void;
	"error-callback"(): void;
}

/** A stand-in for Cloudflare's Turnstile script: answers the way the test says. */
function fakeTurnstile(answer: (options: RenderOptions) => void) {
	const turnstile = {
		rendered: [] as string[],
		render: vi.fn((container: HTMLElement, options: RenderOptions) => {
			turnstile.rendered.push(options.sitekey);
			expect(container.isConnected).toBe(true);
			queueMicrotask(() => answer(options));
			return "widget-1";
		}),
		remove: vi.fn(),
	};
	vi.stubGlobal("turnstile", turnstile);
	return turnstile;
}

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = "";
});

describe("turnstileToken", () => {
	it("shows the check, returns its token, then removes it", async () => {
		const turnstile = fakeTurnstile((o) => o.callback("token-123"));

		expect(await turnstileToken("site-key")).toBe("token-123");

		expect(turnstile.rendered).toEqual(["site-key"]);
		expect(turnstile.remove).toHaveBeenCalledWith("widget-1");
		expect(document.querySelector("[data-test=bot-check]")).toBeNull();
	});

	it("is null when the check fails", async () => {
		fakeTurnstile((o) => o["error-callback"]());
		expect(await turnstileToken("site-key")).toBeNull();
	});

	it("loads Cloudflare's script only when it is needed, and only once", async () => {
		const appended: HTMLScriptElement[] = [];
		const load = vi.fn((script: HTMLScriptElement) => {
			appended.push(script);
			fakeTurnstile((o) => o.callback("t"));
			script.dispatchEvent(new Event("load"));
		});

		expect(await turnstileToken("k", load)).toBe("t");
		expect(appended[0]?.src).toBe("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit");
		expect(await turnstileToken("k", load)).toBe("t");
		expect(load).toHaveBeenCalledTimes(1);
	});
});
