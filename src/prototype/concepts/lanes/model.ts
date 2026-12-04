/**
 * PROTOTYPE: pure helpers for the Lanes concept (docs/design/guidelines/15-visualisation.md §4.2).
 * One lane per device. A lane holds what was exchanged with that device, and its rail is the
 * progress bar for what is travelling to or from it right now.
 */
import { formatSize, type Delivery, type Device, type PasteKind, type ProtoPaste } from "../../mock";
import type { IconName } from "../../parts/icons";

/** What the rail of one lane shows. Every state is backed by real data or a real event. */
export type RailState =
	| "idle"
	| "waiting" // our paste waits for the device to connect
	| "sending" // bytes are being handed over (real progress)
	| "sent" // handed over, no acknowledgement yet
	| "arrived" // acknowledged; shown once, then idle
	| "failed"
	| "receiving" // the device is sending us something (real progress)
	| "connecting"
	| "unreachable"
	| "gone"; // the device left; the lane stays briefly so the loss is visible

export interface LaneEntry {
	key: string;
	paste: ProtoPaste;
	/** "out": you sent it to this device. "in": this device sent it. */
	dir: "in" | "out";
	delivery: Delivery | null;
}

export interface LaneActivity {
	state: RailState;
	/** 0–1, real bytes. */
	progress: number;
	/** One short line saying what's happening, in plain words. */
	text: string;
	kind: PasteKind | null;
}

export const KIND_ICON: Record<PasteKind, IconName> = {
	text: "text",
	otp: "text",
	link: "link",
	code: "code",
	markdown: "text",
	image: "image",
	file: "file",
};

export function linkWord(device: Device): string {
	return { connecting: "Connecting…", direct: "Direct", relayed: "Relayed", "cant-connect": "Can't reach" }[device.link];
}

export function laneEntries(pastes: ProtoPaste[], deviceId: string): LaneEntry[] {
	const list: LaneEntry[] = [];
	for (const paste of pastes) {
		if (paste.from === deviceId) {
			list.push({ key: `${paste.id}:in`, paste, dir: "in", delivery: null });
		} else if (paste.from === "me") {
			const delivery = paste.delivery?.[deviceId];
			if (delivery) list.push({ key: `${paste.id}:${deviceId}`, paste, dir: "out", delivery });
		}
	}
	return list;
}

/** A short name for a paste, for status lines ("Beach day.mov", "a link", "2 photos"). */
export function pasteTitle(paste: ProtoPaste): string {
	const files = paste.files ?? [];
	if (paste.kind === "image") return files.length > 1 ? `${files.length} photos` : "a photo";
	if (paste.kind === "file") {
		const first = files[0]?.name ?? "a file";
		return files.length > 1 ? `${files.length} files` : first.length > 22 ? `${first.slice(0, 20)}…` : first;
	}
	return { text: "text", otp: "a code number", link: "a link", code: "code", markdown: "notes" }[paste.kind];
}

export function pasteSize(paste: ProtoPaste): string {
	const bytes = paste.files?.reduce((s, f) => s + f.size, 0);
	return bytes === undefined ? "" : formatSize(bytes);
}

const pct = (p: number) => `${Math.round(p * 100)} %`;

export function laneActivity(device: Device, entries: LaneEntry[], gone: boolean): LaneActivity {
	const name = device.name;
	const outs = entries.filter((e) => e.dir === "out");
	const active = outs.filter((e) => e.delivery && ["waiting", "sending", "sent"].includes(e.delivery.state));
	const receiving = entries.find((e) => e.dir === "in" && e.paste.arriving !== undefined);
	const latestOut = outs[outs.length - 1];
	const failed = latestOut?.delivery?.state === "failed" ? latestOut : undefined;

	if (gone) {
		const lost = outs.filter((e) => e.delivery?.state === "failed").length;
		return { state: "gone", progress: failed?.delivery?.progress ?? 0, text: lost ? `Left before it finished` : "Left the room", kind: failed?.paste.kind ?? null };
	}
	if (active.length) {
		const progress = active.reduce((s, e) => s + (e.delivery?.progress ?? 0), 0) / active.length;
		const first = active[0]!;
		const what = active.length > 1 ? `${active.length} pastes` : pasteTitle(first.paste);
		if (active.every((e) => e.delivery?.state === "waiting")) {
			return { state: "waiting", progress: 0, text: `Waiting for ${name} to connect`, kind: first.paste.kind };
		}
		if (active.some((e) => e.delivery?.state === "sending" || e.delivery?.state === "waiting")) {
			return { state: "sending", progress, text: `Sending ${pct(progress)} · ${what}`, kind: first.paste.kind };
		}
		return { state: "sent", progress: 1, text: `Sent · waiting for ${name} to confirm`, kind: first.paste.kind };
	}
	if (receiving) {
		const p = receiving.paste.arriving ?? 0;
		return { state: "receiving", progress: p, text: `Receiving ${pct(p)} · ${pasteTitle(receiving.paste)}`, kind: receiving.paste.kind };
	}
	if (failed) {
		return { state: "failed", progress: failed.delivery?.progress ?? 0, text: `${capital(pasteTitle(failed.paste))} didn't arrive`, kind: failed.paste.kind };
	}
	if (device.link === "connecting") return { state: "connecting", progress: 0, text: "Not connected yet · pastes wait for it", kind: null };
	if (device.link === "cant-connect") return { state: "unreachable", progress: 0, text: `Can't reach ${name}`, kind: null };
	const n = entries.length;
	return { state: "idle", progress: 0, text: n ? `${n} ${n === 1 ? "paste" : "pastes"}` : "Nothing yet", kind: null };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The skin's spring as a CSS `linear()` easing plus its settle time, simulated from
 * stiffness and damping (mass 1), so the motion follows the token, not a guess.
 */
export function springEasing(stiffness: number, damping: number): { easing: string; duration: number } {
	if (!(stiffness > 0) || !(damping > 0)) return { easing: "cubic-bezier(0.2, 0, 0, 1)", duration: 320 };
	const dt = 1 / 240;
	let x = 0;
	let v = 0;
	const samples: number[] = [];
	let t = 0;
	let still = 0;
	while (t < 2 && still < 0.05) {
		const a = -stiffness * (x - 1) - damping * v;
		v += a * dt;
		x += v * dt;
		t += dt;
		samples.push(x);
		still = Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.01 ? still + dt : 0;
	}
	const step = Math.max(1, Math.floor(samples.length / 40));
	const points = samples.filter((_, i) => i % step === 0).map((s) => s.toFixed(3));
	points.push("1");
	return { easing: `linear(0, ${points.join(", ")})`, duration: Math.round(t * 1000) };
}

/** One device's delivery of one paste, in words (the per-lane counterpart of the delivery chip). */
export function deliveryWord(delivery: Delivery, name: string): string {
	switch (delivery.state) {
		case "waiting":
			return `Waiting for ${name} to connect`;
		case "sending":
			return `Sending to ${name} · ${pct(delivery.progress)}`;
		case "sent":
			return `Sent · waiting for ${name} to confirm`;
		case "arrived":
			return `Arrived on ${name}`;
		case "failed":
			return delivery.reason ? `Didn't arrive: ${delivery.reason}` : `Didn't arrive on ${name}`;
	}
	return "";
}
