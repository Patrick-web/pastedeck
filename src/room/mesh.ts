import { reactive } from "vue";
import type { PeerInfo } from "../../shared/signaling";
import { type Paste, pasteBytes, type SendOptions, type SendResult } from "../pastes/types";
import type { DataChannelLike } from "../transfer/channel";
import type { Answer } from "../transfer/protocol";
import { createReceiver, type IncomingProgress, type Receiver } from "../transfer/receive";
import { fitsInMessage, sendOverChannel } from "../transfer/send";
import { isRelayed, type StatsLike, statsEntries } from "./relay";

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
	/** Used to tell whether the connection goes through a TURN relay; without it, it counts as direct. */
	getStats?(): Promise<StatsLike>;
	close(): void;
}

export type Signal =
	| { description: { type: "offer" | "answer"; sdp: string } }
	| { candidate: RTCIceCandidateInit }
	/** The answering device was asked to try again after giving up: the offerer starts over. */
	| { retry: true };

/**
 * Why a device couldn't be reached: the room handed out no TURN relay to fall
 * back on (strict networks need one), or it failed even so.
 */
export type Unreachable = "no-relay" | "failed";

/** Failed attempts at a link before giving up on a device until asked to try again. */
export const MAX_LINK_ATTEMPTS = 3;

export type MeshSendResult = Extract<SendResult, "sent" | "too-big" | "no-peers" | "failed">;

export interface PeerMesh {
	readonly state: {
		/** Ids of the devices with an open data channel. */
		connected: string[];
		/** Ids of connected devices whose connection goes through a TURN relay rather than directly. */
		relayed: string[];
		/** Devices in the room it gave up linking to, and why. `retryPeer` tries again. */
		unreachable: Record<string, Unreachable>;
	};
	/** Call whenever this device's id or the room's peer list changes. */
	update(selfId: string | null, peers: PeerInfo[]): void;
	/** A signal another device sent through the room. */
	handleSignal(from: string, data: unknown): void;
	/** Try again to link to a device it gave up on (from either end). */
	retryPeer(peerId: string): void;
	/**
	 * Send a paste to every connected device, or only to `options.to`.
	 * `onProgress` gets the bytes sent averaged over the devices;
	 * `options.onPeerProgress` gets each device's own progress.
	 */
	send(paste: Paste, onProgress?: (bytesSent: number) => void, options?: SendOptions): Promise<MeshSendResult>;
	/**
	 * Stop a file: one this device is sending (to `peerId`, or every device), or
	 * one arriving here (from `peerId`, or any device). Both ends are told.
	 */
	cancel(id: string, peerId?: string): void;
	/** The page is about to be frozen or put away: stop every transfer both ways, reason "suspended". */
	suspend(): void;
	close(): void;
}

export interface PeerMeshOptions {
	/** Largest incoming file accepted, in bytes. */
	maxBytes: number;
	sendSignal: (to: string, data: Signal) => void;
	/**
	 * A paste arrived; `from` is the id of the device that sent it. Check it with
	 * readIncomingPaste before use, and return false if it doesn't check out: the
	 * sender is told it was refused. Otherwise it is told the paste arrived.
	 */
	onPaste: (paste: Paste, from: string) => boolean | void;
	/** A file arriving; `progress.from` is the sending device's id. */
	onProgress?: (progress: IncomingProgress) => void;
	/** The STUN/TURN servers to use for each new connection; null for Cloudflare's public STUN only. */
	iceServers?: () => RTCIceServer[] | null;
	createConnection?: (iceServers: RTCIceServer[]) => PeerConnectionLike;
}

/**
 * How long to keep the open link of a device the room says left, in ms, in
 * case only its room connection dropped. Nothing new is sent to it meanwhile:
 * it isn't shown in the room, so it mustn't quietly receive anything.
 */
export const LEFT_GRACE_MS = 30_000;

/**
 * How long a link may take to open, in ms, before it counts as a failed attempt. The browser
 * only reports "failed" once both ends have started; a device that never answers (a locked
 * phone, a tab put away, a stale page) would otherwise leave it "connecting" for ever.
 */
