import { reactive } from "vue";
import type { PeerInfo } from "../../shared/signaling";
import type { Paste, SendResult } from "../pastes/types";
import type { DataChannelLike } from "../transfer/channel";
import { createReceiver, type Progress, type Receiver } from "../transfer/receive";
import { fitsInMessage, sendOverChannel } from "../transfer/send";

/** A data channel as the mesh uses it. */
export type MeshChannel = DataChannelLike & { binaryType: BinaryType; close(): void };

/** The part of RTCPeerConnection the mesh uses, so tests can supply a fake. */
export interface PeerConnectionLike {
	readonly remoteDescription: RTCSessionDescriptionInit | null;
	readonly connectionState: RTCPeerConnectionState;
	createDataChannel(label: string, init?: RTCDataChannelInit): MeshChannel;
	createOffer(): Promise<RTCSessionDescriptionInit>;
	createAnswer(): Promise<RTCSessionDescriptionInit>;
	setLocalDescription(description: RTCSessionDescriptionInit): Promise<void>;
	setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void>;
	addIceCandidate(candidate: RTCIceCandidateInit): Promise<void>;
	addEventListener(
		type: "icecandidate",
		handler: (event: { candidate: { toJSON(): RTCIceCandidateInit } | null }) => void,
	): void;
	addEventListener(type: "datachannel", handler: (event: { channel: MeshChannel }) => void): void;
	addEventListener(type: "connectionstatechange", handler: () => void): void;
	close(): void;
}

export type Signal =
	| { description: { type: "offer" | "answer"; sdp: string } }
	| { candidate: RTCIceCandidateInit };

export type MeshSendResult = Extract<SendResult, "sent" | "too-big" | "no-peers" | "failed">;

export interface PeerMesh {
	/** Ids of the devices with an open data channel. */
	readonly state: { connected: string[] };
	/** Call whenever this device's id or the room's peer list changes. */
	update(selfId: string | null, peers: PeerInfo[]): void;
	/** A signal another device sent through the room. */
	handleSignal(from: string, data: unknown): void;
	/** Send a paste to every connected device. */
	send(paste: Paste, onProgress?: (bytesSent: number) => void): Promise<MeshSendResult>;
	close(): void;
}

export interface PeerMeshOptions {
	/** Largest incoming file accepted, in bytes. */
	maxBytes: number;
	sendSignal: (to: string, data: Signal) => void;
	onPaste: (paste: Paste) => void;
	onProgress?: (progress: Progress) => void;
	/** The STUN/TURN servers to use for each new connection; null for Cloudflare's public STUN only. */
	iceServers?: () => RTCIceServer[] | null;
	createConnection?: (iceServers: RTCIceServer[]) => PeerConnectionLike;
}

/** Wait before offering again after a connection fails, in ms. */
const RETRY_MS = 2000;

/** Used when the room hands out no servers: a free public STUN server, no TURN. */
const PUBLIC_STUN: RTCIceServer[] = [{ urls: ["stun:stun.cloudflare.com:3478"] }];

interface Peer {
	pc: PeerConnectionLike;
	channel: MeshChannel | null;
	/** Candidates that arrived before the remote description. */
	pending: RTCIceCandidateInit[];
	receiver: Receiver;
	/** Signals from this peer are handled one at a time, in order. */
	queue: Promise<void>;
	retry?: ReturnType<typeof setTimeout>;
}

/**
 * Direct WebRTC connections to every other device in the room, one data
 * channel each. The room only carries the connection details ("signals");
 * pastes go device to device. For each pair, the device with the lower id
 * makes the offer, so the two never offer at the same time.
 */
