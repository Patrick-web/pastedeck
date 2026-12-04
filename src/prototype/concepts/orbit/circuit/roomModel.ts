/**
 * PROTOTYPE: what each device is doing, for the circuit board drawing.
 * Pure functions: the component keeps the timers (landing, ghosts) and passes them in.
 */
import type { IconName } from "../../../parts/icons";
import type { DeliveryState, Device, PasteKind, ProtoPaste, Room } from "../../../mock";

export function kindIcon(kind: PasteKind): IconName {
  return ({ text: "text", otp: "text", markdown: "text", link: "link", code: "code", image: "image", file: "file" } as const)[kind];
}

export interface Point {
	x: number;
	y: number;
}

export interface Outgoing {
	paste: ProtoPaste;
	state: DeliveryState | "landing";
	progress: number;
	count: number;
}

const ACTIVE: DeliveryState[] = ["waiting", "sending", "sent", "failed"];

export function outgoingFor(room: Room, landing: Record<string, number>): Record<string, Outgoing> {
	const out: Record<string, Outgoing> = {};
	const mine = room.pastes.filter((p) => p.from === "me" && p.delivery);
	for (let i = mine.length - 1; i >= 0; i--) {
		const paste = mine[i]!;
		for (const [deviceId, d] of Object.entries(paste.delivery ?? {})) {
			const landingNow = landing[`${paste.id}:${deviceId}`] !== undefined;
			if (!ACTIVE.includes(d.state) && !landingNow) continue;
			const prev = out[deviceId];
			if (prev) prev.count++;
			else out[deviceId] = { paste, state: landingNow && d.state === "arrived" ? "landing" : d.state, progress: d.progress, count: 1 };
		}
	}
	return out;
}

export function incomingFor(room: Room): Record<string, ProtoPaste> {
	const inc: Record<string, ProtoPaste> = {};
	for (const p of room.pastes) if (p.from !== "me" && p.arriving !== undefined) inc[p.from] = p;
	return inc;
}

export type Tone = "" | "accent" | "ok" | "warn";
export type MarkerState = "waiting" | "moving" | "sent" | "landing" | "failed";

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

const KIND_WORD = { phone: "phone", tablet: "tablet", laptop: "laptop", desktop: "desktop computer" } as const;
const LINK_WORD = { connecting: "connecting", direct: "direct", relayed: "relayed, still encrypted end to end", "cant-connect": "can't connect" } as const;

export function activityOf(device: Device, gone: boolean, out: Outgoing | undefined, inc: ProtoPaste | undefined): Activity {
	let word: string;
	let tone: Tone = "";
	let busy = true;
	let t: number | null = null;
	let dir: "out" | "in" = "out";
	let path: Activity["path"] = "idle";
	let marker: Activity["marker"] = null;
	if (gone) [word, tone] = out?.state === "failed" ? ["LEFT EARLY", "warn"] : ["LEFT", ""];
	else if (device.link === "connecting") word = "CONNECTING";
	else if (device.link === "cant-connect") [word, tone] = ["CAN'T CONNECT", "warn"];
	else if (out) {
		const icon = out.state === "failed" ? "alert" : out.state === "sent" || out.state === "landing" ? "check" : kindIcon(out.paste.kind);
		const base = { icon, pasteId: out.paste.id, count: out.count } as const;
		if (out.state === "failed") [word, tone, t, path, marker] = ["FAILED", "warn", out.progress, "danger", { ...base, state: "failed" }];
		else if (out.state === "landing") [word, tone, t, path, marker] = ["ARRIVED", "ok", 1, "done", { ...base, state: "landing" }];
		else if (out.state === "waiting") [word, t, marker] = ["WAITING", 0, { ...base, state: "waiting" }];
		else if (out.state === "sent") [word, tone, t, path, marker] = ["SENT", "accent", 1, "accent", { ...base, state: "sent" }];
		else {
			[word, tone, t, path] = [`SENDING ${Math.round(out.progress * 100)}%`, "accent", out.progress, "accent"];
			marker = { ...base, state: "moving" };
		}
	} else if (inc) {
		const p = inc.arriving ?? 0;
		[word, tone, t, dir, path] = [`RECEIVING ${Math.round(p * 100)}%`, "accent", p, "in", "accent"];
		marker = { state: "moving", icon: kindIcon(inc.kind), pasteId: inc.id, count: 1 };
	} else {
		busy = false;
		word = device.link === "relayed" ? "RELAYED" : "";
	}
	const doing = busy && word && device.link !== "connecting" ? `, ${word.toLowerCase()}` : "";
	return { word, tone, busy, t, dir, path, marker, aria: `${device.name}, ${KIND_WORD[device.kind]}, ${LINK_WORD[device.link]}${doing}` };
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

/* ---------- Strip and rail (layout "feed"): the board shrunk to a row or a column ---------- */

export type ChipLed = "live" | "relay" | "connecting" | "offline";

export interface ChipView {
	id: string;
	ref: string;
	device: Device;
	chosen: boolean;
	dim: boolean;
	act: Activity;
	led: ChipLed;
	/** The state in a few characters, for the phone strip: "↑42%", "SENT", "RELAY". */
	terse: string;
}

const LED: Record<Device["link"], ChipLed> = { direct: "live", relayed: "relay", connecting: "connecting", "cant-connect": "offline" };

export function terseWord(act: Activity, device: Device): string {
	if (act.word.startsWith("SENDING ")) return `↑${act.word.slice(8)}`;
	if (act.word.startsWith("RECEIVING ")) return `↓${act.word.slice(10)}`;
	if (device.link === "cant-connect") return "NO LINK";
	if (device.link === "connecting") return "JOINING";
	if (act.word === "RELAYED") return "RELAY";
	return act.word;
}

/** One chip per device in the room, in join order, with what it is doing now. */
export function chipsFor(room: Room, landing: Record<string, number>): ChipView[] {
	const out = outgoingFor(room, landing);
	const inc = incomingFor(room);
	const everyone = room.recipient === "everyone";
	return room.devices.map((device, i) => {
		const act = activityOf(device, false, out[device.id], inc[device.id]);
		const chosen = room.recipient === device.id;
		return { id: device.id, ref: `D${i + 1}`, device, chosen, dim: !everyone && !chosen && !act.busy, act, led: LED[device.link], terse: terseWord(act, device) };
	});
}

export interface Step {
	points: string;
	lit: boolean;
	/** Past the via on a relayed trace: the other layer, drawn dashed. */
	under: boolean;
}

/** A trace cut into steps of about `stepLen`; a step lights only when its share of the bytes is through. */
export function stepsAlong(pts: Point[], stepLen: number, act: Activity, relayAt: number | null): Step[] {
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

/** Delivery states keyed "<paste>:<device>", to spot the moment one arrives. */
export function deliveryStatesOf(room: Room): Record<string, DeliveryState> {
	const states: Record<string, DeliveryState> = {};
	for (const p of room.pastes) {
		if (p.from !== "me") continue;
		for (const [id, d] of Object.entries(p.delivery ?? {})) states[`${p.id}:${id}`] = d.state;
	}
	return states;
}

export function justArrived(now: Record<string, DeliveryState>, before: Record<string, DeliveryState>): string[] {
	return Object.entries(now)
		.filter(([key, state]) => state === "arrived" && before[key] !== undefined && before[key] !== "arrived")
		.map(([key]) => key);
}
