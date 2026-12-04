/**
 * What each device in the room is doing, for the circuit board drawing.
 * Pure functions over real data (room peers, the mesh's connected/relayed
 * lists, the timeline); the components keep the timers (landing, ghosts).
 */
import type { PeerInfo } from "../../../shared/signaling";
import type { IconName } from "../../ui/icons";
import type { PasteType } from "../../pastes/types";
import type { RoomState } from "../../room/connection";
import type { Arrival, DeliveryState, TimelineEntry } from "../../timeline/types";

/** "cant-connect" is drawn but never produced yet: the mesh doesn't report a peer it gave up on. */
export type LinkState = "connecting" | "direct" | "relayed" | "cant-connect";

export interface StageDevice {
	id: string;
	name: string;
	link: LinkState;
}

export interface Point {
	x: number;
	y: number;
}

export function devicesOf(peers: PeerInfo[], connected: string[], relayed: string[]): StageDevice[] {
	return peers.map((p) => ({
		id: p.id,
		name: p.name || "Unnamed device",
		link: !connected.includes(p.id) ? "connecting" : relayed.includes(p.id) ? "relayed" : "direct",
	}));
}

export function kindIcon(type: PasteType): IconName {
	return type;
}

export interface Outgoing {
	entry: TimelineEntry;
	state: DeliveryState | "landing";
	/** 0–1 */
	progress: number;
	/** How many of your pastes are still going to this device. */
	count: number;
}

/**
 * Per device: the newest of your pastes to it that is still waiting, sending or
 * failed (or "landing": just sent, while `landing` has its "pasteId:deviceId").
 * A failure stays until a newer paste to that device goes through.
 * `items` are newest first.
 */
export function outgoingFor(items: TimelineEntry[], landing: Record<string, number>): Record<string, Outgoing> {
	const out: Record<string, Outgoing> = {};
	const settled = new Set<string>();
	for (const entry of items) {
		if (entry.from !== "me" || !entry.delivery) continue;
		for (const [deviceId, d] of Object.entries(entry.delivery)) {
			if (settled.has(deviceId)) continue;
			const progress = d.state === "sent" ? 1 : d.total > 0 ? Math.min(1, d.bytes / d.total) : 0;
			const prev = out[deviceId];
			if (d.state === "sent") {
				if (!prev && landing[`${entry.id}:${deviceId}`] !== undefined) out[deviceId] = { entry, state: "landing", progress: 1, count: 1 };
				if (!prev || prev.state === "landing") settled.add(deviceId);
				continue;
			}
			if (prev) {
				if (d.state !== "failed") prev.count++;
				continue;
			}
			out[deviceId] = { entry, state: d.state, progress, count: 1 };
			if (d.state === "failed") settled.add(deviceId);
		}
	}
	return out;
}

/** Per sending device: the newest file on its way here. */
export function incomingFor(arrivals: Arrival[]): Record<string, Arrival> {
	const inc: Record<string, Arrival> = {};
	for (const a of arrivals) inc[a.from] = a;
	return inc;
}

export type Tone = "" | "accent" | "ok" | "warn";
export type MarkerState = "waiting" | "moving" | "landing" | "failed";

export interface Activity {
	word: string;
	tone: Tone;
	busy: boolean;
	/** 0–1 along the path, or null when nothing travels. */
	t: number | null;
	dir: "out" | "in";
	path: "idle" | "accent" | "danger" | "done";
	marker: { state: MarkerState; icon: IconName; pasteId: string; count: number } | null;
	aria: string;
}

const LINK_WORD: Record<LinkState, string> = {
	connecting: "connecting",
	direct: "direct",
	relayed: "relayed, still encrypted end to end",
	"cant-connect": "can't connect",
};

