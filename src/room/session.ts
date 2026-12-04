import { reactive } from "vue";
import type { Paste, PasteChannel } from "../pastes/types";
import type { Progress } from "../transfer/receive";
import { createRoomConnection, type RoomSocket, type RoomState } from "./connection";
import { type DeviceIdentity, storedDevice } from "./deviceKey";
import { createPeerMesh, type PeerConnectionLike } from "./mesh";

export interface RoomSessionState {
	/** The room: connection status, this device's id and the other devices. */
	room: RoomState;
	/** Ids of the devices with an open direct connection. */
	connected: string[];
}

export interface RoomSession extends PasteChannel {
	readonly state: RoomSessionState;
	/** While reconnecting or refused: try to reach the room again now. */
	retryNow(): void;
	close(): void;
}

export interface RoomSessionOptions {
	url: string;
	name: string;
	/** This device's key; by default one kept for this browser tab. */
	device?: DeviceIdentity;
	/** Largest incoming file accepted, in bytes. */
	maxBytes: number;
	onPaste: (paste: Paste) => void;
	onProgress?: (progress: Progress) => void;
	openSocket?: (url: string) => RoomSocket;
	createConnection?: (iceServers: RTCIceServer[]) => PeerConnectionLike;
}

/**
 * Being in a room: the room connection introduces this device to the
 * others, and a direct WebRTC connection to each of them carries the pastes.
 */
export function createRoomSession(options: RoomSessionOptions): RoomSession {
	const mesh = createPeerMesh({
		maxBytes: options.maxBytes,
		sendSignal: (to, data) => room.sendSignal(to, data),
		onPaste: options.onPaste,
		onProgress: options.onProgress,
		iceServers: () => room.state.iceServers,
		createConnection: options.createConnection,
	});
	const room = createRoomConnection({
		url: options.url,
		name: options.name,
		device: options.device ?? storedDevice(),
		openSocket: options.openSocket,
		onSignal: (from, data) => mesh.handleSignal(from, data),
		onPeers: (selfId, peers) => mesh.update(selfId, peers),
	});
	const state: RoomSessionState = reactive({
		get room() {
			return room.state;
		},
		get connected() {
			return mesh.state.connected;
		},
	});

	return {
		state,
		get connected() {
			return room.state.status === "connected";
		},
		async send(paste, onProgress) {
			if (room.state.status !== "connected") return "not-connected";
			return mesh.send(paste, onProgress);
		},
		retryNow() {
			room.retryNow();
		},
		close() {
			mesh.close();
			room.close();
		},
	};
}
