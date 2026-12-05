/**
 * What each device in the room is doing, for the circuit board drawing.
 * Pure functions over real data (room peers, the mesh's connected/relayed
 * lists, the timeline); the components keep the timers (landing, ghosts).
 */
import type { DeviceKind, PeerInfo } from "../../../shared/signaling";
import type { IconName } from "../../ui/icons";
import type { PasteType } from "../../pastes/types";
import type { RoomState } from "../../room/connection";
import type { Arrival, DeliveryState, TimelineEntry } from "../../timeline/types";

/** "cant-connect": the mesh gave up linking to the device (it never answered, or no path was found). */
export type LinkState = "connecting" | "direct" | "relayed" | "cant-connect";

export interface StageDevice {
	id: string;
	name: string;
	link: LinkState;
	/** Phone, tablet or computer, as the device said when it joined (older apps don't say). */
	kind?: DeviceKind;
}

/** The icon for a kind of device: computers, and devices that didn't say, are drawn as a laptop. */
export function deviceIcon(kind: DeviceKind | undefined): "phone" | "tablet" | "laptop" {
	return kind === "phone" || kind === "tablet" ? kind : "laptop";
}

export interface Point {
	x: number;
	y: number;
}

export function devicesOf(peers: PeerInfo[], connected: string[], relayed: string[], unreachable: Record<string, unknown> = {}): StageDevice[] {
	return peers.map((p) => ({
		id: p.id,
		name: p.name || "Unnamed device",
		kind: p.kind,
		link: connected.includes(p.id)
			? relayed.includes(p.id) ? "relayed" : "direct"
			: p.id in unreachable ? "cant-connect" : "connecting",
	}));
}

/** A device that just left: kept on the drawing for a moment, where it was. */
export interface Ghost {
	device: StageDevice;
	index: number;
}

export interface Member {
	device: StageDevice;
	gone: boolean;
}