export function activityOf(device: StageDevice, gone: boolean, out: Outgoing | undefined, inc: Arrival | undefined): Activity {
	let word: string;
	let tone: Tone = "";
	let busy = true;
	let t: number | null = null;
	let dir: "out" | "in" = "out";
	let path: Activity["path"] = "idle";
	let marker: Activity["marker"] = null;
	if (gone) [word, tone] = out && out.state !== "landing" ? ["LEFT EARLY", "warn"] : ["LEFT", ""];
	else if (device.link === "connecting") word = "CONNECTING";
	else if (device.link === "cant-connect") [word, tone] = ["CAN'T CONNECT", "warn"];
	else if (out) {
		const icon: IconName = out.state === "failed" ? "alert" : out.state === "landing" ? "check" : kindIcon(out.entry.paste.paste_type);
		const base = { icon, pasteId: out.entry.id, count: out.count };
		if (out.state === "failed") [word, tone, t, path, marker] = ["FAILED", "warn", out.progress, "danger", { ...base, state: "failed" }];
		else if (out.state === "landing") [word, tone, t, path, marker] = ["SENT", "ok", 1, "done", { ...base, state: "landing" }];
		else if (out.state === "waiting") [word, t, marker] = ["WAITING", 0, { ...base, state: "waiting" }];
		else {
			const pct = Math.min(99, Math.floor(out.progress * 100));
			[word, tone, t, path, marker] = [`SENDING ${pct}%`, "accent", out.progress, "accent", { ...base, state: "moving" }];
		}
	} else if (inc) {
		const p = inc.size > 0 ? Math.min(1, inc.received / inc.size) : 0;
		if (inc.failed) [word, tone, t, dir, path] = ["RECEIVE FAILED", "warn", p, "in", "danger"];
		else {
			[word, tone, t, dir, path] = [`RECEIVING ${Math.min(99, Math.floor(p * 100))}%`, "accent", p, "in", "accent"];
			marker = { state: "moving", icon: "file", pasteId: inc.id, count: 1 };
		}
	} else {
		busy = false;
		word = device.link === "relayed" ? "RELAYED" : "";
	}
	const doing = busy && word && device.link !== "connecting" ? `, ${word.toLowerCase()}` : "";
	return { word, tone, busy, t, dir, path, marker, aria: `${device.name}, ${gone ? "left" : LINK_WORD[device.link]}${doing}` };
}

/** Lit steps out of n for progress t: honest, never rounds up to "done". */
export function litSteps(n: number, t: number | null): number {
	if (t === null) return 0;
	if (t >= 1) return n;
	return Math.max(0, Math.min(n - 1, Math.floor(t * n)));
}

export function shortName(name: string, max: number): string {
	return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

/** The line under the room's words. */
/** `num` formats the device counts (the room screen shows them as zero-padded readouts). */
export function statusLine(room: Pick<RoomState, "status" | "attempt" | "refusal">, devices: StageDevice[], num: (n: number) => string = String): string {
	switch (room.status) {
		case "connecting":
			return "Connecting…";
		case "reconnecting":
			return room.attempt > 1 ? `Connection lost · reconnecting (attempt ${room.attempt})` : "Connection lost · reconnecting…";
		case "refused":
			return room.refusal === "not-allowed" ? "This site can't open rooms" : "Too many connection attempts · wait a minute";
		case "full":
			return "Room full · 8 devices max";
		case "closed":
			return "Left the room";
		case "connected": {
			const n = devices.length;
			if (!n) return "Just you so far";
			const relayed = devices.filter((x) => x.link === "relayed").length;
			const connecting = devices.filter((x) => x.link === "connecting").length;
			const parts = [`${num(n + 1)} devices`];
			if (relayed) parts.push(`${num(relayed)} relayed`);
			if (connecting) parts.push(`${num(connecting)} connecting`);
			return parts.join(" · ");
		}
	}
}

/* ---------- Octilinear polylines ---------- */

const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

export function polyLength(pts: Point[]): number {
	let s = 0;
	for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1]!, pts[i]!);
	return s;
}

export function pointAtDist(pts: Point[], d: number): Point {
	let left = Math.max(0, d);
	for (let i = 1; i < pts.length; i++) {
		const a = pts[i - 1]!;
		const b = pts[i]!;
		const len = dist(a, b);
		if (left <= len || i === pts.length - 1) {
			const f = len ? Math.min(1, left / len) : 0;
			return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
		}
		left -= len;
	}
	return pts[0] ?? { x: 0, y: 0 };
}

/** The piece of a polyline between two distances, corners included. */
export function subPath(pts: Point[], from: number, to: number): Point[] {
	const out: Point[] = [pointAtDist(pts, from)];
	let walked = 0;
	for (let i = 1; i < pts.length; i++) {
		walked += dist(pts[i - 1]!, pts[i]!);
		if (walked > from && walked < to) out.push(pts[i]!);
	}
	out.push(pointAtDist(pts, to));
	return out;
}

export const svgPoints = (pts: Point[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
