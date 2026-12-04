/**
 * PROTOTYPE: a fake room for the UI rework prototypes (docs/design). Nothing here
 * talks to a network. Delete once the designs are chosen and built for real.
 */
import { reactive } from "vue";
import { TEXT_FIXTURES } from "../design/fixtures";

export type DeviceKind = "phone" | "tablet" | "laptop" | "desktop";
export type LinkState = "connecting" | "direct" | "relayed" | "cant-connect";

export interface Device {
	id: string;
	name: string;
	kind: DeviceKind;
	hue: number;
	link: LinkState;
}

export type DeliveryState = "waiting" | "sending" | "sent" | "arrived" | "failed";

export interface Delivery {
	state: DeliveryState;
	/** 0–1 */
	progress: number;
	reason?: string;
}

export type PasteKind = "text" | "otp" | "link" | "code" | "markdown" | "image" | "file";

export interface ProtoFile {
	name: string;
	size: number;
	type: string;
	url?: string;
}

export interface ProtoPaste {
	id: string;
	/** A device id, or "me". */
	from: string;
	at: number;
	kind: PasteKind;
	text?: string;
	language?: string;
	files?: ProtoFile[];
	/** Your own pastes: per-device delivery. */
	delivery?: Record<string, Delivery>;
	/** Pastes arriving to you: 0–1 while arriving. */
	arriving?: number;
	to: "everyone" | string;
	/** Events, host side: where the post is. */
	post?: PostStatus;
	/** Events, attendee side: 0–1 while downloading and decrypting a file. */
	download?: number;
	/** Events, attendee side: the file was already saved. */
	saved?: boolean;
	/** Events in live-files mode: a late attendee missed this file ("Shared live, not kept"). */
	missed?: boolean;
}

export interface PostStatus {
	state: "posting" | "posted" | "refused";
	/** 0–1 while posting. */
	progress: number;
	reason?: string;
}

export type Banner = null | "reconnecting" | "offline";

export interface Room {
	code: string;
	me: Device;
	devices: Device[];
	pastes: ProtoPaste[];
	recipient: "everyone" | string;
	banner: Banner;
	reconnectIn: number;
	/** Shown briefly by skins that use snackbars or inline status. */
	notice: { id: number; text: string; action?: string } | null;
}

const NAMES: Array<Omit<Device, "id" | "link">> = [
	{ name: "Pixel 8", kind: "phone", hue: 150 },
	{ name: "MacBook Air", kind: "laptop", hue: 25 },
	{ name: "iPad", kind: "tablet", hue: 270 },
	{ name: "Work PC", kind: "desktop", hue: 205 },
	{ name: "Galaxy A15", kind: "phone", hue: 330 },
	{ name: "Studio Mac", kind: "desktop", hue: 60 },
	{ name: "Kindle Fire", kind: "tablet", hue: 100 },
];

export let nextId = 1;
export const id = (prefix: string) => `${prefix}-${nextId++}`;
const MIN = 60_000;

