/**
 * Messages between the browser and the Room Durable Object, as JSON over a
 * plain WebSocket. Used by both the Worker (worker/) and the app (src/).
 *
 * The room only introduces devices to each other and passes along WebRTC
 * connection details ("signals"). Paste content never goes through it: it
 * travels device to device over WebRTC data channels (src/transfer/).
 */

import { isDeviceKey } from "./deviceId";

/** No message may be bigger than this, in bytes. */
export const MAX_MESSAGE_BYTES = 16 * 1024;
export const MAX_NAME_LENGTH = 40;
export const MAX_PEER_ID_LENGTH = 64;

/** What kind of device it is, so others can draw it. */
export type DeviceKind = "phone" | "tablet" | "computer";
const DEVICE_KINDS: readonly DeviceKind[] = ["phone", "tablet", "computer"];

/** Browser → room. */
export type ClientMessage =
	/** `device`: the device's secret key (shared/deviceId.ts); the room works out its id from it. */
	| { type: "join"; name: string; device?: string; kind?: DeviceKind }
	/** A new name for this device, without leaving the room. */
	| { type: "rename"; name: string }
	| { type: "signal"; to: string; data: Record<string, unknown> };

/** A STUN or TURN server for WebRTC, as RTCPeerConnection takes it. */
export interface IceServer {
	urls: string[];
	username?: string;
	credential?: string;
}

/** Only these kinds of address may be used as ICE servers. */
export const ICE_URL = /^(stun|turns?):[^\s]{1,200}$/;

/**
 * Check a list of ICE servers: at most 4 servers of 8 addresses each, only
 * stun:/turn:/turns: addresses. Copies only known fields. Null if none are left.
 */
export function readIceServers(value: unknown): IceServer[] | null {
	if (!Array.isArray(value)) return null;
	const servers: IceServer[] = [];
	for (const entry of value.slice(0, 4)) {
		if (!isObject(entry) || !Array.isArray(entry.urls)) return null;
		const urls = entry.urls.filter((url): url is string => typeof url === "string" && ICE_URL.test(url)).slice(0, 8);
		if (urls.length === 0) continue;
		const server: IceServer = { urls };
		if (typeof entry.username === "string" && entry.username.length <= 512) server.username = entry.username;
		if (typeof entry.credential === "string" && entry.credential.length <= 512) server.credential = entry.credential;
		servers.push(server);
	}
	return servers.length ? servers : null;
}

export interface PeerInfo {
	id: string;
	name: string;
	kind?: DeviceKind;
}

/** Room → browser. */
export type ServerMessage =
	| { type: "welcome"; id: string; peers: PeerInfo[]; iceServers?: IceServer[] }
	| { type: "peer-joined"; peer: PeerInfo }
	| { type: "peer-left"; id: string }
	| { type: "peer-renamed"; id: string; name: string }
	| { type: "signal"; from: string; data: Record<string, unknown> }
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
			if (value.device !== undefined && !isDeviceKey(value.device)) return bad();
			if (value.kind !== undefined && !isKind(value.kind)) return bad();
			const name = (value.name ?? "").trim().slice(0, MAX_NAME_LENGTH);
			return {
				ok: true,
				message: {
					type: "join",
					name,
					...(value.device !== undefined ? { device: value.device } : {}),
					...(value.kind !== undefined ? { kind: value.kind } : {}),
				},
			};
		}
		case "rename":
			if (typeof value.name !== "string") return bad();
			return { ok: true, message: { type: "rename", name: value.name.trim().slice(0, MAX_NAME_LENGTH) } };
		case "signal": {
			if (!isPeerId(value.to) || !isObject(value.data)) return bad();
			return { ok: true, message: { type: "signal", to: value.to, data: value.data } };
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
			const iceServers = readIceServers(value.iceServers);
			return { type: "welcome", id: value.id, peers: peers as PeerInfo[], ...(iceServers ? { iceServers } : {}) };
		}
		case "peer-joined": {
			const peer = readPeer(value.peer);
			return peer && { type: "peer-joined", peer };
		}
		case "peer-left":
			return isPeerId(value.id) ? { type: "peer-left", id: value.id } : null;
		case "peer-renamed":
			if (!isPeerId(value.id) || typeof value.name !== "string") return null;
			return { type: "peer-renamed", id: value.id, name: value.name.slice(0, MAX_NAME_LENGTH) };
		case "signal":
			if (!isPeerId(value.from) || !isObject(value.data)) return null;
			return { type: "signal", from: value.from, data: value.data };
		case "error":
			if (typeof value.error !== "string" || !ERRORS.has(value.error)) return null;
			return { type: "error", error: value.error as SignalingError };
		default:
			return null;
	}
}

function readPeer(value: unknown): PeerInfo | null {
	if (!isObject(value) || !isPeerId(value.id) || typeof value.name !== "string") return null;
	// An unknown kind is left out rather than dropping the device.
	return { id: value.id, name: value.name.slice(0, MAX_NAME_LENGTH), ...(isKind(value.kind) ? { kind: value.kind } : {}) };
}

function isKind(value: unknown): value is DeviceKind {
	return DEVICE_KINDS.includes(value as DeviceKind);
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
