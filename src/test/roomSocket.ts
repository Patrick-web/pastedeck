import type { ServerMessage } from "../../shared/signaling";
import type { RoomSocket } from "../room/connection";

/** A WebSocket the test drives by hand. */
export class FakeSocket implements RoomSocket {
	sent: unknown[] = [];
	closed = false;
	private listeners: Record<string, Array<(event: { data?: unknown; code?: number }) => void>> = {};

	constructor(readonly url: string) {}

	addEventListener(type: string, listener: (event: { data?: unknown; code?: number }) => void) {
		(this.listeners[type] ??= []).push(listener);
	}
	send(data: string) {
		this.sent.push(JSON.parse(data));
	}
	close() {
		this.closed = true;
	}

	// Test controls
	open() {
		this.emit("open", {});
	}
	receive(message: ServerMessage | string) {
		this.emit("message", { data: typeof message === "string" ? message : JSON.stringify(message) });
	}
	drop(code = 1006) {
		this.emit("close", { code });
	}
	private emit(type: string, event: { data?: unknown; code?: number }) {
		for (const listener of this.listeners[type] ?? []) listener(event);
	}
}
