import { describe, expect, it, vi } from "vitest";
import { watchUpdates, type WorkerContainer } from "./updates";

class FakeWorker extends EventTarget {
	state = "installing";
	postMessage = vi.fn();
	become(state: string) {
		this.state = state;
		this.dispatchEvent(new Event("statechange"));
	}
}

function setup({ controlled = true, waiting = null as FakeWorker | null } = {}) {
	const registration = Object.assign(new EventTarget(), { installing: null as FakeWorker | null, waiting, update: vi.fn(async () => {}) });
	const container = Object.assign(new EventTarget(), {
		controller: controlled ? {} : null,
		register: vi.fn(async () => registration),
	}) as unknown as WorkerContainer & EventTarget;
	const reload = vi.fn();
	const watch = watchUpdates(container, { reload });
	return { registration, container, reload, watch };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("watchUpdates", () => {
	it("says an update is ready once a new version has installed", async () => {
		const { registration, watch } = setup();
		await flush();
		expect(watch.state.ready).toBe(false);
		const next = new FakeWorker();
		registration.installing = next;
		registration.dispatchEvent(new Event("updatefound"));
		next.become("installed");
		expect(watch.state.ready).toBe(true);
	});

	it("says nothing on the first visit, when there was no old version", async () => {
		const { registration, watch } = setup({ controlled: false });
		await flush();
		const first = new FakeWorker();
		registration.installing = first;
		registration.dispatchEvent(new Event("updatefound"));
		first.become("installed");
		expect(watch.state.ready).toBe(false);
	});

	it("notices a version that was already waiting, and reloads only after it takes over", async () => {
		const waiting = new FakeWorker();
		const { container, reload, watch } = setup({ waiting });
		await flush();
		expect(watch.state.ready).toBe(true);
		watch.apply();
		expect(waiting.postMessage).toHaveBeenCalledWith("skip-waiting");
		expect(reload).not.toHaveBeenCalled();
		container.dispatchEvent(new Event("controllerchange"));
		expect(reload).toHaveBeenCalledOnce();
	});

	it("checks for a new version when asked (when the app comes back to the front)", async () => {
		const { registration, watch } = setup();
		await flush();
		await watch.check();
		expect(registration.update).toHaveBeenCalled();
	});
});
