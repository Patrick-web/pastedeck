import { reactive } from "vue";
import { type IceServer, parseServerMessage, type PeerInfo } from "../../shared/signaling";

/** The part of the browser's WebSocket that the room connection uses. */
export interface RoomSocket {
	send(data: string | Uint8Array<ArrayBuffer>): void;
	/** Set to "arraybuffer" by event connections, which receive binary frames. */
	binaryType?: string;
	/** Bytes queued to send (browser WebSockets have it). */
	bufferedAmount?: number;
	close(code?: number, reason?: string): void;
	addEventListener(type: "open" | "message" | "close", listener: (event: { data?: unknown }) => void): void;
}

export type RoomStatus = "connecting" | "connected" | "reconnecting" | "full" | "closed";

export interface RoomState {
	status: RoomStatus;
	/** This device's id in the room, once welcomed. */
	selfId: string | null;
	/** The other devices in the room. */
	peers: PeerInfo[];
	/** STUN/TURN servers the room handed out when this device joined, if any. */
	iceServers: IceServer[] | null;
}

export interface RoomConnection {
	readonly state: RoomState;
	/** Send WebRTC connection details to one peer. Does nothing before joining. */
	sendSignal(to: string, data: object): void;
	close(): void;
}

export interface RoomConnectionOptions {
	/** The room's WebSocket URL, ending in /ws/<room-code>. */
	url: string;
	/** This device's name, shown to the others. */
	name: string;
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
	onSignal,
	onPeers = () => {},
	openSocket = (u) => new WebSocket(u),
}: RoomConnectionOptions): RoomConnection {
	const state = reactive<RoomState>({ status: "connecting", selfId: null, peers: [], iceServers: null });
	let socket: RoomSocket;
	let attempt = 0;
	let retryTimer: ReturnType<typeof setTimeout> | undefined;

	function connect() {
		const current = openSocket(url);
		socket = current;
		current.addEventListener("open", () => {
			current.send(JSON.stringify({ type: "join", name }));
		});
		current.addEventListener("message", (event) => {
			if (typeof event.data === "string") handle(event.data);
		});
		current.addEventListener("close", () => {
			if (current !== socket) return;
			state.selfId = null;
			state.peers = [];
			onPeers(null, []);
			if (state.status === "closed" || state.status === "full") return;
			state.status = "reconnecting";
			const delay = RETRY_DELAYS[Math.min(attempt, RETRY_DELAYS.length - 1)];
			attempt++;
			retryTimer = setTimeout(connect, delay);
		});
	}

	function handle(raw: string) {
		const message = parseServerMessage(raw);
		if (!message) return;
		switch (message.type) {
			case "welcome":
				attempt = 0;
				state.status = "connected";
				state.selfId = message.id;
				state.peers = message.peers;
				state.iceServers = message.iceServers ?? null;
				break;
			case "peer-joined":
				state.peers = [...state.peers.filter((peer) => peer.id !== message.peer.id), message.peer];
				break;
			case "peer-left":
				state.peers = state.peers.filter((peer) => peer.id !== message.id);
				break;
			case "signal":
				onSignal(message.from, message.data);
				return;
			case "error":
				if (message.error === "room-full") state.status = "full";
				return;
		}
		onPeers(state.selfId, [...state.peers]);
	}

	connect();

	return {
		state,
		sendSignal(to, data) {
			if (state.status !== "connected") return;
			socket.send(JSON.stringify({ type: "signal", to, data }));
		},
		close() {
			state.status = "closed";
			clearTimeout(retryTimer);
			socket.close(1000, "left the room");
		},
	};
}
