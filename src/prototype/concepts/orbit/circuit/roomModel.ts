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
