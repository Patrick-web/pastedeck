/**
 * The camera for scanning: the rear camera into a <video>, and small frames taken from it.
 * Needs a secure page (https or localhost); `canScan()` says whether this device can.
 */
import type { Frame } from "./qrReader";

/** Why the camera couldn't start. */
export type CameraProblem = "blocked" | "no-camera" | "failed";

export class CameraError extends Error {
	constructor(readonly problem: CameraProblem) {
		super(problem);
	}
}

/** Frames are read at most this wide: enough for a code that fills the guide, and light to read. */
const FRAME_WIDTH = 640;

/** Whether to offer scanning: a camera API and a touch screen (phones and tablets; laptops show codes rather than scan them). */
export function canScan(): boolean {
	return typeof navigator.mediaDevices?.getUserMedia === "function" && window.matchMedia?.("(pointer: coarse)").matches === true;
}

/** Start the rear camera in `video`. Returns what stops it. */
export async function startCamera(video: HTMLVideoElement): Promise<() => void> {
	let stream: MediaStream;
	try {
		stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" } } });
	} catch (error) {
		const name = (error as { name?: string } | null)?.name;
		throw new CameraError(
			name === "NotAllowedError" || name === "SecurityError" ? "blocked"
			: name === "NotFoundError" || name === "OverconstrainedError" ? "no-camera"
			: "failed",
		);
	}
	const stop = () => stream.getTracks().forEach((track) => track.stop());
	video.srcObject = stream;
	try {
		await video.play();
	} catch {
		// Autoplay of a muted inline video is allowed; if it still refuses, frames just don't come.
	}
	return stop;
}

/** The video's current picture, scaled down, or null before the first one. */
export function grabFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): Frame | null {
	if (video.readyState < 2 || !video.videoWidth) return null;
	const scale = Math.min(1, FRAME_WIDTH / video.videoWidth);
	const width = Math.round(video.videoWidth * scale);
	const height = Math.round(video.videoHeight * scale);
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) return null;
	context.drawImage(video, 0, 0, width, height);
	return context.getImageData(0, 0, width, height);
}
