import type { PeerConnectionLike } from "../room/mesh";
import { FakeDataChannel } from "./dataChannel";

type Handler = (event: never) => void;

/**
 * A fake RTCPeerConnection. The "SDP" is just the connection's own id, so
 * once an offer and an answer have been exchanged the two fakes find each
 * other and join their data channels.
 */
export class FakePeerConnection implements PeerConnectionLike {
	static all = new Map<string, FakePeerConnection>();
	readonly id = crypto.randomUUID();
	connectionState: RTCPeerConnectionState = "new";
	localDescription: RTCSessionDescriptionInit | null = null;
	remoteDescription: RTCSessionDescriptionInit | null = null;
	offersMade = 0;
	candidatesAdded: RTCIceCandidateInit[] = [];
	/** Data channels on this connection (tests may send on them directly). */
	readonly channels: FakeDataChannel[] = [];
	private handlers = new Map<string, Set<Handler>>();

	constructor() {
		FakePeerConnection.all.set(this.id, this);
	}

	addEventListener(type: string, handler: Handler) {
		if (!this.handlers.has(type)) this.handlers.set(type, new Set());
		this.handlers.get(type)?.add(handler);
	}

	createDataChannel(): FakeDataChannel & { binaryType: BinaryType } {
		const channel = Object.assign(new FakeDataChannel(), { binaryType: "blob" as BinaryType });
		channel.readyState = "connecting";
		this.channels.push(channel);
		return channel;
	}

	async createOffer() {
		this.offersMade++;
		return { type: "offer" as const, sdp: this.id };
	}
	async createAnswer() {
		return { type: "answer" as const, sdp: this.id };
	}
	async setLocalDescription(description: RTCSessionDescriptionInit) {
		this.localDescription = description;
		this.emit("icecandidate", { candidate: { toJSON: () => ({ candidate: `candidate:${this.id}`, sdpMid: "0" }) } });
		this.emit("icecandidate", { candidate: null });
	}
	async setRemoteDescription(description: RTCSessionDescriptionInit) {
		this.remoteDescription = description;
		if (description.type === "answer") this.connectTo(FakePeerConnection.all.get(description.sdp ?? ""));
	}
	async addIceCandidate(candidate: RTCIceCandidateInit) {
		if (!this.remoteDescription) throw new Error("addIceCandidate before setRemoteDescription");
		this.candidatesAdded.push(candidate);
	}
	close() {
		this.connectionState = "closed";
		for (const channel of this.channels) if (channel.readyState !== "closed") channel.close();
	}

	/** Offerer side: hand each of our channels' other ends to the answerer. */
	private connectTo(answerer: FakePeerConnection | undefined) {
		if (!answerer) return;
		for (const ours of this.channels) {
			const theirs = Object.assign(new FakeDataChannel(), { binaryType: "blob" as BinaryType });
			ours.peer = theirs;
			theirs.peer = ours;
			answerer.channels.push(theirs);
			setTimeout(() => {
				for (const pc of [this, answerer]) {
					pc.connectionState = "connected";
					pc.emit("connectionstatechange", {});
				}
				answerer.emit("datachannel", { channel: theirs });
				ours.readyState = "open";
				ours.emitOpen();
			}, 0);
		}
	}

	/** Test control: the network dropped. */
	fail() {
		this.connectionState = "failed";
		this.emit("connectionstatechange", {});
		for (const channel of this.channels) if (channel.readyState !== "closed") channel.close();
	}

	private emit(type: string, event: object) {
		for (const handler of this.handlers.get(type) ?? []) (handler as (e: object) => void)(event);
	}
}
