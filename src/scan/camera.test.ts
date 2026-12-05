import { afterEach, describe, expect, it, vi } from "vitest";
import { CameraError, canScan, startCamera } from "./camera";

function camera(getUserMedia: () => Promise<unknown>) {
	vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia: vi.fn(getUserMedia) } });
}
function pointer(coarse: boolean) {
	vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(pointer: coarse)" && coarse }));
}

afterEach(() => vi.unstubAllGlobals());

describe("canScan", () => {
	it("offers scanning on touch screens with a camera API", () => {
		camera(async () => ({}));
		pointer(true);
		expect(canScan()).toBe(true);
	});

	it("doesn't on a laptop or without a camera API (an http page)", () => {
		camera(async () => ({}));
		pointer(false);
		expect(canScan()).toBe(false);
		vi.stubGlobal("navigator", { ...navigator, mediaDevices: undefined });
		pointer(true);
		expect(canScan()).toBe(false);
	});
});

describe("startCamera", () => {
	it("asks for the rear camera, no sound, and stops every track when done", async () => {
		const track = { stop: vi.fn() };
		const stream = { getTracks: () => [track] };
		camera(async () => stream);
		const video = { srcObject: null as unknown, play: vi.fn(async () => {}) } as unknown as HTMLVideoElement;
		const stop = await startCamera(video);
		expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({ audio: false, video: { facingMode: { ideal: "environment" } } });
		expect(video.srcObject).toBe(stream);
		stop();
		expect(track.stop).toHaveBeenCalledOnce();
	});

	it("says whether the camera was blocked, missing or broke", async () => {
		const video = {} as HTMLVideoElement;
		const problem = async (name: string) => {
			camera(async () => Promise.reject(Object.assign(new Error(name), { name })));
			return startCamera(video).catch((error: CameraError) => error.problem);
		};
		expect(await problem("NotAllowedError")).toBe("blocked");
		expect(await problem("NotFoundError")).toBe("no-camera");
		expect(await problem("NotReadableError")).toBe("failed");
	});
});