export const LINK_TIMEOUT_MS = 15_000;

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
	/** Runs out if the link hasn't opened in LINK_TIMEOUT_MS. */
	deadline?: ReturnType<typeof setTimeout>;
	/** Set while the room says this device left: closes the link when it runs out. */
	leftTimer?: ReturnType<typeof setTimeout>;
	/** Pastes sent to this device that it hasn't answered about yet, by paste id. */
	waiting: Map<string, (answer: Answer) => void>;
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
	const state = reactive({ connected: [] as string[], relayed: [] as string[], unreachable: {} as Record<string, Unreachable> });
	/** Failed link attempts in a row, per device. */
	const attempts = new Map<string, number>();

	/** Forget that a device was unreachable or failing: it left, worked, or we try again. */
	function resetAttempts(peerId: string) {
		attempts.delete(peerId);
		if (peerId in state.unreachable) {
			const rest = { ...state.unreachable };
			delete rest[peerId];
			state.unreachable = rest;
		}
	}

	const hasRelay = () =>
		(iceServers() ?? []).some((server) => [server.urls].flat().some((url) => /^turns?:/.test(url)));
	const peers = new Map<string, Peer>();
	/** Files being sent, by paste id, then device id: how to stop each. */
	const sending = new Map<string, Map<string, AbortController>>();
	let selfId: string | null = null;
	let present = new Set<string>();

	const isOfferer = (peerId: string) => selfId !== null && selfId < peerId;

	function setConnected(peerId: string, connected: boolean) {
		const others = state.connected.filter((id) => id !== peerId);
		state.connected = connected ? [...others, peerId] : others;
		if (!connected) setRelayed(peerId, false);
	}

	function setRelayed(peerId: string, relayed: boolean) {
		if (state.relayed.includes(peerId) === relayed) return;
		const others = state.relayed.filter((id) => id !== peerId);
		state.relayed = relayed ? [...others, peerId] : others;
	}

	/** Ask the connection which path it uses; ignore the answer if the peer has gone or reconnected since. */
	function checkRelay(peerId: string, peer: Peer) {
		if (!peer.pc.getStats) return;
		peer.pc
			.getStats()
			.then((report) => {
				if (peers.get(peerId) !== peer || !state.connected.includes(peerId)) return;
				setRelayed(peerId, isRelayed(statsEntries(report)));
			})
			.catch(() => {});
	}

	function open(peerId: string) {
		const pc = createConnection(iceServers() ?? PUBLIC_STUN);
		const peer: Peer = {
			pc,
			channel: null,
			pending: [],
			receiver: createReceiver({
				maxBytes,
				onPaste: (paste) => onPaste(paste, peerId),
				onProgress: onProgress && ((progress) => onProgress({ ...progress, from: peerId })),
				reply: (message) => {
					if (peer.channel?.readyState === "open") peer.channel.send(JSON.stringify(message));
				},
				onAnswer: (id, answer) => peer.waiting.get(id)?.(answer),
			}),
			queue: Promise.resolve(),
			waiting: new Map(),
		};
		peers.set(peerId, peer);
		peer.deadline = setTimeout(() => {
			if (peer.channel?.readyState !== "open") failed(peerId, peer);
		}, LINK_TIMEOUT_MS);

		pc.addEventListener("icecandidate", (event) => {
			if (event.candidate) sendSignal(peerId, { candidate: event.candidate.toJSON() });
		});
		pc.addEventListener("datachannel", (event) => attach(peerId, peer, event.channel));
		pc.addEventListener("connectionstatechange", () => {
			if (pc.connectionState === "failed") failed(peerId, peer);
			// The path can change (ICE restart, network switch): check again.
			else if (pc.connectionState === "connected") checkRelay(peerId, peer);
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
		channel.addEventListener("open", () => {
			clearTimeout(peer.deadline);
			resetAttempts(peerId);
			if (!present.has(peerId)) return;
			setConnected(peerId, true);
			checkRelay(peerId, peer);
		});
		channel.addEventListener("close", () => {
			if (peers.get(peerId) === peer) {
				setConnected(peerId, false);
				// Kept only because its link was open, and the room says it has gone.
				if (!present.has(peerId)) drop(peerId);
			}
			peer.receiver.clear();
		});
		if (channel.readyState === "open" && present.has(peerId)) {
			setConnected(peerId, true);
			checkRelay(peerId, peer);
		}
	}

	function drop(peerId: string) {
		const peer = peers.get(peerId);
		if (!peer) return;
		clearTimeout(peer.retry);
		clearTimeout(peer.leftTimer);
		clearTimeout(peer.deadline);
		peers.delete(peerId);
		setConnected(peerId, false);
		peer.receiver.clear();
		peer.pc.close();
	}

	function failed(peerId: string, peer: Peer) {
		if (peers.get(peerId) !== peer) return;
		drop(peerId);
		if (!present.has(peerId)) return;
		const tries = (attempts.get(peerId) ?? 0) + 1;
		attempts.set(peerId, tries);
		if (tries >= MAX_LINK_ATTEMPTS) {
			state.unreachable = { ...state.unreachable, [peerId]: hasRelay() ? "failed" : "no-relay" };
			return;
		}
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
		if (!("description" in signal)) return;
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
			// Which side offers depends on this device's id, so a new id means new links.
			if (id !== selfId) for (const peerId of [...peers.keys()]) drop(peerId);
			selfId = id;
			const before = present;
			present = new Set(id ? list.map((peer) => peer.id) : []);
			for (const [peerId, peer] of [...peers]) {
				const isOpen = peer.channel?.readyState === "open";
				if (!present.has(peerId)) {
					resetAttempts(peerId);
					if (!isOpen) {
						drop(peerId);
						continue;
					}
					// Gone from the room, but perhaps only its room connection dropped: keep the
					// link (a file on its way can finish) but send it nothing new, and close it
					// if the device doesn't come back.
					setConnected(peerId, false);
					peer.leftTimer ??= setTimeout(() => {
						if (peers.get(peerId) === peer && !present.has(peerId)) drop(peerId);
					}, LEFT_GRACE_MS);
				} else if (!before.has(peerId)) {
					clearTimeout(peer.leftTimer);
					peer.leftTimer = undefined;
					// Back with its link still open: carry on with it. Otherwise (a reloaded page) start over.
					if (isOpen) {
						setConnected(peerId, true);
						checkRelay(peerId, peer);
					} else {
						drop(peerId);
					}
				}
			}
			for (const peerId of present) if (!peers.has(peerId) && !(peerId in state.unreachable)) open(peerId);
			for (const peerId of Object.keys(state.unreachable)) if (!present.has(peerId)) resetAttempts(peerId);
		},
		handleSignal(from, data) {
			const signal = parseSignal(data);
			if (!signal || !present.has(from)) return;
			if ("retry" in signal) {
				// The other end was asked to try again: the offerer starts over.
				resetAttempts(from);
				if (isOfferer(from)) {
					drop(from);
					open(from);
				}
				return;
			}
			// A new offer from a device we gave up on: it is trying again, so take part.
			if (!peers.has(from) && "description" in signal && signal.description.type === "offer" && !isOfferer(from)) {
				resetAttempts(from);
				open(from);
			}
			const peer = peers.get(from);
			if (!peer) return;
			peer.queue = peer.queue
				.then(() => applySignal(from, signal))
				.catch(() => {
					const current = peers.get(from);
					if (current) failed(from, current);
				});
		},
		async send(paste, onProgress = () => {}, { to, onPeerProgress = () => {} }: SendOptions = {}) {
			const targets = state.connected
				.filter((id) => to === undefined || id === to)
				.map((id) => ({ id, channel: peers.get(id)?.channel }))
				.filter((t): t is { id: string; channel: MeshChannel } => t.channel?.readyState === "open");
			if (targets.length === 0) return "no-peers";
			if (!fitsInMessage(paste)) return "too-big";
			const total = pasteBytes(paste);
			// Devices in the room with no open link yet: say so rather than skip them quietly.
			if (to === undefined) {
				for (const id of present) if (!targets.some((t) => t.id === id)) onPeerProgress(id, 0, "failed", "not-connected");
			}
			const sent = targets.map(() => 0);
			const results = await Promise.allSettled(
				targets.map(async ({ id, channel }, i) => {
					const peer = peers.get(id);
					const stop = new AbortController();
					const forPaste = sending.get(paste.id) ?? new Map<string, AbortController>();
					forPaste.set(id, stop);
					sending.set(paste.id, forPaste);
					// Once the device has answered, its answer is final.
					let answered = false;
					peer?.waiting.set(paste.id, (answer) => {
						answered = true;
						peer.waiting.delete(paste.id);
						if (answer.type === "ack") onPeerProgress(id, total, "arrived");
						else {
							onPeerProgress(id, sent[i] ?? 0, "refused", answer.reason);
							// No point sending the rest of a file it won't take.
							stop.abort();
						}
					});
					onPeerProgress(id, 0, "sending");
					try {
						await sendOverChannel(
							channel,
							paste,
							(bytes) => {
								sent[i] = bytes;
								if (!answered) onPeerProgress(id, bytes, "sending");
								onProgress(Math.floor(sent.reduce((a, b) => a + b, 0) / targets.length));
							},
							{ signal: stop.signal },
						);
					} catch (error) {
						peer?.waiting.delete(paste.id);
						const why = stop.signal.aborted ? (stop.signal.reason === "suspended" ? "suspended" : "cancelled") : undefined;
						if (!answered) onPeerProgress(id, sent[i] ?? 0, "failed", why);
						throw error;
					} finally {
						forPaste.delete(id);
						if (!forPaste.size) sending.delete(paste.id);
					}
					if (!answered) onPeerProgress(id, total, "sent");
				}),
			);
			// Each device's own outcome goes to onPeerProgress; overall it went if any device got all of it.
			return results.some((result) => result.status === "fulfilled") ? "sent" : "failed";
		},
		retryPeer(peerId) {
			if (!present.has(peerId)) return;
			resetAttempts(peerId);
			drop(peerId);
			open(peerId);
			// Only the offerer can start a link: as the answerer, ask it to.
			if (!isOfferer(peerId)) sendSignal(peerId, { retry: true });
		},
		cancel(id, peerId) {
			for (const [target, stop] of sending.get(id) ?? []) if (peerId === undefined || target === peerId) stop.abort();
			for (const [from, peer] of peers) if (peerId === undefined || from === peerId) peer.receiver.cancel(id);
		},
		suspend() {
			for (const forPaste of sending.values()) for (const stop of forPaste.values()) stop.abort("suspended");
			for (const peer of peers.values()) peer.receiver.cancelAll("suspended");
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
	if (data.retry === true) return { retry: true };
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
