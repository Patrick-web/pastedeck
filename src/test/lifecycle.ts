import type { Lifecycle, LifecycleEvent } from "../room/lifecycle";

/** A page lifecycle the test drives by hand. */
export function fakeLifecycle(online = true) {
	const handlers = new Map<LifecycleEvent, Set<() => void>>();
	const life: Lifecycle & { emit(event: LifecycleEvent): void; setOnline(value: boolean): void } = {
		on(event, handler) {
			const set = handlers.get(event) ?? new Set();
			set.add(handler);
			handlers.set(event, set);
			return () => set.delete(handler);
		},
		online: () => online,
		emit(event) {
			if (event === "online") online = true;
			if (event === "offline") online = false;
			for (const handler of [...(handlers.get(event) ?? [])]) handler();
		},
		setOnline(value) {
			online = value;
		},
	};
	return life;
}