/** The devices in the room, with the ones that just left back in their old places (at most 8). */
export function withGhosts(devices: StageDevice[], ghosts: Ghost[]): Member[] {
	const list: Member[] = devices.map((device) => ({ device, gone: false }));
	for (const g of [...ghosts].sort((x, y) => x.index - y.index)) {
		if (!list.some((m) => m.device.id === g.device.id)) list.splice(Math.min(g.index, list.length), 0, { device: g.device, gone: true });
	}
	return list.slice(0, 8);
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
/** The device has the paste: sent in full, or it confirmed the arrival. */
const done = (state: DeliveryState) => state === "sent" || state === "arrived";
/** It won't get there: the send failed, or the device refused it. */
const failed = (state: DeliveryState) => state === "failed" || state === "refused";

export function outgoingFor(items: TimelineEntry[], landing: Record<string, number>): Record<string, Outgoing> {
	const out: Record<string, Outgoing> = {};
	const settled = new Set<string>();
	for (const entry of items) {
		if (entry.from !== "me" || !entry.delivery) continue;
		for (const [deviceId, d] of Object.entries(entry.delivery)) {
			if (settled.has(deviceId)) continue;
			const progress = done(d.state) ? 1 : d.total > 0 ? Math.min(1, d.bytes / d.total) : 0;
			const prev = out[deviceId];
			if (done(d.state)) {
				if (!prev && landing[`${entry.id}:${deviceId}`] !== undefined) out[deviceId] = { entry, state: "landing", progress: 1, count: 1 };
				if (!prev || prev.state === "landing") settled.add(deviceId);
				continue;
			}
			if (prev) {
				if (!failed(d.state)) prev.count++;
				continue;
			}
			out[deviceId] = { entry, state: failed(d.state) ? "failed" : d.state, progress, count: 1 };
			if (failed(d.state)) settled.add(deviceId);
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
			const cant = devices.filter((x) => x.link === "cant-connect").length;
			if (connecting) parts.push(`${num(connecting)} connecting`);
			if (cant) parts.push(`${num(cant)} can't connect`);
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

/* ---------- The strip (phone) and the rail (wide): the board shrunk beside the feed ---------- */

export type ChipLed = "live" | "relay" | "connecting" | "offline";

export interface ChipView {
	id: string;
	/** D1, D2…: the device's place in the room, as on the full board. */
	ref: string;
	device: StageDevice;
	gone: boolean;
	chosen: boolean;
	dim: boolean;
	act: Activity;
	led: ChipLed;
	/** The state in a few characters, for the phone strip: "↑42%", "SENT", "RELAY". */
	terse: string;
}

const CHIP_LED: Record<LinkState, ChipLed> = { direct: "live", relayed: "relay", connecting: "connecting", "cant-connect": "offline" };

export function terseWord(act: Activity, device: StageDevice, gone: boolean): string {
	if (gone) return "LEFT";
	if (act.word.startsWith("SENDING ")) return `↑${act.word.slice(8)}`;
	if (act.word.startsWith("RECEIVING ")) return `↓${act.word.slice(10)}`;
	if (device.link === "cant-connect") return "NO LINK";
	if (device.link === "connecting") return "JOINING";
	if (act.word === "RELAYED") return "RELAY";
	if (act.word === "RECEIVE FAILED") return "FAILED";
	return act.word;
}

/** One chip per device (and per device that just left), in join order, with what it is doing now. */
export function chipsFor(members: Member[], recipient: string, items: TimelineEntry[], arrivals: Arrival[], landing: Record<string, number>): ChipView[] {
	const out = outgoingFor(items, landing);
	const inc = incomingFor(arrivals);
	const everyone = recipient === "everyone";
	return members.map(({ device, gone }, i) => {
		const act = activityOf(device, gone, out[device.id], inc[device.id]);
		const chosen = !gone && recipient === device.id;
		return {
			id: device.id, ref: `D${i + 1}`, device, gone, chosen,
			dim: !gone && !everyone && !chosen && !act.busy,
			act, led: CHIP_LED[device.link], terse: terseWord(act, device, gone),
		};
	});
}

export interface Step {
	points: string;
	lit: boolean;
	/** Past the via on a relayed trace: the other layer, drawn dashed. */
	under: boolean;
}

/** A trace cut into steps of about `stepLen`; a step lights only when its share of the bytes is through. */
export function stepsAlong(pts: Point[], stepLen: number, act: Pick<Activity, "t" | "dir">, relayAt: number | null): Step[] {
	const len = polyLength(pts);
	const n = Math.max(2, Math.round(len / stepLen));
	const step = len / n;
	const gap = Math.min(1.5, step * 0.25);
	const lit = litSteps(n, act.t);
	const inward = act.dir === "in";
	return Array.from({ length: n }, (_, i) => ({
		points: svgPoints(subPath(pts, i * step + gap / 2, (i + 1) * step - gap / 2)),
		lit: inward ? i >= n - lit : i < lit,
		under: relayAt !== null && (i + 0.5) * step > relayAt,
	}));
}

/** Your pastes' delivery states keyed "<paste>:<device>", to spot the moment one gets through. */
export function deliveryStatesOf(items: TimelineEntry[]): Record<string, DeliveryState> {
	const states: Record<string, DeliveryState> = {};
	for (const p of items) {
		if (p.from !== "me") continue;
		for (const [id, d] of Object.entries(p.delivery ?? {})) states[`${p.id}:${id}`] = d.state;
	}
	return states;
}

/** Keys that reached the device (sent or arrived) since `before` (not ones that were never seen, nor ones already there). */
export function justLanded(now: Record<string, DeliveryState>, before: Record<string, DeliveryState>): string[] {
	return Object.entries(now)
		.filter(([key, state]) => done(state) && before[key] !== undefined && !done(before[key]))
		.map(([key]) => key);
}
