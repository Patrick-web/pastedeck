import { describe, expect, it } from "vitest";
import { routeFor } from "./swRoutes";

const ORIGIN = "https://pastedeck.pages.dev";
const req = (path: string, init: { method?: string; mode?: string } = {}) => ({ url: path.startsWith("http") ? path : `${ORIGIN}${path}`, method: init.method ?? "GET", mode: init.mode ?? "cors" });

describe("routeFor", () => {
	it("takes shares from other apps", () => {
		expect(routeFor(req("/share", { method: "POST", mode: "navigate" }), ORIGIN)).toBe("share");
	});

	it("serves pages network first, so a new version shows at once when online", () => {
		expect(routeFor(req("/", { mode: "navigate" }), ORIGIN)).toBe("page");
		expect(routeFor(req("/?do=new-room", { mode: "navigate" }), ORIGIN)).toBe("page");
	});

	it("serves the app's own files from the device", () => {
		expect(routeFor(req("/assets/index-abc.js"), ORIGIN)).toBe("file");
		expect(routeFor(req("/icon-192.png"), ORIGIN)).toBe("file");
		expect(routeFor(req("/site.webmanifest"), ORIGIN)).toBe("file");
	});

	it("never touches rooms, events, the API, other sites or anything but GET", () => {
		expect(routeFor(req("/ws/abc", { mode: "websocket" }), ORIGIN)).toBe("pass");
		expect(routeFor(req("/api/config"), ORIGIN)).toBe("pass");
		expect(routeFor(req("/api/events/abc/files/x"), ORIGIN)).toBe("pass");
		expect(routeFor(req("https://challenges.cloudflare.com/turnstile/v0/api.js"), ORIGIN)).toBe("pass");
		expect(routeFor(req("/assets/x.js", { method: "POST" }), ORIGIN)).toBe("pass");
		expect(routeFor(req("/sw.js"), ORIGIN)).toBe("pass");
	});
});