export function createPeerMesh({
	maxBytes,
	sendSignal,
	onPaste,
	onProgress,
	iceServers = () => null,
	createConnection = (servers) => new RTCPeerConnection({ iceServers: servers }),
}: PeerMeshOptions): PeerMesh {
	const state = reactive({ connected: [] as string[] });
	const peers = new Map<string, Peer>();
	let selfId: string | null = null;
	let present = new Set<string>();

	const isOfferer = (peerId: string) => selfId !== null && selfId < peerId;

	function setConnected(peerId: string, connected: boolean) {
		const others = state.connected.filter((id) => id !== peerId);
		state.connected = connected ? [...others, peerId] : others;
	}

	function open(peerId: string) {
		const pc = createConnection(iceServers() ?? PUBLIC_STUN);
		const peer: Peer = {
			pc,
			channel: null,
			pending: [],
			receiver: createReceiver({ maxBytes, onPaste, onProgress }),
			queue: Promise.resolve(),
		};
		peers.set(peerId, peer);

		pc.addEventListener("icecandidate", (event) => {
			if (event.candidate) sendSignal(peerId, { candidate: event.candidate.toJSON() });
		});
		pc.addEventListener("datachannel", (event) => attach(peerId, peer, event.channel));
		pc.addEventListener("connectionstatechange", () => {
			if (pc.connectionState === "failed") failed(peerId, peer);
		});

		if (isOfferer(peerId)) {
			attach(peerId, peer, pc.createDataChannel("pastes", { ordered: true }));
			peer.queue = peer.queue.then(async () => {
				const offer = await pc.createOffer();
				await pc.setLocalDescription(offer);
				sendSignal(peerId, { description: { type: "offer", sdp: offer.sdp ?? "" } });
			});
			peer.queue.catch(() => failed(peerId, peer));
		}
		return peer;
	}

	function attach(peerId: string, peer: Peer, channel: MeshChannel) {
		peer.channel = channel;
		channel.binaryType = "arraybuffer";
		channel.addEventListener("message", (event) => peer.receiver.handle(event.data));
		channel.addEventListener("open", () => setConnected(peerId, true));
		channel.addEventListener("close", () => {
			if (peers.get(peerId) === peer) setConnected(peerId, false);
			peer.receiver.clear();
		});
		if (channel.readyState === "open") setConnected(peerId, true);
	}

	function drop(peerId: string) {
		const peer = peers.get(peerId);
		if (!peer) return;
		clearTimeout(peer.retry);
		peers.delete(peerId);
		setConnected(peerId, false);
		peer.receiver.clear();
		peer.pc.close();
	}

	function failed(peerId: string, peer: Peer) {
		if (peers.get(peerId) !== peer) return;
		drop(peerId);
		if (!present.has(peerId)) return;
		// The offerer tries again; the answerer gets ready for its new offer.
		if (isOfferer(peerId)) {
			setTimeout(() => {
				if (present.has(peerId) && !peers.has(peerId)) open(peerId);
			}, RETRY_MS);
		} else {
			open(peerId);
		}
	}

	async function applySignal(peerId: string, signal: Signal) {
		let peer = peers.get(peerId);
		if (!peer) return;
		if ("candidate" in signal) {
			if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(signal.candidate).catch(() => {});
			else peer.pending.push(signal.candidate);
			return;
		}
		const { description } = signal;
		if (description.type === "offer") {
			if (isOfferer(peerId)) return;
			if (peer.pc.remoteDescription) {
				// The other device started over (it lost the connection): so do we.
				const pending = peer.pending;
				drop(peerId);
				peer = open(peerId);
				peer.pending = pending;
			}
			await peer.pc.setRemoteDescription(description);
			await flushCandidates(peer);
			const answer = await peer.pc.createAnswer();
			await peer.pc.setLocalDescription(answer);
			sendSignal(peerId, { description: { type: "answer", sdp: answer.sdp ?? "" } });
		} else {
			if (!isOfferer(peerId) || peer.pc.remoteDescription) return;
			await peer.pc.setRemoteDescription(description);
			await flushCandidates(peer);
		}
	}

	async function flushCandidates(peer: Peer) {
		for (const candidate of peer.pending.splice(0)) await peer.pc.addIceCandidate(candidate).catch(() => {});
	}

	return {
		state,
		update(id, list) {
			selfId = id;
			present = new Set(id ? list.map((peer) => peer.id) : []);
			for (const peerId of peers.keys()) if (!present.has(peerId)) drop(peerId);
			for (const peerId of present) if (!peers.has(peerId)) open(peerId);
		},
		handleSignal(from, data) {
			const peer = peers.get(from);
			const signal = parseSignal(data);
			if (!peer || !signal) return;
			peer.queue = peer.queue
				.then(() => applySignal(from, signal))
				.catch(() => {
					const current = peers.get(from);
					if (current) failed(from, current);
				});
		},
		async send(paste, onProgress = () => {}) {
			const channels = state.connected
				.map((id) => peers.get(id)?.channel)
				.filter((channel): channel is MeshChannel => channel?.readyState === "open");
			if (channels.length === 0) return "no-peers";
			if (!fitsInMessage(paste)) return "too-big";
			const sent = channels.map(() => 0);
			const results = await Promise.allSettled(
				channels.map((channel, i) =>
					sendOverChannel(channel, paste, (bytes) => {
						sent[i] = bytes;
						onProgress(Math.floor(sent.reduce((a, b) => a + b, 0) / channels.length));
					}),
				),
			);
			return results.every((result) => result.status === "fulfilled") ? "sent" : "failed";
		},
		close() {
			present = new Set();
			for (const peerId of [...peers.keys()]) drop(peerId);
		},
	};
}

/** Check a signal another device sent. Copies only known fields. */
export function parseSignal(data: unknown): Signal | null {
	if (!isObject(data)) return null;
	if (isObject(data.description)) {
		const { type, sdp } = data.description;
		if ((type !== "offer" && type !== "answer") || typeof sdp !== "string") return null;
		return { description: { type, sdp } };
	}
	if (isObject(data.candidate)) {
		const { candidate, sdpMid, sdpMLineIndex, usernameFragment } = data.candidate;
		if (typeof candidate !== "string") return null;
		const init: RTCIceCandidateInit = { candidate };
		if (typeof sdpMid === "string" || sdpMid === null) init.sdpMid = sdpMid;
		if (typeof sdpMLineIndex === "number" || sdpMLineIndex === null) init.sdpMLineIndex = sdpMLineIndex;
		if (typeof usernameFragment === "string" || usernameFragment === null) init.usernameFragment = usernameFragment;
		return { candidate: init };
	}
	return null;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
