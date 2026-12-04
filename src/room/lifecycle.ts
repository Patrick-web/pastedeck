/**
 * The page and network events a room reacts to. Phones close WebSockets and
 * WebRTC links when a page goes to the background or the screen locks, and
 * freeze hidden pages; the room reconnects as soon as it can, and fails
 * transfers clearly rather than leaving them stuck.
 */
export type LifecycleEvent =
	/** The network is back. */
	| "online"
	/** The network is gone. */
	| "offline"
	/** The page is in front again. */
	| "visible"
	/** The page is about to be frozen or put away: transfers won't survive. */
	| "freeze";

export interface Lifecycle {
	/** Call `handler` on each `event`; returns a function that stops it. */
	on(event: LifecycleEvent, handler: () => void): () => void;
	/** Whether the browser thinks it is online. */
	online(): boolean;
}

interface BrowserParts {
	window: EventTarget;
	document: EventTarget & { visibilityState: DocumentVisibilityState };
	navigator: { onLine: boolean };
}

/** Lifecycle events from the browser; tests pass their own parts. */
export function browserLifecycle(parts: BrowserParts | null = defaultParts()): Lifecycle {
	return {
		on(event, handler) {
			if (!parts) return () => {};
			const listen = (target: EventTarget, type: string, listener: () => void) => {
				target.addEventListener(type, listener);
				return () => target.removeEventListener(type, listener);
			};
			switch (event) {
				case "online":
				case "offline":
					return listen(parts.window, event, handler);
				case "visible":
					return listen(parts.document, "visibilitychange", () => {
						if (parts.document.visibilityState === "visible") handler();
					});
				case "freeze": {
					// "freeze" is Chrome's; "pagehide" covers Safari putting the page away.
					const stops = [listen(parts.document, "freeze", handler), listen(parts.window, "pagehide", handler)];
					return () => stops.forEach((stop) => stop());
				}
			}
		},
		online: () => parts?.navigator.onLine ?? true,
	};
}

function defaultParts(): BrowserParts | null {
	if (typeof window === "undefined" || typeof document === "undefined") return null;
	return { window, document, navigator };
}

/** What a page that never changes looks like: for tests and non-browser use. */
export const stillLifecycle: Lifecycle = { on: () => () => {}, online: () => true };

interface WakeLockApi {
	request(type: "screen"): Promise<{ release(): Promise<void> }>;
}

export interface WakeLock {
	/** Keep the screen on until the returned function is called (counted: several can hold it). */
	hold(): () => void;
}

/**
 * Keeps the screen on while a transfer runs, so a phone doesn't lock and kill
 * it. Does nothing where the browser has no Wake Lock API or refuses it.
 */
export function createWakeLock(api: WakeLockApi | undefined = defaultWakeLock()): WakeLock {
	let holders = 0;
	let sentinel: Promise<{ release(): Promise<void> } | null> | null = null;
	return {
		hold() {
			holders++;
			if (holders === 1 && api) sentinel = api.request("screen").catch(() => null);
			let released = false;
			return () => {
				if (released) return;
				released = true;
				holders--;
				if (holders > 0 || !sentinel) return;
				const held = sentinel;
				sentinel = null;
				void held.then((lock) => lock?.release().catch(() => {}));
			};
		},
	};
}

function defaultWakeLock(): WakeLockApi | undefined {
	return typeof navigator !== "undefined" && "wakeLock" in navigator ? (navigator.wakeLock as WakeLockApi) : undefined;
}
