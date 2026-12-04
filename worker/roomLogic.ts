import { type ClientMessage, type IceServer, parseClientMessage, type PeerInfo, type ServerMessage } from "../shared/signaling";

/** The most devices that can be in one room. */
export const MAX_PEERS = 8;

/** Messages a connection may send at once before it has to slow down. */
export const RATE_LIMIT_BURST = 30;
/** How fast that budget refills. */
export const RATE_LIMIT_PER_SECOND = 10;
/** Dropped messages in a row before the connection is closed. */
const MAX_STRIKES = RATE_LIMIT_BURST;

/**
 * What the room remembers about one connection. It is stored on the
 * WebSocket itself (serializeAttachment), because a hibernating Durable
 * Object loses its memory between messages.
 */
export interface ConnectionState {
	joined: boolean;
	name: string;
	/** Messages left in the rate-limit budget. */
	tokens: number;
	/** When `tokens` was last topped up, in ms. */
	refilledAt: number;
	/** Messages dropped in a row for going over the limit. */
	strikes: number;
}

/** One browser connected to the room. */
export interface Connection {
	readonly peerId: string;
	state: ConnectionState;
	send(message: ServerMessage): void;
	close(code: number, reason: string): void;
}

export function newConnectionState(now: number): ConnectionState {
	return { joined: false, name: "", tokens: RATE_LIMIT_BURST, refilledAt: now, strikes: 0 };
}

/**
 * Handle a raw message from `sender`. `room` is every connection in the room,
 * including the sender. `iceServers` (STUN/TURN, with short-lived TURN
 * credentials) go to devices as they join.
 */
export function onMessage(
	sender: Connection,
	raw: string,
	room: Connection[],
	now: number,
	iceServers: IceServer[] | null = null,
): void {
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
		join(sender, message.name, room, iceServers);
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
export function acceptsJoin(sender: Connection, raw: string, room: Connection[], now: number): boolean {
	if (refilledTokens(sender, now) < 1 || sender.state.joined) return false;
	const parsed = parseClientMessage(raw);
	return parsed.ok && parsed.message.type === "join" && joinedPeers(room, sender).length < MAX_PEERS;
}

function refilledTokens(sender: Connection, now: number): number {
	const { tokens, refilledAt } = sender.state;
	return Math.min(RATE_LIMIT_BURST, tokens + ((now - refilledAt) / 1000) * RATE_LIMIT_PER_SECOND);
}

/** Spend one message from the sender's budget. False if it has run out. */
function takeToken(sender: Connection, now: number): boolean {
	const refilled = refilledTokens(sender, now);
	const allowed = refilled >= 1;
	sender.state = {
		...sender.state,
		tokens: allowed ? refilled - 1 : refilled,
		refilledAt: now,
		strikes: allowed ? 0 : sender.state.strikes + 1,
	};
	return allowed;
}

function join(sender: Connection, name: string, room: Connection[], iceServers: IceServer[] | null) {
	if (sender.state.joined) {
		sender.send({ type: "error", error: "already-joined" });
		return;
	}
	const peers = joinedPeers(room, sender);
	if (peers.length >= MAX_PEERS) {
		sender.send({ type: "error", error: "room-full" });
		sender.close(1008, "room full");
		return;
	}

	sender.state = { ...sender.state, joined: true, name };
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
	return { id: conn.peerId, name: conn.state.name };
}
