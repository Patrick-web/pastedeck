import { reactive } from "vue";
import { type DeviceKind, type IceServer, parseServerMessage, type PeerInfo, type SignalingError } from "../../shared/signaling";
import { CLOSE_NOT_ALLOWED, CLOSE_REPLACED, CLOSE_TOO_MANY } from "../../shared/closeCodes";
import type { DeviceIdentity } from "./deviceKey";
import { browserLifecycle, type Lifecycle } from "./lifecycle";

/** The part of the browser's WebSocket that the room connection uses. */
export interface RoomSocket {
	send(data: string | Uint8Array<ArrayBuffer>): void;
	/** Set to "arraybuffer" by event connections, which receive binary frames. */
	binaryType?: string;
	/** Bytes queued to send (browser WebSockets have it). */
	bufferedAmount?: number;
	close(code?: number, reason?: string): void;
	addEventListener(type: "open" | "message" | "close", listener: (event: { data?: unknown; code?: number }) => void): void;
}

export type RoomStatus = "connecting" | "connected" | "reconnecting" | "refused" | "full" | "closed";

/** Why the server refused the connection: this site isn't allowed, or too many connections from here. */
export type Refusal = "not-allowed" | "too-many";

/** Close codes the Worker refuses with, and what they mean. */
export const REFUSALS: ReadonlyMap<number, Refusal> = new Map([
	[CLOSE_NOT_ALLOWED, "not-allowed"],
	[CLOSE_TOO_MANY, "too-many"],
]);

export interface RoomState {
	status: RoomStatus;
	/** This device's id in the room, once welcomed. */
	selfId: string | null;
	/** The other devices in the room. */
	peers: PeerInfo[];
	/** STUN/TURN servers the room handed out when this device joined, if any. */
	iceServers: IceServer[] | null;
	/** Set while status is "refused". */
	refusal: Refusal | null;
	/** Reconnect attempts since the connection was last up. */
	attempt: number;
	/** The last error the room sent (for example "rate-limited"), until the next welcome. */
	error: SignalingError | null;
	/** The browser says there is no network. */
	offline: boolean;
}

export interface RoomConnection {
	readonly state: RoomState;
	/** Send WebRTC connection details to one peer. Does nothing before joining. */
	sendSignal(to: string, data: object): void;
	/** While reconnecting or refused: try again now instead of waiting. */
	retryNow(): void;
	/** Change this device's name: the room tells the others, and later joins use it. */
	rename(name: string): void;
	close(): void;
}

export interface RoomConnectionOptions {
	/** The room's WebSocket URL, ending in /ws/<room-code>. */
	url: string;
	/** This device's name, shown to the others. */
	name: string;
	/** What kind of device this is, shown to the others. */
	kind?: DeviceKind;
	/** This device's key, so the room gives it the same id each time it joins. */
	device?: DeviceIdentity;
	/** Network and page events: reconnect at once when either comes back. */
	lifecycle?: Lifecycle;
	/** Connection details another device sent. Check them before use. */
	onSignal: (from: string, data: Record<string, unknown>) => void;
	/** Called whenever this device's id or the list of other devices changes. */
	onPeers?: (selfId: string | null, peers: PeerInfo[]) => void;
	openSocket?: (url: string) => RoomSocket;
}

/** How long to wait before each reconnect attempt, in ms. The last one repeats. */
const RETRY_DELAYS = [1000, 2000, 5000, 10_000];

/**
 * Connect to a room and stay connected: join with this device's name, keep
 * the list of other devices, pass WebRTC connection details to and from
 * them, and reconnect with a growing delay if the connection drops.
 */
