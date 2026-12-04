import { describe, expect, it } from "vitest";
import { guessDeviceKind, guessDeviceName } from "./device";

describe("guessDeviceName", () => {
	it.each([
		["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15", "iPhone"],
		["Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15", "iPad"],
		["Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131 Mobile", "Android"],
		["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", "Mac"],
		["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36", "Windows PC"],
		["Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36", "Chromebook"],
		["Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36", "Linux PC"],
		["something else", "Device"],
	])("names %s", (userAgent, name) => {
		expect(guessDeviceName(userAgent)).toBe(name);
	});
});

describe("guessDeviceKind", () => {
	it.each([
		["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15", "phone"],
		["Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36", "phone"],
		["Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15", "tablet"],
		["Mozilla/5.0 (Linux; Android 15; Pixel Tablet) AppleWebKit/537.36 Chrome/131 Safari/537.36", "tablet"],
		["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", "computer"],
		["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36", "computer"],
		["something else", "computer"],
	])("calls %s a %s", (userAgent, kind) => {
		expect(guessDeviceKind(userAgent)).toBe(kind);
	});
});
