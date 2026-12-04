import { available, MAX_STRIKES, newRateState, spend } from "./rateLimit";
import { CLOSE_REPLACED } from "../shared/closeCodes";
import { type ClientMessage, type DeviceKind, type IceServer, parseClientMessage, type PeerInfo, type ServerMessage } from "../shared/signaling";

/** The most devices that can be in one room. */
export const MAX_PEERS = 8;

export { RATE_LIMIT_BURST, RATE_LIMIT_PER_SECOND } from "./rateLimit";

/**
 * What the room remembers about one connection. It is stored on the
 * WebSocket itself (serializeAttachment), because a hibernating Durable
 * Object loses its memory between messages.
 */
export interface ConnectionState {
	joined: boolean;
	name: string;
	kind?: DeviceKind;
	/** Messages left in the rate-limit budget. */
	tokens: number;
	/** When `tokens` was last topped up, in ms. */
	refilledAt: number;
	/** Messages dropped in a row for going over the limit. */
	strikes: number;
}

/** One browser connected to the room. */
export interface Connection {
	/** Random until the device joins with its key; then the id worked out from that key. */
	peerId: string;
	state: ConnectionState;
	send(message: ServerMessage): void;
	close(code: number, reason: string): void;
}

export function newConnectionState(now: number): ConnectionState {
	return { joined: false, name: "", ...newRateState(now) };
}

/** Worked out by the caller before a join, because it needs async work. */
export interface JoinExtras {
	/** STUN/TURN servers, with short-lived TURN credentials, for a joining device. */
	iceServers?: IceServer[] | null;
	/** The id from the join's device key (deviceIdFor), if it sent one. */
	deviceId?: string;
}

/**
 * Handle a raw message from `sender`. `room` is every connection in the room,
 * including the sender.
 */
export function onMessage(sender: Connection, raw: string, room: Connection[], now: number, extras: JoinExtras = {}): void {
	if (!takeToken(sender, now)) {
		sender.send({ type: "error", error: "rate-limited" });
		if (sender.state.strikes > MAX_STRIKES) sender.close(1008, "too many messages");
		return;
	}

	const parsed = parseClientMessage(raw);
	if (!parsed.ok) {
		sender.send({ type: "error", error: parsed.error });
		if (parsed.error === "too-big") sender.close(1009, "message too big");
		return;
	}
	const message: ClientMessage = parsed.message;

	if (message.type === "join") {
		join(sender, message.name, message.kind, room, extras);
		return;
	}
	if (!sender.state.joined) {
		sender.send({ type: "error", error: "not-joined" });
		return;
	}

	switch (message.type) {
		case "signal": {
			const target = joinedPeers(room, sender).find((conn) => conn.peerId === message.to);
			if (!target) {
				sender.send({ type: "error", error: "unknown-peer" });
				return;
			}
			target.send({ type: "signal", from: sender.peerId, data: message.data });
			return;
		}
		case "rename":
			sender.state = { ...sender.state, name: message.name };
			broadcast(room, sender, { type: "peer-renamed", id: sender.peerId, name: message.name });
			return;
	}
}

/** Handle `left` disconnecting. `others` are the connections still open. */
export function onClose(left: Connection, others: Connection[]): void {
	if (!left.state.joined) return;
	broadcast(others, left, { type: "peer-left", id: left.peerId });
}

/**
 * True if `raw` is a join that onMessage would accept: within the sender's
 * rate limit, not already joined, and the room has space. The Durable Object
 * uses this to fetch TURN credentials only when they will be handed out.
 * Spends nothing.
 */
export function acceptsJoin(sender: Connection, raw: string, room: Connection[], now: number, deviceId?: string): boolean {
	if (refilledTokens(sender, now) < 1 || sender.state.joined) return false;
	const parsed = parseClientMessage(raw);
	return parsed.ok && parsed.message.type === "join" && othersThan(room, sender, deviceId).length < MAX_PEERS;
}

/** Joined connections other than `sender`, leaving out an old connection of the same device. */
function othersThan(room: Connection[], sender: Connection, deviceId: string | undefined): Connection[] {
	return joinedPeers(room, sender).filter((conn) => deviceId === undefined || conn.peerId !== deviceId);
}

function refilledTokens(sender: Connection, now: number): number {
	return available(sender.state, now);
}

/** Spend one message from the sender's budget. False if it has run out. */
function takeToken(sender: Connection, now: number): boolean {
	const { allowed, state } = spend(sender.state, now);
	sender.state = { ...sender.state, ...state };
	return allowed;
}

function join(
	sender: Connection,
	name: string,
	kind: DeviceKind | undefined,
	room: Connection[],
	{ iceServers = null, deviceId }: JoinExtras,
) {
	if (sender.state.joined) {
		sender.send({ type: "error", error: "already-joined" });
		return;
	}
	const peers = othersThan(room, sender, deviceId);
	if (peers.length >= MAX_PEERS) {
		sender.send({ type: "error", error: "room-full" });
		sender.close(1008, "room full");
		return;
	}

	if (deviceId !== undefined) {
		// The same device on an older connection (a drop the room hasn't noticed, or a
		// duplicated tab): this one takes its place, so the others never see it leave.
		for (const old of joinedPeers(room, sender).filter((conn) => conn.peerId === deviceId)) {
			old.state = { ...old.state, joined: false };
			old.close(CLOSE_REPLACED, "joined again elsewhere");
		}
		sender.peerId = deviceId;
	}
	sender.state = { ...sender.state, joined: true, name, ...(kind ? { kind } : {}) };
	sender.send({ type: "welcome", id: sender.peerId, peers: peers.map(info), ...(iceServers ? { iceServers } : {}) });
	broadcast(room, sender, { type: "peer-joined", peer: info(sender) });
}

function joinedPeers(room: Connection[], except: Connection): Connection[] {
	return room.filter((conn) => conn !== except && conn.state.joined);
}

/** Send to every joined connection in the room except `from`. */
function broadcast(room: Connection[], from: Connection, message: ServerMessage) {
	for (const conn of joinedPeers(room, from)) conn.send(message);
}

function info(conn: Connection): PeerInfo {
	return { id: conn.peerId, name: conn.state.name, ...(conn.state.kind ? { kind: conn.state.kind } : {}) };
}
