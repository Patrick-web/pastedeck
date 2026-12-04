import type { ServerMessage } from "../../shared/signaling";
import type { RoomSocket } from "../room/connection";

/** A WebSocket the test drives by hand. */
export class FakeSocket implements RoomSocket {
	/** Text messages, parsed; binary messages as bytes. */
	sent: unknown[] = [];
	closed = false;
	binaryType = "blob";
	bufferedAmount = 0;
	private listeners: Record<string, Array<(event: { data?: unknown; code?: number }) => void>> = {};

	constructor(readonly url: string) {}

	addEventListener(type: string, listener: (event: { data?: unknown; code?: number }) => void) {
		(this.listeners[type] ??= []).push(listener);
	}
	send(data: string | Uint8Array) {
		this.sent.push(typeof data === "string" ? JSON.parse(data) : new Uint8Array(data));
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
	receiveBinary(data: ArrayBuffer) {
		this.emit("message", { data });
	}
	drop(code = 1006) {
		this.emit("close", { code });
	}
	private emit(type: string, event: { data?: unknown; code?: number }) {
		for (const listener of this.listeners[type] ?? []) listener(event);
	}
}