export function createRoomConnection({
	url,
	name,
	kind,
	device,
	lifecycle = browserLifecycle(),
	onSignal,
	onPeers = () => {},
	openSocket = (u) => new WebSocket(u),
}: RoomConnectionOptions): RoomConnection {
	const state = reactive<RoomState>({
		status: "connecting",
		selfId: null,
		peers: [],
		iceServers: null,
		refusal: null,
		attempt: 0,
		error: null,
		offline: !lifecycle.online(),
	});
	let socket: RoomSocket;
	let retryTimer: ReturnType<typeof setTimeout> | undefined;

	function connect() {
		const current = openSocket(url);
		socket = current;
		current.addEventListener("open", () => {
			current.send(JSON.stringify({ type: "join", name, ...(device ? { device: device.key() } : {}), ...(kind ? { kind } : {}) }));
		});
		current.addEventListener("message", (event) => {
			if (typeof event.data === "string") handle(event.data);
		});
		current.addEventListener("close", (event) => {
			if (current !== socket) return;
			if (state.status === "closed" || state.status === "full") {
				state.selfId = null;
				state.peers = [];
				onPeers(null, []);
				return;
			}
			// Otherwise keep the device list: direct links don't need the room once they
			// are up. The next welcome says who is still here.
			// Another tab with the same key (a duplicated tab) took this identity: carry on as a new device.
			if (event.code === CLOSE_REPLACED && device) {
				device.renew();
				state.status = "connecting";
				connect();
				return;
			}
			// A refusal won't go away by retrying on a timer; wait for retryNow().
			const refusal = REFUSALS.get(event.code ?? 0);
			if (refusal) {
				state.status = "refused";
				state.refusal = refusal;
				return;
			}
			state.status = "reconnecting";
			const delay = RETRY_DELAYS[Math.min(state.attempt, RETRY_DELAYS.length - 1)];
			state.attempt++;
			retryTimer = setTimeout(connect, delay);
		});
	}

	function handle(raw: string) {
		const message = parseServerMessage(raw);
		if (!message) return;
		switch (message.type) {
			case "welcome":
				state.attempt = 0;
				state.error = null;
				state.status = "connected";
				state.selfId = message.id;
				state.peers = message.peers;
				state.iceServers = message.iceServers ?? null;
				break;
			case "peer-joined": {
				const others = state.peers.filter((peer) => peer.id !== message.peer.id);
				// A device we already had came back on a new connection: let go of it first,
				// so the direct link to it starts over.
				if (others.length !== state.peers.length) onPeers(state.selfId, [...others]);
				state.peers = [...others, message.peer];
				break;
			}
			case "peer-left":
				state.peers = state.peers.filter((peer) => peer.id !== message.id);
				break;
			case "peer-renamed":
				state.peers = state.peers.map((peer) => (peer.id === message.id ? { ...peer, name: message.name } : peer));
				break;
			case "signal":
				onSignal(message.from, message.data);
				return;
			case "error":
				if (message.error === "room-full") state.status = "full";
				else state.error = message.error;
				return;
		}
		onPeers(state.selfId, [...state.peers]);
	}

	/** The network or the page is back: don't wait out the backoff. */
	function wake() {
		if (state.status !== "reconnecting") return;
		clearTimeout(retryTimer);
		state.status = "connecting";
		connect();
	}
	const stopListening = [
		lifecycle.on("online", () => {
			state.offline = false;
			wake();
		}),
		lifecycle.on("offline", () => (state.offline = true)),
		lifecycle.on("visible", wake),
	];

	connect();

	return {
		state,
		sendSignal(to, data) {
			if (state.status !== "connected") return;
			socket.send(JSON.stringify({ type: "signal", to, data }));
		},
		rename(newName) {
			name = newName;
			if (state.status === "connected") socket.send(JSON.stringify({ type: "rename", name }));
		},
		retryNow() {
			if (state.status !== "reconnecting" && state.status !== "refused") return;
			clearTimeout(retryTimer);
			state.status = "connecting";
			state.refusal = null;
			connect();
		},
		close() {
			state.status = "closed";
			clearTimeout(retryTimer);
			for (const stop of stopListening) stop();
			socket.close(1000, "left the room");
		},
	};
}
