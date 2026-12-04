/**
 * Messages between the browser and the Room Durable Object, as JSON over a
 * plain WebSocket. Used by both the Worker (worker/) and the app (src/).
 *
 * The room only introduces devices to each other and passes along WebRTC
 * connection details ("signals"). Paste content goes peer to peer from step 5.
 * Until then, `paste` messages carry small text pastes within a room.
 */

/** No message may be bigger than this, in bytes. */
export const MAX_MESSAGE_BYTES = 16 * 1024;
export const MAX_NAME_LENGTH = 40;
export const MAX_PEER_ID_LENGTH = 64;
const MAX_PASTE_ID_LENGTH = 100;

export interface RoomTextPaste {
	id: string;
	paste_type: "text" | "code";
	text_content: string;
	live_paste: true;
}

/** Browser → room. */
export type ClientMessage =
	| { type: "join"; name: string }
	| { type: "signal"; to: string; data: Record<string, unknown> }
	| { type: "paste"; paste: RoomTextPaste };

export interface PeerInfo {
	id: string;
	name: string;
}

/** Room → browser. */
export type ServerMessage =
	| { type: "welcome"; id: string; peers: PeerInfo[] }
	| { type: "peer-joined"; peer: PeerInfo }
	| { type: "peer-left"; id: string }
	| { type: "signal"; from: string; data: Record<string, unknown> }
	| { type: "paste"; from: string; paste: RoomTextPaste }
	| { type: "error"; error: SignalingError };

export type SignalingError =
	| "too-big"
	| "bad-message"
	| "not-joined"
	| "already-joined"
	| "unknown-peer"
	| "rate-limited"
	| "room-full";

export type ParseResult = { ok: true; message: ClientMessage } | { ok: false; error: "too-big" | "bad-message" };

const encoder = new TextEncoder();

/** Check a raw WebSocket message from a browser. Copies only known fields. */
export function parseClientMessage(raw: string): ParseResult {
	if (encoder.encode(raw).length > MAX_MESSAGE_BYTES) return { ok: false, error: "too-big" };

	let value: unknown;
	try {
		value = JSON.parse(raw);
	} catch {
		return bad();
	}
	if (!isObject(value)) return bad();

	switch (value.type) {
		case "join": {
			if (value.name !== undefined && typeof value.name !== "string") return bad();
			const name = (value.name ?? "").trim().slice(0, MAX_NAME_LENGTH);
			return { ok: true, message: { type: "join", name } };
		}
		case "signal": {
			if (!isPeerId(value.to) || !isObject(value.data)) return bad();
			return { ok: true, message: { type: "signal", to: value.to, data: value.data } };
		}
		case "paste": {
			const paste = readTextPaste(value.paste);
			if (!paste) return bad();
			return { ok: true, message: { type: "paste", paste } };
		}
		default:
			return bad();
	}
}

const ERRORS: ReadonlySet<string> = new Set<SignalingError>([
	"too-big",
	"bad-message",
	"not-joined",
	"already-joined",
	"unknown-peer",
	"rate-limited",
	"room-full",
]);

/**
 * Check a raw WebSocket message from the room. Copies only known fields.
 * Returns null for anything it doesn't recognise.
 */
export function parseServerMessage(raw: string): ServerMessage | null {
	if (raw.length > MAX_MESSAGE_BYTES * 2) return null;
	let value: unknown;
	try {
		value = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!isObject(value)) return null;

	switch (value.type) {
		case "welcome": {
			if (!isPeerId(value.id) || !Array.isArray(value.peers)) return null;
			const peers = value.peers.map(readPeer);
			if (peers.some((peer) => peer === null)) return null;
			return { type: "welcome", id: value.id, peers: peers as PeerInfo[] };
		}
		case "peer-joined": {
			const peer = readPeer(value.peer);
			return peer && { type: "peer-joined", peer };
		}
		case "peer-left":
			return isPeerId(value.id) ? { type: "peer-left", id: value.id } : null;
		case "signal":
			if (!isPeerId(value.from) || !isObject(value.data)) return null;
			return { type: "signal", from: value.from, data: value.data };
		case "paste": {
			const paste = readTextPaste(value.paste);
			if (!isPeerId(value.from) || !paste) return null;
			return { type: "paste", from: value.from, paste };
		}
		case "error":
			if (typeof value.error !== "string" || !ERRORS.has(value.error)) return null;
			return { type: "error", error: value.error as SignalingError };
		default:
			return null;
	}
}

function readPeer(value: unknown): PeerInfo | null {
	if (!isObject(value) || !isPeerId(value.id) || typeof value.name !== "string") return null;
	return { id: value.id, name: value.name.slice(0, MAX_NAME_LENGTH) };
}

function readTextPaste(value: unknown): RoomTextPaste | null {
	if (!isObject(value)) return null;
	const { id, paste_type, text_content } = value;
	if (typeof id !== "string" || !id || id.length > MAX_PASTE_ID_LENGTH) return null;
	if (paste_type !== "text" && paste_type !== "code") return null;
	if (typeof text_content !== "string" || !text_content) return null;
	return { id, paste_type, text_content, live_paste: true };
}

function isPeerId(value: unknown): value is string {
	return typeof value === "string" && value.length > 0 && value.length <= MAX_PEER_ID_LENGTH;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function bad(): ParseResult {
	return { ok: false, error: "bad-message" };
}
