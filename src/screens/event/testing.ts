import { vi } from "vitest";

/** A ResizeObserver that reports this size as soon as something is observed (jsdom has none). */
export function stubResize(width = 900, height = 400) {
	class FakeResizeObserver {
		constructor(private readonly callback: ResizeObserverCallback) {}
		observe(target: Element) {
			const entry = { target, contentRect: { width, height } } as unknown as ResizeObserverEntry;
			this.callback([entry], this as unknown as ResizeObserver);
		}
		unobserve() {}
		disconnect() {}
	}
	vi.stubGlobal("ResizeObserver", FakeResizeObserver);
}
