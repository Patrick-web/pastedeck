import { reactive } from "vue";
import type { Paste, PasteChannel } from "../pastes/types";
import type { IncomingProgress } from "../transfer/receive";
import { createRoomConnection, type RoomSocket, type RoomState } from "./connection";
import { type DeviceIdentity, storedDevice } from "./deviceKey";
import { guessDeviceKind } from "./device";
import { browserLifecycle, createWakeLock, type Lifecycle, type WakeLock } from "./lifecycle";
import type { DeviceKind } from "../../shared/signaling";
import { createPeerMesh, type PeerConnectionLike, type Unreachable } from "./mesh";

export interface RoomSessionState {
	/** The room: connection status, this device's id and the other devices. */
	room: RoomState;
	/** Ids of the devices with an open direct connection. */
	connected: string[];
	/** Ids of connected devices reached through a TURN relay rather than directly. */
	relayed: string[];
	/** Devices in the room it gave up linking to, and why ("no-relay": the room had no TURN relay). */
	unreachable: Record<string, Unreachable>;
}

export interface RoomSession extends PasteChannel {
	readonly state: RoomSessionState;
	/** While reconnecting or refused: try to reach the room again now. */
	retryNow(): void;
	/** Change this device's name in the room, without leaving it. */
	rename(name: string): void;
	/** Try again to link to a device it gave up on. */
	retryPeer(peerId: string): void;
	close(): void;
}

export interface RoomSessionOptions {
	url: string;
	name: string;
	/** This device's key; by default one kept for this browser tab. */
	device?: DeviceIdentity;
	/** What kind of device this is; by default guessed from the browser. */
	kind?: DeviceKind;
	/** Network and page events; by default the browser's. */
	lifecycle?: Lifecycle;
	/** Keeps the screen on during transfers; by default the browser's Wake Lock. */
	wakeLock?: WakeLock;
	/** Largest incoming file accepted, in bytes. */
	maxBytes: number;
	/**
	 * `from` is the sending device's id. Check the paste with readIncomingPaste
	 * before use; return false if it doesn't check out, so the sender is told.
	 */
	onPaste: (paste: Paste, from: string) => boolean | void;
	/** A file arriving; `progress.from` is the sending device's id. */
	onProgress?: (progress: IncomingProgress) => void;
	openSocket?: (url: string) => RoomSocket;
	createConnection?: (iceServers: RTCIceServer[]) => PeerConnectionLike;
}

/**
 * Being in a room: the room connection introduces this device to the
 * others, and a direct WebRTC connection to each of them carries the pastes.
 */
export function createRoomSession(options: RoomSessionOptions): RoomSession {
	const lifecycle = options.lifecycle ?? browserLifecycle();
	const wakeLock = options.wakeLock ?? createWakeLock();
	/** Files arriving, by id: lets go of the screen when each is done. */
	const arriving = new Map<string, () => void>();
	const mesh = createPeerMesh({
		maxBytes: options.maxBytes,
		sendSignal: (to, data) => room.sendSignal(to, data),
		onPaste: options.onPaste,
		onProgress: (progress) => {
			const finished = progress.done || progress.failed;
			if (!finished && !arriving.has(progress.id)) arriving.set(progress.id, wakeLock.hold());
			if (finished) {
				arriving.get(progress.id)?.();
				arriving.delete(progress.id);
			}
			options.onProgress?.(progress);
		},
		iceServers: () => room.state.iceServers,
		createConnection: options.createConnection,
	});
	const room = createRoomConnection({
		url: options.url,
		name: options.name,
		device: options.device ?? storedDevice(),
		lifecycle,
		kind: options.kind ?? guessDeviceKind(globalThis.navigator?.userAgent ?? ""),
		openSocket: options.openSocket,
		onSignal: (from, data) => mesh.handleSignal(from, data),
		onPeers: (selfId, peers) => mesh.update(selfId, peers),
	});
	// Transfers won't survive the page being frozen or put away: stop them now and say so.
	const stopFreeze = lifecycle.on("freeze", () => mesh.suspend());

	const state: RoomSessionState = reactive({
		get room() {
			return room.state;
		},
		get connected() {
			return mesh.state.connected;
		},
		get relayed() {
			return mesh.state.relayed;
		},
		get unreachable() {
			return mesh.state.unreachable;
		},
	});

	return {
		state,
		/** In the room, or reconnecting to it: direct links keep working meanwhile. */
		get connected() {
			return room.state.selfId !== null;
		},
		async send(paste, onProgress, options) {
			if (room.state.selfId === null) return "not-connected";
			const release = wakeLock.hold();
			try {
				return await mesh.send(paste, onProgress, options);
			} finally {
				release();
			}
		},
		cancel(id, peerId) {
			mesh.cancel(id, peerId);
		},
		rename(name) {
			room.rename(name);
		},
		retryPeer(peerId) {
			mesh.retryPeer(peerId);
		},
		retryNow() {
			room.retryNow();
		},
		close() {
			stopFreeze();
			mesh.close();
			room.close();
			for (const release of arriving.values()) release();
			arriving.clear();
		},
	};
}
