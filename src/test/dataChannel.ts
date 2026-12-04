import type { DataChannelLike } from "../transfer/channel";

type Listener = (event: { data: string | ArrayBuffer }) => void;

/**
 * One end of a fake RTCDataChannel. Messages reach the other end one per
 * timer tick, so `bufferedAmount` grows when the sender outpaces it, like
 * a real channel on a slow link.
 */
export class FakeDataChannel implements DataChannelLike {
	readyState: RTCDataChannelState = "open";
	bufferedAmount = 0;
	bufferedAmountLowThreshold = 0;
	/** The most bytes that were ever waiting to be delivered. */
	maxBuffered = 0;
	peer: FakeDataChannel | null = null;
	private sizes: number[] = [];
	private queue: Array<string | ArrayBuffer> = [];
	private listeners = new Map<string, Set<Listener>>();
	private idle: Array<() => void> = [];

	addEventListener(type: string, listener: Listener) {
		if (!this.listeners.has(type)) this.listeners.set(type, new Set());
		this.listeners.get(type)?.add(listener);
	}
	removeEventListener(type: string, listener: Listener) {
		this.listeners.get(type)?.delete(listener);
	}

	send(data: string | ArrayBuffer) {
		if (this.readyState !== "open") throw new Error("channel not open");
		const size = typeof data === "string" ? data.length : data.byteLength;
		if (typeof data !== "string") this.sizes.push(data.byteLength);
		this.queue.push(typeof data === "string" ? data : data.slice(0));
		this.bufferedAmount += size;
		this.maxBuffered = Math.max(this.maxBuffered, this.bufferedAmount);
		if (this.queue.length === 1) setTimeout(() => this.deliver(), 0);
	}

	close() {
		this.readyState = "closed";
		this.emit("close", { data: "" });
		if (this.peer && this.peer.readyState !== "closed") this.peer.close();
	}

	/** Test control: the channel finished opening. */
	emitOpen() {
		this.emit("open", { data: "" });
	}

	/** Sizes of the binary messages sent, in order. */
	binarySizes() {
		return [...this.sizes];
	}

	/** Resolves once everything sent has been delivered. */
	flush(): Promise<void> {
		if (this.queue.length === 0) return Promise.resolve();
		return new Promise((resolve) => this.idle.push(resolve));
	}

	private deliver() {
		const data = this.queue.shift();
		if (data === undefined) return;
		this.bufferedAmount -= typeof data === "string" ? data.length : data.byteLength;
		this.peer?.emit("message", { data });
		if (this.bufferedAmount <= this.bufferedAmountLowThreshold) this.emit("bufferedamountlow", { data: "" });
		if (this.queue.length > 0) setTimeout(() => this.deliver(), 0);
		else for (const resolve of this.idle.splice(0)) resolve();
	}

	private emit(type: string, event: { data: string | ArrayBuffer }) {
		for (const listener of this.listeners.get(type) ?? []) listener(event);
	}
}

/** Two fake data channels joined to each other. */
export function fakeDataChannelPair(): [FakeDataChannel, FakeDataChannel] {
	const a = new FakeDataChannel();
	const b = new FakeDataChannel();
	a.peer = b;
	b.peer = a;
	return [a, b];
}
