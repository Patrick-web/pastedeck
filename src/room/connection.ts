import { reactive } from "vue";
import { MAX_MESSAGE_BYTES, parseServerMessage, type PeerInfo, type RoomTextPaste } from "../../shared/signaling";
import type { Paste, PasteChannel, SendResult } from "../pastes/types";

/** The part of the browser's WebSocket that the room connection uses. */
export interface RoomSocket {
	send(data: string): void;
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
}

export interface RoomConnection extends PasteChannel {
	readonly state: RoomState;
	close(): void;
}

export interface RoomConnectionOptions {
	/** The room's WebSocket URL, ending in /ws/<room-code>. */
	url: string;
	/** This device's name, shown to the others. */
	name: string;
	onPaste: (paste: RoomTextPaste, from: string) => void;
	openSocket?: (url: string) => RoomSocket;
}

/** How long to wait before each reconnect attempt, in ms. The last one repeats. */
const RETRY_DELAYS = [1000, 2000, 5000, 10_000];

const encoder = new TextEncoder();

/**
 * Connect to a room and stay connected: join with this device's name, keep
 * the list of other devices, send and receive text pastes, and reconnect
 * with a growing delay if the connection drops.
 */
export function createRoomConnection({
	url,
	name,
	onPaste,
	openSocket = (u) => new WebSocket(u),
}: RoomConnectionOptions): RoomConnection {
	const state = reactive<RoomState>({ status: "connecting", selfId: null, peers: [] });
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
				return;
			case "peer-joined":
				state.peers = [...state.peers.filter((peer) => peer.id !== message.peer.id), message.peer];
				return;
			case "peer-left":
				state.peers = state.peers.filter((peer) => peer.id !== message.id);
				return;
			case "paste":
				onPaste(message.paste, message.from);
				return;
			case "error":
				if (message.error === "room-full") state.status = "full";
				return;
			case "signal":
				// WebRTC arrives in step 5.
				return;
		}
	}

	connect();

	return {
		state,
		get connected() {
			return state.status === "connected";
		},
		send(paste: Paste): Exclude<SendResult, "empty"> {
			if (paste.paste_type === "image" || paste.paste_type === "file") return "files-unavailable";
			if (state.status !== "connected") return "not-connected";
			const data = JSON.stringify({ type: "paste", paste });
			if (encoder.encode(data).length > MAX_MESSAGE_BYTES) return "too-big";
			socket.send(data);
			return "sent";
		},
		close() {
			state.status = "closed";
			clearTimeout(retryTimer);
			socket.close(1000, "left the room");
		},
	};
}