/** A gradient "photo" drawn locally, so the prototype has real images without fetching any. */
export function drawImage(w: number, h: number, hueA: number, hueB: number, label: string): string {
	const canvas = document.createElement("canvas");
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext("2d");
	if (!ctx) return "";
	const g = ctx.createLinearGradient(0, 0, w, h);
	g.addColorStop(0, `hsl(${hueA} 70% 60%)`);
	g.addColorStop(1, `hsl(${hueB} 70% 35%)`);
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, w, h);
	ctx.fillStyle = "rgba(255,255,255,0.18)";
	for (let i = 0; i < 6; i++) {
		ctx.beginPath();
		ctx.arc(((i * 0.37) % 1) * w, ((i * 0.61) % 1) * h, (0.1 + (i % 3) * 0.08) * Math.min(w, h), 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.fillStyle = "rgba(255,255,255,0.9)";
	ctx.font = `600 ${Math.round(Math.min(w, h) / 12)}px system-ui`;
	ctx.fillText(label, Math.min(w, h) / 14, h - Math.min(w, h) / 10);
	return canvas.toDataURL("image/jpeg", 0.85);
}

export const fixture = (fid: string) => TEXT_FIXTURES.find((f) => f.id === fid)?.text ?? "";

export function detectKind(text: string): { kind: PasteKind; language?: string } {
	const t = text.trim();
	if (/^\d{4,8}$/.test(t.replace(/\s/g, ""))) return { kind: "otp" };
	if (/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(t)) return { kind: "link" };
	if (/^(#{1,3} |[-*] |\d+\. |> )/m.test(t) && /(\*\*|^#{1,3} |^[-*] )/m.test(t)) return { kind: "markdown" };
	const codey = (t.match(/[;{}()=<>]|=>|\bconst\b|\bdef\b|\bfunction\b|\breturn\b|^\s{2,}\S/gm) ?? []).length;
	if (codey >= 4 || /^(---|\+\+\+|@@)/m.test(t)) {
		const language = /\bdef |^\s*import \w+$/m.test(t)
			? "python"
			: /^(---|\+\+\+|@@)/m.test(t)
				? "diff"
				: /^\s*[{[]/.test(t)
					? "json"
					: /^(curl|bun|npm|git|cd|ls) /m.test(t)
						? "bash"
						: "typescript";
		return { kind: "code", language };
	}
	return { kind: "text" };
}

function seedPastes(devices: Device[]): ProtoPaste[] {
	const [pixel, mac, ipad] = devices;
	const now = Date.now();
	const photo = drawImage(1600, 1067, 20, 280, "IMG_2041.HEIC");
	const tall = drawImage(390, 1400, 200, 160, "Screenshot");
	const list: ProtoPaste[] = [];
	if (pixel) list.push({ id: id("p"), from: pixel.id, at: now - 42 * MIN, kind: "link", text: fixture("link-long"), to: "everyone" });
	if (mac) list.push({ id: id("p"), from: mac.id, at: now - 40 * MIN, kind: "code", language: "typescript", text: fixture("code-ts"), to: "everyone" });
	list.push({
		id: id("p"),
		from: "me",
		at: now - 31 * MIN,
		kind: "markdown",
		text: fixture("markdown-notes"),
		to: "everyone",
		delivery: Object.fromEntries(devices.map((d) => [d.id, { state: "arrived", progress: 1 } as Delivery])),
	});
	if (pixel) {
		list.push({
			id: id("p"),
			from: pixel.id,
			at: now - 12 * MIN,
			kind: "image",
			files: [
				{ name: "IMG_2041.jpg", size: 3_412_118, type: "image/jpeg", url: photo },
				{ name: "Screenshot 2026-12-04.png", size: 812_004, type: "image/png", url: tall },
			],
			to: "everyone",
		});
	}
	if (ipad) {
		list.push({
			id: id("p"),
			from: ipad.id,
			at: now - 6 * MIN,
			kind: "file",
			files: [{ name: "Quarterly report – final (2).pdf", size: 2_204_512, type: "application/pdf" }],
			to: "everyone",
		});
	}
	if (mac) list.push({ id: id("p"), from: mac.id, at: now - 2 * MIN, kind: "otp", text: fixture("plain-otp"), to: "everyone" });
	return list;
}

export const SCENARIOS = {
	busy: "3 devices, history",
	empty: "Empty room (pairing)",
	sending: "Sending a video",
	failure: "A device leaves mid-send",
	eight: "Full room (8 devices)",
} as const;
export type Scenario = keyof typeof SCENARIOS;

export function createRoom(): Room {
	return reactive<Room>({
		code: "maple-river-tiger-cloud",
		me: { id: "me", name: "Amber iPhone", kind: "phone", hue: 45, link: "direct" },
		devices: [],
		pastes: [],
		recipient: "everyone",
		banner: null,
		reconnectIn: 0,
		notice: null,
	});
}

const timers = new Set<ReturnType<typeof setInterval>>();
function every(ms: number, fn: () => boolean | void) {
	const t = setInterval(() => {
		if (fn() === false) {
			clearInterval(t);
			timers.delete(t);
		}
	}, ms);
	timers.add(t);
}
function later(ms: number, fn: () => void) {
	const t = setTimeout(() => {
		timers.delete(t);
		fn();
	}, ms);
	timers.add(t);
}

function makeDevice(i: number, link: LinkState = "direct"): Device {
	const base = NAMES[i % NAMES.length]!;
	return { ...base, id: id("d"), link };
}

export function notify(room: Room, text: string, action?: string) {
	const n = { id: nextId++, text, ...(action ? { action } : {}) };
	room.notice = n;
	later(4000, () => {
		if (room.notice?.id === n.id) room.notice = null;
	});
}

export function loadScenario(room: Room, scenario: Scenario) {
	for (const t of timers) {
		clearInterval(t);
		clearTimeout(t);
	}
	timers.clear();
	room.banner = null;
	room.notice = null;
	room.recipient = "everyone";
	if (scenario === "empty") {
		room.devices = [];
		room.pastes = [];
		return;
	}
	const count = scenario === "eight" ? 7 : 3;
	room.devices = Array.from({ length: count }, (_, i) => makeDevice(i, i === 1 ? "relayed" : "direct"));
	room.pastes = seedPastes(room.devices);
	if (scenario === "sending" || scenario === "failure") {
		send(room, {
			kind: "file",
			files: [{ name: "Beach day.mov", size: 48_300_000, type: "video/quicktime" }],
		});
		if (scenario === "failure") {
			const leaving = room.devices[2];
			if (leaving) later(900, () => leaveDevice(room, leaving.id, true));
		}
	}
}

export function joinDevice(room: Room) {
	if (room.devices.length >= 7) {
		notify(room, "The room is full: 8 devices is the most.");
		return;
	}
	const device = makeDevice(room.devices.length + (nextId % 3), "connecting");
	room.devices.push(device);
	later(1400, () => {
		device.link = Math.random() < 0.25 ? "relayed" : "direct";
	});
}

export function leaveDevice(room: Room, deviceId: string, midSend = false) {
	const device = room.devices.find((d) => d.id === deviceId);
	if (!device) return;
	let cutShort = false;
	for (const paste of room.pastes) {
		const d = paste.delivery?.[deviceId];
		if (d && (d.state === "sending" || d.state === "waiting" || d.state === "sent")) {
			d.state = "failed";
			d.reason = `${device.name} left before it finished`;
			cutShort = true;
		}
	}
	room.devices = room.devices.filter((d) => d.id !== deviceId);
	if (room.recipient === deviceId) room.recipient = "everyone";
	if (midSend && cutShort) notify(room, `${device.name} left before the file finished. It can get it if it rejoins.`);
}

export interface Draft {
	kind: PasteKind;
	text?: string;
	language?: string;
	files?: ProtoFile[];
}

const sizeOf = (draft: Draft) =>
	draft.files?.reduce((sum, f) => sum + f.size, 0) ?? new TextEncoder().encode(draft.text ?? "").length;

export function send(room: Room, draft: Draft) {
	const targets = room.recipient === "everyone" ? room.devices : room.devices.filter((d) => d.id === room.recipient);
	const paste: ProtoPaste = reactive({
		id: id("p"),
		from: "me",
		at: Date.now(),
		...draft,
		to: room.recipient,
		delivery: Object.fromEntries(
			targets.map((d) => [d.id, { state: d.link === "connecting" ? "waiting" : "sending", progress: 0 } as Delivery]),
		),
	});
	room.pastes.push(paste);
	const bytes = sizeOf(draft);
	for (const device of targets) {
		// Bytes per 100 ms: direct ~25 MB/s, relayed ~6 MB/s; small pastes are near-instant.
		const rate = (device.link === "relayed" ? 600_000 : 2_500_000) * (0.8 + Math.random() * 0.4);
		every(100, () => {
			const d = paste.delivery?.[device.id];
			if (!d || d.state === "failed") return false;
			if (d.state === "waiting") {
				if (device.link !== "connecting") d.state = "sending";
				return;
			}
			d.progress = Math.min(1, d.progress + rate / Math.max(bytes, 1));
			if (d.progress >= 1) {
				d.state = "sent";
				later(500 + Math.random() * 500, () => {
					if (d.state === "sent") d.state = "arrived";
				});
				return false;
			}
		});
	}
	return paste;
}

export function retry(room: Room, paste: ProtoPaste) {
	for (const [deviceId, d] of Object.entries(paste.delivery ?? {})) {
		if (d.state !== "failed") continue;
		const device = room.devices.find((x) => x.id === deviceId);
		if (!device) {
			notify(room, "That device has left. Send again once it rejoins.");
			continue;
		}
		d.state = "sending";
		d.progress = 0;
		delete d.reason;
		every(100, () => {
			d.progress = Math.min(1, d.progress + 0.08);
			if (d.progress >= 1) {
				d.state = "sent";
				later(600, () => {
					if (d.state === "sent") d.state = "arrived";
				});
				return false;
			}
		});
	}
}

const INCOMING: Array<() => Omit<ProtoPaste, "id" | "from" | "at" | "to">> = [
	() => ({ kind: "code", language: "bash", text: fixture("code-shell") }),
	() => ({ kind: "text", text: fixture("plain-paragraphs") }),
	() => ({ kind: "image", files: [{ name: "Whiteboard.jpg", size: 2_901_220, type: "image/jpeg", url: drawImage(1200, 900, 180, 230, "Whiteboard") }] }),
	() => ({ kind: "link", text: "github.com/example/demo" }),
	() => ({ kind: "text", text: fixture("intl-rtl") }),
	() => ({ kind: "file", files: [{ name: "notes", size: 4096, type: "" }, { name: "data.csv", size: 211_987, type: "text/csv" }] }),
	() => ({ kind: "code", language: "diff", text: fixture("code-diff") }),
];
let incomingIndex = 0;

export function receive(room: Room) {
	const from = room.devices.filter((d) => d.link !== "connecting")[incomingIndex % Math.max(room.devices.length, 1)];
	if (!from) {
		notify(room, "Nobody else is here yet.");
		return;
	}
	const make = INCOMING[incomingIndex++ % INCOMING.length]!;
	const paste: ProtoPaste = reactive({ id: id("p"), from: from.id, at: Date.now(), to: "me", ...make() });
	if (paste.files) {
		paste.arriving = 0;
		every(100, () => {
			paste.arriving = Math.min(1, (paste.arriving ?? 0) + 0.12);
			if (paste.arriving >= 1) {
				delete paste.arriving;
				return false;
			}
		});
	}
	room.pastes.push(paste);
}

export function dropConnection(room: Room) {
	room.banner = "reconnecting";
	room.reconnectIn = 4;
	const before = new Map(room.devices.map((d) => [d.id, d.link]));
	for (const d of room.devices) d.link = "connecting";
	every(1000, () => {
		room.reconnectIn--;
		if (room.reconnectIn <= 0) {
			room.banner = null;
			for (const d of room.devices) {
				const was = before.get(d.id);
				d.link = was && was !== "connecting" ? was : "direct";
			}
			return false;
		}
	});
}

export function setRecipient(room: Room, recipient: Room["recipient"]) {
	room.recipient = recipient;
}

export function dismissNotice(room: Room) {
	room.notice = null;
}

export function deviceById(room: Room, deviceId: string): Device | undefined {
	return deviceId === "me" ? room.me : room.devices.find((d) => d.id === deviceId);
}

export function formatSize(bytes: number): string {
	if (bytes < 1000) return `${bytes} B`;
	if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
	return `${(bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0)} MB`;
}

export function relativeTime(at: number, now: number): string {
	const s = Math.round((now - at) / 1000);
	if (s < 45) return "Just now";
	const m = Math.round(s / 60);
	if (m < 60) return `${m} min`;
	return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** Overall delivery of one of your pastes, for chips and ticks. */
export function deliverySummary(paste: ProtoPaste, room: Room): { label: string; tone: "pending" | "sent" | "arrived" | "failed"; progress: number } {
	const entries = Object.entries(paste.delivery ?? {});
	if (entries.length === 0) return { label: "Nobody to send to", tone: "failed", progress: 0 };
	const name = (deviceId: string) => deviceById(room, deviceId)?.name ?? "A device that left";
	const failed = entries.filter(([, d]) => d.state === "failed");
	const arrived = entries.filter(([, d]) => d.state === "arrived");
	const progress = entries.reduce((s, [, d]) => s + d.progress, 0) / entries.length;
	if (failed.length) {
		const first = failed[0]!;
		return { label: entries.length === 1 ? `Didn't arrive on ${name(first[0])}` : `Arrived on ${arrived.length} of ${entries.length}`, tone: "failed", progress };
	}
	if (arrived.length === entries.length) {
		return { label: entries.length === 1 ? `Arrived on ${name(entries[0]![0])}` : entries.length === room.devices.length ? "Arrived on all devices" : `Arrived on ${arrived.length} devices`, tone: "arrived", progress: 1 };
	}
	if (entries.every(([, d]) => d.state === "sent" || d.state === "arrived")) return { label: "Sent", tone: "sent", progress: 1 };
	if (arrived.length) return { label: `Sending… ${Math.round(progress * 100)}% · ${arrived.length} of ${entries.length} have it`, tone: "pending", progress };
	if (entries.some(([, d]) => d.state === "waiting")) return { label: "Waiting for a device to connect…", tone: "pending", progress };
	return { label: `Sending… ${Math.round(progress * 100)}%`, tone: "pending", progress };
}
