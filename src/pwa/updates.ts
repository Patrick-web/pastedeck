import { reactive } from "vue";

/** The parts of navigator.serviceWorker used here, so tests can pass a fake. */
export interface WorkerContainer {
	controller: unknown;
	register(url: string): Promise<WorkerRegistrationLike>;
	addEventListener(type: "controllerchange", listener: () => void): void;
}
interface WorkerLike {
	state: string;
	postMessage(message: unknown): void;
	addEventListener(type: "statechange", listener: () => void): void;
}
interface WorkerRegistrationLike {
	installing: WorkerLike | null;
	waiting: WorkerLike | null;
	update(): Promise<unknown>;
	addEventListener(type: "updatefound", listener: () => void): void;
}

/**
 * Registers the service worker and says when a new version is waiting. It never switches
 * by itself (a transfer may be running): apply() does, when the person picks Reload.
 */
export function watchUpdates(container: WorkerContainer, { reload = () => location.reload() } = {}) {
	const state = reactive({ ready: false });
	let registration: WorkerRegistrationLike | null = null;
	// With no old version (first visit), a new worker is just the first one: nothing to announce.
	const hadVersion = container.controller !== null;

	const registered = container
		.register("/sw.js")
		.then((reg) => {
			registration = reg;
			if (reg.waiting && hadVersion) state.ready = true;
			reg.addEventListener("updatefound", () => {
				const next = reg.installing;
				next?.addEventListener("statechange", () => {
					if (next.state === "installed" && hadVersion) state.ready = true;
				});
			});
		})
		.catch(() => {
			/* no worker (private mode, old browser): the app works as a plain page */
		});

	let reloading = false;
	container.addEventListener("controllerchange", () => {
		if (!state.ready || reloading) return;
		reloading = true;
		reload();
	});

	return {
		state,
		/** Switch to the new version: it takes over, then the page reloads. */
		apply() {
			registration?.waiting?.postMessage("skip-waiting");
		},
		/** Look for a new version now. */
		async check() {
			await registered;
			await registration?.update().catch(() => undefined);
		},
	};
}

export type Updates = ReturnType<typeof watchUpdates>;

let appUpdatesWatch: Updates | null = null;

/** Start the service worker (built app only; the dev server has none). Called once from main.js. */
export function startUpdates(): void {
	if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
	appUpdatesWatch = watchUpdates(navigator.serviceWorker as unknown as WorkerContainer);
	// Rooms stay open for hours: look for a new version whenever the app comes back to the front.
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "visible") void appUpdatesWatch?.check();
	});
}

/** The app's update watch, or null without a service worker. */
export function appUpdates(): Updates | null {
	return appUpdatesWatch;
}
